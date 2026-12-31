/**
 * A field's resting edge, as the browser computes it, against the card and
 * the page it sits on.
 *
 * In light a field's fill is 1.14:1 on the page, so its edge is what draws
 * it, and SC 1.4.11 asks 3:1 of that edge. Dark keeps the soft edge it had:
 * line for a field, line-strong at 60% for a checkbox, a radio and a switch.
 */

import { fileURLToPath } from 'node:url';
import { test, expect, type Page } from '@playwright/experimental-ct-svelte';
import FieldBorderStory from './FieldBorderStory.svelte';
import { styleWithKit } from './kit-css.js';

const SOURCES = [
  '../../src/lib/internal/field.ts',
  '../../src/lib/internal/choice.ts',
  './FieldBorderStory.svelte',
].map((path) => fileURLToPath(new URL(path, import.meta.url)));

type Edge = { on: string; choice: boolean; edge: number[]; ground: number[] };

/**
 * Every bordered box in the story at rest, its edge color composited over
 * its own fill as the browser paints it, and the ground it sits on.
 *
 * The colors ease in once the stylesheet arrives. On a busy host no frame
 * had started those transitions before the read, so the read started them
 * and found each edge at its first color. The list of animations starts
 * them, and the read waits for them to end.
 */
const edges = (page: Page): Promise<Edge[]> =>
  page.evaluate(async () => {
    await Promise.allSettled(document.getAnimations().map((a) => a.finished));
    const ctx = document.createElement('canvas').getContext('2d', { willReadFrequently: true })!;
    const paint = (...layers: string[]) => {
      ctx.clearRect(0, 0, 1, 1);
      for (const color of layers) {
        ctx.fillStyle = color;
        ctx.fillRect(0, 0, 1, 1);
      }
      return [...ctx.getImageData(0, 0, 1, 1).data.slice(0, 3)];
    };
    return ['card', 'page'].flatMap((on) => {
      const set = document.querySelector(`[data-testid="fields-${on}"]`)!;
      const groundBox = on === 'card' ? set.parentElement! : set.parentElement!.parentElement!;
      const ground = getComputedStyle(groundBox).backgroundColor;
      return [...set.querySelectorAll<HTMLElement>('*')]
        .filter((el) => {
          const s = getComputedStyle(el);
          const r = el.getBoundingClientRect();
          return (
            parseFloat(s.borderTopWidth) >= 1 &&
            s.borderTopStyle === 'solid' &&
            r.width > 8 &&
            r.height > 8
          );
        })
        .map((el) => {
          const s = getComputedStyle(el);
          return {
            on,
            choice: el.getBoundingClientRect().height < 30,
            edge: paint(ground, s.backgroundColor, s.borderTopColor),
            ground: paint(ground),
          };
        });
    });
  });

function luminance([r, g, b]: number[]) {
  const lin = (v: number) => ((v /= 255) <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4);
  return 0.2126 * lin(r) + 0.7152 * lin(g) + 0.0722 * lin(b);
}

function ratio(a: number[], b: number[]) {
  const [hi, lo] = [luminance(a), luminance(b)].sort((x, y) => y - x);
  return (hi + 0.05) / (lo + 0.05);
}

test.use({ viewport: { width: 1280, height: 1100 } });

test('rests every field and choice on a 3:1 edge in light, on a card and on the page', async ({
  mount,
  page,
}) => {
  await mount(FieldBorderStory);
  await styleWithKit(page, 'light', SOURCES);
  await page.mouse.move(0, 0);
  const found = await edges(page);
  expect(found.filter((e) => !e.choice).length).toBeGreaterThanOrEqual(16);
  expect(found.filter((e) => e.choice).length).toBeGreaterThanOrEqual(6);
  for (const e of found) {
    expect(
      ratio(e.edge, e.ground),
      `${e.on} ${e.choice ? 'choice' : 'field'}`,
    ).toBeGreaterThanOrEqual(3);
  }
});

test('keeps the dark edges as they were', async ({ mount, page }) => {
  await mount(FieldBorderStory);
  await styleWithKit(page, 'dark', SOURCES);
  await page.mouse.move(0, 0);
  const found = await edges(page);
  const line = [0x19, 0x2a, 0x3d];
  // line-strong at 60% over the box's own surface-2.
  const choice = [0x41, 0x4d, 0x60];
  for (const e of found) {
    const want = e.choice ? choice : line;
    for (const [i, v] of e.edge.entries()) expect(Math.abs(v - want[i])).toBeLessThanOrEqual(1);
  }
});
