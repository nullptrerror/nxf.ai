import assert from 'node:assert/strict';
import { suite } from './browser.mjs';

/** What was reached in each text, over all tests: one byte for each character. */
const texts = new Map();
const reached = (text) => {
  if (!texts.has(text)) texts.set(text, new Uint8Array(text.length));
  return texts.get(text);
};
/** The lines in which something was never reached. */
const missed = (text, seen) => {
  const lines = [];
  let at = 0;
  for (const line of text.split('\n')) {
    const rest = [...line].filter((letter, i) => !seen[at + i] && /[^\s{}();]/.test(letter)).join('');
    if (rest) lines.push(line.trim());
    at += line.length + 1;
  }
  return lines;
};

suite(false, ({ starts, leaves }) => {
  starts.push(async (page) => {
    page.scripts = new Map();
    page.sheets = new Set();
    page.listen(({ method, params }) => {
      if (method === 'Debugger.scriptParsed' && params.url.startsWith('http') && params.isModule) page.scripts.set(params.scriptId, page.send('Debugger.getScriptSource', { scriptId: params.scriptId }).then(({ scriptSource }) => scriptSource));
      if (method === 'CSS.styleSheetAdded' && !params.header.isConstructed) page.sheets.add(params.header.styleSheetId);
    });
    await page.send('Debugger.enable');
    await page.send('Profiler.enable');
    await page.send('Profiler.startPreciseCoverage', { callCount: true, detailed: true });
    await page.send('CSS.enable');
    await page.send('CSS.startRuleUsageTracking');
  });
  leaves.push(async (page) => {
    const { result } = await page.send('Profiler.takePreciseCoverage');
    for (const { scriptId, functions } of result) {
      const source = await page.scripts.get(scriptId)?.catch(() => null);
      if (!source) continue;
      const now = new Uint8Array(source.length);
      for (const { ranges } of functions) for (const { startOffset, endOffset, count } of ranges) now.fill(count ? 1 : 0, startOffset, endOffset);
      const all = reached(source);
      now.forEach((seen, i) => { all[i] |= seen; });
    }
    const { coverage } = await page.send('CSS.takeCoverageDelta');
    for (const { styleSheetId, startOffset, endOffset, used } of coverage) {
      if (!page.sheets.has(styleSheetId)) continue;
      const { text } = await page.send('CSS.getStyleSheetText', { styleSheetId });
      const all = reached(text);
      if (used) all.fill(1, startOffset, endOffset);
    }
  });
  return () => {
    const styles = [...texts.keys()].filter((text) => text.startsWith(':root'));
    const scripts = [...texts.keys()].filter((text) => !text.startsWith(':root'));
    assert.deepEqual([styles.length, scripts.length], [1, 2]);
    // Conditions such as @media, and keyframes, are not rules that apply to an element.
    const css = styles[0].replace(/@keyframes \w+ \{[\s\S]*?\n\}/g, (block) => ' '.repeat(block.length)).replace(/@(media|supports|view-transition)[^{]*\{|navigation: auto;/g, (text) => ' '.repeat(text.length));
    assert.deepEqual({ code: scripts.flatMap((script) => missed(script, texts.get(script))), styles: missed(css, texts.get(styles[0])) }, { code: [], styles: [] }, 'not reached by any test');
  };
});
