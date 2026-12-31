<script lang="ts" module>
  import type { BoardCard } from '../internal/board.js';

  /** A move the board asks the caller to make. */
  export interface BoardMove<C extends BoardCard> {
    card: C;
    /** The id of the column the card leaves. The same as `to` for a move within one. */
    from: string;
    /** The id of the column the card goes to. */
    to: string;
    /**
     * The card's place in the target column, among the cards loaded there.
     * With `reorder` off it is only where the board draws the card until
     * `columns` says otherwise.
     */
    index: number;
  }
</script>

<script lang="ts" generics="C extends BoardCard">
  /**
   * Columns of cards a person moves between and within them, by dragging a
   * card's handle, from the handle's menu, or by pressing Alt with an arrow
   * key.
   *
   * The gesture is SortableList's: a mouse lifts a card once it moves a few
   * pixels, a finger once it has rested on the handle, and Escape or a second
   * finger puts the card back. Alt with the up or down arrow moves the card
   * that holds the focus within its column, and Alt with the left or right
   * arrow moves it to the next column on that side that takes it. The focus
   * stays on the card, also when the caller's reload draws the card again, and
   * goes to the heading of the column it went to when the card is gone.
   *
   * A move is a request. The card goes to its new place at once and shows that
   * it is waiting, and nothing says the move was made until `onmove` resolves.
   * When `onmove` rejects, the card goes back and an alert says why.
   *
   * Columns scroll sideways inside the board. Give the board a height through
   * `class` and each column scrolls its own cards. Without one the columns
   * grow with their cards.
   */
  import GripVertical from '@lucide/svelte/icons/grip-vertical';
  import { flushSync, onDestroy, tick, type Snippet } from 'svelte';
  import * as motion from '../motion.js';
  import { cn } from '../utils/cn.js';
  import { locate, place, refusalText, standing } from '../internal/board.js';
  import type { BoardColumn, Placement } from '../internal/board.js';
  import { createLift, scrollBounds, scrollParent } from '../internal/lift.svelte.js';
  import { formatCount } from '../internal/number.js';
  import { HOLD_SLOP_PX, edgePull } from '../internal/reorder.js';
  import { createScrollFades } from '../internal/scroll-fades.svelte.js';
  import ScrollFades from '../internal/ScrollFades.svelte';
  import Alert from './Alert.svelte';
  import Badge from './Badge.svelte';
  import Button from './Button.svelte';
  import Dropdown from './Dropdown.svelte';

  interface Props {
    /** The columns, in order. Bind them and an accepted move writes the new order back. */
    columns: BoardColumn<C>[];
    /** Names the board for a screen reader. */
    label: string;
    /**
     * Makes a move. Resolve once it is saved, after any reload of `columns`.
     * Reject with a string or an Error whose message is a sentence for the
     * reader, and the card goes back with that sentence shown. After any other
     * rejection, such as a dropped connection, the card goes back and the
     * reader is told to check whether the change was saved.
     */
    onmove: (move: BoardMove<C>) => Promise<void> | void;
    /**
     * Loads more cards into the column with this id. Resolve once `columns`
     * holds them, or reject with a sentence as `onmove` does. A column offers
     * it while its `count` is more than the cards it holds.
     */
    onloadmore?: (column: string) => Promise<void> | void;
    /** Draws a card's content beside its handle. */
    card: Snippet<[C]>;
    /** The heading level of the columns' names. 2 by default, for a board right under the page's title. */
    level?: 2 | 3;
    /**
     * The ids of the other columns a card may move to, given the card and the
     * id of the column it is in. The menu, the keys and a drag offer no other.
     * Left out, a card may move to every column.
     */
    targets?: (card: C, from: string) => readonly string[];
    /** Lets a reader choose a card's place within a column. Turn it off when the order is not theirs to set. */
    reorder?: boolean;
    /** Draws the cards without handles, so nothing moves them. */
    readonly?: boolean;
    class?: string;
  }

  let {
    columns = $bindable(),
    label,
    onmove,
    onloadmore,
    card,
    level = 2,
    targets,
    reorder = true,
    readonly = false,
    class: klass = '',
  }: Props = $props();

  const uid = $props.id();

  /** A move laid over the caller's columns until they hold it. */
  interface Move extends Placement {
    /** Accepted, and waiting for an earlier move's answer before it is written back. */
    done: boolean;
  }

  /** A lifted card, following the pointer. */
  interface Drag {
    id: string;
    /** Where the pointer lifted it. */
    startX: number;
    startY: number;
    /** Where the pointer holds the card, measured from its corner. */
    grabX: number;
    grabY: number;
    width: number;
    height: number;
    /** What the card's fixed position is measured from. */
    originX: number;
    originY: number;
    x: number;
    y: number;
    /** Where it would land, or null once it is on its way back. */
    to: { column: string; index: number } | null;
  }

  let moves = $state.raw<Move[]>([]);
  /** What the reader sees: the caller's columns with every unanswered move made. */
  const shown = $derived(moves.reduce((now: BoardColumn<C>[], move) => place(now, move), columns));
  const waiting = $derived(new Set(moves.filter((m) => !m.done).map((m) => m.card)));

  /** Moves that failed. One with no `text` got no answer, and may have been saved. */
  let refusals = $state.raw<{ id: string; label: string; text: string }[]>([]);
  let loads = $state<Record<string, { busy: boolean; error: string }>>({});
  let drag = $state<Drag | null>(null);
  let settling: (() => void) | null = null;
  let spoken = $state({ n: 0, text: '' });
  let root: HTMLElement | undefined = $state();
  let scroller: HTMLElement | undefined = $state();
  const fades = createScrollFades();

  function say(text: string) {
    if (text) spoken = { n: spoken.n + 1, text };
  }

  /** Two frames after a change of focus, or a screen reader drops the sentence for it. */
  function sayAfterFocus(text: string) {
    requestAnimationFrame(() => requestAnimationFrame(() => say(text)));
  }

  function columnNode(id: string): HTMLElement | undefined {
    const all = scroller?.querySelectorAll<HTMLElement>('[data-board-column]') ?? [];
    return [...all].find((node) => node.dataset.boardColumn === id);
  }

  function listNode(column: string): HTMLElement | null {
    return columnNode(column)?.querySelector('ul') ?? null;
  }

  /** The nodes of a column's cards by id, without one still fading out of it. */
  function cardNodes(column: BoardColumn<C>): Map<string, HTMLElement> {
    const held = new Set(column.cards.map((c) => c.id));
    const nodes = new Map<string, HTMLElement>();
    for (const node of (listNode(column.id)?.children ?? []) as Iterable<HTMLElement>) {
      const id = node.dataset.boardCard;
      if (id !== undefined && held.has(id)) nodes.set(id, node);
    }
    return nodes;
  }

  function cardNode(id: string): HTMLElement | undefined {
    const at = locate(shown, id);
    return at ? cardNodes(shown[at.column]).get(id) : undefined;
  }

  function handleOf(id: string): HTMLElement | null {
    return cardNode(id)?.querySelector<HTMLElement>('[data-handle]') ?? null;
  }

  function headingOf(column: string): HTMLElement | null {
    return columnNode(column)?.querySelector<HTMLElement>('h2, h3') ?? null;
  }

  /**
   * The focus a moved card is owed: the card, the column it went to, or came
   * from once the move is refused, and what held the focus in it. A move draws
   * the card anew, and so does the caller's reload, which can also put the
   * focus on the page itself. Any of them can come after the answer, so the
   * debt stands until the reader goes elsewhere.
   */
  let owed: { card: string; column: string; element: Element } | null = null;

  function onfocusin(e: FocusEvent) {
    const to = e.target;
    if (!owed || !(to instanceof Element) || to === document.body) return;
    if (cardNode(owed.card)?.contains(to)) owed.element = to;
    else if (to !== headingOf(owed.column)) owed = null;
  }

  $effect(() => {
    // An answer can leave the cards as they are, so `moves` is read as well.
    void [moves, shown];
    if (!owed) return;
    const node = cardNode(owed.card);
    if (node?.contains(document.activeElement)) return;
    const home = node?.contains(owed.element) ? owed.element : handleOf(owed.card);
    const target = node ? home : headingOf(owed.column);
    // The heading keeps a focus it has, or each redraw would scroll back to it.
    if (target === document.activeElement) return;
    if (target instanceof HTMLElement) target.focus();
    // A focus alone leaves a card in the next column half off the screen.
    (node ?? target)?.scrollIntoView?.({ block: 'nearest', inline: 'nearest' });
  });

  /** The other columns a card may move to. */
  function reach(item: C, from: BoardColumn<C>): BoardColumn<C>[] {
    const ids = targets?.(item, from.id);
    return shown.filter((c) => c.id !== from.id && (!ids || ids.includes(c.id)));
  }

  /** Whether nothing the reader can ask for would move a card. */
  function fixed(item: C, from: BoardColumn<C>): boolean {
    return !(reorder && from.cards.length > 1) && reach(item, from).length === 0;
  }

  /** Lays a move over the columns and asks the caller to make it. */
  async function request(id: string, to: string, index: number) {
    const at = locate(shown, id);
    const target = shown.find((column) => column.id === to);
    if (!at || !target) return;
    const from = shown[at.column];
    const moved = from.cards[at.index];
    if (waiting.has(id)) return say(`${moved.label} is still being moved.`);
    if (from.id === to && at.index === index) return;
    const rest = target.cards.filter((c) => c.id !== id);
    const move: Move = {
      card: id,
      from: from.id,
      to,
      index,
      before: rest[index]?.id ?? null,
      done: false,
    };
    refusals = refusals.filter((r) => r.id !== id);
    const focused = document.activeElement;
    if (focused && cardNode(id)?.contains(focused)) {
      owed = { card: id, column: to, element: focused };
    }
    moves = [...moves, move];
    try {
      await onmove({ card: moved, from: from.id, to, index });
    } catch (reason) {
      const text = refusalText(reason);
      refusals = [...refusals, { id, label: moved.label, text }];
      if (owed?.card === id) owed.column = from.id;
      answer(move, false);
      await tick();
      // The alert says all that is known when no answer came. The card is drawn
      // where it was, but the saved move may have put it elsewhere.
      const where = text && whereabouts(id);
      return sayAfterFocus(where && `${moved.label} is back ${reorder ? 'at' : 'in'} ${where}.`);
    }
    answer(move, true);
    await tick();
    sayAfterFocus(`${moved.label} moved to ${whereabouts(id) || target.label}.`);
  }

  /** Where a card is, as the live region says it: its place only when the reader can choose one. */
  function whereabouts(id: string): string {
    const at = locate(shown, id);
    return at && !reorder ? shown[at.column].label : standing(shown, id);
  }

  /**
   * Takes a refused move away, or writes an accepted one back. Accepted moves
   * are written in the order they were asked for, so one answered early waits
   * for those before it and the cards never trade places on the way.
   */
  function answer(move: Move, accepted: boolean) {
    if (accepted) move.done = true;
    let left = accepted ? moves.slice() : moves.filter((m) => m !== move);
    let next = columns;
    while (left[0]?.done) {
      next = place(next, left[0]);
      left = left.slice(1);
    }
    if (next !== columns) columns = next;
    moves = left;
  }

  /** Moves a card up or down its column. */
  function along(id: string, by: number) {
    const at = locate(shown, id);
    if (!at) return;
    const { id: column, label: name, cards } = shown[at.column];
    if (!reorder) return say(`Cards keep their order in ${name}.`);
    const to = at.index + by;
    if (to < 0) return say(`${cards[at.index].label} is already first in ${name}.`);
    if (to >= cards.length) return say(`${cards[at.index].label} is already last in ${name}.`);
    void request(id, column, to);
  }

  /** Moves a card to the next column on one side that takes it. */
  function across(id: string, by: 1 | -1) {
    const at = locate(shown, id);
    if (!at) return;
    const from = shown[at.column];
    const moved = from.cards[at.index];
    let next = at.column + by;
    if (!shown[next]) {
      return say(`${moved.label} is already in the ${by < 0 ? 'first' : 'last'} column.`);
    }
    const open = reach(moved, from);
    while (shown[next] && !open.includes(shown[next])) next += by;
    if (!shown[next]) return say(`${moved.label} cannot move to a column on that side.`);
    enter(id, shown[next]);
  }

  /** Moves a card into another column, at the height it has now or at the end of a shorter one. */
  function enter(id: string, column: BoardColumn<C>) {
    const at = locate(shown, id);
    if (at) void request(id, column.id, Math.min(at.index, column.cards.length));
  }

  function typing(target: EventTarget | null): boolean {
    return (
      target instanceof HTMLElement &&
      (target.isContentEditable || target.matches('input, textarea, select, [role="textbox"]'))
    );
  }

  /**
   * Moves the card on Alt and an arrow, and says whether it took the key. It
   * takes every one of them, a move off the board's edge too, because Alt and
   * the left arrow would otherwise leave the page.
   */
  function keyMove(e: KeyboardEvent, id: string): boolean {
    if (readonly || e.defaultPrevented) return false;
    if (!e.altKey || e.ctrlKey || e.metaKey || e.shiftKey) return false;
    if (!/^Arrow(Up|Down|Left|Right)$/.test(e.key) || typing(e.target)) return false;
    e.preventDefault();
    const at = locate(shown, id);
    if (drag || !at) return true;
    if (e.key === 'ArrowUp') along(id, -1);
    else if (e.key === 'ArrowDown') along(id, 1);
    else {
      const rtl = root !== undefined && getComputedStyle(root).direction === 'rtl';
      across(id, (e.key === 'ArrowRight') === rtl ? -1 : 1);
    }
    return true;
  }

  function fromHandle(e: KeyboardEvent): boolean {
    return e.target instanceof HTMLElement && e.target.hasAttribute('data-handle');
  }

  /** The handle's menu, read only while it is open. */
  function menu(id: string) {
    const at = locate(shown, id);
    if (!at) return [];
    const from = shown[at.column];
    const moved = from.cards[at.index];
    const places = [
      { label: 'Move up', disabled: at.index === 0, onclick: () => along(id, -1) },
      {
        label: 'Move down',
        disabled: at.index === from.cards.length - 1,
        onclick: () => along(id, 1),
      },
    ];
    const rows = [
      ...(reorder ? places : []),
      ...reach(moved, from).map((column) => ({
        label: `Move to ${column.label}`,
        disabled: false,
        onclick: () => enter(id, column),
      })),
    ];
    if (rows.some((row) => !row.disabled)) return rows;
    return [{ label: 'This card cannot be moved', disabled: true, onclick: () => {} }];
  }

  const lift = createLift({
    lift(id, x, y) {
      settling?.();
      const at = locate(shown, id);
      const node = cardNode(id)?.firstElementChild;
      if (!at || !node || waiting.has(id)) return false;
      const from = shown[at.column];
      if (fixed(from.cards[at.index], from)) return false;
      const box = node.getBoundingClientRect();
      drag = {
        id,
        startX: x,
        startY: y,
        grabX: x - box.left,
        grabY: y - box.top,
        width: box.width,
        height: box.height,
        originX: 0,
        originY: 0,
        x: 0,
        y: 0,
        to: { column: shown[at.column].id, index: at.index },
      };
      // A fixed box is measured from the window, or from an ancestor with a
      // transform. Its own place at rest says which.
      flushSync();
      const origin = node.getBoundingClientRect();
      drag.originX = origin.left;
      drag.originY = origin.top;
      drag.x = box.left - origin.left;
      drag.y = box.top - origin.top;
      return true;
    },
    follow,
    scroll,
    drop() {
      const at = drag && locate(shown, drag.id);
      if (!drag?.to || !at) return void (drag = null);
      const { id, to } = drag;
      if (shown[at.column].id === to.column && at.index === to.index) return settle();
      drag = null;
      void request(id, to.column, to.index);
    },
    cancel: settle,
  });

  /** Moves the lifted card to the pointer and works out where it would land. */
  function follow(x: number, y: number) {
    const d = drag;
    const at = d && locate(shown, d.id);
    if (!d || !at) return;
    d.x = x - d.grabX - d.originX;
    d.y = y - d.grabY - d.originY;
    // The column under the pointer, or the nearest one on either side of it.
    let over: BoardColumn<C> | undefined;
    let nearest = Infinity;
    for (const column of shown) {
      const box = columnNode(column.id)?.getBoundingClientRect();
      if (!box) continue;
      const away = Math.max(box.left - x, x - box.right, 0);
      if (away < nearest) [over, nearest] = [column, away];
    }
    if (!over) return;
    const home = shown[at.column];
    let index = at.index;
    if (over !== home && !reach(home.cards[at.index], home).includes(over)) {
      // Dropped on a column that does not take it, the card goes back.
      over = home;
    } else if (reorder) {
      const nodes = cardNodes(over);
      const rest = over.cards.filter((c) => c.id !== d.id);
      index = rest.findIndex((c) => {
        const box = nodes.get(c.id)?.getBoundingClientRect();
        return box !== undefined && y < box.top + box.height / 2;
      });
      if (index < 0) index = rest.length;
    } else if (over !== home) {
      index = Math.min(index, over.cards.length);
    }
    if (d.to?.column !== over.id || d.to.index !== index) d.to = { column: over.id, index };
  }

  /**
   * Scrolls the board sideways, and the column under the pointer or the page
   * up and down. Only toward the side the card has been carried to, because a
   * handle sits near its column's edge and a card lifted there would set the
   * board moving on its own.
   */
  function scroll(x: number, y: number): boolean {
    if (!drag?.to || !scroller) return false;
    const toward = (pull: number, traveled: number) =>
      Math.sign(pull) === Math.sign(traveled) && Math.abs(traveled) > HOLD_SLOP_PX ? pull : 0;
    const board = scroller.getBoundingClientRect();
    const right = toward(edgePull(x, board.left, board.right), x - drag.startX);
    const list = listNode(drag.to.column);
    const tall = list && list.scrollHeight > list.clientHeight ? list : scrollParent(scroller);
    const bounds = scrollBounds(tall);
    const down = toward(edgePull(y, bounds.top, bounds.bottom), y - drag.startY);
    if (right !== 0) scroller.scrollLeft += right;
    if (down !== 0) tall.scrollTop += down;
    return right !== 0 || down !== 0;
  }

  /** Eases a card that did not move back to its place. */
  function settle() {
    const d = drag;
    const home = d ? cardNode(d.id) : undefined;
    if (!d || !home) return void (drag = null);
    d.to = null;
    const box = home.getBoundingClientRect();
    const { x, y } = d;
    const dx = box.left - d.originX - x;
    const dy = box.top - d.originY - y;
    const done = () => {
      settling = null;
      drag = null;
    };
    const stop = motion.glide(
      home,
      'base',
      (p) => {
        if (!drag) return;
        drag.x = x + dx * p;
        drag.y = y + dy * p;
      },
      done,
    );
    if (drag) {
      settling = () => {
        stop();
        done();
      };
    }
  }

  onDestroy(() => settling?.());

  async function loadMore(column: BoardColumn<C>) {
    const { id, label: name } = column;
    if (!onloadmore || loads[id]?.busy) return;
    const before = column.cards.length;
    const button = document.activeElement;
    loads[id] = { busy: true, error: '' };
    try {
      await onloadmore(id);
    } catch (reason) {
      loads[id] = { busy: false, error: refusalText(reason) || 'Try again.' };
      return;
    }
    loads[id] = { busy: false, error: '' };
    await tick();
    const now = shown.find((c) => c.id === id);
    const added = (now?.cards.length ?? 0) - before;
    if (!now || added <= 0) return;
    // The button goes once every card is here, so its focus moves on to the
    // first card it brought.
    const lost = button instanceof HTMLElement && !columnNode(id)?.contains(button);
    if (lost && document.activeElement === document.body) handleOf(now.cards[before].id)?.focus();
    sayAfterFocus(`${formatCount(added)} more loaded in ${name}.`);
  }

  /**
   * The line that marks where the lifted card would land, and which card draws
   * it. No card does in an empty column, or when only the column is chosen.
   */
  const line = $derived.by(() => {
    const at = drag?.to ? locate(shown, drag.id) : null;
    if (!drag?.to || !at) return null;
    const { column, index } = drag.to;
    if (shown[at.column].id === column && at.index === index) return null;
    const rest = shown.find((c) => c.id === column)?.cards.filter((c) => c.id !== drag?.id) ?? [];
    if (!reorder || rest.length === 0) return { column, card: null, edge: 'before' as const };
    return index < rest.length
      ? { column, card: rest[index].id, edge: 'before' as const }
      : { column, card: rest[rest.length - 1].id, edge: 'after' as const };
  });

  const keys = $derived(
    `Press Alt with ${reorder ? 'an arrow key' : 'the left or right arrow key'} to move a card, or Enter for a menu.`,
  );

  const HEADING = 'min-w-0 text-sm font-semibold wrap-anywhere text-fg';

  // Tailwind reads class names from source, so each edge spells its line out.
  const LINE = {
    before:
      'before:absolute before:inset-x-0 before:-top-1.25 before:h-0.5 before:rounded-full before:bg-brand',
    after:
      'after:absolute after:inset-x-0 after:-bottom-1.25 after:h-0.5 after:rounded-full after:bg-brand',
    empty:
      'before:absolute before:inset-x-2 before:top-1 before:h-0.5 before:rounded-full before:bg-brand',
  } as const;
