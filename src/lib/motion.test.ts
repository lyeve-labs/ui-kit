import { describe, expect, it, vi, afterEach } from 'vitest';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import type { TransitionConfig } from 'svelte/transition';
import {
  bezier,
  collapse,
  dialog,
  drawer,
  duration,
  easing,
  fade,
  FALLBACK,
  glide,
  popover,
  reveal,
  scrim,
  still,
  swapPage,
  toast,
} from './motion.js';

const css = readFileSync(join(__dirname, 'styles/theme.css'), 'utf8');

/** A node the presets will animate: jsdom's has no `animate`. */
function animatable(): Element {
  const node = document.createElement('div');
  Object.defineProperty(node, 'animate', { value: () => ({}) });
  return node;
}

/** Resolves the deferred form a preset returns, in the direction asked for. */
function resolve(motion: ReturnType<typeof dialog>, direction: 'in' | 'out'): TransitionConfig {
  return typeof motion === 'function' ? motion({ direction }) : motion;
}

afterEach(() => {
  vi.restoreAllMocks();
});

describe('the fallbacks are the tokens', () => {
  // The presets read theme.css at run time and fall back to these when the
  // sheet is not loaded. A fallback that drifts from the sheet is a second
  // vocabulary that only shows up in a page that forgot the stylesheet.
  it.each(Object.entries(FALLBACK.duration))('--duration-%s is %ims', (rung, ms) => {
    expect(css).toMatch(new RegExp(`--duration-${rung}:\\s*${ms}ms;`));
  });

  it.each(Object.entries(FALLBACK.ease))('--ease-%s is cubic-bezier(%s)', (curve, points) => {
    expect(css).toMatch(
      new RegExp(`--ease-${curve}:\\s*cubic-bezier\\(${points.join(',\\s*')}\\);`),
    );
  });

  it('reads the fallback when the document declares nothing', () => {
    // jsdom loads no stylesheet, so this is the fallback path every consumer
    // hits before the theme has been parsed.
    expect(duration('slow')).toBe(320);
    expect(easing('enter')(0.25)).toBeGreaterThan(0.5);
  });

  it('reads the document over the fallback when it declares a token', async () => {
    // The tokens are read once the page is idle, never as a preset starts, so
    // a fresh copy of the module reads them on its first idle turn.
    vi.useFakeTimers();
    vi.spyOn(window, 'getComputedStyle').mockReturnValue({
      getPropertyValue: (name: string) =>
        name === '--duration-slow'
          ? '0.5s'
          : name === '--ease-enter'
            ? 'cubic-bezier(0, 0, 1, 1)'
            : '',
    } as CSSStyleDeclaration);
    vi.resetModules();
    const fresh = await import('./motion.js');
    vi.runAllTimers();
    vi.useRealTimers();
    expect(fresh.duration('slow')).toBe(500);
    expect(fresh.easing('enter')(0.25)).toBeCloseTo(0.25, 5);
  });

  it('reads the tokens again once the root element changes, such as for a theme', async () => {
    vi.useFakeTimers();
    let slow = '0.5s';
    vi.spyOn(window, 'getComputedStyle').mockImplementation(
      () =>
        ({
          getPropertyValue: (name: string) => (name === '--duration-slow' ? slow : ''),
        }) as CSSStyleDeclaration,
    );
    vi.resetModules();
    const fresh = await import('./motion.js');
    vi.runAllTimers();
    expect(fresh.duration('slow')).toBe(500);
    slow = '400ms';
    document.documentElement.dataset.theme = 'light';
    // A MutationObserver reports in a microtask, and the read waits for idle.
    await Promise.resolve();
    vi.runAllTimers();
    expect(fresh.duration('slow')).toBe(400);
    // Every copy of the module read the stand-in, so each reads the real
    // document again before the next case.
    vi.restoreAllMocks();
    delete document.documentElement.dataset.theme;
    await Promise.resolve();
    vi.runAllTimers();
    vi.useRealTimers();
  });
});

