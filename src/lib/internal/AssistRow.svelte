<script lang="ts">
  /**
   * A control's label line, which gains the accept and reject buttons while
   * the field holds a suggestion. Outside a FormAssist it renders the line
   * alone, so the control draws what it always drew.
   */
  import type { Snippet } from 'svelte';
  import AssistActions from './AssistActions.svelte';
  import type { AssistField } from './assist.svelte.js';

  interface Props {
    field: AssistField;
    children: Snippet;
  }

  let { field, children }: Props = $props();
</script>

<!-- Under a finger the buttons are as tall as a control, so a field in a
     FormAssist holds its label line at that height from the start, and a
     suggestion arriving moves nothing below it. A field with no label keeps
     no empty line. -->
{#if field.pending || field.assisted}
  <div class="flex items-center gap-2 empty:hidden coarse:min-h-control">
    {@render children()}{#if field.pending}<AssistActions {field} />{/if}
  </div>
{:else}
  {@render children()}
{/if}
