import { code, command, escape, layout, table } from '../layout.mjs';
import { ACCURACY, DOCS, GUIDES, ORIGIN, PAVE, PROJECTS, REPO, REPORT, SPEED, VERSION } from '../site.mjs';

const { rules, techniques } = ACCURACY;
const share = (part, all) => `${part} of ${all}`;

// The start of what pave 0.3.1 prints for a sample of pave.nxf.ai. A test compares it with the program.
export const SAMPLE = 'open-day-with-problems.pdf';
export const OUTPUT = `open-day-with-problems.pdf, 1 page

PDF/UA-1     failed (3 errors)
WCAG 2.2 AA  failed (2 errors)
Quality      no errors found (1 warning)

Errors
  Heading is more than one level below the heading before it
    heading-levels/skipped (PDF/UA): 1 place, page 1
    Heading jumped from H1 to H3
  Link has no description (/Contents)
    link-description/missing (PDF/UA): 1 place, page 1
    Link to "https://example.org/garden"
  Figure has no alternative text
    figure-alt/missing (PDF/UA, WCAG): 1 place, page 1`;

const view = (name, text, alt, label, on) => `<button type="button" data-view="${name}" aria-pressed="${on}" data-alt="${alt}" data-text="${text}">${label}</button>`;
const tool = (id, name, text, ...blocks) => `<section class="tool" id="${id}"><h3>${name}</h3><p>${text}</p>${blocks.join('')}</section>`;

