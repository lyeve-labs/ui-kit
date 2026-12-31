import { cleanup, fireEvent, render, screen } from '@testing-library/svelte';
import { flushSync, mount, unmount } from 'svelte';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import Dictation from './Dictation.svelte';

class FakeTrack {
  readyState = 'live';
  stop() {
    this.readyState = 'ended';
    // A browser ends the recorder of a stream whose last track ended.
    for (const recorder of FakeRecorder.made) if (recorder.stream.track === this) recorder.finish();
  }
}

class FakeStream {
  track = new FakeTrack();
  getTracks = () => [this.track];
  getAudioTracks = () => [this.track];
}

class FakeRecorder extends EventTarget {
  static supported = ['audio/webm;codecs=opus', 'audio/ogg;codecs=opus', 'audio/mp4'];
  static made: FakeRecorder[] = [];
  static content = 'speech';
  static isTypeSupported = (type: string) => FakeRecorder.supported.includes(type);

  state = 'inactive';
  constructor(
    readonly stream: FakeStream,
    readonly options: MediaRecorderOptions,
  ) {
    super();
    FakeRecorder.made.push(this);
  }
  start() {
    this.state = 'recording';
  }
  stop() {
    this.finish();
  }
  finish() {
    if (this.state === 'inactive') return;
    this.state = 'inactive';
    queueMicrotask(() => {
      const data = Object.assign(new Event('dataavailable'), {
        data: new Blob([FakeRecorder.content]),
      });
      this.dispatchEvent(data);
      this.dispatchEvent(new Event('stop'));
    });
  }
}

class FakeRecognizer extends EventTarget {
  static status = 'available';
  static asked: unknown[] = [];
  static made: FakeRecognizer[] = [];
  static hears = 'from the device';
  static error = '';
  static available(options: unknown) {
    FakeRecognizer.asked.push(options);
    return Promise.resolve(FakeRecognizer.status);
  }

  lang = '';
  continuous = false;
  processLocally = false;
  track: FakeTrack | undefined;
  aborted = false;
  constructor() {
    super();
    FakeRecognizer.made.push(this);
  }
  start(track: FakeTrack) {
    this.track = track;
  }
  stop() {
    queueMicrotask(() => {
      if (FakeRecognizer.error) {
        this.dispatchEvent(Object.assign(new Event('error'), { error: FakeRecognizer.error }));
      } else {
        const results = [
          Object.assign([{ transcript: ` ${FakeRecognizer.hears}` }], { isFinal: true }),
          Object.assign([{ transcript: 'a guess' }], { isFinal: false }),
        ];
        this.dispatchEvent(Object.assign(new Event('result'), { results }));
      }
      this.dispatchEvent(new Event('end'));
    });
  }
  abort() {
    this.aborted = true;
    queueMicrotask(() => this.dispatchEvent(new Event('end')));
  }
}

let streams: FakeStream[];
let getUserMedia: ReturnType<typeof vi.fn>;

const live = () => document.querySelector('[aria-live="polite"]')!.textContent;
const button = () => screen.getByRole('button');

/** Lets every promise in the control's chain settle, then draws. */
async function settle() {
  await vi.advanceTimersByTimeAsync(0);
  flushSync();
}

async function pass(seconds: number) {
  await vi.advanceTimersByTimeAsync(seconds * 1000);
  flushSync();
}

async function click() {
  await fireEvent.click(button());
  await settle();
}

const CHORD = { key: ' ', code: 'Space', ctrlKey: true, shiftKey: true };

async function key(type: 'keyDown' | 'keyUp', init: KeyboardEventInit, target?: Element) {
  const untouched = await fireEvent[type](target ?? document.body, init);
  await settle();
  return !untouched;
}

function refusal(name: string) {
  getUserMedia.mockImplementation(() => Promise.reject(new DOMException('', name)));
}

beforeEach(() => {
  vi.useFakeTimers();
  streams = [];
  getUserMedia = vi.fn(() => {
    const stream = new FakeStream();
    streams.push(stream);
    return Promise.resolve(stream);
  });
  vi.stubGlobal('MediaRecorder', FakeRecorder);
  Object.defineProperty(navigator, 'mediaDevices', { configurable: true, value: { getUserMedia } });
  FakeRecorder.made = [];
  FakeRecorder.content = 'speech';
  FakeRecorder.supported = ['audio/webm;codecs=opus', 'audio/ogg;codecs=opus', 'audio/mp4'];
  FakeRecognizer.made = [];
  FakeRecognizer.asked = [];
  FakeRecognizer.status = 'available';
  FakeRecognizer.error = '';
  FakeRecognizer.hears = 'from the device';
  document.documentElement.lang = 'en-US';
});

afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
  vi.useRealTimers();
  Reflect.deleteProperty(navigator, 'mediaDevices');
  document.documentElement.lang = '';
});

describe('a take sent to the app', () => {
  it('goes from idle through listening and transcribing back to idle with the text', async () => {
    let answer = (_: string) => {};
    const transcribe = vi.fn(
      (_audio: Blob, _type: string, _signal: AbortSignal) =>
        new Promise<string>((resolve) => (answer = resolve)),
    );
    const ontext = vi.fn();
    render(Dictation, { props: { transcribe, ontext } });
    expect(button().textContent?.trim()).toBe('Dictate');
    expect(button().hasAttribute('aria-label')).toBe(false);
    expect(live()).toBe('');

    await click();
    expect(button().textContent?.trim()).toBe('Stop dictation');
    expect(live()).toBe('Listening');
    await pass(12);
    expect(screen.getByText(/Listening 0:12/)).toBeTruthy();

    await click();
    expect(live()).toBe('Transcribing');
    expect(button().textContent?.trim()).toBe('Dictate');
    expect(button().getAttribute('aria-disabled')).toBe('true');
    expect(button().hasAttribute('disabled')).toBe(false);
    const [audio, mediaType] = transcribe.mock.calls[0]!;
    expect(audio.size).toBeGreaterThan(0);
    expect(mediaType).toBe('audio/webm;codecs=opus');

    answer(' hello there ');
    await settle();
    expect(ontext).toHaveBeenCalledExactlyOnceWith('hello there');
    expect(live()).toBe('');
    expect(button().getAttribute('aria-disabled')).toBeNull();
  });

  it('records at 32 kbit/s in the first type the browser supports', async () => {
    FakeRecorder.supported = ['audio/mp4'];
    render(Dictation, { props: { transcribe: async () => 'x', ontext: () => {} } });
    await click();
    expect(FakeRecorder.made[0]!.options).toEqual({
      mimeType: 'audio/mp4',
      audioBitsPerSecond: 32000,
    });
  });

  it('releases the microphone as the take ends, before the text is back', async () => {
    render(Dictation, { props: { transcribe: () => new Promise(() => {}), ontext: () => {} } });
    await click();
    expect(streams[0]!.track.readyState).toBe('live');
    await click();
    expect(live()).toBe('Transcribing');
    expect(streams[0]!.track.readyState).toBe('ended');
  });

  it('keeps focus on the button through every state', async () => {
    render(Dictation, { props: { transcribe: async () => 'x', ontext: () => {} } });
    const first = button();
    first.focus();
    await click();
    expect(document.activeElement).toBe(first);
    await click();
    expect(document.activeElement).toBe(first);
    expect(button()).toBe(first);
  });

  it('hands over the text of each take in turn', async () => {
    const texts = ['one', 'two'];
    const ontext = vi.fn();
    render(Dictation, { props: { transcribe: async () => texts.shift()!, ontext } });
    for (let i = 0; i < 4; i++) await click();
    expect(ontext.mock.calls).toEqual([['one'], ['two']]);
  });

  it('ignores the second click of a double click', async () => {
    render(Dictation, { props: { transcribe: async () => 'x', ontext: () => {} } });
    await click();
    await fireEvent.click(button(), { detail: 2 });
    await settle();
    expect(live()).toBe('Listening');
  });

  it('ends the take when the microphone is unplugged', async () => {
    const ontext = vi.fn();
    render(Dictation, { props: { transcribe: async () => 'so far', ontext } });
    await click();
    FakeRecorder.made[0]!.stop();
    await settle();
    expect(ontext).toHaveBeenCalledWith('so far');
  });
});

describe('the cap', () => {
  it('says so ten seconds before, then stops and transcribes', async () => {
    const ontext = vi.fn();
    render(Dictation, { props: { transcribe: async () => 'long', maxSeconds: 30, ontext } });
    await click();
    await pass(19);
    expect(live()).toBe('Listening');
    await pass(1);
    expect(live()).toBe('Listening, 10 seconds left');
    expect(screen.getByText(/Listening 0:20, stops at 0:30/)).toBeTruthy();
    expect(ontext).not.toHaveBeenCalled();
    await pass(10);
    expect(ontext).toHaveBeenCalledExactlyOnceWith('long');
    expect(streams[0]!.track.readyState).toBe('ended');
  });

  it('is two minutes unless the app says otherwise', async () => {
    const ontext = vi.fn();
    render(Dictation, { props: { transcribe: async () => 'long', ontext } });
    await click();
    await pass(119);
    expect(ontext).not.toHaveBeenCalled();
    await pass(1);
    expect(ontext).toHaveBeenCalledOnce();
  });
});

