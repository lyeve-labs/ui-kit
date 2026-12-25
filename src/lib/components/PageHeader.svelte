<script lang="ts">
  import type { Snippet } from 'svelte';

  interface Props {
    title: string;
    description?: string;
    /**
     * The title row for a page with no room for one: the title drops to body
     * size and the description is not rendered. A full-height page, a split
     * pane or a canvas, spends every pixel it does not give away.
     */
    compact?: boolean;
    /**
     * Drops the bottom margin, for a caller that owns the rhythm itself.
     */
    flush?: boolean;
    class?: string;
    /**
     * A badge drawn right after the title on its line, such as Beta. It sits
     * outside the h1, so the heading's name stays the title alone.
     */
    badge?: Snippet;
    actions?: Snippet;
  }

  let {
    title,
    description = undefined,
    compact = false,
    flush = false,
    class: klass = '',
    badge,
    actions,
  }: Props = $props();
</script>

<!-- The margin is stated before the consumer's class so a page can still
     override it, which is the whole reason it is a separate token rather than
     part of the layout: it used to be appended ahead of `klass` unconditionally,
     and a page asking for a different gap shipped two competing margin
     utilities in one attribute with Tailwind's emitted order picking the winner
     rather than the page. -->
<header class="flex flex-wrap items-start justify-between gap-4 {flush ? '' : 'mb-8'} {klass}">
  <div class="min-w-0">
    <!-- The app shells render their own h1 for the current route, so a heading
         lookup by name matches two elements. This names the page's own title. -->
    <!--
      The page title is the one place the brand type scale had a component to
      land on and did not: eighteen type tokens shipped and nothing referenced
      one of them, while this rendered at 24px, a size the ramp does not
      contain.

      text-h2 and not text-h1. The brand ramp is a marketing ramp: it runs
      64 / 44 / 32 / 22 / 16 and holds nothing between 16 and 22, which is
      where a console's own type lives. A 44px page title over a 14px table on
      a 390px screen is the ramp applied rather than adopted. 32px is the step
      the ramp does hold and the step this was already reaching for.

      The weight is H2's 600 with H2's -0.02em tracking, on a 38px line
      (leading-title). A 700 title at 32px read heavy beside the semibold
      card headings under it, and the tighter tracking is what makes a large
      title read as set rather than typed.

      Below the sm breakpoint it drops to the console's 24/32 step, which
      keeps a long title to fewer lines on a phone. A media query is settled
      before the first paint, so the title never changes size while the
      reader watches.

      Each size token names its own leading and tracking. A `text-*` token
      built from `--text-*` alone sets font-size and leaves line-height to
      whatever it inherits, which is not the ratio the ramp specifies.

      A title can be a user value with no spaces, such as a tenant slug. It
      breaks anywhere only when a word does not fit the line, so a title with
      spaces still wraps at them, and a long slug no longer widens the page.
    -->
    <!-- The badge shares the title's row and keeps its size: a long title
         wraps inside its own box and the badge stays beside its first line,
         on the title's baseline. -->
    <div class="flex items-baseline gap-x-3">
      <h1
        data-testid="page-title"
        class="min-w-0 [overflow-wrap:anywhere] {compact
          ? 'text-sm font-semibold text-fg'
          : 'text-2xl tracking-h2 font-semibold text-fg sm:text-h2 sm:leading-title'}"
      >
        {title}
      </h1>
      {#if badge}
        <span data-testid="page-badge" class="inline-flex shrink-0">{@render badge()}</span>
      {/if}
    </div>
    {#if description && !compact}<p class="mt-1 text-sm text-muted">{description}</p>{/if}
  </div>
  <!-- The slot wraps in two steps. It sits beside the title while both fit
       and drops under it, at the end edge, when they do not. Wider than the
       row on its own, it wraps its controls inside itself, each line ending at
       the end edge, in the order they were given. It used to be `shrink-0`,
       which sizes a flex item to its content and so cannot wrap even when the
       page puts a wrapping row inside it: four actions pushed the primary one
       83px past a 400px screen.

       Below sm it takes a row of its own under the title and starts at the
       start edge, as the title does. Lines that each ended at the end edge
       read as ragged rows a phone reader had to hunt along.

       A page often guards every control in the snippet behind a role check,
       so for some readers it draws nothing, and the empty row still took the
       header's gap under the title. A wrapper with no element in it is
       hidden. It reads element children rather than :empty, because two
       checks side by side leave a white space text node between them. -->
  {#if actions}
    <div
      data-testid="page-actions"
      class="ms-auto flex min-w-0 flex-wrap items-center justify-end gap-2 max-sm:ms-0 max-sm:w-full max-sm:justify-start [&:not(:has(*))]:hidden"
    >
      {@render actions()}
    </div>
  {/if}
</header>
