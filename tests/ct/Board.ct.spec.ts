/**
 * Board in a real browser: a mouse drag between columns, a drop in an empty
 * one, a refused drop, Escape, a finger, the scroll at the board's edge, the
 * keys, and the widths a page is read at.
 */

import { test, expect, type Locator, type Page } from '@playwright/experimental-ct-svelte';
import { TOUCH_HOLD_MS } from '../../src/lib/internal/reorder.js';
import BoardStory from './BoardStory.svelte';
import { tabTo } from './keys.js';
import { styleWithKit } from './kit-css.js';

const SOURCES = [
  'src/lib/components/Board.svelte',
  'src/lib/components/Alert.svelte',
  'src/lib/components/Button.svelte',
  'src/lib/components/Dropdown.svelte',
  'src/lib/internal/panel.ts',
];

const ORDER =
  'Draft: Spring sale, Trail shoes, Opening hours | In review: Winter coats, Returns policy | Published:';

async function boxOf(target: Locator) {
  const box = await target.boundingBox();
  if (!box) throw new Error('the target has no box');
  return box;
}

/** A card's handle, and not the one of its copy still fading out of the column it left. */
const handle = (story: Locator, name: string) =>
  story.locator('li:not([inert])').getByRole('button', { name: `Move ${name}`, exact: true });
const column = (story: Locator, name: string) =>
  story.getByRole('group', { name: new RegExp(`^${name}, [\\d,]+ cards?$`) });
const said = (story: Locator) => story.locator('[aria-live="polite"]');
const lifted = (story: Locator) => story.locator('li > .fixed');

async function middle(target: Locator) {
  const box = await boxOf(target);
  return { x: box.x + box.width / 2, y: box.y + box.height / 2 };
}

/** Presses a handle with the mouse and moves past the slop, so the card lifts. */
async function liftWithMouse(page: Page, story: Locator, name: string) {
  const { x, y } = await middle(handle(story, name));
  await page.mouse.move(x, y);
  await page.mouse.down();
  await page.mouse.move(x + 8, y, { steps: 2 });
}

/** Whether the page itself can be scrolled sideways. */
const sideways = (page: Page) =>
  page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth);

