import assert from 'node:assert/strict';
import { test } from 'node:test';
import { along, COUNT, Field, files, hilbert, marker, page, scattered } from '../src/client/dots.js';

const inside = ({ x, y }) => x >= 0 && x <= 1 && y >= 0 && y <= 1;
const settle = (field, dt = 1 / 60) => {
  for (let time = 0; time < 10; time += dt) if (!field.step(dt)) return time;
  throw new Error('The dots never stop.');
};

test('the Hilbert curve visits each cell once and only goes to neighbours', () => {
  const cells = [];
  for (let x = 0; x < 64; x++) for (let y = 0; y < 64; y++) cells[hilbert(x, y)] = [x, y];
  assert.equal(cells.filter(Boolean).length, 64 * 64);
  for (let i = 1; i < cells.length; i++) assert.equal(Math.abs(cells[i][0] - cells[i - 1][0]) + Math.abs(cells[i][1] - cells[i - 1][1]), 1);
});

test('each picture has a place for every dot', () => {
  for (const points of [scattered(), page(), files(240, 1), files(39, 11)]) {
    assert.equal(points.length, COUNT);
    assert.ok(points.every(inside));
  }
});

test('scattered dots keep their distance', () => {
  const points = scattered();
  for (const [i, a] of points.entries()) for (const b of points.slice(i + 1)) assert.ok(Math.hypot(a.x - b.x, a.y - b.y) > a.r + b.r);
});

test('the dots of a page are in reading order', () => {
  const points = page();
  for (let i = 1; i < COUNT; i++) assert.ok(points[i].y > points[i - 1].y || (points[i].y === points[i - 1].y && points[i].x > points[i - 1].x));
});

test('the picture of the test files counts right', () => {
  for (const [total, missed] of [[240, 1], [39, 11]]) {
    const seen = files(total, missed).filter(({ r }) => r > 0);
    assert.equal(seen.length, total);
    assert.equal(seen.filter(({ ring }) => ring).length, missed);
  }
});

test('dots go to places near them, so they travel less than half as far', () => {
  const from = scattered();
  const to = page();
  const travel = (a, b) => a.reduce((sum, i, n) => sum + Math.hypot(from[i].x - to[b[n]].x, from[i].y - to[b[n]].y), 0) / COUNT;
  const plain = from.map((_, i) => i);
  assert.ok(travel(along(from), along(to)) < travel(plain, plain) / 2);
});

test('the dots arrive exactly, and soon', () => {
  const field = new Field(scattered());
  field.go(page());
  assert.ok(settle(field) < 2.5);
  page().forEach(({ x, y, r }, place) => {
    const dot = field.order[place];
    assert.ok(Math.hypot(field.x[dot] - x, field.y[dot] - y) < 3e-4 && Math.abs(field.r[dot] - r) < 3e-4);
  });
});

test('the movement does not depend on the frame rate', () => {
  const [slow, fast] = [20, 200].map((rate) => {
    const field = new Field(scattered());
    field.go(page(), 0);
    for (let i = 0; i < rate / 4; i++) field.step(1 / rate);
    return field;
  });
  for (let i = 0; i < COUNT; i++) assert.ok(Math.abs(slow.x[i] - fast.x[i]) < 1e-9 && Math.abs(slow.vy[i] - fast.vy[i]) < 1e-9);
});

test('the pointer pushes dots aside, and they come back', () => {
  const field = new Field(page());
  const { x, y } = field.goal[100];
  for (let i = 0; i < 120; i++) field.step(1 / 60, { x, y: y + 0.01 });
  assert.ok(field.y[100] < y - 0.02);
  // A pointer in the middle of a dot has no direction to push it to.
  for (let i = 0; i < 120; i++) field.step(1 / 60, { x, y });
  assert.ok(Number.isFinite(field.x[100]) && Number.isFinite(field.y[100]));
  settle(field);
  assert.ok(Math.hypot(field.x[100] - x, field.y[100] - y) < 3e-4);
});

test('without motion, the dots are at their places at once', () => {
  const field = new Field(scattered());
  field.go(page());
  field.jump();
  assert.equal(field.step(1 / 60), false);
});

test('the marker reads every dot once, in order, and all movement ends within five seconds', () => {
  assert.deepEqual(marker(0), []);
  assert.equal(marker(Infinity), null);
  assert.equal(marker(4.9), null);
  const seen = [];
  for (let time = 0, covered; (covered = marker(time)); time += 1 / 120) {
    for (const [place, part] of covered) {
      assert.ok(part >= 0 && part <= 1);
      if (!seen.includes(place)) seen.push(place);
    }
  }
  assert.deepEqual(seen, Array.from({ length: COUNT }, (_, i) => i));
});
