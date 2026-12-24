/**
 * A list's actions column stays in view while the other columns scroll.
 *
 * On a phone the last column, which held Edit and Delete, sat past the scroll
 * box's edge behind a fade, and its heading sat apart from its controls. The
 * column is pinned to the end edge, carries its row's color over the cells
 * that pass under it, and draws a divider only while something is under it.
 */

import { fileURLToPath } from 'node:url';
import { test, expect, type Locator, type Page } from '@playwright/experimental-ct-svelte';
import TableActionsStory from './TableActionsStory.svelte';
import { styleWithKit } from './kit-css.js';

const SOURCES = [
  '../../src/lib/components/Table.svelte',
  '../../src/lib/internal/ScrollFades.svelte',
  './TableActionsStory.svelte',
].map((path) => fileURLToPath(new URL(path, import.meta.url)));

type Rgb = [number, number, number];

/** The mean color of a 3px patch inside a cell's padding, from a screenshot. */
async function sample(page: Page, cell: Locator): Promise<Rgb> {
  const b = await cell.boundingBox();
  if (!b) throw new Error('cell has no box');
  const png = await page.screenshot({ clip: { x: b.x + 6, y: b.y + 4, width: 3, height: 3 } });
  return page.evaluate(async (src) => {
    const img = new Image();
    img.src = 'data:image/png;base64,' + src;
    await img.decode();
    const c = document.createElement('canvas');
    c.width = img.width;
    c.height = img.height;
    const ctx = c.getContext('2d')!;
    ctx.drawImage(img, 0, 0);
    const d = ctx.getImageData(0, 0, c.width, c.height).data;
    const s = [0, 0, 0];
    for (let i = 0; i < d.length; i += 4) for (let k = 0; k < 3; k++) s[k] += d[i + k];
    return s.map((v) => v / (d.length / 4)) as Rgb;
  }, png.toString('base64'));
}

const apart = (p: Rgb, q: Rgb) => Math.max(...p.map((v, i) => Math.abs(v - q[i])));

/** The divider's width on a pinned cell, or none. */
const divider = (cell: Locator) =>
  cell.evaluate((el) => {
    const before = getComputedStyle(el, '::before');
    return before.content === 'none' || before.position !== 'absolute' ? 'none' : before.width;
  });

test.use({ viewport: { width: 390, height: 844 } });

for (const dir of ['ltr', 'rtl'] as const) {
  test(`keeps the actions inside the scroll box at its ${dir} end`, async ({ mount, page }) => {
    await mount(TableActionsStory, { props: { dir } });
    await styleWithKit(page, 'light', SOURCES);
    const box = (await page.getByRole('region', { name: 'API keys' }).boundingBox())!;
    expect(
      await page
        .getByRole('region', { name: 'API keys' })
        .evaluate((el) => el.scrollWidth > el.clientWidth),
    ).toBe(true);
    for (const button of await page.getByRole('button', { name: 'Delete' }).all()) {
      const b = (await button.boundingBox())!;
      expect(b.x).toBeGreaterThanOrEqual(box.x);
      expect(b.x + b.width).toBeLessThanOrEqual(box.x + box.width);
    }
  });
}

test('aligns the heading with the controls under it', async ({ mount, page }) => {
  await mount(TableActionsStory);
  await styleWithKit(page, 'light', SOURCES);
  const ends = await page.evaluate(() => {
    const head = document.querySelector('[data-testid="actions-head"]')!;
    const range = document.createRange();
    range.selectNodeContents(head);
    const deletes = [...document.querySelectorAll('button')].filter(
      (b) => b.textContent?.trim() === 'Delete',
    );
    return {
      head: Math.round(range.getBoundingClientRect().right),
      cells: deletes.map((b) => Math.round(b.getBoundingClientRect().right)),
    };
  });
  for (const end of ends.cells) expect(Math.abs(end - ends.head)).toBeLessThanOrEqual(1);
});

test('draws the divider while columns sit under it, and not at the end', async ({
  mount,
  page,
}) => {
  await mount(TableActionsStory);
  await styleWithKit(page, 'light', SOURCES);
  const cell = page.getByTestId('row-0').locator('td').last();
  await expect.poll(() => divider(cell)).toBe('1px');
  await page
    .getByRole('region', { name: 'API keys' })
    .evaluate((el) => el.scrollTo({ left: el.scrollWidth }));
  await expect.poll(() => divider(cell)).toBe('none');
  // A cell that spans the row is not pinned.
  expect(
    await page
      .getByTestId('empty-row')
      .locator('td')
      .evaluate((el) => getComputedStyle(el).position),
  ).toBe('static');
});

for (const theme of ['dark', 'light'] as const) {
  for (const striped of [false, true]) {
    test(`paints the pinned cell in its row's color in ${theme}${striped ? ', striped' : ''}`, async ({
      mount,
      page,
    }) => {
      await mount(TableActionsStory, { props: { striped } });
      await styleWithKit(page, theme, SOURCES);
      await page.mouse.move(0, 0);
      for (const i of [0, 1]) {
        const row = page.getByTestId(`row-${i}`);
        const pinned = row.locator('td').last();
        const first = row.locator('td').first();
        await page.waitForTimeout(250);
        expect(apart(await sample(page, pinned), await sample(page, first))).toBeLessThan(2);
        await first.hover({ position: { x: 2, y: 2 } });
        await page.waitForTimeout(250);
        expect(apart(await sample(page, pinned), await sample(page, first))).toBeLessThan(2);
        await page.mouse.move(0, 0);
      }
      const head = page.getByTestId('actions-head');
      const firstHead = page.locator('thead th').first();
      expect(apart(await sample(page, head), await sample(page, firstHead))).toBeLessThan(2);
    });
  }
}
