import { fireEvent, render } from '@testing-library/svelte';
import { tick } from 'svelte';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import CommandPalette, { ANNOUNCE_SETTLE_MS, type PaletteCommand } from './CommandPalette.svelte';

const commands: PaletteCommand[] = [
  { id: 'users', label: 'Users', href: '#users' },
  { id: 'roles', label: 'User roles', href: '#roles' },
  { id: 'webhooks', label: 'Webhooks', href: '#webhooks' },
];

async function typeAndSettle(field: HTMLElement, value: string) {
  await fireEvent.input(field, { target: { value } });
  vi.advanceTimersByTime(ANNOUNCE_SETTLE_MS);
  await tick();
}

describe('CommandPalette names what its rows are', () => {
  afterEach(() => {
    vi.useRealTimers();
  });

  it('says commands unless told otherwise', async () => {
    vi.useFakeTimers();
    const { getByRole, getByText, container } = render(CommandPalette, {
      props: { open: true, commands },
    });
    const live = container.ownerDocument.querySelector('[aria-live="polite"]')!;
    const field = getByRole('combobox');
    await typeAndSettle(field, 'zzz');
    expect(getByText('No commands match.', { selector: 'p' })).toBeTruthy();
    expect(live.textContent).toBe('No commands match.');
    await typeAndSettle(field, 'webh');
    expect(live.textContent).toBe('1 command');
    await typeAndSettle(field, 'user');
    expect(live.textContent).toBe('2 commands');
  });

  it('uses the noun the app gives, in the singular and the plural', async () => {
    vi.useFakeTimers();
    const { getByRole, getByText, container } = render(CommandPalette, {
      props: { open: true, commands, noun: { one: 'page', other: 'pages' } },
    });
    const live = container.ownerDocument.querySelector('[aria-live="polite"]')!;
    const field = getByRole('combobox');
    await typeAndSettle(field, 'zzz');
    expect(getByText('No pages match.', { selector: 'p' })).toBeTruthy();
    expect(live.textContent).toBe('No pages match.');
    await typeAndSettle(field, 'webh');
    expect(live.textContent).toBe('1 page');
    await typeAndSettle(field, 'user');
    expect(live.textContent).toBe('2 pages');
  });
});

describe('CommandPalette draws the first screen of rows with the dialog', () => {
  const many: PaletteCommand[] = Array.from({ length: 95 }, (_, i) => ({
    id: `page-${i + 1}`,
    label: `Page ${i + 1}`,
    group: i < 50 ? 'Content' : 'Settings',
    href: `#page-${i + 1}`,
  }));

  /** Frames the test runs by hand, so "before the next frame" is a fact, not a race. */
  let frames: FrameRequestCallback[] = [];
  function nextFrame() {
    const due = frames;
    frames = [];
    for (const callback of due) callback(performance.now());
  }
  /** The first paint of the opening, then the frame after it. */
  function secondFrame() {
    nextFrame();
    nextFrame();
  }

  beforeEach(() => {
    frames = [];
    vi.stubGlobal('requestAnimationFrame', (callback: FrameRequestCallback) => {
      frames.push(callback);
      return frames.length;
    });
    vi.stubGlobal('cancelAnimationFrame', () => {});
  });

  afterEach(() => {
    vi.unstubAllGlobals();
  });

  function activeLabel(field: HTMLElement): string | null {
    const id = field.getAttribute('aria-activedescendant');
    return id === null ? null : (document.getElementById(id)?.textContent?.trim() ?? null);
  }

  it('draws the rest of the rows in the frame after the first paint', async () => {
    const { getAllByRole } = render(CommandPalette, { props: { open: true, commands: many } });
    const first = getAllByRole('option').length;
    expect(first).toBeGreaterThanOrEqual(20);
    expect(first).toBeLessThan(many.length);
    nextFrame();
    await tick();
    expect(getAllByRole('option')).toHaveLength(first);
    nextFrame();
    await tick();
    expect(getAllByRole('option')).toHaveLength(many.length);
  });

  it('lands End on the last command before the frame', async () => {
    const { getByRole } = render(CommandPalette, { props: { open: true, commands: many } });
    const field = getByRole('combobox');
    await fireEvent.keyDown(field, { key: 'End' });
    expect(activeLabel(field)).toBe('Page 95');
  });

  it('carries Page Down past the rows drawn before the frame', async () => {
    const { getByRole } = render(CommandPalette, { props: { open: true, commands: many } });
    const field = getByRole('combobox');
    // jsdom lays nothing out, so a page is ten rows.
    for (let i = 0; i < 3; i++) await fireEvent.keyDown(field, { key: 'PageDown' });
    expect(activeLabel(field)).toBe('Page 31');
  });

  it('narrows the whole list to what is typed before the frame', async () => {
    vi.useFakeTimers();
    try {
      const { getByRole, getAllByRole, container } = render(CommandPalette, {
        props: { open: true, commands: many },
      });
      const live = container.ownerDocument.querySelector('[aria-live="polite"]')!;
      const field = getByRole('combobox');
      await fireEvent.input(field, { target: { value: 'page 9' } });
      vi.advanceTimersByTime(ANNOUNCE_SETTLE_MS);
      await tick();
      // Page 9 and Page 90 to Page 95.
      expect(live.textContent).toBe('7 commands');
      expect(getAllByRole('option')).toHaveLength(7);
      await fireEvent.keyDown(field, { key: 'End' });
      expect(activeLabel(field)).toBe('Page 95');
    } finally {
      vi.useRealTimers();
    }
  });

  it('draws the first screen only on every opening', async () => {
    const { getAllByRole, queryAllByRole, rerender } = render(CommandPalette, {
      props: { open: true, commands: many },
    });
    secondFrame();
    await tick();
    expect(getAllByRole('option')).toHaveLength(many.length);
    await rerender({ open: false, commands: many });
    secondFrame();
    await tick();
    expect(queryAllByRole('option')).toHaveLength(0);
    await rerender({ open: true, commands: many });
    expect(getAllByRole('option').length).toBeLessThan(many.length);
  });
});
