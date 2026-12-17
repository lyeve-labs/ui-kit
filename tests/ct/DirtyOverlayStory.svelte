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
  let shown = $state(true);
  const Overlay = $derived(kind === 'drawer' ? Drawer : Modal);

  // Stands in for a save that lands or a route that changes while the
  // question is open: the page closes the panel, or drops it, from code.
  $effect(() => {
    const shut = () => (open = false);
    const drop = () => (shown = false);
    window.addEventListener('story-close', shut);
    window.addEventListener('story-unmount', drop);
    return () => {
      window.removeEventListener('story-close', shut);
      window.removeEventListener('story-unmount', drop);
    };
  });
</script>

<output data-testid="closes">{closes}</output>
{#if shown}
  <Overlay bind:open title="Edit key" dirty={name !== ''} onclose={() => closes++}>
    <label>Name <input bind:value={name} /></label>
    <button type="button" onclick={() => (open = false)}>Save</button>
  </Overlay>
{/if}
<DialogContainer />
