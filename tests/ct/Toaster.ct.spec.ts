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
    await mount(ToasterStory, {
      props: { message: 'Could not run the check', tone: 'danger', count: 12 },
    });
    await styleWithKit(page, 'dark', [SOURCE]);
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
});
