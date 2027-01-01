<script module lang="ts">
  /**
   * Closes the hint on screen, once another one opens. Focus holds one open
   * while the pointer rests on a neighbor, and the way to a hint can pass over
   * a neighbor's trigger. Two hints at once cover each other.
   */
  let closeShown: (() => void) | undefined;
</script>

<script lang="ts">
  import type { Snippet } from 'svelte';
  import { graceArea, inside, type Point } from '../internal/grace.js';
  import { afterPointer, listenForInput } from '../internal/last-input.js';

  type Position = 'top' | 'bottom' | 'left' | 'right';

  interface Props {
    text: string;
    position?: Position;
    /**
     * Whether the text is the trigger's accessible description.
     *
     * On by default, because a tooltip that nothing points at is read by
     * nobody. Off for a trigger that already carries the same words as its
     * name: an icon-only button named by aria-label would otherwise be
     * announced as "Delete, Delete", so the hint stays visual there and the
     * name does the announcing.
     */
    describe?: boolean;
    class?: string;
    children: Snippet;
  }

  let { text, position = 'top', describe = true, class: cls = '', children }: Props = $props();

  let visible = $state(false);
  let wrapper = $state<HTMLElement>();

  const id = $props.id();

  /**
   * The box is positioned from the trigger's bounding box, fixed to the
   * viewport, rather than absolutely inside the wrapper.
   *
   * Inside the wrapper it took the wrapper's width, so a hint on an icon
   * button broke one character per line, and any ancestor that scrolls cut
   * it off: a Table's scroller is overflow-x auto, which makes its vertical
   * overflow auto as well, so a hint on a row action was clipped at the
   * header. Nothing between a fixed box and the viewport can clip it. The
   * translate carries the half of the geometry that depends on the box's own
   * size, which is not known until it renders.
   */
  const pos: Record<Position, string> = {
    top: '-translate-x-1/2 -translate-y-full',
    bottom: '-translate-x-1/2',
    left: '-translate-x-full -translate-y-1/2',
    right: '-translate-y-1/2',
  };

  /** The distance between the trigger's edge and the box. */
  const GAP = 8;

  let anchor = $state({ top: 0, left: 0 });
  let side = $state<Position>();

  const opposite: Record<Position, Position> = {
    top: 'bottom',
    bottom: 'top',
    left: 'right',
    right: 'left',
  };

  /** Keeps `c`, the center of a box of length `size`, `GAP` inside `0..max`. */
  function clamp(c: number, size: number, max: number) {
    return Math.max(GAP + size / 2, Math.min(c, max - GAP - size / 2));
  }

  /**
   * The asked side wins unless the box does not fit there and does fit on the
   * opposite one, since a hint centered on a trigger at the window's edge was
   * cut off. The box is always rendered, so its size can be read before it
   * shows.
   */
  function place() {
    const r = wrapper?.getBoundingClientRect();
    const box = document.getElementById(id);
    if (!r || !box) return;
    const w = box.offsetWidth;
    const h = box.offsetHeight;
    const vw = window.innerWidth;
    const vh = window.innerHeight;
    const fits: Record<Position, boolean> = {
      top: r.top - GAP - h >= GAP,
      bottom: r.bottom + GAP + h <= vh - GAP,
      left: r.left - GAP - w >= GAP,
      right: r.right + GAP + w <= vw - GAP,
    };
    side = !fits[position] && fits[opposite[position]] ? opposite[position] : position;
    const x = clamp(r.left + r.width / 2, w, vw);
    const y = clamp(r.top + r.height / 2, h, vh);
    switch (side) {
      case 'top':
        anchor = { top: r.top - GAP, left: x };
        break;
      case 'bottom':
        anchor = { top: r.bottom + GAP, left: x };
        break;
      case 'left':
        anchor = { top: y, left: r.left - GAP };
        break;
      case 'right':
        anchor = { top: y, left: r.right + GAP };
        break;
    }
  }

  /**
   * The area the pointer may cross between the trigger and the box, set while
   * it crosses. The box sits a gap away, so a pointer on its way to it leaves
   * both for a moment, and the hint closed before the pointer got there.
   */
  let grace = $state.raw<Point[] | null>(null);

  /**
   * Whether the pointer was last over the box rather than the trigger. It is
   * set in the capture phase: Svelte hands a bubbling pointer over to the root
   * it mounted on, and a layer between that stops it would leave this stale.
   */
  let overBox = false;

  /** Whether the pointer is a finger, which lands on a control and crosses none. */
  let touch = false;

  function close() {
    grace = null;
    visible = false;
  }

  /**
   * How long the pointer stays on the trigger before the hint opens. A pointer
   * that only crosses a trigger on its way to the control behind the hint
   * would land on the hint, which holds itself open under it and takes the
   * press. Modeled crossings of a 28 to 44 px trigger last up to 150 ms for a
   * typical mouse hand, up to 225 for a slow one and up to 335 for a very slow
   * one.
   */
  const WAIT = 300;
  let waiting: ReturnType<typeof setTimeout> | undefined;

  function show() {
    clearTimeout(waiting);
    if (closeShown !== close) closeShown?.();
    closeShown = close;
    grace = null;
    place();
    visible = true;
  }

  $effect(() => () => {
    if (closeShown === close) closeShown = undefined;
  });

  // The pointer enters again on the way back from the gap, or on reaching the
  // hint, and an open hint stays open.
  function enter() {
    if (visible || touch) return show();
    clearTimeout(waiting);
    waiting = setTimeout(show, WAIT);
  }

  // Ends the wait too. A key that moves focus into a menu would otherwise have
  // the hint open over it and take its first Escape.
  function shut() {
    clearTimeout(waiting);
    visible = false;
  }

  $effect(() => () => clearTimeout(waiting));

  // A pointer that left the window enters nothing and sends no more moves,
  // so its hint closes at once rather than waiting for it to come back.
  function leave(e: MouseEvent) {
    clearTimeout(waiting);
    const box = document.getElementById(id);
    if (!visible || !wrapper || !box || !e.relatedTarget) return close();
    grace = graceArea(
      { x: e.clientX, y: e.clientY },
      wrapper.getBoundingClientRect(),
      box.getBoundingClientRect(),
      side ?? position,
      overBox ? 'hint' : 'trigger',
    );
    if (!grace) visible = false;
  }

  /**
   * Focus opens the hint unless the reader's last input was a pointer press.
   * After a click, focus often lands by code: a dialog hands it back to its
   * opener, and a pane's fold hands it to the control that undoes it. A hint
   * opened then stayed open with the pointer somewhere else.
   */
  function showOnFocus() {
    if (!afterPointer()) show();
  }

  $effect(() => listenForInput());

  // While the pointer crosses, a move out of the area closes the hint and a
  // move onto the trigger or the box ends the crossing. A press closes it, as
  // a press on the trigger does.
  $effect(() => {
    const area = grace;
    if (!area || !visible) return;
    const move = (e: PointerEvent) => {
      if (wrapper?.contains(e.target as Node)) grace = null;
      else if (!inside({ x: e.clientX, y: e.clientY }, area)) close();
    };
    document.addEventListener('pointermove', move, { capture: true, passive: true });
    document.addEventListener('pointerdown', close, { capture: true, passive: true });
    return () => {
      document.removeEventListener('pointermove', move, { capture: true });
      document.removeEventListener('pointerdown', close, { capture: true });
    };
  });

  // A fixed box does not follow a trigger that scrolls away from under it,
  // so a scroll anywhere closes the hint rather than leaving it stranded.
  $effect(() => {
    if (!visible) return;
    const close = () => (visible = false);
    window.addEventListener('scroll', close, { capture: true, passive: true });
    return () => window.removeEventListener('scroll', close, { capture: true });
  });

  // SC 1.4.13 requires content shown on hover or focus to be dismissible
  // without moving the pointer or the focus, and a hint shown by hover sits
  // wherever the pointer rests, away from the focus. The window hears Escape
  // before any control or open dialog does, so the first press closes the
  // hint alone and the next one reaches what lies under it.
  $effect(() => {
    if (!visible) return;
    const dismiss = (e: KeyboardEvent) => {
      if (e.key !== 'Escape') return;
      e.stopPropagation();
      visible = false;
    };
    window.addEventListener('keydown', dismiss, { capture: true });
    return () => window.removeEventListener('keydown', dismiss, { capture: true });
  });

  /**
   * `role="tooltip"` on its own is inert: assistive technology reads a tooltip
   * only because the element it describes points at it. The trigger arrives as
   * a snippet, so the component cannot put the attribute on it at compile time
   * and wires it to the first focusable descendant instead. Without this the
   * text was visible to a sighted mouse user and to nobody else.
   */
  $effect(() => {
    if (!describe) return;
    const trigger = wrapper?.querySelector<HTMLElement>(
      'a[href], button, input, select, textarea, [tabindex]:not([tabindex="-1"])',
    );
    if (!trigger) return;
    trigger.setAttribute('aria-describedby', id);
    return () => trigger.removeAttribute('aria-describedby');
  });
