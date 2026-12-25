/**
 * A display class an app passes to a Button decides how it draws.
 *
 * An app hid a toolbar button below md with a hiding class and a responsive
 * one that shows it again, and the button still drew on a phone: the
 * Button's own display rule came later in the sheet than the app's. A Button
 * with a hint sits in a Tooltip wrapper, which has to follow the same class,
 * or the hidden button leaves the row's gap behind it. jsdom lays nothing
 * out, so only a browser can measure the row.
 */
import { test, expect } from '@playwright/experimental-ct-svelte';
import { fileURLToPath } from 'node:url';
import ButtonDisplayStory from './ButtonDisplayStory.svelte';
import { styleWithKit } from './kit-css.js';

const SOURCES = [
  fileURLToPath(new URL('../../src/lib/components/Button.svelte', import.meta.url)),
  fileURLToPath(new URL('../../src/lib/components/Tooltip.svelte', import.meta.url)),
  fileURLToPath(new URL('./ButtonDisplayStory.svelte', import.meta.url)),
];

const DISPLAYS: Record<string, string> = {
  hidden: 'none',
  block: 'block',
  flex: 'flex',
  grid: 'grid',
  'inline-block': 'inline-block',
  'inline-grid': 'inline-grid',
  contents: 'contents',
  'flow-root': 'flow-root',
};

const display = (el: Element) => getComputedStyle(el).display;

for (const viewport of [
  { width: 390, height: 844 },
  { width: 1280, height: 720 },
]) {
  test.describe(`Button display classes at ${viewport.width}`, () => {
    test.use({ viewport });
    const narrow = viewport.width < 768;

    test("a bare display class wins over the Button's own", async ({ mount, page }) => {
      const story = await mount(ButtonDisplayStory);
      await styleWithKit(page, 'dark', SOURCES);
      for (const [name, value] of Object.entries(DISPLAYS)) {
        const plain = story.getByTestId(`plain-${name}`);
        expect(await plain.evaluate(display), `plain ${name}`).toBe(value);
        // A hinted button sits in the Tooltip wrapper, which takes the same
        // display, so a hidden hinted button leaves no box behind. Inside a
        // flex or grid wrapper the button itself is laid out as a block.
        const hinted = story.getByTestId(`hinted-${name}`);
        expect(
          await hinted.evaluate((el) => getComputedStyle(el.parentElement!).display),
          `hinted ${name} wrapper`,
        ).toBe(value);
      }
      await expect(story.getByTestId('hinted-hidden')).toBeHidden();
    });

    test('a class aimed at the children stays on the Button', async ({ mount, page }) => {
      const story = await mount(ButtonDisplayStory);
      await styleWithKit(page, 'dark', SOURCES);
      for (const id of ['children-hidden', 'span-hidden']) {
        const button = story.getByTestId(id);
        await expect(button, id).toBeVisible();
        expect(
          await button.evaluate((el) => getComputedStyle(el.parentElement!).display),
          `${id} wrapper`,
        ).not.toBe('none');
      }
    });

    for (const kind of ['plain', 'hinted']) {
      test(`a ${kind} toolbar button hidden below md takes no room there`, async ({
        mount,
        page,
      }) => {
        const story = await mount(ButtonDisplayStory);
        await styleWithKit(page, 'dark', SOURCES);
        const bare = (await story.getByTestId('row-bare').boundingBox())!;
        const row = (await story.getByTestId(`row-${kind}`).boundingBox())!;
        const toggle = story.getByTestId(`${kind}-toggle`);
        if (narrow) {
          await expect(toggle).toBeHidden();
          expect(row.width).toBe(bare.width);
        } else {
          await expect(toggle).toBeVisible();
          expect(row.width).toBeGreaterThan(bare.width);
        }
      });
    }

    test('a responsive hiding class hides the Button at its width only', async ({
      mount,
      page,
    }) => {
      const story = await mount(ButtonDisplayStory);
      await styleWithKit(page, 'dark', SOURCES);
      const lg = story.getByTestId('lg-hidden');
      const maxMd = story.getByTestId('max-md-hidden');
      if (narrow) {
        await expect(lg).toBeVisible();
        expect(await lg.evaluate(display)).toBe('inline-flex');
        await expect(maxMd).toBeHidden();
      } else {
        await expect(lg).toBeHidden();
        await expect(maxMd).toBeVisible();
      }
    });
  });
}
