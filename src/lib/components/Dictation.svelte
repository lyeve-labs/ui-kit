<script lang="ts">
  import Mic from '@lucide/svelte/icons/mic';
  import Square from '@lucide/svelte/icons/square';
  import TriangleAlert from '@lucide/svelte/icons/triangle-alert';
  import {
    localRecognizer,
    recognize,
    record,
    recordingType,
    type Recognition,
  } from '../internal/speech.js';
  import Button from './Button.svelte';
  import Spinner from './Spinner.svelte';

  interface Props {
    /**
     * Turns a recording into text, for example by posting it to a server.
     * Reject to refuse. The control then uses recognition on the reader's
     * device when `onDevice` allows it, and so it does when this is left out.
     * The signal aborts when the reader cancels.
     */
    transcribe?: (audio: Blob, mediaType: string, signal: AbortSignal) => Promise<string>;
    /**
     * Allows the browser's own speech recognition, only where it runs on the
     * reader's device with the language already installed. Speech never goes
     * to a browser vendor's servers.
     */
    onDevice?: boolean;
    /** The BCP 47 tag recognition on the device listens for. Defaults to the document's `lang`. */
    language?: string;
    /** The longest take in seconds. At the cap the take stops and is transcribed. */
    maxSeconds?: number;
    /** Receives the text of each take. Append it, so a second take continues the first. */
    ontext: (text: string) => void;
    /** Blocks a new take. A take already under way can still be stopped and finishes. */
    disabled?: boolean;
    class?: string;
  }

  let {
    transcribe = undefined,
    onDevice = true,
    language = undefined,
    maxSeconds = 120,
    ontext,
    disabled = false,
    class: klass = '',
  }: Props = $props();

  const WARN_SECONDS = 10;

  const UNAVAILABLE = 'Dictation is not available in this browser.';
  const INSECURE = 'Open this page over HTTPS to use dictation.';
  const DENIED = 'Allow the microphone for this site in your browser, then try again.';
  const NO_MICROPHONE = 'Connect a microphone, then try again.';
  const NOT_STARTED = 'Could not start the microphone. Try again.';
  const NOT_TRANSCRIBED = 'Could not transcribe the recording. Try again.';
  const NO_SPEECH = 'No speech in the recording. Try again.';

  /** One press to talk, from the key or click that starts it until its text or its failure. */
  interface Take {
    /** Started by the shortcut, so letting go of the keys ends it. */
    held: boolean;
    controller: AbortController;
    /** Ends the listening and moves on to the text. */
    end: () => void;
  }

  let status = $state<'idle' | 'listening' | 'transcribing' | 'failed'>('idle');
  let failure = $state('');
  let elapsed = $state(0);
  let take: Take | undefined;

  /**
   * What the last take showed about `transcribe`. Until it has worked once,
   * the device listens along where it can, so a refusal costs the reader no
   * words. After a refusal the device answers alone.
   */
  let transport: 'untried' | 'works' | 'refused' = 'untried';

  const closing = $derived(status === 'listening' && elapsed >= maxSeconds - WARN_SECONDS);

  const announcement = $derived.by(() => {
    if (closing) return `Listening, ${Math.min(WARN_SECONDS, maxSeconds)} seconds left`;
    if (status === 'listening') return 'Listening';
    if (status === 'transcribing') return 'Transcribing';
    return status === 'failed' ? failure : '';
  });

  function clock(seconds: number): string {
    const whole = Math.floor(seconds);
    return `${Math.floor(whole / 60)}:${String(whole % 60).padStart(2, '0')}`;
  }

  function microphoneFailure(error: unknown): string {
    const name = error instanceof DOMException ? error.name : '';
    if (name === 'NotAllowedError') return DENIED;
    return name === 'NotFoundError' ? NO_MICROPHONE : NOT_STARTED;
  }

  async function begin(held: boolean) {
    const controller = new AbortController();
    let end = () => {};
    const ended = new Promise<void>((resolve) => (end = resolve));
    take = { held, controller, end };
    status = 'idle';
    elapsed = 0;

    const outcome = await listen(controller.signal, end, ended);
    // A canceled take already gave the control back, perhaps to a newer take.
    if (controller.signal.aborted) return;
    take = undefined;
    if ('text' in outcome && outcome.text) {
      status = 'idle';
      ontext(outcome.text);
      return;
    }
    failure = 'failure' in outcome ? outcome.failure : NO_SPEECH;
    status = 'failed';
  }

  async function listen(
    signal: AbortSignal,
    end: () => void,
    ended: Promise<void>,
  ): Promise<{ text: string } | { failure: string }> {
    // Browsers hide the microphone from a page served without encryption.
    if (!navigator.mediaDevices) return { failure: INSECURE };

    const send = transport === 'refused' ? undefined : transcribe;
    const mediaType = send && recordingType();
    const lang = language ?? (document.documentElement.lang || navigator.language);
    const finding =
      onDevice && transport !== 'works' ? localRecognizer(lang) : Promise.resolve(undefined);
    if (!mediaType && !(await finding)) return { failure: UNAVAILABLE };

    let stream: MediaStream;
    try {
      stream = await navigator.mediaDevices.getUserMedia({ audio: true });
    } catch (error) {
      return { failure: microphoneFailure(error) };
    }
    const release = () => stream.getTracks().forEach((track) => track.stop());
    if (signal.aborted) {
      release();
      return { text: '' };
    }

    let device: Recognition | undefined;
    signal.addEventListener('abort', () => {
      device?.abort();
      release();
      end();
    });

    try {
      const recording = mediaType ? record(stream, mediaType) : undefined;
      // Unplugging the microphone stops the recorder, which ends the take.
      void recording?.audio.then(end);

      const joining = finding.then((Recognizer) => {
        const [track] = stream.getAudioTracks();
        if (!Recognizer || track?.readyState !== 'live') return;
        device = recognize(Recognizer, lang, track);
        if (!recording) void device.text.then(end);
      });
      // Beside a recording the device is the spare, so its failure to start changes nothing.
      if (recording) joining.catch(() => {});
      else await joining;
      if (signal.aborted) return { text: '' };

      status = 'listening';
      await ended;
      if (signal.aborted) return { text: '' };
      status = 'transcribing';
      recording?.stop();
      device?.stop();
      release();

      if (recording && mediaType && send) {
        const audio = await recording.audio;
        if (signal.aborted || audio.size === 0) return { text: '' };
        try {
          const text = await send(audio, mediaType, signal);
          transport = 'works';
          device?.abort();
          return { text: text.trim() };
        } catch {
          transport = 'untried';
        }
      }
      const text = await device?.text;
      if (text === undefined) {
        // The device failed too, so the next take asks `transcribe` again.
        transport = 'untried';
        return { failure: NOT_TRANSCRIBED };
      }
      if (text && recording) transport = 'refused';
      return { text };
    } catch {
      release();
      return { failure: NOT_STARTED };
    }
  }

  function cancel() {
    take?.controller.abort();
    take = undefined;
    status = 'idle';
  }

  /** Ends a take that is listening, and drops one still waiting for the microphone. */
  function finish() {
    if (status === 'listening') take?.end();
    else if (status !== 'transcribing') cancel();
  }

  function press(e: MouseEvent) {
    // The second click of a double click would stop the take the first began.
    if (e.detail > 1) return;
    if (take) finish();
    else void begin(false);
  }

  /**
   * Ctrl+Shift+Space, on macOS too: a Mac sends no keyup for a key let go
   * while Cmd is down, so a Cmd shortcut could not tell when to stop.
   */
  let spaceDown = false;

  function keydown(e: KeyboardEvent) {
    if (e.key === 'Escape' && take && !e.isComposing) {
      // Escape ends the take and leaves the panel or dialog around it open.
      e.preventDefault();
      e.stopPropagation();
      cancel();
      return;
    }
    const chord = e.code === 'Space' && e.ctrlKey && e.shiftKey && !e.altKey && !e.metaKey;
    if (!chord || e.defaultPrevented || (disabled && !take)) return;
    e.preventDefault();
    e.stopPropagation();
    spaceDown = true;
    if (!e.repeat && !take) void begin(true);
  }

  function keyup(e: KeyboardEvent) {
    if (e.code === 'Space' && spaceDown) {
      // Firefox clicks the focused button on the keyup, whatever keydown did.
      e.preventDefault();
      spaceDown = false;
    }
    if (take?.held && (e.code === 'Space' || e.key === 'Control' || e.key === 'Shift')) finish();
  }

  /** A window that loses focus never hears the keys come up. */
  function blur() {
    spaceDown = false;
    if (take?.held) finish();
  }

  $effect(() => {
    if (status !== 'listening') return;
    const started = performance.now();
    const timer = setInterval(() => {
      elapsed = (performance.now() - started) / 1000;
      if (elapsed >= maxSeconds) take?.end();
    }, 250);
    return () => clearInterval(timer);
  });

  $effect(() => () => take?.controller.abort());
