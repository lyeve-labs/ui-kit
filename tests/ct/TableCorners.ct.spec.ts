/**
 * The last body row's outer cells take the frame's inner radius, so a hovered
 * row's square fill cannot paint over the frame's arc. A row above a footer is
 * not the table's last, and rounding it drew a hovered fill with round corners
 * in the middle of the table.
 */

import { test, expect, type Locator } from '@playwright/experimental-ct-svelte';
import TableCornersStory from './TableCornersStory.svelte';
import { styleWithKit } from './kit-css.js';

const corners = (row: Locator) =>
  Promise.all([
    row
      .locator('td')
      .first()
      .evaluate((td) => getComputedStyle(td).borderEndStartRadius),
    row
      .locator('td')
      .last()
      .evaluate((td) => getComputedStyle(td).borderEndEndRadius),
  ]);

test('rounds the last body row only when it is the last row of the table', async ({
  mount,
  page,
}) => {
  const c = await mount(TableCornersStory);
  await styleWithKit(page, 'light');

  const [plainStart, plainEnd] = await corners(c.getByTestId('plain-last'));
  expect(parseFloat(plainStart), 'the last row of a table without a footer').toBeGreaterThan(0);
  expect(parseFloat(plainEnd)).toBeGreaterThan(0);

  expect(await corners(c.getByTestId('footed-last')), 'a body row above a footer').toEqual([
    '0px',
    '0px',
  ]);
});
