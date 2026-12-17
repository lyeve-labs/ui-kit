<script lang="ts">
  // Rows whose own dialog deletes them, so the control that opened the dialog
  // is gone when it closes. `inDrawer` puts the rows inside an open Drawer.
  import Drawer from '../../src/lib/components/Drawer.svelte';
  import Modal from '../../src/lib/components/Modal.svelte';

  let { inDrawer = false }: { inDrawer?: boolean } = $props();

  let rows = $state(['alpha', 'beta']);
  let asking = $state<string | null>(null);

  function remove() {
    rows = rows.filter((r) => r !== asking);
    asking = null;
  }
</script>

{#snippet list()}
  <ul>
    {#each rows as row (row)}
      <li><button type="button" onclick={() => (asking = row)}>Delete {row}</button></li>
    {/each}
  </ul>
  <Modal open={asking !== null} title="Delete row" onclose={() => (asking = null)}>
    <button type="button" onclick={remove}>Delete</button>
  </Modal>
{/snippet}

<main tabindex="-1">
  <h1>Rows</h1>
  {#if inDrawer}
    <Drawer open title="Rows panel">{@render list()}</Drawer>
  {:else}
    {@render list()}
  {/if}
</main>
