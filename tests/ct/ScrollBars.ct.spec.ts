/**
 * Every box draws the thin scroll bar, and a box that hides its bar keeps it
 * hidden, because the thin rule carries no specificity.
 */
import { test, expect } from '@playwright/experimental-ct-svelte';
import { fileURLToPath } from 'node:url';
import ScrollBarsStory from './ScrollBarsStory.svelte';
import { styleWithKit } from './kit-css.js';

const SOURCES = [fileURLToPath(new URL('../../src/lib/components/Tabs.svelte', import.meta.url))];

for (const theme of ['dark', 'light'] as const) {
  test(`a scroll box draws the thin bar and the tab strip none in ${theme}`, async ({
    mount,
    page,
  }) => {
    await mount(ScrollBarsStory);
    await styleWithKit(page, theme, SOURCES);
    const width = (selector: string) =>
      page.locator(selector).evaluate((el) => getComputedStyle(el).scrollbarWidth);
    expect(await width('[data-testid="box"]')).toBe('thin');
    expect(await width('html')).toBe('thin');
    const strip = page.getByRole('tablist', { name: 'Sections' });
    expect(await strip.evaluate((el) => getComputedStyle(el).scrollbarWidth)).toBe('none');
  });
}
