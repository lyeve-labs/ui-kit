<script lang="ts">
  /* A Dropdown whose trigger spreads the attributes it is handed, as a caller should. */
  import Dropdown from '../../src/lib/components/Dropdown.svelte';

  const items = [{ label: 'Edit', onclick: () => {} }];
</script>

<Dropdown {items}>
  {#snippet trigger({ toggle, attrs })}
    <button type="button" {...attrs} onclick={toggle}>Open menu</button>
  {/snippet}
</Dropdown>
