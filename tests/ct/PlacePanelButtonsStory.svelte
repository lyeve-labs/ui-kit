<script lang="ts">
  // A popover an app draws itself whose list is plain button rows, with no
  // listbox or menu role, near the top of a short window.
  import { placePanel } from '../../src/lib/index.js';

  let open = $state(false);
  const problems = Array.from({ length: 12 }, (_, i) => `Step ${i + 1} names no content type`);
</script>

<div style="padding:16px">
  <div id="anchor" class="relative inline-flex">
    <button type="button" onclick={() => (open = !open)}>Problems</button>
    {#if open}
      <div
        id="panel"
        role="region"
        aria-label="Problems"
        use:placePanel
        class="absolute start-0 z-dropdown w-96 rounded-xl border border-line bg-surface"
      >
        <ul id="list" data-panel-list class="max-h-panel-max overflow-y-auto p-1">
          {#each problems as problem (problem)}
            <li>
              <button type="button" class="block w-full px-3 py-2 text-start">{problem}</button>
            </li>
          {/each}
        </ul>
      </div>
    {/if}
  </div>
</div>
