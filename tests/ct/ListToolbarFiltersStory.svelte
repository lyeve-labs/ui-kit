<script lang="ts">
  // A list toolbar with a search and a row of filters too wide to sit beside
  // it at 768px and 1280px, once without actions, as a list that filters as
  // it changes has it, and once with Reset and Apply.
  import Button from '../../src/lib/components/Button.svelte';
  import ListToolbar from '../../src/lib/components/ListToolbar.svelte';
</script>

{#snippet search()}
  <input aria-label="Search plugins" class="w-full border border-line" />
{/snippet}
{#snippet filters()}
  <div class="h-9 w-44 border border-line" data-testid="first-filter"></div>
  <div class="h-9 w-[46rem] border border-line"></div>
{/snippet}

<div class="flex flex-col gap-6 p-4">
  <div data-testid="bare">
    <ListToolbar label="Filter the plugins" {search} {filters} />
  </div>
  <div data-testid="acting">
    <ListToolbar label="Filter the plugins" {search} {filters}>
      {#snippet actions()}
        <Button variant="ghost">Reset</Button>
        <Button>Apply</Button>
      {/snippet}
    </ListToolbar>
  </div>
</div>