test.describe('Board by pointer', () => {
  test('drops a card between two cards of another column', async ({ mount, page }) => {
    const story = await mount(BoardStory, { props: {} });
    await styleWithKit(page, 'dark', SOURCES);
    await liftWithMouse(page, story, 'Spring sale');
    const below = column(story, 'In review').locator('li').nth(1);
    const box = await boxOf(below);
    await page.mouse.move(box.x + 40, box.y + 4, { steps: 6 });
    await expect(below).toHaveClass(/before:bg-brand/);
    // The card is under the pointer, over the other column and not cut by its own.
    expect((await boxOf(lifted(story))).x).toBeGreaterThan(box.x);
    await page.mouse.up();
    await expect(story.getByTestId('order')).toHaveText(
      'Draft: Trail shoes, Opening hours | In review: Winter coats, Spring sale, Returns policy | Published:',
    );
    await expect(story.getByTestId('asked')).toHaveText('Spring sale: draft to in-review at 1');
    await expect(said(story)).toHaveText('Spring sale moved to position 2 of 3 in In review.');
    await expect(lifted(story)).toHaveCount(0);
  });

  test('drops a card in an empty column', async ({ mount, page }) => {
    const story = await mount(BoardStory, { props: {} });
    await styleWithKit(page, 'dark', SOURCES);
    await liftWithMouse(page, story, 'Trail shoes');
    const { x, y } = await middle(column(story, 'Published'));
    await page.mouse.move(x, y, { steps: 6 });
    await expect(column(story, 'Published').locator('ul')).toHaveClass(/before:bg-brand/);
    await page.mouse.up();
    await expect(story.getByTestId('order')).toHaveText(/Published: Trail shoes$/);
  });

  test('reorders a card within its column', async ({ mount, page }) => {
    const story = await mount(BoardStory, { props: {} });
    await styleWithKit(page, 'dark', SOURCES);
    await liftWithMouse(page, story, 'Spring sale');
    const last = await boxOf(column(story, 'Draft').locator('li').nth(2));
    await page.mouse.move(last.x + 30, last.y + last.height - 4, { steps: 6 });
    await page.mouse.up();
    await expect(story.getByTestId('order')).toHaveText(
      /^Draft: Trail shoes, Opening hours, Spring sale \|/,
    );
  });

  test('puts a card back when it is dropped on a column that does not take it', async ({
    mount,
    page,
  }) => {
    const story = await mount(BoardStory, { props: { oneWay: true } });
    await styleWithKit(page, 'dark', SOURCES);
    const home = await boxOf(column(story, 'Draft').locator('li').first());
    await liftWithMouse(page, story, 'Spring sale');
    const review = await middle(column(story, 'In review'));
    await page.mouse.move(review.x, review.y, { steps: 6 });
    await expect(column(story, 'In review')).not.toHaveClass(/border-line-strong/);
    await page.mouse.up();
    await expect(lifted(story)).toHaveCount(0);
    expect(await boxOf(column(story, 'Draft').locator('li > div').first())).toMatchObject({
      x: home.x,
      y: home.y,
    });
    await expect(story.getByTestId('asked')).toHaveText('');
    await liftWithMouse(page, story, 'Spring sale');
    const live = await middle(column(story, 'Published'));
    await page.mouse.move(live.x, live.y, { steps: 6 });
    await page.mouse.up();
    await expect(story.getByTestId('order')).toHaveText(/Published: Spring sale$/);
  });

  test("chooses the column alone when the order is not the reader's", async ({ mount, page }) => {
    const story = await mount(BoardStory, { props: { reorder: false } });
    await styleWithKit(page, 'dark', SOURCES);
    await liftWithMouse(page, story, 'Spring sale');
    const last = await boxOf(column(story, 'Draft').locator('li').nth(2));
    await page.mouse.move(last.x + 30, last.y + last.height - 4, { steps: 6 });
    await expect(
      story.locator('[class*="before:bg-brand"], [class*="after:bg-brand"]'),
    ).toHaveCount(0);
    const below = await boxOf(column(story, 'In review').locator('li').nth(1));
    await page.mouse.move(below.x + 40, below.y + below.height - 4, { steps: 6 });
    await expect(column(story, 'In review')).toHaveClass(/border-brand/);
    await expect(
      story.locator('[class*="before:bg-brand"], [class*="after:bg-brand"]'),
    ).toHaveCount(0);
    await page.mouse.up();
    await expect(story.getByTestId('asked')).toHaveText('Spring sale: draft to in-review at 0');
    await expect(said(story)).toHaveText('Spring sale moved to In review.');
  });

  test('does not lift a card that has nowhere to go', async ({ mount, page }) => {
    const story = await mount(BoardStory, { props: { oneWay: true, reorder: false } });
    await styleWithKit(page, 'dark', SOURCES);
    await liftWithMouse(page, story, 'Winter coats');
    await expect(lifted(story)).toHaveCount(0);
    await page.mouse.up();
  });

  test('puts a refused card back and says why', async ({ mount, page }) => {
    const refuse = 'Only an editor can start a review.';
    const story = await mount(BoardStory, { props: { refuse, wait: true } });
    await styleWithKit(page, 'dark', SOURCES);
    await liftWithMouse(page, story, 'Spring sale');
    const { x, y } = await middle(column(story, 'In review'));
    await page.mouse.move(x, y, { steps: 6 });
    await page.mouse.up();
    // Drawn in its new place while it waits, with nothing said yet.
    await expect(column(story, 'In review').locator('li')).toHaveCount(3);
    await expect(handle(story, 'Spring sale')).toHaveAttribute('aria-busy', 'true');
    await expect(said(story)).toHaveText('');
    await story.getByRole('button', { name: 'Answer' }).click();
    await expect(story.getByRole('alert')).toContainText(refuse);
    await expect(column(story, 'Draft').locator('li').first()).toContainText('Spring sale');
    await expect(column(story, 'In review').locator('li')).toHaveCount(2);
    await expect(said(story)).toHaveText('Spring sale is back at position 1 of 3 in Draft.');
    await expect(story.getByTestId('order')).toHaveText(ORDER);
  });

  test('puts a lifted card back on Escape and asks for nothing', async ({ mount, page }) => {
    const story = await mount(BoardStory, { props: {} });
    await styleWithKit(page, 'dark', SOURCES);
    const home = await boxOf(column(story, 'Draft').locator('li').first());
    await liftWithMouse(page, story, 'Spring sale');
    const { x, y } = await middle(column(story, 'Published'));
    await page.mouse.move(x, y, { steps: 6 });
    await page.keyboard.press('Escape');
    await expect(lifted(story)).toHaveCount(0);
    await page.mouse.up();
    expect(await boxOf(column(story, 'Draft').locator('li > div').first())).toMatchObject({
      x: home.x,
      y: home.y,
    });
    await expect(story.getByTestId('asked')).toHaveText('');
    await expect(story.getByRole('menu')).toHaveCount(0);
  });

  test('scrolls the board sideways while a card is held at its edge, and not the page', async ({
    mount,
    page,
  }) => {
    await page.setViewportSize({ width: 390, height: 800 });
    const story = await mount(BoardStory, { props: { columnCount: 6 } });
    await styleWithKit(page, 'dark', SOURCES);
    const board = story.getByRole('group', { name: 'Pages by status' });
    await liftWithMouse(page, story, 'Spring sale');
    const { y } = await middle(column(story, 'Draft'));
    await page.mouse.move(385, y, { steps: 6 });
    await expect
      .poll(() => board.evaluate((el) => el.scrollWidth - el.clientWidth - el.scrollLeft))
      .toBeLessThan(1);
    expect(await sideways(page)).toBeLessThanOrEqual(0);
    await page.mouse.up();
    await expect(story.getByTestId('order')).toHaveText(/Canceled: Spring sale$/);
  });

  test('scrolls a tall column while a card is held at its foot', async ({ mount, page }) => {
    const story = await mount(BoardStory, { props: { count: 40, height: 420 } });
    await styleWithKit(page, 'dark', SOURCES);
    const list = column(story, 'Draft').locator('ul');
    const box = await boxOf(list);
    expect(box.y + box.height).toBeLessThanOrEqual(421);
    await liftWithMouse(page, story, 'Winter coats');
    await page.mouse.move(box.x + 60, box.y + box.height - 6, { steps: 6 });
    await expect.poll(() => list.evaluate((el) => el.scrollTop)).toBeGreaterThan(200);
    await page.mouse.up();
    await expect(story.getByTestId('asked')).toHaveText(
      /^Winter coats: in-review to draft at \d+$/,
    );
  });
});

