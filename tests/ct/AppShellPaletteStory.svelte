<script lang="ts">
  // The shell with commands, beside three places that own Ctrl+K or might:
  // a rich text region, a widget that declares the keys as its own, and one
  // that takes them by preventing their default.
  import AppShell from '../../src/lib/components/AppShell.svelte';

  let { withCommands = true }: { withCommands?: boolean } = $props();

  const commands = [
    { id: 'users', label: 'Users', group: 'Pages', href: '#users' },
    { id: 'webhooks', label: 'Webhooks', group: 'Pages', href: '#webhooks' },
  ];

  function linkDialog(event: KeyboardEvent) {
    if (event.key === 'k' && event.ctrlKey) event.preventDefault();
  }
</script>

<AppShell section="Home" commands={withCommands ? commands : undefined}>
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
