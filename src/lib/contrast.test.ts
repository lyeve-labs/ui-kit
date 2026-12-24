import { describe, expect, it } from 'vitest';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { APP_HEADER, NAV_ROW_REST, PANEL_DANGER_SURFACE } from './internal/layout.js';
import { contrast } from './utils/palette.js';

/**
 * The palette is the one place a defect reaches every surface at once, and it
 * is the one place nothing was measuring. Five tokens shipped below the AA
 * floor: danger read 2.85:1 on the default ground, so every form error in the
 * library was unreadable. The light focus ring read 2.39:1, so the one
 * affordance a keyboard user has for locating themselves was the element that
 * failed, and `line` read 1.25:1 on every input border. lyeve-admin had grown a
 * block of corrections on top of the kit, which the other two apps did not
 * carry, so the same component was accessible in one app and not in another.
 *
 * These are arithmetic, not opinion. The file is parsed rather than duplicated
 * so a token can never pass here and ship a different value.
 *
 * Lives beside the other library-wide suites rather than inside styles/, which
 * is a published directory: `files` ships src/lib/styles wholesale for the
 * styles.css export, and its test exclusions only cover dist.
 */

const css = readFileSync(join(__dirname, 'styles/theme.css'), 'utf8');

const ratio = contrast;

/** Flatten `fg` at `alpha` over `bg`, which is what a /10 tint actually paints. */
function over(fg: string, bg: string, alpha: number): string {
  const mix = (i: number) =>
    Math.round(
      parseInt(fg.slice(i, i + 2), 16) * alpha + parseInt(bg.slice(i, i + 2), 16) * (1 - alpha),
    )
      .toString(16)
      .padStart(2, '0');
  return `#${mix(1)}${mix(3)}${mix(5)}`;
}

/**
 * Tokens from one block of the stylesheet. The dark palette is everything
 * before the light block, so a value moved out of `@theme` still gets measured.
 * The light palette is that block alone. Read to the end of the file, the
 * print block's black on white overwrote every light value, so each light
 * case measured the paper palette and passed whatever the screen showed.
 */
