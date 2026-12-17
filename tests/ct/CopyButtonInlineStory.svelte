<script lang="ts">
  // A copy button in the middle of a sentence, the way a post sets one beside
  // a command.
  import CopyButton from '../../src/lib/components/CopyButton.svelte';
</script>

<p>
  Run <code>pnpm add example</code>
  <CopyButton value="pnpm add example" label="Copy command" /> to install it.
</p>
