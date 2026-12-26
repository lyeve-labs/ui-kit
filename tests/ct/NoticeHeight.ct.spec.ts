/**
 * The height a notice's row shows on every frame, with motion allowed. An app
 * that sizes a box to the space a notice leaves, such as a preview frame,
 * lays that box out again at each height the row passes through. With
 * `collapse` off the row takes its full height in one step as the notice
 * arrives and gives it back in one step once the notice has left, while the
 * notice itself still plays in and out.
 */

import { fileURLToPath } from 'node:url';
import { test, expect, type Page } from '@playwright/experimental-ct-svelte';
import NoticeHeightStory from './NoticeHeightStory.svelte';
import { styleWithKit } from './kit-css.js';

const sources = ['Alert', 'Banner'].map((name) =>
  fileURLToPath(new URL(`../../src/lib/components/${name}.svelte`, import.meta.url)),
);

type Sample = { height: number; opacity: number; transform: string } | null;

/** Records the row and its notice on every animation frame until stopped. */
function record(page: Page): Promise<void> {
  return page.evaluate(() => {
    const samples: Sample[] = [];
    const flow = document.querySelector('[data-testid="flow"]')!;
    const w = window as unknown as { samples: Sample[]; recording: boolean };
    w.samples = samples;
    w.recording = true;
    requestAnimationFrame(function frame() {
      const row = flow.querySelector(':scope > .grid');
      const box = row?.firstElementChild?.firstElementChild;
      if (!row || !box) samples.push(null);
      else {
        const style = getComputedStyle(box);
        samples.push({
          height: row.getBoundingClientRect().height,
          opacity: Number(style.opacity),
          transform: style.transform,
        });
      }
      if (w.recording) requestAnimationFrame(frame);
    });
  });
}

/** Stops recording two frames from now, so the frame after a removal is in. */
function stop(page: Page): Promise<Sample[]> {
  return page.evaluate(
    () =>
      new Promise<Sample[]>((done) => {
        const w = window as unknown as { samples: Sample[]; recording: boolean };
        requestAnimationFrame(() =>
          requestAnimationFrame(() => {
            w.recording = false;
            done(w.samples);
          }),
        );
      }),
  );
}

/** Mounts the notice, lets it settle, removes it and returns every frame. */
async function play(page: Page): Promise<{ frames: Sample[]; full: number }> {
  const flow = page.getByTestId('flow');
  const row = flow.locator('> .grid');
  const toggle = page.getByRole('button', { name: 'Toggle' });
  await record(page);
  await toggle.click();
  await expect(row).toHaveCount(1);
  await row.evaluate((el) =>
    Promise.all(el.getAnimations({ subtree: true }).map((a) => a.finished)),
  );
  const full = await row.evaluate((el) => el.firstElementChild!.getBoundingClientRect().height);
  await toggle.click();
  await expect(row).toHaveCount(0);
  return { frames: await stop(page), full };
}

/** A height the row shows between nothing and its full size. */
const between = (full: number) => (s: Sample) =>
  s !== null && s.height > 0.5 && s.height < full - 0.5;

/** A frame where the notice is part of the way through its fade and rise. */
const moving = (s: Sample) =>
  s !== null &&
  ((s.opacity > 0 && s.opacity < 1) ||
    (s.transform !== 'none' && s.transform !== 'matrix(1, 0, 0, 1, 0, 0)'));

for (const kind of ['alert', 'banner'] as const) {
  test(`the ${kind} with collapse off takes its row in one step and still plays in and out`, async ({
    mount,
    page,
  }) => {
    await mount(NoticeHeightStory, { props: { kind, collapse: false } });
    await styleWithKit(page, 'dark', sources);
    const { frames, full } = await play(page);
    expect(full).toBeGreaterThan(20);

    const shown = frames.filter((s) => s !== null);
    // Every frame the row is on the page it is at its full height.
    expect(frames.filter(between(full)).map((s) => s!.height)).toEqual([]);
    expect(shown.every((s) => Math.abs(s.height - full) < 0.5)).toBe(true);

    // The notice still eases in, and eases out while the row keeps its height.
    const first = frames.findIndex((s) => s !== null);
    let last = frames.length - 1;
    while (last > first && frames[last] === null) last -= 1;
    const settledAt = frames.findIndex((s, i) => i > first && s !== null && !moving(s));
    expect(frames.slice(first, settledAt).some(moving)).toBe(true);
    expect(frames.slice(settledAt, last + 1).some(moving)).toBe(true);

    // The height goes in the frame after the exit, never before it.
    expect(frames[last + 1]).toBeNull();
    expect(frames.slice(last + 1).every((s) => s === null)).toBe(true);
  });

  test(`the ${kind} collapses its row by default`, async ({ mount, page }) => {
    await mount(NoticeHeightStory, { props: { kind } });
    await styleWithKit(page, 'dark', sources);
    const { frames, full } = await play(page);
    expect(frames.filter(between(full)).length).toBeGreaterThan(0);
  });
}
