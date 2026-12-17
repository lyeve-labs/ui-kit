<script lang="ts">
  // A popover an app draws itself whose list is plain button rows, with no
  // listbox or menu role, in a short window. A heading above the list and a
  // fixed row height stand in for a problems menu with two-line rows.
  import { placePanel } from '../../src/lib/index.js';

  let {
    top = 16,
    heading = false,
    row,
  }: { top?: number; heading?: boolean; row?: number } = $props();

  let open = $state(false);
  const problems = Array.from({ length: 12 }, (_, i) => `Step ${i + 1} names no content type`);
</script>

<div style="padding:16px;padding-top:{top}px">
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
        {#if heading}
          <p class="h-8 px-3 py-1.5 text-sm">12 problems</p>
        {/if}
        <ul id="list" data-panel-list class="max-h-panel-max overflow-y-auto p-1">
          {#each problems as problem (problem)}
            <li>
              <button
                type="button"
                class="block w-full px-3 py-2 text-start"
                style:height={row === undefined ? undefined : `${row}px`}
              >
                {problem}
              </button>
            </li>
          {/each}
        </ul>
      </div>
    {/if}
  </div>
</div>
