<script lang="ts">
  import Alert from '../../src/lib/components/Alert.svelte';
  import Button from '../../src/lib/components/Button.svelte';
  import Drawer from '../../src/lib/components/Drawer.svelte';
  import Input from '../../src/lib/components/Input.svelte';

  let open = $state(false);
  let saved = $state(false);

  function save() {
    open = false;
    saved = true;
  }
</script>

<div class="flex flex-col gap-4 p-8">
  <Button onclick={() => (open = true)}>Open</Button>
  {#if saved}<Alert tone="success">Saved.</Alert>{/if}
  <p>Below the notice</p>
</div>
<Drawer bind:open title="Settings">
  <Input label="Name" name="name" />
  <Button onclick={() => (open = false)}>Cancel</Button>
  <Button onclick={save}>Save</Button>
</Drawer>
