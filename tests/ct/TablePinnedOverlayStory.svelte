<script lang="ts">
  // A list whose pinned actions cell opens a menu and shows a hint below its
  // control, both of which reach over the rows after it. A sticky bar sits
  // above the table and a scrim can cover the page, so a spec can check that
  // a raised cell stays under both.
  import Ellipsis from '@lucide/svelte/icons/ellipsis';
  import Button from '../../src/lib/components/Button.svelte';
  import Dropdown from '../../src/lib/components/Dropdown.svelte';
  import Table from '../../src/lib/components/Table.svelte';
  import Tooltip from '../../src/lib/components/Tooltip.svelte';

  let { cell = 'wrap', scrim = false }: { cell?: 'wrap' | 'truncate'; scrim?: boolean } = $props();

  const rows = ['Deploy key', 'Preview key', 'Import key', 'Backup key', 'Audit key'];
  const items = [
    { label: 'Edit row', onclick: () => {} },
    { label: 'Set primary', onclick: () => {} },
    { label: 'Delete', variant: 'danger' as const, onclick: () => {} },
  ];
</script>

<div class="min-h-[300vh] bg-ink">
  <div data-testid="bar" class="sticky top-0 z-10 h-12 bg-surface-2"></div>
  <div class="p-4">
    <Table actions {cell} label="API keys">
      <thead>
        <tr>
          <th scope="col">Name</th>
          <th scope="col">Prefix</th>
          <th scope="col">Scope</th>
          <th scope="col">Actions</th>
        </tr>
      </thead>
      <tbody>
        {#each rows as row, i (row)}
          <tr data-testid="row-{i}">
            <td>{row}</td>
            <td>lyv_live_{7919 + i}</td>
            <td>content:read content:write</td>
            <td>
              <div class="flex items-center justify-end gap-1">
                <Tooltip text="Copies the key prefix" position="bottom">
                  <Button variant="ghost" size="sm">Copy</Button>
                </Tooltip>
                <Dropdown {items} align="right">
                  {#snippet trigger({ toggle, attrs })}
                    <Button
                      variant="ghost"
                      size="sm"
                      aria-label="Actions for {row}"
                      {...attrs}
                      onclick={toggle}
                    >
                      <Ellipsis size={14} />
                    </Button>
                  {/snippet}
                </Dropdown>
              </div>
            </td>
          </tr>
        {/each}
      </tbody>
    </Table>
  </div>
  {#if scrim}
    <div data-testid="scrim" class="fixed inset-0 z-overlay bg-ink/60"></div>
  {/if}
</div>