test.describe('Board by keys', () => {
  test('carries the focused card across, along and back', async ({ mount, page }) => {
    const story = await mount(BoardStory, { props: {} });
    await styleWithKit(page, 'dark', SOURCES);
    await tabTo(page, handle(story, 'Trail shoes'));
    await page.keyboard.press('Alt+ArrowRight');
    await expect(said(story)).toHaveText('Trail shoes moved to position 2 of 3 in In review.');
    await expect(handle(story, 'Trail shoes')).toBeFocused();
    await page.keyboard.press('Alt+ArrowUp');
    await expect(said(story)).toHaveText('Trail shoes moved to position 1 of 3 in In review.');
    await expect(handle(story, 'Trail shoes')).toBeFocused();
    await page.keyboard.press('Alt+ArrowLeft');
    await expect(said(story)).toHaveText('Trail shoes moved to position 1 of 3 in Draft.');
    await expect(handle(story, 'Trail shoes')).toBeFocused();
    await expect(story.getByRole('menu')).toHaveCount(0);
  });

  for (const by of ['menu', 'keys']) {
    test(`keeps the focus on a card moved by ${by} through the page's reload`, async ({
      mount,
      page,
    }) => {
      const story = await mount(BoardStory, { props: { reload: true } });
      await styleWithKit(page, 'dark', SOURCES);
      await tabTo(page, handle(story, 'Trail shoes'));
      if (by === 'keys') {
        await page.keyboard.press('Alt+ArrowRight');
      } else {
        await page.keyboard.press('Enter');
        await expect(story.getByRole('menuitem', { name: 'Move up' })).toBeFocused();
        for (let i = 0; i < 2; i++) await page.keyboard.press('ArrowDown');
        await page.keyboard.press('Enter');
      }
      await expect(said(story)).toHaveText('Trail shoes moved to position 3 of 3 in In review.');
      await expect(handle(story, 'Trail shoes')).toBeFocused();
    });
  }

  test('moves the card whose link holds the focus', async ({ mount, page }) => {
    const story = await mount(BoardStory, { props: {} });
    await styleWithKit(page, 'dark', SOURCES);
    await tabTo(page, story.getByRole('link', { name: 'Spring sale' }));
    await page.keyboard.press('Alt+ArrowDown');
    await expect(story.getByTestId('order')).toHaveText(/^Draft: Trail shoes, Spring sale/);
    await expect(story.getByRole('link', { name: 'Spring sale' })).toBeFocused();
  });

  test('brings a card moved off screen into view, and not the page sideways', async ({
    mount,
    page,
  }) => {
    await page.setViewportSize({ width: 320, height: 800 });
    const story = await mount(BoardStory, { props: {} });
    await styleWithKit(page, 'light', SOURCES);
    await tabTo(page, handle(story, 'Spring sale'));
    await page.keyboard.press('Alt+ArrowRight');
    await expect(handle(story, 'Spring sale')).toBeFocused();
    await expect(handle(story, 'Spring sale')).toBeInViewport({ ratio: 1 });
    expect(await sideways(page)).toBeLessThanOrEqual(0);
  });

  test(
    'moves a card out of a column of 500 within 100 ms',
    { tag: '@timing' },
    async ({ mount, page }) => {
      test.setTimeout(60_000);
      const story = await mount(BoardStory, { props: { count: 500, wait: true } });
      const answer = story.getByRole('button', { name: 'Answer' });
      const order = story.getByTestId('order');
      const start = await order.textContent();
      // One move is one sample, and a host that stalls the page once stretches
      // it past any budget. The card goes across and back nine times, the
      // first move warms up the code a move runs and is not counted, and the
      // budget holds the median of the other eight.
      const times: number[] = [];
      for (let i = 0; i < 9; i++) {
        await handle(story, 'Spring sale').focus();
        const ms = await page.evaluate(async () => {
          const target = document.querySelectorAll('[data-board-column] ul')[1];
          const moved = new Promise<void>((resolve) => {
            new MutationObserver(() => resolve()).observe(target, { childList: true });
          });
          const start = performance.now();
          document.activeElement!.dispatchEvent(
            new KeyboardEvent('keydown', { key: 'ArrowRight', altKey: true, bubbles: true }),
          );
          await moved;
          return performance.now() - start;
        });
        if (i > 0) times.push(ms);
        await answer.click();
        await expect(order).toContainText('In review: Spring sale');
        await handle(story, 'Spring sale').focus();
        await page.keyboard.press('Alt+ArrowLeft');
        await answer.click();
        await expect(order).toHaveText(start!);
      }
      const sorted = times.slice().sort((a, b) => a - b);
      const median = (sorted[3] + sorted[4]) / 2;
      test.info().annotations.push({
        type: 'move-ms',
        description: `median ${median.toFixed(1)}, max ${sorted[7].toFixed(1)}`,
      });
      expect(median).toBeLessThanOrEqual(100);
    },
  );
});

