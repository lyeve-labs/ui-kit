<script lang="ts">
  // Buttons given a display class by the app. Each display utility is passed
  // bare, to a plain button and to one whose aria-label wraps it in a
  // Tooltip. Two rows of a flex toolbar compare a row whose second button an
  // app hides below md with a row that never held it, so a leftover wrapper
  // or gap shows as a wider row. The rest sit in block boxes, because a flex
  // parent would turn each inline display into its block form.
  import Button from '../../src/lib/components/Button.svelte';

  const DISPLAYS = [
    'hidden',
    'block',
    'flex',
    'grid',
    'inline-block',
    'inline-grid',
    'contents',
    'flow-root',
  ];
</script>

<div class="p-4">
  <div class="inline-flex gap-2" data-testid="row-bare">
    <Button hint={false}>Undo</Button>
  </div>
  <div class="inline-flex gap-2" data-testid="row-hinted">
    <Button hint={false}>Undo</Button>
    <Button class="hidden md:inline-flex" aria-label="Focus mode" data-testid="hinted-toggle">
      F
    </Button>
  </div>
  <div class="inline-flex gap-2" data-testid="row-plain">
    <Button hint={false}>Undo</Button>
    <Button class="hidden md:inline-flex" hint={false} data-testid="plain-toggle">Focus</Button>
  </div>
  <div><Button class="lg:hidden" hint={false} data-testid="lg-hidden">Rail</Button></div>
  <div><Button class="max-md:hidden" aria-label="Wide" data-testid="max-md-hidden">W</Button></div>
  <div><Button class="*:hidden" aria-label="Save" data-testid="children-hidden">S</Button></div>
  <div><Button class="[&>span]:hidden" aria-label="Save" data-testid="span-hidden">S</Button></div>
  {#each DISPLAYS as display (display)}
    <div><Button class={display} hint={false} data-testid="plain-{display}">Save</Button></div>
    <div><Button class={display} aria-label="Save" data-testid="hinted-{display}">S</Button></div>
  {/each}
</div>
