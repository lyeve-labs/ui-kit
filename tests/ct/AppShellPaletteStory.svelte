<script lang="ts">
  // The shell with commands, beside three places that own Ctrl+K or might:
  // a rich text region, a widget that declares the keys as its own, and one
  // that takes them by preventing their default. It carries a nav and a side
  // panel, which below their breakpoints open as drawers over the page.
  import AppShell from '../../src/lib/components/AppShell.svelte';
  import SidebarNav from '../../src/lib/components/SidebarNav.svelte';
  import type { NavTree } from '../../src/lib/internal/nav-tree.js';

  let {
    withCommands = true,
    panelOpen = false,
    paletteLabel = undefined,
  }: { withCommands?: boolean; panelOpen?: boolean; paletteLabel?: string } = $props();

  const commands = [
    { id: 'users', label: 'Users', group: 'Pages', href: '#users' },
    { id: 'webhooks', label: 'Webhooks', group: 'Pages', href: '#webhooks' },
  ];

  const items: NavTree = [{ id: 'home', label: 'Home', href: '#home' }];

  function linkDialog(event: KeyboardEvent) {
    if (event.key === 'k' && event.ctrlKey) event.preventDefault();
  }
</script>

<AppShell
  section="Home"
  commands={withCommands ? commands : undefined}
  {paletteLabel}
  bind:panelOpen
  panelLabel="Assistant"
>
  {#snippet nav({ rail })}
    <SidebarNav class="min-h-0 w-full flex-1" {items} activePath="#home" collapsed={rail} />
  {/snippet}
  {#snippet panel()}
    <label>Ask <input data-testid="ask" /></label>
  {/snippet}
  <label>Plain field <input data-testid="plain" /></label>
  <div contenteditable="true" data-testid="rich" aria-label="Body" role="textbox" tabindex="0">
    Some text
  </div>
  <div aria-keyshortcuts="Control+K">
    <label>Own shortcut <input data-testid="declared" /></label>
  </div>
  <div onkeydown={linkDialog} role="presentation">
    <label>Handled <input data-testid="handled" /></label>
  </div>
</AppShell>
