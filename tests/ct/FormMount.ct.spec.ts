/**
 * What one click that mounts a dense form costs, under a 4x CPU slowdown,
 * beside a page that already holds a few thousand styled elements.
 *
 * Long Animation Frames report each frame the click holds up, with the script
 * time it ran and the style and layout a script forced before the frame was
 * ready to draw. A read that forces layout in the middle of a mount lays out
 * the whole page early and again at the frame's end, so the mount forces
 * none. The script time is recorded in the report and not held to a number,
 * because it moves with the machine.
 */

import { test, expect, type Page } from '@playwright/experimental-ct-svelte';
import FormMountStory from './FormMountStory.svelte';
import { styleWithKit } from './kit-css.js';

type Frame = { frame: number; script: number; forced: number };

/** Starts collecting every long frame the page draws. */
function observe(page: Page) {
  return page.evaluate(() => {
    const w = window as unknown as { frames_: PerformanceEntry[] };
    w.frames_ = [];
    new PerformanceObserver((list) => w.frames_.push(...list.getEntries())).observe({
      type: 'long-animation-frame',
    });
  });
}

/** Clicks the toggle and sums the long frames from the click to the form on screen. */
async function mount(page: Page): Promise<Frame> {
  const since = await page.evaluate(() => performance.now());
  await page.getByTestId('toggle').click();
  await expect(page.getByTestId('form')).toBeVisible();
  // A long frame is reported once it ends, so two frames later every frame
  // the click held up has been reported.
  await page.evaluate(
    () => new Promise((done) => requestAnimationFrame(() => requestAnimationFrame(done))),
  );
  return page.evaluate((start) => {
    type Script = { duration: number; forcedStyleAndLayoutDuration: number };
    type Loaf = PerformanceEntry & { scripts: Script[] };
    const w = window as unknown as { frames_: Loaf[] };
    const frames = w.frames_.filter((f) => f.startTime + f.duration >= start);
    const sum = (pick: (s: Script) => number) =>
      frames.reduce((t, f) => t + f.scripts.reduce((u, s) => u + pick(s), 0), 0);
    return {
      frame: Math.max(0, ...frames.map((f) => f.duration)),
      script: sum((s) => s.duration),
      forced: sum((s) => s.forcedStyleAndLayoutDuration),
    };
  }, since);
}

async function unmount(page: Page) {
  await page.getByTestId('toggle').click();
  await expect(page.getByTestId('form')).toHaveCount(0);
}

const median = (xs: number[]) => [...xs].sort((a, b) => a - b)[Math.floor(xs.length / 2)];

test('mounting a dense form forces no style or layout', async ({ mount: mountStory, page }) => {
  test.setTimeout(60_000);
  await mountStory(FormMountStory);
  // The form's classes are not on the page until it opens, so the sources
  // that draw it are read for candidates as well.
  await styleWithKit(page, 'dark', [
    'tests/ct/FormMountStory.svelte',
    'src/lib/components/Checkbox.svelte',
    'src/lib/components/Select.svelte',
    'src/lib/components/SortableList.svelte',
    'src/lib/internal/choice.ts',
    'src/lib/internal/field.ts',
  ]);
  const cdp = await page.context().newCDPSession(page);
  await cdp.send('Emulation.setCPUThrottlingRate', { rate: 4 });
  await observe(page);

  const runs: Frame[] = [];
  for (let i = 0; i < 3; i += 1) {
    runs.push(await mount(page));
    await unmount(page);
  }
  await cdp.send('Emulation.setCPUThrottlingRate', { rate: 1 });

  // A browser reports only frames over 50ms, so a quick later mount reports
  // none and counts as no frame. The first mount parses every template and is
  // always long, so it shows the measurement ran.
  const [first, ...later] = runs;
  const long = later.filter((r) => r.frame > 0);
  const round = (n: number) => Math.round(n * 10) / 10;
  const cost = (r: Frame) => ({
    frame: round(r.frame),
    script: round(r.script),
    forced: round(r.forced),
  });
  const description = JSON.stringify({
    first: cost(first),
    later: long.length
      ? {
          long: `${long.length} of ${later.length}`,
          ...cost({
            frame: median(long.map((r) => r.frame)),
            script: median(long.map((r) => r.script)),
            forced: median(long.map((r) => r.forced)),
          }),
        }
      : { long: `0 of ${later.length}` },
  });
  test.info().annotations.push({ type: 'mount cost in ms, 4x slowdown', description });
  console.log(description);
  expect(first.script).toBeGreaterThan(0);
  expect(runs.map((r) => round(r.forced))).toEqual(runs.map(() => 0));
});
