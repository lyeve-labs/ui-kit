/**
 * The sidebar moving between the column, the rail and the shut state, and the
 * header bar put away and shown again.
 *
 * A width or a row that travels lays out the whole page column again on every
 * frame. Each box takes its new size in one frame, and what it holds plays in
 * on transform and opacity. jsdom lays nothing out and plays nothing, so only
 * a browser can say that no width moves and which entrance plays.
 */

import { fileURLToPath } from 'node:url';
import { test, expect, type Page } from '@playwright/experimental-ct-svelte';
import AppShellTravelStory from './AppShellTravelStory.svelte';
import { styleWithKit } from './kit-css.js';
import { pauseOnStart, playing } from './motion.js';

const SOURCES = ['AppShell', 'SidebarNav'].map((name) =>
  fileURLToPath(new URL(`../../src/lib/components/${name}.svelte`, import.meta.url)),
);
// The header's classes are written in the shared layout module, which a page
// styled before the mount has to read for them.
const BEFORE_MOUNT = ['./AppShellTravelStory.svelte', '../../src/lib/internal/layout.ts'].map(
  (path) => fileURLToPath(new URL(path, import.meta.url)),
);
type Seen = { box: 'column' | 'layer' | 'aside' };

/** Collects every width transition the sidebar's boxes start from here on. */
function watch(page: Page) {
  return page.evaluate(() => {
    const seen: Seen[] = [];
    (window as unknown as { seen: Seen[] }).seen = seen;
    const aside = document.querySelector<HTMLElement>('[data-testid="app-sidebar"]')!;
    const boxes = {
      aside,
      layer: aside.parentElement!,
      column: aside.parentElement!.parentElement!,
    };
    document.addEventListener('transitionrun', (e) => {
      const box = (Object.keys(boxes) as (keyof typeof boxes)[]).find((k) => boxes[k] === e.target);
      if (box && (e as TransitionEvent).propertyName === 'width') seen.push({ box });
    });
  });
}

const seen = (page: Page) =>
  page.evaluate(() => (window as unknown as { seen: Seen[] }).seen.map((s) => s.box).sort());

/** Two frames, so a width set in one frame has been laid out and any transition has started. */
const frames = (page: Page) =>
  page.evaluate(
    () => new Promise((done) => requestAnimationFrame(() => requestAnimationFrame(done))),
  );

/** The entrance the sidebar's content plays, from its first frame. */
const ENTERS = [
  {
    duration: 200,
    properties: ['opacity', 'transform'],
    from: { opacity: '0', transform: 'translateX(-8px)' },
  },
];

/** The widths a reader sees: the sidebar's, the box that clips it, and where the page starts. */
const widths = (page: Page) =>
  page.evaluate(() => {
    const aside = document.querySelector<HTMLElement>('[data-testid="app-sidebar"]')!;
    const w = (el: Element) => el.getBoundingClientRect().width;
    return {
      aside: w(aside),
      layer: w(aside.parentElement!),
      column: w(aside.parentElement!.parentElement!),
      main: document.querySelector('main')!.getBoundingClientRect().left,
    };
  });

async function mount(
  page: Page,
  mountStory: (c: typeof AppShellTravelStory, o: object) => Promise<unknown>,
  props = {},
) {
  await mountStory(AppShellTravelStory, { props });
  await styleWithKit(page, 'dark', SOURCES);
  // Two frames, so the shell has drawn its first state and lets widths move.
  await page.evaluate(
    () => new Promise((done) => requestAnimationFrame(() => requestAnimationFrame(done))),
  );
}

