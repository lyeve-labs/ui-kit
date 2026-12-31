/**
 * A dialog that closes hands focus back to its opener. The opener's hint
 * opened on that focus whatever had closed the dialog, so after a click on
 * the dialog's own button it stayed open over the page with the pointer
 * somewhere else. Focus now opens a hint unless the reader's last input was a
 * pointer press, so Escape names the opener and a click leaves it quiet.
 */
import { test, expect } from '@playwright/experimental-ct-svelte';
import type { Page } from '@playwright/test';
import { fileURLToPath } from 'node:url';
import TooltipFocusReturnStory from './TooltipFocusReturnStory.svelte';
import { styleWithKit } from './kit-css.js';

const SOURCES = ['Tooltip', 'Button', 'Drawer', 'Dropdown'].map((name) =>
  fileURLToPath(new URL(`../../src/lib/components/${name}.svelte`, import.meta.url)),
);

test('leaves no hint on the opener after a click closes its dialog', async ({ mount, page }) => {
  await mount(TooltipFocusReturnStory, {});
  await styleWithKit(page, 'dark', SOURCES);
  const opener = page.getByRole('button', { name: 'Open settings' });
  const hint = page.getByText('Open settings', { exact: true });
  const close = page.getByRole('button', { name: 'Close drawer' });

  await opener.hover();
  await expect(hint).toBeVisible();
  await opener.click();
  await close.click();
  await expect(close).toHaveCount(0);
  await expect(opener).toBeFocused();
  await expect(hint).toBeHidden();
});

test('names the opener when Escape closes its dialog', async ({ mount, page }) => {
  await mount(TooltipFocusReturnStory, {});
  await styleWithKit(page, 'dark', SOURCES);
  const opener = page.getByRole('button', { name: 'Open settings' });
  const hint = page.getByText('Open settings', { exact: true });

  await page.keyboard.press('Tab');
  await expect(opener).toBeFocused();
  await expect(hint).toBeVisible();
  await page.keyboard.press('Enter');
  await expect(page.getByRole('button', { name: 'Close drawer' })).toBeVisible();
  await page.keyboard.press('Escape');
  await expect(page.getByRole('button', { name: 'Close drawer' })).toHaveCount(0);
  await expect(opener).toBeFocused();
  await expect(hint).toBeVisible();
});

test('leaves no hint after a click that takes no focus moves focus by code', async ({
  mount,
  page,
}) => {
  // A button click on macOS leaves focus where it was, and the browser then
  // draws a ring on focus moved by code by its own rules.
  await mount(TooltipFocusReturnStory, {});
  await styleWithKit(page, 'dark', SOURCES);
  const target = page.getByRole('button', { name: 'Show more' });
  const hint = page.getByText('Show more', { exact: true });
  const mover = page.getByRole('button', { name: 'Move focus' });

  await mover.click();
  await expect(target).toBeFocused();
  await expect(hint).toBeHidden();

  await mover.focus();
  await page.keyboard.press('Enter');
  await expect(target).toBeFocused();
  await expect(hint).toBeVisible();
});

test('shows one hint when the pointer rests beside a focused control', async ({ mount, page }) => {
  await mount(TooltipFocusReturnStory, {});
  await styleWithKit(page, 'dark', SOURCES);
  const focused = page.getByText('Open settings', { exact: true });
  const hovered = page.getByText('Show more', { exact: true });

  await page.keyboard.press('Tab');
  await expect(focused).toBeVisible();
  await page.getByRole('button', { name: 'Show more' }).hover();
  await expect(hovered).toBeVisible();
  await expect(focused).toBeHidden();
});

test('closes a hovered hint on the first Escape and its dialog on the second', async ({
  mount,
  page,
}) => {
  await mount(TooltipFocusReturnStory, {});
  await styleWithKit(page, 'dark', SOURCES);
  await page.getByRole('button', { name: 'Open settings' }).click();
  // Focus on a control with no hint, so only the hovered one is showing.
  const close = page.getByRole('button', { name: 'Close drawer' });
  await close.focus();
  const hint = page.getByText('More settings', { exact: true });

  await page.getByRole('button', { name: 'More settings' }).hover();
  await expect(hint).toBeVisible();
  await page.keyboard.press('Escape');
  await expect(hint).toBeHidden();
  await expect(close).toBeFocused();
  await page.keyboard.press('Escape');
  await expect(close).toHaveCount(0);
});

/** A click on macOS focuses no button. Canceling every mousedown makes Chromium do the same. */
async function pressWithoutFocus(page: Page) {
  await page.evaluate(() =>
    document.addEventListener('mousedown', (e) => e.preventDefault(), { capture: true }),
  );
}

test('closes a menu opened by a click that takes no focus on one Escape', async ({
  mount,
  page,
}) => {
  await mount(TooltipFocusReturnStory, {});
  await styleWithKit(page, 'dark', SOURCES);
  await pressWithoutFocus(page);
  const trigger = page.getByRole('button', { name: 'Sort' });
  const hint = page.getByText('Sort', { exact: true });
  const menu = page.getByRole('menu');

  await trigger.hover();
  await expect(hint).toBeVisible();
  await trigger.click();
  await expect(menu).toBeVisible();
  await expect(hint).toBeHidden();
  await page.keyboard.press('Escape');
  await expect(menu).toBeHidden();
});

test('takes no press while it fades out over the menu its trigger opened', async ({
  mount,
  page,
}) => {
  await mount(TooltipFocusReturnStory, {});
  await styleWithKit(page, 'dark', SOURCES);
  await page.getByRole('button', { name: 'Sort' }).hover();
  await expect(page.getByText('Sort', { exact: true })).toBeVisible();

  // The hint flips below its trigger, where the menu opens. Read the point
  // under the hint's center as the press opens the menu, before a frame
  // passes, so the hint has only begun to fade.
  const under = await page.evaluate(async () => {
    const trigger = document.querySelector<HTMLElement>('[aria-label="Sort"]')!;
    const hint = [...trigger.parentElement!.children].find(
      (n) => n !== trigger && n.textContent?.trim() === 'Sort',
    )!;
    const r = hint.getBoundingClientRect();
    trigger.click();
    await Promise.resolve();
    const at = document.elementFromPoint(r.left + r.width / 2, r.top + r.height / 2);
    if (at && hint.contains(at)) return 'hint';
    return at?.closest('[role="menuitem"]')?.textContent?.trim() ?? at?.tagName;
  });
  expect(under).toBe('Newest first');
});

test.describe('on a touch screen', () => {
  test.use({ hasTouch: true });

  // The trigger sits near the top of the window, so its hint flips below it.
  // A tap shows the hint through the mouse events that follow the touch, and
  // its press lands wherever the box is at that moment.
  test('opens the menu on a tap and leaves no hint over it', async ({ mount, page }) => {
    await mount(TooltipFocusReturnStory, {});
    await styleWithKit(page, 'dark', SOURCES);
    await pressWithoutFocus(page);
    const trigger = page.getByRole('button', { name: 'Sort' });
    const box = (await trigger.boundingBox())!;

    await trigger.tap({ position: { x: box.width / 2, y: box.height - 6 } });
    await expect(page.getByRole('menu')).toBeVisible();
    await expect(page.getByText('Sort', { exact: true })).toBeHidden();
    await page.keyboard.press('Escape');
    await expect(page.getByRole('menu')).toBeHidden();
  });
});
