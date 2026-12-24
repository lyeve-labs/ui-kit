/**
 * The gesture that lifts an item by its handle, shared by SortableList and
 * Board, so a drag in a list and a drag across columns begin, scroll and end
 * the same way.
 *
 * A mouse lifts an item once it moves a few pixels with the button down. A
 * finger lifts it after resting on the handle, so a swipe that starts there
 * still scrolls the page. Escape or a second finger puts it back. The gesture
 * knows an item by its id alone. Where the item is, where it would land and
 * what it looks like on the way belong to the component.
 *
 * Not exported from the package entry point: this is an implementation detail.
 */
import type { Attachment } from 'svelte/attachments';
import { DRAG_SLOP_PX, HOLD_SLOP_PX, TOUCH_HOLD_MS } from './reorder.js';

/** What a component does at each step of a gesture. */
export interface LiftSteps {
  /** Lifts the item pressed at this point. False when it cannot be lifted, which ends the press. */
  lift(id: string, x: number, y: number): boolean;
  /** The pointer moved, or the page scrolled under it. */
  follow(x: number, y: number): void;
  /** Called once a frame. Scrolls toward an edge the pointer is near, and says whether it did. */
  scroll(x: number, y: number): boolean;
  /** The pointer let go, after a last `follow`. */
  drop(): void;
  /** The gesture ended without a drop. */
  cancel(): void;
}

export interface Lift {
  /** A press is held or an item is lifted. */
  readonly held: boolean;
  press(e: PointerEvent, id: string): void;
  move(e: PointerEvent): void;
  /**
   * Whether a click on the handle is one, and not the end of a drag. A click
   * from Enter or Space has no press behind it (detail 0) and always counts.
   */
  clicked(e: MouseEvent): boolean;
  /** Goes on the box around the items. Keeps a lifted item's finger from scrolling the page. */
  still: Attachment<HTMLElement>;
}

/** A press on a handle that has not lifted its item yet. */
interface Press {
  pointerId: number;
  /** The item's id. A gesture never holds an index, because the items can change under it. */
  id: string;
  x: number;
  y: number;
  handle: HTMLElement;
  timer?: ReturnType<typeof setTimeout>;
}