test.describe('the sidebar at 1280px', () => {
  test.use({ viewport: { width: 1280, height: 800 } });

  test('closes to nothing and opens again in one frame, and plays its content in', async ({
    mount: m,
    page,
  }) => {
    await mount(page, m);
    const sidebar = page.getByTestId('app-sidebar');
    const layer = sidebar.locator('..');
    const handle = await sidebar.elementHandle();
    await watch(page);
    await pauseOnStart(page);

    await page.getByRole('button', { name: 'Collapse navigation' }).click();
    await frames(page);
    expect(await widths(page)).toMatchObject({ column: 0, main: 0 });
    await expect(sidebar).toBeHidden();
    await expect(sidebar).toHaveAttribute('inert', '');
    // Putting it away plays nothing.
    expect(await playing(layer)).toEqual([]);
    // One sidebar throughout, never a second one mounted in its place.
    expect(await handle!.evaluate((el) => el.isConnected)).toBe(true);

    await page.getByRole('button', { name: 'Expand navigation' }).click();
    await frames(page);
    expect((await widths(page)).column).toBeCloseTo(224, 0);
    expect(await playing(layer)).toEqual(ENTERS);
    await expect(sidebar).toBeVisible();
    await expect(sidebar).not.toHaveAttribute('inert', '');
    expect(await handle!.evaluate((el) => el.isConnected)).toBe(true);
    expect(await seen(page)).toEqual([]);
  });

  test('narrows to the rail a page asks for, and widens back in one frame with the icons still', async ({
    mount: m,
    page,
  }) => {
    await mount(page, m);
    const layer = page.getByTestId('app-sidebar').locator('..');
    await watch(page);
    await pauseOnStart(page);
    await page.getByTestId('ask-rail').click();
    await frames(page);
    expect((await widths(page)).column).toBeCloseTo(56, 0);
    await expect(page.getByTestId('app-rail')).toBeVisible();
    expect(await playing(layer)).toEqual([]);

    await page.getByTestId('ask-rail').click();
    await frames(page);
    expect((await widths(page)).column).toBeCloseTo(224, 0);
    // The icons were on screen already, so nothing fades or slides them, and
    // the layer stays flush with the column's start edge.
    expect(await playing(layer)).toEqual([]);
    expect(await layer.evaluate((el) => el.getBoundingClientRect().left)).toBe(0);
    expect(await seen(page)).toEqual([]);
  });

  test('takes the rail as the window crosses the breakpoint, and back, with no width moving', async ({
    mount: m,
    page,
  }) => {
    await mount(page, m);
    await watch(page);
    await page.setViewportSize({ width: 900, height: 800 });
    await expect.poll(async () => (await widths(page)).column).toBeCloseTo(56, 0);
    await page.setViewportSize({ width: 1280, height: 800 });
    await expect.poll(async () => (await widths(page)).column).toBeCloseTo(224, 0);
    await frames(page);
    expect(await seen(page)).toEqual([]);
  });

  test('moves the shadow of the opened rail on the fast rung and no width', async ({
    mount: m,
    page,
  }) => {
    await mount(page, m);
    const rungs = await page.getByTestId('app-sidebar').evaluate((aside) => {
      const style = getComputedStyle(aside.parentElement!);
      const lengths = style.transitionDuration.split(', ');
      return Object.fromEntries(
        style.transitionProperty.split(', ').map((name, i) => [name, lengths[i]]),
      );
    });
    expect(rungs).toEqual({ 'box-shadow': '0.12s' });
  });

  test('leaves the shut sidebar out of the tab order', async ({ mount: m, page }) => {
    await mount(page, m, { collapsed: true });
    await expect(page.getByTestId('app-sidebar')).toBeHidden();
    await page.keyboard.press('Tab');
    await expect(page.getByRole('link', { name: 'Skip to content' })).toBeFocused();
    await page.keyboard.press('Tab');
    await expect(page.getByRole('button', { name: 'Expand navigation' })).toBeFocused();
  });
});

test.describe('the first paint at 900px', () => {
  test.use({ viewport: { width: 900, height: 800 } });

  test('draws the rail it is given with nothing moving', async ({ mount: m, page }) => {
    await mount(page, m);
    expect((await widths(page)).column).toBeCloseTo(56, 0);
    // The stylesheet arrives after the mount, so colors ease in. No width moves.
    const moving = await page.evaluate(
      () =>
        document
          .getAnimations()
          .filter((a) => a instanceof CSSTransition && a.transitionProperty === 'width').length,
    );
    expect(moving).toBe(0);
  });
});

/** Counts every transition of the header bar's row from here on. */
function watchBar(page: Page) {
  return page.evaluate(() => {
    (window as unknown as { rows: number }).rows = 0;
    const row = document.querySelector('header')!.parentElement!.parentElement!;
    row.addEventListener('transitionrun', (e) => {
      if (e.target === row && e.propertyName === 'grid-template-rows')
        (window as unknown as { rows: number }).rows += 1;
    });
  });
}

const barMoves = (page: Page) => page.evaluate(() => (window as unknown as { rows: number }).rows);

