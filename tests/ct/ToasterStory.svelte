<script lang="ts">
  // The store lives in the page. A spec runs in Node and holds its own copy of
  // the module, so a push from the spec never reaches the Toaster it mounted.
  // Pushing here, inside the page, does.
  import Toaster from '../../src/lib/components/Toaster.svelte';
  import { toast } from '../../src/lib/stores/toast.svelte.js';

  let {
    message,
    timeout = 0,
    tone = 'info',
    count = 1,
  }: { message: string; timeout?: number; tone?: 'info' | 'danger'; count?: number } = $props();

  // Each copy carries its number, since the same words replace each other.
  for (let i = 1; i <= count; i++)
    toast.push(tone, count > 1 ? `${message} ${i}` : message, timeout);
</script>

<Toaster />
