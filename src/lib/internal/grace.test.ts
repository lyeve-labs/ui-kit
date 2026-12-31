import { describe, expect, it } from 'vitest';
import { graceArea, hull, inside, type Box, type Point, type Side } from './grace.js';

/** The straight path from `a` to `b`, one point per pixel. */
function path(a: Point, b: Point): Point[] {
  const n = Math.ceil(Math.hypot(b.x - a.x, b.y - a.y));
  return Array.from({ length: n + 1 }, (_, i) => ({
    x: a.x + ((b.x - a.x) * i) / n,
    y: a.y + ((b.y - a.y) * i) / n,
  }));
}

const over = (p: Point, b: Box) =>
  p.x >= b.left && p.x <= b.right && p.y >= b.top && p.y <= b.bottom;

const center = (b: Box): Point => ({ x: (b.left + b.right) / 2, y: (b.top + b.bottom) / 2 });

/**
 * Walks from `start` to `end` and returns the area the walk opens where it
 * leaves the element it starts on, with the points it then crosses over
 * neither element, which is where the area has to hold the pointer.
 */
function walk(start: Point, end: Point, trigger: Box, hint: Box, side: Side) {
  const points = path(start, end);
  const left = over(start, trigger) ? trigger : hint;
  const exit = points.find((p) => !over(p, left))!;
  const area = graceArea(exit, trigger, hint, side, left === trigger ? 'trigger' : 'hint');
  const gap = points.filter((p) => !over(p, trigger) && !over(p, hint));
  return { area, gap };
}

/** A 30 px trigger, and a 120 by 30 hint 8 px from it on each side. */
const trigger: Box = { left: 400, right: 430, top: 100, bottom: 130 };
const hints: Record<Side, Box> = {
  top: { left: 355, right: 475, top: 62, bottom: 92 },
  bottom: { left: 355, right: 475, top: 138, bottom: 168 },
  left: { left: 272, right: 392, top: 100, bottom: 130 },
  right: { left: 438, right: 558, top: 100, bottom: 130 },
};

/** A trigger far wider than the hint centered on it. */
const wide = {
  trigger: { left: 0, right: 320, top: 100, bottom: 136 },
  hint: { left: 135, right: 185, top: 62, bottom: 92 },
};

/** A trigger at the window's right edge, and its hint shifted left to stay 8 px inside. */
const edge = {
  trigger: { left: 1230, right: 1280, top: 160, bottom: 196 },
  hint: { left: 1016, right: 1272, top: 106, bottom: 152 },
};

describe('graceArea holds a pointer on its way', () => {
  const cases: [string, Point, Point, Box, Box, Side][] = [
    ...(['top', 'bottom', 'left', 'right'] as const).map(
      (side): [string, Point, Point, Box, Box, Side] => [
        `to a hint on the ${side}`,
        center(trigger),
        center(hints[side]),
        trigger,
        hints[side],
        side,
      ],
    ),
    [
      'from the far end of a wide trigger',
      { x: 316, y: 118 },
      center(wide.hint),
      wide.trigger,
      wide.hint,
      'top',
    ],
    [
      'to the nearest corner of a hint shifted inside the window',
      { x: 1278, y: 178 },
      { x: 1266, y: 146 },
      edge.trigger,
      edge.hint,
      'top',
    ],
    // Low on a small trigger, the way to the far end of a wider hint leaves by the trigger's side.
    [
      'from low on a trigger to the far end of a wider hint',
      { x: 403, y: 127 },
      { x: 362, y: 77 },
      trigger,
      hints.top,
      'top',
    ],
    [
      'back from a hint to its trigger',
      center(hints.top),
      center(trigger),
      trigger,
      hints.top,
      'top',
    ],
    [
      'back from a hint to the far end of a wide trigger',
      center(wide.hint),
      { x: 316, y: 118 },
      wide.trigger,
      wide.hint,
      'top',
    ],
  ];

  it.each(cases)('%s', (_, start, end, t, h, side) => {
    const { area, gap } = walk(start, end, t, h, side);
    expect(area).not.toBeNull();
    expect(gap.length).toBeGreaterThan(0);
    for (const p of gap) expect(inside(p, area!), `${p.x}, ${p.y}`).toBe(true);
  });

  it('holds a fast step out of the trigger that lands nearer a hint shifted to one side', () => {
    // The first point outside lies 4 px from the hint and 6.4 px from the
    // trigger, and the slower steps after it head up and right, under the hint.
    const t = { left: 100, right: 140, top: 100, bottom: 132 };
    const h = { left: 130, right: 260, top: 62, bottom: 92 };
    const area = graceArea({ x: 145, y: 96 }, t, h, 'top', 'trigger');
    expect(area).not.toBeNull();
    for (const p of [
      { x: 147, y: 94 },
      { x: 149, y: 93 },
    ])
      expect(inside(p, area!), `${p.x}, ${p.y}`).toBe(true);
  });
});

