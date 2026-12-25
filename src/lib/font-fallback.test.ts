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
});
