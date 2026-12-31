<script lang="ts">
  // Each wrapper an app feeds a snippet that can draw nothing, in four
  // forms: no snippet, a snippet whose one role check fails, a snippet with
  // two failing checks side by side, and a snippet that holds a control. The
  // heading and the toolbar sit in a narrow box with a long first item, so an
  // empty wrapper that is still laid out wraps to a row of its own.
  import Button from '../../src/lib/components/Button.svelte';
  import ListToolbar from '../../src/lib/components/ListToolbar.svelte';
  import SectionHeading from '../../src/lib/components/SectionHeading.svelte';
  import Toolbar from '../../src/lib/components/Toolbar.svelte';

  const canEdit = false;
  const LONG = 'Signing keys that rotate on a schedule';
</script>

<div class="flex flex-col gap-6 p-4">
  <div class="w-72" data-testid="section-bare">
    <SectionHeading>{LONG}</SectionHeading>
  </div>
  <div class="w-72" data-testid="section-empty">
    <SectionHeading>
      {LONG}
      {#snippet actions()}
        {#if canEdit}
          <Button size="sm">Rotate</Button>
        {/if}
      {/snippet}
    </SectionHeading>
  </div>
  <div class="w-72" data-testid="section-empty-pair">
    <SectionHeading>
      {LONG}
      {#snippet actions()}
        {#if canEdit}
          <Button size="sm" variant="ghost">Export</Button>
        {/if}
        {#if canEdit}
          <Button size="sm">Rotate</Button>
        {/if}
      {/snippet}
    </SectionHeading>
  </div>
  <div class="w-72" data-testid="section-filled">
    <SectionHeading>
      {LONG}
      {#snippet actions()}
        <Button size="sm">Rotate</Button>
      {/snippet}
    </SectionHeading>
  </div>

  <div class="w-72" data-testid="toolbar-bare">
    <Toolbar label="Schema"><span class="w-full">{LONG}</span></Toolbar>
  </div>
  <div class="w-72" data-testid="toolbar-empty">
    <Toolbar label="Schema">
      <span class="w-full">{LONG}</span>
      {#snippet actions()}
        {#if canEdit}
          <Button size="sm">Save</Button>
        {/if}
      {/snippet}
    </Toolbar>
  </div>
  <div class="w-72" data-testid="toolbar-empty-pair">
    <Toolbar label="Schema">
      <span class="w-full">{LONG}</span>
      {#snippet actions()}
        {#if canEdit}
          <Button size="sm" variant="ghost">Preview</Button>
        {/if}
        {#if canEdit}
          <Button size="sm">Save</Button>
        {/if}
      {/snippet}
    </Toolbar>
  </div>
  <div class="w-72" data-testid="toolbar-filled">
    <Toolbar label="Schema">
      <span class="w-full">{LONG}</span>
      {#snippet actions()}
        <Button size="sm">Save</Button>
      {/snippet}
    </Toolbar>
  </div>

  {#snippet search()}
    <input aria-label="Search endpoints" class="w-full border border-line" />
  {/snippet}
  <div data-testid="list-bare">
    <ListToolbar label="Filter endpoints" {search} />
  </div>
  <div data-testid="list-empty">
    <ListToolbar label="Filter endpoints" {search}>
      {#snippet filters()}
        {#if canEdit}
          <Button size="sm">Admin</Button>
        {/if}
      {/snippet}
    </ListToolbar>
  </div>
  <div data-testid="list-empty-pair">
    <ListToolbar label="Filter endpoints" {search}>
      {#snippet filters()}
        {#if canEdit}
          <Button size="sm">Admin</Button>
        {/if}
        {#if canEdit}
          <Button size="sm">Public</Button>
        {/if}
      {/snippet}
    </ListToolbar>
  </div>
  <div data-testid="list-filled">
    <ListToolbar label="Filter endpoints" {search}>
      {#snippet filters()}
        <Button size="sm">Admin</Button>
      {/snippet}
    </ListToolbar>
  </div>
</div>
