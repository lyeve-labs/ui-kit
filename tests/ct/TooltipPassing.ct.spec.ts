/**
 * A hint opened the moment a pointer entered its trigger and held itself open
 * under a pointer resting on it, as SC 1.4.13 asks. A pointer that crossed a
 * trigger on its way to the control behind the hint landed on the hint, and
 * the press did nothing. A hint now waits until the pointer rests.
 */
import { test, expect } from '@playwright/experimental-ct-svelte';
import type { Page } from '@playwright/test';
import { fileURLToPath } from 'node:url';
import TooltipPassingStory from './TooltipPassingStory.svelte';
import { styleWithKit } from './kit-css.js';

const SOURCES = [
  fileURLToPath(new URL('../../src/lib/components/Tooltip.svelte', import.meta.url)),
];
const HINT = 'Three things stop this flow from being published';

/** The centers of the trigger and of the control its hint covers. */
async function setUp(page: Page) {
  await styleWithKit(page, 'dark', SOURCES);
  const center = async (name: string) => {
    const r = (await page.getByRole('button', { name, exact: true }).boundingBox())!;
    return { x: r.x + r.width / 2, y: r.y + r.height / 2 };
  };
  return {
    hint: page.getByText(HINT, { exact: true }),
    status: await center('Status'),
    save: await center('Save'),
  };
}

test('leaves the control behind it to a pointer that only crosses its trigger', async ({
  mount,
  page,
}) => {
  await mount(TooltipPassingStory);
  const { hint, status, save } = await setUp(page);

  await page.mouse.move(status.x, 2);
  await page.mouse.move(status.x, status.y);
  await page.mouse.move(save.x, save.y);
  await page.mouse.down();
  await page.mouse.up();
  await expect(page.getByTestId('pressed')).toHaveText('1');
  await expect(hint).toBeHidden();
});

test('opens over that control once the pointer rests on its trigger', async ({ mount, page }) => {
  await mount(TooltipPassingStory);
  const { hint, status, save } = await setUp(page);

  await page.mouse.move(status.x, status.y);
  await expect(hint).toBeVisible();
  const box = (await hint.boundingBox())!;
  expect(save.y).toBeGreaterThan(box.y);
  expect(save.y).toBeLessThan(box.y + box.height);
});
