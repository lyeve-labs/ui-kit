import { describe, expect, it } from 'vitest';
import { readFileSync, readdirSync } from 'node:fs';
import { join } from 'node:path';

/**
 * A token in the wrong namespace is silent. Tailwind v4 does not warn, does not
 * fail the build and does not emit anything: the declaration lands in the
 * stylesheet as an ordinary custom property and the class the author expected
 * simply never matches.
 *
 * The seven brand type-scale tokens shipped as `--font-size-display` and its
 * six siblings. Tailwind reads font sizes from `--text-*`, so `text-display`,
 * `text-h1`, `text-h2`, `text-h3`, `text-body`, `text-caption` and `text-mono`
 * were never real classes. A grep across every consuming application found zero
 * uses of any of the seven, which is what a class that has never worked looks
 * like from the outside: nobody reports it, they just write `text-4xl` instead
 * and the brand scale goes unused.
 *
 * `--font-size-*` is the trap worth naming. It nests inside the recognized
 * `--font-*` namespace, so a guard that only checked prefixes would have passed
 * the exact defect it was written to catch. Tailwind reserves the sub-namespace
 * and generates nothing at all for it, verified by compiling both spellings
 * through tailwindcss 4.3.3.
 *
 * Lives beside the other library-wide suites rather than inside styles/, which
 * is a published directory: `files` ships src/lib/styles wholesale for the
 * styles.css export, and its test exclusions only cover dist.
 */

const css = readFileSync(join(__dirname, 'styles/theme.css'), 'utf8');

/** Every `.svelte` and `.ts` the package ships, tests excluded. */
function componentPaths(): string[] {
  const walk = (dir: string): string[] =>
    readdirSync(dir, { withFileTypes: true }).flatMap((e) =>
      e.isDirectory() ? walk(join(dir, e.name)) : [join(dir, e.name)],
    );
  return walk(join(__dirname, 'components')).filter((p) => p.endsWith('.svelte'));
}

function sourceFiles(): string[] {
  const walk = (dir: string): string[] =>
    readdirSync(dir, { withFileTypes: true }).flatMap((e) =>
      e.isDirectory() ? walk(join(dir, e.name)) : [join(dir, e.name)],
    );
  return walk(__dirname)
    .filter((p) => /\.(svelte|ts)$/.test(p) && !/\.test\.ts$/.test(p))
    .map((p) => readFileSync(p, 'utf8'));
}

/**
 * The namespaces Tailwind v4 turns into utilities.
 *
 * Deliberately narrower than everything Tailwind accepts. Tailwind also reads
 * `--opacity-*`, `--width-*`, `--border-color-*` and more, and none of them
 * belong in a design token file whose vocabulary is color, space, type and
 * elevation. A token outside this list fails here so a person decides whether
 * to widen the list or fix the token, rather than shipping a name that quietly
 * does nothing.
 */
const RECOGNIZED = [
  '--color-',
  '--spacing-',
  '--text-',
  '--font-',
  '--leading-',
  '--tracking-',
  '--radius-',
  '--shadow-',
  // An inner shadow composes with a drop shadow only from this namespace:
  // Tailwind keeps each in a variable of its own, and a second --shadow-*
  // utility on one element replaces the first.
  '--inset-shadow-',
  // bg-* reads a background image from here, and the kit's gradients are
  // tokens so a forced colors scheme and paper can switch each one off.
  '--background-image-',
  '--breakpoint-',
  '--container-',
  '--z-index-',
  '--ease-',
  '--animate-',
  '--blur-',
  '--perspective-',
  '--aspect-',
];

/**
 * Prefixes that sit inside a recognized namespace and still generate nothing.
 *
 * These are the CSS property names an author reaches for by instinct. Each one
 * passes a plain prefix check and produces no utility, so each has to be
 * rejected by name.
 */
const RESERVED = ['--font-size-'];

