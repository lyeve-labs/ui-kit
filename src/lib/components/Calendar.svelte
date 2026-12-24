<script lang="ts" module>
  /** One item on a day. */
  export interface CalendarItem {
    /** Stable, and unique in the calendar. */
    id: string;
    label: string;
    /** The day it sits on, as `YYYY-MM-DD`. An item with no such day is not drawn. */
    date: string;
    /** Where the item leads. Left out, the item is plain text. */
    href?: string;
  }
</script>

<script lang="ts">
  /**
   * A month of days with items on them.
   *
   * The grid is one stop in the tab order. The arrow keys move between days
   * and into the month before or after, Home and End go to the ends of the
   * week, and Page Up and Page Down change the month. Tab goes on to the items
   * of the day that holds the focus, and Enter lists all of them.
   *
   * A day draws its first items and a button for the rest. Where the calendar
   * is too narrow for a label, a day draws only the button, with its count.
   */
  import ChevronLeft from '@lucide/svelte/icons/chevron-left';
  import ChevronRight from '@lucide/svelte/icons/chevron-right';
  import { tick } from 'svelte';
  import * as motion from '../motion.js';
  import { cn } from '../utils/cn.js';
  import {
    addDays,
    addMonths,
    monthGrid,
    parseISODate,
    toISODate,
    todayLocal,
    type CalendarDate,
  } from '../internal/calendar.js';
  import {
    calendarNames,
    calendarRange,
    parseMonth,
    toMonth,
    weekStart,
    type CalendarRange,
  } from '../internal/calendar-locale.js';
  import { safeHref } from '../internal/href.js';
  import { formatCount } from '../internal/number.js';
  import {
    PANEL_LIST,
    PANEL_OPTION,
    PANEL_SURFACE,
    dismissOnOutside,
    placePanel,
  } from '../internal/panel.js';
  import Button from './Button.svelte';

  interface Props {
    /** Names the calendar for a screen reader. */
    label: string;
    /** The items, in the order each day lists them. */
    items: CalendarItem[];
    /**
     * The month on screen, as `YYYY-MM`. Bindable. Left out, it is the
     * reader's current month, which a server in another zone can get wrong for
     * a day, so a page the server renders passes it.
     */
    month?: string;
    /**
     * Names the days and months, and sets the day a week starts on. Fixed
     * rather than the browser's, so the server and the browser draw the same
     * grid.
     */
    locale?: string;
    /**
     * Called when the reader changes the month, with the first and last day
     * the grid now draws, so the caller loads their items. `calendarRange`
     * gives the range of the month the page opens on.
     */
    onrangechange?: (range: CalendarRange) => void;
    /** The heading level of the month's name. 2 by default, for a calendar right under the page's title. */
    level?: 2 | 3;
    class?: string;
  }

  let {
    label,
    items,
    month = $bindable(toMonth(todayLocal())),
    locale = 'en-US',
    onrangechange,
    level = 2,
    class: klass = '',
  }: Props = $props();

  const uid = $props.id();

  /** How many items a day draws before it hides the rest behind a button. */
  const FIT = 3;

  const HEADING = 'min-w-0 text-base font-semibold text-fg';

  const view = $derived(parseMonth(month) ?? todayLocal());
  const names = $derived(calendarNames(locale));
  const weeks = $derived.by(() => {
    const cells = monthGrid(view.y, view.m, weekStart(locale));
    return Array.from({ length: 6 }, (_, week) => cells.slice(week * 7, week * 7 + 7));
  });
  const byDay = $derived.by(() => {
    const days = new Map<string, CalendarItem[]>();
    for (const item of items) {
      const day = days.get(item.date);
      if (day) day.push(item);
      else days.set(item.date, [item]);
    }
    return days;
  });

  /** Today, once the browser says which day that is. The server's own day may be another. */
  let today = $state('');
  $effect(() => {
    today = toISODate(todayLocal());
  });

  /** The day the keyboard was last on. */
  let last = $state('');
  /** The day in the tab order: that one, or today, or the first of the month. */
  const active = $derived.by(() => {
    const drawn = weeks.flat();
    const on = (iso: string) => drawn.some((cell) => toISODate(cell.date) === iso);
    if (on(last)) return last;
    const first = toISODate({ ...view, d: 1 });
    return today.startsWith(first.slice(0, 7)) ? today : first;
  });

  /** The day whose items are all listed. */
  let listed = $state('');
  let grid: HTMLTableElement | undefined = $state();
  let spoken = $state({ n: 0, text: '' });

  function cellOf(iso: string): HTMLElement | null {
    return grid?.querySelector<HTMLElement>(`[data-day="${iso}"]`) ?? null;
  }

  function show(to: { y: number; m: number }) {
    listed = '';
    month = toMonth(to);
    onrangechange?.(calendarRange(toMonth(to), locale));
  }

  /** Changes the month from a button, which keeps the focus, so the new month is said. */
  function turn(by: number) {
    const to = addMonths({ ...view, d: 1 }, by);
    if (!drawable(to)) return;
    show(to);
    spoken = { n: spoken.n + 1, text: names.month(to) };
  }

  /** `YYYY-MM-DD` spells the years 0 to 9999, and a grid reaches into the months beside its own. */
  function drawable({ y }: CalendarDate): boolean {
    return y >= 1 && y <= 9998;
  }

  /** Puts the focus on a day, in its own month when that is not the one on screen. */
  async function go(to: CalendarDate) {
    if (!drawable(to)) return;
    if (to.y !== view.y || to.m !== view.m) show(to);
    listed = '';
    last = toISODate(to);
    await tick();
    cellOf(last)?.focus();
  }

  function onkeydown(e: KeyboardEvent, date: CalendarDate, column: number) {
    if (e.defaultPrevented || e.altKey || e.ctrlKey || e.metaKey || e.shiftKey) return;
    if (e.target instanceof HTMLElement && e.target.closest('[role="dialog"]')) return;
    const forward =
      grid !== undefined && getComputedStyle(grid).direction === 'rtl' ? 'ArrowLeft' : 'ArrowRight';
    let to: CalendarDate;
    switch (e.key) {
      case 'ArrowLeft':
      case 'ArrowRight':
        to = addDays(date, e.key === forward ? 1 : -1);
        break;
      case 'ArrowUp':
        to = addDays(date, -7);
        break;
      case 'ArrowDown':
        to = addDays(date, 7);
        break;
      case 'Home':
        to = addDays(date, -column);
        break;
      case 'End':
        to = addDays(date, 6 - column);
        break;
      case 'PageUp':
        to = addMonths(date, -1);
        break;
      case 'PageDown':
        to = addMonths(date, 1);
        break;
      case 'Enter':
      case ' ':
        // An item or a button inside the day answers its own keys.
        if (e.target !== e.currentTarget) return;
        e.preventDefault();
        if (byDay.has(toISODate(date))) void list(toISODate(date));
        return;
      default:
        return;
    }
    e.preventDefault();
    void go(to);
  }

  /** Lists every item of a day, and moves the focus into the list. */
  async function list(iso: string) {
    last = iso;
    listed = iso;
    await tick();
    const panel = document.getElementById(`${uid}-list`);
    (panel?.querySelector<HTMLElement>('a[href]') ?? panel)?.focus();
  }

  /** Closes the list. The focus inside it goes back to the day. */
  function close() {
    const inside = document.getElementById(`${uid}-list`)?.contains(document.activeElement);
    if (inside) cellOf(listed)?.focus();
    listed = '';
  }
