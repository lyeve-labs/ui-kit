import { fireEvent, render, within } from '@testing-library/svelte';
import { createRawSnippet } from 'svelte';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { tick } from 'svelte';
import AppShell, { RAIL_REST_MS } from './AppShell.svelte';
import * as motion from '../motion.js';
import { tellingBand, tellingNav } from '../../../tests/fixtures/telling.svelte.js';

const RAIL_TOGGLE = /^(Expand|Collapse) navigation$/;

vi.mock('../motion.js', async (original) => {
  const real = await original<typeof import('../motion.js')>();
  return { ...real, drawer: vi.fn(real.drawer) };
});

const text = (s: string) => createRawSnippet(() => ({ render: () => `<span>${s}</span>` }));

/**
 * jsdom answers every media query with `matches: false`, so the shell believes
 * it is on a desktop unless a test says otherwise. That is also the server's
 * belief, which is the behavior worth pinning: an inert sidebar in the
 * server-rendered page is unreachable to a reader whose JavaScript never runs.
 */
function viewport(mobile: boolean) {
  window.matchMedia = ((query: string) => ({
    matches: mobile,
    media: query,
    onchange: null,
    addEventListener: () => {},
    removeEventListener: () => {},
    addListener: () => {},
    removeListener: () => {},
    dispatchEvent: () => false,
  })) as unknown as typeof window.matchMedia;
}

const base = {
  section: 'Dashboard',
  brand: text('LyEve'),
  nav: text('Nav'),
  children: text('Body'),
};

beforeEach(() => viewport(false));

