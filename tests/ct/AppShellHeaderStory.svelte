<script lang="ts">
  // The header as a console fills it: a long section name, the palette
  // trigger, an assistant button, a status, two icon buttons and the
  // account menu. The status is a quiet icon, or a labeled pill with pill.
  // A note is plain text beside them, as an editor's save state is, and
  // collapsible draws the navigation button on a desktop width too.
  import Sparkles from '@lucide/svelte/icons/sparkles';
  import CircleCheck from '@lucide/svelte/icons/circle-check';
  import Megaphone from '@lucide/svelte/icons/megaphone';
  import AppShell from '../../src/lib/components/AppShell.svelte';
  import AccountMenu from '../../src/lib/components/AccountMenu.svelte';
  import AccountMenuItem from '../../src/lib/components/AccountMenuItem.svelte';
  import Badge from '../../src/lib/components/Badge.svelte';
  import Button from '../../src/lib/components/Button.svelte';
  import SidebarNav from '../../src/lib/components/SidebarNav.svelte';
  import ThemeToggle from '../../src/lib/components/ThemeToggle.svelte';
  import type { NavTree } from '../../src/lib/internal/nav-tree.js';

  let {
    pill = false,
    note = '',
    collapsible = false,
  }: { pill?: boolean; note?: string; collapsible?: boolean } = $props();

  const commands = [{ id: 'users', label: 'Users', group: 'Pages', href: '#users' }];
  const items: NavTree = [{ id: 'home', label: 'Home', href: '#home' }];
</script>

<AppShell
  section="Observability, response cache rules and purge"
  {commands}
  paletteLabel="Go to"
  {collapsible}
>
  {#snippet nav({ rail })}
    <SidebarNav class="min-h-0 w-full flex-1" {items} activePath="#home" collapsed={rail} />
  {/snippet}
  {#snippet headerActions()}
    <Button variant="ghost" size="sm" aria-label="Assistant">
      <Sparkles size={14} aria-hidden="true" />
      <span class="hidden sm:inline">Assistant</span>
    </Button>
    {#if pill}
      <Badge tone="success" size="md" class="h-8">
        <CircleCheck size={14} class="shrink-0" aria-hidden="true" />
        Database synced
      </Badge>
    {:else}
      <Button variant="ghost" size="icon" aria-label="Database synced">
        <CircleCheck size={16} aria-hidden="true" />
      </Button>
    {/if}
    <Button variant="ghost" size="icon" aria-label="What's new">
      <Megaphone size={16} aria-hidden="true" />
    </Button>
    {#if note}<div data-testid="note" class="text-sm">{note}</div>{/if}
    <span class="hidden sm:contents"><ThemeToggle /></span>
    <AccountMenu name="ada@example.com" secondary="Super admin">
      <AccountMenuItem href="#account">Account and appearance</AccountMenuItem>
    </AccountMenu>
  {/snippet}
  <p>Page</p>
</AppShell>
