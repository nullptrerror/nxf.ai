// The dots on the home page. Pure functions and typed arrays: no DOM, no randomness, so that every
// frame can be tested.

export const COUNT = 240;

/** Position of a cell on a Hilbert curve through a grid of n × n cells (n is a power of two). */
export function hilbert(x, y, n = 64) {
  let d = 0;
  for (let s = n / 2; s >= 1; s /= 2) {
    const rx = x & s ? 1 : 0;
    const ry = y & s ? 1 : 0;
    d += s * s * ((3 * rx) ^ ry);
    if (!ry) {
      if (rx) { x = n - 1 - x; y = n - 1 - y; }
      [x, y] = [y, x];
    }
  }
  return d;
}

/** Points spread evenly, but in no order: the R2 sequence, which needs no random numbers. */
export function scattered() {
  return Array.from({ length: COUNT }, (_, i) => ({
    x: 0.02 + ((0.5 + (i + 1) * 0.7548776662466927) % 1) * 0.96,
    y: 0.02 + ((0.5 + (i + 1) * 0.5698402909980532) % 1) * 0.96,
    r: 0.0105,
  }));
}

const COLUMNS = 26;
const WORDS = [4, 6, 3, 5, 2, 7, 4, 3, 6, 5];
/** Blocks of a page: [width of the last line, lines, indent, size]. The last block takes what is left. */
const BLOCKS = [[15, 1, 0, 1.5], [17, 4, 0, 1], [13, 1, 2, 1], [18, 1, 2, 1], [11, 1, 2, 1], [21, 9, 0, 1]];

/** The same points as a page: a heading, paragraphs and a list, in the order in which they are read. */
export function page() {
  const points = [];
  let row = 0;
  let word = 0;
  for (const [last, lines, indent, size] of BLOCKS) {
    for (let line = 1; line <= lines; line++) {
      const end = line === lines ? last : COLUMNS;
      if (indent) points.push({ x: 0.5, y: row, size: 1.3 });
      for (let column = indent; column < end && points.length < COUNT; column++) {
        for (let letter = WORDS[word++ % WORDS.length]; letter && column < end && points.length < COUNT; letter--) {
          points.push({ x: column++ + 0.5, y: row, size });
        }
      }
      row += 1.45;
    }
    row += 0.9;
  }
  const top = (COLUMNS - points[COUNT - 1].y) / 2;
  return points.map(({ x, y, size }) => ({ x: 0.02 + (x / COLUMNS) * 0.96, y: 0.02 + ((y + top) / COLUMNS) * 0.96, r: 0.012 * size }));
}

/** One dot for each test file. The missed ones are rings, so that they differ in more than colour. */
export function files(total, missed) {
  const columns = Math.ceil(Math.sqrt(total * 1.35));
  const rows = Math.ceil(total / columns);
  const cell = Math.min(1 / columns, 0.09);
  const rings = new Set(Array.from({ length: missed }, (_, i) => Math.floor(((i + 0.7) * total) / missed)));
  return Array.from({ length: COUNT }, (_, i) => i < total
    ? { x: 0.5 + ((i % columns) - (columns - 1) / 2) * cell, y: 0.5 + (Math.floor(i / columns) - (rows - 1) / 2) * cell, r: cell * 0.3, ring: rings.has(i) }
    : { x: 0.5, y: 0.5, r: 0 });
}

/** Sorts indexes along the Hilbert curve. Dots that are close together then go to places that are close together. */
export function along(points) {
  const key = points.map(({ x, y }) => hilbert(Math.min(63, Math.floor(x * 64)), Math.min(63, Math.floor(y * 64))));
  return points.map((_, i) => i).sort((a, b) => key[a] - key[b]);
}

const TRAIL = 16;
const SETTLE = 2;
const READ = 2.6;

/**
 * The marker that reads the dots once, after they have settled: the places it covers at `time` seconds
 * and how much of each, or null when it is done. All movement ends within five seconds (WCAG 2.2.2).
 */
export function marker(time) {
  const head = ((time - SETTLE) / READ) * (COUNT + TRAIL);
  if (head >= COUNT + TRAIL) return null;
  const covered = [];
  for (let i = Math.max(0, Math.ceil(head - TRAIL)); i < Math.min(COUNT, head); i++) covered.push([i, Math.sqrt(1 - (head - i) / TRAIL)]);
  return covered;
}

const STIFFNESS = 7;
const REACH = 0.13;
const STILL = 1e-4;

/** Moves dots with critically damped springs, solved exactly: the result does not depend on the frame rate. */
export class Field {
  constructor(points) {
    this.x = new Float64Array(COUNT);
    this.y = new Float64Array(COUNT);
    this.r = new Float64Array(COUNT);
    this.vx = new Float64Array(COUNT);
    this.vy = new Float64Array(COUNT);
    this.vr = new Float64Array(COUNT);
    this.wait = new Float64Array(COUNT);
    this.goal = points;
    /** Which dot is at each place, in reading order. */
    this.order = points.map((_, i) => i);
    this.jump();
  }

  /** Gives each dot a new place. They leave in reading order, within `spread` seconds. */
  go(points, spread = 0.7) {
    const from = along(Array.from(this.x, (x, i) => ({ x, y: this.y[i] })));
    const to = along(points);
    const goal = new Array(COUNT);
    from.forEach((dot, i) => {
      goal[dot] = points[to[i]];
      this.order[to[i]] = dot;
      this.wait[dot] = (to[i] / COUNT) * spread;
    });
    this.goal = goal;
  }

  /** Puts all dots at their places at once, for people who prefer less motion. */
  jump() {
    this.goal.forEach(({ x, y, r }, i) => {
      this.x[i] = x; this.y[i] = y; this.r[i] = r;
      this.vx[i] = this.vy[i] = this.vr[i] = this.wait[i] = 0;
    });
  }

  /** Moves on by `dt` seconds. The pointer pushes dots aside. Returns whether anything still moves. */
  step(dt, pointer) {
    let moving = false;
    const decay = Math.exp(-STIFFNESS * dt);
    for (let i = 0; i < COUNT; i++) {
      if (this.wait[i] > 0) { this.wait[i] -= dt; moving = true; continue; }
      let { x, y, r } = this.goal[i];
      if (pointer) {
        const dx = x - pointer.x;
        const dy = y - pointer.y;
        const distance = Math.hypot(dx, dy) + STILL;
        const push = Math.max(0, 1 - distance / REACH) ** 2 * REACH * 0.6;
        x += (dx / distance) * push;
        y += (dy / distance) * push;
      }
      for (const [at, speed, goal] of [[this.x, this.vx, x], [this.y, this.vy, y], [this.r, this.vr, r]]) {
        const a = at[i] - goal;
        const b = speed[i] + STIFFNESS * a;
        at[i] = goal + (a + b * dt) * decay;
        speed[i] = (b - STIFFNESS * (a + b * dt)) * decay;
        if (Math.abs(at[i] - goal) > STILL || Math.abs(speed[i]) > STILL * 10) moving = true;
      }
    }
    return moving;
  }
}
