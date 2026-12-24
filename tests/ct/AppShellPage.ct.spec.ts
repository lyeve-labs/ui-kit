/**
 * A console page inside the shell, measured where jsdom lays nothing out: the
 * title row on a phone and the crumb in the header.
 */

import { fileURLToPath } from 'node:url';
import { test, expect, type Page } from '@playwright/experimental-ct-svelte';
import AppShellPageStory from './AppShellPageStory.svelte';
import { styleWithKit } from './kit-css.js';

const SOURCES = [
  '../../src/lib/components/AppShell.svelte',
  '../../src/lib/components/PageHeader.svelte',
  '../../src/lib/components/PageShell.svelte',
  '../../src/lib/components/Table.svelte',
  './AppShellPageStory.svelte',
].map((path) => fileURLToPath(new URL(path, import.meta.url)));

const settle = (page: Page) =>
  page.evaluate(() =>
    Promise.all(document.getAnimations().map((a) => a.finished.catch(() => undefined))),
  );

test.describe('a page on a phone', () => {
  test.use({ viewport: { width: 390, height: 844 } });

  test('starts every line of actions at the start edge, under the title', async ({
    mount,
    page,
  }) => {
    await mount(AppShellPageStory);
    await styleWithKit(page, 'light', SOURCES);
    await settle(page);
    const title = (await page.getByTestId('page-title').boundingBox())!;
    const lefts = await page
      .getByTestId('page-actions')
      .locator('button')
      .evaluateAll((buttons) => buttons.map((b) => Math.round(b.getBoundingClientRect().left)));
    expect(lefts[0]).toBe(Math.round(title.x));
    // A wrapped line starts at the same edge as the first, never at the end.
    const tops = await page
      .getByTestId('page-actions')
      .locator('button')
      .evaluateAll((buttons) => buttons.map((b) => Math.round(b.getBoundingClientRect().top)));
    const lineStarts = lefts.filter((_, i) => i === 0 || tops[i] !== tops[i - 1]);
    expect(new Set(lineStarts).size).toBe(1);
  });

  test('shows the current page alone in the header crumb', async ({ mount, page }) => {
    await mount(AppShellPageStory);
    await styleWithKit(page, 'light', SOURCES);
    await settle(page);
    const crumb = page.getByTestId('app-crumb');
    await expect(crumb).toHaveText('Access / API access');
    expect(await crumb.innerText()).toBe('API access');
  });
});

test.describe('a page on a desktop', () => {
  test.use({ viewport: { width: 1280, height: 720 } });

  test('shows the whole trail in the header crumb', async ({ mount, page }) => {
    await mount(AppShellPageStory);
    await styleWithKit(page, 'light', SOURCES);
    expect(await page.getByTestId('app-crumb').innerText()).toBe('Access / API access');
  });
});