/**
 * Tokens that are read only through `var()` and are not meant to produce a
 * utility. Anything added here needs a comment saying which rule reads it,
 * because the entry turns off the only check that would notice the token is
 * invisible.
 *
 * The four durations and the two transition defaults. Tailwind has no
 * `--duration-*` namespace: `duration-fast` compiles to nothing on its own,
 * verified against tailwindcss 4.3.3, so theme.css declares the four utilities
 * by hand with `@utility` and each reads its token through var(). The two
 * `--default-transition-*` values are what every `transition-*` utility falls
 * back to. Tailwind reads them, so nothing in the kit has to.
 *
 * `--brand-hover-white` is the share of white the primary Button mixes into
 * brand-light for its hover fill, read through var() in that Button class. It
 * is a percentage, so no utility could take it.
 *
 * The exemption is not free: `namesEveryVarOnlyToken` below fails a token
 * listed here that nothing actually reads, which is the check the listing turns
 * off, put back one layer up.
 */
const VAR_ONLY: string[] = [
  '--duration-fast',
  '--duration-base',
  '--duration-slow',
  '--duration-progress',
  '--default-transition-duration',
  '--default-transition-timing-function',
  '--brand-hover-white',
];

/** The body of the `@theme` block, with comments removed. */
function themeBlock(source: string): string {
  const bare = source.replace(/\/\*[\s\S]*?\*\//g, '');
  const start = bare.indexOf('@theme');
  if (start === -1) return '';
  const open = bare.indexOf('{', start);
  if (open === -1) return '';
  let depth = 0;
  for (let i = open; i < bare.length; i += 1) {
    if (bare[i] === '{') depth += 1;
    else if (bare[i] === '}') {
      depth -= 1;
      if (depth === 0) return bare.slice(open + 1, i);
    }
  }
  return '';
}

/** Every custom property declared in the block, in source order. */
function declaredTokens(block: string): string[] {
  return [...block.matchAll(/^\s*(--[a-z0-9-]+)\s*:/gm)].map((m) => m[1]);
}

const tokens = declaredTokens(themeBlock(css));

describe('theme token namespaces', () => {
  it('reads the @theme block', () => {
    // A parser that silently returns nothing passes every assertion below it.
    // The block holds tens of tokens, so a low count means the block moved or
    // its braces changed shape, not that the palette shrank.
    expect(tokens.length).toBeGreaterThan(40);
  });

  it('declares no token twice', () => {
    // Two declarations of one name resolve by source order, so the value a
    // component gets depends on which line an editor happened to add last.
    const seen = new Set<string>();
    const repeats = tokens.filter((t) => (seen.has(t) ? true : (seen.add(t), false)));
    expect(repeats).toEqual([]);
  });

  it('puts every token in a namespace Tailwind turns into a utility', () => {
    const stray = tokens
      .filter((t) => !VAR_ONLY.includes(t))
      .filter((t) => !RECOGNIZED.some((prefix) => t.startsWith(prefix)));
    expect(
      stray,
      `these tokens generate no utility class. Rename them into one of ${RECOGNIZED.join(' ')} ` +
        'or add them to VAR_ONLY with the rule that reads them.',
    ).toEqual([]);
  });

  it('puts no token in a reserved sub-namespace that generates nothing', () => {
    // --font-size-* is the case this guard was written for. It passes the
    // --font- prefix check and emits no rule.
    const stray = tokens.filter((t) => RESERVED.some((prefix) => t.startsWith(prefix)));
    expect(stray, 'a reserved prefix produces no utility however plausible it reads').toEqual([]);
  });
});

describe('brand type scale', () => {
  const STEPS = ['display', 'h1', 'h2', 'h3', 'body', 'caption', 'mono'];

  it.each(STEPS)('sizes %s from the --text-* namespace', (step) => {
    // font-size comes from --text-*, so `text-h1` is a class only while the
    // token is spelled --text-h1.
    expect(tokens).toContain(`--text-${step}`);
    expect(tokens).not.toContain(`--font-size-${step}`);
  });

  it.each(STEPS)('leads %s from the --leading-* namespace', (step) => {
    // line-height comes from --leading-*, which these already used.
    expect(tokens).toContain(`--leading-${step}`);
  });

  it.each(['display', 'h1', 'h2', 'h3'])('tracks %s from the --tracking-* namespace', (step) => {
    // letter-spacing comes from --tracking-*, which these already used. Body,
    // caption and mono track at 0 and declare nothing.
    expect(tokens).toContain(`--tracking-${step}`);
  });

  it('keeps the families on --font-, which is where font-family comes from', () => {
    // font-sans and font-mono are correct today and are the two utilities the
    // applications lean on hardest. Renaming them into --text-* would turn every
    // one of them into a size.
    expect(tokens).toContain('--font-sans');
    expect(tokens).toContain('--font-mono');
    expect(css).toMatch(/font-family:\s*var\(--font-sans\)/);
  });

  it('states each step as a size and not as a family', () => {
    // A size declared under --font-* renders as a font-family utility carrying
    // a length, which computes to nothing and inherits the parent face. `mono`
    // is excluded because it names both a real family and a real size: the
    // family is --font-mono and the size is --text-mono, and the two are
    // different tokens rather than one token in the wrong place.
    for (const step of STEPS.filter((s) => s !== 'mono')) {
      expect(tokens).not.toContain(`--font-${step}`);
    }
  });
});

describe('the elevation scale', () => {
  /** Layer name to value, in the order the file declares them. */
  const layers = [...themeBlock(css).matchAll(/--z-index-([a-z-]+):\s*(\d+)/g)].map(
    ([, name, value]) => ({ name, value: Number(value) }),
  );

  it('declares a layer for every kind of thing that floats', () => {
    // Seven components carried a bare z-50 and one carried z-[60], so which
    // overlay won was decided by document order: a Dropdown opened after a
    // Modal painted over it, and the same two the other way round did not.
    expect(layers.map((l) => l.name)).toEqual([
      'pinned',
      'dropdown',
      'overlay',
      'drawer',
      'modal',
      'tooltip',
      'toast',
      'skip-link',
    ]);
  });

  it('orders the layers strictly, so no two can tie', () => {
    // A tie is the defect with a smaller surface: two layers on one number
    // resolve by document order exactly as one shared number did.
    const values = layers.map((l) => l.value);
    for (let i = 1; i < values.length; i += 1) {
      expect(
        values[i],
        `${layers[i].name} does not sit above ${layers[i - 1].name}`,
      ).toBeGreaterThan(values[i - 1]);
    }
  });

  it('starts above the range a consuming app uses for its own chrome', () => {
    // The admin's own chrome sits at z-10 and z-20. A kit layer landing on
    // either number ties with it and resolves, again, by document order.
    const floating = layers.filter((l) => l.name !== 'pinned');
    expect(Math.min(...floating.map((l) => l.value))).toBeGreaterThanOrEqual(40);
  });

  it('keeps a pinned cell under the chrome of a consuming app', () => {
    // The cell in use rises over the pinned cells of later rows and no
    // further. At the app's z-10 it would tie with a sticky header there, and
    // the tie resolves by document order, which puts the table on top.
    expect(layers.find((l) => l.name === 'pinned')?.value).toBe(1);
  });
});

describe('motion is declared where a designer can find it', () => {
  const block = themeBlock(css);
  const durations = [...block.matchAll(/--duration-([a-z-]+):\s*(\d+)ms/g)].map(
    ([, name, value]) => ({ name, value: Number(value) }),
  );
  const eases = [...block.matchAll(/--ease-([a-z-]+):\s*cubic-bezier\(([^)]+)\)/g)].map(
    ([, name, points]) => ({ name, points: points.split(',').map(Number) }),
  );

  it('states the four rungs, each slower than the one before', () => {
    // A ladder is only a ladder if it climbs. Two rungs at one value give a
    // component two names for one speed and the reader no way to choose.
    expect(durations.map((d) => d.name)).toEqual(['fast', 'base', 'slow', 'progress']);
    for (let i = 1; i < durations.length; i += 1) {
      expect(durations[i].value).toBeGreaterThan(durations[i - 1].value);
    }
  });

  it('states the three curves, each shaped for its direction', () => {
    const byName = Object.fromEntries(eases.map((e) => [e.name, e.points]));
    expect(Object.keys(byName).sort()).toEqual(['enter', 'exit', 'move']);
    // An entrance decelerates: the curve is already past halfway at a quarter
    // of the time. An exit accelerates: at a quarter it has barely moved. A
    // move is symmetric about the middle.
    expect(sample(byName.enter, 0.25)).toBeGreaterThan(0.5);
    expect(sample(byName.exit, 0.25)).toBeLessThan(0.15);
    expect(sample(byName.move, 0.5)).toBeCloseTo(0.5, 1);
  });

  it('hands the transition utilities the fast rung and the move curve', () => {
    // `transition-colors` on its own has to be complete, or every component
    // goes back to stating a duration beside it.
    expect(block).toMatch(/--default-transition-duration:\s*var\(--duration-fast\)/);
    expect(block).toMatch(/--default-transition-timing-function:\s*var\(--ease-move\)/);
  });

  it.each(['fast', 'base', 'slow', 'progress'])('declares the duration-%s utility', (rung) => {
    // The token alone is not a class. The utility is what a component writes,
    // and it has to set the same custom property Tailwind's duration-* sets or
    // a `transition-*` after it in the class list wins.
    expect(css).toMatch(
      new RegExp(
        `@utility duration-${rung} \\{\\s*--tw-duration: var\\(--duration-${rung}\\);\\s*transition-duration: var\\(--duration-${rung}\\);`,
      ),
    );
  });

  it('keeps the reduced-motion block below them, where it overrides them', () => {
    // The block is the authority on whether any of these run at all. A token
    // declared after it would still be honored, but a reader would have to
    // work that out. Declared before, the file reads in the order it applies.
    expect(css.indexOf('--duration-fast')).toBeLessThan(css.indexOf('prefers-reduced-motion'));
  });

  it('names every var-only token somewhere that reads it', () => {
    // The point of VAR_ONLY is to exempt a token from the utility check. A
    // token that nothing reads is exactly what that check exists to catch, so
    // the exemption has to earn itself. The two defaults are read by Tailwind's
    // own transition utilities and by nothing in this tree.
    const sources = [...sourceFiles(), css];
    const unread = VAR_ONLY.filter(
      (token) =>
        !token.startsWith('--default-') && !sources.some((src) => src.includes(`var(${token})`)),
    );
    expect(unread, 'exempted from the utility check and read by nothing').toEqual([]);
  });
});

