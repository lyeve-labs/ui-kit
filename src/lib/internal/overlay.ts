/**
 * The behavior every modal surface owes a keyboard and screen reader user.
 *
 * Dialog carried a correct implementation and Modal and Drawer carried none:
 * both declared `aria-modal="true"` while leaving focus behind them in the
 * page, so a screen reader user was told a modal had opened and then went on
 * reading the document underneath it, and a keyboard user tabbed straight out
 * of the panel with no way back. The behavior lives here now so a fourth
 * overlay cannot ship without it.
 *
 * Not exported from the package entry point: this is an implementation detail.
 */

import {
  confirm,
  dismissDialog,
  getDialogStack,
  hasContainer,
} from '../components/dialog/dialog-manager.svelte.js';
import { countFields } from './field.js';

/**
 * Elements that can hold focus. `[tabindex="-1"]` is excluded because it is
 * programmatically focusable but not part of the tab sequence, which is what
 * the trap is wrapping.
 */
const FOCUSABLE =
  'a[href], button:not([disabled]), textarea:not([disabled]), input:not([disabled]), select:not([disabled]), [tabindex]:not([tabindex="-1"])';

/**
 * True in a development build. Vite and SvelteKit replace `import.meta.env`,
 * and anywhere else it is undefined, which reads as production.
 */
const DEV = (import.meta as ImportMeta & { env?: { DEV?: boolean } }).env?.DEV === true;

/**
 * Counted rather than boolean: a dialog opened from inside a drawer must not
 * restore scrolling when only the inner one closes.
 */
let bodyLockCount = 0;

export function lockBodyScroll(): void {
  bodyLockCount++;
  if (typeof document !== 'undefined') {
    document.body.style.overflow = 'hidden';
  }
}

export function unlockBodyScroll(): void {
  bodyLockCount--;
  if (bodyLockCount <= 0) {
    bodyLockCount = 0;
    if (typeof document !== 'undefined') {
      document.body.style.overflow = '';
    }
  }
}

/**
 * The close of every open Modal and Drawer, the newest last. Each listened for
 * Escape on the window itself, and stopping the event in one handler does not
 * stop another on the same target, so one Escape on a Modal opened over a
 * Drawer closed the Drawer and the form it held. Only the newest one closes.
 */
const escapes: (() => void)[] = [];

function onEscape(e: KeyboardEvent): void {
  if (e.key !== 'Escape') return;
  const close = escapes[escapes.length - 1];
  if (close === undefined) return;
  e.stopPropagation();
  close();
}

/**
 * Closes the overlay on Escape while it is the newest one open. Call it from
 * an effect while the overlay is open, and return what it returns.
 */
export function closeOnEscape(close: () => void): () => void {
  escapes.push(close);
  if (escapes.length === 1) window.addEventListener('keydown', onEscape);
  return () => {
    const at = escapes.lastIndexOf(close);
    if (at !== -1) escapes.splice(at, 1);
    if (escapes.length === 0) window.removeEventListener('keydown', onEscape);
  };
}

/**
 * Wraps an overlay's close so it asks before it drops unsaved edits.
 *
 * Escape, the scrim and the close cross all unmount the body, and a form in
 * it goes with them. While `dirty` reads true, each of them asks in the kit's
 * confirm, in the words a page guard asks with when a person leaves a page.
 * Cancel keeps the panel open and puts focus back where it was. A caller that
 * closes the panel itself, as a submit does once it saved, sets `open` and
 * never comes through here, so it never asks.
 *
 * `cancel` takes a pending question away. The panel calls it when it closes
 * or unmounts by any other way, so the question never outlives its panel and
 * a late Discard never closes a panel that is already gone.
 *
 * The question opens in the dialog stack, so the page mounts a
 * DialogContainer, as it does for every confirm. With none mounted nobody
 * could answer it, so the panel closes as a clean one does, with a warning
 * in development.
 */
export function guardClose(
  dirty: () => boolean,
  close: () => void,
): { close(): void; cancel(): void } {
  // The stack id of the question waiting for its answer.
  let pending: string | null = null;
  return {
    close() {
      if (!dirty()) return close();
      if (!hasContainer()) {
        if (DEV) {
          console.warn(
            'A dirty Modal or Drawer closed without asking, because no DialogContainer is mounted to ask in.',
          );
        }
        return close();
      }
      if (pending !== null) return;
      const back = document.activeElement instanceof HTMLElement ? document.activeElement : null;
      const answer = confirm(
        'Discard your unsaved changes?',
        'They have not been saved. Save first to keep them.',
        { confirmLabel: 'Discard' },
      );
      const asked = getDialogStack().at(-1)?.id ?? null;
      pending = asked;
      void answer.then((discard) => {
        if (pending !== asked) return;
        pending = null;
        if (discard) close();
        else if (back?.isConnected) back.focus();
      });
    },
    cancel() {
      if (pending === null) return;
      const asked = pending;
      pending = null;
      dismissDialog(asked);
    },
  };
}

