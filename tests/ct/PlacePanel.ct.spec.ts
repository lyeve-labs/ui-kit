/**
 * The panel placement an app uses on a popover of its own, through the
 * package entry point.
 */
import { test, expect, type Page } from '@playwright/experimental-ct-svelte';
import { fileURLToPath } from 'node:url';
import PlacePanelStory from './PlacePanelStory.svelte';
import PlacePanelButtonsStory from './PlacePanelButtonsStory.svelte';
import PlacePanelModalStory from './PlacePanelModalStory.svelte';
import PlacePanelRowsStory from './PlacePanelRowsStory.svelte';
import { styleWithKit } from './kit-css.js';

const SOURCES = [
  './PlacePanelStory.svelte',
  './PlacePanelButtonsStory.svelte',
  './PlacePanelModalStory.svelte',
  './PlacePanelRowsStory.svelte',
  '../../src/lib/components/Calendar.svelte',
  '../../src/lib/components/DatePicker.svelte',
  '../../src/lib/components/Dropdown.svelte',
  '../../src/lib/components/Modal.svelte',
  '../../src/lib/components/Table.svelte',
  '../../src/lib/internal/panel.ts',
].map((p) => fileURLToPath(new URL(p, import.meta.url)));

/** The room inside the clipping column, the window's width, and the anchor's and panel's boxes. */
function measure(page: Page) {
  return page.evaluate(() => {
    const clip = document.getElementById('clip')!;
    const box = clip.getBoundingClientRect();
    const inner = box.left + clip.clientLeft;
    const anchor = document.getElementById('anchor')!.getBoundingClientRect();
    const panel = document.getElementById('panel')!.getBoundingClientRect();
    return {
      roomLeft: inner,
      roomRight: inner + clip.clientWidth,
      window: document.documentElement.clientWidth,
      anchorBottom: anchor.bottom,
      panel: { left: panel.left, right: panel.right, top: panel.top, width: panel.width },
    };
  });
}

async function open(page: Page) {
  await styleWithKit(page, 'light', SOURCES);
  await page.getByRole('button', { name: 'Problems' }).click();
  await expect(page.locator('#panel')).toBeVisible();
}

test.describe('placePanel from the package entry point', () => {
  test('keeps a panel inside a clipping column narrower than the window', async ({
    mount,
    page,
  }) => {
    await page.setViewportSize({ width: 1280, height: 720 });
    await mount(PlacePanelStory);
    await open(page);
    const at = await measure(page);
    // The window has room past the column, so only the column holds it in.
    expect(at.roomRight).toBeLessThan(at.window - 400);
    expect(at.panel.width).toBeGreaterThanOrEqual(380);
    expect(at.panel.left).toBeGreaterThanOrEqual(at.roomLeft);
    expect(at.panel.right).toBeLessThanOrEqual(at.roomRight - 8);
    expect(at.panel.top).toBeGreaterThanOrEqual(at.anchorBottom);
  });

  test('fits the panel again when the window narrows while it is open', async ({ mount, page }) => {
    await page.setViewportSize({ width: 1280, height: 720 });
    await mount(PlacePanelStory);
    await open(page);
    await page.setViewportSize({ width: 320, height: 720 });
    await expect
      .poll(async () => {
        const at = await measure(page);
        return (
          at.panel.left >= at.roomLeft &&
          at.panel.right <= at.roomRight &&
          at.panel.right <= at.window
        );
      })
      .toBe(true);
    const at = await measure(page);
    expect(at.roomRight - at.roomLeft).toBeLessThan(384);
    expect(at.panel.width).toBeLessThanOrEqual(at.roomRight - at.roomLeft);
  });

  test('caps a list of plain button rows to the room in a short window', async ({
    mount,
    page,
  }) => {
    await page.setViewportSize({ width: 844, height: 390 });
    await mount(PlacePanelButtonsStory);
    await open(page);
    const at = await page.evaluate(() => {
      const list = document.getElementById('list')!;
      return {
        window: window.innerHeight,
        panelBottom: document.getElementById('panel')!.getBoundingClientRect().bottom,
        anchorMargin: getComputedStyle(document.getElementById('anchor')!).marginBottom,
        listScrolls: list.scrollHeight > list.clientHeight,
      };
    });
    expect(at.anchorMargin).toBe('0px');
    expect(at.panelBottom).toBeLessThanOrEqual(at.window);
    expect(at.listScrolls).toBe(true);
  });

  test('caps a list of tall rows under a heading when three of them fit below', async ({
    mount,
    page,
  }) => {
    // Rows of 54px under a 32px heading, about 234px below the trigger: four
    // rows do not fit there and three do, so the list scrolls in that room
    // and the trigger takes no margin that would push the page down.
    await page.setViewportSize({ width: 844, height: 390 });
    await mount(PlacePanelButtonsStory, { props: { top: 126, heading: true, row: 54 } });
    const anchorBottom = await page
      .locator('#anchor')
      .evaluate((anchor) => anchor.getBoundingClientRect().bottom);
    expect(anchorBottom).toBeGreaterThan(140);
    expect(anchorBottom).toBeLessThan(160);
    await open(page);
    const at = await page.evaluate(() => {
      const list = document.getElementById('list')!;
      const anchor = document.getElementById('anchor')!;
      return {
        window: window.innerHeight,
        scrolled: window.scrollY,
        panelBottom: document.getElementById('panel')!.getBoundingClientRect().bottom,
        anchorMargin: getComputedStyle(anchor).marginBottom,
        listScrolls: list.scrollHeight > list.clientHeight,
      };
    });
    expect(at.anchorMargin).toBe('0px');
    expect(at.scrolled).toBe(0);
    expect(at.panelBottom).toBeLessThanOrEqual(at.window);
    expect(at.listScrolls).toBe(true);
  });
});

