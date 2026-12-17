import { fireEvent, render } from '@testing-library/svelte';
import { flushSync } from 'svelte';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { toast } from '../stores/toast.svelte.js';
import Toaster from './Toaster.svelte';

describe('Toaster', () => {
  beforeEach(() => {
    toast.items = [];
  });
  afterEach(() => {
    toast.items = [];
    vi.useRealTimers();
  });

  it('keeps a failure toast on screen past the old four seconds', () => {
    vi.useFakeTimers();
    toast.error('Could not save the entry.');
    const { queryByText } = render(Toaster);
    vi.advanceTimersByTime(60_000);
    flushSync();
    expect(queryByText('Could not save the entry.')).not.toBeNull();
  });

  it('holds a timed toast while the pointer rests on it', async () => {
    vi.useFakeTimers();
    toast.success('Saved', 1000);
    const { getByText, queryByText } = render(Toaster);
    const box = getByText('Saved').parentElement as HTMLElement;
    await fireEvent.pointerEnter(box);
    vi.advanceTimersByTime(5000);
    flushSync();
    expect(queryByText('Saved')).not.toBeNull();
    await fireEvent.pointerLeave(box);
    vi.advanceTimersByTime(1000);
    flushSync();
    expect(queryByText('Saved')).toBeNull();
  });

  it('holds a timed toast while focus is inside it', async () => {
    vi.useFakeTimers();
    toast.success('Saved', 1000);
    const { getByLabelText, queryByText } = render(Toaster);
    const close = getByLabelText('Close');
    await fireEvent.focusIn(close);
    vi.advanceTimersByTime(5000);
    flushSync();
    expect(queryByText('Saved')).not.toBeNull();
    await fireEvent.focusOut(close, { relatedTarget: document.body });
    vi.advanceTimersByTime(1000);
    flushSync();
    expect(queryByText('Saved')).toBeNull();
  });

  it('keeps holding while the pointer leaves and focus stays inside', async () => {
    vi.useFakeTimers();
    toast.success('Saved', 1000);
    const { getByText, getByLabelText, queryByText } = render(Toaster);
    const box = getByText('Saved').parentElement as HTMLElement;
    await fireEvent.pointerEnter(box);
    await fireEvent.focusIn(getByLabelText('Close'));
    await fireEvent.pointerLeave(box);
    vi.advanceTimersByTime(5000);
    flushSync();
    expect(queryByText('Saved')).not.toBeNull();
  });

  it('runs the action and closes the toast', async () => {
    const run = vi.fn();
    toast.success('Entry deleted.', { action: { label: 'Undo', run } });
    const { getByRole, queryByText } = render(Toaster);
    await fireEvent.click(getByRole('button', { name: 'Undo' }));
    expect(run).toHaveBeenCalledOnce();
    expect(queryByText('Entry deleted.')).toBeNull();
  });

  it('renders a pushed toast message', () => {
    toast.push('info', 'Saved changes', 0);
    const { getByText } = render(Toaster);
    expect(getByText('Saved changes')).toBeTruthy();
  });

  it('applies the tone accent bar', () => {
    toast.push('success', 'Done', 0);
    const { container } = render(Toaster);
    expect(container.querySelector('.bg-success')).toBeTruthy();
  });

  it('removes a toast when its dismiss button is clicked', async () => {
    toast.push('info', 'Dismiss me', 0);
    const { getByLabelText, queryByText } = render(Toaster);
    await fireEvent.click(getByLabelText('Close'));
    expect(queryByText('Dismiss me')).toBeNull();
  });

  it('renders one entry per active toast', () => {
    toast.push('info', 'First', 0);
    toast.push('success', 'Second', 0);
    // One live region for each politeness, not one per toast. A region that
    // arrives already holding its text is not a change, so assistive
    // technology never announced it. The regions are mounted up front and the
    // toasts land in them.
    const { container } = render(Toaster);
    const live = container.querySelector('[aria-live="polite"]') as HTMLElement;
    // Browsers expose role="status" as a status bar, and Orca speaks nothing
    // inserted into one. A div is a section, which Orca reads in both browsers.
    expect(live.hasAttribute('role')).toBe(false);
    expect(live.tagName).toBe('DIV');
    expect(live.querySelectorAll('p')).toHaveLength(2);
  });

  it('announces a failure or a warning assertively and the rest politely', () => {
    // Both regions are there before any toast, with the politeness they keep.
    // A reader takes a region's politeness from when it first saw it, so one
    // region switched between the two is announced unreliably.
    const { container } = render(Toaster);
    const assertive = container.querySelector('[aria-live="assertive"]') as HTMLElement;
    const polite = container.querySelector('[aria-live="polite"]') as HTMLElement;
    expect(assertive).not.toBeNull();
    expect(polite).not.toBeNull();
    expect(assertive.hasAttribute('role')).toBe(false);

    toast.error('Could not save the entry.');
    toast.warn('The import skipped two rows.');
    toast.success('Entry saved.');
    toast.info('A new version is available.');
    flushSync();
    expect(container.querySelector('[aria-live="assertive"]')).toBe(assertive);
    expect(container.querySelector('[aria-live="polite"]')).toBe(polite);
    expect([...assertive.querySelectorAll('p')].map((p) => p.textContent)).toEqual([
      'Could not save the entry.',
      'The import skipped two rows.',
    ]);
    expect([...polite.querySelectorAll('p')].map((p) => p.textContent)).toEqual([
      'Entry saved.',
      'A new version is available.',
    ]);
  });

  it('keeps the stack inside the window and scrolls it there', () => {
    // Failures stay until dismissed, so a run of them grew past the top of the
    // window with their Close buttons out of reach.
    const { container } = render(Toaster);
    const stack = container.querySelector('[aria-live]')!.parentElement as HTMLElement;
    expect(stack.classList).toContain('max-h-[calc(100dvh-2rem)]');
    expect(stack.classList).toContain('overflow-y-auto');
  });

  it('keeps the order a reader sees as the order Tab takes', () => {
    // Failures and warnings sit above the rest, so their region comes first.
    const { container } = render(Toaster);
    const assertive = container.querySelector('[aria-live="assertive"]')!;
    const polite = container.querySelector('[aria-live="polite"]')!;
    expect(assertive.compareDocumentPosition(polite) & Node.DOCUMENT_POSITION_FOLLOWING).toBe(
      Node.DOCUMENT_POSITION_FOLLOWING,
    );
    expect(assertive.parentElement!.className).not.toContain('reverse');
  });

  it('takes the pointer only while it scrolls, so the space around it passes clicks', () => {
    // A box that ignores the pointer has a scrollbar nobody can drag.
    const tall = vi
      .spyOn(HTMLElement.prototype, 'scrollHeight', 'get')
      .mockImplementation(function (this: HTMLElement) {
        return this.querySelectorAll('[data-toast]').length > 2 ? 900 : 100;
      });
    const room = vi.spyOn(HTMLElement.prototype, 'clientHeight', 'get').mockReturnValue(400);
    try {
      toast.error('One');
      const { container } = render(Toaster);
      const stack = container.querySelector('[aria-live]')!.parentElement as HTMLElement;
      flushSync();
      expect(stack.classList).toContain('pointer-events-none');
      toast.error('Two');
      toast.error('Three');
      flushSync();
      expect(stack.classList).toContain('pointer-events-auto');
      expect(stack.classList).not.toContain('pointer-events-none');
    } finally {
      tall.mockRestore();
      room.mockRestore();
    }
  });

  it.each([
    ['Undo', 'runs its action'],
    ['Close', 'is closed'],
  ])('hands focus back to where it came from when %s %s', async (name) => {
    const origin = document.createElement('button');
    document.body.append(origin);
    try {
      toast.success('Entry deleted.', { action: { label: 'Undo', run: () => {} } });
      const { getByRole } = render(Toaster);
      origin.focus();
      const button = getByRole('button', { name });
      button.focus();
      expect(document.activeElement).toBe(button);
      await fireEvent.click(button);
      expect(document.activeElement).toBe(origin);
    } finally {
      origin.remove();
    }
  });

  it('leaves focus alone when a toast closes with focus outside it', async () => {
    const elsewhere = document.createElement('button');
    document.body.append(elsewhere);
    try {
      const id = toast.success('Saved', 0);
      render(Toaster);
      elsewhere.focus();
      toast.dismiss(id);
      flushSync();
      expect(document.activeElement).toBe(elsewhere);
    } finally {
      elsewhere.remove();
    }
  });

  it('starts a held clock again when the Toaster unmounts', async () => {
    vi.useFakeTimers();
    toast.success('Saved', 1000);
    const { getByText, unmount } = render(Toaster);
    await fireEvent.pointerEnter(getByText('Saved').parentElement as HTMLElement);
    unmount();
    vi.advanceTimersByTime(1000);
    expect(toast.items).toHaveLength(0);
  });

  it('forgets the hold on a toast its own button closed', async () => {
    const id = toast.success('Saved', 0);
    const { getByText, getByLabelText, unmount } = render(Toaster);
    await fireEvent.pointerEnter(getByText('Saved').parentElement as HTMLElement);
    await fireEvent.click(getByLabelText('Close'));
    const resume = vi.spyOn(toast, 'resume');
    unmount();
    expect(resume).not.toHaveBeenCalledWith(id);
    resume.mockRestore();
  });

  describe('a toast that leaves with focus inside it', () => {
    let origin: HTMLButtonElement;
    let main: HTMLElement;
    beforeEach(() => {
      origin = document.createElement('button');
      main = document.createElement('main');
      main.tabIndex = -1;
      document.body.append(origin, main);
    });
    afterEach(() => {
      origin.remove();
      main.remove();
    });

    /** Puts focus on the Close button of the toast that says `message`, coming from `origin`. */
    function focusClose(getByText: (text: string) => HTMLElement, message: string) {
      origin.focus();
      const close = getByText(message).parentElement!.querySelector<HTMLElement>(
        'button[aria-label="Close"]',
      )!;
      close.focus();
      expect(document.activeElement).toBe(close);
    }

    it('hands focus back when the store dismisses it', () => {
      const id = toast.success('Saved', 0);
      const { getByText } = render(Toaster);
      focusClose(getByText, 'Saved');
      toast.dismiss(id);
      flushSync();
      expect(document.activeElement).toBe(origin);
    });

    it('hands focus back when a repeat replaces it', () => {
      toast.error('Could not run the check.');
      const { getByText } = render(Toaster);
      focusClose(getByText, 'Could not run the check.');
      toast.error('Could not run the check.');
      flushSync();
      expect(document.activeElement).toBe(origin);
    });

    it('moves focus to the next toast when where it came from is gone', () => {
      const id = toast.success('Saved', 0);
      toast.success('Published', 0);
      const { getByText, getAllByLabelText } = render(Toaster);
      focusClose(getByText, 'Saved');
      origin.remove();
      toast.dismiss(id);
      flushSync();
      expect(document.activeElement).toBe(getAllByLabelText('Close')[0]);
      expect(getByText('Published').parentElement!.contains(document.activeElement)).toBe(true);
    });

    it('moves focus to the main region when no toast is left', () => {
      const id = toast.success('Saved', 0);
      const { getByText } = render(Toaster);
      focusClose(getByText, 'Saved');
      origin.remove();
      toast.dismiss(id);
      flushSync();
      expect(document.activeElement).toBe(main);
    });

    it('forgets its hold when the store dismisses it', async () => {
      const id = toast.success('Saved', 0);
      const { getByText, unmount } = render(Toaster);
      await fireEvent.pointerEnter(getByText('Saved').parentElement as HTMLElement);
      toast.dismiss(id);
      flushSync();
      const resume = vi.spyOn(toast, 'resume');
      unmount();
      expect(resume).not.toHaveBeenCalledWith(id);
      resume.mockRestore();
    });
  });

  it('applies the danger tone styles', () => {
    toast.push('danger', 'Error occurred', 0);
    const { container } = render(Toaster);
    expect(container.querySelector('.bg-danger')).toBeTruthy();
    expect(container.querySelector('.text-danger')).toBeTruthy();
  });
});