describe('AppShell', () => {
  it('renders its children inside the one main landmark', () => {
    const { container, getByText } = render(AppShell, { props: base });
    const mains = container.querySelectorAll('main');
    expect(mains).toHaveLength(1);
    expect(getByText('Body')).toBeTruthy();
    expect(mains[0].contains(container.querySelector('#content'))).toBe(true);
  });

  it('renders no heading of its own', () => {
    // The page's own PageShell owns the h1. A shell that renders a second one
    // makes every heading query answer with two elements and a screen reader
    // announce the page name twice.
    const { container } = render(AppShell, { props: base });
    expect(container.querySelectorAll('h1, h2, h3, h4, h5, h6')).toHaveLength(0);
    expect(container.querySelector('header span.font-semibold')?.textContent?.trim()).toBe(
      'Dashboard',
    );
  });

  it('renders exactly one aside, at either width', () => {
    // Rendering a second copy for the drawer puts every nav link in the page
    // twice, which is what a strict-mode locator trips on and what a screen
    // reader reads out.
    const desktop = render(AppShell, { props: base });
    expect(desktop.container.querySelectorAll('aside')).toHaveLength(1);
    desktop.unmount();

    viewport(true);
    const mobile = render(AppShell, { props: { ...base, navOpen: true } });
    expect(mobile.container.querySelectorAll('aside')).toHaveLength(1);
  });

  it('leaves the sidebar reachable when the browser never answers', () => {
    const { container } = render(AppShell, { props: base });
    const aside = container.querySelector('aside')!;
    expect(aside.hasAttribute('inert')).toBe(false);
    expect(aside.getAttribute('aria-hidden')).toBe(null);
  });

  it('gives the drawer the dialog role and its own name', () => {
    // The role goes on the wrapper, not on the aside: a complementary landmark
    // cannot take an interactive role, and the a11y gate rejects the build that
    // tries. The drawer also names itself rather than borrowing the region's
    // name, because while it is open "Navigation" is what a reader needs.
    viewport(true);
    const { container } = render(AppShell, { props: { ...base, navOpen: true } });
    const dialogs = container.querySelectorAll('[role="dialog"]');
    expect(dialogs).toHaveLength(1);
    expect(dialogs[0].getAttribute('aria-modal')).toBe('true');
    expect(dialogs[0].getAttribute('aria-label')).toBe('Navigation');
    expect(dialogs[0].querySelector('aside')).toBeTruthy();
    expect(container.querySelector('aside')!.getAttribute('role')).toBe(null);
  });

  it('shows the menu button only where the sidebar is a drawer', () => {
    const desktop = render(AppShell, { props: base });
    expect(desktop.queryByLabelText('Open navigation')).toBeNull();
    desktop.unmount();

    viewport(true);
    const mobile = render(AppShell, { props: base });
    expect(mobile.getByLabelText('Open navigation').getAttribute('aria-expanded')).toBe('false');
  });

  it('puts the skip link first in the document', () => {
    // Without it a keyboard reader tabs the whole sidebar again on every page,
    // and a skip link that is not first is one the reader reaches too late.
    const { container } = render(AppShell, { props: base });
    const first = container.querySelector('a');
    expect(first?.getAttribute('href')).toBe('#content');
    expect(container.querySelector('#content')).toBeTruthy();
  });

  it('gives the skip link a target that can hold focus', () => {
    // A fragment link scrolls to its target and focuses it only if the target
    // is focusable. Without this the page moved and focus stayed on the body,
    // so the next Tab restarted at the top: the sidebar the reader had just
    // asked to skip. It reaches all three consoles from here.
    const { container } = render(AppShell, { props: base });
    const main = container.querySelector('#content') as HTMLElement;
    expect(main.tagName).toBe('MAIN');
    expect(main.getAttribute('tabindex')).toBe('-1');
    // A landing, not a control: the browser's default outline boxed the
    // whole page body the moment the skip link was used.
    expect(main.className).toContain('outline-none');

    // Focusable on demand and never a tab stop of its own.
    main.focus();
    expect(document.activeElement).toBe(main);
  });

  it('contains its absolute descendants inside the scrolling region', () => {
    // overflow clips only what the region contains. Unpositioned, an sr-only
    // label low on a long page took the viewport as its containing block and
    // stretched the document past the shell, so the window scrolled too.
    const { container } = render(AppShell, { props: base });
    const main = container.querySelector('#content') as HTMLElement;
    expect(main.classList).toContain('relative');
    expect(main.classList).toContain('overflow-auto');
  });

  it('omits the header actions row and the sidebar bands when nothing fills them', () => {
    const { container } = render(AppShell, { props: { children: text('Body') } });
    const row = container.querySelector('header')!.firstElementChild!;
    expect(row.children).toHaveLength(1);
    expect(container.querySelectorAll('aside > div')).toHaveLength(0);
  });

  it('renders the brand, the nav and the sidebar footer inside the aside', () => {
    const { container } = render(AppShell, {
      props: { ...base, sidebarFooter: text('DB synced'), headerActions: text('Toggle') },
    });
    const aside = container.querySelector('aside')!;
    expect(aside.textContent).toContain('LyEve');
    expect(aside.textContent).toContain('Nav');
    expect(aside.textContent).toContain('DB synced');
    expect(container.querySelector('header')!.textContent).toContain('Toggle');
  });
  it('offers no collapse control until a caller asks for one', () => {
    const { queryByRole } = render(AppShell, { props: base });
    expect(queryByRole('button', { name: RAIL_TOGGLE })).toBeNull();
  });

  it('puts the sidebar away above md: and keeps the control that brings it back', async () => {
    const { container, getByLabelText } = render(AppShell, {
      props: { ...base, collapsible: true },
    });
    await fireEvent.click(getByLabelText('Collapse navigation'));
    const put = container.querySelector('aside') as HTMLElement;
    expect(put.inert).toBe(true);
    expect(put.getAttribute('aria-hidden')).toBe('true');
    expect(getByLabelText('Expand navigation').getAttribute('aria-expanded')).toBe('false');
  });

  it('puts the header away above md: when asked, and the page keeps the way back', () => {
    const { container } = render(AppShell, {
      props: { ...base, collapsible: true, collapsed: true, headerHidden: true },
    });
    // The bar stays mounted in a row closed to nothing, out of the tab order
    // and out of what a screen reader reads.
    const row = container.querySelector('header')!.parentElement!.parentElement!;
    expect(row.inert).toBe(true);
    expect(row.getAttribute('aria-hidden')).toBe('true');
    expect(row.classList).toContain('grid-rows-[0fr]');
    expect((container.querySelector('aside') as HTMLElement).inert).toBe(true);
    expect(container.querySelector('main')).toBeTruthy();
  });

  it('opens and shuts the header row in one frame and keeps the one bar mounted', async () => {
    // A row that travels lays out the page column below it on every frame, so
    // the row changes at once and the bar plays in on transform and opacity.
    const { container, rerender } = render(AppShell, { props: base });
    const header = container.querySelector('header')!;
    const row = header.parentElement!.parentElement!;
    const clip = header.parentElement!;
    expect(row.classList).toContain('grid');
    expect(row.className).not.toContain('transition-');
    expect(row.classList).toContain('grid-rows-[1fr]');
    expect(row.inert).toBe(false);
    expect(row.hasAttribute('aria-hidden')).toBe(false);
    expect(clip.classList).toContain('min-h-0');
    // A grid item is as wide as its content, so without this the whole
    // section name and the actions widened the page at phone width.
    expect(clip.classList).toContain('min-w-0');
    // A menu that opens from the bar at rest hangs below it, so nothing clips it.
    expect(clip.classList).not.toContain('overflow-hidden');

    await rerender({ headerHidden: true });
    expect(container.querySelector('header')).toBe(header);
    expect(row.classList).toContain('grid-rows-[0fr]');
    expect(clip.classList).toContain('overflow-hidden');
    expect(row.inert).toBe(true);

    await rerender({ headerHidden: false });
    expect(container.querySelector('header')).toBe(header);
    expect(row.classList).toContain('grid-rows-[1fr]');
    expect(clip.classList).not.toContain('overflow-hidden');
    expect(row.inert).toBe(false);
  });

  it('keeps the header below md: whatever headerHidden says, since it carries the hamburger', () => {
    viewport(true);
    const { container, getByLabelText } = render(AppShell, {
      props: { ...base, headerHidden: true },
    });
    expect(container.querySelector('header')).toBeTruthy();
    expect(getByLabelText('Open navigation')).toBeTruthy();
  });

  it('ignores collapsed below md:, where the same aside is the drawer', () => {
    // Honoring it there leaves the hamburger opening nothing, and the drawer
    // is the only way to the nav at that width.
    viewport(true);
    const { getByLabelText, queryByRole } = render(AppShell, {
      props: { ...base, collapsible: true, collapsed: true, navOpen: true },
    });
    expect(getByLabelText('Close navigation')).toBeTruthy();
    expect(queryByRole('button', { name: RAIL_TOGGLE })).toBeNull();
  });
});

