/**
 * Dialog Manager: module-level Svelte 5 reactive state.
 *
 * Manages a stack of dialogs. Dialogs render in last-to-first order (newest on top).
 * Each dialog returns a Promise that resolves/rejects when closed.
 *
 * Usage:
 *   import { openDialog } from '@lyeve-labs/ui-kit';
 *   // Inside a .svelte.ts file or $effect:
 *   const result = await openDialog({ title: 'Delete?', body: mySnippet, size: 'sm' });
 *
 * For confirm/cancel pattern:
 *   import { confirm } from '@lyeve-labs/ui-kit';
 *   const ok = await confirm('Delete this item?', 'This action cannot be undone.');
 *   if (ok) { /* ... *\/ }
 */

import { untrack } from 'svelte';
import type { DialogOptions, DialogEntry } from './types.js';

let idCounter = 0;

/** Reactive stack: topmost dialog = last element */
let stack = $state<DialogEntry<any>[]>([]);

/**
 * The mounted DialogContainers, the first mounted first. A dialog pushed with
 * none mounted is never drawn, so nobody can answer it, and a caller that
 * waits on the answer waits for good. With two mounted, as a layout and a
 * nested layout can each hold one, both drew the whole stack, so every
 * dialog showed twice. Only the first draws now, and the next takes over
 * when it unmounts.
 */
let containers = $state<symbol[]>([]);

/**
 * Registers a mounted DialogContainer. Call from its effect and return what
 * it returns. The list is read untracked, so the effect that registers does
 * not depend on the list it writes.
 */
export function claimContainer(container: symbol): () => void {
  untrack(() => (containers = [...containers, container]));
  return () => {
    untrack(() => (containers = containers.filter((c) => c !== container)));
  };
}

/** True for the one mounted DialogContainer that draws the stack. */
export function drawsStack(container: symbol): boolean {
  return containers[0] === container;
}

/** True while a DialogContainer is mounted to draw what the stack holds. */
export function hasContainer(): boolean {
  return containers.length > 0;
}

/** Readonly snapshot for components */
export function getDialogStack(): readonly DialogEntry<any>[] {
  return stack;
}

/** Gives every entry its position again, after an entry left the stack. */
function renumber(): void {
  for (let i = 0; i < stack.length; i++) stack[i].depth = i;
}

/** Pushes an entry on top of the stack, with any meta it carries from the start. */
function push<T>(options: DialogOptions<T>, meta?: Record<string, unknown>): Promise<T> {
  const id = options.id ?? `dialog-${++idCounter}`;
  return new Promise<T>((resolve, reject) => {
    const entry: DialogEntry<T> = {
      id,
      options: { ...options, id },
      resolve,
      reject,
      depth: stack.length,
      ...(meta ? { meta } : {}),
    };
    stack = [...stack, entry];
  });
}

// Public API

/**
 * Open a new dialog. Returns a promise that resolves when the dialog is closed
 * (via closeDialog with a value) or rejects if dismissed without a value.
 *
 * The dialog is pushed onto the stack and becomes the topmost.
 */
export function openDialog<T = void>(options: DialogOptions<T>): Promise<T> {
  return push(options);
}

/**
 * Close a dialog by id and resolve its promise with a value.
 * If omitted, closes the topmost dialog.
 */
export function closeDialog<T = void>(value: T, id?: string): void {
  const targetId = id ?? stack[stack.length - 1]?.id;
  if (!targetId) return;

  const idx = stack.findIndex((e) => e.id === targetId);
  if (idx === -1) return;

  const entry = stack[idx];
  const options = entry.options;

  // Respect onClose guard
  if (options.onClose) {
    const allowed = options.onClose();
    if (allowed === false) return;
  }

  // Remove from stack
  stack = stack.filter((e) => e.id !== targetId);

  // Resolve the promise
  entry.resolve(value as T);
  renumber();
}

/**
 * Dismiss (cancel) a dialog: rejects the promise.
 * Called when user clicks backdrop or presses ESC on a non-persistent dialog.
 */
