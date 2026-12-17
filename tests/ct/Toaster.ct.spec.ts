/**
 * Toaster component test: browser-rendered interaction + auto-dismiss.
 *
 * Playwright Component Testing exercises real browser behavior that jsdom
 * cannot: mount rendering, auto-dismiss timer accuracy, and close-button
 * interaction.
 */

import { fileURLToPath } from 'node:url';
import { test, expect } from '@playwright/experimental-ct-svelte';
import ToasterStory from './ToasterStory.svelte';
import { styleWithKit } from './kit-css.js';

const SOURCE = fileURLToPath(new URL('../../src/lib/components/Toaster.svelte', import.meta.url));

test.describe('Toaster', () => {
  test('renders toast message', async ({ mount }) => {
    const component = await mount(ToasterStory, { props: { message: 'Test toast message' } });
    await expect(component).toBeVisible();
    await expect(component).toContainText('Test toast message');
  });

  test('auto-dismisses after timeout', async ({ mount, page }) => {
    const component = await mount(ToasterStory, {
      props: { message: 'Auto-dismiss me', timeout: 50 },
    });
    await expect(component).toContainText('Auto-dismiss me');
    await page.waitForTimeout(120);
    await expect(component).not.toContainText('Auto-dismiss me');
  });

  test('close button dismisses immediately', async ({ mount }) => {
    const component = await mount(ToasterStory, { props: { message: 'Close me now' } });
    await expect(component).toContainText('Close me now');
    const closeBtn = component.locator('[aria-label="Close"]');
    await closeBtn.click();
    await expect(component).not.toContainText('Close me now');
  });

  test('keeps a long run of failures inside the window, newest in sight', async ({
    mount,
    page,
  }) => {
    await page.setViewportSize({ width: 1280, height: 400 });
    // The stylesheet is in place before the mount, as a server-rendered page has it.
    await styleWithKit(page, 'dark', [SOURCE]);
    await mount(ToasterStory, {
      props: { message: 'Could not run the check', tone: 'danger', count: 12 },
    });
    const stack = page.locator('[aria-live="assertive"]').locator('..');
    const box = (await stack.boundingBox())!;
    expect(box.y).toBeGreaterThanOrEqual(0);
    expect(box.y + box.height).toBeLessThanOrEqual(400);
    const newest = page.getByText('Could not run the check 12');
    await expect(newest).toBeInViewport();
    const close = newest.locator('..').getByRole('button', { name: 'Close' });
    await expect(close).toBeInViewport();
    // The wheel over a toast scrolls the stack back to the oldest.
    await newest.hover();
    await page.mouse.wheel(0, -2000);
    await expect(page.getByText('Could not run the check 1', { exact: true })).toBeInViewport();
  });

  test('takes the pointer only while the stack scrolls', async ({ mount, page }) => {
    await page.setViewportSize({ width: 1280, height: 400 });
    // The stylesheet is in place before the mount, as a server-rendered page has it.
    await styleWithKit(page, 'dark', [SOURCE]);
    await mount(ToasterStory, {
      props: { message: 'Could not run the check', tone: 'danger', count: 12 },
    });
    const stack = page.locator('[aria-live="assertive"]').locator('..');
    await expect
      .poll(() => stack.evaluate((el) => getComputedStyle(el).pointerEvents))
      .toBe('auto');
    // A point on the scrollbar, at the box's end edge, lands on the box itself.
    const hit = await stack.evaluate((el) => {
      const box = el.getBoundingClientRect();
      const at = document.elementFromPoint(box.right - 4, box.top + box.height / 2);
      return at === el ? 'stack' : (at?.outerHTML.slice(0, 80) ?? 'nothing');
    });
    expect(hit).toBe('stack');
  });

  test('passes clicks through the space around a short stack', async ({ mount, page }) => {
    await mount(ToasterStory, { props: { message: 'Saved' } });
    await styleWithKit(page, 'dark', [SOURCE]);
    const stack = page.locator('[aria-live="assertive"]').locator('..');
    expect(await stack.evaluate((el) => getComputedStyle(el).pointerEvents)).toBe('none');
    // The padding above the toast, inside the stack's box, belongs to the page.
    const inside = await stack.evaluate((el) => {
      const box = el.getBoundingClientRect();
      return el.contains(document.elementFromPoint(box.left + box.width / 2, box.top + 4));
    });
    expect(inside).toBe(false);
  });

  test('keeps focus in sight when a toast near the top of a scrolled stack closes', async ({
    mount,
    page,
  }) => {
    await page.setViewportSize({ width: 1280, height: 400 });
    await styleWithKit(page, 'dark', [SOURCE]);
    await mount(ToasterStory, {
      props: { message: 'Could not run the check', tone: 'danger', count: 12 },
    });
    const stack = page.locator('[aria-live="assertive"]').locator('..');
    await expect(page.getByText('Could not run the check 12', { exact: true })).toBeInViewport();
    await stack.evaluate((el) => (el.scrollTop = 0));
    const first = page
      .getByText('Could not run the check 1', { exact: true })
      .locator('..')
      .getByRole('button', { name: 'Close' });
    await first.focus();
    await page.keyboard.press('Enter');
    await expect(page.getByText('Could not run the check 1', { exact: true })).toHaveCount(0);
    const focused = page.locator(':focus');
    await expect(focused).toHaveAccessibleName('Close');
    // Give a scroll that would hide it the frames it needs.
    await page.evaluate(
      () => new Promise((done) => requestAnimationFrame(() => requestAnimationFrame(done))),
    );
    await expect(focused).toBeInViewport({ ratio: 1 });
  });
});