/** The panel of every open overlay, the newest last. */
const panels: HTMLElement[] = [];

function focusable(node: HTMLElement): HTMLElement[] {
  return [...node.querySelectorAll<HTMLElement>(FOCUSABLE)].filter(
    (el) => el.offsetWidth > 0 || el.offsetHeight > 0 || el === document.activeElement,
  );
}

/**
 * Svelte action for the panel element of a modal overlay.
 *
 *     <div use:overlay role="dialog" aria-modal="true">
 *
 * Moves focus in on mount, keeps Tab inside the panel, locks the page behind
 * it, and returns focus to whatever opened it on unmount.
 *
 * `returnFocus` is asked at unmount whether to hand focus back at all. A
 * panel that sent the reader to another page answers false: the router has
 * already put focus where the new page wants it, and the exit plays after
 * that, so handing it back would move it to the old page's opener.
 */
export function overlay(
  node: HTMLElement,
  options: { returnFocus?: () => boolean } = {},
): { destroy(): void } {
  const previous = document.activeElement instanceof HTMLElement ? document.activeElement : null;

  lockBodyScroll();
  panels.push(node);

  // A panel may name where focus lands with data-initial-focus: a confirm
  // dialog puts it on Cancel, so that Enter on a dialog a person has not read
  // yet does nothing, and the close control is never the first thing focused.
  // Otherwise the first focusable element takes it. A panel with nothing
  // focusable still has to receive focus, or the screen reader stays on the
  // element behind the overlay and reads the wrong thing.
  const first = node.querySelector<HTMLElement>('[data-initial-focus]') ?? focusable(node)[0];
  if (first) {
    first.focus();
  } else {
    node.tabIndex = -1;
    node.focus();
  }

  function onkeydown(e: KeyboardEvent) {
    if (e.key !== 'Tab') return;

    const items = focusable(node);
    if (items.length === 0) {
      e.preventDefault();
      return;
    }

    const head = items[0];
    const tail = items[items.length - 1];

    if (e.shiftKey && document.activeElement === head) {
      e.preventDefault();
      tail.focus();
    } else if (!e.shiftKey && document.activeElement === tail) {
      e.preventDefault();
      head.focus();
    }
  }

  node.addEventListener('keydown', onkeydown);

  return {
    destroy() {
      node.removeEventListener('keydown', onkeydown);
      unlockBodyScroll();
      panels.splice(panels.lastIndexOf(node), 1);
      if (options.returnFocus?.() === false) return;
      previous?.focus?.();
      // The opener can be gone by now, for instance a row action whose row the
      // dialog just deleted. Focus left inside the closing panel, or on the
      // body, is lost to a keyboard and a screen reader, so it goes to the
      // overlay still open under this one, or else to the main region, which
      // AppShell makes focusable.
      const at = document.activeElement;
      if (at !== null && at !== document.body && !node.contains(at)) return;
      const under = panels.at(-1);
      const target = under
        ? (focusable(under)[0] ?? under)
        : document.querySelector<HTMLElement>('main');
      target?.focus();
    },
  };
}

/**
 * Reports how many fields an overlay's body holds, and keeps reporting it.
 *
 * The count is measured rather than declared, so it cannot go stale. A form
 * that reveals two more fields when a period is set to custom, or drops a
 * whole section behind a toggle, changes what it needs while it is open,
 * which is why the observer stays for as long as the body does. It runs in
 * the same task as the mount, before the browser paints the panel, so an
 * overlay opens at the width it will keep.
 */
export function measureFields(
  node: HTMLElement,
  report: (fields: number) => void,
): { update(next: (fields: number) => void): void; destroy(): void } {
  let send = report;
  const measure = () => send(countFields(node));
  measure();
  const observer = new MutationObserver(measure);
  observer.observe(node, { childList: true, subtree: true });
  return {
    update(next) {
      send = next;
    },
    destroy() {
      observer.disconnect();
    },
  };
}

/** The footer band Modal and Drawer put their actions in. */
export const OVERLAY_FOOTER =
  'flex shrink-0 items-center justify-end gap-2 border-t border-line bg-surface-2/40 px-5 py-3';
