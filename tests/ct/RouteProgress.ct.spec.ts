/**
 * The route bar in a browser. A page swap plays every preset exit in no time,
 * so the bar fades in CSS on a frame that stays mounted, and only the bar
 * inside it goes once the fade has ended. jsdom runs no CSS transition, so
 * only a browser can show the fade.
 */

import { fileURLToPath } from 'node:url';
import { test, expect } from '@playwright/experimental-ct-svelte';
import RouteProgressStory from './RouteProgressStory.svelte';
import { styleWithKit } from './kit-css.js';

// The bar mounts only after its delay, so its classes are not on the page
// when the styles are built.
const sources = ['RouteProgress', 'Progress'].map((name) =>
  fileURLToPath(new URL(`../../src/lib/components/${name}.svelte`, import.meta.url)),
);

test('fades the bar out rather than removing it at once', async ({ mount, page }) => {
  await mount(RouteProgressStory);
  await styleWithKit(page, 'dark', sources);
  const bar = page.getByRole('progressbar', { name: 'Loading the page' });
  await expect(bar).toBeVisible();
  // Ended mid fade in, the fade reverses from where it stood and can end in a
  // frame, which is right. The case here is a bar fully on screen.
  const frame = page.getByTestId('route-progress');
  await expect.poll(() => frame.evaluate((el) => el.getAnimations().length)).toBe(0);
  await expect(frame).toHaveCSS('opacity', '1');

  // Clicks Finish and reads the next frame in the same task, so no wait in
  // between can let a fast fade end before it is read.
  const next = await page.evaluate(async () => {
    document.querySelector<HTMLButtonElement>('button')!.click();
    await new Promise((done) => requestAnimationFrame(done));
    const el = document.querySelector<HTMLElement>('[data-testid="route-progress"]');
    return {
      barMounted: !!el?.querySelector('[role="progressbar"]'),
      fading: !!el
        ?.getAnimations()
        .some((a) => a instanceof CSSTransition && a.transitionProperty === 'opacity'),
    };
  });
  expect(next).toEqual({ barMounted: true, fading: true });

  await expect(bar).toHaveCount(0);
});

test('removes the bar when its frame is hidden mid fade out', async ({ mount, page }) => {
  await mount(RouteProgressStory);
  await styleWithKit(page, 'dark', sources);
  await expect(page.getByRole('progressbar', { name: 'Loading the page' })).toBeVisible();
  const frame = page.getByTestId('route-progress');
  await expect.poll(() => frame.evaluate((el) => el.getAnimations().length)).toBe(0);

  // Printing, or a class that hides the frame at some width, cancels the fade
  // out, and no transitionend follows a canceled transition.
  await page.evaluate(async () => {
    const el = document.querySelector<HTMLElement>('[data-testid="route-progress"]')!;
    const started = new Promise<void>((done) =>
      el.addEventListener('transitionstart', (e) => e.propertyName === 'visibility' && done()),
    );
    document.querySelector<HTMLButtonElement>('button')!.click();
    await started;
    el.style.display = 'none';
  });
  await expect(page.locator('[data-testid="route-progress"] [role="progressbar"]')).toHaveCount(0);
});
