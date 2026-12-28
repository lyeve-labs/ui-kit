<script lang="ts">
  import Tooltip from '../../src/lib/components/Tooltip.svelte';

  let pressed = $state(0);
</script>

<!-- At the top of the window, so the hint opens below, over the next row. -->
<div class="flex w-max flex-col items-center gap-2 px-32 pt-10">
  <Tooltip text="Three things stop this flow from being published" position="bottom">
    <button type="button" class="rounded-md border border-line px-3 py-2 text-sm">Status</button>
  </Tooltip>
  <button
    type="button"
    class="rounded-md border border-line px-3 py-2 text-sm"
    onclick={() => (pressed += 1)}
  >
    Save
  </button>
  <output data-testid="pressed">{pressed}</output>
</div>
