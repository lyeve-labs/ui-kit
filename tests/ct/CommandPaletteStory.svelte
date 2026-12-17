<script lang="ts">
  // A palette opened from a button, with link rows, rows that run something
  // and enough pages to scroll. One action opens a Modal of its own. A click
  // on a link to /next-page is taken the way a client router takes it: the
  // address changes and the new page's autofocus field takes focus at once.
  // A link to /kept-page changes the address and leaves focus where it is,
  // as a router told to keep focus does.
  import CommandPalette, {
    type PaletteCommand,
  } from '../../src/lib/components/CommandPalette.svelte';
  import Input from '../../src/lib/components/Input.svelte';
  import Modal from '../../src/lib/components/Modal.svelte';
  import Users from '@lucide/svelte/icons/users';
  import { tick } from 'svelte';

  let {
    startOpen = false,
    noun = undefined,
  }: { startOpen?: boolean; noun?: { one: string; other: string } } = $props();

  let open = $state(startOpen);
  let ran = $state('');
  let creating = $state(false);
  let route = $state('home');

  $effect(() => {
    function takeLink(event: MouseEvent) {
      const link = (event.target as Element).closest('a');
      const href = link?.getAttribute('href');
      if (href !== '/next-page' && href !== '/kept-page') return;
      event.preventDefault();
      history.pushState({}, '', href);
      if (href === '/next-page') navigate('next');
    }
    document.addEventListener('click', takeLink);
    return () => document.removeEventListener('click', takeLink);
  });

  async function navigate(to: string) {
    route = to;
    await tick();
    document.querySelector<HTMLElement>('[autofocus]')?.focus();
  }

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
    { id: 'next', label: 'Next page', group: 'Pages', href: '/next-page' },
    { id: 'kept', label: 'Kept focus page', group: 'Pages', href: '/kept-page' },
    ...pages,
    { id: 'new', label: 'New content type', group: 'Actions', run: () => (creating = true) },
    { id: 'theme', label: 'Switch theme', group: 'Actions', run: () => (ran = 'theme') },
  ];
</script>

<main tabindex="-1">
  <button type="button" onclick={() => (open = true)}>Open palette</button>
  <p data-testid="ran">{ran}</p>
  {#if route === 'next'}
    <!-- svelte-ignore a11y_autofocus -->
    <input autofocus aria-label="Next page field" />
  {/if}
</main>

<CommandPalette bind:open {commands} {noun} />

<Modal bind:open={creating} title="New content type">
  <Input label="Name" />
</Modal>
