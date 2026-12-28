<script lang="ts" module>
  import type { Component } from 'svelte';

  /** One row of the option list. */
  export interface SelectOption {
    /** The submitted value, and the key the row is rendered under. */
    value: string;
    /** What the user reads. */
    label: string;
    /** Blocks this row alone. A disabled control blocks every row. */
    disabled?: boolean;
    /** Drawn before the label. */
    icon?: Component<{ size?: number; class?: string }>;
    /**
     * Extra text the default matcher searches, so a machine name finds a row
     * that displays under a friendlier one.
     */
    keywords?: string[];
    /**
     * Groups rows under a heading. A group is a run of neighboring rows that
     * name it. A caller who interleaves two groups gets the heading twice,
     * which is what the array says.
     */
    group?: string;
  }
</script>

<script lang="ts">
  import FieldMessage from '../internal/FieldMessage.svelte';
  import FieldLabel from '../internal/FieldLabel.svelte';
  import AssistRow from '../internal/AssistRow.svelte';
  import { assistField } from '../internal/assist.svelte.js';
  /**
   * A select: a listbox the kit draws, never the browser's own.
   *
   * It used to default to a native select, and the native list is the one
   * surface no stylesheet reaches: it opened white on a dark page, in the
   * operating system's font and highlight color, in the middle of a checkout.
   * So there is one mode. The trigger is a button and the value travels in a
   * hidden input, so a form posts `name` exactly as a select would. A page
   * that submitted from the change event uses `onvaluechange`, which fires
   * after the hidden input holds the new value.
   *
   * The control owns nothing of its own behavior. The open state, the active
   * row, the keyboard model and the dismissal come from internal/listbox, the
   * matching from internal/filter and every class in the panel from
   * internal/panel, so it cannot drift away from the other lists in the
   * library the way the four hand-rolled ones drifted from each other.
   */
  import { tick, type Snippet } from 'svelte';
  import { applyFilter, type FilterInput } from '../internal/filter.js';
  import {
    CONTROL_BASE,
    FIELD_WRAP,
    ASSIST_WRAP,
    controlBorder,
    describedBy,
    joinIds,
  } from '../internal/field.js';
  import { createListbox } from '../internal/listbox.svelte.js';
  import {
    PANEL_EMPTY,
    PANEL_GROUP_LABEL,
    PANEL_LIST,
    PANEL_SURFACE,
    panelOption,
    PANEL_SEARCH,
    placePanel,
  } from '../internal/panel.js';
  import { serverSearch } from '../internal/server-search.svelte.js';
  import * as motion from '../motion.js';

  interface Props {
    /** The selected value. Bindable, so a pick reaches the caller without a callback. */
    value?: string | null;
    id?: string;
    name?: string;
    label?: string;
    hint?: string;
    required?: boolean;
    disabled?: boolean;
    /**
     * Locks the value and leaves the control reachable: it keeps its place in
     * the Tab order, is announced as read-only and still submits its value.
     */
    readonly?: boolean;
    error?: string;
    /**
     * Ids of other elements that describe the control, separated by spaces,
     * such as the message a wrapping Field renders. They are read after the
     * control's own hint or error.
     */
    describedBy?: string;
    class?: string;
    /** The rows, as data. */
    options?: SelectOption[];
    /** Adds a search field inside the panel. */
    searchable?: boolean;
    /**
     * Replaces the default matcher, or false to switch local filtering off
     * because the list arrived already narrowed, by a server query for instance.
     * A host narrows the list itself with false and bind:query.
     */
    filter?: FilterInput<SelectOption>;
    /** The text in the panel's search field. Empties when the panel closes. */
    query?: string;
    /** Fills the trigger. Receives the selected row and the open state. */
    trigger?: Snippet<[{ selected: SelectOption | undefined; open: boolean }]>;
    /** Shown when nothing is selected. */
    placeholder?: string;
    /** Fires with the new value once the hidden input holds it, so the form can be submitted from here. */
    onvaluechange?: (value: string) => void;
    /**
     * Called with the text typed in the search field on every keystroke, for a
     * host that searches on the server and passes the results back as options
     * with filter={false}. Needs searchable. Called with an empty string when a
     * typed query is put away, so the host can restore its first page. Not
     * debounced: how long to wait depends on the server, which the host knows
     * and the field does not. Set loading here, on the keystroke, and debounce
     * only the fetch: the rows on screen stay choosable until loading turns on.
     */
    onquery?: (query: string) => void;
    /**
     * A search is running. The rows on screen cannot be chosen and are drawn
     * disabled. A search still running after one second draws a loading row
     * and marks the list busy. A shorter wait shows neither.
     */
    loading?: boolean;
    /**
     * The selected value's label, for a value that is not among the options,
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
    value = $bindable(null),
    id,
    name,
    label,
    hint,
    required = false,
    disabled = false,
    readonly = false,
    error,
    describedBy: callerIds,
    class: cls = '',
    options = [],
    searchable = false,
    filter,
    query = $bindable(''),
    trigger,
    placeholder,
    onvaluechange,
    onquery,
    loading = false,
    valueLabel,
    noun,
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
   * $props.id() and not Math.random(): a random id differs between the server
   * render and hydration, and both the label association and every idref the
   * listbox emits are built from this one.
   *
   * The id is never made from the label: two fields under one label on a
   * page took one id, and both labels named the first control.
   */
  const uid = $props.id();
  /**
   * The trigger of a read-only select. It hides the chevron drawn after it,
   * which promises a list this control does not open.
   */
  const LOCKED = 'cursor-default [&+*]:hidden';

  const fieldId = $derived(id ?? uid);

  let triggerEl = $state<HTMLButtonElement | undefined>();
  let searchEl = $state<HTMLInputElement | undefined>();

  /** The rows the panel is showing. */
  const rows = $derived(applyFilter(options, query, filter));
  // The rows a running search is about to replace stay drawn, so the panel
  // does not jump, but the keyboard and the pointer cannot choose them.
  const choosable = $derived(loading ? [] : rows);
  /*
   * The row last chosen here. A host searching on the server replaces the
   * options once the query is put away, and the chosen row may not be among
   * the new ones, so its label is kept rather than read back.
   */
  let held = $state<SelectOption | undefined>();
  const selected = $derived.by((): SelectOption | undefined => {
    const found = options.find((option) => option.value === value);
    if (found !== undefined || !value) return found;
    if (valueLabel !== undefined) return { value, label: valueLabel };
    return held?.value === value ? held : undefined;
  });
  /** A query typed since the list opened, which put away reports as empty. */
  let typed = $state(false);

  interface Row {
    option: SelectOption;
    /** Position in `rows`, which is what the listbox indexes by. */
    index: number;
  }

  interface Block {
    group: string | undefined;
    rows: Row[];
  }

  /**
   * Splits the list into runs of rows that share a group.
   *
   * Runs rather than a bucket per name, so a caller whose array interleaves two
   * groups sees the order it wrote.
   */
  function groupRuns(list: readonly SelectOption[]): Block[] {
    const blocks: Block[] = [];
    list.forEach((option, index) => {
      const open = blocks[blocks.length - 1];
      if (open !== undefined && open.group === option.group) open.rows.push({ option, index });
      else blocks.push({ group: option.group, rows: [{ option, index }] });
    });
    return blocks;
  }

  const blocks = $derived(groupRuns(rows));

  const box = createListbox<SelectOption>({
    items: () => choosable,
    baseId: () => uid,
    onSelect: (option) => choose(option),
    // A search box makes letters query text, so the two typeaheads cannot both
    // own them.
    typeahead: () => !searchable,
    // Left off, so the ends of the list are where a native select puts them.
    onClose: () => {
      // An erased query was already reported as empty by the keystroke.
      const reported = typed && query !== '';
      query = '';
      typed = false;
      if (reported) onquery?.('');
    },
  });

  const anchor = box.anchor;
  const panel = box.panel;

  const remote = serverSearch({
    box,
    options: () => options,
    loading: () => loading,
  });

  async function choose(option: SelectOption): Promise<void> {
    if (option.disabled === true || loading || readonly) return;
    held = option;
    value = option.value;
    // The factory leaves the list open, because a multi-value control collects
    // several picks in one pass. This one takes a single value.
    box.close('select');
    // The row that was clicked is about to be unmounted, so focus has somewhere
    // to be returned to or it falls to the body.
    triggerEl?.focus();
    // After the hidden input has been written, so a caller that submits the
    // form from here posts the value just picked and not the one before it.
    await tick();
    onvaluechange?.(option.value);
  }

  function search(event: Event & { currentTarget: HTMLInputElement }): void {
    query = event.currentTarget.value;
    typed = true;
    if (onquery !== undefined) {
      remote.asked();
      onquery(query);
    }
    // The keyboard must not rest on a row the new query pushed out from under
    // it: aria-activedescendant would name a different option than the one the
    // ring is drawn on. With a server search the rows on screen are the last
    // answer, which this query has not narrowed, so no row is active until
    // the next one arrives.
    box.setActive(
      onquery === undefined ? rows.findIndex((option) => option.disabled !== true) : -1,
    );
  }

  $effect(() => {
    if (!box.open) return;
    // A list still open when the control locks would offer picks it refuses.
    if (readonly) box.close('outside');
    else searchEl?.focus();
  });
</script>

{#snippet chevron(open: boolean)}
  <span
    class="pointer-events-none absolute end-2.5 top-1/2 -translate-y-1/2 text-faint"
    aria-hidden="true"
  >
    <!-- Lucide's chevron-down at 12px with a 1.5px stroke, its markup and
         classes as the icon component drew them, written here rather than
         mounted: a form of two dozen selects paid about half a millisecond
         for each one. -->
    <svg
      xmlns="http://www.w3.org/2000/svg"
      width="12"
      height="12"
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      stroke-width="3"
      stroke-linecap="round"
      stroke-linejoin="round"
      class="lucide lucide-chevron-down lucide-icon transition-transform duration-base {open
        ? 'rotate-180'
        : ''}"
      aria-hidden="true"
    >
      <path d="m6 9 6 6 6-6" />
    </svg>
  </span>
{/snippet}

{#snippet optionRow(row: Row)}
  {@const option = row.option}
  {@const isSelected = option.value === value}
  <!--
    role is stated as well as spread. The compiler checks aria-selected against
    the role it can see in the source, and it cannot see into a spread, so
    without this the row reads to it as a plain button carrying an attribute
    buttons do not take. The spread sets the same value.
  -->
  <button
    type="button"
    role="option"
    onclick={() => choose(option)}
    onmouseenter={() => box.setActive(row.index)}
    aria-selected={isSelected ? 'true' : 'false'}
    {...box.optionAttrs(row.index)}
    aria-disabled={loading || option.disabled === true ? 'true' : undefined}
    class={panelOption({
      active: box.activeIndex === row.index,
      selected: isSelected,
      disabled: loading || option.disabled === true,
    })}
  >
    {#if option.icon}
      {@const Icon = option.icon}
      <Icon size={16} class="shrink-0" />
    {/if}
    <span class="min-w-0 truncate">{option.label}</span>
    {#if isSelected}
      <svg
        width="12"
        height="12"
        viewBox="0 0 12 12"
        fill="none"
        class="ms-auto shrink-0"
        aria-hidden="true"
      >
        <path
          d="M2 6.5l2.5 2.5L10 3"
          stroke="currentColor"
          stroke-width="1.5"
          stroke-linecap="round"
          stroke-linejoin="round"
        />
      </svg>
    {/if}
  </button>
{/snippet}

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

  <div class="relative" use:anchor>
    <!--
        The trigger is a button, so the snippet fills it rather than replacing
        it: a caller-supplied element would have to carry the id, the label
        association and four aria attributes itself, and a button nested inside
        another button is not valid markup a browser will focus.
      -->
    <!--
        role="combobox" is the select-only combobox pattern, and it is also
        what carries aria-invalid and aria-required: a bare button takes
        neither, so the control could not report its own validity. The role and
        the expanded state are stated here as well as spread, because the
        compiler checks both against the source it can read and it cannot read
        a spread. The spread sets the same expanded value.
      -->
    <button
      bind:this={triggerEl}
      type="button"
      role="combobox"
      aria-expanded={box.open}
      id={fieldId}
      {disabled}
      onclick={() => {
        if (!readonly) box.toggle();
      }}
      onkeydown={(event) => {
        if (!readonly) box.onkeydown(event);
      }}
      aria-invalid={error ? 'true' : undefined}
      aria-required={required ? 'true' : undefined}
      aria-readonly={readonly ? 'true' : undefined}
      aria-describedby={joinIds(describedBy(fieldId, error, hint), callerIds)}
      {...box.triggerAttrs}
      class="{CONTROL_BASE} {controlBorder(!!error, assist.suggested)} flex {readonly
        ? LOCKED
        : 'cursor-pointer'} items-center gap-2 pe-8
          text-start"
    >
      {#if trigger}
        {@render trigger({ selected, open: box.open })}
      {:else if selected}
        {#if selected.icon}
          {@const Icon = selected.icon}
          <Icon size={16} class="shrink-0" />
        {/if}
        <span class="min-w-0 truncate">{selected.label}</span>
      {:else}
        <span class="min-w-0 truncate text-faint">{placeholder ?? ''}</span>
      {/if}
    </button>
    {@render chevron(box.open)}

    <!--
        The value the form actually submits. The visible control is a button,
        which serializes nothing, and a hidden input is barred from constraint
        validation, so `required` is announced through aria-required and
        enforced by the caller rather than by the browser.
      -->
    <input type="hidden" {name} {disabled} value={value ?? ''} />

    {#if box.open}
      <div use:placePanel transition:motion.popover|global class="{PANEL_SURFACE} w-full">
        {#if searchable}
          <div class="border-b border-line p-2">
            <!--
                The second combobox over the same list, and it earns the role:
                the trigger has to announce collapsed while it is closed, and
                this box has to announce the active row while it holds focus.
                It is rendered only while the panel is open, so its expanded
                state is a constant.
              -->
            <input
              bind:this={searchEl}
              type="text"
              role="combobox"
              aria-expanded="true"
              value={query}
              oninput={search}
              onkeydown={(event) => {
                box.onkeydown(event);
              }}
              placeholder="Search"
              aria-label={label ? `Search ${label}` : 'Search options'}
              {...box.triggerAttrs}
              class={PANEL_SEARCH}
            />
          </div>
        {/if}

        <div
          class={PANEL_LIST}
          data-panel-list
          use:panel
          {...box.listAttrs}
          onmousedown={(event) => {
            // A press anywhere in the list must not pull focus out of the
            // search box or the trigger. A disabled row takes no pointer
            // events, so its press lands here rather than on the row, and
            // without this the focus fell to the body, the list closed and a
            // typed query was lost.
            event.preventDefault();
          }}
          aria-busy={loading && remote.slow ? 'true' : undefined}
        >
          {#each blocks as block, position (position)}
            {#if block.group !== undefined}
              <!-- Named once, on the group. The heading repeats it on screen. -->
              <div role="group" aria-label={block.group}>
                <div class={PANEL_GROUP_LABEL} aria-hidden="true">{block.group}</div>
                {#each block.rows as row (row.option.value)}
                  {@render optionRow(row)}
                {/each}
              </div>
            {:else}
              {#each block.rows as row (row.option.value)}
                {@render optionRow(row)}
              {/each}
            {/if}
          {/each}

          {#if rows.length === 0 && !loading}
            <p class={PANEL_EMPTY}>{noun ? `No ${noun} match` : 'No matches'}</p>
          {/if}
          {#if loading && remote.slow}
            <p class={PANEL_EMPTY} in:motion.fade>Loading {noun ?? 'results'}</p>
          {/if}
        </div>
      </div>
    {/if}
  </div>

  <FieldMessage base={fieldId} {error} {hint} />
</div>