</script>

<!-- The wrapper's own display matches with no specificity, so a display class
     the caller passes wins at every width. -->
<!-- focusin and focusout, not focus and blur. focus and blur do not bubble, so
     bound to this wrapper they never fired for the trigger inside it and the
     tooltip was unreachable by keyboard. -->
<!-- A press on the trigger closes the hint, by pointer, key or tap. What the
     press opens sits under the hint, which would take its first Escape, and
     a pointer resting on the trigger never leaves to close it. A tap fires
     its mouse events after its pointerdown, so the click closes the hint a
     tap shows. Both listen in capture, so a trigger that stops the event
     still closes its hint. -->
<!-- The wrapper is no control and only closes the hint. The trigger inside is
     what the keyboard reaches. A button or a link sends its key press here as
     a click, and Escape or moving the focus closes the hint on any other. -->
<!-- svelte-ignore a11y_click_events_have_key_events, a11y_no_static_element_interactions -->
<span
  bind:this={wrapper}
  class="relative [:where(&)]:inline-flex {cls}"
  onmouseenter={enter}
  onmouseleave={leave}
  onpointerovercapture={(e) => {
    overBox = !!document.getElementById(id)?.contains(e.target as Node);
    touch = e.pointerType === 'touch';
  }}
  onfocusin={showOnFocus}
  onfocusout={shut}
  onpointerdowncapture={shut}
  onclickcapture={shut}
>
  {@render children()}
  <!-- Always rendered, and shut with visibility rather than removed:
       aria-describedby resolves the text of a hidden element, so the trigger
       keeps a stable target. Visibility moves with the opacity and the scale,
       discretely, so the hint fades and settles on the way in and is invisible
       only once it has faded out. The translate does not move: a hint that
       flips to the far side slid across its trigger and caught the press
       aimed at it. A shown hint takes the pointer, so moving onto it does not
       dismiss it, which SC 1.4.13 also requires. A hint fading out takes
       none, so a press lands on what it covers. -->
  <span
    {id}
    role={describe ? 'tooltip' : undefined}
    aria-hidden={describe ? undefined : 'true'}
    style="top: {anchor.top}px; left: {anchor.left}px"
    class="fixed {pos[side ?? position]} z-tooltip w-max max-w-[min(16rem,calc(100vw-2rem))]
      rounded-lg border border-line bg-surface-2 px-2.5 py-1.5 text-xs text-fg shadow-popover inset-shadow-highlight
      transition-[opacity,scale,visibility] {visible
      ? 'duration-base ease-enter'
      : 'pointer-events-none invisible scale-[0.96] opacity-0 duration-fast ease-exit'}"
  >
    {text}
  </span>
</span>
