/**
 * A wrapper whose snippet draws nothing takes no room.
 *
 * An app often guards every control in a slot behind a role check, so for
 * some readers the snippet draws nothing. The wrapper around it was still
 * laid out: under a heading too long for its row it wrapped to a row of its
 * own and added the row gap, and in a list toolbar on a phone it took a row
 * and its gap. Each wrapper here is hidden while it holds no element. It
 * reads element children rather than :empty, because two checks side by
 * side leave a white space text node. jsdom lays nothing out, so only a
 * browser can measure the rows.
 */
import { test, expect, type Locator } from '@playwright/experimental-ct-svelte';
import { fileURLToPath } from 'node:url';
import EmptySnippetWrappersStory from './EmptySnippetWrappersStory.svelte';
import { styleWithKit } from './kit-css.js';

const SOURCES = ['SectionHeading', 'Toolbar', 'ListToolbar', 'Button'].map((name) =>
  fileURLToPath(new URL(`../../src/lib/components/${name}.svelte`, import.meta.url)),
);

// The wrapper each slot renders, found from the story's box around the
// component.
const WRAPPERS: Record<string, (box: Locator) => Locator> = {
  section: (box) => box.locator(':scope > div > div'),
  toolbar: (box) => box.locator('[role=toolbar] > div'),
  list: (box) => box.locator('[data-slot=filters]'),
};

for (const viewport of [
  { width: 390, height: 844 },
  { width: 1280, height: 720 },
]) {
  test.describe(`empty snippet wrappers at ${viewport.width}`, () => {
    test.use({ viewport });

    for (const [kind, wrapper] of Object.entries(WRAPPERS)) {
      for (const story of ['empty', 'empty-pair']) {
        test(`${kind}: draws the ${story} snippet as no snippet at all`, async ({
          mount,
          page,
        }) => {
          const root = await mount(EmptySnippetWrappersStory);
          await styleWithKit(page, 'dark', SOURCES);
          const bare = (await root.getByTestId(`${kind}-bare`).boundingBox())!;
          const box = root.getByTestId(`${kind}-${story}`);
          const drawn = (await box.boundingBox())!;
          expect(drawn.height).toBe(bare.height);
          const slot = wrapper(box);
          await expect(slot).toHaveCount(1);
          expect(await slot.evaluate((el) => getComputedStyle(el).display)).toBe('none');
        });
      }

      test(`${kind}: still shows a snippet that holds a control`, async ({ mount, page }) => {
        const root = await mount(EmptySnippetWrappersStory);
        await styleWithKit(page, 'dark', SOURCES);
        const box = root.getByTestId(`${kind}-filled`);
        await expect(box.getByRole('button')).toBeVisible();
        const slot = wrapper(box);
        expect(await slot.evaluate((el) => getComputedStyle(el).display)).toBe('flex');
      });
    }
  });
}