describe('bezier', () => {
  it('passes through the ends and follows a linear curve exactly', () => {
    const linear = bezier(0, 0, 1, 1);
    for (const x of [0, 0.1, 0.5, 0.9, 1]) expect(linear(x)).toBeCloseTo(x, 6);
  });

  it("matches the browser for CSS's ease-in-out at its midpoint", () => {
    // cubic-bezier(0.42, 0, 0.58, 1) is symmetric about the center, so y at
    // x=0.5 is exactly 0.5, which a solver that stops iterating early misses.
    expect(bezier(0.42, 0, 0.58, 1)(0.5)).toBeCloseTo(0.5, 3);
  });

  it('clamps outside the unit interval', () => {
    const f = bezier(0.22, 1, 0.36, 1);
    expect(f(-1)).toBe(0);
    expect(f(2)).toBe(1);
  });
});

describe('still', () => {
  it('is true where nothing can animate, which is every jsdom test', () => {
    expect(still(document.createElement('div'))).toBe(true);
  });

  it('is true when the reader asked for reduced motion', () => {
    vi.stubGlobal('matchMedia', () => ({ matches: true }));
    expect(still(animatable())).toBe(true);
    vi.unstubAllGlobals();
  });

  it('is false for a node that can animate and a reader who did not ask', () => {
    vi.stubGlobal('matchMedia', () => ({ matches: false }));
    expect(still(animatable())).toBe(false);
    vi.unstubAllGlobals();
  });
});

