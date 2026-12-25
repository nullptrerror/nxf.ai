// A small client for Chrome's DevTools protocol, so that the tests need no browser package.
import { spawn } from 'node:child_process';
import { existsSync, mkdtempSync, readFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { setTimeout as sleep } from 'node:timers/promises';

const PLACES = [
  process.env.CHROME_PATH,
  'C:/Program Files/Google/Chrome/Application/chrome.exe',
  'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe',
  '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome',
  '/usr/bin/google-chrome', '/usr/bin/chromium',
];

const KEYS = { Enter: 13, Escape: 27, Tab: 9, ArrowLeft: 37, ArrowUp: 38, ArrowRight: 39, ArrowDown: 40, Home: 36, End: 35, k: 75, ' ': 32 };

/** Waits until `check` returns something, and returns it. */
export const until = async (check, what = check, limit = 8000) => {
  const end = Date.now() + limit;
  for (;;) {
    const value = await check();
    if (value) return value;
    if (Date.now() > end) throw new Error(`Waited too long: ${what}`);
    await sleep(25);
  }
};

const alive = (pid) => { try { return process.kill(pid, 0); } catch { return false; } };

export async function launch() {
  const program = PLACES.find((place) => place && existsSync(place));
  if (!program) throw new Error('Chrome was not found. Set CHROME_PATH to its program.');
  const profile = mkdtempSync(join(tmpdir(), 'nxf-'));
  spawn(program, ['--headless=new', '--remote-debugging-port=0', `--user-data-dir=${profile}`, '--no-first-run', '--no-default-browser-check', '--disable-extensions', '--hide-scrollbars', '--force-color-profile=srgb', ...(process.env.CI ? ['--no-sandbox'] : [])], { stdio: 'ignore' });
  const active = join(profile, 'DevToolsActivePort');
  const [port, address] = await until(() => existsSync(active) && readFileSync(active, 'utf8').includes('/') && readFileSync(active, 'utf8').split('\n'), 'Chrome to start', 30000);
  const socket = new WebSocket(`ws://127.0.0.1:${port}${address}`);
  await new Promise((resolve, reject) => { socket.onopen = resolve; socket.onerror = reject; });

  let id = 0;
  const waiting = new Map();
  const listeners = new Set();
  socket.onmessage = ({ data }) => {
    const message = JSON.parse(data);
    if (!message.id) { listeners.forEach((listener) => listener(message)); return; }
    const { resolve, reject, method } = waiting.get(message.id);
    waiting.delete(message.id);
    if (message.error) reject(new Error(`${method}: ${message.error.message}`)); else resolve(message.result);
  };
  const send = (method, params = {}, sessionId) => new Promise((resolve, reject) => {
    waiting.set(++id, { resolve, reject, method });
    socket.send(JSON.stringify({ id, method, params, sessionId }));
  });

  /** Called with each new page, and each time before a page is left. */
  const starts = [];
  const leaves = [];
  /** A page with its own storage. */
  const open = async (url, { width = 1280, height = 900, media = {}, touch = false, script = true, before, system } = {}) => {
    const { browserContextId } = await send('Target.createBrowserContext');
    const { targetId } = await send('Target.createTarget', { url: 'about:blank', browserContextId });
    const { sessionId } = await send('Target.attachToTarget', { targetId, flatten: true });
    const errors = [];
    const others = [];
    let loads = 0;
    const listener = ({ sessionId: from, method, params }) => {
      if (from !== sessionId) return;
      others.forEach((other) => other({ method, params }));
      if (method === 'Page.loadEventFired') loads++;
      if (method === 'Runtime.exceptionThrown') errors.push(params.exceptionDetails.exception?.description ?? params.exceptionDetails.text);
      if (method === 'Log.entryAdded' && params.entry.level === 'error') errors.push(`${params.entry.text} ${params.entry.url ?? ''}`);
    };
    listeners.add(listener);
    const tab = (method, params) => send(method, params, sessionId);
    const page = {
      errors, send: tab, listen: (other) => others.push(other),
      async run(work, ...values) {
        const expression = typeof work === 'string' ? work : `(${work})(${values.map((value) => JSON.stringify(value)).join(',')})`;
        const { result, exceptionDetails } = await tab('Runtime.evaluate', { expression, awaitPromise: true, returnByValue: true, userGesture: true });
        if (exceptionDetails) throw new Error(exceptionDetails.exception?.description ?? exceptionDetails.text);
        return result.value;
      },
      until: (work, ...values) => until(() => page.run(work, ...values), String(work)),
      size: (w, h = height) => tab('Emulation.setDeviceMetricsOverride', { width: w, height: h, deviceScaleFactor: 1, mobile: touch }),
      media: (features, medium = '') => tab('Emulation.setEmulatedMedia', { media: medium, features: Object.entries(features).map(([name, value]) => ({ name, value })) }),
      async go(target) {
        for (const leave of loads ? leaves : []) await leave(page);
        const now = loads;
        await tab('Page.navigate', { url: target });
        await until(() => loads > now, `${target} to load`);
      },
      async press(key, { ctrl, meta, shift } = {}) {
        const modifiers = (ctrl ? 2 : 0) + (meta ? 4 : 0) + (shift ? 8 : 0);
        const text = key === 'Enter' ? '\r' : key.length === 1 && !ctrl && !meta ? key : undefined;
        const event = { key, code: key.length === 1 && key !== ' ' ? `Key${key.toUpperCase()}` : key === ' ' ? 'Space' : key, windowsVirtualKeyCode: KEYS[key] ?? key.toUpperCase().charCodeAt(0), modifiers };
        await tab('Input.dispatchKeyEvent', { type: text ? 'keyDown' : 'rawKeyDown', text, ...event });
        await tab('Input.dispatchKeyEvent', { type: 'keyUp', ...event });
      },
      type: (text) => tab('Input.insertText', { text }),
      mouse: (x, y, type = 'mouseMoved', button = 'none') => tab('Input.dispatchMouseEvent', { type, x, y, button, clickCount: button === 'none' ? 0 : 1 }),
      async point(selector, { type, at = [0.5, 0.5], button } = {}) {
        const [x, y] = await page.run((css, [across, down]) => {
          const element = document.querySelector(css);
          element.scrollIntoView({ block: 'center', behavior: 'instant' });
          const box = element.getBoundingClientRect();
          return [box.x + box.width * across, box.y + box.height * down];
        }, selector, at);
        await page.mouse(x, y, type, button);
      },
      async click(selector, at) {
        await page.point(selector, { at });
        await page.point(selector, { at, type: 'mousePressed', button: 'left' });
        await page.point(selector, { at, type: 'mouseReleased', button: 'left' });
      },
      async shot(options = {}) {
        const { data } = await tab('Page.captureScreenshot', { format: 'png', ...options });
        return Buffer.from(data, 'base64');
      },
      async close() {
        for (const leave of leaves) await leave(page);
        listeners.delete(listener);
        await send('Target.disposeBrowserContext', { browserContextId });
      },
    };
    await Promise.all(['Page', 'Runtime', 'Log', 'DOM'].map((domain) => tab(`${domain}.enable`)));
    await page.size(width, height);
    if (touch) await tab('Emulation.setTouchEmulationEnabled', { enabled: true });
    await page.media(media);
    await tab('Emulation.setFocusEmulationEnabled', { enabled: true });
    if (before) await tab('Page.addScriptToEvaluateOnNewDocument', { source: `(${before})()` });
    if (system) await tab('Emulation.setUserAgentOverride', { userAgent: 'test', platform: system, userAgentMetadata: { platform: system, platformVersion: '', architecture: '', model: '', mobile: false } });
    for (const start of starts) await start(page);
    if (!script) await tab('Emulation.setScriptExecutionDisabled', { value: true });
    await page.go(url);
    return page;
  };

  return {
    open, starts, leaves,
    async close() {
      const { processInfo } = await send('SystemInfo.getProcessInfo');
      await send('Browser.close');
      // Windows does not delete files that a program still has open.
      await until(() => processInfo.every(({ id: pid }) => !alive(pid)), 'Chrome to stop');
      await until(() => { try { rmSync(profile, { recursive: true, force: true }); return true; } catch { return false; } }, 'the profile to be deleted');
    },
  };
}
