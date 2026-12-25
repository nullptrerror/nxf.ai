// What a visitor can do, in Chrome. The tests run twice: with the readable build, to measure that they
// reach all code and styles, and with the files that are published.
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { availableParallelism } from 'node:os';
import { after, before, describe, test } from 'node:test';
import { setTimeout as sleep } from 'node:timers/promises';
import { initSync, scan_pdf } from '@nxf/pave-core';
import { build } from '../tools/build.mjs';
import { serve } from '../tools/serve.mjs';
import { launch } from './chrome.mjs';

const require = createRequire(import.meta.url);
const axe = readFileSync(require.resolve('axe-core/axe.min.js'), 'utf8');
initSync({ module: readFileSync(new URL('../node_modules/@nxf/pave-core/pave_wasm_bg.wasm', import.meta.url)) });

/** Pages that are open at the same time in each browser. */
const concurrency = Math.min(6, Math.max(2, Math.floor(availableParallelism() / 2)));
const PATHS = ['/', '/guides/github-actions', '/guides/python', '/guides/javascript', '/guides/rust', '/privacy', '/wrong'];
const LIGHT = { 'prefers-color-scheme': 'light' };
const DARK = { 'prefers-color-scheme': 'dark' };
/** What Chrome gets wrong in every PDF that it prints: borders without a tag, and lists and captions with a structure of its own. */
const CHROME = ['content-tagging/untagged-path', 'nesting-Code/not-allowed', 'nesting-Caption/not-allowed', 'nesting-Link/not-allowed'];
const CALM = { 'prefers-reduced-motion': 'reduce' };

/** Runs in the page before its own code: notes when it draws, what it copies, and how much the layout shifts. */
const watch = () => {
  window.frames_ = 0;
  window.shift_ = 0;
  const request = requestAnimationFrame;
  window.waiting_ = 0;
  window.requestAnimationFrame = (work) => {
    window.waiting_++;
    return request((now) => { window.waiting_--; window.frames_++; window.started_ ??= now; window.stopped_ = now; work(now); });
  };
  Clipboard.prototype.writeText = async (text) => { window.copied_ = text; };
  new PerformanceObserver((list) => { for (const { value } of list.getEntries()) window.shift_ += value; }).observe({ type: 'layout-shift', buffered: true });
};

/** How much of the picture has something on it, from 0 to 1. */
const ink = (index) => {
  const canvas = document.querySelectorAll('canvas')[index];
  const { data } = canvas.getContext('2d').getImageData(0, 0, canvas.width, canvas.height);
  let filled = 0;
  for (let i = 3; i < data.length; i += 4) filled += data[i] > 127;
  return (filled * 4) / data.length;
};
const picture = (index) => document.querySelectorAll('canvas')[index].toDataURL();
const colour = () => getComputedStyle(document.body).backgroundColor;
const said = () => document.querySelector('body > [role=status]').textContent;
const WHITE = 'rgb(255, 255, 255)';
const NIGHT = 'rgb(13, 14, 17)';

