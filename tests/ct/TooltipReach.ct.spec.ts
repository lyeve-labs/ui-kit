/**
 * A hint sits 8 px from its trigger. A pointer crossing that gap leaves the
 * trigger's wrapper, so the hint closed before the pointer reached it, and
 * SC 1.4.13 asks that a reader can move onto a hint without it closing. Each
 * path is walked half a pixel at a time, so a hole a pixel wide shows, and
 * the page marks the hint the moment it starts to close, so a close that a
 * later move undoes shows too.
 */
import { test, expect } from '@playwright/experimental-ct-svelte';
import type { Page } from '@playwright/test';
import { fileURLToPath } from 'node:url';
import TooltipReachStory from './TooltipReachStory.svelte';
import { styleWithKit } from './kit-css.js';

const SOURCES = [
  fileURLToPath(new URL('../../src/lib/components/Tooltip.svelte', import.meta.url)),
];

type Spot = { x: number; y: number };
type Rect = { x: number; y: number; width: number; height: number };

const center = (r: Rect): Spot => ({ x: r.x + r.width / 2, y: r.y + r.height / 2 });

/** Puts the pointer on `from`, then walks it to `to` half a pixel at a time. */
async function walk(page: Page, from: Spot, to: Spot) {
  await page.mouse.move(from.x, from.y);
  const steps = Math.ceil(Math.hypot(to.x - from.x, to.y - from.y) * 2);
  await page.mouse.move(to.x, to.y, { steps });
}

/**
 * Hovers the trigger, waits for the hint to settle, and sets data-closed on
 * the hint the moment it starts to close. A closing hint stays on screen
 * while it fades, and one that closes and opens again between two reads looks
 * open to both.
 */
async function open(page: Page, name: string, text: string) {
  const trigger = page.getByRole('button', { name, exact: true });
  const hint = page.getByText(text, { exact: true });
  await trigger.hover();
  await expect(hint).toHaveCSS('opacity', '1');
  await hint.evaluate((box) => {
    new MutationObserver(() => {
      if (box.classList.contains('invisible')) box.dataset.closed = '';
    }).observe(box, { attributeFilter: ['class'] });
  });
  return { hint, t: (await trigger.boundingBox())!, h: (await hint.boundingBox())! };
}

for (const side of ['top', 'bottom', 'left', 'right'] as const) {
  test(`stays open while the pointer crosses to a hint on the ${side}`, async ({ mount, page }) => {
    await mount(TooltipReachStory, { props: { scene: 'sides' } });
    await styleWithKit(page, 'dark', SOURCES);
    const { hint, t, h } = await open(page, side, `Hint ${side}`);

    await walk(page, center(t), center(h));
    await expect(hint).not.toHaveAttribute('data-closed');
    await expect(hint).toBeVisible();
    await page.mouse.move(1, 1);
    await expect(hint).toHaveAttribute('data-closed');
    await expect(hint).toBeHidden();
  });
}

test('stays open while the pointer goes from the hint back to its trigger', async ({
  mount,
  page,
}) => {
  await mount(TooltipReachStory, { props: { scene: 'sides' } });
  await styleWithKit(page, 'dark', SOURCES);
  const { hint, t, h } = await open(page, 'top', 'Hint top');

  await walk(page, center(t), center(h));
  await walk(page, center(h), center(t));
  await expect(hint).not.toHaveAttribute('data-closed');
});

test('stays open on the way between the far end of a wide trigger and its hint', async ({
  mount,
  page,
}) => {
  // The hint centers on the trigger, so the way there runs at a slant and
  // the way back leaves the hint by its side.
  await mount(TooltipReachStory, { props: { scene: 'wide' } });
  await styleWithKit(page, 'dark', SOURCES);
  const { hint, t, h } = await open(page, 'wide', 'Hint');
  const end = { x: t.x + t.width - 4, y: t.y + t.height / 2 };

  await walk(page, end, center(h));
  await walk(page, center(h), end);
  await expect(hint).not.toHaveAttribute('data-closed');
});

test('stays open while the pointer crosses to a hint shifted to stay inside the window', async ({
  mount,
  page,
}) => {
  await mount(TooltipReachStory, { props: { scene: 'edge' } });
  await styleWithKit(page, 'dark', SOURCES);
  const { hint, t, h } = await open(
    page,
    'edge',
    'A hint long enough to shift left and stay inside the window',
  );
  // The trigger reaches past the hint's end, which stops 8 px inside the window.
  expect(t.x + t.width).toBeGreaterThan(h.x + h.width + 4);

  await walk(
    page,
    { x: t.x + t.width - 2, y: t.y + t.height / 2 },
    { x: h.x + h.width - 6, y: h.y + h.height - 6 },
  );
  await expect(hint).not.toHaveAttribute('data-closed');
});

test('stays open when a fast step out of the trigger lands nearer the hint than the trigger', async ({
  mount,
  page,
}) => {
  // Where the pointer comes out does not say which one it left: one fast step
  // carries it most of the way across the gap, and the slow steps after it
  // run under the hint before they reach it.
  await mount(TooltipReachStory, { props: { scene: 'edge' } });
  await styleWithKit(page, 'dark', SOURCES);
  const { hint, t, h } = await open(
    page,
    'edge',
    'A hint long enough to shift left and stay inside the window',
  );
  const out = { x: t.x + t.width - 14, y: h.y + h.height + 3 };
  // 3 px from the hint and 5 px from the trigger.
  expect(t.y - out.y).toBeCloseTo(5, 0);

  await page.mouse.move(t.x + t.width - 10, t.y + 6);
  await page.mouse.move(out.x, out.y);
  await walk(page, out, { x: out.x - 16, y: out.y - 5 });
  await expect(hint).not.toHaveAttribute('data-closed');
});

for (const [way, dx, dy] of [
  ['below', 0, 1],
  ['to the left', -1, 0],
  ['to the right', 1, 0],
] as const) {
  test(`closes once the pointer leaves the trigger ${way}, away from its hint`, async ({
    mount,
    page,
  }) => {
    await mount(TooltipReachStory, { props: { scene: 'sides' } });
    await styleWithKit(page, 'dark', SOURCES);
    const { hint, t } = await open(page, 'top', 'Hint top');
    const c = center(t);

    await walk(page, c, { x: c.x + dx * (t.width / 2 + 16), y: c.y + dy * (t.height / 2 + 16) });
    await expect(hint).toHaveAttribute('data-closed');
    await expect(hint).toBeHidden();
  });
}

test('closes once the pointer heads straight up from the far end of a wide trigger, past its hint', async ({
  mount,
  page,
}) => {
  await mount(TooltipReachStory, { props: { scene: 'wide' } });
  await styleWithKit(page, 'dark', SOURCES);
  const { hint, t } = await open(page, 'wide', 'Hint');
  const x = t.x + t.width - 4;

  await walk(page, { x, y: t.y + t.height / 2 }, { x, y: t.y - 40 });
  await expect(hint).toHaveAttribute('data-closed');
});
