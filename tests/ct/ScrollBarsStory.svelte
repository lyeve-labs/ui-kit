<script lang="ts">
  // A box that scrolls, and a strip of tabs, which hides its bar.
  import Tabs from '../../src/lib/components/Tabs.svelte';

  const items = Array.from({ length: 30 }, (_, i) => ({ id: `t${i}`, label: `Tab ${i + 1}` }));
  let active = $state('t0');
</script>

<div data-testid="box" class="h-24 w-64 overflow-auto">
  {#each Array.from({ length: 30 }, (_, i) => i) as row (row)}
    <p>Row {row + 1}</p>
  {/each}
</div>
<div class="w-64">
  <Tabs label="Sections" {items} {active} onchange={(id) => (active = id)} />
</div>