describe('the shortcut', () => {
  it('records while the keys are held and transcribes on release', async () => {
    const ontext = vi.fn();
    render(Dictation, { props: { transcribe: async () => 'held', ontext } });
    expect(button().getAttribute('aria-keyshortcuts')).toBe('Control+Shift+Space');
    expect(await key('keyDown', CHORD)).toBe(true);
    expect(live()).toBe('Listening');
    await key('keyDown', { ...CHORD, repeat: true });
    expect(FakeRecorder.made).toHaveLength(1);
    expect(await key('keyUp', CHORD)).toBe(true);
    expect(ontext).toHaveBeenCalledExactlyOnceWith('held');
  });

  it('stops when a modifier comes up first, and still keeps Space from clicking', async () => {
    const ontext = vi.fn();
    render(Dictation, { props: { transcribe: async () => 'held', ontext } });
    await key('keyDown', CHORD, button());
    await key('keyUp', { key: 'Shift', code: 'ShiftLeft' }, button());
    expect(ontext).toHaveBeenCalledOnce();
    expect(await key('keyUp', { key: ' ', code: 'Space' }, button())).toBe(true);
  });

  it.each([
    ['Space alone', { ...CHORD, ctrlKey: false, shiftKey: false }],
    ['Ctrl+Space', { ...CHORD, shiftKey: false }],
    ['Ctrl+Alt+Shift+Space', { ...CHORD, altKey: true }],
  ])('leaves %s to the page', async (_, init) => {
    render(Dictation, { props: { transcribe: async () => 'x', ontext: () => {} } });
    expect(await key('keyDown', init)).toBe(false);
    expect(getUserMedia).not.toHaveBeenCalled();
  });

  describe('let go before the browser has opened the microphone', () => {
    const AGAIN = 'Microphone allowed. Hold Ctrl+Shift+Space again to dictate.';
    let allow: (stream: FakeStream) => void;
    let deny: (error: DOMException) => void;

    beforeEach(() => {
      getUserMedia.mockImplementation(
        () =>
          new Promise((resolve, reject) => {
            allow = resolve;
            deny = reject;
          }),
      );
    });

    it.each([
      ['the keys come up', () => key('keyUp', CHORD)],
      ['the prompt takes the focus', () => fireEvent.blur(window)],
    ])('says to hold again when %s', async (_, letGo) => {
      const transcribe = vi.fn(async () => 'x');
      render(Dictation, { props: { transcribe, ontext: () => {} } });
      await key('keyDown', CHORD);
      await letGo();
      // Nothing is allowed until the reader answers the prompt.
      expect(live()).toBe('');
      const stream = new FakeStream();
      allow(stream);
      await settle();
      expect(live()).toBe(AGAIN);
      expect(screen.getAllByText(AGAIN)).toHaveLength(2);
      expect(stream.track.readyState).toBe('ended');
      expect(FakeRecorder.made).toHaveLength(0);
      expect(transcribe).not.toHaveBeenCalled();

      await key('keyDown', CHORD);
      allow(new FakeStream());
      await settle();
      expect(live()).toBe('Listening');
    });

    it('says how to allow the microphone when the reader blocks it', async () => {
      render(Dictation, { props: { transcribe: async () => 'x', ontext: () => {} } });
      await key('keyDown', CHORD);
      await key('keyUp', CHORD);
      deny(new DOMException('', 'NotAllowedError'));
      await settle();
      expect(live()).toBe('Allow the microphone for this site in your browser, then try again.');
    });

    it.each([
      ['held again', () => key('keyDown', CHORD)],
      ['clicked', () => click()],
    ])('listens once allowed when it is %s before the answer', async (_, retry) => {
      render(Dictation, { props: { transcribe: async () => 'x', ontext: () => {} } });
      await key('keyDown', CHORD);
      await key('keyUp', CHORD);
      await retry();
      allow(new FakeStream());
      await settle();
      expect(live()).toBe('Listening');
      expect(getUserMedia).toHaveBeenCalledOnce();
    });

    it('is not taken up again once the app has disabled the control', async () => {
      const props = { transcribe: async () => 'x', ontext: () => {} };
      const { rerender } = render(Dictation, { props });
      await key('keyDown', CHORD);
      await key('keyUp', CHORD);
      await rerender({ ...props, disabled: true });
      await click();
      const stream = new FakeStream();
      allow(stream);
      await settle();
      expect(stream.track.readyState).toBe('ended');
      expect(live()).toBe(AGAIN);
    });

    it('stays quiet after Escape', async () => {
      render(Dictation, { props: { transcribe: async () => 'x', ontext: () => {} } });
      await key('keyDown', CHORD);
      await key('keyDown', { key: 'Escape' });
      allow(new FakeStream());
      await settle();
      expect(live()).toBe('');
    });
  });

  it('ends a held take when the window loses focus, and never a clicked one', async () => {
    const ontext = vi.fn();
    render(Dictation, { props: { transcribe: async () => 'x', ontext } });
    await click();
    await fireEvent.blur(window);
    await settle();
    expect(live()).toBe('Listening');
    await click();
    await key('keyDown', CHORD);
    await fireEvent.blur(window);
    await settle();
    expect(ontext).toHaveBeenCalledTimes(2);
  });

  it('does nothing while the control is disabled', async () => {
    render(Dictation, {
      props: { transcribe: async () => 'x', ontext: () => {}, disabled: true },
    });
    expect(button().getAttribute('aria-disabled')).toBe('true');
    expect(await key('keyDown', CHORD)).toBe(false);
    await click();
    expect(getUserMedia).not.toHaveBeenCalled();
  });

  it('stays focusable and can still be stopped when the app disables it during a take', async () => {
    const ontext = vi.fn();
    const props = { transcribe: async () => 'x', ontext };
    const { rerender } = render(Dictation, { props });
    button().focus();
    await click();
    await rerender({ ...props, disabled: true });
    expect(button().getAttribute('aria-disabled')).toBeNull();
    await click();
    expect(ontext).toHaveBeenCalledOnce();
    // A natively disabled button cannot hold focus in a browser.
    expect(button().hasAttribute('disabled')).toBe(false);
    expect(button().getAttribute('aria-disabled')).toBe('true');
    expect(document.activeElement).toBe(button());
  });
});