describe('graceArea lets a pointer that turns away go', () => {
  it.each([
    ['by the side of the trigger facing away from the hint', center(trigger), { x: 415, y: 160 }],
    ['by the side of the hint facing away from the trigger', center(hints.top), { x: 415, y: 40 }],
    ['by the side of a hint wider than its trigger', center(hints.top), { x: 500, y: 77 }],
  ] as [string, Point, Point][])('at once when it leaves %s', (_, start, end) => {
    expect(walk(start, end, trigger, hints.top, 'top').area).toBeNull();
  });

  /** How far past the exit the walk got before it left the area, in pixels. */
  function linger(start: Point, end: Point, t: Box, h: Box) {
    const { area, gap } = walk(start, end, t, h, 'top');
    expect(area).not.toBeNull();
    const out = gap.findIndex((p) => !inside(p, area!));
    expect(out).toBeGreaterThan(-1);
    return Math.hypot(gap[out].x - gap[0].x, gap[out].y - gap[0].y);
  }

  it.each([
    [
      'out of the trigger by its left side',
      center(trigger),
      { x: 370, y: 115 },
      trigger,
      hints.top,
    ],
    [
      'out of the trigger by its right side',
      center(trigger),
      { x: 460, y: 115 },
      trigger,
      hints.top,
    ],
    // The hint lies 130 px to the left of this path, which passes it by.
    [
      'straight up from the far end of a wide trigger',
      { x: 316, y: 118 },
      { x: 316, y: 40 },
      wide.trigger,
      wide.hint,
    ],
  ] as [string, Point, Point, Box, Box][])(
    'within 8 px when it heads %s',
    (_, start, end, t, h) => {
      expect(linger(start, end, t, h)).toBeLessThanOrEqual(8);
    },
  );

  it('closes when the pointer never moved and the page changed under it', () => {
    expect(graceArea({ x: 415, y: 110 }, trigger, hints.top, 'top', 'trigger')).toBeNull();
    expect(graceArea({ x: 415, y: 101.5 }, trigger, hints.top, 'top', 'trigger')).toBeNull();
  });

  it('closes when the pointer jumps in one move to a point that is not between them', () => {
    // A hint below a button near the window's top, and a move straight to the corner.
    const button = { left: 250, right: 278, top: 10, bottom: 38 };
    const below = { left: 209, right: 319, top: 46, bottom: 76 };
    expect(graceArea({ x: 0, y: 0 }, button, below, 'bottom', 'trigger')).toBeNull();
    expect(graceArea({ x: 600, y: 300 }, button, below, 'bottom', 'trigger')).toBeNull();
  });

  it('closes when nothing has a size, since nothing has been laid out', () => {
    const none = { left: 0, right: 0, top: 0, bottom: 0 };
    expect(graceArea({ x: 0, y: 0 }, none, none, 'top', 'trigger')).toBeNull();
  });
});

describe('hull and inside', () => {
  const square = [
    { x: 0, y: 0 },
    { x: 10, y: 0 },
    { x: 10, y: 10 },
    { x: 0, y: 10 },
  ];

  it('keeps only the corners of a set', () => {
    expect(hull([...square, { x: 5, y: 5 }, { x: 5, y: 0 }, { x: 10, y: 10 }])).toHaveLength(4);
  });

  it('counts a point on an edge or a corner as inside, and a point a hair past it as outside', () => {
    const area = hull(square);
    expect(inside({ x: 5, y: 5 }, area)).toBe(true);
    expect(inside({ x: 5, y: 0 }, area)).toBe(true);
    expect(inside({ x: 10, y: 10 }, area)).toBe(true);
    expect(inside({ x: 5, y: -0.01 }, area)).toBe(false);
    expect(inside({ x: 10.01, y: 5 }, area)).toBe(false);
  });

  it('has fewer than three corners for a set with no area, which holds no point', () => {
    const line = hull([
      { x: 0, y: 0 },
      { x: 5, y: 0 },
      { x: 10, y: 0 },
    ]);
    expect(line.length).toBeLessThan(3);
    expect(inside({ x: 5, y: 0 }, line)).toBe(false);
  });
});
