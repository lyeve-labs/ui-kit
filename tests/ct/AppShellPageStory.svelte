<script lang="ts">
  // A console page as the audit swept it: a crumb trail in the header, a
  // titled page with a badge and three actions, a row of figures and a list
  // whose last column holds the row actions. `long` makes the page taller
  // than the window, so it scrolls.
  import AppShell from '../../src/lib/components/AppShell.svelte';
  import Badge from '../../src/lib/components/Badge.svelte';
  import Button from '../../src/lib/components/Button.svelte';
  import PageShell from '../../src/lib/components/PageShell.svelte';
  import SidebarNav from '../../src/lib/components/SidebarNav.svelte';
  import Stat from '../../src/lib/components/Stat.svelte';
  import Table from '../../src/lib/components/Table.svelte';
  import type { NavTree } from '../../src/lib/internal/nav-tree.js';

  let {
    long = false,
    section = ['Access', 'API access'],
  }: { long?: boolean; section?: string | string[] } = $props();

  const items: NavTree = [{ id: 'keys', label: 'API access', href: '#keys' }];
  const rows = Array.from({ length: long ? 30 : 3 }, (_, i) => ({
    name: `Deploy key ${i + 1}`,
    prefix: `lyv_live_${(i + 1) * 7919}`,
    scope: 'content:read content:write media:read',
    created: '2026-12-24 14:45',
  }));
</script>

<AppShell {section}>
  {#snippet nav({ rail })}
    <SidebarNav class="min-h-0 w-full flex-1" {items} activePath="#keys" collapsed={rail} />
  {/snippet}
  {#snippet headerActions()}
    <Button variant="ghost" size="sm">Help</Button>
  {/snippet}
  <PageShell title="API access" description="Keys that sign requests to the engine." width="wide">
    {#snippet badge()}<Badge tone="brand">Beta</Badge>{/snippet}
    {#snippet actions()}
      <Button variant="secondary" size="sm">Releases</Button>
      <Button variant="secondary" size="sm">Activity</Button>
      <Button size="sm">Create key</Button>
    {/snippet}
    <div class="grid grid-cols-2 gap-4 lg:grid-cols-4">
      <Stat label="Keys" value="22,943" />
      <Stat label="Used today" value={128} tone="success" />
      <Stat label="Expiring" value={3} tone="warn" />
      <Stat label="Revoked" value={1} accent="violet" />
    </div>
    <Table label="API keys">
      <thead>
        <tr>
          <th scope="col">Name</th>
          <th scope="col">Prefix</th>
          <th scope="col">Scope</th>
          <th scope="col">Created</th>
          <th scope="col">Actions</th>
        </tr>
      </thead>
      <tbody>
        {#each rows as row (row.name)}
          <tr>
            <td>{row.name}</td>
            <td data-cell="nowrap">{row.prefix}</td>
            <td data-cell="nowrap">{row.scope}</td>
            <td data-cell="nowrap">{row.created}</td>
            <td>
              <Button variant="ghost" size="sm">Edit</Button>
              <Button variant="ghost" size="sm">Delete</Button>
            </td>
          </tr>
        {/each}
      </tbody>
    </Table>
  </PageShell>
</AppShell>