/** A cubic bezier's y at x, by bisection on t. Enough precision for a shape check. */
function sample([x1, y1, x2, y2]: number[], x: number): number {
  const at = (p1: number, p2: number, t: number) =>
    3 * (1 - t) * (1 - t) * t * p1 + 3 * (1 - t) * t * t * p2 + t * t * t;
  let lo = 0;
  let hi = 1;
  for (let i = 0; i < 40; i += 1) {
    const mid = (lo + hi) / 2;
    if (at(x1, x2, mid) < x) lo = mid;
    else hi = mid;
  }
  return at(y1, y2, (lo + hi) / 2);
}

describe('the one entrance that is a CSS animation', () => {
  it('declares popover-in in the stylesheet every consumer imports', () => {
    // Svelte renames a scoped keyframe to `svelte-<hash>-<name>` and rewrites
    // only the references inside that same block, so a Tailwind class asking
    // for `popover-in` in a component would find no rule. An animation-name
    // that resolves to nothing is not an error: the element simply appears,
    // which is how four entrances were once dead in every consumer.
    expect(css).toMatch(/@keyframes\s+popover-in\b/);
    expect(themeBlock(css)).toMatch(
      /--animate-popover-in:\s*popover-in var\(--duration-base\) var\(--ease-enter\)/,
    );
  });

  it('leaves no keyframe in a component, where the name would be rewritten', () => {
    const offenders = componentPaths()
      .filter((p) => readFileSync(p, 'utf8').includes('@keyframes'))
      .map((p) => p.split('/').pop());
    expect(offenders, 'a keyframe named from a class attribute has to be global').toEqual([]);
  });

  it('is played only inside a details element, which the browser shows and hides', () => {
    // A part inside <details> cannot leave through a Svelte transition, so only
    // such a part may ask for the animation: the account menu's panel and an
    // accordion item's body. Any other surface belongs on the popover preset.
    const players = componentPaths()
      .filter((p) => readFileSync(p, 'utf8').includes('animate-popover-in'))
      .map((p) => p.split('/').pop());
    expect(players).toEqual(['AccordionItem.svelte', 'AccountMenu.svelte']);
  });
});

