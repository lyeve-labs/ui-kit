/**
 * The entrances and exits, as Svelte transitions that read the motion tokens.
 *
 *     <div transition:motion.dialog|global>
 *     <div transition:motion.popover|global>
 *     <li transition:motion.fade|global animate:motion.reorder>
 *     <div class="grid" transition:motion.collapse|global><div class="min-h-0">
 *
 * `|global` is not optional. A Svelte transition is local by default and
 * plays only when its own block toggles. A page that wraps a Modal in its own
 * `{#if}` to reset the form each time removes the whole component, and a
 * local exit never runs. Global plays it on any ancestor change.
 *
 * A CSS animation plays an entrance and nothing else: the element it ran on
 * is gone the moment `{#if}` turns false, so a dialog that eased open snapped
 * shut. A Svelte transition keeps the element until the exit has played, and
 * the same function serves both directions, so an entrance and its exit are
 * written once and cannot drift apart.
 *
 * Every preset takes its duration and curve from `theme.css`, so a consumer
 * that retunes a token retunes these too. The tokens are read once the page
 * is idle, and again after each change to the root element's attributes, such
 * as a theme switch. A preset never reads them as it starts: it starts in the
 * click that mounts its element, and a style read there makes the browser
 * restyle and lay out the whole page before the mount is done. The numbers
 * below serve until the first read and for a document that has not loaded the
 * stylesheet, and a test holds them equal to the tokens.
 *
 * Three cases return no duration at all. A reader who asked for reduced motion
 * gets the state change and none of the travel. The reduced-motion block in
 * theme.css cannot reach these, because Svelte drives them through the Web
 * Animations API and not through a stylesheet. A document with no
 * `Element.animate`, which is every jsdom test, mounts and unmounts at once,
 * exactly as it did before the exits existed. And a page swap, which
 * `swapPage` marks, replaces the page in one frame.
 *
 * This is the one module that may import `svelte/animate`, `svelte/easing`
 * or `svelte/transition`. A component that reaches for them directly has
 * chosen its own numbers, which is the thing the tokens exist to end.
 */
import { flip } from 'svelte/animate';
import type { AnimationConfig } from 'svelte/animate';
import type { TransitionConfig } from 'svelte/transition';

export type Rung = 'fast' | 'base' | 'slow' | 'progress';
export type Curve = 'enter' | 'exit' | 'move';

/** What `theme.css` declares, for a document that has not loaded it. */
export const FALLBACK = {
  duration: { fast: 120, base: 200, slow: 320, progress: 500 } satisfies Record<Rung, number>,
  ease: {
    enter: [0.22, 1, 0.36, 1],
    exit: [0.32, 0, 0.67, 0],
    move: [0.65, 0, 0.35, 1],
  } satisfies Record<Curve, number[]>,
} as const;

/** How the two directions of one surface relate: one rung faster on the way out. */
const EXIT_RUNG: Record<Rung, Rung> = {
  fast: 'fast',
  base: 'fast',
  slow: 'base',
  progress: 'base',
};

/**
 * What a preset hands Svelte. The function form is resolved once the element
 * is in the DOM, with the direction the animation is really playing in. Under
 * `transition:` the directive itself only ever says `both`, so this is the
 * one way a single directive can tune its exit apart from its entrance.
 */
export type Motion = TransitionConfig | ((opts?: { direction: 'in' | 'out' }) => TransitionConfig);

const TOKENS = [
  ...Object.keys(FALLBACK.duration).map((rung) => `--duration-${rung}`),
  ...Object.keys(FALLBACK.ease).map((curve) => `--ease-${curve}`),
];

/** The tokens as the document declared them at the last idle read. */
let declared = new Map<string, string>();

function readTokens(): void {
  const style = getComputedStyle(document.documentElement);
  declared = new Map(TOKENS.map((name) => [name, style.getPropertyValue(name).trim()]));
}

