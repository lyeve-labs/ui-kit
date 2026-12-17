<script lang="ts">
  // A strip that mounts with a large panel in one click, as an editor opens
  // a record with its tabs above a few hundred rows. `probe` reads a box from
  // an effect beside the strip, a read the measurement has to see. `width`
  // narrows the strip until it scrolls.
  import { untrack } from 'svelte';
  import Tabs from '../../src/lib/components/Tabs.svelte';

  let { probe = false, width = 640 }: { probe?: boolean; width?: number } = $props();

  let open = $state(false);
  let active = $state('fields');
  let panel: HTMLElement | undefined = $state();
  const items = [
    { id: 'general', label: 'General' },
    { id: 'fields', label: 'Fields', count: 300 },
    { id: 'relations', label: 'Relations' },
    { id: 'indexes', label: 'Indexes' },
  ];
  // Five elements a row: 1,500 beside the strip.
  const rows = Array.from({ length: 300 }, (_, i) => i);

  $effect(() => {
    if (probe && panel) untrack(() => panel!.getBoundingClientRect());
  });
</script>

<button type="button" data-testid="open" onclick={() => (open = true)}>Open</button>
{#if open}
  <div style="width:{width}px">
    <Tabs {items} {active} onchange={(id) => (active = id)} />
  </div>
  <div bind:this={panel}>
    {#each rows as i (i)}
      <div class="flex gap-2 border-b border-line">
        <span class="font-medium">Field {i}</span>
        <span class="text-muted">text</span>
        <span>Required</span>
        <span class="text-faint">{i % 3 === 0 ? 'indexed' : ''}</span>
      </div>
    {/each}
  </div>
{/if}