</script>

<svelte:document {onfocusin} onpointerdowncapture={() => (owed = null)} />

<div bind:this={root} class={cn('relative flex min-h-0 min-w-0 flex-col gap-3', klass)}>
  {#each refusals as refusal (refusal.id)}
    <Alert
      tone="danger"
      title={refusal.text
        ? `Could not move ${refusal.label}.`
        : `Could not confirm the move of ${refusal.label}.`}
      dismissible
      ondismiss={() => (refusals = refusals.filter((r) => r !== refusal))}
    >
      {refusal.text || 'Check whether your change was saved, then try again.'}
    </Alert>
  {/each}

  <div class="relative isolate flex min-h-0 flex-1 flex-col">
    <!-- Every card holds a control, so the keyboard reaches a board with one.
         A board with none, or one nobody may move the cards of, takes the
         focus itself, or no key could scroll it. -->
    <!-- svelte-ignore a11y_no_noninteractive_tabindex -->
    <div
      bind:this={scroller}
      use:fades.track
      {@attach !readonly && lift.still}
      role="group"
      aria-label={label}
      tabindex={!readonly && shown.some((column) => column.cards.length > 0) ? undefined : 0}
      class="relative flex min-h-0 flex-1 flex-col overflow-x-auto overscroll-x-contain"
    >
      <div class="flex min-h-0 w-max min-w-full flex-1 gap-3">
        {#each shown as column (column.id)}
          {@const load = loads[column.id]}
          <div
            data-board-column={column.id}
            role="group"
            aria-label="{column.label}, {column.mark ? `${column.mark}, ` : ''}{formatCount(
              column.count,
            )} {column.count === 1 ? 'card' : 'cards'}"
            class="flex min-h-0 w-72 grow flex-col rounded-card border bg-surface-2 transition-colors {line?.column ===
            column.id
              ? reorder
                ? 'border-line-strong'
                : 'border-brand'
              : 'border-line'}"
          >
            <div class="flex items-center gap-2 px-3 pt-3 pb-1">
              {#if level === 2}
                <h2 tabindex="-1" class={HEADING}>{column.label}</h2>
              {:else}
                <h3 tabindex="-1" class={HEADING}>{column.label}</h3>
              {/if}
              {#if column.mark}<Badge class="max-w-1/2">{column.mark}</Badge>{/if}
              <!-- The column's name says the count, with what it counts. -->
              <span aria-hidden="true" class="ms-auto shrink-0">
                <Badge>{formatCount(column.count)}</Badge>
              </span>
            </div>
            <ul
              class="relative flex min-h-48 flex-1 flex-col gap-2 overflow-y-auto overscroll-y-contain p-2 {reorder &&
              line?.column === column.id &&
              line.card === null
                ? LINE.empty
                : ''}"
            >
              {#each column.cards as item (item.id)}
                {@const held = drag?.id === item.id ? drag : null}
                {@const busy = waiting.has(item.id)}
                <!-- The card hears Alt and an arrow from whatever holds the
                     focus inside it. The handle's keys are taken on the way
                     down, before its menu opens on an arrow, and the rest on
                     the way up, after a control in the card has had its
                     chance to take them. -->
                <!-- svelte-ignore a11y_no_noninteractive_element_interactions -->
                <li
                  data-board-card={item.id}
                  transition:motion.fade|global
                  animate:motion.reorder
                  class="relative {line?.column === column.id && line.card === item.id
                    ? LINE[line.edge]
                    : ''}"
                  style:height={held ? `${held.height}px` : undefined}
                  onkeydowncapture={(e) => {
                    if (fromHandle(e) && keyMove(e, item.id)) e.stopPropagation();
                  }}
                  onkeydown={(e) => {
                    if (!fromHandle(e)) keyMove(e, item.id);
                  }}
                >
                  <div
                    class="flex items-start gap-1 rounded-lg border border-line bg-surface py-1.5 pe-3 {readonly
                      ? 'ps-3'
                      : 'ps-1.5'} {held
                      ? 'fixed start-0 top-0 z-dropdown shadow-popover'
                      : 'shadow-raised'}"
                    style:width={held ? `${held.width}px` : undefined}
                    style:translate={held ? `${held.x}px ${held.y}px` : undefined}
                  >
                    {#if !readonly}
                      <Dropdown items={menu(item.id)} align="left" class="shrink-0">
                        {#snippet trigger({ toggle, attrs })}
                          <Button
                            variant="ghost"
                            size="icon"
                            {...attrs}
                            data-handle
                            aria-label="Move {item.label}"
                            aria-describedby="{uid}-{fixed(item, column) ? 'fixed' : 'keys'}"
                            hint={false}
                            loading={busy}
                            class="[-webkit-touch-callout:none] {held
                              ? 'cursor-grabbing'
                              : 'cursor-grab'}"
                            onclick={(e: MouseEvent) => {
                              if (lift.clicked(e)) toggle();
                            }}
                            onpointerdown={(e: PointerEvent) => {
                              if (!busy) lift.press(e, item.id);
                            }}
                            onpointermove={lift.move}
                            oncontextmenu={(e: MouseEvent) => {
                              if (lift.held) e.preventDefault();
                            }}
                          >
                            <GripVertical size={16} />
                          </Button>
                        {/snippet}
                      </Dropdown>
                    {/if}
                    <div class="min-w-0 flex-1 py-1.5 text-sm wrap-anywhere text-fg">
                      {@render card(item)}
                    </div>
                  </div>
                </li>
              {/each}
            </ul>
            {#if load?.error}
              <Alert tone="danger" title="Could not load more." class="mx-2 mb-2">
                {load.error}
              </Alert>
            {/if}
            {#if onloadmore && column.count > column.cards.length}
              <div class="px-2 pb-2">
                <Button
                  variant="ghost"
                  size="sm"
                  full
                  hint={false}
                  aria-label="Load more in {column.label}"
                  loading={load?.busy ?? false}
                  onclick={() => loadMore(column)}
                >
                  Load more
                </Button>
              </div>
            {/if}
          </div>
        {/each}
      </div>
    </div>
    <ScrollFades before={fades.before} after={fades.after} testId="board" />
  </div>

  {#if !readonly}
    <p id="{uid}-keys" class="sr-only">{keys}</p>
    <p id="{uid}-fixed" class="sr-only">This card cannot be moved.</p>
  {/if}
  <!-- A div with no role, because Orca speaks nothing inserted into a status
       role. Each sentence gets a node of its own, so one that repeats is
       spoken again. -->
  <div aria-live="polite" class="sr-only">
    {#key spoken.n}<span>{spoken.text}</span>{/key}
  </div>
</div>
