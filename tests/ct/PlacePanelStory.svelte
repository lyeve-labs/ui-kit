<script lang="ts">
  // A popover an app draws itself, placed by the action the package exports,
  // in a column that clips and is narrower than the window. The column's size
  // is inline, because it has to follow the window for the resize case.
  import { placePanel } from '../../src/lib/index.js';

  let open = $state(false);
</script>

<div
  id="clip"
  style="overflow:hidden;width:min(480px,calc(100vw - 40px));height:400px;margin-inline-start:20px"
>
  <div style="padding-inline-start:50%;padding-top:16px">
    <div id="anchor" class="relative inline-flex">
      <button type="button" onclick={() => (open = !open)}>Problems</button>
      {#if open}
        <div
          id="panel"
          use:placePanel
          class="absolute start-0 z-dropdown w-96 rounded-xl border border-line bg-surface"
        >
          <ul data-panel-list class="max-h-panel-max overflow-y-auto">
            <li>The title is missing on the first page of the flow</li>
            <li>The second step names no content type</li>
          </ul>
        </div>
      {/if}
    </div>
  </div>
</div>
