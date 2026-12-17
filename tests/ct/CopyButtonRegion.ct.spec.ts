/**
 * The copy button's live region in a real browser, with the kit's styles.
 * Orca reads a polite region straight after another change on the page only
 * when the browser exposes it as a section. With no role, a span is a section
 * only while it is laid out as a block, which the button's inline-flex wrapper
 * does to it. Laid out inline, Firefox exposes it as static text instead.
 */

import { test, expect } from '@playwright/experimental-ct-svelte';
import CopyButtonInlineStory from './CopyButtonInlineStory.svelte';
import { styleWithKit } from './kit-css.js';

test('the region is a block with no role, inside a paragraph that stays whole', async ({
  mount,
  page,
}) => {
  await mount(CopyButtonInlineStory);
  await styleWithKit(page, 'light');
  const region = page.locator('[aria-live="polite"]');

  await expect(region).toHaveCount(1);
  expect(await region.getAttribute('role')).toBeNull();
  expect(await region.evaluate((el) => getComputedStyle(el).display)).toBe('block');

  // One paragraph holds the command, the button and the words after it.
  await expect(page.locator('p')).toHaveCount(1);
  await expect(page.locator('p').getByRole('button', { name: 'Copy command' })).toBeVisible();
  await expect(page.locator('p')).toContainText('to install it.');
  expect(await region.evaluate((el) => el.closest('p') !== null)).toBe(true);
});