describe('AppShell header crumb', () => {
  const crumbOf = (container: HTMLElement) =>
    container.querySelector('[data-testid="app-crumb"]') as HTMLElement;

  it('joins a trail with slashes and hides all but the current page below sm', () => {
    // The joined trail was cut on a phone ("Access / API...") and the page's
    // own name was the part lost.
    const { container } = render(AppShell, {
      props: { ...base, section: ['Access', 'API access'] },
    });
    const crumb = crumbOf(container);
    expect(crumb.textContent).toBe('Access / API access');
    const hidden = crumb.querySelector('.max-sm\\:hidden') as HTMLElement;
    expect(hidden.textContent).toBe('Access / ');
    expect(crumb.lastChild?.textContent).toBe('API access');
  });

  it('shows a plain section name whole at every width', () => {
    const { container } = render(AppShell, { props: { ...base, section: 'Dashboard' } });
    const crumb = crumbOf(container);
    expect(crumb.textContent).toBe('Dashboard');
    expect(crumb.querySelector('.max-sm\\:hidden')?.textContent ?? '').toBe('');
  });
});

describe('AppShell reads in both directions', () => {
  /*
   * The skip link is the first focusable thing in the document. It pinned
   * itself to the physical top left, which in a right-to-left page is the far
   * corner from where the reader is looking.
   */
  it('puts the skip link on the start edge', () => {
    const { container } = render(AppShell, { props: base });
    const skip = container.querySelector('a[href="#content"]') as HTMLElement;
    expect(skip.className).toContain('focus:start-3');
    expect(skip.className).not.toContain('focus:left-3');
  });
});

describe('AppShell header controls answer a finger', () => {
  /*
   * `hover:` compiles inside `@media (hover: hover)`, so on the phone where
   * the hamburger is the only way into the nav it never matched anything.
   */
  it('gives the sidebar toggle a held state', () => {
    const { getByRole } = render(AppShell, { props: { ...base, collapsible: true } });
    const toggle = getByRole('button', { name: RAIL_TOGGLE });
    expect(toggle.className).toMatch(/\bactive:/);
  });
});

/**
 * The shell asks two questions of the browser: is this below md:, and is it
 * between md: and lg:. This answers each by name, where `viewport` above
 * answers both the same way.
 */
