import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { toast } from './toast.svelte.js';

describe('toast store', () => {
  beforeEach(() => {
    vi.useFakeTimers();
    // Singleton store shared across the module: reset before every test.
    toast.items = [];
  });

  afterEach(() => {
    vi.clearAllTimers();
    vi.useRealTimers();
  });

  it('starts empty', () => {
    expect(toast.items).toEqual([]);
  });

  it('push adds a toast carrying the given tone, message and timeout', () => {
    const id = toast.push('success', 'Saved', 2000);
    expect(toast.items).toHaveLength(1);
    const t = toast.items[0];
    expect(t).toMatchObject({ id, tone: 'success', message: 'Saved', timeout: 2000 });
  });

  it('push defaults the timeout to 4000ms', () => {
    toast.push('info', 'Default timeout');
    expect(toast.items[0].timeout).toBe(4000);
  });

  it('assigns unique, monotonically increasing ids', () => {
    const a = toast.push('info', 'a');
    const b = toast.push('info', 'b');
    expect(b).toBeGreaterThan(a);
    expect(toast.items.map((t) => t.id)).toEqual([a, b]);
  });

  it('dismiss removes only the matching toast', () => {
    const a = toast.push('info', 'a');
    const b = toast.push('info', 'b');
    toast.dismiss(a);
    expect(toast.items).toHaveLength(1);
    expect(toast.items[0].id).toBe(b);
  });

  it('dismiss is a no-op for an unknown id', () => {
    toast.push('info', 'a');
    toast.dismiss(-999);
    expect(toast.items).toHaveLength(1);
  });

  it('auto-expires a toast exactly at its timeout', () => {
    toast.push('success', 'expiring', 1000);
    expect(toast.items).toHaveLength(1);
    vi.advanceTimersByTime(999);
    expect(toast.items).toHaveLength(1);
    vi.advanceTimersByTime(1);
    expect(toast.items).toHaveLength(0);
  });

  it('does not schedule expiry when timeout is 0', () => {
    toast.push('info', 'sticky', 0);
    vi.advanceTimersByTime(1_000_000);
    expect(toast.items).toHaveLength(1);
  });

  it('does not schedule expiry when timeout is negative', () => {
    toast.push('info', 'sticky', -1);
    vi.advanceTimersByTime(1_000_000);
    expect(toast.items).toHaveLength(1);
  });

  it('auto-expiry only removes the timed-out toast, leaving others', () => {
    const keep = toast.push('info', 'keep', 0);
    toast.push('info', 'go', 500);
    vi.advanceTimersByTime(500);
    expect(toast.items).toHaveLength(1);
    expect(toast.items[0].id).toBe(keep);
  });

  it.each(['danger', 'warn'] as const)('keeps a %s toast until it is dismissed', (tone) => {
    const id = toast.push(tone, 'Could not save the entry.');
    vi.advanceTimersByTime(60_000);
    expect(toast.items).toHaveLength(1);
    expect(toast.items[0].timeout).toBe(0);
    toast.dismiss(id);
    expect(toast.items).toHaveLength(0);
  });

  it('keeps an error toast even when the caller asks for a timeout', () => {
    toast.error('Could not save the entry.', 1000);
    vi.advanceTimersByTime(60_000);
    expect(toast.items).toHaveLength(1);
  });

  it('pauses the clock and resumes it with the time left', () => {
    const id = toast.success('Saved', 1000);
    vi.advanceTimersByTime(600);
    toast.pause(id);
    vi.advanceTimersByTime(10_000);
    expect(toast.items).toHaveLength(1);
    toast.resume(id);
    vi.advanceTimersByTime(399);
    expect(toast.items).toHaveLength(1);
    vi.advanceTimersByTime(1);
    expect(toast.items).toHaveLength(0);
  });

  it('keeps a toast with an action long enough to use it', () => {
    toast.success('Entry deleted.', { action: { label: 'Undo', run: () => {} } });
    expect(toast.items[0].timeout).toBe(10_000);
    vi.advanceTimersByTime(9_999);
    expect(toast.items).toHaveLength(1);
    vi.advanceTimersByTime(1);
    expect(toast.items).toHaveLength(0);
  });

  it('runs the action once and closes the toast', () => {
    const run = vi.fn();
    const id = toast.success('Entry deleted.', { action: { label: 'Undo', run } });
    toast.act(id);
    expect(run).toHaveBeenCalledOnce();
    expect(toast.items).toHaveLength(0);
    toast.act(id);
    expect(run).toHaveBeenCalledOnce();
  });

  it('replaces a visible toast of the same tone and message with the new one', () => {
    const first = toast.error('Could not run the check.');
    const other = toast.error('Could not save the entry.');
    const second = toast.error('Could not run the check.');
    expect(second).not.toBe(first);
    expect(toast.items.map((t) => t.id)).toEqual([other, second]);
    // The same words in another tone are another toast.
    toast.success('Could not run the check.');
    expect(toast.items).toHaveLength(3);
  });

  it('never replaces a toast that carries an action', () => {
    const first = vi.fn();
    const second = vi.fn();
    const a = toast.success('Entry deleted.', { action: { label: 'Undo', run: first } });
    const b = toast.success('Entry deleted.', { action: { label: 'Undo', run: second } });
    toast.act(a);
    toast.act(b);
    expect(first).toHaveBeenCalledOnce();
    expect(second).toHaveBeenCalledOnce();
    // Nor does a plain toast replace one that carries an action.
    const c = toast.success('Entry restored.', { action: { label: 'Undo', run: () => {} } });
    toast.success('Entry restored.');
    expect(toast.items.map((t) => t.id)).toContain(c);
  });

  it('stops the replaced toast clock and runs the new one in full', () => {
    toast.success('Saved', 1000);
    vi.advanceTimersByTime(900);
    toast.success('Saved', 1000);
    expect(vi.getTimerCount()).toBe(1);
    vi.advanceTimersByTime(999);
    expect(toast.items).toHaveLength(1);
    vi.advanceTimersByTime(1);
    expect(toast.items).toHaveLength(0);
  });

  describe('tone helpers', () => {
    it('info() pushes the canonical brand tone', () => {
      toast.info('x');
      expect(toast.items[0].tone).toBe('brand');
    });

    it('still accepts an explicit "info" push', () => {
      toast.push('info', 'x');
      expect(toast.items[0].tone).toBe('info');
    });

    it('success() uses tone "success"', () => {
      toast.success('x');
      expect(toast.items[0].tone).toBe('success');
    });

    it('warn() uses tone "warn"', () => {
      toast.warn('x');
      expect(toast.items[0].tone).toBe('warn');
    });

    it('error() maps to tone "danger"', () => {
      toast.error('x');
      expect(toast.items[0].tone).toBe('danger');
    });

    it('helpers forward a custom timeout', () => {
      toast.success('x', 1234);
      expect(toast.items[0].timeout).toBe(1234);
    });

    it('helpers return the new toast id', () => {
      const id = toast.info('x');
      expect(toast.items[0].id).toBe(id);
    });
  });
});
