<script lang="ts">
  import { assertLinked, safeHref } from '../internal/href.js';
  import { formatCount } from '../internal/number.js';
  import { createScrollFades } from '../internal/scroll-fades.svelte.js';
  import ScrollFades from '../internal/ScrollFades.svelte';
  import { panelId, tabId } from '../internal/tab-panel.js';
  import { TOUCH_GROW } from '../internal/touch.js';

  type Tab = { id: string; label: string; count?: number };

  type Shared = {
    /** The id of the selected tab. With links, the id of the page that is open. */
    active: string;
    class?: string;
    /**
     * The strip sits in a header row that draws the rule under it, as a
     * SplitPane's `header` does. It draws no rule of its own, which put a
     * second line under the tabs, and the tabs take the row's height, so the
     * row stays as tall as one without tabs.
     */
    inHeader?: boolean;
  };

  /*
   * Two shapes, so the type check refuses a strip that could never work. A
   * strip of buttons changes tab only through onchange, since active is the
   * caller's, so it requires one. A strip of links is a nav, and a nav is
   * named, so it requires label.
   */
  type Links = Shared & {
    /** The tabs in order, each a link to its page. `count` draws a number after the label. */
    items: (Tab & { href: string })[];
    /** Names the strip's nav among the other navs on the page. */
    label: string;
    /** A link opens a page, so it has no panel to name. */
    id?: undefined;
    /** Not called: following a link reports nothing. The page it opens does. */
    onchange?: (id: string) => void;
  };

  type Buttons = Shared & {
    /** The tabs in order. `count` draws a number after the label. */
    items: (Tab & { href?: undefined })[];
    /** Names the tablist, for a page with more than one strip. */
    label?: string;
    /**
     * The tablist's id, which also points each tab at the panel it opens.
     * Spread `tabPanel(id, tab)` on each panel. The other panels may be left
     * undrawn, but the selected tab's panel has to be on the page, so a strip
     * whose panel folds away passes an id only while it is open.
     */
    id?: string;
    onchange: (id: string) => void;
  };

  let {
    items,
    active,
    class: cls = '',
    inHeader = false,
    label = undefined,
    id = undefined,
    onchange = undefined,
  }: Links | Buttons = $props();

  /*
   * Link mode when every tab carries an href, for a strip whose tabs each open
   * a page. A link opens in a new tab on a middle click and works before any
   * script has loaded, where a button did nothing. It is a link and not a tab:
   * no panel belongs to it, so the strip is a nav, the tabs carry no tab role,
   * and the open page is marked with aria-current. A strip that mixes the two
   * is refused, as FilterChips and SegmentedControl refuse one.
   */
  const linked = $derived(assertLinked(items, 'Tabs'));

  /*
   * The strip scrolls sideways when the tabs do not fit, and says so.
   *
   * It neither wrapped nor scrolled: five tabs are 480px, and at 400px the
   * fifth was past the edge with nothing on screen to say a fifth existed.
   * Wrapping was the workaround, and a wrapped strip breaks the one line the
   * underline runs along. A tab never breaks inside its own label.
   *
   * The scrollbar is not drawn. A strip of tabs with a bar under it reads as
   * a second rule under the real one. The fades carry the same message, the
   * arrow keys reach every tab, and the active tab is scrolled into view when
   * it changes.
   */
  let scroller: HTMLElement | undefined = $state();
  const fades = createScrollFades();

  /*
   * The tab for the active id is brought into view when the id changes, so a
   * page that opens on its fifth tab does not open on a strip that hides it.
   * Only the strip's own offset moves. scrollIntoView moves every scroll box
   * above the tab, the page among them, so a strip below the fold pulled the
   * page down to it as soon as it mounted. A test DOM lays nothing out, so
   * every box is empty and nothing moves. The strip reveals the tab from the
   * resize callback below, once the browser has laid it out.
   */
  function reveal(tab: HTMLElement) {
    const el = scroller;
    if (!el) return;
    const box = el.getBoundingClientRect();
    const at = tab.getBoundingClientRect();
    if (at.left < box.left) el.scrollLeft -= box.left - at.left;
    else if (at.right > box.right) el.scrollLeft += at.right - box.right;
  }

  function tabAt(index: number): HTMLElement | undefined {
    return scroller?.querySelectorAll<HTMLElement>('[data-tab]')[index];
  }

  const activeIndex = $derived(items.findIndex((t) => t.id === active));

  /*
   * The strip is one stop in the tab order. A strip of five tabs cost five
   * presses of Tab to step over, and the arrows did nothing.
   *
   * Activation is manual: Left, Right, Home and End move focus and the stop
   * with it, and Enter, Space or a click chooses. A caller may navigate to
   * another page when a tab is chosen, and a strip that chose on every arrow
   * would then load a page per key press and take the reader off the strip.
   *
   * While focus is inside the strip the stop follows it, by key or by
   * pointer. When focus leaves, the stop goes back to the selected tab. A
   * selection matching no item would leave every tab at -1 and drop the
   * strip out of the tab order, so the first tab holds it then.
   */
  let roving: number | null = $state(null);
  const tabStop = $derived(roving ?? (activeIndex === -1 ? 0 : activeIndex));

  function moveTo(index: number) {
    const tab = tabAt(index);
    if (!tab) return;
    // The strip is in view when a key reaches it, and focus() would scroll
    // every box above the tab, the page among them.
    tab.focus({ preventScroll: true });
    reveal(tab);
  }

  function onTabKeydown(e: KeyboardEvent, index: number) {
    const last = items.length - 1;
    let next: number;
    switch (e.key) {
      case 'ArrowRight':
        next = index === last ? 0 : index + 1;
        break;
      case 'ArrowLeft':
        next = index === 0 ? last : index - 1;
        break;
      case 'Home':
        next = 0;
        break;
      case 'End':
        next = last;
        break;
      default:
        return;
    }
    // The arrows scroll the strip and the page, and Home and End jump the page.
    e.preventDefault();
    moveTo(next);
  }

  function onStripFocusOut(e: FocusEvent) {
    if (scroller && e.relatedTarget instanceof Node && scroller.contains(e.relatedTarget)) return;
    roving = null;
  }

  /*
   * One underline for the strip, moved to the chosen tab. An underline under
   * each tab left one tab and arrived under the next in one frame. This one
   * moves on transform alone: a translate to where the tab starts and a scale
   * for its width, on a box as wide as the strip. A box that wide is drawn at
   * the strip's resolution and only ever scaled down, so the accent stays
   * sharp, where a one-pixel box scaled up would smear it.
   *
   * Until the strip is measured, the chosen tab draws its own line in the same
   * place. A server render and a page whose scripts never run measure nothing,
   * so they keep it, and the moving line takes over in the frame it is placed.
   *
   * Only a change of tab travels. A change of size (a font arriving, a label
   * or a count changing, the window resizing) puts the line under its tab in
   * the same frame, because a line easing after a tab that has already grown
   * reads as lag, not as movement.
   */
  let anchor: HTMLElement | undefined = $state();
  let line: { transform: string; travel: boolean } | null = $state(null);
  let placedFor: string | null = null;

  /** Rounded so a measurement that has not changed is seen as the same place. */
  const px = (n: number) => Math.round(n * 100) / 100;

  function place() {
    const tab = activeIndex === -1 ? undefined : tabAt(activeIndex);
    const box = anchor?.getBoundingClientRect();
    const at = tab?.getBoundingClientRect();
    if (!scroller || !box || !at || box.width === 0 || at.width === 0) {
      line = null;
      placedFor = null;
      return;
    }
    // The boxes are on screen, so a dialog scaling in around the strip scales
    // them too. The anchor's own width is its width before any transform, and
    // the ratio of the two undoes the scale.
    const scale = box.width / (parseFloat(getComputedStyle(anchor!).width) || box.width);
    const x = (at.left - box.left) / scale;
    const width = at.width / box.width;
    // The accent runs from the reading start, so under right-to-left the line
    // is mirrored by the same rtl: scale as the chosen tab's own line. The
    // scale property applies after transform, about the strip's left edge, so
    // the box is placed at the mirror of where it is drawn.
    const ratio = px(width * 10000) / 10000;
    // The computed direction follows the dir attribute the rtl: variant
    // matches, so the mirror and its placement agree. A :dir() selector would
    // throw on an engine that lacks it, and this runs from a resize callback.
    const rtl = getComputedStyle(scroller).direction === 'rtl';
    const transform = rtl
      ? `translateX(${-px(x + at.width / scale)}px) scaleX(${ratio})`
      : `translateX(${px(x)}px) scaleX(${ratio})`;
    if (line?.transform === transform) return;
    line = { transform, travel: placedFor !== null && placedFor !== active };
    placedFor = active;
  }

  /*
   * Every box is read in a resize callback, which the browser runs after it
   * lays the page out and before it paints. A read from an effect, which runs
   * before layout, made the browser lay out the whole page early, inside the
   * click that mounted the strip. A new observer reports each box it watches
   * once, in the next frame, so the strip watches afresh when the chosen tab
   * changes, and that first report reveals the tab and places the line.
   *
   * A tab changing size moves every tab after it, so each one is watched,
   * and the strip itself for the window.
   */
  $effect(() => {
    const el = scroller;
    if (!el || typeof ResizeObserver !== 'function') return;
    void active;
    void activeIndex;
    // Read so a new list of tabs, which the keyed loop renders as new
    // elements, is watched again.
    void items.map((t) => t.id);
    let first = true;
    const watch = new ResizeObserver(() => {
      if (first) {
        first = false;
        const tab = activeIndex === -1 ? undefined : tabAt(activeIndex);
        if (tab) reveal(tab);
      }
      place();
    });
    watch.observe(el);
    for (const tab of el.querySelectorAll('[data-tab]')) watch.observe(tab);
    return () => watch.disconnect();
  });

  /** The chosen tab's own line, drawn until the moving one is placed. */
  const UNDERLINE =
    'after:absolute after:bottom-0 after:inset-x-0 after:h-0.5 after:bg-brand after:bg-accent after:rounded-t rtl:after:-scale-x-100';

  /*
   * The focus ring is inset: the tabs sit in a box that clips to scroll, and
   * the global outline sits 2px outside its element, so on the strip's top
   * edge it was cut off.
   */
  const TAB =
    'relative shrink-0 px-4 text-sm font-medium whitespace-nowrap ' +
    'transition-colors outline-none ' +
    'focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-focus';
  // min-h-control under a finger is the height the buttons and fields beside
  // the strip take there. In a header row the row is already a control tall
  // at every pointer, so a tab takes its height and grows only sideways.
  const SIZE = $derived(
    inHeader ? 'flex h-full items-center coarse:min-w-control' : `${TOUCH_GROW} py-2.5`,
  );