function readWhenIdle(): void {
  if (typeof requestIdleCallback === 'function') requestIdleCallback(readTokens);
  else setTimeout(readTokens);
}

if (typeof document !== 'undefined' && typeof window !== 'undefined') {
  if (document.readyState === 'complete') readWhenIdle();
  else window.addEventListener('load', readWhenIdle, { once: true });
  new MutationObserver(readWhenIdle).observe(document.documentElement, { attributes: true });
}

function token(name: string): string {
  return declared.get(name) ?? '';
}

/** A `--duration-*` token in milliseconds, or its fallback. */
export function duration(rung: Rung): number {
  const m = /^(\d*\.?\d+)(ms|s)$/.exec(token(`--duration-${rung}`));
  if (!m) return FALLBACK.duration[rung];
  return m[2] === 's' ? Number(m[1]) * 1000 : Number(m[1]);
}

/**
 * A cubic bezier as the function Svelte samples, from its four control
 * points. Solves x for t by Newton's method with a bisection fallback, the
 * same shape WebKit's UnitBezier takes, so the curve a transition follows is
 * the curve the stylesheet names.
 */
export function bezier(x1: number, y1: number, x2: number, y2: number): (x: number) => number {
  const cx = 3 * x1;
  const bx = 3 * (x2 - x1) - cx;
  const ax = 1 - cx - bx;
  const cy = 3 * y1;
  const by = 3 * (y2 - y1) - cy;
  const ay = 1 - cy - by;
  const sampleX = (t: number) => ((ax * t + bx) * t + cx) * t;
  const sampleY = (t: number) => ((ay * t + by) * t + cy) * t;
  const slopeX = (t: number) => (3 * ax * t + 2 * bx) * t + cx;

  const solve = (x: number): number => {
    let t = x;
    for (let i = 0; i < 8; i += 1) {
      const dx = sampleX(t) - x;
      if (Math.abs(dx) < 1e-6) return t;
      const slope = slopeX(t);
      if (Math.abs(slope) < 1e-6) break;
      t -= dx / slope;
    }
    let lo = 0;
    let hi = 1;
    t = x;
    while (lo < hi) {
      const s = sampleX(t);
      if (Math.abs(s - x) < 1e-6) return t;
      if (x > s) lo = t;
      else hi = t;
      t = (lo + hi) / 2;
    }
    return t;
  };

  return (x) => (x <= 0 ? 0 : x >= 1 ? 1 : sampleY(solve(x)));
}

const curves = new Map<string, (x: number) => number>();

function controlPoints(curve: Curve): readonly number[] {
  const raw = token(`--ease-${curve}`);
  const m = /^cubic-bezier\(\s*([^,]+),\s*([^,]+),\s*([^,]+),\s*([^)]+)\)$/.exec(raw);
  return m ? m.slice(1, 5).map(Number) : FALLBACK.ease[curve];
}

/** An `--ease-*` token as a function, or its fallback. */
export function easing(curve: Curve): (x: number) => number {
  const points = controlPoints(curve);
  const key = points.join(',');
  let fn = curves.get(key);
  if (!fn) {
    fn = bezier(points[0], points[1], points[2], points[3]);
    curves.set(key, fn);
  }
  return fn;
}

/** True when the document asked for no motion, or cannot play any. */
export function still(node: Element): boolean {
  if (typeof node.animate !== 'function') return true;
  return typeof matchMedia === 'function' && matchMedia('(prefers-reduced-motion: reduce)').matches;
}

/**
 * A frame with the element's own transform put in front of the preset's.
 *
 * An animation replaces the inline style it animates, it does not add to it.
 * Under `animate:`, Svelte holds a leaving item where it stood with an inline
 * `translate(...)` set just before the exit starts. An exit that animates
 * `transform` alone would replace that and draw the item from the list's
 * corner. A frame that does not move `transform` is returned as it is.
 */
