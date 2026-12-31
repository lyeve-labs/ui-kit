<script lang="ts">
  import Button from '../../src/lib/components/Button.svelte';
  import Drawer from '../../src/lib/components/Drawer.svelte';
  import Dropdown from '../../src/lib/components/Dropdown.svelte';
  import ArrowUpDown from '@lucide/svelte/icons/arrow-up-down';
  import Ellipsis from '@lucide/svelte/icons/ellipsis';
  import Settings from '@lucide/svelte/icons/settings';
  let open = $state(false);
  const sorts = [
    { label: 'Newest first', onclick: () => {} },
    { label: 'Oldest first', onclick: () => {} },
  ];

  /** A click that takes no focus, as a button click on macOS, then focus moved by code. */
  function moveFocus() {
    document.querySelector<HTMLElement>('[aria-label="Show more"]')?.focus();
  }
</script>

<div class="flex items-center gap-2 p-8">
  <Button variant="ghost" size="icon" aria-label="Open settings" onclick={() => (open = true)}>
    <Settings size={16} />
  </Button>
  <Button variant="ghost" size="icon" aria-label="Show more">
    <Ellipsis size={16} />
  </Button>
  <Button onmousedown={(e: MouseEvent) => e.preventDefault()} onclick={moveFocus}>
    Move focus
  </Button>
  <Dropdown items={sorts}>
    {#snippet trigger({ toggle, attrs })}
      <Button variant="ghost" size="icon" aria-label="Sort" {...attrs} onclick={toggle}>
        <ArrowUpDown size={16} />
      </Button>
    {/snippet}
  </Dropdown>
</div>
<Drawer bind:open title="Settings" onclose={() => (open = false)}>
  <Button onclick={() => (open = false)}>Close drawer</Button>
  <Button variant="ghost" size="icon" aria-label="More settings">
    <Ellipsis size={16} />
  </Button>
</Drawer>