function width(kind: 'phone' | 'tablet' | 'desktop') {
  window.matchMedia = ((query: string) => ({
    matches: query.includes('max-width: 767px')
      ? kind === 'phone'
      : query.includes('max-width: 1023px')
        ? kind === 'tablet'
        : false,
    media: query,
    onchange: null,
    addEventListener: () => {},
    removeEventListener: () => {},
    addListener: () => {},
    removeListener: () => {},
    dispatchEvent: () => false,
  })) as unknown as typeof window.matchMedia;
}

const railBase = { ...base, nav: tellingNav };
const aside = (root: ParentNode) =>
  root.querySelector('[data-testid="app-sidebar"]') as HTMLElement;
const navRail = (root: ParentNode) =>
  root.querySelector('[data-testid="nav"]')?.getAttribute('data-rail');
const railBox = (root: ParentNode) => root.querySelector('[data-testid="app-rail"]') as HTMLElement;

describe('AppShell between md: and lg:', () => {
  it('narrows the sidebar to the icon rail and tells the nav so', () => {
    // At 768px the 224px column left the page 496px, and a flow editor with
    // two docked panes had no canvas at all. The theme had named the 56px
    // rail and nothing used it.
    width('tablet');
    const { container } = render(AppShell, { props: railBase });
    expect(aside(container).className).toContain('w-nav-rail');
    expect(aside(container).className).not.toContain('w-sidebar');
    expect(navRail(container)).toBe('true');
    expect(railBox(container).className).toContain('w-nav-rail');
  });

  it('opens to the full column over the page under a pointer, and closes when it leaves', async () => {
    width('tablet');
    vi.useFakeTimers();
    const { container } = render(AppShell, { props: railBase });
    await fireEvent.pointerEnter(railBox(container));
    await vi.advanceTimersByTimeAsync(RAIL_REST_MS);
    vi.useRealTimers();
    expect(aside(container).className).toContain('w-sidebar');
    // Over the page, not beside it: the column keeps the rail's width so the
    // page does not move 168px on every pass of the pointer.
    expect(railBox(container).className).toContain('w-nav-rail');
    expect(aside(container).parentElement?.className).toContain('absolute');
    expect(aside(container).parentElement?.className).toContain('z-dropdown');

    await fireEvent.pointerLeave(railBox(container));
    expect(aside(container).className).toContain('w-nav-rail');
  });

  describe('a pointer crossing the rail', () => {
    beforeEach(() => vi.useFakeTimers());
    afterEach(() => vi.useRealTimers());

    it('stays the rail while the pointer passes over it, so the control past it takes the click', async () => {
      // A pointer on its way to a toolbar button beside the rail crossed it,
      // the column opened at once over the button, and the pointer, now over
      // the column, held it open. The button took no click until the pointer
      // went out and came back from the right.
      width('tablet');
      const { container } = render(AppShell, { props: railBase });
      await fireEvent.pointerEnter(railBox(container));
      for (let i = 0; i < 4; i++) {
        await vi.advanceTimersByTimeAsync(16);
        await fireEvent.pointerMove(railBox(container));
      }
      expect(aside(container).className).toContain('w-nav-rail');
      await fireEvent.pointerLeave(railBox(container));
      await vi.advanceTimersByTimeAsync(RAIL_REST_MS * 4);
      expect(aside(container).className).toContain('w-nav-rail');
    });

    it('opens once the pointer comes to rest over the rail', async () => {
      width('tablet');
      const { container } = render(AppShell, { props: railBase });
      await fireEvent.pointerEnter(railBox(container));
      await vi.advanceTimersByTimeAsync(RAIL_REST_MS - 20);
      await fireEvent.pointerMove(railBox(container));
      await vi.advanceTimersByTimeAsync(RAIL_REST_MS - 20);
      // Still moving: every move starts the rest again.
      expect(aside(container).className).toContain('w-nav-rail');
      await vi.advanceTimersByTimeAsync(20);
      expect(aside(container).className).toContain('w-sidebar');
    });
  });

  it('opens for the keyboard and stays open while focus moves inside it', async () => {
    width('tablet');
    const { container } = render(AppShell, { props: railBase });
    const link = container.querySelector('[data-testid="nav"] a') as HTMLElement;
    await fireEvent.focusIn(railBox(container), { target: link });
    expect(aside(container).className).toContain('w-sidebar');

    await fireEvent.focusOut(railBox(container), { relatedTarget: link });
    expect(aside(container).className).toContain('w-sidebar');

    await fireEvent.focusOut(railBox(container), {
      relatedTarget: container.querySelector('main'),
    });
    expect(aside(container).className).toContain('w-nav-rail');
  });

  it('keeps the full column above lg: and the drawer below md:', () => {
    width('desktop');
    const desktop = render(AppShell, { props: railBase });
    expect(aside(desktop.container).className).toContain('w-sidebar');
    expect(navRail(desktop.container)).toBe('false');
    expect(railBox(desktop.container)).toBeNull();
    desktop.unmount();

    width('phone');
    const phone = render(AppShell, { props: { ...railBase, navOpen: true } });
    expect(phone.container.querySelector('[role="dialog"]')).toBeTruthy();
    expect(aside(phone.container).className).toContain('w-sidebar');
    expect(navRail(phone.container)).toBe('false');
    expect(railBox(phone.container)).toBeNull();
  });

  it('lets a page ask for the rail at every width above md:', () => {
    // The flow editor's focus mode wanted this and hid the sidebar instead.
    width('desktop');
    const { container } = render(AppShell, { props: { ...railBase, rail: true } });
    expect(aside(container).className).toContain('w-nav-rail');
    expect(navRail(container)).toBe('true');
  });

  it('ignores the rail request below md:, where the sidebar is the drawer', () => {
    width('phone');
    const { container } = render(AppShell, { props: { ...railBase, rail: true, navOpen: true } });
    expect(aside(container).className).toContain('w-sidebar');
    expect(navRail(container)).toBe('false');
  });

  it('still puts the sidebar away when a collapsible shell is collapsed', () => {
    width('tablet');
    const { container } = render(AppShell, {
      props: { ...railBase, collapsible: true, collapsed: true },
    });
    expect(aside(container).inert).toBe(true);
    expect(aside(container).getAttribute('aria-hidden')).toBe('true');
    expect(railBox(container)).toBeNull();
  });

  it('tells the brand row and the footer band as well, and clips them on the rail', () => {
    width('tablet');
    const { getByTestId } = render(AppShell, {
      props: { ...railBase, brand: tellingBand('brand'), sidebarFooter: tellingBand('foot') },
    });
    expect(getByTestId('brand').textContent).toBe('mark');
    expect(getByTestId('foot').textContent).toBe('mark');
    expect(getByTestId('brand').parentElement?.className).toContain('overflow-hidden');
    expect(getByTestId('foot').parentElement?.className).toContain('overflow-hidden');
  });

  it('centers the mark on the rail and keeps the inset in the full column', () => {
    // The rail kept the column's inset, so the 28px mark sat 6px left of the
    // icons under it.
    const mark = createRawSnippet(() => ({ render: () => '<span data-testid="mark">M</span>' }));
    width('tablet');
    const rail = render(AppShell, { props: { ...railBase, brand: mark } });
    const railRow = rail.getByTestId('mark').parentElement!.className.split(/\s+/);
    expect(railRow).toContain('justify-center-safe');
    expect(railRow).not.toContain('px-inline');
    rail.unmount();
    width('desktop');
    const wide = render(AppShell, { props: { ...railBase, brand: mark } });
    const wideRow = wide.getByTestId('mark').parentElement!.className.split(/\s+/);
    expect(wideRow).toContain('px-inline');
    expect(wideRow).not.toContain('justify-center');
  });

  it('renders a nav written for the old contract, which took no argument', () => {
    width('tablet');
    const { getByText } = render(AppShell, { props: base });
    expect(getByText('Nav')).toBeTruthy();
  });
});

