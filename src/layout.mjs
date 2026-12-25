import { ORIGIN, PAVE, REPO, SOURCE } from './site.mjs';

export const escape = (text) => text.replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]);

/** A block of code with a copy button. `about` completes the sentence "Copy …". */
export const code = (text, about) =>
  `<div class="code"><pre tabindex="0" role="region" aria-label="${escape(about[0].toUpperCase() + about.slice(1))}" data-copy="${escape(about)}"><code>${escape(text.trim())}</code></pre></div>`;

/** A command: it wraps, so it needs no scrolling. An option such as --text stays in one piece. */
export const command = (text, about) => `<div class="code"><pre class="command" data-copy="${escape(about)}"><code>${escape(text).replace(/(?<= )-\S+/g, '<span>$&</span>')}</code></pre></div>`;

export const table = (caption, head, rows) => {
  const id = caption.toLowerCase().replace(/[^a-z]+/g, '-').slice(0, 24);
  return `<div class="scroll" role="region" aria-labelledby="${id}" tabindex="0"><table><caption id="${id}">${caption}</caption>
<thead><tr>${head.map((cell) => `<th scope="col">${cell}</th>`).join('')}</tr></thead>
<tbody>${rows.map(([first, ...rest]) => `<tr><th scope="row">${first}</th>${rest.map((cell) => `<td>${cell}</td>`).join('')}</tr>`).join('')}</tbody></table></div>`;
};

const MARK = '<svg viewBox="0 0 32 32" aria-hidden="true"><rect width="32" height="32" rx="7" fill="#14151a"/><g fill="none" stroke="#ffe04a" stroke-width="3" stroke-linecap="round"><circle cx="16" cy="16" r="8"/><path d="M8.5 23.5 23.5 8.5"/></g></svg>';

/** The whole document. `STYLE`, `SCRIPT` and `SIZE` are filled in by the build. Cloudflare takes `pave-core@v1.2.3` for an email address and hides it, except between the `email_off` comments. */
export const layout = ({ path, title, description, body, data = [], script = 'base' }) => {
  const url = ORIGIN + (path === '/' ? '/' : path);
  const nav = [['/#tools', 'Install'], ['/#guides', 'Guides'], ['/#accuracy', 'Accuracy'], ['/#projects', 'Projects']];
  return `<!DOCTYPE html>
<html lang="en">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>${title}</title>
<meta name="description" content="${escape(description)}">
<link rel="canonical" href="${url}">
<link rel="icon" href="/icon.svg" type="image/svg+xml">
<meta name="theme-color" content="#fff" media="(prefers-color-scheme: light)">
<meta name="theme-color" content="#0d0e11" media="(prefers-color-scheme: dark)">
<meta property="og:type" content="${path === '/' ? 'website' : 'article'}">
<meta property="og:site_name" content="nxf.ai">
<meta property="og:url" content="${url}">
<meta property="og:title" content="${escape(title)}">
<meta property="og:description" content="${escape(description)}">
<meta property="og:image" content="${ORIGIN}/social.png">
<meta property="og:image:alt" content="Dots that form a page of text, next to the words: Can everyone read your PDF?">
<meta name="twitter:card" content="summary_large_image">
<style>STYLE</style>
${data.length ? `<script type="application/ld+json">${JSON.stringify({ '@context': 'https://schema.org', '@graph': data })}</script>\n` : ''}</head>
<body>
<a class="skip" href="#main">Skip to the content</a>
<header><div class="wrap">
<a class="home" href="/"${path === '/' ? ' aria-current="page"' : ''}>${MARK}nxf.ai</a>
<div class="tools-row"><button type="button" id="open-search" aria-haspopup="dialog">Search <kbd>Ctrl K</kbd></button><button type="button" id="theme" aria-label="Change colors"><svg viewBox="0 0 24 24" aria-hidden="true"><circle cx="12" cy="12" r="9" fill="none" stroke="currentColor" stroke-width="2"/><path d="M12 3a9 9 0 0 1 0 18z" fill="currentColor"/></svg></button></div>
<nav aria-label="Main">${nav.map(([href, text]) => `<a href="${href}">${text}</a>`).join('')}<a href="https://github.com/nullptrerror">GitHub</a></nav>
</div></header>
<main id="main" tabindex="-1"><!--email_off-->
${body}
<!--/email_off--></main>
<footer><div class="wrap"><p>Made by <a href="https://github.com/nullptrerror">NullPtrError</a>. <a href="${PAVE}">PDF checker</a>, <a href="${REPO}">its code</a>, <a href="${SOURCE}">code of this site</a>, <a href="/privacy">privacy</a></p><p class="soft">This page: SIZE</p></div></footer>
<dialog id="search" aria-label="Search this site"><label for="query">Search pages, guides and commands</label><input id="query" type="text" role="combobox" aria-expanded="true" aria-controls="results" aria-autocomplete="list" autocomplete="off" spellcheck="false"><ul id="results" role="listbox" aria-label="Results"></ul><output></output></dialog>
<script type="module">SCRIPT:${script}</script>
</body>
</html>
`;
};
