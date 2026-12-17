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
    toast.push('warn', 'Second', 0);
    // One live region for the app, not one per toast. A region that arrives
    // already holding its text is not a change, so assistive technology never
    // announced it. The container is mounted up front and the toasts land in it.
    const { container } = render(Toaster);
    const live = container.querySelector('[aria-live]') as HTMLElement;
    expect(live.getAttribute('aria-live')).toBe('polite');
    // Browsers expose role="status" as a status bar, and Orca speaks nothing
    // inserted into one. A div is a section, which Orca reads in both browsers.
    expect(live.hasAttribute('role')).toBe(false);
    expect(live.tagName).toBe('DIV');
    expect(live.querySelectorAll('p')).toHaveLength(2);
  });

  it('applies the danger tone styles', () => {
    toast.push('danger', 'Error occurred', 0);
    const { container } = render(Toaster);
    expect(container.querySelector('.bg-danger')).toBeTruthy();
    expect(container.querySelector('.text-danger')).toBeTruthy();
  });
});