describe('Escape', () => {
  it('cancels while listening, and keeps the key from the panel around it', async () => {
    const transcribe = vi.fn(async () => 'x');
    const outer = vi.fn();
    window.addEventListener('keydown', outer);
    render(Dictation, { props: { transcribe, ontext: () => {} } });
    await click();
    const stop = vi.spyOn(FakeRecorder.made[0]!, 'stop');
    await key('keyDown', { key: 'Escape' });
    expect(stop).toHaveBeenCalledOnce();
    expect(FakeRecorder.made[0]!.state).toBe('inactive');
    expect(outer).not.toHaveBeenCalled();
    expect(live()).toBe('');
    expect(button().textContent?.trim()).toBe('Dictate');
    expect(streams[0]!.track.readyState).toBe('ended');
    expect(transcribe).not.toHaveBeenCalled();

    // With no take under way the key belongs to the page again.
    await key('keyDown', { key: 'Escape' });
    expect(outer).toHaveBeenCalledOnce();
    window.removeEventListener('keydown', outer);
  });

  it('cancels while transcribing, and drops text that arrives anyway', async () => {
    let answer = (_: string) => {};
    let signal: AbortSignal | undefined;
    const ontext = vi.fn();
    render(Dictation, {
      props: {
        transcribe: (_audio: Blob, _type: string, s: AbortSignal) => {
          signal = s;
          return new Promise<string>((resolve) => (answer = resolve));
        },
        ontext,
      },
    });
    await click();
    await click();
    await key('keyDown', { key: 'Escape' });
    expect(signal!.aborted).toBe(true);
    answer('late');
    await settle();
    expect(ontext).not.toHaveBeenCalled();
    expect(live()).toBe('');
  });
});