function composeTransform(frame: string, own: string): string {
  if (!own || own === 'none') return frame;
  return frame.replace(
    /transform:\s*([^;]+)/,
    (_match, preset: string) => `transform: ${own} ${preset}`,
  );
}

/** The frame a page swap lasts until, or 0 outside one. */
let swapFrame = 0;

/**
 * Swaps the page in one frame. Call it just before a router replaces the
 * page, as SvelteKit's `onNavigate` does. Every preset plays when an ancestor
 * removes its surface, and the page is an ancestor too. Without this, the page
 * being left stays on screen until its last exit has played, such as an
 * `Alert`'s, with the new page waiting below it. Until the next frame every
 * preset runs in no time, so the old page goes and the new one arrives with
 * its surfaces in the frame the router swaps them.
 */
export function swapPage(): void {
  if (typeof requestAnimationFrame !== 'function') return;
  cancelAnimationFrame(swapFrame);
  swapFrame = requestAnimationFrame(() => {
    swapFrame = 0;
  });
}

/**
 * Moves a value a stylesheet cannot reach, such as a view transform or the
 * place a node holds that an SVG edge is drawn from. A CSS transition on the
 * node alone would leave every edge at the end of the move while the node was
 * still on its way, so the value moves in script, on the kit's clock.
 *
 * Calls `step` once a frame with the share of the move done, from 0 to 1, on
 * the rung and the move curve read when it starts, then `done`. A reader who
 * asked for reduced motion, and a document that plays no animations, get the
 * last step and `done` at once. The stop it returns leaves the value where the
 * last frame put it and never calls `done`.
 */
export function glide(
  node: Element | undefined,
  rung: 'base' | 'slow',
  step: (p: number) => void,
  done?: () => void,
): () => void {
  if (!node || still(node) || typeof requestAnimationFrame !== 'function') {
    step(1);
    done?.();
    return () => {};
  }
  const ms = duration(rung);
  const ease = easing('move');
  let start: number | undefined;
  // A step may call the stop itself. Canceling alone would miss the frame
  // asked for after that step returns, so the loop reads this flag instead.
  let stopped = false;
  let frame = requestAnimationFrame(function next(now) {
    start ??= now;
    const t = ms > 0 ? Math.min(1, (now - start) / ms) : 1;
    step(ease(t));
    if (stopped) return;
    if (t < 1) frame = requestAnimationFrame(next);
    else done?.();
  });
  return () => {
    stopped = true;
    cancelAnimationFrame(frame);
  };
}

/**
 * One transition from the rung its entrance runs at and the frame it draws.
 * The exit is derived, never chosen: one rung faster, on the exit curve.
 * The element's inline transform is read when the transition starts, after
 * Svelte has pinned a leaving list item, and kept in every frame.
 */
function surface(rung: Rung, css: (t: number, u: number) => string) {
  return (node: Element): Motion => {
    if (still(node)) return { duration: 0 };
    return ({ direction } = { direction: 'in' }) => {
      if (swapFrame) return { duration: 0 };
      const leaving = direction === 'out';
      const own = (node as HTMLElement).style?.transform ?? '';
      return {
        duration: duration(leaving ? EXIT_RUNG[rung] : rung),
        easing: easing(leaving ? 'exit' : 'enter'),
        css: own ? (t, u) => composeTransform(css(t, u), own) : css,
      };
    };
  };
}

/** A centered dialog: rises a little and settles to full size. */
export const dialog = surface(
  'slow',
  (t, u) => `opacity: ${t}; transform: translateY(${8 * u}px) scale(${0.96 + 0.04 * t})`,
);

/** The scrim behind a dialog or drawer, on the same clock as its surface. */
export const scrim = surface('slow', (t) => `opacity: ${t}`);

/**
 * A panel docked to a viewport edge: the whole panel slides in from its own
 * edge. No fade, since a surface arriving from off screen is never half there.
 */
