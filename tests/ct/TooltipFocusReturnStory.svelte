<script lang="ts">
  import Button from '../../src/lib/components/Button.svelte';
  import Drawer from '../../src/lib/components/Drawer.svelte';
  import Ellipsis from '@lucide/svelte/icons/ellipsis';
  import Settings from '@lucide/svelte/icons/settings';
  let open = $state(false);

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
</div>
<Drawer bind:open title="Settings" onclose={() => (open = false)}>
  <Button onclick={() => (open = false)}>Close drawer</Button>
  <Button variant="ghost" size="icon" aria-label="More settings">
    <Ellipsis size={16} />
  </Button>
</Drawer>
