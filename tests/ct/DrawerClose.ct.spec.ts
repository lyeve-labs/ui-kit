/**
 * A style or layout read in the click that closes a drawer makes the browser
 * restyle the whole panel, or lay out the whole page, before the click ends.
 * The browser's own trace shows each one, whichever code asked for it.
 */
import { test, expect } from '@playwright/experimental-ct-svelte';
import { fileURLToPath } from 'node:url';
import DrawerCloseStory from './DrawerCloseStory.svelte';
import { forcedByClick } from './forced-passes.js';
import { styleWithKit } from './kit-css.js';

const SOURCES = ['Alert', 'Button', 'Drawer', 'Input'].map((name) =>
  fileURLToPath(new URL(`../../src/lib/components/${name}.svelte`, import.meta.url)),
);

test.beforeEach(async ({ mount, page }) => {
  await mount(DrawerCloseStory, {});
  await styleWithKit(page, 'dark', SOURCES);
  await page.getByRole('button', { name: 'Open' }).click();
  await expect(page.getByRole('dialog')).toBeVisible();
  await page.evaluate(() => Promise.all(document.getAnimations().map((a) => a.finished)));
});

test('closing a drawer restyles nothing inside the click', async ({ page }) => {
  expect(await forcedByClick(page, 'Cancel')).toEqual([]);
  await expect(page.getByRole('dialog')).toHaveCount(0);
});

test('a notice that arrives as a drawer closes lays out nothing inside the click', async ({
  page,
}) => {
  // The notice reads the space around it once, which takes style alone.
  expect(await forcedByClick(page, 'Save')).not.toContain('Layout');
  await expect(page.getByText('Saved.')).toBeVisible();
});