</script>

<svelte:window onkeydowncapture={keydown} onkeyupcapture={keyup} onblur={blur} />

<!--
  The words on screen are hidden from a screen reader and the live region says
  the same ones, because the time beside them changes every second and would be
  read out each time. The region is a div with no role: Orca speaks nothing
  put into role="status".

  The hint is always set, since a Button with no hint loses its Tooltip
  wrapper, and the swap would remount the button and drop its focus.
-->
<div class="relative flex flex-wrap items-center gap-2 {klass}">
  <Button
    size="sm"
    variant="secondary"
    disabled={disabled && (status === 'idle' || status === 'failed')}
    aria-disabled={status === 'transcribing' ? 'true' : undefined}
    aria-keyshortcuts="Control+Shift+Space"
    hint={status === 'listening' ? 'Press Escape to cancel' : 'Hold Ctrl+Shift+Space to talk'}
    onclick={press}
  >
    {#if status === 'listening'}
      <Square size={14} aria-hidden="true" />
      Stop dictation
    {:else}
      <Mic size={14} aria-hidden="true" />
      Dictate
    {/if}
  </Button>

  {#if status === 'listening'}
    <span class="inline-flex items-center gap-1.5 text-xs text-fg tabular-nums" aria-hidden="true">
      <Mic size={12} class="shrink-0 text-brand" />
      Listening {clock(elapsed)}{closing ? `, stops at ${clock(maxSeconds)}` : ''}
    </span>
  {:else if status === 'transcribing'}
    <span class="inline-flex items-center gap-1.5 text-xs text-muted" aria-hidden="true">
      <Spinner size={12} />
      Transcribing
    </span>
  {:else if status === 'failed'}
    <span class="inline-flex min-w-0 items-start gap-1.5 text-xs text-danger" aria-hidden="true">
      <TriangleAlert size={12} class="mt-0.5 shrink-0" />
      {failure}
    </span>
  {/if}

  <div class="sr-only" aria-live="polite" aria-atomic="true">{announcement}</div>
</div>
