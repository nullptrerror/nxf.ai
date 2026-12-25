import { code, command, layout, table } from '../layout.mjs';
import { DOCS, GUIDES, ORIGIN, PAVE, REPO, VERSION } from '../site.mjs';

export const WORKFLOW = `name: PDF accessibility
on: [push, pull_request]
permissions:
  contents: read
jobs:
  pdfs:
    runs-on: ubuntu-latest
    steps:
      - uses: actions/checkout@v7
      - uses: nullptrerror/pave-core@v${VERSION}
        with:
          files: |
            docs/**/*.pdf
            !docs/drafts/**
          standards: pdfua wcag`;

export const PYTHON = `import json
import subprocess
import sys


def scan(path):
    """Returns PAVE's report about a PDF."""
    result = subprocess.run(["pave", path], capture_output=True, encoding="utf-8")
    if result.returncode:
        raise RuntimeError(result.stderr.strip())
    return json.loads(result.stdout)


report = scan(sys.argv[1])
print("PDF/UA:", report["results"]["pdfua"]["status"])
print("WCAG:", report["results"]["wcag"]["status"])
for issue in report["issues"]:
    if issue["status"] == "failed":
        print(issue["id"], "on pages", ", ".join(issue["pages"]))`;

export const NODE = `// scan-file.mjs
import { readFileSync } from 'node:fs';
import { initSync, scan_pdf } from '@nxf/pave-core';

const wasm = import.meta.resolve('@nxf/pave-core/pave_wasm_bg.wasm');
initSync({ module: readFileSync(new URL(wasm)) });

const path = process.argv[2];
const { results, issues } = scan_pdf(readFileSync(path), path);
console.log('PDF/UA:', results.pdfua.status);
console.log('WCAG:', results.wcag.status);
for (const { id, status, pages } of issues) {
  if (status === 'failed') console.log(id, 'on pages', Object.keys(pages).join(', '));
}`;

export const WORKER = `// pave-worker.js
import init, { scan_pdf } from '@nxf/pave-core';

const ready = init();

self.onmessage = async ({ data: file }) => {
  try {
    await ready;
    const bytes = new Uint8Array(await file.arrayBuffer());
    self.postMessage({ report: scan_pdf(bytes, file.name) });
  } catch (error) {
    self.postMessage({ error: String(error) });
  }
};`;

export const PAGE = `const worker = new Worker(new URL('./pave-worker.js', import.meta.url), { type: 'module' });
worker.onmessage = ({ data }) => console.log(data.error ?? data.report.results);

document.querySelector('input[type=file]').onchange = (event) => {
  worker.postMessage(event.target.files[0]);
};`;

export const RUST = `use pave_core::Scanner;

fn main() -> Result<(), Box<dyn std::error::Error>> {
    let path = std::env::args().nth(1).ok_or("Give the path of a PDF")?;
    let report = Scanner::scan_bytes(&std::fs::read(&path)?, &path, None)?;

    println!("PDF/UA: {}", report.results.pdfua.status);
    println!("WCAG: {}", report.results.wcag.status);
    for issue in &report.issues {
        println!("{} ({}): {}", issue.id, issue.occurrence_count, issue.caption);
    }
    Ok(())
}`;

const limits = `<h2>What a pass means</h2>
<p>A pass means that PAVE found no failure. It does not mean that the PDF conforms to a standard or a law. A program can see that a picture has a description, but not whether the description is right. The report lists the WCAG criteria that a person still has to check.</p>
<p>See <a href="${DOCS}/findings.md">all findings and how to fix them</a>, <a href="${DOCS}/laws.md">what the ADA, Section 508 and EN 301 549 ask for</a>, or <a href="${PAVE}">check a single file in the browser</a>.</p>`;

const guide = (index, description, body) => {
  const { path, title } = GUIDES[index];
  const others = GUIDES.filter((other) => other.path !== path);
  return layout({
    path, title: `${title} | nxf.ai`, description,
    data: [{ '@type': 'TechArticle', headline: title, description, url: ORIGIN + path, author: { '@type': 'Person', name: 'NullPtrError', url: `${ORIGIN}/` }, about: { '@type': 'SoftwareApplication', name: 'PAVE', url: PAVE, applicationCategory: 'DeveloperApplication', operatingSystem: 'Windows, macOS, Linux, Web' } }],
    body: `<article class="wrap article"><h1>${title}</h1>${body}${limits}
<h2>Other guides</h2><ul>${others.map((other) => `<li><a href="${other.path}">${other.title}</a></li>`).join('')}</ul></article>`,
  });
};