export const suite = (minify, measure) => describe(minify ? 'published files' : 'readable files', { concurrency }, () => {
  let site;
  let chrome;
  let measured;
  before(async () => {
    const files = await build({ minify });
    [site, chrome] = await Promise.all([serve(files), launch()]);
    measured = measure?.(chrome);
  });
  after(async () => { await chrome.close(); site.close(); await measured?.(); });

  /** A test with a page of its own, which must not report any error. */
  const visit = (name, path, options, work) => test(name, async () => {
    const page = await chrome.open(site.url + path, { before: watch, ...options });
    try {
      await work(page);
      assert.deepEqual(page.errors.filter((error) => path !== '/wrong' || !error.includes('404')), []);
    } finally { await page.close(); }
  });

  describe('accessibility', { concurrency }, () => {
    const check = async (page) => {
      await page.run(axe);
      const problems = await page.run(async () => (await window.axe.run()).violations.flatMap(({ id, nodes }) => nodes.map(({ html, failureSummary }) => `${id}: ${html.slice(0, 150)} ${failureSummary}`)));
      assert.deepEqual(problems, []);
    };
    const wide = (page) => page.run(() => document.documentElement.scrollWidth - innerWidth);
    const SPACING = '* { line-height: 1.5 !important; letter-spacing: .12em !important; word-spacing: .16em !important } p { margin-bottom: 2em !important }';
    const add = (page, css) => page.run((text) => { const sheet = new CSSStyleSheet(); sheet.replaceSync(text); document.adoptedStyleSheets = [sheet]; }, css);

    for (const path of PATHS) {
      visit(`${path}: no findings of axe, in both themes`, path, { media: { ...LIGHT, ...CALM } }, async (page) => {
        await check(page);
        await page.media({ ...DARK, ...CALM });
        await check(page);
      });
      visit(`${path}: fits a screen of 320 pixels, also with more space and larger text`, path, { width: 320, height: 640, touch: true, media: CALM }, async (page) => {
        assert.equal(await wide(page), 0);
        await check(page);
        await add(page, SPACING);
        assert.equal(await wide(page), 0, 'with more space between letters, words and lines');
        await page.size(1280, 900);
        await add(page, ':root { font-size: 200% }');
        assert.equal(await wide(page), 0, 'with text of double size');
      });
      visit(`${path}: every control can be reached with Tab, in the order of the page, with a visible focus`, path, { media: CALM }, async (page) => {
        const expected = await page.run(() => [...document.querySelectorAll('a[href], button, [tabindex="0"]')].filter((element) => element.checkVisibility() && element.tabIndex >= 0).map((element) => element.outerHTML.slice(0, 200)));
        for (const html of expected) {
          await page.press('Tab');
          const focus = await page.run(() => {
            const element = document.activeElement;
            const { outlineStyle, outlineWidth } = getComputedStyle(element);
            const box = element.getBoundingClientRect();
            return { html: element.outerHTML.slice(0, 200), outline: outlineStyle === 'solid' && parseFloat(outlineWidth) >= 2, seen: box.bottom > 0 && box.top < innerHeight };
          });
          assert.deepEqual(focus, { html, outline: true, seen: true });
        }
      });
    }

    visit('no findings of axe in the open search, with and without results', '/', { media: { ...DARK, ...CALM } }, async (page) => {
      await page.click('#open-search');
      await check(page);
      await page.type('zzz');
      await check(page);
    });
    for (const [name, media] of [['more contrast', { 'prefers-contrast': 'more' }], ['the colours of a dark system', { 'forced-colors': 'active', ...DARK }], ['the colours of a light system', { 'forced-colors': 'active', ...LIGHT }]]) {
      visit(`no findings of axe with ${name}`, '/', { media: { ...media, ...CALM } }, async (page) => {
        await check(page);
        await page.click('#open-search');
        await check(page);
      });
    }
    visit('the selected tab and result can be seen with the colours of the system', '/', { media: { 'forced-colors': 'active', ...CALM } }, async (page) => {
      const differ = () => page.run(() => ['.choice button', 'dialog li'].every((css) => new Set([...document.querySelectorAll(css)].map((element) => getComputedStyle(element).backgroundColor)).size > 1));
      await page.click('#open-search');
      assert.ok(await differ());
    });
    visit('links show that the mouse is on them', '/', { media: { ...LIGHT, ...CALM } }, async (page) => {
      for (const selector of ['nav a', '.lead a', '.button']) {
        const line = () => page.run((css) => { const { textDecorationLine, textDecorationColor, textDecorationThickness } = getComputedStyle(document.querySelector(css)); return [textDecorationLine, textDecorationColor, textDecorationThickness].join(' '); }, selector);
        const before = await line();
        await page.point(selector);
        assert.notEqual(await line(), before, selector);
      }
    });
    visit('the skip link leads to the content', '/', {}, async (page) => {
      await page.press('Tab');
      assert.ok(await page.run(() => document.activeElement.matches('.skip') && document.activeElement.getBoundingClientRect().top >= 0));
      await page.press('Enter');
      await page.until(() => document.activeElement.id === 'main');
    });

    for (const path of PATHS.slice(0, 6)) {
      visit(`${path}: PAVE finds no WCAG error in the printed page, besides those of Chrome`, path, { media: DARK }, async (page) => {
        const { data } = await page.send('Page.printToPDF', { generateTaggedPDF: true, generateDocumentOutline: true, printBackground: false, preferCSSPageSize: true });
        const { issues } = scan_pdf(Buffer.from(data, 'base64'), 'page.pdf');
        assert.deepEqual(issues.filter(({ id, status, standards }) => status === 'failed' && standards.includes('wcag') && !CHROME.includes(id)).map(({ id, caption, occurrences }) => `${id}: ${caption} ${JSON.stringify(occurrences?.[0] ?? '')}`), []);
      });
    }
  });

  describe('without JavaScript', { concurrency }, () => {
    visit('all content is there, and nothing that needs a script', '/', { script: false }, async (page) => {
      // Scripts of the page are off, but the DevTools protocol can still read it.
      const { root } = await page.send('DOM.getDocument', { depth: -1 });
      const shown = async (selector) => {
        const { nodeIds } = await page.send('DOM.querySelectorAll', { nodeId: root.nodeId, selector });
        const boxes = await Promise.all(nodeIds.map((nodeId) => page.send('DOM.getBoxModel', { nodeId }).then(({ model }) => model.height > 0, () => false)));
        return [boxes.filter(Boolean).length, boxes.length];
      };
      assert.deepEqual(await shown('.tool'), [6, 6]);
      assert.deepEqual(await shown('.tool h3'), [6, 6]);
      assert.deepEqual(await shown('figure'), [0, 2]);
      assert.deepEqual(await shown('.tools-row'), [0, 1]);
      assert.deepEqual(await shown('.copy'), [0, 0]);
    });
  });

  // The same controls are on all pages, but in two different scripts.
  for (const path of ['/', '/guides/python']) {
    describe(`controls of ${path}`, { concurrency }, () => {
      visit('the theme follows the system, until the visitor chooses one', path, { media: LIGHT }, async (page) => {
        const name = () => page.run(() => document.querySelector('#theme').ariaLabel);
        assert.deepEqual([await page.run(colour), await name()], [WHITE, 'Use dark colors']);
        await page.media(DARK);
        assert.equal(await page.run(colour), NIGHT);
        await page.until(() => document.querySelector('#theme').ariaLabel === 'Use light colors');
        await page.click('#theme');
        await page.until((white) => getComputedStyle(document.body).backgroundColor === white, WHITE);
        assert.deepEqual([await name(), await page.run(said)], ['Use dark colors', 'Light colors']);
        await page.media(LIGHT);
        await page.media(DARK);
        assert.equal(await page.run(colour), WHITE, 'the choice stays');
        await page.go(site.url + path);
        assert.equal(await page.run(colour), WHITE, 'the choice is remembered');
        await page.click('#theme');
        await page.until((night) => getComputedStyle(document.body).backgroundColor === night, NIGHT);
        assert.equal(await page.run(said), 'Dark colors');
        await page.media(LIGHT);
        // A choice that equals the system is no choice.
        await page.until((white) => getComputedStyle(document.body).backgroundColor === white, WHITE);
      });

      visit('the theme changes at once with less motion', path, { media: { ...LIGHT, ...CALM } }, async (page) => {
        await page.click('#theme');
        assert.equal(await page.run(colour), NIGHT);
      });

      visit('everything works in a browser that lacks new features and blocks storage', path, {
        media: LIGHT, system: 'MacIntel',
        before: () => {
          delete Document.prototype.startViewTransition;
          delete Navigator.prototype.userAgentData;
          Object.defineProperty(window, 'localStorage', { get() { throw new DOMException('blocked'); } });
        },
      }, async (page) => {
        assert.equal(await page.run(() => document.querySelector('#open-search kbd').textContent), '⌘ K');
        await page.click('#theme');
        assert.equal(await page.run(colour), NIGHT);
        await page.press('k', { meta: true });
        assert.ok(await page.run(() => document.querySelector('dialog').open));
      });

      visit('the copy button copies, says so, and can be used again', path, {}, async (page) => {
        const text = () => page.run(() => document.querySelector('.copy').textContent);
        assert.equal(await page.run(() => document.querySelector('.copy').ariaLabel), 'Copy the command to check a PDF');
        await page.click('.copy');
        await page.until(() => document.querySelector('.copy').textContent === 'Copied');
        assert.equal(await page.run(() => window.copied_), 'uvx --from pave-cli pave document.pdf --text');
        assert.equal(await page.run(said), 'Copied the command to check a PDF');
        await sleep(1200);
        await page.click('.copy');
        await sleep(1200);
        assert.equal(await text(), 'Copied', 'the second click starts the time again');
        await page.until(() => document.querySelector('.copy').textContent === 'Copy');
      });

      visit('if copying is not allowed, the text is selected instead', path, { before: () => { Clipboard.prototype.writeText = () => Promise.reject(new Error('no')); } }, async (page) => {
        await page.click('.copy');
        await page.until(() => getSelection().toString().trim() === 'uvx --from pave-cli pave document.pdf --text');
        assert.match(await page.run(said), /^The browser does not allow copying/);
        await page.press('k', { ctrl: true });
        await page.type('npm');
        await page.press('Enter');
        await page.until(() => document.querySelector('body > [role=status]').textContent === 'Not copied. The command is: npm install @nxf/pave-core');
      });

      visit('the search works with the keyboard', path, { system: 'Windows' }, async (page) => {
        const chosen = () => page.run(() => {
          const id = document.querySelector('#query').getAttribute('aria-activedescendant');
          return document.querySelectorAll('[aria-selected=true][role=option]').length === 1 && document.querySelector(`[aria-selected=true][role=option]#${id} span`).textContent;
        });
        const isOpen = () => page.run(() => document.querySelector('dialog').open);
        assert.equal(await page.run(() => document.querySelector('#open-search kbd').textContent), 'Ctrl K');
        await page.press('k');
        assert.equal(await isOpen(), false, 'the letter alone does nothing');
        await page.press('k', { ctrl: true });
        assert.equal(await chosen(), 'Home');
        await page.press('ArrowUp');
        assert.equal(await chosen(), 'Light or dark colors', 'goes round');
        await page.press('ArrowDown');
        await page.press('ArrowDown');
        assert.equal(await chosen(), 'Open the PDF checker');
        await page.press('k', { ctrl: true });
        assert.equal(await isOpen(), false, 'the shortcut also closes it');

        await page.press('k', { ctrl: true });
        await page.type('zzz');
        assert.equal(await page.run(() => document.querySelector('dialog output').textContent), 'Nothing here matches “zzz”.');
        await page.press('Enter');
        assert.ok(await isOpen(), 'nothing to choose');
        await page.press('Escape');
        assert.equal(await isOpen(), false);

        await page.press('k', { ctrl: true });
        await page.type('npm');
        await page.press('Enter');
        await page.until(() => document.querySelector('body > [role=status]').textContent === 'Copied: npm install @nxf/pave-core');
        assert.equal(await page.run(() => window.copied_), 'npm install @nxf/pave-core');
      });

      visit('the search works with the mouse', path, { media: LIGHT }, async (page) => {
        await page.click('#open-search');
        await page.type('dark');
        await page.click('dialog li');
        await page.until((night) => getComputedStyle(document.body).backgroundColor === night, NIGHT);
      });

      visit('the search opens pages, and a click beside it closes it', path, {}, async (page) => {
        // The browser reports where it would go, and stays.
        await page.run(() => navigation.addEventListener('navigate', (event) => { event.preventDefault(); window.went = event.destination.url; }));
        await page.click('#open-search');
        await page.type('rust');
        await page.press('Enter');
        assert.equal(await page.until(() => window.went), `${site.url}/guides/rust`);
        await page.click('#open-search');
        await page.mouse(5, 5, 'mousePressed', 'left');
        await page.mouse(5, 5, 'mouseReleased', 'left');
        await page.until(() => !document.querySelector('dialog').open);
        assert.ok(await page.run(() => document.activeElement.id === 'open-search'), 'the focus returns');
      });
    });
  }

  describe('dots', { concurrency: Math.min(3, concurrency) }, () => {
    const settled = (page) => page.until(() => window.frames_ > 0 && window.waiting_ === 0);

    visit('move into order, are read, and then cost nothing', '/', { media: LIGHT }, async (page) => {
      await settled(page);
      const time = await page.run(() => window.stopped_ - window.started_);
      assert.ok(time > 3000 && time < 5000, `${time} ms`);
      assert.ok(await page.run(ink, 0) > 0.05);
      const rest = await page.run(picture, 0);
      const frames = await page.run(() => window.frames_);
      await page.click('.hero [data-view=scattered]');
      await page.until(() => document.querySelector('.hero [data-view=scattered]').ariaPressed === 'true' && document.querySelector('.hero canvas').ariaLabel.startsWith('Dots spread'));
      assert.match(await page.run(() => document.querySelector('.hero figure [role=status]').textContent), /^Without tags/);
      await settled(page);
      assert.ok(await page.run(() => window.frames_) > frames);
      assert.notEqual(await page.run(picture, 0), rest);
    });

    visit('wait until someone can see them', '/', {}, async (page) => {
      const empty = await page.run(picture, 1);
      await settled(page);
      assert.equal(await page.run(picture, 1), empty);
      await page.run(() => document.querySelector('#accuracy canvas').scrollIntoView({ block: 'center' }));
      await page.until((before) => document.querySelectorAll('canvas')[1].toDataURL() !== before, empty);
      await page.run(() => scrollTo(0, 0));
      await settled(page);
      assert.equal(await page.run(() => document.querySelector('#accuracy figure [role=status]').textContent), '240 files, 1 missed. These mistakes can be checked by a program.');
      await page.click('#accuracy [data-view=techniques]');
      await settled(page);
      assert.match(await page.run(() => document.querySelector('#accuracy canvas').ariaLabel), /39 dots/);
    });

    visit('go aside for the mouse, but not for a finger', '/', { media: LIGHT }, async (page) => {
      await settled(page);
      const rest = await page.run(picture, 0);
      await page.run(() => { const canvas = document.querySelector('canvas'); canvas.dispatchEvent(new PointerEvent('pointermove', { pointerType: 'touch', clientX: canvas.getBoundingClientRect().x + 50, clientY: canvas.getBoundingClientRect().y + 50 })); });
      await sleep(100);
      assert.equal(await page.run(picture, 0), rest);
      await page.point('canvas', { at: [0.3, 0.3] });
      await page.until((before) => document.querySelector('canvas').toDataURL() !== before, rest);
      await settled(page);
      await page.point('h1');
      await page.until((before) => document.querySelector('canvas').toDataURL() !== before, await page.run(picture, 0));
      await settled(page);
    });

    visit('follow the theme while they rest', '/', { media: LIGHT }, async (page) => {
      await settled(page);
      const light = await page.run(picture, 0);
      await page.media(DARK);
      await page.until((before) => document.querySelector('canvas').toDataURL() !== before, light);
      await page.click('#theme');
      await page.until((before) => document.querySelector('canvas').toDataURL() === before, light);
    });

    visit('are in place at once with less motion', '/', { media: CALM }, async (page) => {
      await page.until(() => document.querySelectorAll('canvas')[0].getContext('2d').getImageData(0, 0, 60, 60).data.some(Boolean));
      const rest = await page.run(picture, 0);
      await page.click('.hero [data-view=scattered]');
      assert.notEqual(await page.run(picture, 0), rest);
      await page.point('canvas', { at: [0.3, 0.3] });
      await page.click('.hero [data-view=page]');
      assert.equal(await page.run(picture, 0), rest);
      assert.equal(await page.run(() => window.frames_), 0);
    });

    visit('stop when the visitor asks for less motion meanwhile', '/', {}, async (page) => {
      await page.until(() => window.frames_ > 5);
      await page.media(CALM);
      await sleep(100);
      const now = await page.run(picture, 0);
      await sleep(200);
      assert.equal(await page.run(picture, 0), now);
    });

    visit('stay sharp when the window changes', '/', { media: CALM }, async (page) => {
      await page.size(400);
      await page.until(() => document.querySelector('canvas').width === Math.round(document.querySelector('canvas').getBoundingClientRect().width));
      assert.ok(await page.run(ink, 0) > 0.05);
    });
  });

  describe('ways to use PAVE', { concurrency }, () => {
    const tab = () => { const [on, ...more] = document.querySelectorAll('[role=tab][aria-selected=true]'); const panels = [...document.querySelectorAll('.tool')].filter((panel) => panel.checkVisibility()); return more.length || panels.length !== 1 || on.getAttribute('aria-controls') !== panels[0].id ? 'broken' : panels[0].id; };

    visit('the tabs work with the keyboard and the mouse, and remember the choice', '/', {}, async (page) => {
      assert.equal(await page.run(tab), 'command-line');
      await page.click('#tab-javascript');
      assert.equal(await page.run(tab), 'javascript');
      for (const [key, id] of [['ArrowRight', 'python'], ['ArrowLeft', 'javascript'], ['End', 'docker'], ['ArrowRight', 'command-line'], ['ArrowLeft', 'docker'], ['Home', 'command-line'], ['k', 'command-line'], ['ArrowRight', 'github-actions']]) {
        await page.press(key);
        assert.equal(await page.run(tab), id, key);
        assert.equal(await page.run(() => document.activeElement.id), `tab-${id}`);
      }
      await page.go(`${site.url}/`);
      assert.equal(await page.run(tab), 'github-actions');
    });

    visit('the address can name a tab', '/#rust', {}, async (page) => {
      assert.equal(await page.run(tab), 'rust');
      await page.run(() => { location.hash = '#docker'; });
      await page.until(() => !document.querySelector('#docker').hidden);
      await page.run(() => { location.hash = '#speed'; });
      await sleep(100);
      assert.equal(await page.run(tab), 'docker');
    });

    for (const [system, first] of [['Windows', 'windows'], ['macOS', 'mac linux'], ['Linux', 'mac linux']]) {
      visit(`${system} comes first on ${system}`, '/', { system }, async (page) => {
        assert.equal(await page.run(() => document.querySelector('.systems li').dataset.system), first);
      });
    }
  });

  describe('speed', { concurrency }, () => {
    for (const width of [390, 1280]) {
      visit(`nothing jumps while the page loads at ${width} pixels, and it needs no other file`, '/', { width }, async (page) => {
        await sleep(500);
        assert.ok(await page.run(() => window.shift_) < 0.01);
        assert.deepEqual(await page.run(() => performance.getEntriesByType('resource').map(({ name }) => new URL(name).pathname).filter((name) => !['/icon.svg', '/speculation.json'].includes(name))), []);
      });
    }
    visit('a page is there before the click', '/', {}, async (page) => {
      await page.point('#guides .list a');
      await sleep(1500);
      await page.click('#guides .list a');
      await page.until(() => location.pathname === '/guides/github-actions' && document.readyState === 'complete');
      assert.equal(await page.run(() => performance.getEntriesByType('navigation')[0].deliveryType), 'navigational-prefetch');
    });
  });
});
