<script lang="ts">
  // A Modal opened from inside an open Drawer, the way a page asks to confirm
  // a step without losing the form under it.
  import Drawer from '../../src/lib/components/Drawer.svelte';
  import Modal from '../../src/lib/components/Modal.svelte';

  let drawer = $state(true);
  let modal = $state(false);
</script>

<Drawer bind:open={drawer} title="Edit key">
  <button type="button" onclick={() => (modal = true)}>Confirm</button>
  <Modal bind:open={modal} title="Are you sure">
    <p>The key changes for every client.</p>
  </Modal>
</Drawer>
