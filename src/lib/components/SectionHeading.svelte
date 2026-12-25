<script lang="ts">
  /**
   * A heading for a section of a page, with an optional row of controls beside
   * it.
   *
   * Fourteen distinct class strings serve this role across one app, so two
   * sections on the same page render at different sizes and weights, and some
   * of them are a styled `div` that no heading query can find. Taking the level
   * rather than a free-form class means the type treatment cannot disagree with
   * the element, and the element is always a real heading.
   */
  import type { Snippet } from 'svelte';
  import { sectionHeading, type SectionVariant } from '../internal/layout.js';

  interface Props {
    /** 2 under a page title, 3 inside a card. The element, not the treatment. */
    level?: 2 | 3;
    /**
     * `eyebrow` is the small uppercase label above a band. It is separate from
     * `level` because an eyebrow appears at both.
     */
    variant?: SectionVariant;
    actions?: Snippet;
    class?: string;
    children: Snippet;
  }

  let { level = 2, variant = 'default', actions, class: klass = '', children }: Props = $props();
</script>

<div class="flex flex-wrap items-center justify-between gap-4 {klass}">
  <!-- Two branches rather than one dynamic element: the level is a document
       structure decision, and a reader of this file should be able to see both
       headings it can produce. -->
  {#if level === 2}
    <h2 class={sectionHeading(2, variant)}>{@render children()}</h2>
  {:else}
    <h3 class={sectionHeading(3, variant)}>{@render children()}</h3>
  {/if}

  <!-- Wraps as PageHeader's slot does: beside the heading while it fits,
       under it at the end edge when not, and inside itself when wider than
       the row. Five filter chips in this slot ran 212px past a phone's edge
       while it was `shrink-0`.

       An app often guards every control in the snippet behind a role check,
       so for some readers it draws nothing, and the empty wrapper wrapped
       under a long heading and added the row gap. A wrapper with no element
       in it is hidden. It reads element children rather than :empty, because
       two checks side by side leave a white space text node between them. -->
  {#if actions}
    <div
      class="ms-auto flex min-w-0 flex-wrap items-center justify-end gap-2 [&:not(:has(*))]:hidden"
    >
      {@render actions()}
    </div>
  {/if}
</div>
