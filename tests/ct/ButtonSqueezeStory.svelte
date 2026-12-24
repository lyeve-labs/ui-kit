<script lang="ts">
  // A row of icon buttons in a table cell and in a flex box, each narrower
  // than the row, and a full-width button whose long label truncates. The
  // icon-only button keeps its default hint, which wraps it in a Tooltip.
  import { RotateCcw, Trash2, X } from '@lucide/svelte';
  import Button from '../../src/lib/components/Button.svelte';
</script>

{#snippet row(at: string)}
  <div class="flex items-center gap-1">
    <Button variant="ghost" size="sm" hint={false} data-testid="{at}-replay">
      <RotateCcw size={16} data-testid="{at}-replay-icon" />
      Replay
    </Button>
    <Button variant="ghost" size="sm" hint={false} data-testid="{at}-dismiss">
      <X size={16} data-testid="{at}-dismiss-icon" />
      Dismiss
    </Button>
    <Button variant="ghost" size="icon" aria-label="Delete" data-testid="{at}-delete">
      <Trash2 size={16} data-testid="{at}-delete-icon" />
    </Button>
  </div>
{/snippet}

<div class="flex flex-col gap-6 p-4">
  <div class="w-48 overflow-x-auto" data-testid="drawer">
    <table class="w-full">
      <tbody>
        <tr>
          <td>https://hooks.example.com/orders/created</td>
          <td>{@render row('cell')}</td>
        </tr>
      </tbody>
    </table>
  </div>
  <div class="flex w-16">{@render row('flex')}</div>
  <div class="w-48" data-testid="full-box">
    <Button full hint={false} data-testid="full">
      <span class="truncate" data-testid="full-label">
        Replay every failed delivery for this endpoint
      </span>
    </Button>
  </div>
  <div class="flex w-48 flex-col" data-testid="full-column">
    <Button full hint={false} data-testid="full-column-button">
      <span class="truncate" data-testid="full-column-label">
        Replay every failed delivery for this endpoint
      </span>
    </Button>
  </div>
</div>
