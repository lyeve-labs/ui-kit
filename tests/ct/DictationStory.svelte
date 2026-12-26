<script lang="ts">
  import Dictation from '../../src/lib/components/Dictation.svelte';
  import Textarea from '../../src/lib/components/Textarea.svelte';

  interface Props {
    refuse?: boolean;
    maxSeconds?: number;
    /** How long the stand-in server takes to answer, in milliseconds. */
    delay?: number;
    /** Disables the control as soon as a recording is handed over, as a busy panel does. */
    busy?: boolean;
    /** Allows the browser's own recognition. */
    device?: boolean;
    /** Passes no `transcribe`, so the browser is the only way to dictate. */
    serverless?: boolean;
  }

  let {
    refuse = false,
    maxSeconds = 120,
    delay = 0,
    busy = false,
    device = false,
    serverless = false,
  }: Props = $props();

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
    transcribe={serverless ? undefined : transcribe}
    onDevice={device}
    {maxSeconds}
    disabled={busy && sent !== ''}
    ontext={(text) => (message = message ? `${message} ${text}` : text)}
  />
  <output class="sr-only" data-testid="sent">{sent}</output>
</div>
