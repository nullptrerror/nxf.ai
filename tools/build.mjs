// Builds the website into dist/. Each page is one file with its styles and its script inside, so a
// visit needs one request. `build({ minify: false })` keeps the script readable, to measure what the tests cover.
import { createHash } from 'node:crypto';
import { mkdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { brotliCompressSync } from 'node:zlib';
import { build as bundle, transform } from 'esbuild';
import guides from '../src/pages/guides.mjs';
import home from '../src/pages/home.mjs';
import { missing, privacy } from '../src/pages/small.mjs';
import { DOCS, ENTRIES, GUIDES, ORIGIN, PAVE, PROJECTS, REPO, REPORT } from '../src/site.mjs';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const read = (name) => readFileSync(join(root, name));
const hash = (text) => `'sha256-${createHash('sha256').update(text).digest('base64')}'`;
export const compressed = (content) => brotliCompressSync(content).length;

const llms = `# nxf.ai

> Open source tools by NullPtrError. The main one is PAVE, a free accessibility checker for PDFs: PDF/UA-1, PDF/UA-2 and WCAG 2.2 AA, in the browser, on the command line, in GitHub Actions, JavaScript, Python and Rust. Files are never uploaded.

One line to check a file, without an installation: \`uvx --from pave-cli pave document.pdf --text\`

## Guides

${GUIDES.map(({ path, title, text }) => `- [${title}](${ORIGIN}${path}): ${text}`).join('\n')}

## PAVE

- [Checker in the browser](${PAVE})
- [For AI assistants](${DOCS}/assistants.md): when PAVE fits, how to run it, and how to read a report
- [Findings and how to fix them](${DOCS}/findings.md)
- [Accuracy](${DOCS}/accuracy.md): results with two public sets of test files
- [Code](${REPO})
- [Report a PDF with a wrong result](${REPORT}): issues are public, so ask the owner of the file first

## Other projects

${PROJECTS.map(({ name, repo, text }) => `- [${name}](https://github.com/nullptrerror/${repo}): ${text}`).join('\n')}
`;

export async function build({ minify = true } = {}) {
  const style = (await transform(read('src/style.css').toString(), { loader: 'css', minify })).code.trim();
  const scripts = {};
  for (const name of ['base', 'home']) {
    const { outputFiles } = await bundle({
      entryPoints: [join(root, `src/client/${name}.js`)], bundle: true, format: 'esm', target: 'es2022', write: false, minify,
      charset: 'utf8', legalComments: 'none', define: { ENTRIES: JSON.stringify(ENTRIES) },
    });
    scripts[name] = outputFiles[0].text.trim().replaceAll('</script', '<\\/script');
  }

  const pages = { '/index': home, ...guides, '/privacy': privacy, '/404': missing };
  const files = {};
  for (const [path, page] of Object.entries(pages)) {
    const html = page
      .replace('<style>STYLE</style>', () => `<style>${style}</style>`)
      .replace(/<script type="module">SCRIPT:(\w+)<\/script>/, (_, name) => `<script type="module">${scripts[name]}</script>`);
    files[`${path}.html`] = html.replace('SIZE', () => `${(compressed(html) / 1000).toFixed(1)} KB`);
  }

  files['/icon.svg'] = read('src/icon.svg');
  files['/social.png'] = read('src/social.png');
  files['/llms.txt'] = llms;
  files['/robots.txt'] = `User-agent: *\nAllow: /\n\nSitemap: ${ORIGIN}/sitemap.xml\n`;
  files['/sitemap.xml'] = `<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n${['/', ...GUIDES.map(({ path }) => path), '/privacy'].map((path) => `<url><loc>${ORIGIN}${path}</loc></url>`).join('\n')}\n</urlset>\n`;
  // Links to other pages load when a visitor points at them. Browsers leave this out to save data.
  files['/speculation.json'] = JSON.stringify({ prefetch: [{ where: { href_matches: '/*' }, eagerness: 'moderate' }] });
  files['/_headers'] = `/*
  Content-Security-Policy: default-src 'none'; style-src ${hash(style)}; script-src ${Object.values(scripts).map(hash).join(' ')} https://static.cloudflareinsights.com; connect-src 'self' https://cloudflareinsights.com; img-src 'self'; base-uri 'none'; form-action 'none'; frame-ancestors 'none'
  Permissions-Policy: camera=(), geolocation=(), microphone=()
  Referrer-Policy: strict-origin-when-cross-origin
  Speculation-Rules: "/speculation.json"
  Strict-Transport-Security: max-age=31536000
  X-Content-Type-Options: nosniff
/speculation.json
  Content-Type: application/speculationrules+json
`;
  // Addresses that were used before
  files['/_redirects'] = '/privacy-policy /privacy 301\n/support /#help 302\n/contact /#help 302\n';
  return files;
}

/* node:coverage disable */
if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const files = await build();
  const dist = join(root, 'dist');
  rmSync(dist, { recursive: true, force: true });
  let all = 0;
  for (const [name, content] of Object.entries(files)) {
    const target = join(dist, name);
    mkdirSync(dirname(target), { recursive: true });
    writeFileSync(target, content);
    all += Buffer.byteLength(content);
    console.log(`${name.padEnd(32)} ${String(Buffer.byteLength(content)).padStart(7)} B  ${String(compressed(content)).padStart(6)} B compressed`);
  }
  console.log(`${'All files'.padEnd(32)} ${String(all).padStart(7)} B`);
}
