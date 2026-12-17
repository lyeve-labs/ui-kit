<script lang="ts">
  // A dense form mounted with one click beside a page that already holds a
  // few thousand elements, the shape of a schema editor opening a type: fifty
  // checkboxes, two dozen selects and a short sortable list, inside a size
  // container as such an editor's field list is.
  //
  // The click also brings a stylesheet with it, as a view whose styles load
  // when it opens does. The page's style is then dirty at the document level,
  // so a script that reads a computed style before the frame ends makes the
  // browser restyle and lay out the whole page there and then.
  import Checkbox from '../../src/lib/components/Checkbox.svelte';
  import Select from '../../src/lib/components/Select.svelte';
  import SortableList from '../../src/lib/components/SortableList.svelte';

  let open = $state(false);
  let rows = $state([
    { id: 'region', label: 'region' },
    { id: 'code', label: 'code' },
  ]);

  const page = Array.from({ length: 600 }, (_, i) => i);
  const boxes = Array.from({ length: 50 }, (_, i) => i);
  const selects = Array.from({ length: 24 }, (_, i) => i);
  const options = [
    { value: 'text', label: 'Text' },
    { value: 'number', label: 'Number' },
    { value: 'boolean', label: 'Boolean' },
  ];

  function toggle() {
    if (!open) {
      const sheet = document.createElement('style');
      sheet.textContent = '[data-testid="form"] { outline: 0 }';
      document.head.append(sheet);
    }
    open = !open;
  }
</script>

<button type="button" data-testid="toggle" onclick={toggle}>
  {open ? 'Close the form' : 'Open the form'}
</button>

{#if open}
  <form data-testid="form" class="@container grid grid-cols-4 gap-3 p-4">
    {#each boxes as i (i)}
      <Checkbox label="Option {i + 1}" name="box-{i}" checked={i % 3 === 0} />
    {/each}
    {#each selects as i (i)}
      <Select label="Type {i + 1}" name="type-{i}" {options} value="text" />
    {/each}
    <SortableList bind:items={rows} label="Index fields">
      {#snippet row(item)}
        <span>{item.label}</span>
      {/snippet}
    </SortableList>
  </form>
{/if}

<div class="grid grid-cols-6 gap-2 p-4">
  {#each page as i (i)}
    <div class="rounded-md border border-line p-2 text-sm">
      <span class="font-medium text-fg">Row {i}</span>
      <span class="text-muted">detail {i}</span>
      <span class="text-faint">note</span>
    </div>
  {/each}
</div>
