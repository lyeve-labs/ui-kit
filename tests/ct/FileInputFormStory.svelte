<script lang="ts">
  import FileInput from '../../src/lib/components/FileInput.svelte';

  let { accept = undefined, multiple = false }: { accept?: string; multiple?: boolean } = $props();
</script>

<form>
  <FileInput name="upload" label="Upload" {accept} {multiple} />
</form>
