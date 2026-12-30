<script lang="ts">
  // The row menus of a long list, in the boxes a console draws them in: a
  // region that scrolls under a header, and in it a Table, whose frame and
  // sideways scroller both run past the window with the rows.
  import Dropdown from '../../src/lib/components/Dropdown.svelte';
  import Table from '../../src/lib/components/Table.svelte';

  // `around` is empty space over and under the list, so a short one can be
  // scrolled to either edge of the region.
  let { count = 24, around = 0 }: { count?: number; around?: number } = $props();

  const rows = $derived(Array.from({ length: count }, (_, i) => `Page ${i + 1}`));
  const items = ['Duplicate', 'Add a translation', 'Archive'].map((label) => ({
    label,
    onclick: () => {},
  }));
</script>

<div style="height:56px">Header</div>
<div id="region" style="overflow:auto;height:calc(100vh - 56px)">
  <div style:height="{around}px"></div>
  <Table label="Pages" actions>
    <thead><tr><th scope="col">Page</th><th scope="col">Actions</th></tr></thead>
    <tbody>
      {#each rows as row (row)}
        <tr>
          <td>{row}</td>
          <td>
            <Dropdown {items} align="right">
              {#snippet trigger({ toggle })}
                <button type="button" onclick={toggle}>{row} menu</button>
              {/snippet}
            </Dropdown>
          </td>
        </tr>
      {/each}
    </tbody>
  </Table>
  <div style:height="{around}px"></div>
</div>
