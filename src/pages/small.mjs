import { layout } from '../layout.mjs';
import { GUIDES, PAVE, REPO, SOURCE } from '../site.mjs';

export const privacy = layout({
  path: '/privacy',
  title: 'Privacy | nxf.ai',
  description: 'What nxf.ai knows about its visitors: how many there are, but not who. No cookies, no ads, no accounts.',
  body: `<article class="wrap article"><h1>Privacy</h1>
<p class="lead">This site counts visits, but does not know who you are. It has no cookies, no ads and no accounts.</p>
<h2>What is counted</h2>
<p>Cloudflare hosts nxf.ai and counts its visits with <a href="https://www.cloudflare.com/web-analytics/">Cloudflare Web Analytics</a>: which page was opened, how fast it was, the site you came from, your country, and your type of browser and device. Like any host, Cloudflare also sees your IP address when it delivers a page. <a href="https://www.cloudflare.com/privacypolicy/">Cloudflare’s privacy policy</a> says what it does with that.</p>
<h2>What stays in your browser</h2>
<p>If you change the colors or pick a tool, your browser remembers it for your next visit. This is not sent to anyone. Clear the data of this site to forget it.</p>
<h2>The PDF checker</h2>
<p><a href="${PAVE}">pave.nxf.ai</a> does not count visits. It checks files on your computer and does not upload them.</p>
<h2>Questions</h2>
<p>Ask in the <a href="${SOURCE}/issues">issues of this site</a>. They are public.</p>
<p class="soft">Last changed on December 25, 2026.</p></article>`,
});

export const missing = layout({
  path: '/404',
  title: 'Page not found | nxf.ai',
  description: 'There is no page at this address.',
  body: `<article class="wrap article"><h1>There is no page here</h1>
<p class="lead">The address may have a typo, or the page is gone.</p>
<p>You may be looking for one of these:</p>
<ul><li><a href="/">The home page</a></li><li><a href="${PAVE}">The PDF checker</a></li>${GUIDES.map(({ path, title }) => `<li><a href="${path}">${title}</a></li>`).join('')}<li><a href="${REPO}">PAVE on GitHub</a></li></ul></article>`,
}).replace(/<link rel="canonical"[^>]*>\n/, '<meta name="robots" content="noindex">\n');
