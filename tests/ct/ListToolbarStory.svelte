<script lang="ts">
  // A list's filter row as a console draws it: a labeled search, a status
  // filter of four long options that needs about 380px on one line, a
  // labeled select, and a Reset and an Apply in the actions.
  import Button from '../../src/lib/components/Button.svelte';
  import ListToolbar from '../../src/lib/components/ListToolbar.svelte';
  import SearchInput from '../../src/lib/components/SearchInput.svelte';
  import SegmentedControl from '../../src/lib/components/SegmentedControl.svelte';
  import Select from '../../src/lib/components/Select.svelte';

  let { actions = true }: { actions?: boolean } = $props();

  let status = $state('all');
  let author = $state<string | null>('ana');
</script>

<div class="bg-ink p-4" data-testid="frame">
  <ListToolbar label="Filter entries" actions={actions ? buttons : undefined}>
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
          { value: 'review', label: 'Waiting for review' },
          { value: 'live', label: 'Published' },
        ]}
      />
      <Select
        label="Author"
        bind:value={author}
        options={[
          { value: 'ana', label: 'Ana' },
          { value: 'ben', label: 'Ben' },
        ]}
      />
    {/snippet}
  </ListToolbar>
</div>

{#snippet buttons()}
  <Button variant="ghost">Reset</Button>
  <Button variant="primary">Apply</Button>
{/snippet}
