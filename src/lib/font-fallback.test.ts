import { describe, expect, it } from 'vitest';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';

/**
 * The apps load Inter with `font-display: swap`, so the first paint draws in
 * whatever face comes next in the sans stack. When that face has other widths
 * and line heights, every line changes size at the swap and a table moves its
 * columns, a layout shift on every screen. A local face scaled to Inter's
 * metrics, named right after Inter, keeps the lines where they are.
 */

const css = readFileSync(join(__dirname, 'styles/theme.css'), 'utf8');

/** The families of `--font-sans`, unquoted, in order. */
function sansStack(): string[] {
  const value = /--font-sans:([^;]+);/.exec(css)?.[1] ?? '';
  return value.split(',').map((f) => f.trim().replace(/^['"]|['"]$/g, ''));
}

/** Each `@font-face` block for a family, with its brace depth in the file. */
function faces(family: string): { body: string; depth: number }[] {
  const found: { body: string; depth: number }[] = [];
  const re = /@font-face\s*\{([^}]*)\}/g;
  for (let m = re.exec(css); m; m = re.exec(css)) {
    const named = /font-family:\s*['"]?([^;'"]+)['"]?\s*;/.exec(m[1])?.[1];
    if (named !== family) continue;
    const before = css.slice(0, m.index).replace(/\/\*[\s\S]*?\*\//g, '');
    const depth = (before.match(/\{/g)?.length ?? 0) - (before.match(/\}/g)?.length ?? 0);
    found.push({ body: m[1], depth });
  }
  return found;
}

/** Whether a face's weight range, `normal` when it names none, holds a weight. */
function covers(body: string, weight: number): boolean {
  const range = /font-weight:([^;]+);/.exec(body)?.[1].trim() ?? '400';
  const [lo, hi = lo] = range.split(/\s+/).map((w) => (w === 'normal' ? 400 : Number(w)));
  return lo <= weight && weight <= hi;
}

/** A percentage descriptor of a face as a fraction. */
function percent(body: string, prop: string): number {
  return Number(new RegExp(`${prop}:\\s*([\\d.]+)%;`).exec(body)?.[1] ?? NaN) / 100;
}

describe('the sans stack falls back to a face sized like Inter', () => {
  it('names the fallback face right after Inter', () => {
    expect(sansStack().slice(0, 2)).toEqual(['Inter', 'Inter Fallback']);
  });

  it('declares the face outside any block, so it reaches the apps', () => {
    const declared = faces('Inter Fallback');
    expect(declared.length).toBeGreaterThan(0);
    for (const f of declared) expect(f.depth).toBe(0);
  });

  it('draws the face from local fonts only, Arial or Liberation Sans', () => {
    for (const { body } of faces('Inter Fallback')) {
      const src = /src:([^;]+);/.exec(body)?.[1] ?? '';
      const parts = src.split(/,(?![^(]*\))/).map((p) => p.trim());
      expect(parts.length).toBeGreaterThan(0);
      for (const p of parts) expect(p).toMatch(/^local\(['"][^'"]+['"]\)$/);
      expect(src).toMatch(/local\(['"]Arial/);
      expect(src).toMatch(/local\(['"]Liberation Sans/);
    }
  });

  it('scales the face and overrides its vertical metrics', () => {
    for (const { body } of faces('Inter Fallback')) {
      for (const prop of [
        'size-adjust',
        'ascent-override',
        'descent-override',
        'line-gap-override',
      ]) {
        expect(body).toMatch(new RegExp(`${prop}:\\s*\\d+(\\.\\d+)?%;`));
      }
    }
  });

  // A face with no weight range is the only face for every weight, and the
  // browser draws bold by thickening its regular strokes on regular advances,
  // about 3% narrower than Inter Bold on real text.
  it('covers regular and bold text with faces of their own', () => {
    const declared = faces('Inter Fallback').map(({ body }) => body);
    expect(declared.filter((body) => covers(body, 400))).toHaveLength(1);
    expect(declared.filter((body) => covers(body, 700))).toHaveLength(1);
  });

  it('draws bold text from a bold local font', () => {
    const bold = faces('Inter Fallback').find(({ body }) => covers(body, 700))?.body ?? '';
    const sources = /src:([^;]+);/.exec(bold)?.[1].split(/,(?![^(]*\))/) ?? [];
    expect(sources.length).toBeGreaterThan(0);
    for (const s of sources) expect(s).toMatch(/Bold/);
  });

  // Each override is divided by its own face's size-adjust, so every face
  // keeps Inter's line box: ascent 1984 and descent 494 of 2048 units.
  it('keeps the line box of Inter in every face', () => {
    for (const { body } of faces('Inter Fallback')) {
      const size = percent(body, 'size-adjust');
      expect(percent(body, 'ascent-override') * size).toBeCloseTo(1984 / 2048, 3);
      expect(percent(body, 'descent-override') * size).toBeCloseTo(494 / 2048, 3);
      expect(percent(body, 'line-gap-override')).toBe(0);
    }
  });
});
