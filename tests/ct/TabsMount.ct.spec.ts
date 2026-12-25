/**
 * What mounting a tab strip costs the click that opens it. An effect runs
 * after the new DOM is inserted and before the browser paints, so a box or a
 * size read there lays out the whole page inside the click. Beside a large
 * panel that pass is most of a frame. The Long Animation Frames API reports
 * the style and layout a script forced, and the CPU runs four times slower,
 * as a modest laptop does, so the click is long enough to be reported.
 */

import { fileURLToPath } from 'node:url';
import { test, expect, type Page } from '@playwright/experimental-ct-svelte';
import TabsMountStory from './TabsMountStory.svelte';
import { styleWithKit } from './kit-css.js';

const SOURCES = [
  '../../src/lib/components/Tabs.svelte',
  '../../src/lib/internal/ScrollFades.svelte',
  './TabsMountStory.svelte',
].map((path) => fileURLToPath(new URL(path, import.meta.url)));

type Line = { left: number; right: number; bottom: number; bar: boolean; moving: boolean };
type Frame = { tab: { left: number; right: number; bottom: number }; line: Line | null };
type Probe = {
  clickAt: number;
  frames: Frame[];
  long: { startTime: number; duration: number; forced: number; resize: number }[];
};

/**
 * Arms the page before the click: a long frame observer, and a read of where
 * the underline is drawn in each of the first two frames after the click. A
 * task queued from a frame's animation callback runs after that frame is
 * painted, so what it reads is what the frame showed.
 *
 * The style and layout forced inside the click, where a read lays out the
 * whole page, is kept apart from what the resize callbacks force once the
 * page is laid out.
 */
function arm(page: Page) {
  return page.evaluate(() => {
    const probe: Probe = { clickAt: 0, frames: [], long: [] };
    (window as unknown as { probe: Probe }).probe = probe;
    new PerformanceObserver((list) => {
      for (const e of list.getEntries() as unknown as {
        startTime: number;
        duration: number;
        scripts: { forcedStyleAndLayoutDuration: number; invoker: string }[];
      }[]) {
        const sum = (resize: boolean) =>
          e.scripts
            .filter((s) => (s.invoker === 'ResizeObserverCallback') === resize)
            .reduce((total, s) => total + s.forcedStyleAndLayoutDuration, 0);
        probe.long.push({
          startTime: e.startTime,
          duration: e.duration,
          forced: sum(false),
          resize: sum(true),
        });
      }
    }).observe({ type: 'long-animation-frame', buffered: false });

    // The API names a script only past 5 ms, and a resize callback under that
    // goes unreported with whatever it forced. A busy host carried the same
    // callback past 5 ms, so the same tree passed on a quiet host and failed
    // on a busy one. Each callback spends 6 ms, and every one is reported.
    const Observer = window.ResizeObserver;
    window.ResizeObserver = class extends Observer {
      constructor(callback: ResizeObserverCallback) {
        super((entries, observer) => {
          const start = performance.now();
          callback(entries, observer);
          while (performance.now() < start + 6);
        });
      }
    };

    const read = (): Frame => {
      const list = document.querySelector('[role="tablist"]')!;
      const tab = list.querySelector<HTMLElement>('[aria-selected="true"]')!;
      const t = tab.getBoundingClientRect();
      const bar = list.querySelector<HTMLElement>(':scope > [aria-hidden="true"] > span');
      let line: Line | null = null;
      if (bar) {
        const b = bar.getBoundingClientRect();
        const moving = bar.getAnimations().length > 0;
        line = { left: b.left, right: b.right, bottom: b.bottom, bar: true, moving };
      } else if (getComputedStyle(tab, '::after').content !== 'none') {
        line = { left: t.left, right: t.right, bottom: t.bottom, bar: false, moving: false };
      }
      return { tab: { left: t.left, right: t.right, bottom: t.bottom }, line };
    };
    const afterPaint = (frames: number) => {
      const step = (n: number) =>
        requestAnimationFrame(() => {
          if (n > 1) step(n - 1);
          else setTimeout(() => probe.frames.push(read()));
        });
      step(frames);
    };
    document.querySelector('[data-testid="open"]')!.addEventListener(
      'click',
      () => {
        probe.clickAt = performance.now();
        // The API reports a frame only past 50 ms. A strip that reads nothing
        // can leave the click under that, and an unreported frame says
        // nothing, so the click spends a fixed 60 ms of script first.
        while (performance.now() < probe.clickAt + 60);
        afterPaint(1);
        afterPaint(2);
      },
      { capture: true },
    );
  });
}

