/**
 * The list toolbar's layout in a browser, at a phone width and from md.
 *
 * jsdom lays nothing out, so where each slot lands, whether the row scrolls
 * the page sideways and which box scrolls a long segmented control are read
 * here, with the kit's styles on the page.
 */
import { test, expect, type Locator, type Page } from '@playwright/experimental-ct-svelte';
import ListToolbarCrowdedStory from './ListToolbarCrowdedStory.svelte';
import ListToolbarRoomyStory from './ListToolbarRoomyStory.svelte';
import ListToolbarStory from './ListToolbarStory.svelte';
import { styleWithKit } from './kit-css.js';

async function box(el: Locator) {
  const b = await el.boundingBox();
  if (b === null) throw new Error('not rendered');
  return { left: b.x, right: b.x + b.width, top: b.y, bottom: b.y + b.height, width: b.width };
}

function parts(page: Page) {
  const bar = page.getByRole('toolbar', { name: 'Filter entries' });
  return {
    bar,
    search: bar.locator('[data-slot="search"]'),
    filters: bar.locator('[data-slot="filters"]'),
    actions: bar.locator('[data-slot="actions"]'),
    status: bar.getByRole('radiogroup', { name: 'Status' }),
  };
}

test.describe('below md', () => {
  test.use({ viewport: { width: 390, height: 800 } });

  test('gives each slot a whole row, in order', async ({ mount, page }) => {
    await mount(ListToolbarStory);
    await styleWithKit(page, 'dark');
    const { bar, search, filters, actions } = parts(page);
    const row = await box(bar);
    const [s, f, a] = [await box(search), await box(filters), await box(actions)];
    for (const slot of [s, f, a]) {
      expect(slot.left).toBeCloseTo(row.left, 0);
      expect(slot.width).toBeCloseTo(row.width, 0);
    }
    expect(s.bottom).toBeLessThanOrEqual(f.top);
    expect(f.bottom).toBeLessThanOrEqual(a.top);
  });

  test('scrolls a long segmented control inside itself and never the page', async ({
    mount,
    page,
  }) => {
    await mount(ListToolbarStory);
    await styleWithKit(page, 'dark');
    const { bar, filters, status } = parts(page);
    const sideways = await page.evaluate(
      () => document.documentElement.scrollWidth - document.documentElement.clientWidth,
    );
    expect(sideways).toBe(0);
    const control = await status.evaluate((el) => ({
      overflow: getComputedStyle(el).overflowX,
      hidden: el.scrollWidth - el.clientWidth,
    }));
    expect(control.overflow).toBe('auto');
    expect(control.hidden).toBeGreaterThan(0);
    expect((await box(status)).right).toBeLessThanOrEqual((await box(bar)).right + 0.5);
    // Only the control that is too wide scrolls, so the search and the other
    // filters stay where they are.
    for (const row of [bar, filters]) {
      expect(await row.evaluate((el) => getComputedStyle(el).overflowX)).toBe('visible');
    }
  });

  test('brings a segment the arrows reach past the edge fully into view', async ({
    mount,
    page,
  }) => {
    await mount(ListToolbarStory);
    await styleWithKit(page, 'dark');
    const { status } = parts(page);
    await status.getByRole('radio', { name: 'Every status' }).focus();
    for (let i = 0; i < 3; i++) await page.keyboard.press('ArrowRight');
    const published = status.getByRole('radio', { name: 'Published' });
    await expect(published).toBeFocused();
    await expect(published).toBeChecked();
    const seen = await published.evaluate((el) => {
      const group = el.closest('[role=radiogroup]') as HTMLElement;
      const g = group.getBoundingClientRect();
      const s = el.getBoundingClientRect();
      return {
        left: s.left - (g.left + group.clientLeft),
        right: g.left + group.clientLeft + group.clientWidth - s.right,
        scrollLeft: group.scrollLeft,
        pageX: window.scrollX,
        pageY: window.scrollY,
      };
    });
    expect(seen.left).toBeGreaterThanOrEqual(-0.5);
    expect(seen.right).toBeGreaterThanOrEqual(-0.5);
    expect(seen.scrollLeft).toBeGreaterThan(0);
    expect(seen.pageX).toBe(0);
    expect(seen.pageY).toBe(0);
  });

  test('leaves the page still when a press lands on a segment half below the fold', async ({
    mount,
    page,
  }) => {
    await mount(ListToolbarStory);
    await styleWithKit(page, 'dark');
    const drafts = parts(page).status.getByRole('radio', { name: 'Drafts only' });
    // Push the toolbar down until the segment's lower half sits below the
    // fold, and leave the page room to scroll further.
    await drafts.evaluate((el) => {
      const b = el.getBoundingClientRect();
      const spacer = document.createElement('div');
      spacer.style.height = `${window.innerHeight - b.height / 2 - b.top}px`;
      document.body.prepend(spacer);
    });
    const before = await page.evaluate(() => [window.scrollX, window.scrollY]);
    expect(
      await page.evaluate(() => document.documentElement.scrollHeight > window.innerHeight),
    ).toBe(true);
    const b = await box(drafts);
    expect(b.bottom).toBeGreaterThan(800);
    await page.mouse.click(b.left + b.width / 2, b.top + 2);
    await expect(drafts).toBeChecked();
    await expect(drafts).toBeFocused();
    expect(await page.evaluate(() => [window.scrollX, window.scrollY])).toEqual(before);
  });

  test("keeps the actions at the bar's trailing edge", async ({ mount, page }) => {
    await mount(ListToolbarStory);
    await styleWithKit(page, 'dark');
    const { bar, actions } = parts(page);
    const apply = await box(actions.getByRole('button', { name: 'Apply' }));
    expect(apply.right).toBeCloseTo((await box(bar)).right, 0);
  });
});

