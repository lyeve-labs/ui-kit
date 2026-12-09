<script lang="ts">
  import FieldMessage from '../internal/FieldMessage.svelte';
  import FieldLabel from '../internal/FieldLabel.svelte';
  import AssistRow from '../internal/AssistRow.svelte';
  import { assistField } from '../internal/assist.svelte.js';
  import X from '@lucide/svelte/icons/x';
  import type { ListOption } from '../internal/listbox.svelte.js';
  /**
   * A combobox: type to narrow the list, arrow through what is left, Enter to
   * choose.
   *
   * The open state, the active row, the keyboard model and the dismissal come
   * from internal/listbox, the matching from internal/filter and every class in
   * the panel from internal/panel. What stays here is the one thing a combobox
   * owns: whether the input is showing a query being typed or the label of the
   * row already chosen.
   */
  import {
    ASSIST_WRAP,
    CONTROL_BASE,
    FIELD_WRAP,
    controlBorder,
    describedBy,
  } from '../internal/field.js';
  import { applyFilter, type FilterInput } from '../internal/filter.js';
  import { createListbox } from '../internal/listbox.svelte.js';
  import {
    PANEL_EMPTY,
    PANEL_LIST,
    PANEL_SURFACE,
    panelOption,
    placePanel,
  } from '../internal/panel.js';
  import { HIT_AREA_POSITIONED } from '../internal/touch.js';
  import { inSentence } from '../internal/words.js';
  import * as motion from '../motion.js';
  import { untrack } from 'svelte';

  interface Props {
    /** The chosen option's value. Empty for none. */
    value?: string;
    options: ListOption[];
    label?: string;
    hint?: string;
    error?: string;
    placeholder?: string;
    disabled?: boolean;
    required?: boolean;
    id?: string;
    name?: string;
    /** Offers a button that empties the field. */
    allowClear?: boolean;
    /**
     * Replaces the default matcher, or false to switch local filtering off
     * because the list arrived already narrowed, by a server query for instance.
     */
    filter?: FilterInput<ListOption>;
    class?: string;
    onchange?: (value: string) => void;
    /**
     * Called with the typed text on every keystroke, for a host that searches
     * on the server and passes the results back as options with filter={false}.
     * Called with an empty string when a typed query is put away, so the host
     * can restore its first page. Not debounced: how long to wait depends on
     * the server, which the host knows and the field does not.
     */
    onquery?: (query: string) => void;
    /**
     * A search is running. The rows on screen cannot be chosen and are drawn
     * disabled. A search still running after one second draws a loading row
     * and marks the list busy. A shorter wait shows neither, because a wait
     * under a second needs no indicator.
     */
    loading?: boolean;
    /**
     * The chosen value's label, for a value that is not among the options,
     * such as one beyond the first page a server sent. Keep it current with
     * value: it wins over the label of a row chosen from replaced results.
     */
    valueLabel?: string;
    /** What the options are, in the plural, for the loading and empty rows. */
    noun?: string;
    /**
     * Keeps the value from an assistant: a FormAssist never reports it and
     * never fills it. Also marks the control `data-no-ai` for a browser agent.
     */
    noAI?: boolean;
  }

  let {
    value = $bindable(''),
    options,
    label = undefined,
    hint = undefined,
    error = undefined,
    placeholder = 'Search',
    disabled = false,
    required = false,
    id = undefined,
    name = undefined,
    allowClear = true,
    filter = undefined,
    class: cls = '',
    onchange = undefined,
    onquery = undefined,
    loading = false,
    valueLabel = undefined,
    noun = undefined,
    noAI = false,
  }: Props = $props();

  const assist = assistField({
    get name() {
      return name;
    },
    get label() {
      return label;
    },
    get hint() {
      return hint;
    },
    kind: 'choice',
    get required() {
      return required;
    },
    get noAI() {
      return noAI;
    },
    get options() {
      return options.map(({ value, label, disabled }) => ({ value, label, disabled }));
    },
    get value() {
      return value;
    },
    set value(v) {
      value = v as string;
    },
  });

  /*
   * $props.id() and not a random string: a random id differs between the server
   * render and hydration, so the aria-controls this field emitted named an
   * element the client had never rendered and the relationship was dropped in
   * silence. Every idref in the panel is built from this one.
   */
  const uid = $props.id();
  const fieldId = $derived(id ?? uid);

  let query = $state('');
  /** Whether the input holds a query being typed or the chosen row's label. */
  let dirty = $state(false);
  let inputEl = $state<HTMLInputElement | undefined>();
  let fieldEl = $state<HTMLDivElement | undefined>();

  /*
   * The row last chosen here. A host searching on the server replaces the
   * options once the query is put away, and the chosen row may not be among
   * the new ones, so its label is kept rather than read back.
   */
  let held = $state<ListOption | undefined>();
  const selectedLabel = $derived(
    options.find((option) => option.value === value)?.label ??
      (value ? (valueLabel ?? (held?.value === value ? held.label : '')) : ''),
  );
  // A wait under a second needs no indicator, and one drawn on every
  // keystroke flashes.
  const LOADING_AFTER = 1000;
  /** The search has run long enough to show the loading row and the busy state. */
  let slow = $state(false);

  $effect(() => {
    if (!loading) {
      slow = false;
      return;
    }
    const timer = setTimeout(() => {
      slow = true;
    }, LOADING_AFTER);
    return () => clearTimeout(timer);
  });
  const display = $derived(dirty ? query : selectedLabel);
  // Not narrowed until the user types: opening the field shows the whole list,
  // with the row already chosen under the ring.
  const rows = $derived(applyFilter(options, dirty ? query : '', filter));
  // The rows a running search is about to replace stay drawn, so the panel
  // does not jump, but the keyboard and the pointer cannot choose them.
  const choosable = $derived(loading ? [] : rows);

  // No typeahead: every letter here is query text, and a second matcher jumping
  // the active row would fight the filter for the same keys.
  const box = createListbox<ListOption>({
    items: () => choosable,
    baseId: () => fieldId,
    onSelect: (option) => choose(option),
    onClose: () => {
      // The input goes back to showing what is chosen. A dismissed query left
      // on screen reads as a value the field does not hold.
      putAway();
    },
  });

  const anchor = box.anchor;
  const panel = box.panel;

  // A search that answers lands the keyboard on its first result, as a local
  // filter does, so Enter works the same way and a screen reader hears the
  // active row change from none to the first result. Read on options and
  // loading only: a keystroke alone must leave no row active.
  $effect(() => {
    void options;
    const searching = loading;
    untrack(() => {
      if (onquery === undefined || searching || !dirty || !box.open) return;
      box.setActive(-1);
      box.openList();
    });
  });

  function putAway(): void {
    // An erased query was already reported as empty by the keystroke.
    const typed = dirty && query !== '';
    query = '';
    dirty = false;
    if (typed) onquery?.('');
  }

  function choose(option: ListOption): void {
    if (option.disabled === true || loading) return;
    held = option;
    value = option.value;
    onchange?.(option.value);
    // The factory leaves the list open, because a multi-value control collects
    // several picks in one pass. This one takes a single value.
    box.close('select');
  }

  function clear(): void {
    value = '';
    putAway();
    onchange?.('');
    // The button is about to unmount with focus on it, which would drop focus
    // to the body and leave a keyboard user at the top of the page.
    inputEl?.focus();
  }

  function search(event: Event & { currentTarget: HTMLInputElement }): void {
    query = event.currentTarget.value;
    dirty = true;
    onquery?.(query);
    // The keyboard must not rest on a row the new query pushed out from under
    // it: aria-activedescendant would name one option while the ring is drawn
    // on another. Cleared first, so openList lands on the first row that still
    // matches rather than on whatever now sits at the old index.
    box.setActive(-1);
    box.openList();
    // With a server search the rows on screen are the last answer, which this
    // query has not narrowed, so no row is active until the next one arrives.
    if (onquery !== undefined) box.setActive(-1);
  }

  function onFocus(event: FocusEvent): void {
    // Focus arriving from inside the field is focus coming back, not the user
    // entering it. Escape hands focus from a row to the input, and reopening on
    // that would undo the dismissal the user had just asked for.
    const from = event.relatedTarget;
    if (from instanceof Node && fieldEl?.contains(from) === true) return;

    // Opening on the row the field already holds, so the first ArrowDown moves
    // from the current value rather than from the top of the list.
    const index = rows.findIndex((option) => option.value === value);
    box.openList(index >= 0 ? index : undefined);
  }