test.describe('Board by touch', () => {
  test.use({ hasTouch: true });

  test('lifts a card once a finger rests on its handle, and drops it across', async ({
    mount,
    page,
  }) => {
    await page.clock.install({ time: 0 });
    const story = await mount(BoardStory, { props: {} });
    await styleWithKit(page, 'dark', SOURCES);
    const cdp = await page.context().newCDPSession(page);
    const touch = (type: 'touchStart' | 'touchMove' | 'touchEnd', at?: { x: number; y: number }) =>
      cdp.send('Input.dispatchTouchEvent', { type, touchPoints: at ? [at] : [] });
    // The clock stands still from the moment the finger lands, so only runFor
    // moves it. Without the pause it runs with the real clock, and on a busy host
    // the hold ended before the check made 50 ms short of it.
    await page.clock.pauseAt(60_000);
    await touch('touchStart', await middle(handle(story, 'Spring sale')));
    await page.clock.runFor(TOUCH_HOLD_MS - 50);
    await expect(lifted(story)).toHaveCount(0);
    await page.clock.runFor(50);
    await expect(lifted(story)).toHaveCount(1);
    await touch('touchMove', await middle(column(story, 'Published')));
    await touch('touchEnd');
    await expect(story.getByTestId('order')).toHaveText(/Published: Spring sale$/);
    await expect(story.getByRole('menu')).toHaveCount(0);
  });
});

test('Board scrolls inside a flex row rather than widening it', async ({ mount, page }) => {
  await page.setViewportSize({ width: 320, height: 800 });
  const story = await mount(BoardStory, { props: { row: true } });
  await styleWithKit(page, 'dark', SOURCES);
  const board = story.getByRole('group', { name: 'Pages by status' });
  expect((await boxOf(board)).width).toBeLessThanOrEqual(320);
  expect(await board.evaluate((el) => el.scrollWidth - el.clientWidth)).toBeGreaterThan(0);
  expect(await sideways(page)).toBeLessThanOrEqual(0);
});

test('Board loads more until a column holds its count, and the focus goes on', async ({
  mount,
  page,
}) => {
  const story = await mount(BoardStory, { props: { total: 30 } });
  await styleWithKit(page, 'dark', SOURCES);
  const more = story.getByRole('button', { name: 'Load more in Draft' });
  await tabTo(page, more);
  await page.keyboard.press('Enter');
  await expect(said(story)).toHaveText('20 more loaded in Draft.');
  await expect(more).toBeFocused();
  await page.keyboard.press('Enter');
  await expect(said(story)).toHaveText('7 more loaded in Draft.');
  await expect(more).toHaveCount(0);
  await expect(handle(story, 'Entry 24')).toBeFocused();
});
