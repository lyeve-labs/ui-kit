<script lang="ts">
  // An ordinary list's filter row, with room to spare at 1440: a search, one
  // segmented control and two buttons.
  import Button from '../../src/lib/components/Button.svelte';
  import ListToolbar from '../../src/lib/components/ListToolbar.svelte';
  import SearchInput from '../../src/lib/components/SearchInput.svelte';
  import SegmentedControl from '../../src/lib/components/SegmentedControl.svelte';

  let status = $state('all');
</script>

<div class="bg-ink p-4">
  <ListToolbar label="Filter entries">
    {#snippet search()}
      <SearchInput label="Search entries" />
    {/snippet}
    {#snippet filters()}
      <SegmentedControl
        label="Status"
        labelHidden
        bind:value={status}
        options={[
          { value: 'all', label: 'Every status' },
          { value: 'draft', label: 'Drafts only' },
          { value: 'live', label: 'Published' },
        ]}
      />
    {/snippet}
    {#snippet actions()}
      <Button variant="ghost">Reset</Button>
      <Button variant="primary">Apply</Button>
    {/snippet}
  </ListToolbar>
</div>
