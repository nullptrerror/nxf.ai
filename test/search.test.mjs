import assert from 'node:assert/strict';
import { test } from 'node:test';
import { score, search } from '../src/client/search.js';
import { ENTRIES } from '../src/site.mjs';

const first = (query) => search(query, ENTRIES)[0]?.[0];

test('a missing letter is no match', () => {
  assert.equal(score('xyz', 'PAVE'), 0);
  assert.equal(first('zzzz'), undefined);
});

test('starts of words and neighbours count more', () => {
  assert.ok(score('ga', 'GitHub Actions') > score('ga', 'long tail'));
  assert.ok(score('pave', 'PAVE') > score('pave', 'p a v e'));
});

test('an empty search lists everything in order', () => assert.deepEqual(search('', ENTRIES), ENTRIES));

test('what people type finds what they want', () => {
  for (const [query, title] of [
    ['github', 'Guide: GitHub Actions'], ['python', 'Guide: Python and command line'], ['rust', 'Guide: Rust'], ['npm', 'Command: install for JavaScript'],
    ['cargo', 'Command: install for Rust'], ['dark', 'Light or dark colors'], ['accuracy', 'How accurate is PAVE?'], ['ada', 'ADA, Section 508 and EU rules'],
    ['bug', 'Report a PDF with a wrong result'], ['fast', 'How fast is PAVE?'], ['oscp', 'Other projects'],
  ]) assert.equal(first(query), title, query);
});