describe('the indeterminate progress loop', () => {
  it('declares progress-sweep in the stylesheet every consumer imports', () => {
    // A loop keeps its own period, and it moves on the move curve.
    expect(themeBlock(css)).toMatch(
      /--animate-progress-sweep:\s*progress-sweep \d+(?:\.\d+)?m?s var\(--ease-move\) infinite;/,
    );
  });

  it('travels on transform alone, so nothing is laid out on any frame', () => {
    const frames = /@keyframes\s+progress-sweep\s*\{([\s\S]*?)\n\}/.exec(css);
    expect(frames, 'no progress-sweep keyframe').not.toBeNull();
    const props = [...frames![1].matchAll(/([a-z-]+)\s*:/g)].map((m) => m[1]);
    expect(new Set(props)).toEqual(new Set(['transform']));
  });
});

/**
 * The console renders none of the brand ramp below its H3. Its body copy is
 * 14px and its labels are 12px, and the ramp holds neither: it steps 16 to 22
 * with nothing between and its smallest step is 13. So there are two scales,
 * and the question these tests settle is which one a component may reach into
 * and whether either holds a step nobody renders.
 *
 * Five ramp tokens were referenced by nothing while 87 class attributes named a
 * size the token file never mentioned. Both halves are checked here: a size the
 * components render has to be declared, and a console step that is declared has
 * to be rendered.
 */
