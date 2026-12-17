<script lang="ts">
  // A form in a Drawer or a Modal that reports itself dirty once a person
  // types, with the dialog stack the discard question opens in.
  import Drawer from '../../src/lib/components/Drawer.svelte';
  import Modal from '../../src/lib/components/Modal.svelte';
  import DialogContainer from '../../src/lib/components/dialog/DialogContainer.svelte';

  let { kind = 'drawer' }: { kind?: 'drawer' | 'modal' } = $props();

  let open = $state(true);
  let name = $state('');
  let closes = $state(0);
  const Overlay = $derived(kind === 'drawer' ? Drawer : Modal);
</script>

<output data-testid="closes">{closes}</output>
<Overlay bind:open title="Edit key" dirty={name !== ''} onclose={() => closes++}>
  <label>Name <input bind:value={name} /></label>
  <button type="button" onclick={() => (open = false)}>Save</button>
</Overlay>
<DialogContainer />
