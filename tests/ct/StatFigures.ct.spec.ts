/**
 * A proportional 1 is narrower than a proportional 0, so a Stat whose value
 * refreshes changed width at nearly every update and pushed what sat beside
 * it. Every value draws in tabular figures in the body family, and the
 * monospaced family is a choice of its own.
 */
import { test, expect } from '@playwright/experimental-ct-svelte';
import { fileURLToPath } from 'node:url';
import StatFiguresStory from './StatFiguresStory.svelte';
import { styleWithKit } from './kit-css.js';

const SOURCES = ['../../src/lib/components/Stat.svelte', '../../src/lib/internal/layout.ts'].map(
  (p) => fileURLToPath(new URL(p, import.meta.url)),
);

for (const size of ['sm', 'md'] as const) {
  test(`draws a ${size} value in tabular figures with or without the mono family`, async ({
    mount,
    page,
  }) => {
    await mount(StatFiguresStory);
    await styleWithKit(page, 'dark', SOURCES);
    const read = (id: string) =>
      page
        .getByTestId(id)
        .locator('p')
        .nth(1)
        .evaluate((el) => {
          const style = getComputedStyle(el);
          return { figures: style.fontVariantNumeric, family: style.fontFamily };
        });

    const plain = await read(`${size}-plain`);
    const mono = await read(`${size}-mono`);
    expect(plain.figures, 'a plain value keeps its digits on one advance').toBe('tabular-nums');
    expect(mono.figures, 'a mono value keeps its digits on one advance').toBe('tabular-nums');
    expect(plain.family, 'a plain value is in the body family').toMatch(/^Inter,/);
    expect(mono.family, 'a mono value is in the monospaced family').toMatch(/^"JetBrains Mono"/);
  });
}