</script>

<svelte:element
  this={linked ? 'nav' : 'div'}
  aria-label={linked ? label : undefined}
  class="relative {inHeader ? 'h-full' : ''} {cls}"
>
  <div
    bind:this={scroller}
    use:fades.track
    onfocusout={onStripFocusOut}
    {id}
    role={linked ? undefined : 'tablist'}
    aria-label={linked ? undefined : label}
    class="relative flex gap-0.5 overflow-x-auto {inHeader
      ? 'h-full'
      : 'border-b border-line'} [scrollbar-width:none]"
  >
    <!-- The active indicator is the cyan to violet accent, with solid brand
         under it for wherever gradients are not drawn. -->
    {#each items as tab, i (tab.id)}
      {@const look =
        active === tab.id ? `text-fg ${line ? '' : UNDERLINE}` : 'text-faint hover:text-fg'}
      {#if linked}
        <!-- A plain anchor with no click handler, so choosing a tab is a
             navigation the browser performs on its own. Every link stays in
             the tab order: a single stop needs a script to move it, and a page
             whose scripts have not run would reach only the open page. -->
        <a
          data-tab={tab.id}
          href={safeHref(tab.href)}
          aria-current={active === tab.id ? 'page' : undefined}
          onkeydown={(e) => onTabKeydown(e, i)}
          class="{TAB} {SIZE} {look}"
        >
          {@render face(tab)}
        </a>
      {:else}
        <button
          type="button"
          role="tab"
          id={id === undefined ? undefined : tabId(id, tab.id)}
          aria-controls={id === undefined ? undefined : panelId(id, tab.id)}
          data-tab={tab.id}
          aria-selected={active === tab.id}
          tabindex={i === tabStop ? 0 : -1}
          onclick={() => onchange?.(tab.id)}
          onfocus={() => (roving = i)}
          onkeydown={(e) => onTabKeydown(e, i)}
          class="{TAB} {SIZE} {look}"
        >
          {@render face(tab)}
        </button>
      {/if}
    {/each}
    <!-- The strip's width at the foot of the tabs, which the moving line is
         drawn from. It scrolls with the tabs, so the line stays under its tab
         as the strip scrolls. -->
    <span
      bind:this={anchor}
      aria-hidden="true"
      class="pointer-events-none absolute inset-x-0 bottom-0 h-0.5"
    >
      {#if line}
        <span
          class="block h-full w-full origin-left rounded-t bg-brand bg-accent rtl:-scale-x-100 {line.travel
            ? 'transition-transform duration-base'
            : ''}"
          style:transform={line.transform}
        ></span>
      {/if}
    </span>
  </div>

  <ScrollFades before={fades.before} after={fades.after} testId="tabs" />
</svelte:element>

{#snippet face(tab: (typeof items)[number])}
  {tab.label}
  {#if tab.count !== undefined}
    <!-- text-xs, not 10px: the count was the one text on a measured
         page under the 12px floor, and it is the one figure a tab
         carries. The active tint is the 10 percent every brand chip
         uses: at 40 percent it dragged the ground toward the text and
         the count read 3.28:1. -->
    <span
      class="ms-1.5 inline-flex items-center justify-center min-w-4.5 h-4.5 px-1
        rounded-full text-xs font-semibold
        {active === tab.id ? 'bg-brand/10 text-brand' : 'bg-surface-2 text-faint'}"
    >
      {formatCount(tab.count)}
    </span>
  {/if}
{/snippet}
