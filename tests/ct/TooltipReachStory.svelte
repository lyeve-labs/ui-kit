<script lang="ts">
  import Tooltip from '../../src/lib/components/Tooltip.svelte';

  let { scene }: { scene: 'sides' | 'wide' | 'edge' } = $props();

  const sides = ['top', 'bottom', 'left', 'right'] as const;
</script>

{#if scene === 'sides'}
  <!-- Room on every side, so no hint flips away from the side it asks for. -->
  <div class="grid w-max grid-cols-2 place-items-center gap-32 p-32">
    {#each sides as side (side)}
      <Tooltip text="Hint {side}" position={side}>
        <button type="button" class="rounded-md border border-line px-3 py-2 text-sm">
          {side}
        </button>
      </Tooltip>
    {/each}
  </div>
{:else if scene === 'wide'}
  <!-- A trigger far wider than the hint centered on it. -->
  <div class="p-32">
    <Tooltip text="Hint" position="top">
      <button type="button" class="w-80 rounded-md border border-line px-3 py-2 text-sm">
        wide
      </button>
    </Tooltip>
  </div>
{:else}
  <!-- A trigger at the window's right edge, whose hint shifts left to stay 8 px inside. -->
  <div class="fixed top-40 right-0">
    <Tooltip text="A hint long enough to shift left and stay inside the window" position="top">
      <button type="button" class="rounded-md border border-line px-3 py-2 text-sm">edge</button>
    </Tooltip>
  </div>
{/if}
