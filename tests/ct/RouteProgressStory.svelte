<script lang="ts">
  // A navigation the test ends by hand, the way a router's settles.
  import RouteProgress from '../../src/lib/components/RouteProgress.svelte';

  let active = $state(true);
</script>

<RouteProgress {active} />
<button type="button" onclick={() => (active = false)}>Finish</button>