export function drawer(node: Element, params: { side?: 'left' | 'right' } = {}): Motion {
  const sign = params.side === 'left' ? -1 : 1;
  return surface('slow', (_t, u) => `transform: translateX(${sign * 100 * u}%)`)(node);
}

/** A menu, listbox, tooltip or date grid anchored to its trigger. */
export const popover = surface(
  'base',
  (t, u) => `opacity: ${t}; transform: translateY(${-4 * u}px) scale(${0.96 + 0.04 * t})`,
);

/** One toast arriving in the stack, and leaving it. */
export const toast = surface(
  'base',
  (t, u) => `opacity: ${t}; transform: translateY(${8 * u}px) scale(${0.96 + 0.04 * t})`,
);

/**
 * An item that appears or leaves in place, such as a row in a list. Opacity
 * alone, so it never moves. Beside `animate:motion.reorder`, Svelte pins a
 * leaving item where it stood while its siblings close the gap, so the row
 * fades out on its own spot rather than vanishing under them.
 */
export const fade = surface('base', (t) => `opacity: ${t}`);

/**
 * The row a surface holds in the flow of a page, opening as it arrives and
 * closing as it leaves, so the content below moves with it rather than
 * jumping once the surface has gone. The node is a `grid` whose one child
 * takes `min-h-0`, so a row at `0fr` holds no height. The node clips only in
 * these frames, and Svelte restores its overflow when the entrance ends, so a
 * focus ring or a shadow at rest is never cut.
 *
 * The space the node holds beside its neighbors moves with the row. Its own
 * block margins, such as a page's `mb-4` or a `space-y-*` parent's, grow from
 * zero. A parent column with a row gap leaves one gap for the node, which the
 * rows cannot close, so a negative margin on the side that has a neighbor
 * cancels it at the first frame and travels to zero. Without either, the space
 * arrived the moment the node mounted and went the moment it unmounted. A grid
 * parent keeps its gap, because a track never shrinks below zero, so no margin
 * on the node can close it. A `space-y-*` parent puts its space on every child
 * but the last, so a node mounted last gives its previous sibling a margin
 * that is not the node's to move, and nothing here can tell that margin from
 * one the sibling holds of its own.
 *
 * `travel: false` keeps the row out of the motion. It takes its full height in
 * the frame it mounts and keeps it until it is removed, which Svelte holds
 * back until every exit inside it has played. A box an app sizes to the space
 * left over, such as a preview, then changes size in one step each way.
 *
 *     <div class="grid" transition:motion.collapse|global={{ travel: false }}>
 */
export function collapse(node: Element, params: { travel?: boolean } = {}): Motion {
  if (params.travel === false) return { duration: 0 };
  let space: Spacing | undefined;
  return surface('base', (t, u) => {
    // Read once, at rest: before the entrance draws its first frame, or before
    // an exit from rest. An exit that reverses an entrance reuses this call.
    space ??= spacing(node);
    const frame = [`grid-template-rows: ${t}fr`, 'overflow: hidden'];
    for (const side of ['top', 'bottom'] as const) {
      const { margin, gap } = space[side];
      if (margin !== 0 || gap !== 0) frame.push(`margin-${side}: ${margin * t - gap * u}px`);
    }
    return frame.join('; ');
  })(node);
}

type Spacing = Record<'top' | 'bottom', { margin: number; gap: number }>;

function px(value: string): number {
  const n = parseFloat(value);
  return Number.isFinite(n) ? n : 0;
}

/** A sibling the parent lays out, which a gap stands beside. */
function inFlow(el: Element | null): boolean {
  if (!el) return false;
  const style = getComputedStyle(el);
  return style.display !== 'none' && style.position !== 'absolute' && style.position !== 'fixed';
}

function neighbor(node: Element, step: 'nextElementSibling' | 'previousElementSibling'): boolean {
  for (let el = node[step]; el; el = el[step]) if (inFlow(el)) return true;
  return false;
}