function palette(scope: 'dark' | 'light'): Record<string, string> {
  const marker = css.indexOf("html[data-theme='light'] {");
  const region =
    scope === 'dark' ? css.slice(0, marker) : css.slice(marker, css.indexOf('}', marker));
  const out: Record<string, string> = {};
  // An eighth and ninth digit are an alpha, which only an edge drawn over a
  // fill of its own carries.
  for (const [, name, value] of region.matchAll(
    /--color-([a-z0-9-]+):\s*(#[0-9a-f]{6}(?:[0-9a-f]{2})?)\s*;/gi,
  )) {
    out[name] = value.toLowerCase();
  }
  return out;
}

const dark = palette('dark');
const light = palette('light');

/**
 * The focus color a palette paints. The token is declared once, inline, so
 * each element reads the color it names where it stands: brand-deep, which
 * every palette already holds to 4.5:1 as text.
 */
function focusColor(_scope: 'dark' | 'light', tokens: Record<string, string>): string {
  const named = /@theme inline \{[^}]*--color-focus: var\(--color-([a-z-]+)\);/.exec(css);
  expect(named, 'no inline focus color').toBeTruthy();
  return tokens[named![1]];
}

/** Body text sits on one of these three. A token has to clear the worst. */
const GROUNDS = ['ink', 'surface', 'surface-2'] as const;

/** Tokens used as text. Each is also painted inside a tint of itself. */
const TEXT_TOKENS = [
  'fg',
  'muted',
  'faint',
  'brand',
  'brand-deep',
  'violet',
  'success',
  'warn',
  'danger',
];

describe.each([
  ['dark', dark],
  ['light', light],
] as const)('%s palette', (scope, tokens) => {
  it('defines every token the other palette defines', () => {
    const other = scope === 'dark' ? light : dark;
    // A color whose only definition lives in one theme block keeps the other
    // theme's value and reads as the wrong color there.
    expect(Object.keys(tokens).sort()).toEqual(Object.keys(other).sort());
  });

  it.each(TEXT_TOKENS)('%s clears 4.5:1 as text on every ground', (name) => {
    const color = tokens[name];
    expect(color, `${name} missing from the ${scope} palette`).toBeTruthy();
    for (const ground of GROUNDS) {
      expect(ratio(color, tokens[ground]), `${name} on ${ground}`).toBeGreaterThanOrEqual(4.5);
    }
  });

  it.each(['brand', 'violet', 'success', 'warn', 'danger'])(
    '%s clears 4.5:1 inside a 10 percent tint of itself',
    (name) => {
      // The bg-token/10 badge drags the background toward the text, so a value
      // that passes on the bare canvas can still fail inside its own chip.
      const color = tokens[name];
      expect(
        ratio(color, over(color, tokens.surface, 0.1)),
        `${name} in its own tint`,
      ).toBeGreaterThanOrEqual(4.5);
    },
  );

  it('gives a filled button label 4.5:1 against its own field', () => {
    // Every filled variant pairs `text-ink` with a `bg-*`, and ink inverts with
    // the theme, so both roles have to hold in both palettes.
    for (const name of ['brand', 'violet', 'danger']) {
      expect(ratio(tokens.ink, tokens[name]), `ink on ${name}`).toBeGreaterThanOrEqual(4.5);
    }
  });

  it('draws the focus ring at 3:1 or better', () => {
    // SC 1.4.11. A transparent mix of brand at 60 percent put it at 2.39:1 on
    // the light palette, so each palette names an opaque token for it.
    const focus = focusColor(scope, tokens);
    for (const ground of GROUNDS) {
      expect(ratio(focus, tokens[ground]), `focus ring on ${ground}`).toBeGreaterThanOrEqual(3);
    }
  });

  it('draws an interactive border at 3:1 or better', () => {
    // SC 1.4.11 again. `line` is 1.23:1 on surface and stays the divider color. A control
    // whose boundary is the only thing identifying it uses line-strong.
    for (const ground of ['surface', 'surface-2'] as const) {
      expect(
        ratio(tokens['line-strong'], tokens[ground]),
        `line-strong on ${ground}`,
      ).toBeGreaterThanOrEqual(3);
    }
  });

  it('rests a field and a choice on 3:1 in light, and on the dark edges unchanged', () => {
    // SC 1.4.11. In light a field's fill is 1.14:1 on the page, so the edge is
    // what draws it, and line was 1.41:1 on a card and 1.32:1 on the page.
    // Dark keeps the soft edge, which a label, a fill and a value carry.
    if (scope === 'light') {
      for (const name of ['line-field', 'line-choice'] as const) {
        for (const ground of ['surface', 'ink'] as const) {
          expect(
            ratio(tokens[name], tokens[ground]),
            `${name} on ${ground}`,
          ).toBeGreaterThanOrEqual(3);
        }
      }
      expect(tokens['line-field-hover']).toBe(tokens.muted);
    } else {
      expect(tokens['line-field']).toBe(tokens.line);
      expect(tokens['line-field-hover']).toBe(tokens['line-strong']);
      expect(tokens['line-choice']).toBe(`${tokens['line-strong']}99`);
    }
  });

  it('draws a suggested value at AA for its tag and 3:1 for its border', () => {
    // A field holding an assistant's suggestion swaps its border to violet and
    // labels it with a violet tag, and the bar above the form carries the
    // sentence on an 8 percent violet tint.
    for (const ground of GROUNDS) {
      expect(ratio(tokens.violet, tokens[ground]), `tag on ${ground}`).toBeGreaterThanOrEqual(4.5);
    }
    for (const ground of ['surface', 'surface-2'] as const) {
      expect(ratio(tokens.violet, tokens[ground]), `border on ${ground}`).toBeGreaterThanOrEqual(3);
    }
    for (const ground of GROUNDS) {
      const bar = over(tokens.violet, tokens[ground], 0.08);
      expect(ratio(tokens.fg, bar), `bar sentence on ${ground}`).toBeGreaterThanOrEqual(4.5);
      expect(ratio(tokens.violet, bar), `bar icon on ${ground}`).toBeGreaterThanOrEqual(3);
    }
  });
});

describe('the light palette', () => {
  it('is the screen block and not the print one', () => {
    // Print collapses every text token to black on white. A light palette
    // with no gray in it is the print block read in its place.
    expect(light.surface).toBe('#ffffff');
    expect(light['surface-2']).not.toBe('#ffffff');
    expect(light.brand).not.toBe('#000000');
  });
});

describe('Avatar initials', () => {
  // Each fill names its own text. A fill with an alpha is measured flattened
  // over every ground an avatar sits on, since the ground shows through it.
  const src = readFileSync(join(__dirname, 'components/Avatar.svelte'), 'utf8');
  const fills = [...src.matchAll(/'bg-([a-z-]+)(?:\/(\d+))? text-([a-z-]+)'/g)].map(
    ([, bg, alpha, text]) => ({ bg, alpha: alpha === undefined ? 1 : Number(alpha) / 100, text }),
  );

  it('finds all eight fills, each with its text', () => {
    expect(fills).toHaveLength(8);
  });

  it.each([
    ['dark', dark],
    ['light', light],
  ] as const)('clear 4.5:1 on every fill in the %s palette', (_scope, tokens) => {
    for (const { bg, alpha, text } of fills) {
      for (const ground of GROUNDS) {
        const fill = over(tokens[bg], tokens[ground], alpha);
        expect(
          ratio(tokens[text], fill),
          `${text} on ${bg}/${alpha * 100} over ${ground}`,
        ).toBeGreaterThanOrEqual(4.5);
      }
    }
  });
});

describe("the active Tab's count", () => {
  const src = readFileSync(join(__dirname, 'components/Tabs.svelte'), 'utf8');
  const [, alpha] = /active === tab\.id \? 'bg-brand\/(\d+) text-brand'/.exec(src) ?? [];

  it.each([
    ['dark', dark],
    ['light', light],
  ] as const)('clears 4.5:1 in the %s palette', (_scope, tokens) => {
    expect(alpha, 'the active count paint').toBeDefined();
    for (const ground of GROUNDS) {
      const fill = over(tokens.brand, tokens[ground], Number(alpha) / 100);
      expect(
        ratio(tokens.brand, fill),
        `brand on brand/${alpha} over ${ground}`,
      ).toBeGreaterThanOrEqual(4.5);
    }
  });
});

describe('a chip on a row that highlights', () => {
  // A SidebarNav badge and the AccountMenu initials sit on rows that turn to
  // surface-2 and to line under the pointer. A translucent tint let that
  // through: violet read 3.69:1 on a current row being hovered. The chip is
  // mixed into surface, so it is measured as the one opaque color it is.
  const tone = readFileSync(join(__dirname, 'internal/tone.ts'), 'utf8');
  const chips = [
    ...tone.matchAll(
      /'bg-\[color-mix\(in_srgb,var\(--color-([a-z-]+)\)_(\d+)%,var\(--color-([a-z-]+)\)\)\] text-([a-z-]+)'/g,
    ),
  ].map(([, hue, pct, base, text]) => ({ hue, alpha: Number(pct) / 100, base, text }));

  it('finds a chip for each of the five tones', () => {
    expect(chips.map((c) => c.hue).sort()).toEqual(
      ['brand', 'danger', 'success', 'violet', 'warn'].sort(),
    );
  });

  it.each(['SidebarNav', 'AccountMenu'])('%s paints no translucent tone chip', (name) => {
    const src = readFileSync(join(__dirname, `components/${name}.svelte`), 'utf8');
    expect(src).toContain('...ROW_CHIP_TONE');
    expect(src).not.toMatch(/'bg-(?:brand|success|warn|danger|violet)\/\d+ text-/);
  });

  it.each([
    ['dark', dark],
    ['light', light],
  ] as const)('clears 4.5:1 in the %s palette', (_scope, tokens) => {
    for (const { hue, alpha, base, text } of chips) {
      const fill = over(tokens[hue], tokens[base], alpha);
      expect(ratio(tokens[text], fill), `${text} on ${hue} in ${base}`).toBeGreaterThanOrEqual(4.5);
    }
  });
});

describe('an account menu row', () => {
  // The row rests muted on the panel's surface, turns fg on surface-2 under
  // the pointer and fg on line while held. Line is no ground for text
  // anywhere else, so the held step is measured here.
  const src = readFileSync(join(__dirname, 'components/AccountMenuItem.svelte'), 'utf8');
  const rest = src.includes('NAV_ROW_REST') ? `${src} ${NAV_ROW_REST}` : src;
  const paints = [
    ['muted', 'surface', 'text-muted'],
    [
      'fg',
      'surface-2',
      'not-disabled:not-aria-disabled:hover:bg-surface-2 not-disabled:not-aria-disabled:hover:text-fg',
    ],
    [
      'fg',
      'line',
      'not-disabled:not-aria-disabled:active:bg-line not-disabled:not-aria-disabled:active:text-fg',
    ],
  ] as const;

  it('paints the three steps measured below', () => {
    for (const [, , classes] of paints) expect(rest).toContain(classes);
  });

  it.each([
    ['dark', dark],
    ['light', light],
  ] as const)('clears 4.5:1 at every step in the %s palette', (_scope, tokens) => {
    for (const [text, ground] of paints) {
      expect(ratio(tokens[text], tokens[ground]), `${text} on ${ground}`).toBeGreaterThanOrEqual(
        4.5,
      );
    }
  });
});

describe('a pressed ghost button', () => {
  // A ghost toggle with aria-pressed="true" draws the hover fill and text with
  // a line-strong border. The fill sits 1.07:1 and 1.23:1 off the surface, so
  // the border carries the state and needs the 3:1 SC 1.4.11 asks of it, on
  // the surface a toolbar sits on, on the page's ink ground, and against the
  // pressed fill inside it.
  const src = readFileSync(join(__dirname, 'components/Button.svelte'), 'utf8');

  it('paints the look measured below', () => {
    expect(src).toContain(
      'aria-pressed:border-line-strong aria-pressed:bg-surface-2 aria-pressed:text-fg',
    );
  });

  it.each([
    ['dark', dark],
    ['light', light],
  ] as const)(
    'draws its border at 3:1 and its label at 4.5:1 in the %s palette',
    (_scope, tokens) => {
      for (const ground of ['surface', 'ink', 'surface-2'] as const) {
        expect(
          ratio(tokens['line-strong'], tokens[ground]),
          `line-strong on ${ground}`,
        ).toBeGreaterThanOrEqual(3);
      }
      expect(ratio(tokens.fg, tokens['surface-2']), 'fg on surface-2').toBeGreaterThanOrEqual(4.5);
    },
  );
});

describe('focus ring', () => {
  it('is a solid token, not a transparent mix', () => {
    // Read from the base layer. The forced colors block above it states a
    // focus outline of its own, in the system highlight.
    const base = css.slice(css.indexOf('@layer base'));
    const rule = base.slice(base.indexOf(':focus-visible'), base.indexOf(':focus:not('));
    expect(rule).toContain('outline: 2px solid var(--color-brand-deep)');
    expect(rule).not.toContain('color-mix');
    // One declaration, inline, naming an opaque token. A second one in a
    // palette block would resolve on the root and stop following a part of
    // the page that sets its own brand.
    const declared = [...css.matchAll(/--color-focus:([^;]+);/g)].map(([, value]) => value.trim());
    expect(declared).toEqual(['var(--color-brand-deep)']);
  });

  it('reads softer than brand on the dark palette', () => {
    // A 2px ring at full brand read 10.43:1 on ink and glared brighter than
    // anything else on the screen, round a menu row or a chosen segment.
    const focus = focusColor('dark', dark);
    for (const ground of GROUNDS) {
      expect(ratio(focus, dark[ground]), `focus ring on ${ground}`).toBeLessThan(6);
    }
  });
});

describe('the danger panel surface', () => {
  // The fill is danger mixed into surface, which is opaque, so it paints the
  // same on a page and inside a card. The share is read from the class the
  // panel draws, so a heavier tint cannot pass here and ship darker.
  const share = PANEL_DANGER_SURFACE.match(/var\(--color-danger\)_(\d+)%,var\(--color-surface\)/);

  it('mixes danger into surface', () => {
    expect(share, 'no danger-into-surface mix in the panel surface').toBeTruthy();
  });

  it.each([
    ['dark', dark],
    ['light', light],
  ] as const)('holds every text token at 4.5:1 in the %s palette', (scope, tokens) => {
    // fg is the body, muted the description, danger the heading, and faint the
    // hint under a field in a form the panel holds.
    const ground = over(tokens.danger, tokens.surface, Number(share![1]) / 100);
    for (const name of ['fg', 'muted', 'faint', 'danger']) {
      expect(
        ratio(tokens[name], ground),
        `${name} on the ${scope} danger panel`,
      ).toBeGreaterThanOrEqual(4.5);
    }
  });
});

/**
 * Depth is drawn in translucent colors, so each one is measured where it
 * lands: flattened over the surface it sits on, in both palettes. The three
 * are read from the stylesheet the same way the hex tokens are.
 */
function depth(scope: 'dark' | 'light'): Record<string, { hex: string; alpha: number }> {
  const marker = css.indexOf("html[data-theme='light'] {");
  const region =
    scope === 'dark' ? css.slice(0, marker) : css.slice(marker, css.indexOf('}', marker));
  const out: Record<string, { hex: string; alpha: number }> = {};
  for (const [, name, r, g, b, a] of region.matchAll(
    /--color-(highlight|shade|glow):\s*rgb\((\d+) (\d+) (\d+) \/ ([0-9.]+)\);/g,
  )) {
    const hex = `#${[r, g, b].map((c) => Number(c).toString(16).padStart(2, '0')).join('')}`;
    out[name] = { hex, alpha: Number(a) };
  }
  return out;
}

/** The share of violet in the hero wash, read from the token. */
const heroShare = Number(
  /--background-image-hero:[^;]*color-mix\(in srgb, var\(--color-violet\) (\d+)%, var\(--color-ink\)\)/.exec(
    css,
  )?.[1],
);

/**
 * The share of the shade the field well paints. The text of a field sits on
 * plain surface-2 below the band, which the palette suite measures, and
 * wellReach below proves it stays below.
 */
const wellToken = /--inset-shadow-well:([^;]*);/.exec(css)?.[1] ?? '';
const wellShare =
  Number(/color-mix\(in srgb, var\(--color-shade\) (\d+)%, transparent\)/.exec(wellToken)?.[1]) /
  100;

describe('the field well', () => {
  it('names the share of shade it paints', () => {
    expect(wellShare).toBeGreaterThan(0);
    expect(wellShare).toBeLessThanOrEqual(1);
  });

  it('darkens only a band above the line of text', () => {
    // A 38px control with a 20px line leaves 9px above the text. The shadow
    // reaches its offset plus its blur below the top edge, and has to end
    // inside that gap, or the placeholder would sit on the darker ground.
    const [, y, blur] = /inset 0 (\d+)px (\d+)px/.exec(wellToken) ?? [];
    expect(Number(y) + Number(blur)).toBeLessThanOrEqual(9);
  });
});

describe.each([
  ['dark', dark],
  ['light', light],
] as const)('depth in the %s palette', (scope, tokens) => {
  const d = depth(scope);
  const flat = (name: 'highlight' | 'shade' | 'glow', ground: string) =>
    over(d[name].hex, ground, d[name].alpha);

  it('declares all three depth colors', () => {
    expect(Object.keys(d).sort()).toEqual(['glow', 'highlight', 'shade']);
  });

  it.each(TEXT_TOKENS)('%s clears 4.5:1 at both ends of the hero wash', (name) => {
    // A gradient has two grounds and the reader gets the worse one. An empty
    // state carries its title, its description and an action on it.
    expect(heroShare).toBeGreaterThan(0);
    const ends = { ink: tokens.ink, violet: over(tokens.violet, tokens.ink, heroShare / 100) };
    for (const [end, ground] of Object.entries(ends)) {
      expect(ratio(tokens[name], ground), `${name} on the ${end} end`).toBeGreaterThanOrEqual(4.5);
    }
  });

  it('keeps the field border at 3:1 against the darkest band of the well inside it', () => {
    // The inner shadow darkens a band along the field's top edge, right
    // against the border. The well paints the shade at a share of its
    // strength, read from the token.
    const ground = over(d.shade.hex, tokens['surface-2'], d.shade.alpha * wellShare);
    expect(ratio(tokens['line-strong'], ground)).toBeGreaterThanOrEqual(3);
  });

  it('keeps the focus ring at 3:1 on top of its own glow', () => {
    // The glow fills the gap between a control and its ring and spreads past
    // it, so the ring is read against glow over the ground, not the ground.
    const focus = focusColor(scope, tokens);
    for (const ground of GROUNDS) {
      const halo = flat('glow', tokens[ground]);
      expect(ratio(focus, halo), `ring over glow on ${ground}`).toBeGreaterThanOrEqual(3);
    }
  });

  it('keeps the primary fill at 3:1 against the glow around it', () => {
    // The button's boundary is its fill. Hovered, the fill sits in its glow.
    for (const ground of GROUNDS) {
      const halo = flat('glow', tokens[ground]);
      expect(
        ratio(tokens['brand-light'], halo),
        `hovered fill on ${ground}`,
      ).toBeGreaterThanOrEqual(3);
    }
  });

  it.each(['brand', 'violet'])('draws the %s end of the accent at 3:1 on every ground', (name) => {
    // The accent is a mark: the active tab and nav indicator on the page and
    // the sidebar, and a progress fill on its surface-2 track. Each end has to
    // clear the non-text floor wherever it lands.
    for (const ground of GROUNDS) {
      expect(ratio(tokens[name], tokens[ground]), `${name} on ${ground}`).toBeGreaterThanOrEqual(3);
    }
  });
});

/**
 * The surfaces' own gradients, measured at their stops. Each token is read
 * from the block that declares it for that palette, a stop is evaluated to a
 * color and an alpha, and every text token a surface carries is measured on
 * every stop.
 */
type Paint = { hex: string; alpha: number };

/** The top-level comma-separated arguments of a function's argument list. */
function args(list: string): string[] {
  const out = [''];
  let depth = 0;
  for (const ch of list) {
    if (ch === '(') depth += 1;
    if (ch === ')') depth -= 1;
    if (ch === ',' && depth === 0) out.push('');
    else out[out.length - 1] += ch;
  }
  return out.map((a) => a.trim());
}

function paint(expr: string, tokens: Record<string, string>): Paint {
  const e = expr.trim();
  if (e === 'transparent') return { hex: '#000000', alpha: 0 };
  if (/^#[0-9a-f]{6}$/i.test(e)) return { hex: e.toLowerCase(), alpha: 1 };
  const v = /^var\(--color-([a-z0-9-]+)\)$/.exec(e);
  if (v) return { hex: tokens[v[1]], alpha: 1 };
  const rgb = /^rgb\((\d+) (\d+) (\d+) \/ ([0-9.]+)\)$/.exec(e);
  if (rgb) {
    const hex = `#${rgb
      .slice(1, 4)
      .map((c) => Number(c).toString(16).padStart(2, '0'))
      .join('')}`;
    return { hex, alpha: Number(rgb[4]) };
  }
  const mix = /^color-mix\(in srgb, (.+)\)$/.exec(e);
  if (mix) {
    const [a, b] = args(mix[1]);
    const [, color, pct] = /^(.+) (\d+)%$/.exec(a) ?? [];
    const share = Number(pct) / 100;
    const first = paint(color, tokens);
    const second = paint(b, tokens);
    if (second.alpha === 0) return { hex: first.hex, alpha: first.alpha * share };
    return { hex: over(first.hex, second.hex, share), alpha: 1 };
  }
  throw new Error(`cannot evaluate ${e}`);
}

/** A gradient's color stops, its position arguments and stop offsets dropped. */
function stops(gradient: string, tokens: Record<string, string>): Paint[] {
  const inner = /^[a-z-]+-gradient\(([\s\S]*)\)$/.exec(gradient.trim())?.[1] ?? '';
  return args(inner)
    .filter((a) => !/^(?:\d+deg|to |ellipse|circle|\d+% \d+px)/.test(a))
    .map((a) => paint(a.replace(/\s+-?\d+(?:%|px)?$/, ''), tokens));
}

/** A background-image token as the given palette declares it, falling back to dark. */
function image(scope: 'dark' | 'light', name: string): string {
  const marker = css.indexOf("html[data-theme='light'] {");
  const read = (region: string) =>
    new RegExp(`--background-image-${name}:([^;]+);`).exec(region)?.[1].replace(/\s+/g, ' ').trim();
  const light = css.slice(marker, css.indexOf('\n}', marker));
  return (scope === 'light' ? read(light) : undefined) ?? read(css.slice(0, marker)) ?? '';
}

describe.each([
  ['dark', dark],
  ['light', light],
] as const)('surface light in the %s palette', (scope, tokens) => {
  const flatten = (p: Paint, ground: string) => over(p.hex, ground, p.alpha);
  /**
   * What a card's text sits on: each stop of the card's layer over the
   * surface. The dark card has no layer, so its text sits on the plain
   * surface.
   */
  const cardGrounds = () =>
    image(scope, 'card') === 'none'
      ? [tokens.surface]
      : stops(image(scope, 'card'), tokens).map((stop) => flatten(stop, tokens.surface));
  /**
   * Each canvas pool at full strength over ink, at its center. The pools fade
   * out before either reaches the other's center, so the light on the page is
   * strongest at the center of one of them.
   */
  const canvasPools = () =>
    args(image(scope, 'canvas')).map((g) => flatten(stops(g, tokens)[0], tokens.ink));

  it('reads every stop of the surface gradients', () => {
    expect(args(image(scope, 'canvas'))).toHaveLength(2);
    // A pool that reached the other's center would stack on it there, and
    // the suite measures them one at a time.
    const [a, b] = args(image(scope, 'canvas')).map((g) => {
      const [, radius, center] = /^radial-gradient\(\s*(\d+)% \d+px at (\d+)% /.exec(g) ?? [];
      return { radius: Number(radius), center: Number(center) };
    });
    expect(Math.abs(a.center - b.center)).toBeGreaterThanOrEqual(Math.max(a.radius, b.radius));
    for (const name of ['sidebar', 'lift']) {
      expect(stops(image(scope, name), tokens).length, name).toBeGreaterThanOrEqual(2);
    }
    // A white wash over the dark card read as a gray card, so dark draws none.
    if (scope === 'dark') expect(image(scope, 'card')).toBe('none');
    else expect(stops(image(scope, 'card'), tokens).length).toBeGreaterThanOrEqual(2);
  });

  it.each(TEXT_TOKENS)('%s clears 4.5:1 where the canvas light is brightest', (name) => {
    // The page title, its description and the first row of content sit in
    // the light at the top of the page.
    for (const pool of canvasPools()) {
      expect(ratio(tokens[name], pool), `${name} on ${pool}`).toBeGreaterThanOrEqual(4.5);
    }
  });

  it.each(['fg', 'muted', 'faint', 'brand'])(
    '%s clears 4.5:1 on the translucent header over the canvas light',
    (name) => {
      const share = Number(/bg-surface\/(\d+)/.exec(APP_HEADER)?.[1]) / 100;
      expect(share).toBeGreaterThan(0);
      for (const pool of canvasPools()) {
        const ground = over(tokens.surface, pool, share);
        expect(ratio(tokens[name], ground), `${name} on ${ground}`).toBeGreaterThanOrEqual(4.5);
      }
    },
  );

  it.each(TEXT_TOKENS)('%s clears 4.5:1 at both ends of the sidebar and the card', (name) => {
    const grounds = {
      sidebar: stops(image(scope, 'sidebar'), tokens).map((stop) => flatten(stop, tokens.surface)),
      card: cardGrounds(),
    };
    for (const [surface, list] of Object.entries(grounds)) {
      expect(list.length, surface).toBeGreaterThan(0);
      for (const ground of list) {
        expect(
          ratio(tokens[name], ground),
          `${name} on the ${surface} at ${ground}`,
        ).toBeGreaterThanOrEqual(4.5);
      }
    }
  });

  /** A brand mix as the stylesheet declares it. */
  const mix = (token: string) =>
    paint(new RegExp(`--color-${token}: ([^;]+);`).exec(css)?.[1] ?? '', tokens).hex;
  const tint = () => mix('tint');
  const band = () => mix('band');

  it.each(['fg', 'muted', 'faint', 'brand'])('%s clears 4.5:1 on the brand tint', (name) => {
    // The current nav row carries brand, and its badges and labels the rest.
    expect(ratio(tokens[name], tint())).toBeGreaterThanOrEqual(4.5);
  });

  it.each(['fg', 'muted', 'faint', 'brand'])('%s clears 4.5:1 on the head band', (name) => {
    // The table's head row carries faint labels and a caller's sort control.
    expect(ratio(tokens[name], band())).toBeGreaterThanOrEqual(4.5);
  });

  it('lays the card light over the background color, never in place of it', () => {
    // An opaque stop paints over a caller's bg-*, and a card passed a violet
    // tint drew as a plain card. Every stop lets the color under it through,
    // and a card with no layer paints nothing over it.
    const layer = image(scope, 'card');
    for (const stop of layer === 'none' ? [] : stops(layer, tokens)) {
      expect(stop.alpha).toBeLessThan(1);
    }
  });

  it.each(['brand', 'violet', 'success', 'warn', 'danger'])(
    'keeps the %s badge at 4.5:1 on every lit ground it can land on',
    (name) => {
      // A badge is its tone at a tenth over whatever it sits in: the current
      // nav row, a hovered table row, either end of a card's light and either
      // end of the hero. The head band holds labels, never a badge.
      const [heroTop] = stops(image(scope, 'hero'), tokens);
      const grounds: Record<string, string> = {
        tint: tint(),
        'hovered row': tokens['surface-2'],
        heroTop: heroTop.hex,
        heroFoot: tokens.ink,
      };
      for (const [i, hex] of cardGrounds().entries()) {
        grounds[`card stop ${i}`] = hex;
      }
      for (const [ground, hex] of Object.entries(grounds)) {
        const chip = over(tokens[name], hex, 0.1);
        expect(
          ratio(tokens[name], chip),
          `${name} badge on ${ground} ${hex}`,
        ).toBeGreaterThanOrEqual(4.5);
      }
    },
  );

  it.each(['brand', 'brand-light', 'brand-deep'])(
    'keeps the primary label at 4.5:1 under the lift on %s',
    (fill) => {
      // The lift is brightest at the top of the button, over the resting,
      // hovered and held colors alike.
      const [top] = stops(image(scope, 'lift'), tokens);
      expect(ratio(tokens.ink, flatten(top, tokens[fill]))).toBeGreaterThanOrEqual(4.5);
    },
  );
});

/**
 * A section lays its scheme's page color over its background image, and the
 * image can be anything. Its words are body text, muted text and links, so
 * each has to clear 4.5:1 over the overlay on a white image and on a black
 * one. Faint and the status colors are not drawn loose on an overlay.
 */
describe('a section overlay', () => {
  const share =
    Number(
      /bg-ink\/(\d+)/.exec(readFileSync(join(__dirname, 'components/Section.svelte'), 'utf8'))?.[1],
    ) / 100;

  it('reads its strength from the component', () => {
    expect(share).toBeGreaterThan(0.5);
  });

  it.each([
    ['dark', dark],
    ['light', light],
  ] as const)('keeps body, muted and link text at 4.5:1 in the %s scheme', (_, tokens) => {
    const failing = ['#ffffff', '#000000'].flatMap((image) => {
      const ground = over(tokens.ink, image, share);
      return ['fg', 'muted', 'brand']
        .map((name) => ({ name, image, ratio: ratio(tokens[name], ground) }))
        .filter((r) => r.ratio < 4.5);
    });
    expect(failing).toEqual([]);
  });
});
