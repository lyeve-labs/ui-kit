<script lang="ts">
  // A strip over panels that are drawn one at a time, as an editor's are, so
  // the tabs that are not chosen point at panels the page does not hold yet.
  import Tabs from '../../src/lib/components/Tabs.svelte';
  import { tabPanel } from '../../src/lib/internal/tab-panel.js';

  const items = [
    { id: 'definition', label: 'Definition' },
    { id: 'history', label: 'History' },
  ];
  let active = $state('definition');
</script>

<Tabs id="editor" {items} {active} onchange={(id) => (active = id)} />
<div {...tabPanel('editor', active)}>The {active} panel</div>
