// On every page: theme, copy buttons and the search dialog. Without JavaScript, the page has all of
// its content, and these controls are not there.
import { search } from './search.js';

/* global ENTRIES */
const root = document.documentElement;
export const calm = matchMedia('(prefers-reduced-motion: reduce)');
const dark = matchMedia('(prefers-color-scheme: dark)');

/** Storage can be blocked. The page then works, but remembers nothing. */
export const memory = {
  get(key) { try { return localStorage.getItem(key); } catch { return null; } },
  set(key, value) { try { localStorage.setItem(key, value); } catch { /* not remembered */ } },
};

export const make = (tag, properties, ...children) => {
  const element = Object.assign(document.createElement(tag), properties);
  element.append(...children);
  return element;
};

const status = make('p', { className: 'hidden', role: 'status' });
document.body.append(status);
const say = (text) => { status.textContent = text; };

/** Changes the page in a view transition, if the browser has them and motion is welcome. */
export const transition = (change) => {
  if (document.startViewTransition && !calm.matches) document.startViewTransition(change);
  else change();
};

// Theme
const themeButton = document.querySelector('#theme');
const isDark = () => (root.dataset.theme ? root.dataset.theme === 'dark' : dark.matches);
const label = () => themeButton.setAttribute('aria-label', isDark() ? 'Use light colors' : 'Use dark colors');
const setTheme = (theme) => { root.dataset.theme = theme; label(); };
const flipTheme = () => {
  const theme = isDark() ? 'light' : 'dark';
  // A choice that equals the system's is no choice: the page follows the system again.
  memory.set('theme', theme === (dark.matches ? 'dark' : 'light') ? '' : theme);
  transition(() => setTheme(theme));
  say(theme === 'dark' ? 'Dark colors' : 'Light colors');
};
const remembered = memory.get('theme');
if (remembered) root.dataset.theme = remembered;
label();
themeButton.addEventListener('click', flipTheme);
dark.addEventListener('change', () => { if (!memory.get('theme')) delete root.dataset.theme; label(); });

// Copy buttons
export const copy = async (text, done, failed) => {
  try { await navigator.clipboard.writeText(text); done(); } catch { failed(); }
};
for (const pre of document.querySelectorAll('pre[data-copy]')) {
  const button = make('button', { type: 'button', className: 'copy' }, 'Copy');
  const about = pre.dataset.copy;
  button.setAttribute('aria-label', `Copy ${about}`);
  let timer;
  button.addEventListener('click', () => copy(pre.textContent, () => {
    button.textContent = 'Copied';
    say(`Copied ${about}`);
    clearTimeout(timer);
    timer = setTimeout(() => { button.textContent = 'Copy'; }, 2000);
  }, () => {
    getSelection().selectAllChildren(pre);
    say('The browser does not allow copying. The text is selected, so you can copy it yourself.');
  }));
  pre.after(button);
}

// Search
const dialog = document.querySelector('#search');
const input = dialog.querySelector('input');
const list = dialog.querySelector('ul');
const empty = dialog.querySelector('output');
const actions = { theme: flipTheme };
let current = 0;
let found = [];

const mark = (index) => {
  const options = [...list.children];
  current = (index + options.length) % options.length || 0;
  options.forEach((option, i) => option.setAttribute('aria-selected', i === current));
  options[current]?.scrollIntoView({ block: 'nearest' });
  if (options.length) input.setAttribute('aria-activedescendant', options[current].id);
  else input.removeAttribute('aria-activedescendant');
};
const choose = ([, , kind, target]) => {
  dialog.close();
  if (kind === 'copy') copy(target, () => say(`Copied: ${target}`), () => say(`Not copied. The command is: ${target}`));
  else if (kind === 'do') actions[target]();
  else location.assign(target);
};
const show = () => {
  found = search(input.value, ENTRIES);
  list.replaceChildren(...found.map((entry, i) => {
    const option = make('li', { id: `option-${i}`, role: 'option' }, make('span', {}, entry[0]), make('small', {}, { copy: 'Copy', do: 'Switch' }[entry[2]] ?? (entry[3].startsWith('/') ? 'Page' : 'Link')));
    option.addEventListener('click', () => choose(entry));
    return option;
  }));
  empty.textContent = found.length ? '' : `Nothing here matches “${input.value}”.`;
  mark(0);
};
const open = () => { input.value = ''; show(); dialog.showModal(); };

const mac = /mac|iphone|ipad/i.test(navigator.userAgentData?.platform ?? navigator.platform);
const opener = document.querySelector('#open-search');
opener.querySelector('kbd').textContent = mac ? '⌘ K' : 'Ctrl K';
opener.addEventListener('click', open);
addEventListener('keydown', (event) => {
  if (event.key.toLowerCase() === 'k' && (mac ? event.metaKey : event.ctrlKey)) {
    event.preventDefault();
    if (dialog.open) dialog.close(); else open();
  }
});
input.addEventListener('input', show);
input.addEventListener('keydown', (event) => {
  const step = { ArrowDown: 1, ArrowUp: -1 }[event.key];
  if (step) { event.preventDefault(); mark(current + step); }
  if (event.key === 'Enter') {
    event.preventDefault();
    if (found.length) choose(found[current]);
  }
});
// A click beside the dialog closes it, like Escape does.
dialog.addEventListener('click', (event) => { if (event.target === dialog) dialog.close(); });
