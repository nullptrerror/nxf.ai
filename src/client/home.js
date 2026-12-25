// On the home page: the dots, and the choice of a tool.
import { calm, make, memory } from './base.js';
import { COUNT, Field, files, marker, page, scattered } from './dots.js';

// Dots. Each figure draws only while it is visible and something moves; at rest it costs nothing.
const VIEWS = { scattered, page, rules: () => files(240, 1), techniques: () => files(39, 11) };

for (const figure of document.querySelectorAll('figure[data-start]')) {
  const canvas = figure.querySelector('canvas');
  const context = canvas.getContext('2d');
  const field = new Field(VIEWS[figure.dataset.start]());
  let pointer = null;
  let frame = 0;
  let last = 0;
  let visible = false;
  let size = 0;
  let time = Infinity;

  const circles = (list) => {
    context.beginPath();
    for (const [i, r] of list) {
      context.moveTo((field.x[i] + r) * size, field.y[i] * size);
      context.arc(field.x[i] * size, field.y[i] * size, Math.max(0, r) * size, 0, 7);
    }
  };
  const draw = () => {
    const style = getComputedStyle(canvas);
    const dots = Array.from(field.r, (r, i) => [i, r]);
    const rings = dots.filter(([i]) => field.goal[i].ring);
    const read = (figure.dataset.reads && marker(time)) || [];
    const marked = new Set(read.map(([place]) => field.order[place]));
    context.clearRect(0, 0, size, size);
    context.fillStyle = style.getPropertyValue('--marker');
    circles([...rings.map(([i, r]) => [i, r * 2.1]), ...read.map(([place, part]) => [field.order[place], part * 0.028])]);
    context.fill();
    context.fillStyle = style.color;
    circles(dots.filter(([i]) => !field.goal[i].ring && !marked.has(i)));
    context.fill();
    context.fillStyle = context.strokeStyle = '#14151a';
    circles(dots.filter(([i]) => marked.has(i)));
    context.fill();
    context.lineWidth = size * 0.007;
    circles(rings);
    context.stroke();
  };
  const tick = (now) => {
    const passed = Math.max(0, now - last) / 1000;
    time += passed;
    const moving = field.step(passed, pointer) || (figure.dataset.reads && marker(time));
    last = now;
    draw();
    frame = moving && visible ? requestAnimationFrame(tick) : 0;
  };
  const wake = () => {
    if (calm.matches) { time = Infinity; field.jump(); draw(); return; }
    if (frame || !visible) return;
    last = performance.now();
    frame = requestAnimationFrame(tick);
  };

  const buttons = [...figure.querySelectorAll('button')];
  const caption = figure.querySelector('[role=status]');
  const move = (button) => { time = 0; field.go(VIEWS[button.dataset.view]()); wake(); };
  const look = (button) => {
    buttons.forEach((other) => other.setAttribute('aria-pressed', other === button));
    caption.textContent = button.dataset.text;
    canvas.setAttribute('aria-label', button.dataset.alt);
    move(button);
  };
  buttons.forEach((button) => button.addEventListener('click', () => look(button)));

  new ResizeObserver(([entry]) => {
    size = Math.round(entry.contentRect.width * devicePixelRatio);
    canvas.width = canvas.height = size;
    draw();
  }).observe(canvas);
  let first = true;
  new IntersectionObserver(([entry]) => {
    visible = entry.isIntersecting;
    if (visible && first) { first = false; move(buttons.find((button) => button.getAttribute('aria-pressed') === 'true')); }
    if (visible) wake();
  }, { threshold: 0.35 }).observe(canvas);

  const push = (event) => {
    if (event.pointerType !== 'mouse' || calm.matches) return;
    const box = canvas.getBoundingClientRect();
    pointer = { x: (event.clientX - box.x) / box.width, y: (event.clientY - box.y) / box.height };
    wake();
  };
  canvas.addEventListener('pointermove', push);
  canvas.addEventListener('pointerleave', () => { pointer = null; wake(); });
  // Colors can change while nothing moves.
  new MutationObserver(draw).observe(document.documentElement, { attributeFilter: ['data-theme'] });
  matchMedia('(prefers-color-scheme: dark)').addEventListener('change', draw);
  calm.addEventListener('change', wake);
}

// Tools: a row of tabs. The page opens the tool that was used last, or the one that the address names.
const panels = [...document.querySelectorAll('.tool')];
const tabs = panels.map((panel) => {
  const tab = make('button', { type: 'button', role: 'tab', id: `tab-${panel.id}` }, panel.querySelector('h3').textContent);
  tab.setAttribute('aria-controls', panel.id);
  panel.setAttribute('role', 'tabpanel');
  panel.setAttribute('aria-labelledby', tab.id);
  panel.querySelector('h3').hidden = true;
  return tab;
});
const select = (index, focus) => {
  tabs.forEach((tab, i) => {
    tab.setAttribute('aria-selected', i === index);
    tab.tabIndex = i === index ? 0 : -1;
    panels[i].hidden = i !== index;
  });
  if (focus) { tabs[index].focus(); memory.set('tool', panels[index].id); }
};
const tablist = make('div', { className: 'tabs', role: 'tablist' }, ...tabs);
tablist.setAttribute('aria-label', 'Ways to use PAVE');
tabs.forEach((tab, i) => tab.addEventListener('click', () => select(i, true)));
tablist.addEventListener('keydown', (event) => {
  const now = tabs.indexOf(document.activeElement);
  const next = { ArrowRight: now + 1, ArrowLeft: now - 1, Home: 0, End: tabs.length - 1 }[event.key];
  if (next === undefined) return;
  event.preventDefault();
  select((next + tabs.length) % tabs.length, true);
});
panels[0].before(tablist);

const named = () => panels.findIndex((panel) => `#${panel.id}` === location.hash);
addEventListener('hashchange', () => { if (named() >= 0) select(named()); });
const used = panels.findIndex((panel) => panel.id === memory.get('tool'));
select(Math.max(0, named(), named() < 0 ? used : 0));

// Installation: the line for this computer comes first.
const platform = navigator.userAgentData?.platform ?? navigator.platform;
const system = /win/i.test(platform) ? 'windows' : /mac/i.test(platform) ? 'mac' : 'linux';
const mine = document.querySelector(`[data-system~=${system}]`);
mine.parentElement.prepend(mine);
