import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { after, before, describe, test } from 'node:test';
import { readFileSync } from 'node:fs';
import { HtmlValidate } from 'html-validate';
import { build, compressed } from '../tools/build.mjs';
import { serve } from '../tools/serve.mjs';
import { WORKFLOW } from '../src/pages/guides.mjs';
import { ENTRIES, ORIGIN } from '../src/site.mjs';

const files = await build();
const pages = Object.entries(files).filter(([name]) => name.endsWith('.html'));
const all = (text, pattern) => [...text.matchAll(pattern)].map((match) => match[1]);
const fileOf = (path) => (path === '/' ? '/index.html' : path in files ? path : `${path}.html`);

describe('pages', () => {
  for (const [name, html] of pages) {
    test(`${name} fits into the first round trip of a connection`, () => assert.ok(compressed(html) < 14_000, `${compressed(html)} bytes`));

    test(`${name} is valid HTML`, async () => {
      const { results } = await new HtmlValidate({
        extends: ['html-validate:recommended', 'html-validate:document', 'html-validate:a11y'],
        // Code and tables that scroll are regions, and the results of a combobox are a listbox.
        rules: { 'long-title': 'off', 'no-trailing-whitespace': 'off', 'require-sri': 'off', 'prefer-native-element': ['error', { exclude: ['region', 'listbox'] }] },
      }).validateString(html);
      assert.deepEqual(results.flatMap(({ messages }) => messages.map(({ line, ruleId, message }) => `${line} ${ruleId}: ${message}`)), []);
    });

    test(`${name} links only to places that exist`, () => {
      for (const href of all(html, /<a [^>]*?href="([^"]+)"/g)) {
        if (!href.startsWith('/') && !href.startsWith('#')) { assert.match(href, /^https:\/\//); continue; }
        const [path, id] = href.split('#');
        const target = files[path ? fileOf(path) : name];
        assert.ok(target, `${href} does not exist`);
        if (id) assert.ok(target.includes(`id="${id}"`), `${href} has no target`);
      }
    });

    test(`${name} keeps Cloudflare from hiding a version such as pave-core@v1.2.3 as an email address`, () => {
      const open = html.replace(/<!--email_off-->[\s\S]*?<!--\/email_off-->|<(script|style)\b[\s\S]*?<\/\1>/g, '');
      assert.deepEqual(open.match(/[\w.-]+@[\w-]+\.[\w.]+/g), null);
    });

    test(`${name} has all of its parts`, () => {
      assert.doesNotMatch(html, /SCRIPT:|>STYLE<|SIZE|undefined|\[object/);
      assert.equal(all(html, /<(h1)[ >]/g).length, 1);
      assert.ok(all(html, /name="description" content="([^"]+)"/g)[0].length <= 200);
    });
  }

  test('each page has its own title and description', () => {
    for (const pattern of [/<title>([^<]+)/g, /name="description" content="([^"]+)"/g]) {
      assert.equal(new Set(pages.map(([, html]) => all(html, pattern)[0])).size, pages.length);
    }
  });

  test('the search finds only places that exist', () => {
    for (const [title, , kind, target] of ENTRIES) {
      if (kind !== 'go' || !target.startsWith('/')) continue;
      const [path, id] = target.split('#');
      assert.ok(files[fileOf(path)]?.includes(id ? `id="${id}"` : ''), title);
    }
  });

  test('the page for wrong addresses stays out of search engines', () => {
    assert.match(files['/404.html'], /name="robots" content="noindex"/);
    assert.doesNotMatch(files['/404.html'], /rel="canonical"/);
  });
});

describe('other files', () => {
  test('the sitemap and llms.txt list pages that exist', () => {
    const listed = [...all(files['/sitemap.xml'], /<loc>([^<]+)/g), ...all(files['/llms.txt'], new RegExp(`\\((${ORIGIN}[^)]+)`, 'g'))];
    assert.ok(listed.length > 8);
    for (const url of listed) assert.ok(files[fileOf(new URL(url).pathname)], url);
  });

  test('the security policy allows exactly the scripts and styles of the pages', () => {
    const [policy] = all(files['/_headers'], /Content-Security-Policy: (.+)/g);
    const hash = (text) => `'sha256-${createHash('sha256').update(text).digest('base64')}'`;
    const used = new Set(pages.flatMap(([, html]) => [...all(html, /<style>([\s\S]*?)<\/style>/g), ...all(html, /<script type="module">([\s\S]*?)<\/script>/g)].map(hash)));
    assert.deepEqual(new Set(all(policy, /('sha256-[^ ;]+)/g)), used);
    assert.doesNotMatch(policy, /unsafe/);
  });
});

test('all colours have enough contrast in both themes', () => {
  const css = readFileSync(new URL('../src/style.css', import.meta.url), 'utf8');
  const colours = Object.fromEntries([...css.matchAll(/--(\w+): (?:light-dark\((#\w+), (#\w+)\)|(#\w+));/g)].map(([, name, light, dark, both]) => [name, [light ?? both, dark ?? both]]));
  const luminance = (hex) => {
    const [r, g, b] = (hex.length === 4 ? [...hex.slice(1)].map((c) => c + c) : hex.slice(1).match(/../g)).map((c) => parseInt(c, 16) / 255).map((c) => (c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4));
    return 0.2126 * r + 0.7152 * g + 0.0722 * b;
  };
  const contrast = (a, b) => { const [low, high] = [luminance(a), luminance(b)].sort((x, y) => x - y); return (high + 0.05) / (low + 0.05); };
  for (const theme of [0, 1]) {
    for (const [front, back, least] of [['ink', 'paper', 7], ['ink', 'well', 7], ['soft', 'paper', 4.5], ['soft', 'well', 4.5], ['edge', 'paper', 3], ['edge', 'well', 3]]) {
      assert.ok(contrast(colours[front][theme], colours[back][theme]) >= least, `${front} on ${back}`);
    }
    assert.ok(contrast('#14151a', colours.marker[theme]) >= 7);
  }
});

test('the workflow of the guide runs in this repository', () => {
  const own = readFileSync(new URL('../.github/workflows/pdf-accessibility.yml', import.meta.url), 'utf8').replaceAll('\r\n', '\n');
  assert.equal(own.trim(), WORKFLOW.replace('docs/**/*.pdf', 'test/samples/*.pdf').replace('docs/drafts/**', 'test/samples/*-with-problems.pdf'));
});

describe('the local server', () => {
  let site;
  before(async () => { site = await serve(files); });
  after(() => site.close());
  const get = (path) => fetch(site.url + path, { redirect: 'manual' });

  test('serves pages without their extension, with the security headers', async () => {
    const response = await get('/guides/rust');
    assert.equal(response.status, 200);
    assert.equal(response.headers.get('content-type'), 'text/html; charset=utf-8');
    assert.match(response.headers.get('content-security-policy'), /default-src 'none'/);
    assert.equal((await get('/speculation.json')).headers.get('content-type'), 'application/speculationrules+json');
  });

  test('says 404 for a wrong address, and does not serve its settings', async () => {
    for (const path of ['/wrong', '/_headers', '/guides/']) assert.equal((await get(path)).status, 404, path);
  });

  test('redirects old addresses', async () => {
    const response = await get('/privacy-policy');
    assert.deepEqual([response.status, response.headers.get('location')], [301, '/privacy']);
  });
});
