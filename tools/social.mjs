// Draws src/social.png, the picture that a shared link shows. Run it after a change: node tools/social.mjs
import { writeFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { page as dots } from '../src/client/dots.js';
import { launch } from '../test/chrome.mjs';

const circles = dots().map(({ x, y, r }, i) => `${i >= 38 && i < 58 ? `<circle cx="${x}" cy="${y}" r=".027" fill="#ffe04a"/>` : ''}<circle cx="${x}" cy="${y}" r="${r}"/>`)
  .sort((a, b) => b.includes('#ffe04a') - a.includes('#ffe04a')).join('');
const html = `<!DOCTYPE html><style>
body { margin: 0; width: 1200px; height: 630px; display: grid; grid-template-columns: 1fr 470px; gap: 50px; align-items: center; box-sizing: border-box; padding: 60px 70px; font-family: "Segoe UI Variable Display", system-ui, sans-serif; color: #14151a; background: #fff }
h1 { font-size: 80px; line-height: 1.06; letter-spacing: -.03em; margin: 0 0 36px; font-weight: 650 }
mark { background: linear-gradient(100deg, transparent 1%, #ffe04a 3% 97%, transparent 99%) 0 62% / 100% 84% no-repeat; color: inherit; padding-inline: .12em; margin-left: -.1em }
p { font-size: 34px; line-height: 1.35; margin: 0 }</style>
<div><h1>Can <mark>everyone</mark> read your PDF?</h1><p>PAVE, a free and open source accessibility checker for PDFs</p></div><svg viewBox="0 0 1 1" fill="#14151a">${circles}</svg>`;

const chrome = await launch();
const page = await chrome.open(`data:text/html;charset=utf-8,${encodeURIComponent(html)}`, { width: 1200, height: 630 });
writeFileSync(fileURLToPath(new URL('../src/social.png', import.meta.url)), await page.shot());
await chrome.close();