export default {
  '/guides/github-actions': guide(0, 'Add one step to a workflow, and a pull request fails when a PDF breaks PDF/UA or WCAG 2.2 AA. With the full file, its options and common errors.', `
<p class="lead">Add one step, and a pull request fails when one of its PDFs is not accessible. The log says what is wrong and on which page.</p>
<h2>The workflow</h2>
<p>Save this as <code>.github/workflows/pdf-accessibility.yml</code>, and change the paths to yours:</p>
${code(WORKFLOW, 'the workflow')}
<p>The summary of the job shows a result for each file. The action runs on Linux, macOS and Windows, and the PDFs are not sent anywhere.</p>
<h2>Options</h2>
${table('Inputs of the action', ['Input', 'Meaning'], [
    ['<code>files</code>', 'Names and patterns, one on each line. A line that starts with <code>!</code> leaves files out.'],
    ['<code>standards</code>', 'What each file has to meet: <code>pdfua</code>, <code>wcag</code> or <code>quality</code>. The default is <code>pdfua wcag</code>.'],
    ['<code>version</code>', 'The version of PAVE. The default is the version of the action.'],
  ])}
<h2>If your PDFs are built in the same workflow</h2>
<p>Put the step after the one that builds them, and name the output folder in <code>files</code>. Without <code>files</code>, the action only installs the program <code>pave</code>, and later steps can use it.</p>
<h2>If many old files fail</h2>
<p>Start with <code>standards: wcag</code>, or leave out old folders with <code>!</code>. New files are then checked from the first day, and you can fix the old ones one folder at a time.</p>
<h2>If no file is found</h2>
<p>A pattern without a file is an error. So a wrong path does not look like a success.</p>`),

  '/guides/python': guide(1, 'Check a PDF against PDF/UA and WCAG 2.2 AA with one command, or read the JSON report in a Python script. Works on Windows, macOS and Linux.', `
<p class="lead">One command tells you whether a PDF is accessible. A few lines of Python do it for thousands.</p>
<h2>Check a file without installing anything</h2>
<p>This needs <a href="https://docs.astral.sh/uv/">uv</a>, which downloads the program and runs it:</p>
${command('uvx --from pave-cli pave document.pdf --text', 'the command to check a PDF')}
<h2>Install it</h2>
${command('pip install pave-cli', 'the installation')}
${code('pave document.pdf --text             # summary for people\npave document.pdf -o report.json     # full report\npave docs/*.pdf --check wcag         # one line for each file', 'the examples')}
${table('Exit codes', ['Code', 'Meaning'], [
    ['0', 'All files were scanned. With <code>--check</code>, all of them passed.'],
    ['1', 'A file could not be scanned, or an option is wrong.'],
    ['2', 'With <code>--check</code>: a file failed, or could not be fully checked.'],
  ])}
<h2>Read the report in Python</h2>
<p>The package installs a program, not a module. Run it and read the JSON that it prints:</p>
${code(PYTHON, 'the Python script')}
<p>Compare the <code>id</code> of a finding, not its text, which may be reworded. <a href="${DOCS}/report.md">All fields of the report</a> are documented.</p>`),

  '/guides/javascript': guide(2, 'Check PDFs against PDF/UA and WCAG 2.2 AA with a WebAssembly package that has TypeScript types. In Node.js, or in the browser without an upload.', `
<p class="lead">The npm package checks a PDF where it already is: in the visitor’s browser, or on your server. Nothing is uploaded.</p>
${command('npm install @nxf/pave-core', 'the installation')}
<h2>In Node.js</h2>
${code(NODE, 'the script for Node.js')}
${command('node scan-file.mjs document.pdf', 'the command to run the script')}
<h2>In the browser</h2>
<p>A scan blocks its thread until it is done, so run it in a worker. Then the page still reacts while a long file is checked:</p>
${code(WORKER, 'the worker')}
${code(PAGE, 'the code for the page')}
<p>Your bundler needs to support workers and <code>new URL(…, import.meta.url)</code>, as Vite and webpack do.</p>
<h2>Types</h2>
<p>The package has TypeScript declarations. The report is a <code>ScanReport</code>, and <code>scan_pdf</code> throws if a file cannot be read as a PDF.</p>
<h2>How long it takes</h2>
<p>About 0.1 seconds for 12 pages, and 4 seconds for thousands. For many files on a server, the <a href="/guides/python">command line program</a> is faster.</p>`),

  '/guides/rust': guide(3, 'Check PDFs against PDF/UA and WCAG 2.2 AA with a Rust crate that takes bytes and returns a report. No unsafe code of its own, no network, no files.', `
<p class="lead">The crate takes the bytes of a PDF and returns a report. It reads no files and sends nothing over the network.</p>
${command('cargo add pave-core', 'the installation')}
<h2>Scan a file</h2>
${code(RUST, 'the Rust program')}
<p>Build it with <code>--release</code>. A debug build takes much longer to scan.</p>
<h2>Files from other people</h2>
<p>No file should make the crate panic or use memory without a limit, and it has no <code>unsafe</code> code of its own. If only a part could be checked, you get a report in which <code>scan.engine_completed</code> is <code>false</code>, and <code>scan.errors</code> says what is missing.</p>
<h2>Smaller builds</h2>
<p>The feature <code>cjk</code> is on by default. It adds 650 KB of character maps for Chinese, Japanese and Korean fonts. Keep it if you scan files from other people.</p>
<p>The reference is on <a href="https://docs.rs/pave-core">docs.rs</a>, and the code is in <a href="${REPO}">pave-core</a>.</p>`),
};
