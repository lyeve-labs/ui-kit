<script lang="ts">
  // A palette opened from a button, with link rows, rows that run something
  // and enough pages to scroll. One action opens a Modal of its own.
  import CommandPalette, {
    type PaletteCommand,
  } from '../../src/lib/components/CommandPalette.svelte';
  import Input from '../../src/lib/components/Input.svelte';
  import Modal from '../../src/lib/components/Modal.svelte';
  import Users from '@lucide/svelte/icons/users';

  let { startOpen = false }: { startOpen?: boolean } = $props();

  let open = $state(startOpen);
  let ran = $state('');
  let creating = $state(false);

  const pages: PaletteCommand[] = Array.from({ length: 30 }, (_, i) => ({
    id: `page-${i + 1}`,
    label: `Report ${i + 1}`,
    group: 'Reports',
    href: `#report-${i + 1}`,
  }));

  const commands: PaletteCommand[] = [
    { id: 'users', label: 'Users', group: 'Pages', href: '#users', icon: Users, hint: 'Settings' },
    { id: 'roles', label: 'User roles', group: 'Pages', href: '#roles' },
    {
      id: 'webhooks',
      label: 'Webhooks',
      group: 'Pages',
      href: '#webhooks',
      keywords: ['callbacks'],
    },
    { id: 'news', label: 'Release news', group: 'Pages', href: '#news' },
    ...pages,
    { id: 'new', label: 'New content type', group: 'Actions', run: () => (creating = true) },
    { id: 'theme', label: 'Switch theme', group: 'Actions', run: () => (ran = 'theme') },
  ];
</script>

<main tabindex="-1">
  <button type="button" onclick={() => (open = true)}>Open palette</button>
  <p data-testid="ran">{ran}</p>
</main>

<CommandPalette bind:open {commands} />

<Modal bind:open={creating} title="New content type">
  <Input label="Name" />
</Modal>
