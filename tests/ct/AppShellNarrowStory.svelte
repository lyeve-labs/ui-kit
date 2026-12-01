<script lang="ts">
  // The shell at phone width as a console mounts it: a section name longer
  // than the bar and a cluster of actions that never gives way.
  import AppShell from '../../src/lib/components/AppShell.svelte';
</script>

<AppShell section="Settings, permissions and the roles every tenant grants its members">
  {#snippet headerActions()}
    <button type="button" class="h-11 w-11">A</button>
    <button type="button" class="h-11 w-24">Synced</button>
    <button type="button" class="h-11 w-11">M</button>
  {/snippet}
  <p>Page</p>
</AppShell>