test.describe('the row menus of a list longer than the window', () => {
  for (const [width, height] of [
    [1280, 720],
    [1440, 900],
    [390, 844],
  ]) {
    test(`open whole from every scroll position at ${width} by ${height}`, async ({
      mount,
      page,
    }) => {
      await page.setViewportSize({ width, height });
      // A menu is measured where it ends, not on its way in.
      await page.emulateMedia({ reducedMotion: 'reduce' });
      await mount(PlacePanelRowsStory);
      await styleWithKit(page, 'light', SOURCES);
      const at = await page.evaluate(async () => {
        const region = document.getElementById('region')!;
        const triggers = [...region.querySelectorAll<HTMLElement>('tbody button')];
        const cut: string[] = [];
        const sides = { above: 0, below: 0 };
        for (const top of [0, 90, 200, region.scrollHeight]) {
          region.scrollTop = top;
          const room = region.getBoundingClientRect();
          for (const trigger of triggers) {
            const box = trigger.getBoundingClientRect();
            if (box.top < room.top || box.bottom > room.bottom) continue;
            trigger.click();
            await new Promise((done) => setTimeout(done));
            const menu = region.querySelector('[role="menu"]')!;
            for (const item of menu.querySelectorAll('[role="menuitem"]')) {
              const { top: from, bottom: to } = item.getBoundingClientRect();
              if (from < room.top || to > room.bottom) {
                cut.push(
                  `${trigger.textContent} at ${region.scrollTop}: ${item.textContent?.trim()}`,
                );
              }
            }
            sides[menu.getBoundingClientRect().top > box.top ? 'below' : 'above']++;
            trigger.click();
            await new Promise((done) => setTimeout(done));
          }
        }
        return { cut, sides, longer: region.scrollHeight - region.clientHeight };
      });
      expect(at.longer).toBeGreaterThan(200);
      expect(at.sides.above).toBeGreaterThan(0);
      expect(at.sides.below).toBeGreaterThan(0);
      expect(at.cut).toEqual([]);
    });
  }

  test('scroll the region to a menu opened from a row with no room on either side', async ({
    mount,
    page,
  }) => {
    await page.setViewportSize({ width: 1280, height: 720 });
    await page.emulateMedia({ reducedMotion: 'reduce' });
    await mount(PlacePanelRowsStory, { props: { count: 5, around: 900 } });
    await styleWithKit(page, 'light', SOURCES);
    const at = await page.evaluate(async () => {
      const frame = () => new Promise((done) => requestAnimationFrame(done));
      const region = document.getElementById('region')!;
      const trigger = region.querySelector<HTMLElement>('tbody button')!;
      const bottom = region.getBoundingClientRect().bottom;
      region.scrollTop += trigger.getBoundingClientRect().bottom - (bottom - 80);
      await frame();
      trigger.click();
      await frame();
      const items = [...region.querySelectorAll('[role="menuitem"]')];
      return { bottom, items: items.map((item) => item.getBoundingClientRect().bottom) };
    });
    expect(at.items).toHaveLength(3);
    for (const item of at.items) expect(item).toBeLessThanOrEqual(at.bottom);
  });

  test('stay with their row while the reader scrolls it to the edge', async ({ mount, page }) => {
    await page.setViewportSize({ width: 1280, height: 720 });
    await mount(PlacePanelRowsStory, { props: { count: 5, around: 900 } });
    await styleWithKit(page, 'light', SOURCES);
    const at = await page.evaluate(async () => {
      const frame = () => new Promise((done) => requestAnimationFrame(done));
      const region = document.getElementById('region')!;
      const trigger = region.querySelector<HTMLElement>('tbody button')!;
      region.scrollTop = 600;
      await frame();
      trigger.click();
      await frame();
      const height = region.scrollHeight;
      const moved: string[] = [];
      for (let top = 580; top > 200; top -= 20) {
        region.scrollTop = top;
        await frame();
        await frame();
        if (region.scrollTop !== top || region.scrollHeight > height) {
          moved.push(`${top}: ${region.scrollTop}, ${region.scrollHeight - height} taller`);
        }
      }
      return {
        moved,
        open: region.querySelector('[role="menu"]') !== null,
        left: trigger.getBoundingClientRect().top - region.getBoundingClientRect().bottom,
      };
    });
    expect(at.open).toBe(true);
    // The row went past the region's bottom edge, so it crossed it.
    expect(at.left).toBeGreaterThan(0);
    expect(at.moved).toEqual([]);
  });
});

test('a calendar in a short dialog leaves the page behind it where it was', async ({
  mount,
  page,
}) => {
  // Short enough that the calendar ends below the window even once the dialog has scrolled.
  await page.setViewportSize({ width: 667, height: 300 });
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await mount(PlacePanelModalStory);
  await styleWithKit(page, 'light', SOURCES);
  // Without the styles the dialog stood in the page, and its focus scrolled there.
  await page.evaluate(() => window.scrollTo(0, 100));
  await page.locator('#when').click();
  await expect(page.getByText('November 2026')).toBeVisible();
  const at = await page.evaluate(() => ({
    page: window.scrollY,
    longer: document.documentElement.scrollHeight - window.innerHeight,
    body: document.querySelector('[role="dialog"] .overflow-y-auto')!.scrollTop,
  }));
  expect(at.longer).toBeGreaterThan(1000);
  // The dialog's own body scrolled to the calendar.
  expect(at.body).toBeGreaterThan(0);
  expect(at.page).toBe(100);
});