describe('a failure', () => {
  it.each([
    ['NotAllowedError', 'Allow the microphone for this site in your browser, then try again.'],
    ['NotFoundError', 'Connect a microphone, then try again.'],
    ['NotReadableError', 'Could not start dictation. Try again.'],
  ])('says what to do after %s', async (name, sentence) => {
    refusal(name);
    render(Dictation, { props: { transcribe: async () => 'x', ontext: () => {} } });
    await click();
    expect(live()).toBe(sentence);
    expect(screen.getAllByText(sentence)).toHaveLength(2);
    expect(button().textContent?.trim()).toBe('Dictate');
  });

  it('clears when the next take starts', async () => {
    getUserMedia.mockImplementationOnce(() =>
      Promise.reject(new DOMException('', 'NotAllowedError')),
    );
    render(Dictation, { props: { transcribe: async () => 'x', ontext: () => {} } });
    await click();
    await click();
    expect(live()).toBe('Listening');
  });

  it('names HTTPS where the page has no access to a microphone', async () => {
    Reflect.deleteProperty(navigator, 'mediaDevices');
    render(Dictation, { props: { transcribe: async () => 'x', ontext: () => {} } });
    await click();
    expect(live()).toBe('Open this page over HTTPS to use dictation.');
  });

  it('names the browsers to use where this one records none of the formats', async () => {
    FakeRecorder.supported = [];
    render(Dictation, { props: { transcribe: async () => 'x', ontext: () => {} } });
    await click();
    expect(live()).toBe(
      'Open this page in a current version of Chrome, Edge, Firefox or Safari to dictate.',
    );
    expect(getUserMedia).not.toHaveBeenCalled();
  });

  it('says so when the app refuses and the device has no recognition', async () => {
    const ontext = vi.fn();
    render(Dictation, { props: { transcribe: () => Promise.reject(new Error('no')), ontext } });
    await click();
    await click();
    expect(live()).toBe('Could not transcribe the recording. Try again.');
    expect(ontext).not.toHaveBeenCalled();
  });

  it('says so when no words were heard', async () => {
    const ontext = vi.fn();
    render(Dictation, { props: { transcribe: async () => '  ', ontext } });
    await click();
    await click();
    expect(live()).toBe('No speech in the recording. Try again.');
    expect(ontext).not.toHaveBeenCalled();
  });

  it('never sends an empty recording', async () => {
    FakeRecorder.content = '';
    const transcribe = vi.fn(async () => 'x');
    render(Dictation, { props: { transcribe, ontext: () => {} } });
    await click();
    await click();
    expect(transcribe).not.toHaveBeenCalled();
    expect(live()).toBe('No speech in the recording. Try again.');
  });
});

describe('recognition on the device', () => {
  beforeEach(() => vi.stubGlobal('SpeechRecognition', FakeRecognizer));

  it('answers alone when the app passes no transcribe', async () => {
    const ontext = vi.fn();
    render(Dictation, { props: { ontext, language: 'de-DE' } });
    await click();
    expect(live()).toBe('Listening');
    expect(FakeRecorder.made).toHaveLength(0);
    expect(FakeRecognizer.asked).toEqual([{ langs: ['de-DE'], processLocally: true }]);
    const [recognizer] = FakeRecognizer.made;
    expect(recognizer).toMatchObject({ lang: 'de-DE', processLocally: true, continuous: true });
    expect(recognizer!.track).toBe(streams[0]!.track);
    await click();
    expect(ontext).toHaveBeenCalledExactlyOnceWith('from the device');
    expect(streams[0]!.track.readyState).toBe('ended');
  });

  it("listens for the document's language by default", async () => {
    render(Dictation, { props: { ontext: () => {} } });
    await click();
    expect(FakeRecognizer.made[0]!.lang).toBe('en-US');
  });

  it.each(['downloadable', 'downloading', 'unavailable'])(
    'is not used, or offered, while the language is %s in a browser that installs none',
    async (status) => {
      FakeRecognizer.status = status;
      render(Dictation, { props: { ontext: () => {} } });
      await click();
      expect(live()).toBe('Dictation is not available in this browser.');
      expect(screen.getAllByRole('button')).toHaveLength(1);
      expect(FakeRecognizer.made).toHaveLength(0);
      expect(getUserMedia).not.toHaveBeenCalled();
    },
  );

  it('is never used in a browser that cannot say it runs locally', async () => {
    const cloud = vi.fn();
    vi.stubGlobal('SpeechRecognition', undefined);
    vi.stubGlobal('webkitSpeechRecognition', cloud);
    render(Dictation, { props: { ontext: () => {} } });
    await click();
    expect(live()).toBe('Dictation is not available in this browser.');
    expect(cloud).not.toHaveBeenCalled();
  });

  it('is never asked for with onDevice off', async () => {
    render(Dictation, { props: { onDevice: false, ontext: () => {} } });
    await click();
    expect(FakeRecognizer.asked).toEqual([]);
    expect(live()).toBe('Dictation is not available in this browser.');
  });

  it('takes over the same take when the app refuses it, and answers alone afterward', async () => {
    const transcribe = vi.fn(() => Promise.reject(new Error('no')));
    const ontext = vi.fn();
    render(Dictation, { props: { transcribe, ontext } });
    await click();
    await click();
    expect(ontext).toHaveBeenCalledExactlyOnceWith('from the device');

    await click();
    await click();
    expect(ontext).toHaveBeenCalledTimes(2);
    expect(transcribe).toHaveBeenCalledOnce();
    expect(FakeRecorder.made).toHaveLength(1);
  });

  it('steps back once the app has transcribed a take', async () => {
    const ontext = vi.fn();
    render(Dictation, { props: { transcribe: async () => 'from the app', ontext } });
    await click();
    await click();
    expect(FakeRecognizer.made[0]!.aborted).toBe(true);
    await click();
    await click();
    expect(ontext.mock.calls).toEqual([['from the app'], ['from the app']]);
    expect(FakeRecognizer.made).toHaveLength(1);
  });

  it('reports a failed session, and tells silence apart from it', async () => {
    render(Dictation, { props: { ontext: () => {} } });
    FakeRecognizer.error = 'audio-capture';
    await click();
    await click();
    expect(live()).toBe('Could not transcribe the recording. Try again.');
    FakeRecognizer.error = 'no-speech';
    await click();
    await click();
    expect(live()).toBe('No speech in the recording. Try again.');
  });

  it('asks the app again once the language is gone from the device', async () => {
    const transcribe = vi
      .fn<() => Promise<string>>()
      .mockRejectedValueOnce(new Error('no'))
      .mockResolvedValue('from the app');
    const ontext = vi.fn();
    render(Dictation, { props: { transcribe, ontext } });
    await click();
    await click();
    FakeRecognizer.status = 'unavailable';
    await click();
    expect(live()).toBe('Could not start dictation. Try again.');
    await click();
    await click();
    expect(ontext.mock.calls).toEqual([['from the device'], ['from the app']]);
  });

  it('says so when the microphone is gone before recognition can start', async () => {
    getUserMedia.mockImplementation(() => {
      const stream = new FakeStream();
      stream.track.stop();
      return Promise.resolve(stream);
    });
    render(Dictation, { props: { ontext: () => {} } });
    await click();
    expect(live()).toBe('Could not start dictation. Try again.');
  });

  it('never opens the microphone for a take canceled during the language check', async () => {
    let answer = (_: string) => {};
    vi.spyOn(FakeRecognizer, 'available').mockImplementation(
      () => new Promise((resolve) => (answer = resolve)),
    );
    render(Dictation, { props: { ontext: () => {} } });
    await click();
    await key('keyDown', { key: 'Escape' });
    answer('available');
    await settle();
    expect(getUserMedia).not.toHaveBeenCalled();
    vi.restoreAllMocks();
  });

  it('stops with the take on Escape', async () => {
    const ontext = vi.fn();
    render(Dictation, { props: { ontext } });
    await click();
    await key('keyDown', { key: 'Escape' });
    expect(FakeRecognizer.made[0]!.aborted).toBe(true);
    expect(ontext).not.toHaveBeenCalled();
  });
});