</script>

{#snippet entry(item: CalendarItem, look: string, tabindex: number | undefined)}
  {#if item.href}
    <a href={safeHref(item.href)} title={item.label} {tabindex} class={look}>{item.label}</a>
  {:else}
    <span title={item.label} class={look}>{item.label}</span>
  {/if}
{/snippet}

<div class={cn('@container', klass)}>
  <div class="mb-3 flex items-center justify-between gap-2">
    {#if level === 2}
      <h2 id="{uid}-month" class={HEADING}>{names.month({ ...view, d: 1 })}</h2>
    {:else}
      <h3 id="{uid}-month" class={HEADING}>{names.month({ ...view, d: 1 })}</h3>
    {/if}
    <div class="flex shrink-0 gap-1">
      <Button variant="ghost" size="icon" aria-label="Previous month" onclick={() => turn(-1)}>
        <ChevronLeft size={16} class="rtl:-scale-x-100" />
      </Button>
      <Button variant="ghost" size="icon" aria-label="Next month" onclick={() => turn(1)}>
        <ChevronRight size={16} class="rtl:-scale-x-100" />
      </Button>
    </div>
  </div>

  <table
    bind:this={grid}
    role="grid"
    aria-label={label}
    aria-describedby="{uid}-month"
    class="w-full table-fixed border-separate border-spacing-0 rounded-card border border-line bg-surface"
  >
    <thead>
      <tr>
        {#each weeks[0] as { date } (names.weekday(date))}
          <th
            scope="col"
            abbr={names.weekday(date)}
            class="truncate px-1 py-2 text-center text-xs font-medium text-faint @2xl:px-2 @2xl:text-start"
          >
            {names.weekdayShort(date)}
          </th>
        {/each}
      </tr>
    </thead>
    <tbody>
      {#each weeks as week, w (w)}
        <tr>
          {#each week as { date, outside }, d (d)}
            {@const iso = toISODate(date)}
            {@const day = byDay.get(iso) ?? []}
            {@const tab = iso === active ? 0 : -1}
            <td
              role="gridcell"
              data-day={iso}
              tabindex={tab}
              aria-current={iso === today ? 'date' : undefined}
              onfocusin={() => (last = iso)}
              onfocusout={(e) => {
                const to = e.relatedTarget;
                if (listed === iso && to instanceof Node && !e.currentTarget.contains(to)) {
                  listed = '';
                }
              }}
              onkeydown={(e) => onkeydown(e, date, d)}
              use:dismissOnOutside={{
                open: listed === iso,
                onoutside: () => (listed = ''),
                onescape: close,
              }}
              class="relative h-16 border-t border-line p-1 align-top outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-focus @2xl:h-35 @2xl:coarse:h-55 {d >
              0
                ? 'border-s'
                : ''} {w === 5 && d === 0 ? 'rounded-es-card' : ''} {w === 5 && d === 6
                ? 'rounded-ee-card'
                : ''} {outside ? 'bg-surface-2' : ''}"
            >
              <span id="{uid}-{iso}" class="sr-only">{names.day(date)}</span>
              <span
                aria-hidden="true"
                class="mx-auto flex h-6 w-6 items-center justify-center rounded-full text-xs @2xl:mx-0 {iso ===
                today
                  ? 'bg-brand font-semibold text-ink'
                  : outside
                    ? 'text-faint'
                    : 'text-fg'}"
              >
                {names.number(date)}
              </span>
              {#if day.length > 0}
                <ul class="mt-0.5 hidden flex-col gap-0.5 @2xl:flex">
                  {#each day.slice(0, FIT) as item (item.id)}
                    <li class="min-w-0">
                      {@render entry(
                        item,
                        `block truncate rounded-md bg-brand/10 px-1.5 py-1 text-xs text-fg ${
                          item.href
                            ? 'transition-colors outline-none hover:bg-brand/20 focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-focus coarse:py-3.5'
                            : ''
                        }`,
                        tab,
                      )}
                    </li>
                  {/each}
                </ul>
                <button
                  type="button"
                  tabindex={tab}
                  aria-haspopup="dialog"
                  aria-expanded={listed === iso}
                  aria-describedby="{uid}-{iso}"
                  onclick={() => (listed === iso ? close() : void list(iso))}
                  class="mt-0.5 min-h-6 w-full rounded-md px-1 text-center text-xs font-medium text-muted transition-colors outline-none hover:bg-surface-2 hover:text-fg focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-focus coarse:min-h-control @2xl:px-1.5 @2xl:text-start {day.length >
                  FIT
                    ? ''
                    : '@2xl:hidden'}"
                >
                  <span class="@2xl:hidden">
                    {formatCount(day.length)}
                    <span class="sr-only">{day.length === 1 ? 'item' : 'items'}</span>
                  </span>
                  <span class="hidden @2xl:inline">{formatCount(day.length - FIT)} more</span>
                </button>
              {/if}
              {#if listed === iso}
                <div
                  id="{uid}-list"
                  role="dialog"
                  aria-label={names.day(date)}
                  tabindex="-1"
                  use:placePanel
                  transition:motion.popover|global
                  class="{PANEL_SURFACE} start-0 w-64 outline-none focus-visible:ring-2 focus-visible:ring-focus"
                >
                  <p class="px-3 pt-2 text-xs font-medium text-faint">{names.day(date)}</p>
                  <ul data-panel-list class={PANEL_LIST}>
                    {#each day as item (item.id)}
                      <li>
                        {@render entry(
                          item,
                          item.href
                            ? `${PANEL_OPTION} wrap-anywhere`
                            : 'block px-2 py-2 text-sm wrap-anywhere',
                          undefined,
                        )}
                      </li>
                    {/each}
                  </ul>
                </div>
              {/if}
            </td>
          {/each}
        </tr>
      {/each}
    </tbody>
  </table>

  <!-- A div with no role, because Orca speaks nothing inserted into a status role. -->
  <div aria-live="polite" class="sr-only">
    {#key spoken.n}<span>{spoken.text}</span>{/key}
  </div>
</div>