export function createLift(steps: LiftSteps): Lift {
  let press: Press | null = null;
  /** A press is held, so the window listens for how it ends. */
  let pressing = $state(false);
  /** The pointer that holds the lifted item. */
  let lifted = $state<number | null>(null);
  /**
   * Whether the handle's latest press lifted its item, so the click that ends
   * that press is a drop and opens no menu. The next press clears it, not a
   * timer, because a phone can send a tap's click well after the release.
   */
  let dragged = false;
  /** The pointer's latest place, which the edge scroll reads between moves. */
  let x = 0;
  let y = 0;
  let frame = 0;

  function start(e: PointerEvent, id: string) {
    if (e.button !== 0 || press || lifted !== null) return;
    dragged = false;
    const handle = e.currentTarget as HTMLElement;
    const held: Press = { pointerId: e.pointerId, id, x: e.clientX, y: e.clientY, handle };
    press = held;
    pressing = true;
    if (e.pointerType === 'touch') held.timer = setTimeout(() => lift(held), TOUCH_HOLD_MS);
    else handle.setPointerCapture?.(e.pointerId);
  }

  function lift(p: Press) {
    quit();
    if (!p.handle.isConnected || !steps.lift(p.id, p.x, p.y)) return;
    p.handle.setPointerCapture?.(p.pointerId);
    dragged = true;
    lifted = p.pointerId;
    x = p.x;
    y = p.y;
    frame = requestAnimationFrame(edge);
  }

  function follow(e: PointerEvent) {
    x = e.clientX;
    y = e.clientY;
    steps.follow(x, y);
  }

  function move(e: PointerEvent) {
    if (press?.pointerId === e.pointerId) {
      const wandered = Math.hypot(e.clientX - press.x, e.clientY - press.y);
      // A finger that travels before the hold is up is a swipe, and the page
      // scrolls under it.
      if (e.pointerType === 'touch') {
        if (wandered > HOLD_SLOP_PX) quit();
      } else if (wandered > DRAG_SLOP_PX) {
        lift(press);
        if (lifted !== null) follow(e);
      }
      return;
    }
    if (lifted === e.pointerId) follow(e);
  }

  function release(e: PointerEvent) {
    if (press?.pointerId === e.pointerId) return quit();
    if (lifted !== e.pointerId) return;
    // The caller may have changed the items since the pointer last moved.
    follow(e);
    stop();
    steps.drop();
  }

  /** Puts a lifted item back where it was, and forgets a press. */
  function cancel() {
    quit();
    if (lifted === null) return;
    stop();
    steps.cancel();
  }

  function cancelPointer(e: PointerEvent) {
    if (press?.pointerId === e.pointerId || lifted === e.pointerId) cancel();
  }

  function quit() {
    if (press) clearTimeout(press.timer);
    press = null;
    pressing = false;
  }

  function stop() {
    lifted = null;
    cancelAnimationFrame(frame);
  }

  function edge() {
    if (lifted === null) return;
    if (steps.scroll(x, y)) steps.follow(x, y);
    frame = requestAnimationFrame(edge);
  }

  $effect(() => {
    // The window hears how a gesture ends even once the handle that began it
    // has left the document, as when the caller removes the item mid-drag. It
    // listens only while a press or a drag is under way.
    if (!pressing && lifted === null) return;
    window.addEventListener('pointerup', release, true);
    window.addEventListener('pointercancel', cancelPointer, true);
    window.addEventListener('lostpointercapture', cancelPointer, true);
    return () => {
      window.removeEventListener('pointerup', release, true);
      window.removeEventListener('pointercancel', cancelPointer, true);
      window.removeEventListener('lostpointercapture', cancelPointer, true);
    };
  });

  $effect(() => {
    if (lifted === null) return;
    const escape = (e: KeyboardEvent) => {
      if (e.key !== 'Escape') return;
      // Stopped here so a dialog around the items stays open.
      e.preventDefault();
      e.stopPropagation();
      cancel();
    };
    const second = (e: PointerEvent) => {
      if (lifted !== null && e.pointerId !== lifted) cancel();
    };
    window.addEventListener('keydown', escape, true);
    window.addEventListener('pointerdown', second, true);
    return () => {
      window.removeEventListener('keydown', escape, true);
      window.removeEventListener('pointerdown', second, true);
    };
  });

  return {
    get held() {
      return pressing || lifted !== null;
    },
    press: start,
    move,
    clicked: (e) => e.detail === 0 || !dragged,
    still(node) {
      // Svelte listens to touchmove passively, and only a listener that is not
      // passive can keep a lifted item's finger from scrolling the page.
      const hold = (e: TouchEvent) => {
        if (lifted !== null) e.preventDefault();
      };
      node.addEventListener('touchmove', hold, { passive: false });
      return () => {
        node.removeEventListener('touchmove', hold);
        quit();
        cancelAnimationFrame(frame);
      };
    },
  };
}

/** The nearest box that scrolls this element up and down, or the page. */
export function scrollParent(node: HTMLElement): Element {
  for (let el = node.parentElement; el; el = el.parentElement) {
    const { overflowY } = getComputedStyle(el);
    if ((overflowY === 'auto' || overflowY === 'scroll') && el.scrollHeight > el.clientHeight) {
      return el;
    }
  }
  return document.scrollingElement ?? document.documentElement;
}

/** The part of the screen a scroll box shows its content in, the whole window for the page. */
export function scrollBounds(scroller: Element): {
  top: number;
  bottom: number;
  left: number;
  right: number;
} {
  return scroller === document.scrollingElement
    ? { top: 0, bottom: window.innerHeight, left: 0, right: window.innerWidth }
    : scroller.getBoundingClientRect();
}