describe('console type scale', () => {
  /** The six steps the components are drawn in, at the px they render. */
  const CONSOLE: Record<string, { size: number; leading: number }> = {
    xs: { size: 12, leading: 16 },
    sm: { size: 14, leading: 20 },
    base: { size: 16, leading: 24 },
    lg: { size: 18, leading: 28 },
    xl: { size: 20, leading: 28 },
    '2xl': { size: 24, leading: 32 },
  };

  const RAMP = ['display', 'h1', 'h2', 'h3', 'body', 'caption', 'mono'];

  /** Every Tailwind font-size step, whether or not this file declares it. */
  const TAILWIND = [
    'xs',
    'sm',
    'base',
    'lg',
    'xl',
    '2xl',
    '3xl',
    '4xl',
    '5xl',
    '6xl',
    '7xl',
    '8xl',
    '9xl',
  ];

  /**
   * Source with its prose removed. Every one of these files explains its type
   * choices, and a comment naming a size it decided against reads to any scan
   * as the component asking for that size.
   */
  const strip = (src: string) =>
    src
      .replace(/<!--[\s\S]*?-->/g, '')
      .replace(/\/\*[\s\S]*?\*\//g, '')
      .replace(/\/\/[^\n]*/g, '');

  /** The font-size steps the components actually ask for. */
  function rendered(): Set<string> {
    const found = new Set<string>();
    for (const src of sourceFiles()) {
      for (const [, name] of strip(src).matchAll(/\btext-(\[[^\]]*\]|[a-z0-9]+)\b/g)) {
        if (TAILWIND.includes(name) || RAMP.includes(name) || name.startsWith('[')) found.add(name);
      }
    }
    return found;
  }

  /** rem values in the @theme block, in px. */
  function px(token: string): number | undefined {
    const m = new RegExp(`${token}:\\s*([0-9.]+)rem`).exec(themeBlock(css));
    return m ? Number(m[1]) * 16 : undefined;
  }

  /** `calc(1.25 / 0.875)` is a ratio of rem values, so its numerator is the px. */
  function leadingPx(step: string): number | undefined {
    const m = new RegExp(`--text-${step}--line-height:\\s*calc\\(([0-9.]+) / [0-9.]+\\)`).exec(
      themeBlock(css),
    );
    return m ? Number(m[1]) * 16 : undefined;
  }

  it.each(Object.keys(CONSOLE))('declares %s, and declares it as a size', (step) => {
    expect(tokens).toContain(`--text-${step}`);
    expect(px(`--text-${step}`)).toBe(CONSOLE[step].size);
  });

  it.each(Object.keys(CONSOLE))('gives %s the leading it already rendered at', (step) => {
    // A --text-* token sets font-size alone. Declaring the size without the
    // ratio would leave every line in the console at whatever leading it
    // inherited, which is the one way this file could restyle the product
    // while claiming to name it.
    expect(tokens).toContain(`--text-${step}--line-height`);
    expect(leadingPx(step)).toBe(CONSOLE[step].leading);
  });

  it('renders no size the theme file leaves undeclared', () => {
    // The class is what a component asks for. The token is what answers. A
    // component reaching for text-3xl or text-[15px] is a size nobody chose
    // and nobody can find from this file.
    const declared = [...Object.keys(CONSOLE), ...RAMP];
    expect([...rendered()].filter((step) => !declared.includes(step)).sort()).toEqual([]);
  });

  it('declares no console step the components stopped rendering', () => {
    // The other direction, and the defect this scale was written to end. A
    // token nothing reads is a decision with no consequence, which is how
    // five ramp steps came to be declared and referenced nowhere.
    const used = rendered();
    expect(Object.keys(CONSOLE).filter((step) => !used.has(step))).toEqual([]);
  });

  it('keeps the two scales apart at every step but the two that overlap', () => {
    // A console surface reaches the ramp exactly twice, and both are headings:
    // PageHeader takes H2 for the page title and SectionHeading takes H3 for a
    // section head. Anything below those is the console's own scale, because
    // the ramp has no step at 14px and its 13px caption is not the console's
    // 12px label.
    const fromRamp = [...rendered()].filter((step) => RAMP.includes(step));
    expect(fromRamp.sort()).toEqual(['h2', 'h3']);
  });

  it('leaves the larger Tailwind steps alone, where a marketing page reaches', () => {
    // Redeclaring a step the kit does not render would change the size of a
    // heading on every site that imports this stylesheet, none of which asked
    // the kit for a type scale.
    for (const step of TAILWIND.filter((s) => !(s in CONSOLE))) {
      expect(tokens, `--text-${step} is not the kit's to state`).not.toContain(`--text-${step}`);
    }
  });
});