export default layout({
  path: '/',
  script: 'home',
  title: 'PAVE: free, open source accessibility checker for PDFs | nxf.ai',
  description: 'Check PDFs against PDF/UA and WCAG 2.2 AA in the browser, on the command line, in GitHub Actions, JavaScript, Python and Rust. Free, open source, and nothing is uploaded.',
  data: [
    { '@type': 'WebSite', '@id': `${ORIGIN}/#site`, name: 'nxf.ai', alternateName: 'NullPtrError', url: `${ORIGIN}/`, publisher: { '@id': `${ORIGIN}/#me` } },
    { '@type': 'Person', '@id': `${ORIGIN}/#me`, name: 'NullPtrError', url: `${ORIGIN}/`, sameAs: ['https://github.com/nullptrerror'] },
    { '@type': 'SoftwareApplication', name: 'PAVE', url: PAVE, applicationCategory: 'DeveloperApplication', operatingSystem: 'Windows, macOS, Linux, Web', softwareVersion: VERSION, license: 'https://www.mozilla.org/MPL/2.0/', offers: { '@type': 'Offer', price: 0, priceCurrency: 'USD' }, author: { '@id': `${ORIGIN}/#me` }, sameAs: [REPO, 'https://crates.io/crates/pave-core', 'https://www.npmjs.com/package/@nxf/pave-core', 'https://pypi.org/project/pave-cli/'] },
  ],
  body: `<section class="wrap hero">
<div class="stack">
<h1>Can <mark>everyone</mark> read your PDF?</h1>
<p class="lead">PAVE finds what stops people who use a screen reader, need stronger contrast or work without a mouse. It is free and open source, and your files stay on your computer.</p>
<a class="button" href="${PAVE}">Check a PDF in the browser</a>
<p>Or on the command line, without installing it:</p>
${command('uvx --from pave-cli pave document.pdf --text', 'the command to check a PDF')}
</div>
<figure data-start="scattered" data-reads="yes">
<canvas role="img" aria-label="The same dots, now in lines: a heading, paragraphs and a list."></canvas>
<div class="choice" role="group" aria-label="What a screen reader gets">
${view('scattered', 'Without tags, a PDF is a pile of text pieces. A screen reader has to guess what comes next.', 'Dots spread over an area without any order.', 'PDF without tags', false)}
${view('page', 'With tags, the same pieces have an order: a heading, a paragraph, a list. That is what gets read out.', 'The same dots, now in lines: a heading, paragraphs and a list.', 'PDF with tags', true)}
</div>
<p class="soft" role="status">With tags, the same pieces have an order: a heading, a paragraph, a list. That is what gets read out.</p>
</figure>
</section>

<section id="tools"><div class="wrap split">
<div class="stack"><h2>Use it where your PDFs are</h2><p>Each version runs the same checks and writes the same report.</p></div>
<div class="tools">
${tool('command-line', 'Command line', 'A single program for Windows, macOS and Linux. <a href="/guides/python">Guide</a>',
    command('uvx --from pave-cli pave document.pdf --text', 'the command to run PAVE once'),
    `<p>To keep it, install it:</p><ul class="systems"><li data-system="windows"><span>Windows, with Scoop</span>${command('scoop bucket add pave https://github.com/nullptrerror/pave-core\nscoop install pave/pave', 'the installation for Windows')}</li><li data-system="mac linux"><span>macOS and Linux, with Homebrew</span>${command('brew tap nullptrerror/pave https://github.com/nullptrerror/pave-core\nbrew install nullptrerror/pave/pave', 'the installation for macOS and Linux')}</li></ul>`)}
${tool('github-actions', 'GitHub Actions', 'Fails the job if a PDF does not meet the standards, and says why. <a href="/guides/github-actions">Guide</a>',
    code(`- uses: nullptrerror/pave-core@v${VERSION}\n  with:\n    files: docs/**/*.pdf`, 'the step for GitHub Actions'))}
${tool('javascript', 'JavaScript', 'WebAssembly with types, for browsers and Node.js. <a href="/guides/javascript">Guide</a>',
    command('npm install @nxf/pave-core', 'the installation for JavaScript'),
    code("import init, { scan_pdf } from '@nxf/pave-core';\n\nawait init();\nconst bytes = new Uint8Array(await file.arrayBuffer());\nconst report = scan_pdf(bytes, file.name);", 'the example for JavaScript'))}
${tool('python', 'Python', 'The program comes with pip, and a script reads its JSON report. <a href="/guides/python">Guide</a>', command('pip install pave-cli', 'the installation for Python'))}
${tool('rust', 'Rust', 'Takes bytes, returns a report, and has no <code>unsafe</code> code of its own. <a href="/guides/rust">Guide</a>',
    command('cargo add pave-core', 'the installation for Rust'),
    code('let report = Scanner::scan_bytes(&bytes, "document.pdf", None)?;\nprintln!("{}", report.results.pdfua.status);', 'the example for Rust'))}
${tool('docker', 'Docker', 'For x86-64 and ARM.', command('docker run --rm -v "$PWD:/work:ro" ghcr.io/nullptrerror/pave document.pdf --text', 'the command for Docker'))}
</div></div></section>

<section><div class="wrap split">
<div class="stack"><h2>It names the problem and the place</h2><p>Each finding has a fixed id, a page, and the clause of the standard behind it. <a href="${DOCS}/findings.md">Look up any finding</a> to see how to fix it.</p></div>
<div class="code output"><pre tabindex="0" role="region" aria-label="Result of a check"><code>$ pave ${SAMPLE} --text
${escape(OUTPUT)}
  …</code></pre></div>
</div></section>

<section id="accuracy" class="night"><div class="wrap hero">
<div class="stack"><h2>${rules.noticed} of ${rules.wrong} broken files noticed</h2>
<p>Others made these test files and decided which ones are wrong. Every dot is a file that breaks a rule of PDF/UA. The ring is the one that PAVE did not notice.</p>
<p>It misses more when a mistake takes understanding, such as a paragraph tagged as a heading: there it noticed ${techniques.noticed} of ${techniques.wrong}.</p>
${table('Results with two public sets of test files', ['Set', 'Wrong files noticed', 'Right files accepted'], [
    ['veraPDF corpus, PDF/UA', share(rules.noticed, rules.wrong), share(rules.accepted, rules.right)],
    ['Techniques for accessible PDF', share(techniques.noticed, techniques.wrong), share(techniques.accepted, techniques.right)],
  ])}
<p class="soft">Small test files say little about real documents, and both sets were used during development. <a href="${DOCS}/accuracy.md">Every difference is explained, and you can run it yourself</a>.</p></div>
<figure data-start="page">
<canvas role="img" aria-label="A grid of ${rules.wrong} dots. One of them is a ring."></canvas>
<div class="choice" role="group" aria-label="Set of test files">
${view('rules', `${rules.wrong} files, 1 missed. These mistakes can be checked by a program.`, `A grid of ${rules.wrong} dots. One of them is a ring.`, 'Rules', true)}
${view('techniques', `${techniques.wrong} files, ${techniques.wrong - techniques.noticed} missed. Many of these mistakes need someone who understands the page.`, `A grid of ${techniques.wrong} dots. ${techniques.wrong - techniques.noticed} of them are rings.`, 'Understanding', false)}
</div>
<p class="soft" role="status">${rules.wrong} files, 1 missed. These mistakes can be checked by a program.</p>
</figure>
</div></section>

<section id="speed"><div class="wrap split">
<div class="stack"><h2>Thousands of pages in seconds</h2><p>These are the times of the WebAssembly version. The command line program is faster and uses all cores.</p></div>
<div class="stack">${table('Median of five scans in Node.js on a GitHub computer', ['Document', 'Size', 'Time', 'Memory'], SPEED)}
<p class="soft">A change that makes scans much slower fails its <a href="${DOCS}/benchmark.md">benchmark</a> before it is merged.</p></div>
</div></section>

<section id="guides"><div class="wrap split">
<div class="stack"><h2>Guides</h2><p>Short, with code that was run before it was published.</p></div>
<ul class="list">${GUIDES.map(({ path, name, text }) => `<li><a href="${path}">${name}</a><span>${text}</span></li>`).join('')}</ul>
</div></section>

<section id="code"><div class="wrap split">
<div class="stack"><h2>Read the code</h2><p>Everything is public, including what does not work yet.</p></div>
<ul class="list">
<li><a href="${REPO}">pave-core</a><span>The checks, the command line program and the packages, in Rust</span></li>
<li><a href="https://github.com/nullptrerror/pave-lens">pave-lens</a><span>The checker in the browser</span></li>
<li><a href="${REPO}/actions/workflows/ci.yml">Test runs</a><span>Each change, on Linux, macOS and Windows</span></li>
<li><a href="${DOCS}/limits.md">Limits</a><span>What is not checked, and when a scan stops</span></li>
<li><a href="${REPO}/blob/main/CHANGELOG.md">Changelog</a><span>What changed in each version</span></li>
</ul>
</div></section>

<section id="projects"><div class="wrap split">
<div class="stack"><h2>Other projects</h2></div>
<ul class="list">${PROJECTS.map(({ name, repo, text }) => `<li><a href="https://github.com/nullptrerror/${repo}">${name}</a><span>${text}</span></li>`).join('')}</ul>
</div></section>

<section id="help"><div class="wrap split">
<div class="stack"><h2>Found a PDF that PAVE gets wrong?</h2></div>
<div class="stack"><p class="lead"><a href="${REPORT}">Send it with this form</a>. It becomes a test, so the same mistake does not come back. The form is public, so only send files that anyone may see.</p>
<p>If PAVE helps you, <a href="${REPO}">a star on GitHub</a> helps others find it.</p></div>
</div></section>`,
});
