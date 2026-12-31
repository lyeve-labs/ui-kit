/**
 * The phone navigation drawer closes on a tap beside it. A style read in that
 * click makes the browser restyle the whole navigation before the click ends.
 */
import { test, expect } from '@playwright/experimental-ct-svelte';
import { fileURLToPath } from 'node:url';
import AppShellTravelStory from './AppShellTravelStory.svelte';
import { forcedByClickAt } from './forced-passes.js';
import { styleWithKit } from './kit-css.js';

const SOURCES = ['AppShell', 'SidebarNav'].map((name) =>
  fileURLToPath(new URL(`../../src/lib/components/${name}.svelte`, import.meta.url)),
);

test('closing the navigation drawer restyles nothing inside the click', async ({ mount, page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await mount(AppShellTravelStory, {});
  await styleWithKit(page, 'dark', SOURCES);
  await page.getByRole('button', { name: 'Open navigation' }).click();
  const drawer = page.getByRole('dialog', { name: 'Navigation' });
  await expect(drawer).toBeVisible();
  await page.evaluate(() => Promise.all(document.getAnimations().map((a) => a.finished)));
  const box = (await drawer.boundingBox())!;
  expect(await forcedByClickAt(page, (box.x + box.width + 390) / 2, 422)).toEqual([]);
  await expect(drawer).toHaveCount(0);
});