/**
 * Chromium lays the whole page out to answer `marginBottom` and answers the
 * shorthand from style alone. Firefox leaves `auto` and percentages in the
 * shorthand, so a margin with either is read side by side.
 */
function blockMargins(style: CSSStyleDeclaration): [string, string] {
  const [top, , bottom = top] = style.margin.split(' ');
  if (top.endsWith('px') && bottom.endsWith('px')) return [top, bottom];
  return [style.marginTop, style.marginBottom];
}

/** The node's own block margins, and the one row gap its parent column leaves for it. */
function spacing(node: Element): Spacing {
  const [top, bottom] = blockMargins(getComputedStyle(node));
  const space: Spacing = {
    top: { margin: px(top), gap: 0 },
    bottom: { margin: px(bottom), gap: 0 },
  };
  const parent = node.parentElement;
  if (!parent) return space;
  const flow = getComputedStyle(parent);
  const column = /flex/.test(flow.display) && flow.flexDirection.startsWith('column');
  const gap = column ? px(flow.rowGap) : 0;
  if (gap <= 0) return space;
  if (neighbor(node, 'nextElementSibling')) space.bottom.gap = gap;
  else if (neighbor(node, 'previousElementSibling')) space.top.gap = gap;
  return space;
}

/**
 * Siblings closing the gap a removed item leaves, for `animate:`. Svelte's
 * flip measures the move. The kit supplies the clock.
 */
export function reorder(
  node: Element,
  positions: { from: DOMRect; to: DOMRect },
  _params?: unknown,
): AnimationConfig {
  if (still(node)) return { duration: 0 };
  return flip(node, positions, { duration: duration('base'), easing: easing('move') });
}

/** Where `reveal` brings content in from. */
export type RevealFrom = 'start' | 'end' | 'top';

/**
 * What a rail, a docked panel or a strip beside the page holds, played into
 * place as the box shows more of it. The box itself takes its new size in one
 * frame: a width or a row that travels lays out the whole page column again
 * on every frame, every table in it included. Only the content moves, on
 * `transform` and `opacity`, which no frame has to lay out.
 *
 *     <div use:motion.reveal={{ level: open ? 1 : 0, from: 'end' }}>
 *
 * `level` is how much the box shows: 0 shut, and a higher number for each
 * wider state, such as 1 for an icon rail and 2 for the full column. The
 * content plays in only when the level rises, on the base rung and the enter
 * curve, from a few pixels toward `from`. A level that falls draws at once,
 * as the box does. `start` and `end` follow the page's direction.
 *
 * Nothing plays until two frames after the node mounts. A state the page
 * reads back after hydration, such as a stored width or a panel left open, is
 * the first paint and not an entrance. One frame is not enough: the first
 * frame's callbacks run before it computes any style.
 */
export function reveal(
  node: HTMLElement,
  params: { level: number; from: RevealFrom },
): { update(next: { level: number; from: RevealFrom }): void; destroy(): void } {
  let level = params.level;
  let ready = false;
  let frame = requestAnimationFrame(() => {
    frame = requestAnimationFrame(() => (ready = true));
  });
  return {
    update(next) {
      const rose = next.level > level;
      level = next.level;
      if (!rose || !ready || still(node)) return;
      const rtl = getComputedStyle(node).direction === 'rtl';
      const shift =
        next.from === 'top'
          ? 'translateY(-8px)'
          : `translateX(${(next.from === 'start') !== rtl ? -8 : 8}px)`;
      node.animate(
        [
          { opacity: 0, transform: shift },
          { opacity: 1, transform: 'none' },
        ],
        {
          duration: duration('base'),
          easing: `cubic-bezier(${controlPoints('enter').join(', ')})`,
        },
      );
    },
    destroy() {
      cancelAnimationFrame(frame);
    },
  };
}
