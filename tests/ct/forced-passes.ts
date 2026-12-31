/**
 * The style and layout passes the browser runs inside one click, read from
 * its own trace, whichever code asked for them.
 */
import type { Page } from '@playwright/test';

interface TraceEvent {
  name: string;
  tid: number;
  ts: number;
  dur?: number;
  args: { data?: { type?: string } };
}

/** The names of the style and layout passes run inside a click at a point of the page. */
export async function forcedByClickAt(page: Page, x: number, y: number): Promise<string[]> {
  const cdp = await page.context().newCDPSession(page);
  const events: TraceEvent[] = [];
  cdp.on('Tracing.dataCollected', ({ value }) => events.push(...(value as never as TraceEvent[])));
  await cdp.send('Tracing.start', {
    transferMode: 'ReportEvents',
    traceConfig: { includedCategories: ['devtools.timeline'] },
  });
  // A press by the mouse, because Playwright's own click reads the page inside
  // the event, and Svelte updates after a scripted click has ended.
  await page.mouse.click(x, y);
  const complete = new Promise((resolve) => cdp.once('Tracing.tracingComplete', resolve));
  await cdp.send('Tracing.end');
  await complete;
  const click = events.find((e) => e.name === 'EventDispatch' && e.args.data?.type === 'click')!;
  return events
    .filter((e) => e.tid === click.tid && e.ts >= click.ts && e.ts < click.ts + click.dur!)
    .map((e) => e.name)
    .filter((n) => n === 'UpdateLayoutTree' || n === 'Layout');
}

/** The same for a click on the named button. */
export async function forcedByClick(page: Page, name: string): Promise<string[]> {
  const box = (await page.getByRole('button', { name, exact: true }).boundingBox())!;
  return forcedByClickAt(page, box.x + box.width / 2, box.y + box.height / 2);
}
