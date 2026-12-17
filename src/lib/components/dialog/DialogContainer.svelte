<script lang="ts">
  /**
   * Renders the dialog stack.
   *
   * Mount once near the app root (in +layout.svelte). It reads the
   * module-level stack, so it takes no props. A second one mounted beside it
   * draws nothing until the first unmounts, so no dialog shows twice.
   *
   * Dialogs stack bottom-to-top. Newest renders on top.
   * Each dialog gets its own focus trap, ESC handler, and backdrop.
   */
  import { claimContainer, drawsStack, getDialogStack } from './dialog-manager.svelte';
  import Dialog from './Dialog.svelte';

  const self = Symbol('DialogContainer');

  $effect(() => claimContainer(self));
</script>

{#if drawsStack(self)}
  {#each getDialogStack() as entry (entry.id)}
    <Dialog {entry} />
  {/each}
{/if}
