<script lang="ts" module>
  import type { Component } from 'svelte';

  /** One entry in the palette: a page to go to, or an action to run. */
  export interface PaletteCommand {
    /** Unique within the list. */
    id: string;
    label: string;
    /** The heading the command is listed under. Commands of one group sit together. */
    group?: string;
    /** More words the command is found by, such as a synonym or an old name. */
    keywords?: string[];
    /**
     * Where the command goes. The row is a real link, so the app's router
     * takes the navigation as it takes any other link, and a modified click
     * opens a new tab. `run` is not called for a row with an `href`.
     */
    href?: string;
    /** Called once the palette has closed and focus is back where it was. */
    run?: () => void;
    /** A lucide icon, or any component that takes `size`. */
    icon?: Component<{ size?: number; class?: string }>;
    /** A short note at the end of the row, such as the section a page sits in. */
    hint?: string;
  }

  /**
   * How long typing has to pause before the number of results is announced.
   * This waits for the reader, not for an animation: a count spoken on every
   * keystroke talks over the typing.
   */
  export const ANNOUNCE_SETTLE_MS = 500;
</script>

<script lang="ts">
  /**
   * A modal search over every command an app offers: type part of a name,
   * arrow to the row, Enter to go there.
   *
   * The search field is a combobox over a listbox and focus never leaves it,
   * so the active row travels by aria-activedescendant, as in Autocomplete.
   * The keyboard model and the scrolling come from internal/listbox, the
   * focus trap and the focus return from internal/overlay, and the row
   * classes from internal/panel.
   */
  import { flushSync, untrack } from 'svelte';
  import SearchIcon from '@lucide/svelte/icons/search';
  import { commandKey, matchCommands } from '../internal/command-match.js';
  import { createListbox, type ListboxItem } from '../internal/listbox.svelte.js';
  import { OVERLAY_WIDTH } from '../internal/layout.js';
  import { closeOnEscape, overlay } from '../internal/overlay.js';
  import { PANEL_EMPTY, PANEL_GROUP_LABEL, panelOption } from '../internal/panel.js';
  import * as motion from '../motion.js';

  interface Props {
    /** Bindable. Whether the palette is open. */
    open?: boolean;
    commands: PaletteCommand[];
    /** The dialog's accessible name, which the search field shares. */
    label?: string;
    /** A format example at most. The field is already named by `label`. */
    placeholder?: string;
    /**
     * What one row is, in the singular and the plural, for the empty state
     * and the count: "No pages match.", "1 page", "12 pages".
     */
    noun?: { one: string; other: string };
  }

  let {
    open = $bindable(false),
    commands,
    label = 'Search',
    placeholder,
    noun = { one: 'command', other: 'commands' },
  }: Props = $props();

  interface Row extends ListboxItem {
    command: PaletteCommand;
  }

  const uid = $props.id();
  let query = $state('');
  let listEl = $state<HTMLDivElement | undefined>();

  const rows = $derived<Row[]>(
    matchCommands(commands, query).map((command) => ({
      value: command.id,
      label: command.label,
      command,
    })),
  );

  /**
   * The rows drawn with the dialog. A row is 36px and the list is at most
   * 76dvh tall, so 24 rows fill it in a window up to about 1300px high. In a
   * taller window the list grows downward at the next frame and nothing on
   * screen moves. The rest are drawn in the frame after the first paint:
   * mounting every row in the opening click held its paint for the whole
   * list. Everything else reads the whole list, so the
   * count, the keyboard and the empty state never see the difference.
   */
  const FIRST_SCREEN = 24;
  let drawAll = $state(false);
  const drawn = $derived(drawAll ? rows.length : Math.min(rows.length, FIRST_SCREEN));

  /**
   * One block per group, over the rows drawn. matchCommands already keeps
   * each group's rows together, so a run of rows is a whole group and its
   * heading shows once.
   */
  const blocks = $derived.by(() => {
    const out: { group: string | undefined; rows: { row: Row; index: number }[] }[] = [];
    for (let index = 0; index < drawn; index++) {
      const row = rows[index]!;
      const last = out[out.length - 1];
      if (last !== undefined && last.group === row.command.group) last.rows.push({ row, index });
      else out.push({ group: row.command.group, rows: [{ row, index }] });
    }
    return out;
  });

  const box = createListbox<Row>({
    items: () => rows,
    baseId: () => uid,
    onSelect: (_row, index) => activate(index),
    optionKey: (row) => commandKey(row.value),
  });
  const anchor = box.anchor;
  const panel = box.panel;

  /** The command chosen by a row that runs one, held until the palette is gone. */
  let pending: (() => void) | undefined;

  /**
   * The address the reader left from by a link row, or undefined, and
   * whether anything outside the panel took focus since. A router that moved
   * focus to the new page keeps it there. Focus goes back to the opener when
   * the address did not change, or when nothing took focus: a fragment link,
   * or a router asked to keep focus.
   *
   * Where focus sits at unmount says nothing, because the exit makes the
   * panel inert and the browser drops its focus to the body before then.
   */
  let leftFrom: string | undefined;
  let focusTaken = false;
  const returnFocus = (): boolean =>
    leftFrom === undefined || location.href === leftFrom || !focusTaken;

  function watchFocus(panel: HTMLElement): () => void {
    const taken = (event: FocusEvent) => {
      if (leftFrom === undefined) return;
      if (event.target instanceof Node && !panel.contains(event.target)) focusTaken = true;
    };
    document.addEventListener('focusin', taken, true);
    return () => document.removeEventListener('focusin', taken, true);
  }

  function close(): void {
    open = false;
  }

  /**
   * Enter acts on the row as a click does, so a link row is followed by the
   * browser or by whatever router listens for clicks on links.
   */
  function activate(index: number): void {
    document.getElementById(box.optionId(index))?.click();
  }

  /**
   * Draws the rest of the list at once when a key moved the active row past
   * the rows drawn so far, as End or Page Down can before the frame that
   * draws them. The row aria-activedescendant names then exists, and it
   * scrolls into view as any other active row does.
   */
  function reveal(): void {
    if (drawAll || box.activeIndex < drawn) return;
    drawAll = true;
    flushSync();
    box.setActive(box.activeIndex);
  }

  /** A plain activation of a link row navigates this tab. A modified one opens another. */
  function follow(event: MouseEvent, command: PaletteCommand): void {
    const modified =
      event.button !== 0 || event.ctrlKey || event.metaKey || event.shiftKey || event.altKey;
    if (!modified) leftFrom = location.href;
    choose(command);
  }

  function choose(command: PaletteCommand): void {
    if (command.href === undefined) pending = command.run;
    close();
  }

  /**
   * Runs the held command after the palette unmounts. The overlay hands focus
   * back to the opener as it goes, and a command that opens a dialog of its
   * own has to come after that, or the opener would take the focus back from
   * the new dialog.
   */
  function runAfterClose(): () => void {
    return () => {
      const run = pending;
      pending = undefined;
      if (run !== undefined) queueMicrotask(run);
    };
  }

  /** How many rows one page of the list shows, so Page Up and Page Down move by a screenful. */
  function pageSize(): number {
    const row = listEl?.querySelector<HTMLElement>('[role="option"]');
    if (listEl === undefined || row == null || row.offsetHeight === 0) return 10;
    return Math.max(1, Math.floor(listEl.clientHeight / row.offsetHeight) - 1);
  }

  function onKeydown(event: KeyboardEvent): void {
    switch (event.key) {
      case 'PageDown':
      case 'PageUp': {
        if (rows.length === 0) return;
        event.preventDefault();
        const step = event.key === 'PageDown' ? pageSize() : -pageSize();
        const from = Math.max(box.activeIndex, 0);
        box.setActive(Math.min(rows.length - 1, Math.max(0, from + step)));
        reveal();
        return;
      }
      case 'Tab':
        // The field is the only stop in the palette. The rows are links, out
        // of the tab sequence, which the overlay's trap would otherwise count.
        event.preventDefault();
        event.stopPropagation();
        return;
      case 'Escape':
        // Left to the overlay's Escape, which closes the newest overlay only.
        return;
    }
    box.onkeydown(event);
    reveal();
  }

  /**
   * Listens on the field itself rather than through an onkeydown attribute.
   * Svelte delegates those to the root, so the overlay's Tab trap on the
   * dialog would see Shift+Tab first and send focus to the last row.
   */
  function keys(node: HTMLElement): () => void {
    node.addEventListener('keydown', onKeydown);
    return () => node.removeEventListener('keydown', onKeydown);
  }

  function onInput(event: Event & { currentTarget: HTMLInputElement }): void {
    query = event.currentTarget.value;
    // Back to the first row that still matches, never a row the new query
    // pushed out from under the ring.
    box.setActive(-1);
    box.openList();
    settle();
  }

  // The live region: each announcement is a node of its own, so a count
  // that repeats is spoken again.
  let spoken = $state({ n: 0, text: '' });
  let settleTimer: ReturnType<typeof setTimeout> | undefined;

  const emptyText = $derived(`No ${noun.other} match.`);

  function countText(count: number): string {
    if (count === 0) return emptyText;
    return count === 1 ? `1 ${noun.one}` : `${count} ${noun.other}`;
  }

  function settle(): void {
    clearTimeout(settleTimer);
    settleTimer = setTimeout(() => {
      spoken = { n: spoken.n + 1, text: countText(rows.length) };
    }, ANNOUNCE_SETTLE_MS);
  }

  // Before the dialog mounts, so each opening draws the first screen only.
  // Resetting on close instead would shrink the list under its exit.
  $effect.pre(() => {
    if (open) untrack(() => (drawAll = false));
  });

  $effect(() => {
    if (!open) return;
    untrack(() => {
      leftFrom = undefined;
      focusTaken = false;
      query = '';
      spoken = { n: 0, text: '' };
      box.setActive(-1);
      box.openList();
    });
    const stop = closeOnEscape(close);
    // Two frames: a callback asked for during the click runs before that
    // click's own paint, so one frame alone would draw every row in it.
    let frame = requestAnimationFrame(() => {
      frame = requestAnimationFrame(() => (drawAll = true));
    });
    return () => {
      cancelAnimationFrame(frame);
      stop();
      clearTimeout(settleTimer);
      box.close('escape');
    };
  });