export function dismissDialog(id?: string): void {
  const targetId = id ?? stack[stack.length - 1]?.id;
  if (!targetId) return;

  const idx = stack.findIndex((e) => e.id === targetId);
  if (idx === -1) return;

  const entry = stack[idx];
  const options = entry.options;

  // Persistent dialogs can only be dismissed programmatically (by id)
  if (options.persistent && !id) return;

  // Honor onClose guard (applies regardless of persistent)
  if (options.onClose) {
    const allowed = options.onClose();
    if (allowed === false) return;
  }

  stack = stack.filter((e) => e.id !== targetId);

  // Reject the promise: caller can .catch() or let it be
  entry.reject(new DOMException('Dialog dismissed', 'AbortError'));
  renumber();
}

/**
 * Close all open dialogs, rejecting their promises.
 */
export function dismissAllDialogs(): void {
  const copy = [...stack];
  stack = [];
  // The manager never locks. Each overlay takes one lock on mount and releases
  // it on unmount, so clearing the stack unmounts the dialogs and the count
  // unwinds itself. Zeroing it here released locks a Modal or Drawer still held.
  for (const entry of copy) {
    entry.reject(new DOMException('All dialogs dismissed', 'AbortError'));
  }
}

/** The labels a caller may override on a confirm dialog. */
export interface ConfirmOptions {
  /**
   * The verb on the accepting button. Defaults to `Confirm`.
   *
   * Name the action rather than accepting the default wherever the caller has
   * a verb of its own: a button reading `Delete` says what happens, and one
   * reading `Confirm` only says that something does. ConfirmDialog has always
   * read this, but until it was reachable from here a caller had to drop to
   * openDialog and setDialogMeta to reach it, so every call site took the
   * generic label instead.
   */
  confirmLabel?: string;
  /** The verb on the dismissing button. Defaults to `Cancel`. */
  cancelLabel?: string;
  /**
   * An identifier the message refers to, such as the id of the record about
   * to be deleted. Rendered on its own line in monospace, so a UUID never
   * wraps inside the sentence.
   */
  detail?: string;
  /**
   * What the question risks. `danger`, the default, is for an action that
   * loses something. `primary` is for one that loses nothing, such as
   * restoring a version, and draws no warning.
   */
  tone?: 'danger' | 'primary';
}

/**
 * Convenience: confirm dialog.
 * Returns `true` if user confirmed, `false` if canceled.
 *
 *   const ok = await confirm('Delete item?', 'This cannot be undone.');
 *   const ok = await confirm('Delete item?', 'This cannot be undone.', {
 *     confirmLabel: 'Delete',
 *   });
 */
export function confirm(
  title: string,
  message?: string,
  options?: ConfirmOptions,
): Promise<boolean> {
  const id = `confirm-${++idCounter}`;
  const promise = push<boolean>(
    { id, size: 'sm', title },
    {
      confirmTitle: title,
      confirmMessage: message ?? '',
      // Undefined keys are dropped rather than written, because ConfirmDialog
      // decides its default by type-checking the meta value: writing undefined
      // would be indistinguishable from an override to the empty case.
      ...(options?.confirmLabel !== undefined ? { confirmLabel: options.confirmLabel } : {}),
      ...(options?.cancelLabel !== undefined ? { cancelLabel: options.cancelLabel } : {}),
      ...(options?.detail !== undefined ? { confirmDetail: options.detail } : {}),
      ...(options?.tone !== undefined ? { confirmTone: options.tone } : {}),
    },
  );
  // Canceling a dialog dismisses it, and dismissal rejects. Callers write
  // `if (await confirm(...))`, so a rejection on Cancel is an unhandled
  // rejection on the ordinary path rather than an error anyone meant to
  // handle. Cancel is an answer, not a failure: it resolves false, which is
  // what this function has always documented.
  return promise.catch((err: unknown) => {
    if (err instanceof DOMException && err.name === 'AbortError') return false;
    throw err;
  });
}

/**
 * Set metadata on a dialog entry after it's opened.
 * Used by convenience wrappers to pass extra data without polluting DialogOptions.
 */
export function setDialogMeta(id: string, meta: Record<string, unknown>): void {
  const idx = stack.findIndex((e) => e.id === id);
  if (idx === -1) return;
  stack[idx].meta = { ...stack[idx].meta, ...meta };
}