describe('the download of recognition to the device', () => {
  const NEEDED = 'Dictation needs a download in this browser.';
  const REFUSED =
    'Could not transcribe the recording. Try again, or download dictation to this device.';
  let install: ReturnType<typeof vi.fn<(options: unknown) => Promise<boolean>>>;
  let finish: (installed: boolean) => void;

  const dictate = () => screen.getByRole('button', { name: /^(Dictate|Stop dictation)$/ });
  const offer = () => screen.queryByRole('button', { name: /^(Download|Finish)/ });

  async function press(target: Element) {
    await fireEvent.click(target);
    await settle();
  }

  beforeEach(() => {
    install = vi.fn(() => new Promise<boolean>((resolve) => (finish = resolve)));
    vi.stubGlobal(
      'SpeechRecognition',
      class extends FakeRecognizer {
        static install = install;
      },
    );
    FakeRecognizer.status = 'downloadable';
  });

  it('is offered by the name of the language, and starts only on a press', async () => {
    render(Dictation, { props: { ontext: () => {}, language: 'de' } });
    expect(offer()).toBeNull();
    await press(dictate());
    expect(live()).toBe(NEEDED);
    expect(offer()!.textContent?.trim()).toBe('Download German');
    expect(getUserMedia).not.toHaveBeenCalled();
    await press(dictate());
    await key('keyDown', CHORD);
    await key('keyUp', CHORD);
    expect(offer()).toBeTruthy();
    expect(install).not.toHaveBeenCalled();
  });

  it('installs the language once, and the next take uses the device', async () => {
    const ontext = vi.fn();
    render(Dictation, { props: { ontext } });
    await press(dictate());
    // The browser refuses an install that does not run inside the press itself.
    offer()!.click();
    expect(install).toHaveBeenCalledExactlyOnceWith({ langs: ['en-US'], processLocally: true });
    await settle();
    expect(live()).toBe('Downloading dictation for American English');
    expect(screen.getAllByText('Downloading dictation for American English')).toHaveLength(2);
    expect(offer()).toBeNull();
    expect(dictate().getAttribute('aria-disabled')).toBe('true');

    await press(dictate());
    await key('keyDown', CHORD);
    await key('keyUp', CHORD);
    expect(getUserMedia).not.toHaveBeenCalled();

    FakeRecognizer.status = 'available';
    finish(true);
    await settle();
    expect(live()).toBe('Download finished. You can dictate now.');
    expect(dictate().getAttribute('aria-disabled')).toBeNull();

    await press(dictate());
    expect(live()).toBe('Listening');
    await press(dictate());
    expect(ontext).toHaveBeenCalledExactlyOnceWith('from the device');
    expect(install).toHaveBeenCalledOnce();
  });

  it.each([
    ['the reader or the browser refuses', () => Promise.resolve(false)],
    ['the install throws', () => Promise.reject(new DOMException('', 'NotAllowedError'))],
  ])('keeps the offer to try again when %s', async (_, answer) => {
    install.mockImplementation(answer);
    render(Dictation, { props: { ontext: () => {} } });
    await press(dictate());
    offer()!.focus();
    await press(offer()!);
    expect(live()).toBe('Could not download dictation for American English. Try again.');
    expect(offer()).toBeTruthy();
    expect(document.activeElement).toBe(dictate());
    await press(offer()!);
    expect(install).toHaveBeenCalledTimes(2);
  });

  it('keeps the offer after a failure that followed a refusal by the app', async () => {
    install.mockResolvedValue(false);
    const transcribe = vi.fn(() => Promise.reject(new Error('no')));
    render(Dictation, { props: { transcribe, ontext: () => {} } });
    await press(dictate());
    await press(dictate());
    await press(offer()!);
    expect(live()).toBe('Could not download dictation for American English. Try again.');
    await press(offer()!);
    expect(install).toHaveBeenCalledTimes(2);
    expect(transcribe).toHaveBeenCalledOnce();
  });

  it('installs once for two clicks in the same task', async () => {
    render(Dictation, { props: { ontext: () => {} } });
    await press(dictate());
    const button = offer()!;
    button.click();
    button.click();
    await settle();
    expect(install).toHaveBeenCalledOnce();
  });

  it('stops at the end of a download once the control has left the page', async () => {
    // Writes to a control that is gone draw nothing, so this watches what it reads.
    let reads = 0;
    const props = {
      ontext: () => {},
      get transcribe() {
        reads++;
        return undefined;
      },
    };
    const control = mount(Dictation, { target: document.body, props });
    await press(dictate());
    await press(offer()!);
    await unmount(control);
    reads = 0;
    finish(true);
    await settle();
    expect(reads).toBe(0);
  });

  describe('beside takes the app transcribes', () => {
    const DOWNLOADING = 'Downloading dictation for American English';
    let transcribe: ReturnType<typeof vi.fn<() => Promise<string>>>;
    let ontext: ReturnType<typeof vi.fn<(text: string) => void>>;

    /** One refused take, then the reader's press on the offer it leaves. */
    beforeEach(async () => {
      transcribe = vi.fn<() => Promise<string>>().mockRejectedValueOnce(new Error('no'));
      ontext = vi.fn<(text: string) => void>();
      render(Dictation, { props: { transcribe, ontext } });
      await press(dictate());
      await press(dictate());
      await press(offer()!);
      FakeRecognizer.status = 'downloading';
      expect(live()).toBe(DOWNLOADING);
      expect(dictate().getAttribute('aria-disabled')).toBeNull();
    });

    it('takes dictation, and stays with the app that answered', async () => {
      transcribe.mockResolvedValue('from the app');
      await press(dictate());
      expect(live()).toBe('Listening');
      await press(dictate());
      expect(ontext).toHaveBeenCalledExactlyOnceWith('from the app');
      expect(live()).toBe(DOWNLOADING);
      FakeRecognizer.status = 'available';
      finish(true);
      await settle();
      expect(live()).toBe('Download finished. You can dictate now.');
      await press(dictate());
      await press(dictate());
      expect(ontext).toHaveBeenLastCalledWith('from the app');
      expect(FakeRecognizer.made).toHaveLength(0);
    });

    it('cancels the take on Escape and goes on downloading', async () => {
      await press(dictate());
      await key('keyDown', { key: 'Escape' });
      expect(live()).toBe(DOWNLOADING);
      expect(transcribe).toHaveBeenCalledOnce();
    });

    it('offers no second download when the app refuses again', async () => {
      transcribe.mockRejectedValue(new Error('no'));
      await press(dictate());
      await press(dictate());
      expect(live()).toBe(`Could not transcribe the recording. Try again. ${DOWNLOADING}`);
      expect(offer()).toBeNull();
    });

    it.each([
      [true, 'Download finished. You can dictate now.', false],
      [false, 'Could not download dictation for American English. Try again.', true],
    ])('waits for the take to end before it says how it went (%s)', async (ok, says, offered) => {
      transcribe.mockResolvedValue('from the app');
      await press(dictate());
      finish(ok);
      await settle();
      expect(live()).toBe('Listening');
      expect(offer()).toBeNull();
      await press(dictate());
      expect(live()).toBe(says);
      expect(offer() !== null).toBe(offered);
    });
  });

  it('blocks a take during the download where the browser cannot record', async () => {
    FakeRecorder.supported = [];
    render(Dictation, { props: { transcribe: async () => 'x', ontext: () => {} } });
    await press(dictate());
    await press(offer()!);
    expect(dictate().getAttribute('aria-disabled')).toBe('true');
    await press(dictate());
    expect(getUserMedia).not.toHaveBeenCalled();
  });

  it('is offered to finish a download from before a reload', async () => {
    FakeRecognizer.status = 'downloading';
    render(Dictation, { props: { ontext: () => {} } });
    await press(dictate());
    expect(offer()!.textContent?.trim()).toBe('Finish downloading American English');
    await press(offer()!);
    expect(install).toHaveBeenCalledOnce();
    // Once it has failed, the next press starts the download over.
    finish(false);
    await settle();
    expect(offer()!.textContent?.trim()).toBe('Download American English');
  });

  it('keeps the focus on the control when the offer goes', async () => {
    render(Dictation, { props: { ontext: () => {} } });
    await press(dictate());
    offer()!.focus();
    await press(offer()!);
    expect(document.activeElement).toBe(dictate());
    finish(false);
    await settle();
    expect(document.activeElement).toBe(dictate());

    offer()!.focus();
    await key('keyDown', CHORD, offer()!);
    expect(document.activeElement).toBe(dictate());
  });

  it('leaves the focus alone when the reader is elsewhere', async () => {
    render(Dictation, { props: { ontext: () => {} } });
    const field = document.body.appendChild(document.createElement('input'));
    await press(dictate());
    field.focus();
    await press(offer()!);
    finish(true);
    await settle();
    expect(document.activeElement).toBe(field);
    field.remove();
  });

  it('is offered after the app refuses a take, which can also be tried again', async () => {
    const transcribe = vi
      .fn<() => Promise<string>>()
      .mockRejectedValueOnce(new Error('no'))
      .mockResolvedValue('from the app');
    const ontext = vi.fn();
    render(Dictation, { props: { transcribe, ontext } });
    await press(dictate());
    expect(offer()).toBeNull();
    await press(dictate());
    expect(live()).toBe(REFUSED);
    expect(offer()).toBeTruthy();
    await press(dictate());
    expect(offer()).toBeNull();
    await press(dictate());
    expect(ontext).toHaveBeenCalledExactlyOnceWith('from the app');
    expect(install).not.toHaveBeenCalled();
  });

  it('hands later takes to the device once it is downloaded after a refusal', async () => {
    const transcribe = vi.fn(() => Promise.reject(new Error('no')));
    const ontext = vi.fn();
    render(Dictation, { props: { transcribe, ontext } });
    await press(dictate());
    await press(dictate());
    await press(offer()!);
    FakeRecognizer.status = 'available';
    finish(true);
    await settle();
    await press(dictate());
    await press(dictate());
    expect(ontext).toHaveBeenCalledExactlyOnceWith('from the device');
    expect(transcribe).toHaveBeenCalledOnce();
  });

  it('is offered where the browser cannot record for the app', async () => {
    FakeRecorder.supported = [];
    render(Dictation, { props: { transcribe: async () => 'x', ontext: () => {} } });
    await press(dictate());
    expect(live()).toBe(NEEDED);
    expect(offer()).toBeTruthy();
  });

  it('is never offered with offerDownload off', async () => {
    const { rerender } = render(Dictation, {
      props: { ontext: () => {}, offerDownload: false },
    });
    await press(dictate());
    expect(live()).toBe('Dictation is not available in this browser.');
    expect(offer()).toBeNull();

    await rerender({ transcribe: () => Promise.reject(new Error('no')) });
    await press(dictate());
    await press(dictate());
    expect(live()).toBe('Could not transcribe the recording. Try again.');
    expect(offer()).toBeNull();
  });

  it('does not start while the app has the control disabled', async () => {
    const props = { ontext: () => {} };
    const { rerender } = render(Dictation, { props });
    await press(dictate());
    await rerender({ ...props, disabled: true });
    expect(offer()!.getAttribute('aria-disabled')).toBe('true');
    await press(offer()!);
    expect(install).not.toHaveBeenCalled();
  });
});

it('releases the microphone when the control leaves the page', async () => {
  const { unmount } = render(Dictation, {
    props: { transcribe: async () => 'x', ontext: () => {} },
  });
  await click();
  unmount();
  expect(streams[0]!.track.readyState).toBe('ended');
});
