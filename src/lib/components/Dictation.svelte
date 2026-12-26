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
    type Recording,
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
  const NO_RECORDER =
    'Open this page in a current version of Chrome, Edge, Firefox or Safari to dictate.';
  const INSECURE = 'Open this page over HTTPS to use dictation.';
  const DENIED = 'Allow the microphone for this site in your browser, then try again.';
  const NO_MICROPHONE = 'Connect a microphone, then try again.';
  const NOT_STARTED = 'Could not start dictation. Try again.';
  const NOT_TRANSCRIBED = 'Could not transcribe the recording. Try again.';
  const NO_SPEECH = 'No speech in the recording. Try again.';
  const HOLD_AGAIN = 'Microphone allowed. Hold Ctrl+Shift+Space again to dictate.';

  /** One press to talk, from the key or click that starts it until its text or its failure. */
  interface Take {
    /** Started by the shortcut, so letting go of the keys ends it. */
    held: boolean;
    /**
     * The keys came up before the microphone opened, as they do when the
     * reader answers the browser's prompt. The take listens to nothing, and
     * stays only to say how the prompt went.
     */
    dropped: boolean;
    controller: AbortController;
    /** Ends the listening and moves on to the text. */
    end: () => void;
  }

  let status = $state<'idle' | 'listening' | 'transcribing' | 'failed' | 'dropped'>('idle');
  /** The sentence a failed or dropped take ends on. */
  let message = $state('');
  let elapsed = $state(0);
  let take: Take | undefined;

  /**
   * What the last take showed about `transcribe`. Until it has worked once,
   * the device listens along where it can, so a refusal costs the reader no
   * words. After a refusal the device answers alone for as long as it can.
   */
  let transport: 'untried' | 'works' | 'refused' = 'untried';

  const closing = $derived(status === 'listening' && elapsed >= maxSeconds - WARN_SECONDS);

  const announcement = $derived.by(() => {
    if (closing) return `Listening, ${Math.min(WARN_SECONDS, maxSeconds)} seconds left`;
    if (status === 'listening') return 'Listening';
    if (status === 'transcribing') return 'Transcribing';
    return status === 'idle' ? '' : message;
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
    const mine: Take = { held, dropped: false, controller, end };
    take = mine;
    status = 'idle';
    elapsed = 0;

    const outcome = await listen(mine, ended);
    // A canceled take already gave the control back, perhaps to a newer take.
    if (controller.signal.aborted) return;
    take = undefined;
    if ('text' in outcome && outcome.text) {
      status = 'idle';
      ontext(outcome.text);
      return;
    }
    if ('dropped' in outcome) {
      message = HOLD_AGAIN;
      status = 'dropped';
      return;
    }
    message = 'failure' in outcome ? outcome.failure : NO_SPEECH;
    status = 'failed';
  }

  async function listen(
    mine: Take,
    ended: Promise<void>,
  ): Promise<{ text: string } | { failure: string } | { dropped: true }> {
    const { end } = mine;
    const { signal } = mine.controller;
    // Browsers hide the microphone from a page served without encryption.
    if (!navigator.mediaDevices) return { failure: INSECURE };

    const send = transport === 'refused' ? undefined : transcribe;
    const mediaType = send && recordingType();
    const lang = language ?? (document.documentElement.lang || navigator.language);
    const finding =
      onDevice && transport !== 'works' ? localRecognizer(lang) : Promise.resolve(undefined);
    if (!mediaType && !(await finding)) {
      if (send) return { failure: NO_RECORDER };
      if (transport !== 'refused') return { failure: UNAVAILABLE };
      // The device stood in for a refusal and no longer can, so the next take asks the app.
      transport = 'untried';
      return { failure: NOT_STARTED };
    }
    if (signal.aborted) return { text: '' };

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
    if (mine.dropped) {
      release();
      return { dropped: true };
    }

    let recording: Recording | undefined;
    let device: Recognition | undefined;
    signal.addEventListener('abort', () => {
      recording?.stop();
      device?.abort();
      release();
      end();
    });

    try {
      recording = mediaType ? record(stream, mediaType) : undefined;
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
      // The microphone went away before the device could listen to it.
      if (!recording && !device) return { failure: NOT_STARTED };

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

  /** Starts a take, or takes up a dropped one while the browser's prompt is still open. */
  function start(held: boolean) {
    if (disabled) return;
    if (take?.dropped) Object.assign(take, { held, dropped: false });
    else if (!take) void begin(held);
  }

  /** Ends a held take, as its keys come up. */
  function letGo() {
    if (!take?.held) return;
    if (status === 'listening') take.end();
    else if (status !== 'transcribing') take.dropped = true;
  }

  function press(e: MouseEvent) {
    // The second click of a double click would stop the take the first began.
    if (e.detail > 1) return;
    if (!take || take.dropped) start(false);
    else if (status === 'listening') take.end();
    else if (status !== 'transcribing') cancel();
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
    if (!e.repeat) start(true);
  }

  function keyup(e: KeyboardEvent) {
    if (e.code === 'Space' && spaceDown) {
      // Firefox clicks the focused button on the keyup, whatever keydown did.
      e.preventDefault();
      spaceDown = false;
    }
    if (e.code === 'Space' || e.key === 'Control' || e.key === 'Shift') letGo();
  }

  /** A window that loses focus never hears the keys come up. */
  function blur() {
    spaceDown = false;
    letGo();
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

  The button is never natively disabled, because a browser moves focus off a
  control that turns disabled while the reader is on it.

  The hint is always set, since a Button with no hint loses its Tooltip
  wrapper, and the swap would remount the button and drop its focus.
-->
<div class="relative flex flex-wrap items-center gap-2 {klass}">
  <Button
    size="sm"
    variant="secondary"
    aria-disabled={status === 'transcribing' || (disabled && status !== 'listening')
      ? 'true'
      : undefined}
    aria-keyshortcuts="Control+Shift+Space"
    hint={status === 'listening' ? 'Press Escape to cancel' : 'Hold Ctrl+Shift+Space to dictate'}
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
      {message}
    </span>
  {:else if status === 'dropped'}
    <span class="inline-flex min-w-0 items-start gap-1.5 text-xs text-fg" aria-hidden="true">
      <Mic size={12} class="mt-0.5 shrink-0" />
      {message}
    </span>
  {/if}

  <div class="sr-only" aria-live="polite" aria-atomic="true">{announcement}</div>
</div>
