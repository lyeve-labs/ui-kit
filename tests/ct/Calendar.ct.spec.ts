/**
 * Calendar in a real browser: the grid's keys and its one tab stop, a day's
 * list and where the focus goes, and what a day draws at each width.
 */

import { test, expect, type Locator, type Page } from '@playwright/experimental-ct-svelte';
import CalendarStory from './CalendarStory.svelte';
import { tabTo } from './keys.js';
import { styleWithKit } from './kit-css.js';

const SOURCES = [
  'src/lib/components/Calendar.svelte',
  'src/lib/components/Button.svelte',
  'src/lib/internal/panel.ts',
];

const day = (story: Locator, iso: string) => story.locator(`[data-day="${iso}"]`);
const sideways = (page: Page) =>
  page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth);
const heightOf = async (target: Locator) => (await target.boundingBox())!.height;

test.describe('Calendar', () => {
  test('is one tab stop, and the arrows walk its days into the next month', async ({
    mount,
    page,
  }) => {
    const story = await mount(CalendarStory, { props: { start: '2025-07' } });
    await styleWithKit(page, 'dark', SOURCES);
    await tabTo(page, day(story, '2025-07-01'));
    await page.keyboard.press('ArrowRight');
    await expect(day(story, '2025-07-02')).toBeFocused();
    await page.keyboard.press('End');
    await expect(day(story, '2025-07-05')).toBeFocused();
    for (let i = 0; i < 4; i++) await page.keyboard.press('ArrowDown');
    await expect(day(story, '2025-08-02')).toBeFocused();
    await expect(story.getByRole('heading')).toHaveText('August 2025');
    await expect(story.getByTestId('month')).toHaveText('2025-08');
    await expect(story.getByTestId('ranges')).toHaveText('2025-07-27 to 2025-09-06');
    // With no items on the day, the next stop is past the grid.
    await page.keyboard.press('Tab');
    expect(await page.evaluate(() => document.activeElement?.closest('table'))).toBeNull();
  });

  test('goes from a day to its items on Tab', async ({ mount, page }) => {
    const story = await mount(CalendarStory, { props: {} });
    await styleWithKit(page, 'dark', SOURCES);
    await day(story, '2026-07-15').focus();
    await page.keyboard.press('Tab');
    await expect(day(story, '2026-07-15').getByRole('link', { name: 'Spring sale' })).toBeFocused();
  });

  test('lists a whole day on Enter, and Escape gives the focus back to the day', async ({
    mount,
    page,
  }) => {
    const story = await mount(CalendarStory, { props: {} });
    await styleWithKit(page, 'dark', SOURCES);
    await day(story, '2026-07-15').focus();
    await page.keyboard.press('Enter');
    const list = story.getByRole('dialog', { name: 'Wednesday, July 15, 2026' });
    await expect(list.getByRole('link')).toHaveCount(5);
    await expect(list.getByRole('link').first()).toBeFocused();
    await page.keyboard.press('Escape');
    await expect(list).toHaveCount(0);
    await expect(day(story, '2026-07-15')).toBeFocused();
  });

  test('closes the list once the focus leaves the day or a press lands outside', async ({
    mount,
    page,
  }) => {
    const story = await mount(CalendarStory, { props: {} });
    await styleWithKit(page, 'dark', SOURCES);
    const more = day(story, '2026-07-15').getByRole('button');
    await more.click();
    await story.getByRole('dialog').getByRole('link').last().focus();
    await page.keyboard.press('Tab');
    await expect(story.getByRole('dialog')).toHaveCount(0);
    await more.click();
    await expect(story.getByRole('dialog')).toHaveCount(1);
    await story.getByRole('heading').click();
    await expect(story.getByRole('dialog')).toHaveCount(0);
  });

  test('draws labels where they fit and a count where they do not', async ({ mount, page }) => {
    const story = await mount(CalendarStory, { props: {} });
    await styleWithKit(page, 'dark', SOURCES);
    const full = day(story, '2026-07-15');
    const one = day(story, '2026-07-31');
    await expect(full.getByRole('link', { name: 'Spring sale' })).toBeVisible();
    await expect(full.getByRole('button')).toHaveAccessibleName('2 more');
    await expect(full.getByRole('button')).toHaveAccessibleDescription('Wednesday, July 15, 2026');
    await expect(one.getByRole('button')).toHaveCount(0);
    await page.setViewportSize({ width: 390, height: 800 });
    await expect(full.getByRole('link')).toHaveCount(0);
    await expect(full.getByRole('button')).toHaveAccessibleName('5 items');
    await expect(one.getByRole('button')).toHaveAccessibleName('1 item');
  });

  for (const width of [1440, 390, 320]) {
    test(`keeps its height from month to month and the page still at ${width}px`, async ({
      mount,
      page,
    }) => {
      await page.setViewportSize({ width, height: 900 });
      const story = await mount(CalendarStory, { props: {} });
      await styleWithKit(page, 'light', SOURCES);
      const grid = story.getByRole('grid');
      const before = await heightOf(grid);
      await day(story, '2026-07-31').getByText('31', { exact: true }).click();
      await page.keyboard.press('Enter');
      await expect(story.getByRole('dialog')).toBeInViewport({ ratio: 1 });
      expect(await sideways(page)).toBeLessThanOrEqual(0);
      await page.keyboard.press('Escape');
      await story.getByRole('button', { name: 'Next month' }).click();
      await story.getByRole('button', { name: 'Next month' }).click();
      await expect(story.getByRole('heading')).toHaveText('September 2026');
      expect(await heightOf(grid)).toBe(before);
    });
  }
});