describe('the phone drawer slides from its own edge', () => {
  // The drawer is docked at the start edge, so a right-to-left page has it on
  // the right, and a slide from the left crossed the whole screen to get there.
  const real = window.getComputedStyle.bind(window);

  /** jsdom inherits no direction, so the page's is answered for every element. */
  function page(direction: 'ltr' | 'rtl') {
    vi.spyOn(window, 'getComputedStyle').mockImplementation((el, pseudo) => {
      const style = real(el, pseudo);
      return new Proxy(style, {
        get: (target, prop) => {
          if (prop === 'direction') return direction;
          const value = Reflect.get(target, prop, target);
          return typeof value === 'function' ? value.bind(target) : value;
        },
      });
    });
  }

  afterEach(() => {
    vi.restoreAllMocks();
    vi.mocked(motion.drawer).mockClear();
  });

  it.each([
    ['ltr', 'left'],
    ['rtl', 'right'],
  ] as const)('in a %s page it slides from the %s', async (direction, side) => {
    viewport(true);
    page(direction);
    const { getByLabelText } = render(AppShell, { props: base });
    await fireEvent.click(getByLabelText('Open navigation'));
    expect(vi.mocked(motion.drawer)).toHaveBeenCalled();
    expect(vi.mocked(motion.drawer).mock.calls.at(-1)?.[1]).toEqual({ side });
  });

  // Svelte marks a leaving drawer inert before it asks for the exit, so a style
  // read there restyled the whole navigation inside the click that closed it.
  it.each([
    ['opened from the header', false],
    ['open from its first draw', true],
  ])('leaves by the edge it read on opening, %s', async (_name, first) => {
    viewport(true);
    page('rtl');
    // An app plays no entrance on its first draw, so the exit is the first to ask.
    const { rerender } = render(AppShell, { props: { ...base, navOpen: first }, intro: false });
    await rerender({ navOpen: true });
    await tick();
    page('ltr');
    vi.mocked(motion.drawer).mockClear();
    await rerender({ navOpen: false });
    await tick();
    expect(vi.mocked(motion.drawer).mock.calls.at(-1)?.[1]).toEqual({ side: 'right' });
  });

  it('reads the edge again each time it opens', async () => {
    viewport(true);
    page('ltr');
    const { rerender } = render(AppShell, { props: { ...base, navOpen: true } });
    await tick();
    await rerender({ navOpen: false });
    page('rtl');
    await rerender({ navOpen: true });
    await tick();
    expect(vi.mocked(motion.drawer).mock.calls.at(-1)?.[1]).toEqual({ side: 'right' });
  });
});

