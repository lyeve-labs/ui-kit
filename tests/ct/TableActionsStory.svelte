<script lang="ts">
  // A list wider than a phone whose last column holds the row actions, with
  // an empty state row that spans every column.
  import Button from '../../src/lib/components/Button.svelte';
  import Table from '../../src/lib/components/Table.svelte';

  let {
    actions = true,
    striped = false,
    dir = 'ltr',
  }: { actions?: boolean; striped?: boolean; dir?: 'ltr' | 'rtl' } = $props();

  const rows = [
    { name: 'Deploy key', prefix: 'lyv_live_7919', scope: 'content:read content:write' },
    { name: 'Preview key', prefix: 'lyv_test_15838', scope: 'content:read media:read' },
    { name: 'Import key', prefix: 'lyv_live_23757', scope: 'imports:write' },
  ];
</script>

<div {dir} class="bg-ink p-4">
  <Table {actions} {striped} label="API keys">
    <thead>
      <tr>
        <th scope="col">Name</th>
        <th scope="col">Prefix</th>
        <th scope="col">Scope</th>
        <th scope="col">Created</th>
        <th scope="col" data-testid="actions-head">Actions</th>
      </tr>
    </thead>
    <tbody>
      {#each rows as row, i (row.name)}
        <tr data-testid="row-{i}">
          <td data-cell="nowrap">{row.name}</td>
          <td data-cell="nowrap">{row.prefix}</td>
          <td data-cell="nowrap">{row.scope}</td>
          <td data-cell="nowrap">2026-12-24 14:45</td>
          <td>
            <div class="flex items-center justify-end gap-1">
              <Button variant="ghost" size="sm">Edit</Button>
              <Button variant="ghost" size="sm">Delete</Button>
            </div>
          </td>
        </tr>
      {/each}
      <tr data-testid="empty-row"><td colspan="5">No revoked keys.</td></tr>
    </tbody>
  </Table>
</div>
