/**
 * The area a pointer may cross between a hint and its trigger without the
 * hint closing.
 *
 * A hint sits a gap away from its trigger, and the gap is page, so a pointer
 * on its way from one to the other leaves both for a moment. SC 1.4.13 asks
 * that a reader can move the pointer onto a hint without it closing. A strip
 * across the gap missed every path that crosses it at a slant: from the far
 * end of a wide trigger, or toward a hint shifted to stay inside the window.
 * The area is the convex hull of the point where the pointer left, with a
 * few pixels around it, and the whole element it heads for. Every straight
 * path from there to that element lies inside it, and a pointer that turns
 * away leaves it within a few pixels.
 */

export interface Point {
  x: number;
  y: number;
}

/** A box as getBoundingClientRect measures it, in viewport pixels. */
export interface Box {
  top: number;
  right: number;
  bottom: number;
  left: number;
}

export type Side = 'top' | 'bottom' | 'left' | 'right';

const opposite: Record<Side, Side> = { top: 'bottom', bottom: 'top', left: 'right', right: 'left' };

/**
 * How far the area reaches around the point where the pointer left, so a
 * pointer that wobbles as it leaves stays inside.
 */
const SLACK = 4;

function corners(b: Box): Point[] {
  return [
    { x: b.left, y: b.top },
    { x: b.right, y: b.top },
    { x: b.right, y: b.bottom },
    { x: b.left, y: b.bottom },
  ];
}

/** Twice the signed area of the triangle o, a, b: its sign says which way the path o, a, b turns. */
function turn(o: Point, a: Point, b: Point): number {
  return (a.x - o.x) * (b.y - o.y) - (a.y - o.y) * (b.x - o.x);
}

/**
 * The convex hull by Andrew's monotone chain. Every turn along it has a
 * positive sign, and a point on a straight run is dropped, so a set with no
 * area comes back with fewer than three corners.
 */
export function hull(points: Point[]): Point[] {
  const sorted = [...points].sort((a, b) => a.x - b.x || a.y - b.y);
  const chain = (list: Point[]) => {
    const out: Point[] = [];
    for (const p of list) {
      while (out.length >= 2 && turn(out[out.length - 2], out[out.length - 1], p) <= 0) out.pop();
      out.push(p);
    }
    out.pop();
    return out;
  };
  return [...chain(sorted), ...chain([...sorted].reverse())];
}

/** Whether `p` lies inside `area`, a hull from this module, or on its edge. */
export function inside(p: Point, area: Point[]): boolean {
  return area.length > 2 && area.every((a, i) => turn(a, area[(i + 1) % area.length], p) >= 0);
}

/**
 * The area a pointer that left the `left` one of a hint and its trigger at
 * `exit` may cross to reach the other one, or null when the pointer is not on
 * its way there. The hint sits on the `side` of its trigger. Which one the
 * pointer left comes from where it was, never from where it came out: a fast
 * step out of the trigger can land nearer the hint. The area spreads from the
 * exit to the whole of the other element, so it holds a pointer that leaves by
 * any side but the one facing away. The pointer has to be between the two,
 * inside the hull of both, so one that jumped elsewhere in a single move closes
 * the hint. A pointer still more than a pixel inside the element it left never
 * moved: the page changed under it, so the hint closes.
 */
export function graceArea(
  exit: Point,
  trigger: Box,
  hint: Box,
  side: Side,
  left: 'trigger' | 'hint',
): Point[] | null {
  const between = inside(exit, hull([...corners(trigger), ...corners(hint)]));
  const back = left === 'hint';
  const [from, to] = back ? [hint, trigger] : [trigger, hint];
  const toward = back ? opposite[side] : side;
  const still =
    exit.x > from.left + 1 &&
    exit.x < from.right - 1 &&
    exit.y > from.top + 1 &&
    exit.y < from.bottom - 1;
  const away = {
    top: exit.y >= from.bottom - 1,
    bottom: exit.y <= from.top + 1,
    left: exit.x >= from.right - 1,
    right: exit.x <= from.left + 1,
  }[toward];
  if (!between || still || away) return null;
  return hull([
    { x: exit.x - SLACK, y: exit.y },
    { x: exit.x + SLACK, y: exit.y },
    { x: exit.x, y: exit.y - SLACK },
    { x: exit.x, y: exit.y + SLACK },
    ...corners(to),
  ]);
}
