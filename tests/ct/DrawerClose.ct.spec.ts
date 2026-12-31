/**
 * A style or layout read in the click that closes a drawer makes the browser
 * restyle the whole panel, or lay out the whole page, before the click ends.
 * The browser's own trace shows each one, whichever code asked for it.
 */
import { test, expect } from '@playwright/experimental-ct-svelte';
import type { Page } from '@playwright/test';
import { fileURLToPath } from 'node:url';
import DrawerCloseStory from './DrawerCloseStory.svelte';
import { styleWithKit } from './kit-css.js';

const SOURCES = ['Alert', 'Button', 'Drawer', 'Input'].map((name) =>
  fileURLToPath(new URL(`../../src/lib/components/${name}.svelte`, import.meta.url)),
);

interface TraceEvent {
  name: string;
  tid: number;
  ts: number;
  dur?: number;
  args: { data?: { type?: string } };
}

/** The names of the style and layout passes run inside a click on the named button. */
async function forcedByClick(page: Page, name: string): Promise<string[]> {
  const box = (await page.getByRole('button', { name, exact: true }).boundingBox())!;
  const cdp = await page.context().newCDPSession(page);
  const events: TraceEvent[] = [];
  cdp.on('Tracing.dataCollected', ({ value }) => events.push(...(value as never as TraceEvent[])));
  await cdp.send('Tracing.start', {
    transferMode: 'ReportEvents',
    traceConfig: { includedCategories: ['devtools.timeline'] },
  });
  // A press by the mouse, because Playwright's own click reads the page inside
  // the event, and Svelte updates after a scripted click has ended.
  await page.mouse.click(box.x + box.width / 2, box.y + box.height / 2);
  const complete = new Promise((resolve) => cdp.once('Tracing.tracingComplete', resolve));
  await cdp.send('Tracing.end');
  await complete;
  const click = events.find((e) => e.name === 'EventDispatch' && e.args.data?.type === 'click')!;
  return events
    .filter((e) => e.tid === click.tid && e.ts >= click.ts && e.ts < click.ts + click.dur!)
    .map((e) => e.name)
    .filter((n) => n === 'UpdateLayoutTree' || n === 'Layout');
}

test.beforeEach(async ({ mount, page }) => {
  await mount(DrawerCloseStory, {});
  await styleWithKit(page, 'dark', SOURCES);
  await page.getByRole('button', { name: 'Open' }).click();
  await expect(page.getByRole('dialog')).toBeVisible();
  await page.evaluate(() => Promise.all(document.getAnimations().map((a) => a.finished)));
});

test('closing a drawer restyles nothing inside the click', async ({ page }) => {
  expect(await forcedByClick(page, 'Cancel')).toEqual([]);
  await expect(page.getByRole('dialog')).toHaveCount(0);
});

test('a notice that arrives as a drawer closes lays out nothing inside the click', async ({
  page,
}) => {
  // The notice reads the space around it once, which takes style alone.
  expect(await forcedByClick(page, 'Save')).not.toContain('Layout');
  await expect(page.getByText('Saved.')).toBeVisible();
});