</script>

{#snippet option(row: Row, index: number)}
  {@const command = row.command}
  {@const active = box.activeIndex === index}
  {#snippet body()}
    {#if command.icon}
      {@const Icon = command.icon}
      <span class="flex shrink-0 text-muted" aria-hidden="true"><Icon size={14} /></span>
    {/if}
    <span class="min-w-0 truncate">{command.label}</span>
    {#if command.hint}
      <span class="ms-auto shrink-0 text-xs text-muted">{command.hint}</span>
    {/if}
  {/snippet}
  <!-- Every attribute is written out rather than spread from the listbox.
       The rows are never disabled, so the id is all a spread would add, and
       a spread costs each row an object and a diff of every attribute. -->
  {#if command.href !== undefined}
    <a
      href={command.href}
      id={box.optionId(index)}
      role="option"
      tabindex="-1"
      aria-selected={active ? 'true' : 'false'}
      onclick={(event) => follow(event, command)}
      onmouseenter={() => box.setActive(index)}
      class={panelOption({ active, selected: false, disabled: false })}
    >
      {@render body()}
    </a>
  {:else}
    <button
      type="button"
      id={box.optionId(index)}
      role="option"
      tabindex="-1"
      aria-selected={active ? 'true' : 'false'}
      onclick={() => choose(command)}
      onmouseenter={() => box.setActive(index)}
      class={panelOption({ active, selected: false, disabled: false })}
    >
      {@render body()}
    </button>
  {/if}
{/snippet}

{#if open}
  <div class="fixed inset-0 z-modal flex items-start justify-center px-4 pb-4 pt-[12dvh]">
    <button
      type="button"
      tabindex="-1"
      aria-hidden="true"
      class="absolute inset-0 cursor-default bg-black/60"
      onmousedown={(e) => e.preventDefault()}
      onclick={close}
      transition:motion.scrim|global
    ></button>

    <div
      use:overlay={{ returnFocus }}
      use:anchor
      {@attach watchFocus}
      {@attach runAfterClose}
      transition:motion.dialog|global
      role="dialog"
      aria-modal="true"
      aria-label={label}
      class="relative flex max-h-[76dvh] w-full {OVERLAY_WIDTH.md} flex-col overflow-hidden
             rounded-card border border-line bg-surface bg-card shadow-overlay inset-shadow-highlight"
    >
      <div class="shrink-0 border-b border-line p-2">
        <div
          class="flex items-center gap-2 rounded-md border border-line-field bg-surface-2 px-2.5 transition-colors hover:border-line-field-hover has-[input:focus]:border-focus"
        >
          <SearchIcon size={14} class="shrink-0 text-muted" aria-hidden="true" />
          <input
            type="text"
            role="combobox"
            aria-autocomplete="list"
            autocomplete="off"
            spellcheck="false"
            aria-label={label}
            data-initial-focus
            {placeholder}
            value={query}
            oninput={onInput}
            {@attach keys}
            {...box.triggerAttrs}
            aria-expanded={rows.length > 0 ? 'true' : 'false'}
            class="min-w-0 flex-1 bg-transparent py-2 text-sm text-fg outline-none placeholder:text-faint"
          />
        </div>
      </div>

      <div
        bind:this={listEl}
        use:panel
        {...box.listAttrs}
        aria-label={label}
        onmousedown={(event) => {
          // A press on a row must not take focus from the search field.
          event.preventDefault();
        }}
        class="relative min-h-0 flex-1 overflow-y-auto overscroll-contain px-1 py-1 {rows.length ===
        0
          ? 'hidden'
          : ''}"
      >
        {#each blocks as block (block.group ?? null)}
          {#if block.group !== undefined}
            <!-- Named once, on the group. The heading repeats it on screen. -->
            <div role="group" aria-label={block.group}>
              <div class={PANEL_GROUP_LABEL} aria-hidden="true">{block.group}</div>
              {#each block.rows as { row, index } (row.value)}
                {@render option(row, index)}
              {/each}
            </div>
          {:else}
            {#each block.rows as { row, index } (row.value)}
              {@render option(row, index)}
            {/each}
          {/if}
        {/each}
      </div>

      {#if rows.length === 0}
        <div class="px-1 py-1"><p class={PANEL_EMPTY}>{emptyText}</p></div>
      {/if}

      <!-- A div with no role, because Orca speaks nothing inserted into a
           status role. -->
      <div aria-live="polite" class="sr-only">
        {#key spoken.n}<span>{spoken.text}</span>{/key}
      </div>
    </div>
  </div>
{/if}