/** Where the page starts below the bar, how much of the bar shows, and what its row clips. */
const bar = (page: Page) =>
  page.evaluate(() => {
    const header = document.querySelector('header')!;
    return {
      main: document.querySelector('main')!.getBoundingClientRect().top,
      shown: header.parentElement!.getBoundingClientRect().height,
      overflow: getComputedStyle(header.parentElement!).overflow,
      inert: (header.parentElement!.parentElement as HTMLElement).inert,
    };
  });

test.describe('the header bar at 1280px', () => {
  test.use({ viewport: { width: 1280, height: 800 } });

  test('shuts its row and opens it again in one frame, and plays the bar in', async ({
    mount: m,
    page,
  }) => {
    await mount(page, m);
    const header = page.locator('header');
    const clip = header.locator('..');
    const handle = await header.elementHandle();
    expect(await bar(page)).toEqual({ main: 56, shown: 56, overflow: 'visible', inert: false });
    await watchBar(page);
    await pauseOnStart(page);

    await page.getByTestId('ask-header').click();
    await frames(page);
    expect(await bar(page)).toEqual({ main: 0, shown: 0, overflow: 'hidden', inert: true });
    expect(await playing(clip)).toEqual([]);
    await expect(page.getByRole('button', { name: 'Collapse navigation' })).toBeHidden();
    expect(await handle!.evaluate((el) => el.isConnected)).toBe(true);

    await page.getByTestId('ask-header').click();
    await frames(page);
    // At rest the row clips nothing, so a menu opened from the bar hangs below it.
    expect(await bar(page)).toEqual({ main: 56, shown: 56, overflow: 'visible', inert: false });
    expect(await playing(clip)).toEqual([
      {
        duration: 200,
        properties: ['opacity', 'transform'],
        from: { opacity: '0', transform: 'translateY(-8px)' },
      },
    ]);
    await expect(page.getByRole('button', { name: 'Collapse navigation' })).toBeVisible();
    expect(await handle!.evaluate((el) => el.isConnected)).toBe(true);
    expect(await barMoves(page)).toBe(0);
  });
});

/**
 * Mounts with the kit's styles already on the page, as a server-rendered page
 * has them, and counts every travel of the header bar's row from before the
 * mount on. Styled after the mount, the first state would be drawn before any
 * transition class had a rule, and nothing could travel with or without the
 * guard.
 */
async function mountStyled(
  page: Page,
  mountStory: (c: typeof AppShellTravelStory, o: object) => Promise<unknown>,
  props = {},
) {
  await page.evaluate(() => {
    (window as unknown as { barRuns: number }).barRuns = 0;
    document.addEventListener('transitionrun', (e) => {
      const target = e.target as HTMLElement;
      if (e.propertyName === 'grid-template-rows' && target.querySelector(':scope > div > header'))
        (window as unknown as { barRuns: number }).barRuns += 1;
    });
  });
  await styleWithKit(page, 'dark', [...SOURCES, ...BEFORE_MOUNT]);
  await mountStory(AppShellTravelStory, { props: { ...props, paintFirst: true } });
  await page.evaluate(
    () => new Promise((done) => requestAnimationFrame(() => requestAnimationFrame(done))),
  );
}

const barRuns = (page: Page) =>
  page.evaluate(() => (window as unknown as { barRuns: number }).barRuns);

test.describe('the first paint of a header put away', () => {
  test.use({ viewport: { width: 1280, height: 800 } });

  test('draws the bar put away with nothing moving, and out of the tab order', async ({
    mount: m,
    page,
  }) => {
    await mountStyled(page, m, { headerHidden: true });
    expect(await bar(page)).toEqual({ main: 0, shown: 0, overflow: 'hidden', inert: true });
    expect(await barRuns(page)).toBe(0);
    await expect(page.getByRole('button', { name: 'Collapse navigation' })).toBeHidden();
  });

  test.describe('below md', () => {
    test.use({ viewport: { width: 600, height: 800 } });

    // The shell assumes a desktop until the browser says otherwise, so a
    // phone first draws the bar put away and then shows it. That is the first
    // state, not a travel.
    test('keeps the bar and its menu button, with nothing moving', async ({ mount: m, page }) => {
      await mountStyled(page, m, { headerHidden: true });
      expect(await bar(page)).toEqual({ main: 56, shown: 56, overflow: 'visible', inert: false });
      expect(await barRuns(page)).toBe(0);
      await expect(page.getByRole('button', { name: 'Open navigation' })).toBeVisible();
    });
  });
});