</script>

<div
  data-field
  data-no-ai={noAI ? '' : undefined}
  class="{FIELD_WRAP} {cls}{assist.pending ? ASSIST_WRAP : ''}"
>
  <AssistRow field={assist}>
    {#if label}
      <FieldLabel for={fieldId} text={label} {required} {assist} />
    {/if}
  </AssistRow>

  <div class="relative" bind:this={fieldEl} use:anchor>
    <!-- The form posts the chosen option's value. The visible input holds the
         label, or the words being typed, so it carries no name: a form read it
         as the value and posted "Alpha" where the option was "a". -->
    {#if name}
      <input type="hidden" {name} {disabled} value={value ?? ''} />
    {/if}
    <input
      bind:this={inputEl}
      id={fieldId}
      {placeholder}
      {disabled}
      {required}
      role="combobox"
      aria-autocomplete="list"
      autocomplete="off"
      value={display}
      oninput={search}
      onfocus={onFocus}
      onkeydown={(event) => {
        box.onkeydown(event);
      }}
      aria-invalid={error ? 'true' : undefined}
      aria-describedby={describedBy(fieldId, error, hint)}
      {...box.triggerAttrs}
      class="{CONTROL_BASE} {controlBorder(!!error, assist.suggested)} {allowClear && value
        ? 'pe-8'
        : 'pe-3'}"
    />

    {#if allowClear && value && !disabled}
      <!--
        12px inside 6px of padding is a 24px target, the floor SC 2.5.8 puts on
        a control with no spacing exception to claim, and this one sits inside
        the field. The padding is taken back off the horizontal axis only: the
        box is positioned from its right edge, so a negative right margin holds
        the glyph exactly where it was, while a negative top margin would fight
        the translate that centers it and lift it 6px off the middle of the
        field. Under a finger the hit box grows to 44px, as SearchInput's
        clear button does.
      -->
      <button
        type="button"
        aria-label={label ? `Clear ${inSentence(label)}` : 'Clear'}
        onclick={clear}
        class="{HIT_AREA_POSITIONED} absolute end-2.5 top-1/2 -mx-1.5 -translate-y-1/2 p-1.5 text-faint transition-colors hover:text-fg"
      >
        <X size={12} strokeWidth={2.5} aria-hidden="true" />
      </button>
    {/if}

    {#if box.open}
      <div use:placePanel transition:motion.popover|global class="{PANEL_SURFACE} w-full">
        <!-- aria-busy rather than a live region: a search runs on every keystroke,
             and a status announced each time would talk over the typing. -->
        <div
          class={PANEL_LIST}
          data-panel-list
          use:panel
          {...box.listAttrs}
          aria-busy={loading && slow ? 'true' : undefined}
        >
          {#each rows as option, index (option.value)}
            {@const isSelected = option.value === value}
            <!--
              role is stated here as well as spread. The compiler checks
              aria-selected against the role it can see in the source and it
              cannot see into a spread, so without this the row reads to it as a
              plain button carrying an attribute a button does not support.
            -->
            <button
              type="button"
              role="option"
              onclick={() => choose(option)}
              onmouseenter={() => box.setActive(index)}
              onmousedown={(event) => {
                // Pressing a row must not pull focus out of the input: the
                // caret stays where the user is typing, and the field never
                // has to be given focus back after a pick.
                event.preventDefault();
              }}
              aria-selected={isSelected ? 'true' : 'false'}
              {...box.optionAttrs(index)}
              aria-disabled={loading || option.disabled === true ? 'true' : undefined}
              class={panelOption({
                active: box.activeIndex === index,
                selected: isSelected,
                disabled: loading || option.disabled === true,
              })}
            >
              <span class="min-w-0 truncate">{option.label}</span>
              {#if isSelected}
                <svg
                  width="12"
                  height="10"
                  viewBox="0 0 12 10"
                  fill="none"
                  class="ms-auto shrink-0"
                  aria-hidden="true"
                >
                  <path
                    d="M1 5l3.5 3.5L11 1.5"
                    stroke="currentColor"
                    stroke-width="1.5"
                    stroke-linecap="round"
                    stroke-linejoin="round"
                  />
                </svg>
              {/if}
            </button>
          {:else}
            {#if !loading}
              <p class={PANEL_EMPTY}>{noun ? `No ${noun} match` : 'No matches'}</p>
            {/if}
          {/each}
          {#if loading && slow}
            <p class={PANEL_EMPTY} in:motion.fade>Loading {noun ?? 'results'}</p>
          {/if}
        </div>
      </div>
    {/if}
  </div>

  <FieldMessage base={fieldId} {error} {hint} />
</div>
