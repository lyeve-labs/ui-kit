/**
 * A page often passes an actions snippet whose every control sits behind a
 * role check, so for some readers the snippet draws nothing. Below sm the
 * actions wrapper takes a row of its own, and the header's row gap added
 * 16px of empty space under the title. jsdom lays nothing out, so only a
 * browser can measure the header.
 */
import { test, expect } from '@playwright/experimental-ct-svelte';
import { fileURLToPath } from 'node:url';
import PageHeaderActionsStory from './PageHeaderActionsStory.svelte';
import { styleWithKit } from './kit-css.js';

const SOURCES = [
  fileURLToPath(new URL('../../src/lib/components/PageHeader.svelte', import.meta.url)),
  fileURLToPath(new URL('../../src/lib/components/Button.svelte', import.meta.url)),
];

const SIZES = [
  { width: 390, height: 844 },
  { width: 1280, height: 720 },
];

for (const viewport of SIZES) {
  test.describe(`PageHeader actions at ${viewport.width}`, () => {
    test.use({ viewport });

    // Two role checks side by side leave the white space between them as a
    // text node, which :empty counts as content.
    for (const story of ['empty', 'empty-pair']) {
      test(`draws the ${story} actions snippet as no snippet at all`, async ({ mount, page }) => {
        await mount(PageHeaderActionsStory);
        await styleWithKit(page, 'dark', SOURCES);
        const bare = (await page.getByTestId('bare').locator('header').boundingBox())!;
        const empty = page.getByTestId(story);
        const header = (await empty.locator('header').boundingBox())!;
        expect(header.height).toBe(bare.height);
        const actions = empty.getByTestId('page-actions');
        await expect(actions).toHaveCount(1);
        expect(await actions.evaluate((el) => getComputedStyle(el).display)).toBe('none');
      });
    }

    test('still shows a snippet that holds a control', async ({ mount, page }) => {
      await mount(PageHeaderActionsStory);
      await styleWithKit(page, 'dark', SOURCES);
      const filled = page.getByTestId('filled');
      const button = filled.getByRole('button', { name: 'New webhook' });
      await expect(button).toBeVisible();
      const header = (await filled.locator('header').boundingBox())!;
      const title = (await filled.getByTestId('page-title').boundingBox())!;
      const box = (await button.boundingBox())!;
      if (viewport.width < 640) {
        // A row of its own under the title, at the start edge.
        expect(box.y).toBeGreaterThanOrEqual(title.y + title.height);
        expect(box.x).toBe(header.x);
      } else {
        // Beside the title, at the end edge.
        expect(box.y).toBe(header.y);
        expect(box.x + box.width).toBe(header.x + header.width);
      }
    });
  });
}
