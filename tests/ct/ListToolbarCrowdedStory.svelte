<script lang="ts">
  // A filter row whose filters and actions alone nearly fill a 1440 window:
  // a search, two segmented controls of five long options each and three
  // buttons.
  import Button from '../../src/lib/components/Button.svelte';
  import ListToolbar from '../../src/lib/components/ListToolbar.svelte';
  import SearchInput from '../../src/lib/components/SearchInput.svelte';
  import SegmentedControl from '../../src/lib/components/SegmentedControl.svelte';

  let status = $state('all');
  let period = $state('any');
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
          { value: 'review', label: 'Waiting for review' },
          { value: 'live', label: 'Published' },
          { value: 'gone', label: 'Archived entries' },
        ]}
      />
      <SegmentedControl
        label="Period"
        labelHidden
        bind:value={period}
        options={[
          { value: 'any', label: 'Any time at all' },
          { value: 'day', label: 'The last day' },
          { value: 'week', label: 'The last week' },
          { value: 'month', label: 'The last month' },
          { value: 'year', label: 'The last year' },
        ]}
      />
    {/snippet}
    {#snippet actions()}
      <Button variant="ghost">Reset</Button>
      <Button variant="secondary">Save view</Button>
      <Button variant="primary">Apply</Button>
    {/snippet}
  </ListToolbar>
</div>
