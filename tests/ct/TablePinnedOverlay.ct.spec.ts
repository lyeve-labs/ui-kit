/**
 * An overlay opened from a pinned actions cell is drawn over the rows after it.
 *
 * Each pinned cell is sticky, and a sticky box paints as a layer of its own,
 * so the cells of later rows painted over an open row menu and over a hint
 * drawn below its control. A reader saw the menu's items cut to "Edit r" and
 * "Delet", and a click on the covered part landed on another row. Under a
 * truncating table the cell also clipped the menu to its own box.
 */

import { fileURLToPath } from 'node:url';
import { test, expect, type Locator, type Page } from '@playwright/experimental-ct-svelte';
import TablePinnedOverlayStory from './TablePinnedOverlayStory.svelte';
import { styleWithKit } from './kit-css.js';

const SOURCES = [
  '../../src/lib/components/Table.svelte',
  '../../src/lib/components/Dropdown.svelte',
  '../../src/lib/components/Tooltip.svelte',
  '../../src/lib/internal/panel.ts',
  './TablePinnedOverlayStory.svelte',
].map((path) => fileURLToPath(new URL(path, import.meta.url)));

/** Waits out every running animation. A canceled one counts as done. */
const settled = (page: Page) =>
  page.evaluate(() =>
    Promise.all(document.getAnimations().map((a) => a.finished.catch(() => undefined))),
  );

/** Whether the point at the center of an element hits that element. */
async function onTop(page: Page, target: Locator): Promise<boolean> {
  const b = await target.boundingBox();
  if (!b) throw new Error('target has no box');
  return target.evaluate(
    (el, [x, y]) => {
      const hit = document.elementFromPoint(x, y);
      return hit !== null && el.contains(hit);
    },
    [b.x + b.width / 2, b.y + b.height / 2],
  );
}

for (const theme of ['light', 'dark'] as const) {
  for (const width of [1280, 390]) {
    for (const cell of ['wrap', 'truncate'] as const) {
      test(`keeps the first row's menu and hint on top at ${width} in ${theme}, ${cell}`, async ({
        mount,
        page,
      }) => {
        await page.setViewportSize({ width, height: 844 });
        await mount(TablePinnedOverlayStory, { props: { cell } });
        await styleWithKit(page, theme, SOURCES);

        await page.getByRole('button', { name: 'Actions for Deploy key' }).click();
        const items = page.getByRole('menuitem');
        await expect(items).toHaveCount(3);
        await page.mouse.move(0, 0);
        await settled(page);
        for (const item of await items.all()) {
          expect.soft(await onTop(page, item), await item.textContent()).toBe(true);
        }

        await page.keyboard.press('Escape');
        await expect(items).toHaveCount(0);
        await page.getByTestId('row-0').getByRole('button', { name: 'Copy' }).hover();
        const hint = page.getByRole('tooltip', { name: 'Copies the key prefix' }).first();
        await expect(hint).toBeVisible();
        await settled(page);
        const control = await page
          .getByTestId('row-0')
          .getByRole('button', { name: 'Copy' })
          .boundingBox();
        expect((await hint.boundingBox())!.y).toBeGreaterThan(control!.y + control!.height);
        expect.soft(await onTop(page, hint), 'hint').toBe(true);
      });
    }
  }
}

test('keeps a raised cell under a sticky bar and under a scrim', async ({ mount, page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  const story = await mount(TablePinnedOverlayStory);
  await styleWithKit(page, 'light', SOURCES);

  const copy = page.getByTestId('row-0').getByRole('button', { name: 'Copy' });
  await copy.focus();
  const bar = (await page.getByTestId('bar').boundingBox())!;
  const before = (await copy.boundingBox())!;
  await page.evaluate((by) => window.scrollBy(0, by), before.y - bar.y);
  await expect(copy).toBeFocused();
  const pinned = page.getByTestId('row-0').locator('td').last();
  const cell = (await pinned.boundingBox())!;
  expect(cell.y).toBeLessThan(bar.y + bar.height);
  const underBar = await page.evaluate(
    ([x, y]) => document.elementFromPoint(x, y)?.getAttribute('data-testid'),
    [cell.x + cell.width / 2, bar.y + bar.height / 2],
  );
  expect(underBar).toBe('bar');

  await page.evaluate(() => window.scrollTo(0, 0));
  await page.getByRole('button', { name: 'Actions for Deploy key' }).click();
  await expect(page.getByRole('menuitem')).toHaveCount(3);
  await story.update({ props: { scrim: true } });
  await settled(page);
  const item = (await page.getByRole('menuitem').first().boundingBox())!;
  const underScrim = await page.evaluate(
    ([x, y]) => document.elementFromPoint(x, y)?.getAttribute('data-testid'),
    [item.x + item.width / 2, item.y + item.height / 2],
  );
  expect(underScrim).toBe('scrim');
});

test('does not clip the pinned cell under a truncating table', async ({ mount, page }) => {
  await mount(TablePinnedOverlayStory, { props: { cell: 'truncate' } });
  await styleWithKit(page, 'light', SOURCES);
  const pinned = page.getByTestId('row-0').locator('td').last();
  expect(await pinned.evaluate((el) => getComputedStyle(el).overflow)).toBe('visible');
  // The other cells still truncate.
  const first = page.getByTestId('row-0').locator('td').first();
  expect(await first.evaluate((el) => getComputedStyle(el).overflow)).toBe('hidden');
});