test.describe('from md', () => {
  test.use({ viewport: { width: 1280, height: 800 } });

  test('sets every slot on one row, on its bottom edge', async ({ mount, page }) => {
    await mount(ListToolbarStory);
    await styleWithKit(page, 'dark');
    const { bar, search, filters, actions } = parts(page);
    const row = await box(bar);
    const [s, f, a] = [await box(search), await box(filters), await box(actions)];
    expect(s.left).toBeCloseTo(row.left, 0);
    expect(s.right).toBeLessThan(f.left);
    expect(f.right).toBeLessThan(a.left);
    expect(a.right).toBeCloseTo(row.right, 0);
    expect(f.bottom).toBeCloseTo(s.bottom, 0);
    expect(a.bottom).toBeCloseTo(s.bottom, 0);
  });

  test('pushes the filters to the trailing edge when no actions follow', async ({
    mount,
    page,
  }) => {
    await mount(ListToolbarStory, { props: { actions: false } });
    await styleWithKit(page, 'dark');
    const { bar, filters, actions } = parts(page);
    await expect(actions).toHaveCount(0);
    expect((await box(filters)).right).toBeCloseTo((await box(bar)).right, 0);
  });

  test('shows the whole segmented control with room to spare', async ({ mount, page }) => {
    await mount(ListToolbarStory);
    await styleWithKit(page, 'dark');
    const hidden = await parts(page).status.evaluate((el) => el.scrollWidth - el.clientWidth);
    expect(hidden).toBe(0);
  });
});

test.describe('with filters and actions that fill the row', () => {
  // The search's least width, 20rem.
  const least = 320;

  test.describe('at 1440', () => {
    test.use({ viewport: { width: 1440, height: 800 } });

    test('keeps the search usable and moves the filters below it', async ({ mount, page }) => {
      await mount(ListToolbarCrowdedStory);
      await styleWithKit(page, 'dark');
      const { bar, search, filters, actions } = parts(page);
      const row = await box(bar);
      const [s, f, a] = [await box(search), await box(filters), await box(actions)];
      const field = await box(search.locator(':scope > *').first());
      expect(field.width).toBeGreaterThanOrEqual(least);
      expect(s.left).toBeCloseTo(row.left, 0);
      expect(f.top).toBeGreaterThanOrEqual(s.bottom);
      expect(a.top).toBeGreaterThanOrEqual(f.top);
      expect(a.right).toBeCloseTo(row.right, 0);
    });
  });

  test.describe('at 390', () => {
    test.use({ viewport: { width: 390, height: 800 } });

    test('never scrolls the page sideways', async ({ mount, page }) => {
      await mount(ListToolbarCrowdedStory);
      await styleWithKit(page, 'dark');
      const sideways = await page.evaluate(
        () => document.documentElement.scrollWidth - document.documentElement.clientWidth,
      );
      expect(sideways).toBe(0);
    });
  });
});

test.describe('with room to spare at 1440', () => {
  test.use({ viewport: { width: 1440, height: 800 } });

  // The places a search, one segmented control and two buttons have always
  // taken: the field at its 448px cap, then the filter and the buttons
  // together at the trailing edge.
  test('draws the search at its cap and the rest at the trailing edge', async ({ mount, page }) => {
    await mount(ListToolbarRoomyStory);
    await styleWithKit(page, 'dark');
    const { bar, search, filters, actions } = parts(page);
    const row = await box(bar);
    const field = await box(search.locator(':scope > *').first());
    const [f, a] = [await box(filters), await box(actions)];
    expect(field.left).toBeCloseTo(row.left, 0);
    expect(field.width).toBe(448);
    expect(f.left).toBeCloseTo(956.625, 0);
    expect(a.left).toBeCloseTo(1271.4375, 0);
    expect(a.right).toBeCloseTo(row.right, 0);
    expect(f.top).toBeCloseTo(a.top, 0);
  });
});