describe('the stylesheet honors reduced motion', () => {
  /** The body of the one reduced-motion media query, braces balanced. */
  function reducedMotionBody(): string {
    const head = css.search(/@media\s*\(prefers-reduced-motion:\s*reduce\)\s*\{/);
    expect(head, 'no reduced-motion block in theme.css').toBeGreaterThanOrEqual(0);
    const open = css.indexOf('{', head);
    let depth = 0;
    for (let i = open; i < css.length; i++) {
      if (css[i] === '{') depth++;
      if (css[i] === '}' && --depth === 0) return css.slice(open + 1, i);
    }
    throw new Error('unbalanced reduced-motion block');
  }

  /** Each rule in the block as its selector list and its declarations. */
  function rules(): { selectors: string[]; body: string }[] {
    return [...reducedMotionBody().matchAll(/([^{}]+)\{([^{}]*)\}/g)].map(([, sel, body]) => ({
      selectors: sel
        .replace(/\/\*[\s\S]*?\*\//g, '')
        .split(',')
        .map((s) => s.trim())
        .filter(Boolean),
      body,
    }));
  }

  const VIEW_TRANSITION = [
    '::view-transition-group(*)',
    '::view-transition-image-pair(*)',
    '::view-transition-old(*)',
    '::view-transition-new(*)',
  ];

  it('states the preference in one block', () => {
    // A second block is a second place to forget a selector.
    expect(css.match(/prefers-reduced-motion/g)).toHaveLength(1);
  });

  it('shortens the view transition pseudo-elements', () => {
    // The View Transitions API animates these on the root, and `*` does not
    // match a pseudo-element, so a page cross-faded for a reader who asked for
    // less motion and a consuming app kept a script check to stop it.
    const rule = rules().find((r) => r.selectors.some((s) => s.includes('::view-transition')));
    expect(rule, 'no view transition rule in the reduced-motion block').toBeTruthy();
    expect([...rule!.selectors].sort()).toEqual([...VIEW_TRANSITION].sort());
    expect(rule!.body).toMatch(/animation-duration:\s*1ms\s*!important/);
  });

  it('keeps the view transition selectors out of the element rule', () => {
    // A browser that does not know a pseudo-element drops the whole rule it
    // appears in, and the element rule has to survive in that browser.
    const element = rules().find((r) => r.selectors.includes('*'));
    expect(element, 'no element rule in the reduced-motion block').toBeTruthy();
    expect(element!.selectors).toEqual(['*', '*::before', '*::after']);
  });
});

describe('the presets', () => {
  const run = (fn: (node: Element) => ReturnType<typeof dialog>) => {
    vi.stubGlobal('matchMedia', () => ({ matches: false }));
    const motion = fn(animatable());
    vi.unstubAllGlobals();
    return { enter: resolve(motion, 'in'), exit: resolve(motion, 'out') };
  };

  it('read no computed style as they start', () => {
    // A transition starts in the click that mounts its element. A style read
    // there makes the browser restyle and lay out the whole page before the
    // mount is done, and again when the frame is drawn.
    const read = vi.spyOn(window, 'getComputedStyle');
    for (const preset of [dialog, scrim, popover, toast, fade]) run(preset);
    vi.stubGlobal('matchMedia', () => ({ matches: false }));
    resolve(drawer(animatable(), { side: 'left' }), 'in');
    vi.unstubAllGlobals();
    expect(read).not.toHaveBeenCalled();
  });

  it('play nothing where nothing can animate', () => {
    // The zero duration is what keeps every existing test green: Svelte skips
    // the animation and the element mounts and unmounts at once.
    expect(dialog(document.createElement('div'))).toEqual({ duration: 0 });
    expect(popover(document.createElement('div'))).toEqual({ duration: 0 });
  });

  it.each([
    ['dialog', dialog, 'slow', 'base'],
    ['scrim', scrim, 'slow', 'base'],
    ['popover', popover, 'base', 'fast'],
    ['toast', toast, 'base', 'fast'],
    ['fade', fade, 'base', 'fast'],
    ['collapse', collapse, 'base', 'fast'],
  ] as const)('%s leaves one rung faster than it enters', (_name, fn, inRung, outRung) => {
    const { enter, exit } = run(fn);
    expect(enter.duration).toBe(FALLBACK.duration[inRung]);
    expect(exit.duration).toBe(FALLBACK.duration[outRung]);
    expect(exit.duration!).toBeLessThan(enter.duration!);
  });

  it('enters on the enter curve and leaves on the exit curve', () => {
    const { enter, exit } = run(dialog);
    expect(enter.easing!(0.25)).toBeGreaterThan(0.5);
    expect(exit.easing!(0.25)).toBeLessThan(0.15);
  });

  it('draws the dialog settling to full size and full opacity', () => {
    const { enter } = run(dialog);
    expect(enter.css!(0, 1)).toBe('opacity: 0; transform: translateY(8px) scale(0.96)');
    expect(enter.css!(1, 0)).toBe('opacity: 1; transform: translateY(0px) scale(1)');
  });

  it('slides the drawer in from its own edge and never fades it', () => {
    vi.stubGlobal('matchMedia', () => ({ matches: false }));
    const right = resolve(drawer(animatable(), { side: 'right' }), 'in');
    const left = resolve(drawer(animatable(), { side: 'left' }), 'in');
    vi.unstubAllGlobals();
    expect(right.css!(0, 1)).toBe('transform: translateX(100%)');
    expect(left.css!(0, 1)).toBe('transform: translateX(-100%)');
    expect(right.css!(0, 1)).not.toContain('opacity');
  });

  it('keeps the transform a leaving list item is pinned with', () => {
    // Svelte holds a leaving item in place with an inline translate before
    // its exit starts. The exit has to draw from there, not from the corner
    // of the list.
    vi.stubGlobal('matchMedia', () => ({ matches: false }));
    const node = animatable() as HTMLElement;
    const motion = popover(node);
    node.style.transform = 'translate(12px, -40px)';
    const exit = resolve(motion, 'out');
    vi.unstubAllGlobals();
    expect(exit.css!(0, 1)).toBe(
      'opacity: 0; transform: translate(12px, -40px) translateY(-4px) scale(0.96)',
    );
    expect(exit.css!(1, 0)).toBe(
      'opacity: 1; transform: translate(12px, -40px) translateY(0px) scale(1)',
    );
  });

  it('fades an item in place and moves nothing', () => {
    // Beside animate:motion.reorder, Svelte pins a leaving row where it stood
    // with an inline transform. The fade leaves that transform alone, so the
    // row fades out on its own spot while its siblings close the gap.
    vi.stubGlobal('matchMedia', () => ({ matches: false }));
    const node = animatable() as HTMLElement;
    const motion = fade(node);
    node.style.transform = 'translate(0px, -40px)';
    const exit = resolve(motion, 'out');
    vi.unstubAllGlobals();
    expect(exit.css!(0, 1)).toBe('opacity: 0');
    expect(exit.css!(1, 0)).toBe('opacity: 1');
  });

  it('opens a row from nothing to its full height and clips it only while it moves', () => {
    // The node is a grid whose one child takes min-h-0, so a row at 0fr holds
    // no height. Overflow is hidden in the frames alone, so a notice at rest
    // keeps its focus ring and its shadow whole.
    const { enter } = run(collapse);
    expect(enter.css!(0, 1)).toBe('grid-template-rows: 0fr; overflow: hidden');
    expect(enter.css!(1, 0)).toBe('grid-template-rows: 1fr; overflow: hidden');
    expect(collapse(document.createElement('div'))).toEqual({ duration: 0 });
  });

  it('keeps a row out of the motion when asked, and moves it otherwise', () => {
    // A box an app sizes to the space a notice leaves, such as a preview,
    // was laid out again at every height the row passed through.
    vi.stubGlobal('matchMedia', () => ({ matches: false }));
    const held = collapse(animatable(), { travel: false });
    const moved = resolve(collapse(animatable(), { travel: true }), 'in');
    vi.unstubAllGlobals();
    expect(held).toEqual({ duration: 0 });
    expect(moved.duration).toBe(FALLBACK.duration.base);
    expect(moved.css!(0, 1)).toBe('grid-template-rows: 0fr; overflow: hidden');
  });

  it('closes the block margins of a row with the row', () => {
    // A notice a page spaces with mb-4 would otherwise take its margin the
    // moment it mounts and give it back the moment it unmounts.
    vi.stubGlobal('matchMedia', () => ({ matches: false }));
    const node = animatable() as HTMLElement;
    node.style.marginTop = '8px';
    node.style.marginBottom = '16px';
    document.body.append(node);
    const enter = resolve(collapse(node), 'in');
    vi.unstubAllGlobals();
    // The first frame reads the margins, and a detached node has no computed
    // style, so the node stays in the page until that frame has run.
    expect(enter.css!(0, 1)).toBe(
      'grid-template-rows: 0fr; overflow: hidden; margin-top: 0px; margin-bottom: 0px',
    );
    node.remove();
    expect(enter.css!(1, 0)).toBe(
      'grid-template-rows: 1fr; overflow: hidden; margin-top: 8px; margin-bottom: 16px',
    );
  });

  it('leaves a frame with no transform as it is', () => {
    vi.stubGlobal('matchMedia', () => ({ matches: false }));
    const node = animatable() as HTMLElement;
    node.style.transform = 'translate(12px, -40px)';
    const exit = resolve(scrim(node), 'out');
    vi.unstubAllGlobals();
    expect(exit.css!(0.5, 0.5)).toBe('opacity: 0.5');
  });

  it('play in no time from a page swap until the next frame', () => {
    // A page swap removes the page being left, and every exit on it would
    // hold it on screen. tests/ct/PageSwap.ct.spec.ts shows that in a browser.
    let frame: FrameRequestCallback = () => {};
    vi.stubGlobal('requestAnimationFrame', (callback: FrameRequestCallback) => {
      frame = callback;
      return 1;
    });
    vi.stubGlobal('cancelAnimationFrame', () => {});
    vi.stubGlobal('matchMedia', () => ({ matches: false }));
    const motion = toast(animatable());
    swapPage();
    const during = { enter: resolve(motion, 'in'), exit: resolve(motion, 'out') };
    frame(0);
    const after = resolve(motion, 'out');
    vi.unstubAllGlobals();
    expect(during).toEqual({ enter: { duration: 0 }, exit: { duration: 0 } });
    expect(after.duration).toBe(FALLBACK.duration.fast);
  });

  it('moves only opacity and transform', () => {
    // Anything else animates layout, which is paid for on every frame.
    for (const fn of [dialog, scrim, popover, toast, fade]) {
      const { enter } = run(fn);
      const props = [...enter.css!(0.5, 0.5).matchAll(/([a-z-]+):/g)].map((m) => m[1]);
      expect(props.every((p) => p === 'opacity' || p === 'transform')).toBe(true);
    }
  });
});

describe('glide', () => {
  const clock = () =>
    vi.useFakeTimers({ toFake: ['requestAnimationFrame', 'cancelAnimationFrame', 'performance'] });

  afterEach(() => {
    vi.unstubAllGlobals();
    vi.useRealTimers();
  });

  it('moves on the rung and the move curve, and ends exactly where it was sent', () => {
    clock();
    vi.stubGlobal('matchMedia', () => ({ matches: false }));
    const steps: number[] = [];
    const done = vi.fn();
    glide(animatable(), 'base', (p) => steps.push(p), done);
    expect(steps).toEqual([]);
    vi.advanceTimersByTime(100);
    const halfway = steps.at(-1)!;
    expect(halfway).toBeGreaterThan(0);
    expect(halfway).toBeLessThan(1);
    expect(done).not.toHaveBeenCalled();
    vi.advanceTimersByTime(FALLBACK.duration.base);
    expect(steps.at(-1)).toBe(1);
    expect(done).toHaveBeenCalledOnce();
    // The fake clock draws a frame every 16ms, and each step is the move
    // curve at the share of the base rung that frame has reached.
    const move = easing('move');
    expect(steps).toEqual(
      steps.map((_, i) => move(Math.min(1, (i * 16) / FALLBACK.duration.base))),
    );
  });

  it('takes longer on the slow rung', () => {
    clock();
    vi.stubGlobal('matchMedia', () => ({ matches: false }));
    const done = vi.fn();
    glide(animatable(), 'slow', () => {}, done);
    vi.advanceTimersByTime(FALLBACK.duration.base + 32);
    expect(done).not.toHaveBeenCalled();
    vi.advanceTimersByTime(FALLBACK.duration.slow);
    expect(done).toHaveBeenCalledOnce();
  });

  it('lands at once for a reader who asked for reduced motion', () => {
    vi.stubGlobal('matchMedia', (query: string) => ({ matches: query.includes('reduce') }));
    const steps: number[] = [];
    const done = vi.fn();
    glide(animatable(), 'slow', (p) => steps.push(p), done);
    expect(steps).toEqual([1]);
    expect(done).toHaveBeenCalledOnce();
  });

  it('lands at once in a document that plays no animations, or with no node', () => {
    for (const node of [document.createElement('div'), undefined]) {
      const steps: number[] = [];
      const done = vi.fn();
      glide(node, 'base', (p) => steps.push(p), done);
      expect(steps).toEqual([1]);
      expect(done).toHaveBeenCalledOnce();
    }
  });

  it('ends when its own step stops it, and never calls done', () => {
    clock();
    vi.stubGlobal('matchMedia', () => ({ matches: false }));
    const steps: number[] = [];
    const done = vi.fn();
    const stop: () => void = glide(
      animatable(),
      'base',
      (p) => {
        steps.push(p);
        if (p > 0) stop();
      },
      done,
    );
    vi.advanceTimersByTime(FALLBACK.duration.base * 2);
    expect(steps).toHaveLength(2);
    expect(done).not.toHaveBeenCalled();
  });

  it('calls no done when the last step stops it', () => {
    clock();
    vi.stubGlobal('matchMedia', () => ({ matches: false }));
    const done = vi.fn();
    const stop: () => void = glide(
      animatable(),
      'base',
      (p) => {
        if (p === 1) stop();
      },
      done,
    );
    vi.advanceTimersByTime(FALLBACK.duration.base * 2);
    expect(done).not.toHaveBeenCalled();
  });

  it('stops where the last frame left it and never calls done', () => {
    clock();
    vi.stubGlobal('matchMedia', () => ({ matches: false }));
    const steps: number[] = [];
    const done = vi.fn();
    const stop = glide(animatable(), 'slow', (p) => steps.push(p), done);
    vi.advanceTimersByTime(100);
    stop();
    const last = steps.at(-1);
    vi.advanceTimersByTime(FALLBACK.duration.slow * 2);
    expect(steps.at(-1)).toBe(last);
    expect(last).toBeLessThan(1);
    expect(done).not.toHaveBeenCalled();
  });
});

describe('reveal', () => {
  afterEach(() => {
    vi.unstubAllGlobals();
  });

  const frames = () =>
    new Promise<void>((done) => requestAnimationFrame(() => requestAnimationFrame(() => done())));

  function box() {
    const node = document.createElement('div');
    const animate = vi.fn();
    Object.defineProperty(node, 'animate', { value: animate });
    return { node, animate };
  }

  it('plays the content in on transform and opacity when the level rises', async () => {
    vi.stubGlobal('matchMedia', () => ({ matches: false }));
    const { node, animate } = box();
    const action = reveal(node, { level: 0, from: 'start' });
    await frames();
    action.update({ level: 1, from: 'start' });
    expect(animate).toHaveBeenCalledOnce();
    const [keyframes, timing] = animate.mock.calls[0];
    expect(keyframes).toEqual([
      { opacity: 0, transform: 'translateX(-8px)' },
      { opacity: 1, transform: 'none' },
    ]);
    expect(timing).toEqual({ duration: 200, easing: 'cubic-bezier(0.22, 1, 0.36, 1)' });
    action.destroy();
  });

  it('plays nothing when the level falls or holds', async () => {
    vi.stubGlobal('matchMedia', () => ({ matches: false }));
    const { node, animate } = box();
    const action = reveal(node, { level: 2, from: 'end' });
    await frames();
    action.update({ level: 1, from: 'end' });
    action.update({ level: 1, from: 'end' });
    expect(animate).not.toHaveBeenCalled();
    action.destroy();
  });

  it('plays nothing on the first state a page reads back after mount', () => {
    vi.stubGlobal('matchMedia', () => ({ matches: false }));
    const { node, animate } = box();
    const action = reveal(node, { level: 0, from: 'end' });
    action.update({ level: 1, from: 'end' });
    expect(animate).not.toHaveBeenCalled();
    action.destroy();
  });

  it('plays nothing for a reader who asked for reduced motion', async () => {
    vi.stubGlobal('matchMedia', () => ({ matches: true }));
    const { node, animate } = box();
    const action = reveal(node, { level: 0, from: 'start' });
    await frames();
    action.update({ level: 1, from: 'start' });
    expect(animate).not.toHaveBeenCalled();
    action.destroy();
  });

  it('comes in from the page end, from the top, and mirrored on a right-to-left page', async () => {
    vi.stubGlobal('matchMedia', () => ({ matches: false }));
    const shifts: string[] = [];
    for (const [from, dir] of [
      ['end', 'ltr'],
      ['top', 'ltr'],
      ['start', 'rtl'],
    ] as const) {
      const { node, animate } = box();
      node.style.direction = dir;
      document.body.append(node);
      const action = reveal(node, { level: 0, from });
      await frames();
      action.update({ level: 1, from });
      shifts.push(animate.mock.calls[0][0][0].transform);
      action.destroy();
      node.remove();
    }
    expect(shifts).toEqual(['translateX(8px)', 'translateY(-8px)', 'translateX(8px)']);
  });
});
