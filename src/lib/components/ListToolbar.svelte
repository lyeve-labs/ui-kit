<script lang="ts">
  /**
   * The row above a list: the search at the leading edge, then the filters,
   * then the actions, pushed to the trailing edge.
   *
   * A list that builds this row by hand picks its own place for the search,
   * its own side for the filters, and whether a phone gets a horizontal
   * scrollbar. The order is fixed here so a page cannot choose it.
   *
   * Below `md` each slot takes a whole row, so the filters neither squeeze the
   * search to nothing nor float at the trailing edge. From `md` every slot sits
   * on the row's bottom edge, so a field with its label above it and a control
   * without one line up on the field.
   *
   * From `md` the search never narrows below 20rem. When the row cannot hold
   * that beside the filters and the actions, the filters wrap to a row of
   * their own, and the actions after them, both at the trailing edge, so the
   * search stays a field a person can type in. Without actions the filters
   * start that row at the leading edge, under the search, because at the
   * trailing edge they began mid-row under nothing.
   *
   * Whether the filters apply as they change or wait for a submit is the
   * host's choice. A host that submits wraps the toolbar in its form and puts
   * the submit in `actions`.
   */
  import type { Snippet } from 'svelte';
  import Toolbar from './Toolbar.svelte';

  interface Props {
    /** The accessible name, so a reader can tell this toolbar from the page's others. */
    label: string;
    /** The search field, or the list's one text filter. */
    search?: Snippet;
    /** Segmented controls, selects and date pickers, after the search. */
    filters?: Snippet;
    /** Buttons that act on the filters, such as Reset and Apply, last. */
    actions?: Snippet;
    class?: string;
  }

  let { label, search, filters, actions, class: klass = '' }: Props = $props();

  const SLOT = 'w-full min-w-0 md:w-auto md:self-end';
</script>

<Toolbar {label} class={klass}>
  {#if search}
    <!-- The slot takes the room the filters and the actions leave, and the
         field inside it stops at its cap. The slot then holds the filters
         at the trailing edge on a roomy row, and the actions' own auto
         margin acts only on a row the actions start. -->
    <div class="{SLOT} md:min-w-xs md:flex-1" data-slot="search">
      <div class="md:max-w-md">
        {@render search()}
      </div>
    </div>
  {/if}
  {#if filters}
    <!-- A segmented control keeps each segment's words on one line, so four
         long options can be wider than a phone. The radio form then scrolls
         sideways inside itself under a finger, so the page never scrolls
         sideways. A row of links stacks into a column, as it does anywhere. A
         filter with more options is FilterChips, whose chips wrap.

         The scroll is on the control and never on the row, so only the
         control that is too wide moves and the search and the other filters
         stay in place. role="group" is not the hook: Select marks its own
         option groups with it and DateTimePicker marks the control that opens
         a calendar. The control is positioned, so a hidden element inside it
         scrolls with it rather than lengthening the page's scroll range.

         An app may guard every filter behind a role check, so for some
         readers the snippet draws nothing. A wrapper with no element in it
         is hidden, or on a phone it takes an empty row and the row gap. -->
    <div
      class="{SLOT} flex max-w-full flex-wrap items-end gap-2 {actions
        ? 'md:ms-auto'
        : ''} [&_[role=radiogroup]]:relative [&_[role=radiogroup]]:max-w-full [&_[role=radiogroup]]:overflow-x-auto [&_[role=radiogroup]]:whitespace-nowrap [&:not(:has(*))]:hidden"
      data-slot="filters"
    >
      {@render filters()}
    </div>
  {/if}
  {#if actions}
    <div
      class="{SLOT} flex flex-wrap items-center justify-end gap-2 md:ms-auto"
      data-slot="actions"
    >
      {@render actions()}
    </div>
  {/if}
</Toolbar>
