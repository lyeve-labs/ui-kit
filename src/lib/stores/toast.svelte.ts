import type { StatusToneInput } from '../internal/tone.js';
import { statusTone } from '../internal/tone.js';

/**
 * A toast carries the same tone vocabulary as Alert and Banner. `brand` is the
 * canonical name. `info` is kept because `toast.info(...)` already ships.
 */
export type ToastTone = StatusToneInput;

/** The one thing a toast can offer to do, such as Undo. */
export interface ToastAction {
  label: string;
  run: () => void;
}

export interface Toast {
  id: number;
  tone: ToastTone;
  message: string;
  /** Milliseconds before it closes on its own, or 0 when it waits to be dismissed. */
  timeout: number;
  action?: ToastAction;
}

export interface ToastOptions {
  timeout?: number;
  action?: ToastAction;
}

/** How long a toast that only reports stays on screen. */
const DEFAULT_TIMEOUT = 4000;

/**
 * The least time a toast with an action stays. Four seconds is too short to
 * read the message, find the button and reach it, by pointer or by Tab.
 */
const ACTION_TIMEOUT = 10000;

/**
 * The timeout a toast really gets. A failure or a warning stays until it is
 * dismissed, whatever the caller asked for, because a reader who looked away
 * for four seconds never learns the save failed.
 */
function timeoutFor(tone: ToastTone, options: ToastOptions): number {
  const t = statusTone(tone);
  if (t === 'danger' || t === 'warn') return 0;
  const asked = options.timeout ?? DEFAULT_TIMEOUT;
  if (asked <= 0) return 0;
  return options.action ? Math.max(asked, ACTION_TIMEOUT) : asked;
}

/** A running or paused clock. `handle` is unset while the clock is paused. */
interface Clock {
  handle: ReturnType<typeof setTimeout> | undefined;
  remaining: number;
  started: number;
}

let seq = 0;

class ToastStore {
  items = $state<Toast[]>([]);

  /** Kept out of `items`, so a tick of the clock never redraws the stack. */
  #clocks = new Map<number, Clock>();

  /**
   * `options` as a number is the timeout, the signature every caller had.
   *
   * A visible toast with the same tone and message gives way to the new one.
   * A failure stays until it is dismissed, so a button pressed again after
   * each failure would otherwise stack the same sentence up the window. A
   * toast with an action is never replaced and never replaces one, because
   * each Undo belongs to its own change.
   */
  push(tone: ToastTone, message: string, options: number | ToastOptions = {}): number {
    const opts = typeof options === 'number' ? { timeout: options } : options;
    const same = opts.action
      ? undefined
      : this.items.find(
          (t) => !t.action && t.message === message && statusTone(t.tone) === statusTone(tone),
        );
    if (same) this.dismiss(same.id);
    const id = ++seq;
    const timeout = timeoutFor(tone, opts);
    this.items.push(
      opts.action
        ? { id, tone, message, timeout, action: opts.action }
        : { id, tone, message, timeout },
    );
    if (timeout > 0) {
      this.#clocks.set(id, { handle: undefined, remaining: timeout, started: 0 });
      this.resume(id);
    }
    return id;
  }

  /** Stops a toast's clock, as while the pointer rests on it or focus is in it. */
  pause(id: number): void {
    const clock = this.#clocks.get(id);
    if (!clock || clock.handle === undefined) return;
    clearTimeout(clock.handle);
    clock.handle = undefined;
    clock.remaining = Math.max(0, clock.remaining - (Date.now() - clock.started));
  }

  /** Starts a paused clock again with the time it had left. */
  resume(id: number): void {
    const clock = this.#clocks.get(id);
    if (!clock || clock.handle !== undefined) return;
    clock.started = Date.now();
    clock.handle = setTimeout(() => this.dismiss(id), clock.remaining);
  }

  /** Runs a toast's action, then closes it. */
  act(id: number): void {
    const t = this.items.find((item) => item.id === id);
    if (!t?.action) return;
    this.dismiss(id);
    t.action.run();
  }

  dismiss(id: number): void {
    const clock = this.#clocks.get(id);
    if (clock) clearTimeout(clock.handle);
    this.#clocks.delete(id);
    this.items = this.items.filter((t) => t.id !== id);
  }

  info(message: string, options?: number | ToastOptions): number {
    return this.push('brand', message, options);
  }
  success(message: string, options?: number | ToastOptions): number {
    return this.push('success', message, options);
  }
  warn(message: string, options?: number | ToastOptions): number {
    return this.push('warn', message, options);
  }
  error(message: string, options?: number | ToastOptions): number {
    return this.push('danger', message, options);
  }
}

export const toast = new ToastStore();
