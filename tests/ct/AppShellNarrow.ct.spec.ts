/**
 * The shell at 390px with a section name longer than the header.
 *
 * The header sits in a grid row that closes on its height. A grid item is as
 * wide as its content unless told otherwise, so the column took the whole
 * section name plus the actions and the page scrolled sideways. jsdom lays
 * nothing out, so only a browser can measure the document's width.
 */

import { fileURLToPath } from 'node:url';
import { test, expect } from '@playwright/experimental-ct-svelte';
import AppShellNarrowStory from './AppShellNarrowStory.svelte';
import { styleWithKit } from './kit-css.js';

const SOURCES = [
  fileURLToPath(new URL('../../src/lib/components/AppShell.svelte', import.meta.url)),
];

test.use({ viewport: { width: 390, height: 844 } });

test('keeps the page as wide as the viewport and truncates the section name', async ({
  mount,
  page,
}) => {
  await mount(AppShellNarrowStory);
  await styleWithKit(page, 'dark', SOURCES);
  await expect(page.getByLabel('Open navigation')).toBeVisible();

  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBe(390);
  const header = (await page.locator('header').boundingBox())!;
  expect(header.x + header.width).toBeLessThanOrEqual(390);
  const name = page.getByText('Settings, permissions');
  expect(await name.evaluate((el) => el.scrollWidth > el.clientWidth)).toBe(true);
});
