<script lang="ts">
  // A calendar in a dialog too short for it, over a page that could scroll.
  import DatePicker from '../../src/lib/components/DatePicker.svelte';
  import Modal from '../../src/lib/components/Modal.svelte';

  let open = $state(true);
</script>

<div style="height:3000px">Page</div>
<Modal bind:open title="Schedule">
  <DatePicker id="when" label="When" value="2026-11-25" />
  {#snippet footer()}
    <button type="button">Save</button>
  {/snippet}
</Modal>
