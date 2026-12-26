/**
 * The two ways Dictation turns speech into text: a recording for the app to
 * transcribe, and the browser's own recognition on the reader's device.
 *
 * Not exported from the package entry point: this is an implementation detail.
 */

/** Formats in the order they are tried. Opus is the smallest for speech, and Safari records mp4. */
const RECORDING_TYPES = ['audio/webm;codecs=opus', 'audio/ogg;codecs=opus', 'audio/mp4'];

/** Clear speech in Opus, at about 480 KB for a two minute take. */
const AUDIO_BITS_PER_SECOND = 32000;

/** The first format this browser records, or undefined when it records none of them. */
export function recordingType(): string | undefined {
  if (typeof MediaRecorder === 'undefined') return undefined;
  return RECORDING_TYPES.find((type) => MediaRecorder.isTypeSupported(type));
}

export interface Recording {
  /** The whole take, once recording has stopped for any reason. */
  audio: Promise<Blob>;
  stop(): void;
}

export function record(stream: MediaStream, mediaType: string): Recording {
  const recorder = new MediaRecorder(stream, {
    mimeType: mediaType,
    audioBitsPerSecond: AUDIO_BITS_PER_SECOND,
  });
  const chunks: Blob[] = [];
  const audio = new Promise<Blob>((resolve) => {
    recorder.addEventListener('dataavailable', (e) => chunks.push(e.data));
    recorder.addEventListener('stop', () => resolve(new Blob(chunks, { type: mediaType })));
  });
  recorder.start();
  return {
    audio,
    stop() {
      if (recorder.state !== 'inactive') recorder.stop();
    },
  };
}

/** The parts of SpeechRecognition used here, which TypeScript's DOM types leave out. */
interface Recognizer extends EventTarget {
  lang: string;
  continuous: boolean;
  processLocally: boolean;
  start(track: MediaStreamTrack): void;
  stop(): void;
  abort(): void;
}

export interface RecognizerClass {
  new (): Recognizer;
  available?(options: LanguageOptions): Promise<string>;
  install?(options: LanguageOptions): Promise<boolean>;
}

interface LanguageOptions {
  langs: string[];
  processLocally: boolean;
}

/** Recognition for one language that the browser can download to this device. */
export interface LanguagePack {
  /** The language in words, such as "American English". */
  name: string;
  /** The browser is downloading it already, as it is after a reload in the middle. */
  begun: boolean;
  /**
   * Downloads it, and answers whether that worked. A browser refuses unless
   * this runs inside the reader's own press, before anything is awaited.
   */
  install(): Promise<boolean>;
}

/** What this device offers for a language: a recognizer, a download that adds one, or neither. */
export interface LocalSpeech {
  Recognizer?: RecognizerClass;
  pack?: LanguagePack;
}

/**
 * The browser's own recognition, only where it runs on this device. A browser
 * with no `available` sends speech to its vendor's servers, so it counts as
 * having none.
 */
export async function localSpeech(language: string): Promise<LocalSpeech> {
  const scope = window as { SpeechRecognition?: unknown; webkitSpeechRecognition?: unknown };
  const found = (scope.SpeechRecognition ?? scope.webkitSpeechRecognition) as
    RecognizerClass | undefined;
  if (typeof found?.available !== 'function') return {};
  const options = { langs: [language], processLocally: true };
  try {
    const status = await found.available(options);
    if (status === 'available') return { Recognizer: found };
    // A download begun before the page was reloaded is joined by a second install.
    const begun = status === 'downloading';
    if ((!begun && status !== 'downloadable') || typeof found.install !== 'function') return {};
    const name = new Intl.DisplayNames(['en'], { type: 'language' }).of(language) ?? language;
    return {
      pack: { name, begun, install: async () => (await found.install?.(options)) === true },
    };
  } catch {
    // A language tag the browser cannot read.
    return {};
  }
}

export interface Recognition {
  /** The words heard, empty for silence, or undefined when recognition failed. */
  text: Promise<string | undefined>;
  stop(): void;
  abort(): void;
}

export function recognize(
  Recognizer: RecognizerClass,
  language: string,
  track: MediaStreamTrack,
): Recognition {
  const recognizer = new Recognizer();
  recognizer.lang = language;
  recognizer.continuous = true;
  recognizer.processLocally = true;
  let heard = '';
  let failed = false;
  const text = new Promise<string | undefined>((resolve) => {
    recognizer.addEventListener('result', (e) => {
      heard = Array.from((e as SpeechRecognitionEvent).results)
        .filter((result) => result.isFinal)
        .map((result) => result[0]?.transcript.trim())
        .join(' ');
    });
    recognizer.addEventListener('error', (e) => {
      failed = (e as SpeechRecognitionErrorEvent).error !== 'no-speech';
    });
    // The browser sends `end` after every session, a failed one included.
    recognizer.addEventListener('end', () => resolve(failed && !heard ? undefined : heard));
  });
  recognizer.start(track);
  return { text, stop: () => recognizer.stop(), abort: () => recognizer.abort() };
}