/**
 * Depth is shadows and background images, never a border or a size.
 *
 * A glow that grew a border, or a highlight drawn as one, would move every
 * neighbor of the surface the moment it appeared, which is a layout shift the
 * reader sees on every hover and every focus. These read the declarations
 * rather than a rendered page, so a value that sneaks a length into the wrong
 * property fails here before any page is drawn.
 */
/** A shadow list split at its top-level commas, so a color-mix stays whole. */
function layers(list: string): string[] {
  const out = [''];
  let depth = 0;
  for (const ch of list) {
    if (ch === '(') depth += 1;
    if (ch === ')') depth -= 1;
    if (ch === ',' && depth === 0) out.push('');
    else out[out.length - 1] += ch;
  }
  return out;
}

describe('depth', () => {
  const block = themeBlock(css);
  const value = (token: string) =>
    new RegExp(`${token}:\\s*([^;]+);`).exec(block)?.[1].replace(/\s+/g, ' ').trim() ?? '';

  it('declares the shadow ramp from a control to a dialog', () => {
    expect(tokens.filter((t) => t.startsWith('--shadow-'))).toEqual([
      '--shadow-raised',
      '--shadow-card',
      '--shadow-popover',
      '--shadow-overlay',
      '--shadow-glow',
      '--shadow-primary',
      '--shadow-primary-hover',
      '--shadow-mark',
    ]);
  });

  it('casts each rung of the ramp further than the one below it', () => {
    // The largest blur on a rung, which is how far its shadow reaches. A menu
    // that cast no further than the card it opened from would read as part of
    // the card.
    const reach = (token: string) =>
      Math.max(...[...value(token).matchAll(/\b0 -?\d+px (\d+)px/g)].map((m) => Number(m[1])));
    const ramp = ['--shadow-raised', '--shadow-card', '--shadow-popover', '--shadow-overlay'];
    for (let i = 1; i < ramp.length; i += 1) {
      expect(reach(ramp[i]), `${ramp[i]} against ${ramp[i - 1]}`).toBeGreaterThan(
        reach(ramp[i - 1]),
      );
    }
  });

  it('builds every shadow from the three depth colors, so each one follows the theme', () => {
    for (const token of tokens.filter((t) => /^--(?:inset-)?shadow-/.test(t))) {
      const colors = [...value(token).matchAll(/var\(--color-([a-z-]+)\)/g)].map((m) => m[1]);
      // bevel is a white edge on a filled button's own color, the same in
      // both themes, so it names no token. The primary button's pool is the
      // halo, its own fill color under a name paper can switch off.
      // The primary button's two tokens are the raised rung by name.
      if (token === '--inset-shadow-bevel' || token.startsWith('--shadow-primary')) continue;
      const allowed = ['highlight', 'shade', 'glow'];
      expect(colors.length, `${token} names no depth color`).toBeGreaterThan(0);
      expect(
        colors.every((c) => allowed.includes(c)),
        token,
      ).toBe(true);
    }
  });

  it('casts the raised shadow under the primary button at rest and under the pointer', () => {
    // A pool of brand light under the one bright button on a screen read as
    // glare. The tokens stay for a consumer that reads them, at the raised value.
    expect(value('--shadow-primary')).toBe('var(--shadow-raised)');
    expect(value('--shadow-primary-hover')).toBe('var(--shadow-raised)');
  });

  it('lifts the primary fill with white at 8%', () => {
    expect(value('--background-image-lift')).toBe(
      'linear-gradient(180deg, rgb(255 255 255 / 0.08), transparent 70%)',
    );
  });

  it('draws the top light as a 1px line with no blur, so no text sits on it', () => {
    expect(value('--inset-shadow-highlight')).toBe('inset 0 1px 0 0 var(--color-highlight)');
  });

  it('keeps every inner shadow inset, so it paints inside the border it sits on', () => {
    for (const token of tokens.filter((t) => t.startsWith('--inset-shadow-'))) {
      for (const layer of layers(value(token))) {
        expect(layer.trim(), token).toMatch(/^inset /);
      }
    }
  });

  it('redeclares the depth colors in the light palette, the print block and forced colors', () => {
    // A depth color left out of the light block keeps the dark one, and a
    // black shade at half strength on a white card reads as a smudge.
    const light = css.slice(css.indexOf("html[data-theme='light'] {"));
    const print = css.slice(css.indexOf('@media print'));
    // The canvas adds light in dark and cannot on white, and the dark card
    // draws no layer, so each is drawn again for the light palette rather
    // than inherited.
    for (const name of ['canvas', 'card']) {
      expect(light.slice(0, light.indexOf('\n}')), `light ${name}`).toContain(
        `--background-image-${name}:`,
      );
    }
    for (const name of ['highlight', 'shade', 'glow']) {
      expect(light.slice(0, light.indexOf('}')), `light ${name}`).toContain(`--color-${name}:`);
      expect(print, `print ${name}`).toMatch(new RegExp(`--color-${name}: transparent`));
    }
    const forced = css.slice(css.indexOf('@media (forced-colors: active)'));
    expect(forced).toMatch(/--color-glow: transparent/);
    // Print turns the brand black, so a pool built from the brand printed a
    // black blur under the primary button. The pool has its own token, and
    // paper and forced colors turn it off.
    expect(value('--color-halo')).toBe('var(--color-brand)');
    expect(print).toMatch(/--color-halo: transparent/);
    expect(forced).toMatch(/--color-halo: transparent/);
    for (const name of [
      'hero',
      'accent',
      'accent-y',
      'canvas',
      'sidebar',
      'card',
      'lift',
      'rule-y',
      'rule-end',
    ]) {
      expect(forced, `forced ${name}`).toMatch(new RegExp(`--background-image-${name}: none`));
      expect(print, `print ${name}`).toMatch(new RegExp(`--background-image-${name}: none`));
    }
  });

  it('keeps focus visible as an outline where shadows are not drawn', () => {
    // A field draws its focus as a ring, and a ring is a box shadow. Unlayered,
    // so it wins over the outline-none the field carries.
    const forced = css.slice(css.indexOf('@media (forced-colors: active)'));
    const rule = forced.slice(forced.indexOf(':focus-visible'));
    expect(rule).toMatch(/^:focus-visible \{\s*outline: 2px solid Highlight;/);
    expect(css.indexOf('@media (forced-colors: active)')).toBeLessThan(css.indexOf('@layer base'));
  });

  it('draws focus as the outline alone, with no glow around it', () => {
    // Every rule whose selector names :focus-visible, read up to its close.
    const rules = [...css.matchAll(/([^{};]*:focus-visible[^{]*)\{([^}]*)\}/g)];
    expect(rules.length).toBeGreaterThan(0);
    for (const [, selector, body] of rules) {
      expect(body, selector.trim()).not.toMatch(/box-shadow/);
    }
  });

  it('runs the hero wash from ink into violet, and the accent from brand into violet', () => {
    expect(value('--background-image-hero')).toMatch(
      /color-mix\(in srgb, var\(--color-violet\) \d+%, var\(--color-ink\)\) 0%, var\(--color-ink\) 100%/,
    );
    expect(value('--background-image-accent')).toBe(
      'linear-gradient(90deg, var(--color-brand), var(--color-violet))',
    );
    expect(value('--background-image-accent-y')).toBe(
      'linear-gradient(180deg, var(--color-brand), var(--color-violet))',
    );
  });

  it('paints the accent only on marks, never behind text', () => {
    // A gradient behind a label has two contrast ratios and the reader gets
    // the worse one. The accent is for an indicator a few pixels wide and a
    // progress fill, and each sits on solid brand for where it is not drawn.
    const users = componentPaths()
      .map((p) => ({ name: p.split('/').pop()!, src: readFileSync(p, 'utf8') }))
      .filter((f) => /\bbg-accent(?:-y)?\b/.test(f.src))
      .map((f) => f.name)
      .sort();
    expect(users).toEqual(['Progress.svelte', 'SidebarNav.svelte', 'Tabs.svelte']);
    for (const name of users) {
      const src = readFileSync(join(__dirname, 'components', name), 'utf8');
      for (const [cls] of src.matchAll(/\S*bg-accent(?:-y)?\b/g)) {
        const prefix = cls.slice(0, cls.indexOf('bg-accent'));
        expect(src, `${name} paints ${cls} with no solid brand under it`).toContain(
          `${prefix}bg-brand `,
        );
        // The horizontal accent runs from the start edge, so under
        // right-to-left the mark is mirrored, as the header rule is.
        if (!cls.endsWith('-y')) {
          expect(src, `${name} does not mirror ${cls} under rtl`).toContain(
            `rtl:${prefix}-scale-x-100`,
          );
        }
      }
    }
  });
});
