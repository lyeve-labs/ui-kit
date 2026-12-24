/**
 * The page column keeps one width whether the page scrolls or not.
 *
 * A headless browser hides its scroll bars, which takes the width they cost
 * out of every measurement, so this run draws them as a desktop does.
 */

import { fileURLToPath } from 'node:url';
import { test, expect } from '@playwright/experimental-ct-svelte';
import AppShellPageStory from './AppShellPageStory.svelte';
import { styleWithKit } from './kit-css.js';

const SOURCES = [
  '../../src/lib/components/AppShell.svelte',
  '../../src/lib/components/PageHeader.svelte',
  '../../src/lib/components/PageShell.svelte',
  '../../src/lib/components/Table.svelte',
  './AppShellPageStory.svelte',
].map((path) => fileURLToPath(new URL(path, import.meta.url)));

test.use({ launchOptions: { ignoreDefaultArgs: ['--hide-scrollbars'] } });

for (const width of [1280, 1440]) {
  test(`gives a short and a long page one column width at ${width}px`, async ({ mount, page }) => {
    await page.setViewportSize({ width, height: 720 });
    const column = async (long: boolean) => {
      const story = await mount(AppShellPageStory, { props: { long } });
      await styleWithKit(page, 'light', SOURCES);
      const main = page.locator('main');
      const measured = await main.evaluate((el) => ({
        width: el.clientWidth,
        scrolls: el.scrollHeight > el.clientHeight,
      }));
      await story.unmount();
      return measured;
    };
    const short = await column(false);
    const long = await column(true);
    expect(short.scrolls).toBe(false);
    expect(long.scrolls).toBe(true);
    expect(long.width).toBe(short.width);
  });
}