/** Opens the panel under a 4x slower CPU and returns what the probe saw. */
async function open(page: Page) {
  await styleWithKit(page, 'dark', SOURCES);
  await page.evaluate(() => document.fonts.ready);
  await arm(page);
  const cdp = await page.context().newCDPSession(page);
  await cdp.send('Emulation.setCPUThrottlingRate', { rate: 4 });
  try {
    await page.getByTestId('open').click();
    await expect
      .poll(() => page.evaluate(() => (window as unknown as { probe: Probe }).probe.frames.length))
      .toBe(2);
    // A long frame is reported once it has been painted, in a later task.
    await page.waitForTimeout(200);
  } finally {
    await cdp.send('Emulation.setCPUThrottlingRate', { rate: 1 });
  }
  const probe = await page.evaluate(() => (window as unknown as { probe: Probe }).probe);
  const click = probe.long.find(
    (e) => e.startTime <= probe.clickAt && probe.clickAt < e.startTime + e.duration,
  );
  // An absent entry would read as no forced layout at all.
  expect(click, 'the click ran in a long animation frame').toBeDefined();
  return { probe, click: click! };
}

test(
  'the measurement sees a box read beside the strip',
  { tag: '@timing' },
  async ({ mount, page }) => {
    // The control: one read of the panel's box from an effect, the shape the
    // strip's own reads had, has to show as forced style and layout.
    await mount(TabsMountStory, { props: { probe: true } });
    const { click } = await open(page);
    test.info().annotations.push({
      type: 'forced style and layout with a box read',
      description: `${click.forced.toFixed(1)} ms of a ${click.duration.toFixed(0)} ms frame`,
    });
    expect(click.forced).toBeGreaterThan(5);
  },
);

for (const [name, width] of [
  ['that fits', 640],
  ['that scrolls', 200],
] as const) {
  test(
    `mounting a strip ${name} forces no style or layout`,
    { tag: '@timing' },
    async ({ mount, page }) => {
      await mount(TabsMountStory, { props: { width } });
      const { click } = await open(page);
      test.info().annotations.push({
        type: 'forced style and layout',
        description: `${click.forced.toFixed(1)} ms in the click and ${click.resize.toFixed(1)} ms after layout, of a ${click.duration.toFixed(0)} ms frame`,
      });
      expect(click.forced).toBeLessThan(1);
      // A strip that scrolls turns its fades on from the first resize callback,
      // so the read in the strip's own callback restyles them first, 0 or 1 ms
      // here. A read that lays out the page cost the control above over 60 ms.
      expect(click.resize).toBeLessThan(5);
    },
  );
}

test('the underline is under the chosen tab in the first frame, and stays', async ({
  mount,
  page,
}) => {
  await mount(TabsMountStory);
  const { probe } = await open(page);
  const [first, second] = probe.frames;
  for (const frame of [first, second]) {
    expect(frame.line, 'a line is drawn').not.toBeNull();
    expect(frame.line!.moving).toBe(false);
    expect(Math.abs(frame.line!.left - frame.tab.left)).toBeLessThanOrEqual(0.5);
    expect(Math.abs(frame.line!.right - frame.tab.right)).toBeLessThanOrEqual(0.5);
    expect(Math.abs(frame.line!.bottom - frame.tab.bottom)).toBeLessThanOrEqual(0.5);
  }
  // Nothing jumps between the first frame and the next.
  expect(second.line).toEqual({ ...first.line!, bar: second.line!.bar });

  // The pixels: the row under the chosen tab is the accent, the row under
  // the tab beside it is the page.
  const tabs = page.getByRole('tab');
  const color = async (index: number) => {
    const b = (await tabs.nth(index).boundingBox())!;
    const png = await page.screenshot({
      clip: { x: b.x + b.width / 2 - 1, y: b.y + b.height - 2, width: 2, height: 2 },
    });
    return page.evaluate(async (src) => {
      const img = new Image();
      img.src = 'data:image/png;base64,' + src;
      await img.decode();
      const c = document.createElement('canvas');
      c.width = img.width;
      c.height = img.height;
      const ctx = c.getContext('2d')!;
      ctx.drawImage(img, 0, 0);
      const d = ctx.getImageData(0, 0, c.width, c.height).data;
      return [d[0], d[1], d[2]];
    }, png.toString('base64'));
  };
  const chosen = await color(1);
  const beside = await color(0);
  const distance = Math.hypot(...chosen.map((v, i) => v - beside[i]));
  expect(distance).toBeGreaterThan(60);
  await page
    .locator('[role="tablist"]')
    .screenshot({ path: test.info().outputPath('first-frame.png') });
});
