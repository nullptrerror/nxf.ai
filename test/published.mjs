// Runs the code of the guides with the published packages, and compares the facts on this site with
// their sources. Needs a connection, uv and Rust: npm run test:published
import assert from 'node:assert/strict';
import { execFile } from 'node:child_process';
import { mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { createServer } from 'node:http';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { after, describe, test } from 'node:test';
import { setTimeout as sleep } from 'node:timers/promises';
import { fileURLToPath } from 'node:url';
import { build as bundle } from 'esbuild';
import { NODE, PAGE, PYTHON, RUST, WORKER } from '../src/pages/guides.mjs';
import { OUTPUT, SAMPLE } from '../src/pages/home.mjs';
import { ACCURACY, SPEED, VERSION } from '../src/site.mjs';
import { launch } from './chrome.mjs';

const root = fileURLToPath(new URL('..', import.meta.url));
const samples = join(root, 'test/samples');
const folder = mkdtempSync(join(tmpdir(), 'nxf-samples-'));
after(() => rmSync(folder, { recursive: true, force: true }));

const run = (program, args, env = {}) => new Promise((resolve) => {
  execFile(program, args, { cwd: samples, encoding: 'utf8', env: { ...process.env, ...env } }, (error, stdout, stderr) => resolve({ code: error?.code ?? 0, stdout: stdout.replaceAll('\r\n', '\n'), stderr }));
});
const pave = (...args) => run('uvx', ['--from', `pave-cli==${VERSION}`, 'pave', ...args]);
const found = /PDF\/UA: failed[\s\S]*WCAG: failed[\s\S]*figure-alt\/missing/;

describe('published packages', { concurrency: true }, () => {
  test('the output on the home page is real', async () => {
    const { code, stdout } = await pave(SAMPLE, '--text');
    assert.equal(code, 0);
    assert.ok(stdout.startsWith(OUTPUT), stdout);
  });

  test('--check has the exit codes of the guide', async () => {
    assert.equal((await pave('open-day.pdf', '--check', 'wcag')).code, 0);
    assert.equal((await pave('open-day.pdf', SAMPLE, '--check', 'wcag')).code, 2);
    assert.equal((await pave('missing.pdf', '--check', 'wcag')).code, 1);
  });

  test('the Python script works', async () => {
    writeFileSync(join(folder, 'scan.py'), PYTHON);
    const { stdout, stderr } = await run('uvx', ['--with', `pave-cli==${VERSION}`, 'python', join(folder, 'scan.py'), SAMPLE]);
    assert.match(stdout, found, stderr);
  });

  test('the script for Node.js works', async () => {
    const file = join(root, 'test', 'scan-file.tmp.mjs');
    writeFileSync(file, NODE);
    after(() => rmSync(file));
    const { stdout, stderr } = await run(process.execPath, [file, SAMPLE]);
    assert.match(stdout, found, stderr);
  });

  test('the worker and its page work in Chrome', async () => {
    const js = async (contents) => (await bundle({ stdin: { contents, resolveDir: root }, bundle: true, format: 'esm', write: false })).outputFiles[0].text;
    const files = {
      '/': ['text/html', '<!DOCTYPE html><title>x</title><input type="file"><script type="module" src="/page.js"></script>'],
      '/page.js': ['text/javascript', `const log = console.log; console.log = (value) => { window.result = value; log(value); };\n${await js(PAGE)}`],
      '/pave-worker.js': ['text/javascript', await js(WORKER)],
      '/pave_wasm_bg.wasm': ['application/wasm', readFileSync(join(root, 'node_modules/@nxf/pave-core/pave_wasm_bg.wasm'))],
    };
    const server = createServer(({ url }, response) => { const [type, body] = files[url] ?? ['text/plain', '']; response.writeHead(files[url] ? 200 : 404, { 'content-type': type }).end(body); });
    await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve));
    const chrome = await launch();
    try {
      const page = await chrome.open(`http://localhost:${server.address().port}/`);
      const { root: { nodeId } } = await page.send('DOM.getDocument');
      const input = await page.send('DOM.querySelector', { nodeId, selector: 'input' });
      await page.send('DOM.setFileInputFiles', { files: [join(samples, SAMPLE)], nodeId: input.nodeId });
      const result = await page.until(() => window.result);
      assert.equal(result.pdfua?.status, 'failed', JSON.stringify(result));
    } finally { await chrome.close(); server.close(); server.closeAllConnections(); }
  });

  test('the Rust program works', async () => {
    mkdirSync(join(folder, 'rust/src'), { recursive: true });
    writeFileSync(join(folder, 'rust/Cargo.toml'), `[package]\nname = "scan"\nversion = "0.0.0"\nedition = "2021"\n\n[dependencies]\npave-core = "=${VERSION}"\n`);
    writeFileSync(join(folder, 'rust/src/main.rs'), RUST);
    const { stdout, stderr } = await run('cargo', ['run', '--release', '--quiet', '--manifest-path', join(folder, 'rust/Cargo.toml'), '--', SAMPLE], { CARGO_TARGET_DIR: join(root, 'node_modules/.cache/rust') });
    assert.match(stdout, /PDF\/UA: failed[\s\S]*WCAG: failed[\s\S]*figure-alt\/missing/, stderr);
  });

  test('the numbers on this site are those of pave-core', async () => {
    // GitHub limits how often its computers, which many people share, may ask for a file.
    const source = async (path, attempts = 5) => {
      const response = await fetch(`https://raw.githubusercontent.com/nullptrerror/pave-core/v${VERSION}/${path}`);
      if (response.ok) return response.text();
      assert.ok(attempts > 1, `${path}: status ${response.status}`);
      await sleep(4000);
      return source(path, attempts - 1);
    };
    const [accuracy, speed] = await Promise.all([source('docs/accuracy.md'), source('crates/pave-wasm/README.md')]);
    const { rules, techniques } = ACCURACY;
    for (const { wrong, noticed, right, accepted } of [rules, techniques]) {
      assert.ok(accuracy.includes(`${noticed} of ${wrong}`) && accuracy.includes(`${accepted} of ${right}`), `${noticed} of ${wrong}, ${accepted} of ${right}`);
    }
    for (const row of SPEED) assert.ok(speed.includes(`| ${row.join(' | ')} |`), row.join());
  });
});
