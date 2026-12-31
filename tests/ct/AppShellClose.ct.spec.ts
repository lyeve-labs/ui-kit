/**
 * The phone navigation drawer closes on a tap beside it. A style read in that
 * click makes the browser restyle the whole navigation before the click ends.
 */
import { test, expect } from '@playwright/experimental-ct-svelte';
import type { Page } from '@playwright/test';
import { fileURLToPath } from 'node:url';
import AppShellTravelStory from './AppShellTravelStory.svelte';
import { forcedByClickAt } from './forced-passes.js';
import { styleWithKit } from './kit-css.js';

const SOURCES = ['AppShell', 'SidebarNav'].map((name) =>
  fileURLToPath(new URL(`../../src/lib/components/${name}.svelte`, import.meta.url)),
);

test.beforeEach(async ({ mount, page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await mount(AppShellTravelStory, {});
  await styleWithKit(page, 'dark', SOURCES);
  await page.getByRole('button', { name: 'Open navigation' }).click();
  await expect(page.getByRole('dialog', { name: 'Navigation' })).toBeVisible();
});

const settled = (page: Page) =>
  page.evaluate(() => Promise.all(document.getAnimations().map((a) => a.finished)));

/** What a tap beside the open drawer forces. */
async function forcedByTapBeside(page: Page) {
  const box = (await page.getByRole('dialog', { name: 'Navigation' }).boundingBox())!;
  return forcedByClickAt(page, (box.x + box.width + 390) / 2, 422);
}

test('closing the navigation drawer restyles nothing inside the click', async ({ page }) => {
  await settled(page);
  expect(await forcedByTapBeside(page)).toEqual([]);
  await expect(page.getByRole('dialog', { name: 'Navigation' })).toHaveCount(0);
});

test('a drawer reopened during its exit restyles nothing as it closes again', async ({ page }) => {
  await settled(page);
  // A frame apart, so the exit has begun and is far from its end.
  const reopened = await page.evaluate(async () => {
    const button = document.querySelector<HTMLElement>('[aria-label="Close navigation"]')!;
    const drawer = document.querySelector('[role="dialog"]')!;
    button.click();
    await new Promise(requestAnimationFrame);
    button.click();
    await new Promise(requestAnimationFrame);
    return drawer.isConnected && button.getAttribute('aria-expanded') === 'true';
  });
  expect(reopened).toBe(true);
  await settled(page);
  expect(await forcedByTapBeside(page)).toEqual([]);
  await expect(page.getByRole('dialog', { name: 'Navigation' })).toHaveCount(0);
});