/*
 * One sidebar across every state. The column, the rail and the shut sidebar
 * were separate branches, so collapsing removed the sidebar. Now one element
 * stays mounted. Its width lands in one frame, because a width that travels
 * lays out the page column on every frame, and what it holds plays in on
 * transform and opacity instead.
 */
describe('AppShell sidebar across the column, the rail and the shut state', () => {
  const layer = (root: ParentNode) => aside(root).parentElement as HTMLElement;
  const column = (root: ParentNode) => layer(root).parentElement as HTMLElement;
  const words = (el: HTMLElement) => el.className.split(/\s+/);
  const twoFrames = () =>
    new Promise<void>((done) => requestAnimationFrame(() => requestAnimationFrame(() => done())));

  it('keeps the one sidebar mounted while it is put away, out of reach', async () => {
    width('desktop');
    const { container, getByLabelText } = render(AppShell, {
      props: { ...railBase, collapsible: true },
    });
    const before = aside(container);
    await fireEvent.click(getByLabelText('Collapse navigation'));
    expect(aside(container)).toBe(before);
    expect(before.inert).toBe(true);
    expect(before.getAttribute('aria-hidden')).toBe('true');
    expect(words(column(container))).toContain('w-0');
    // The content keeps its width and is clipped as the column narrows,
    // rather than reflowing into what is left.
    expect(words(before)).toContain('w-sidebar');
    expect(words(layer(container))).toContain('overflow-hidden');
    expect(words(layer(container))).toContain('invisible');

    await fireEvent.click(getByLabelText('Expand navigation'));
    expect(aside(container)).toBe(before);
    expect(before.inert).toBe(false);
    expect(before.getAttribute('aria-hidden')).toBe(null);
    expect(words(column(container))).toContain('w-sidebar');
    expect(words(layer(container))).not.toContain('invisible');
  });

  it('keeps the same sidebar when a page asks for the rail and lets it go', async () => {
    width('desktop');
    const { container, rerender } = render(AppShell, { props: railBase });
    const before = aside(container);
    expect(railBox(container)).toBeNull();

    await rerender({ ...railBase, rail: true });
    expect(aside(container)).toBe(before);
    expect(railBox(container)).toBe(column(container));
    expect(words(column(container))).toContain('w-nav-rail');
    expect(words(before)).toContain('w-nav-rail');

    await rerender({ ...railBase, rail: false });
    expect(aside(container)).toBe(before);
    expect(railBox(container)).toBeNull();
    expect(words(column(container))).toContain('w-sidebar');
  });

  it('takes every width in one frame', async () => {
    width('desktop');
    const { container } = render(AppShell, { props: { ...railBase, collapsible: true } });
    await twoFrames();
    for (const el of [column(container), layer(container), aside(container)])
      expect(el.className).not.toMatch(/transition-\[|transition-all/);
    // The opened rail's shadow is an elevation change in place, on the fast rung.
    expect(words(layer(container))).toContain('transition-shadow');
  });

  it('plays the sidebar in as it comes back from shut, never on the first state', async () => {
    width('desktop');
    const animate = vi.fn();
    Object.defineProperty(HTMLElement.prototype, 'animate', { value: animate, configurable: true });
    try {
      const { container, getByLabelText } = render(AppShell, {
        props: { ...railBase, collapsible: true },
      });
      await fireEvent.click(getByLabelText('Collapse navigation'));
      await fireEvent.click(getByLabelText('Expand navigation'));
      // Two frames have not passed, so this is still the first state.
      expect(animate).not.toHaveBeenCalled();
      await twoFrames();
      await fireEvent.click(getByLabelText('Collapse navigation'));
      expect(animate).not.toHaveBeenCalled();
      await fireEvent.click(getByLabelText('Expand navigation'));
      expect(animate).toHaveBeenCalledOnce();
      expect(animate.mock.contexts[0]).toBe(layer(container));
      const [frames] = animate.mock.calls[0];
      expect(frames[0]).toMatchObject({ opacity: 0, transform: 'translateX(-8px)' });
    } finally {
      delete (HTMLElement.prototype as { animate?: unknown }).animate;
    }
  });

  it('leaves the icons still as the rail widens to the full column', async () => {
    // The icons are on screen already. Fading them from nothing and sliding
    // them would also open a gap at the column's end edge.
    width('desktop');
    const animate = vi.fn();
    Object.defineProperty(HTMLElement.prototype, 'animate', { value: animate, configurable: true });
    try {
      const { rerender } = render(AppShell, { props: { ...railBase, rail: true } });
      await twoFrames();
      await rerender({ ...railBase, rail: false });
      await rerender({ ...railBase, rail: true });
      expect(animate).not.toHaveBeenCalled();
    } finally {
      delete (HTMLElement.prototype as { animate?: unknown }).animate;
    }
  });

  it('keeps the shut column off paper as well as the sidebar', async () => {
    width('desktop');
    const { container } = render(AppShell, { props: railBase });
    expect(column(container).getAttribute('data-print')).toBe('hide');
  });
});

describe('AppShell names its palette', () => {
  const commands = [{ id: 'users', label: 'Users', href: '#users' }];

  it('calls the button and the dialog Search unless the app names them', async () => {
    const { getByRole } = render(AppShell, { props: { ...base, commands } });
    const button = getByRole('button', { name: 'Search' });
    await fireEvent.click(button);
    expect(getByRole('dialog', { name: 'Search' })).toBeTruthy();
  });

  it('gives the button and the dialog the name the app chose', async () => {
    const { getByRole, queryByRole } = render(AppShell, {
      props: { ...base, commands, paletteLabel: 'Go to' },
    });
    expect(queryByRole('button', { name: 'Search' })).toBeNull();
    const button = getByRole('button', { name: 'Go to' });
    // The name a screen reader hears is the word on screen.
    expect(within(button).getByText('Go to', { exact: true })).toBeTruthy();
    await fireEvent.click(button);
    const dialog = getByRole('dialog', { name: 'Go to' });
    expect(within(dialog).getByRole('combobox', { name: 'Go to' })).toBeTruthy();
  });
});

describe('AppShell hands its palette the noun', () => {
  it('names the rows with the noun the app gives', async () => {
    const commands = [{ id: 'users', label: 'Users', href: '#users' }];
    const { getByRole, getByText } = render(AppShell, {
      props: { ...base, commands, paletteNoun: { one: 'page', other: 'pages' } },
    });
    await fireEvent.click(getByRole('button', { name: 'Search' }));
    await fireEvent.input(getByRole('combobox', { name: 'Search' }), {
      target: { value: 'zzz' },
    });
    expect(getByText('No pages match.', { selector: 'p' })).toBeTruthy();
  });
});
