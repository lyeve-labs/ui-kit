<script lang="ts">
  // Four headers stacked: one with no actions snippet, two whose snippet
  // draws nothing for this reader, and one whose snippet holds a Button. The
  // empty snippet is written across lines around a role check, the way a page
  // writes it, so its output keeps the whitespace text a page leaves.
  import PageHeader from '../../src/lib/components/PageHeader.svelte';
  import Button from '../../src/lib/components/Button.svelte';

  const canEdit = false;
</script>

<div data-testid="bare">
  <PageHeader title="Webhooks" description="Send events to your own endpoints." flush />
</div>

<div data-testid="empty">
  <PageHeader title="Webhooks" description="Send events to your own endpoints." flush>
    {#snippet actions()}
      {#if canEdit}
        <Button>New webhook</Button>
      {/if}
    {/snippet}
  </PageHeader>
</div>

<div data-testid="empty-pair">
  <PageHeader title="Webhooks" description="Send events to your own endpoints." flush>
    {#snippet actions()}
      {#if canEdit}
        <Button variant="secondary">Import</Button>
      {/if}
      {#if canEdit}
        <Button>New webhook</Button>
      {/if}
    {/snippet}
  </PageHeader>
</div>

<div data-testid="filled">
  <PageHeader title="Webhooks" description="Send events to your own endpoints." flush>
    {#snippet actions()}
      <Button>New webhook</Button>
    {/snippet}
  </PageHeader>
</div>
