<script lang="ts">
  import Dictation from '../../src/lib/components/Dictation.svelte';
  import Textarea from '../../src/lib/components/Textarea.svelte';

  interface Props {
    refuse?: boolean;
    maxSeconds?: number;
    /** How long the stand-in server takes to answer, in milliseconds. */
    delay?: number;
  }

  let { refuse = false, maxSeconds = 120, delay = 0 }: Props = $props();

  let message = $state('');
  let sent = $state('');

  async function transcribe(audio: Blob, mediaType: string) {
    sent = `${mediaType} ${audio.size}`;
    await new Promise((resolve) => setTimeout(resolve, delay));
    if (refuse) throw new Error('refused');
    return 'some words';
  }
</script>

<div class="flex max-w-md flex-col gap-2 bg-surface p-4 text-fg">
  <Textarea label="Message" rows={3} bind:value={message} />
  <Dictation
    {transcribe}
    onDevice={false}
    {maxSeconds}
    ontext={(text) => (message = message ? `${message} ${text}` : text)}
  />
  <output class="sr-only" data-testid="sent">{sent}</output>
</div>
