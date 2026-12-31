<script lang="ts">
  // A Stat at each size with and without the monospaced family, so a test
  // reads the figures of every value side by side.
  import Stat from '../../src/lib/components/Stat.svelte';

  const sizes = ['sm', 'md'] as const;
</script>

<div class="bg-ink flex gap-4 p-6">
  {#each sizes as size (size)}
    <div data-testid="{size}-plain"><Stat label="Entries" value="22,943" {size} /></div>
    <div data-testid="{size}-mono"><Stat label="Request" value="7f3a2c91" {size} mono /></div>
  {/each}
</div>
