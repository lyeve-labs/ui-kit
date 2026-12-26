<script lang="ts">
  // A notice beside a box an app sizes to the space left over, such as a
  // preview frame. `collapse` is left out for the default and passed as false
  // for a row that takes its height in one step.
  import Alert from '../../src/lib/components/Alert.svelte';
  import Banner from '../../src/lib/components/Banner.svelte';

  let { kind, collapse }: { kind: 'alert' | 'banner'; collapse?: boolean } = $props();

  let shown = $state(false);
</script>

<button type="button" onclick={() => (shown = !shown)}>Toggle</button>
<div data-testid="flow">
  {#if shown}
    {#if kind === 'alert'}
      <Alert tone="success" {collapse}>Version saved.</Alert>
    {:else}
      <Banner tone="success" {collapse}>Version saved.</Banner>
    {/if}
  {/if}
</div>
