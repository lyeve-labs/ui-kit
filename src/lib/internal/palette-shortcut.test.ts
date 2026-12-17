import { afterEach, describe, expect, it } from 'vitest';
import { isApplePlatform, opensPalette, PALETTE_TRIGGER_ATTR } from './palette-shortcut.js';

/** Dispatches a keydown from the element and reports what the rule decided. */
function press(target: Element, init: KeyboardEventInit, apple = false): boolean {
  let decided = false;
  const listen = (event: Event) => (decided = opensPalette(event as KeyboardEvent, apple));
  window.addEventListener('keydown', listen);
  target.dispatchEvent(new KeyboardEvent('keydown', { bubbles: true, cancelable: true, ...init }));
  window.removeEventListener('keydown', listen);
  return decided;
}

function mount(html: string): HTMLElement {
  document.body.innerHTML = html;
  return document.body;
}

afterEach(() => {
  document.body.innerHTML = '';
});

describe('opensPalette', () => {
  it('opens on Ctrl+K off an Apple platform', () => {
    const body = mount('<input id="field" />');
    expect(press(body.querySelector('#field')!, { key: 'k', ctrlKey: true })).toBe(true);
  });

  it('opens on Cmd+K on an Apple platform and leaves Ctrl+K to the text field', () => {
    const body = mount('<input id="field" />');
    const field = body.querySelector('#field')!;
    expect(press(field, { key: 'k', metaKey: true }, true)).toBe(true);
    expect(press(field, { key: 'k', ctrlKey: true }, true)).toBe(false);
  });

  it('ignores K with Shift or Alt, and K alone', () => {
    const body = mount('<button id="b">b</button>');
    const button = body.querySelector('#b')!;
    expect(press(button, { key: 'K', ctrlKey: true, shiftKey: true })).toBe(false);
    expect(press(button, { key: 'k', ctrlKey: true, altKey: true })).toBe(false);
    expect(press(button, { key: 'k' })).toBe(false);
  });

  it('ignores a keydown that carries no key, as autofill sends', () => {
    const body = mount('<input id="field" />');
    const field = body.querySelector('#field')!;
    let decided: boolean | undefined;
    const listen = (event: Event) => (decided = opensPalette(event as KeyboardEvent, false));
    window.addEventListener('keydown', listen);
    // A plain Event has no key property at all, as Chrome's autofill event.
    const event = new Event('keydown', { bubbles: true });
    Object.defineProperty(event, 'ctrlKey', { value: true });
    field.dispatchEvent(event);
    window.removeEventListener('keydown', listen);
    expect(decided).toBe(false);
  });

  it('takes the physical K key on a layout without Latin letters', () => {
    const body = mount('<input id="field" />');
    const field = body.querySelector('#field')!;
    // Cyrillic el, Greek kappa and Hebrew lamed sit on the K key.
    for (const key of ['\u043b', '\u03ba', '\u05dc']) {
      expect(press(field, { key, code: 'KeyK', ctrlKey: true }), key).toBe(true);
    }
    // A Latin layout that puts another letter on that key keeps its letter.
    expect(press(field, { key: 't', code: 'KeyK', ctrlKey: true })).toBe(false);
    expect(press(field, { key: 'k', code: 'KeyV', ctrlKey: true })).toBe(true);
  });

  it('gives way to a handler that already took the keys', () => {
    const body = mount('<div id="widget"><button id="b">b</button></div>');
    body.querySelector('#widget')!.addEventListener('keydown', (e) => e.preventDefault());
    expect(press(body.querySelector('#b')!, { key: 'k', ctrlKey: true })).toBe(false);
  });

  it('gives way inside an editable region', () => {
    const body = mount(
      '<div contenteditable="true"><p id="text">x</p></div><div contenteditable="false"><p id="off">y</p></div>',
    );
    expect(press(body.querySelector('#text')!, { key: 'k', ctrlKey: true })).toBe(false);
    expect(press(body.querySelector('#off')!, { key: 'k', ctrlKey: true })).toBe(true);
  });

  it('gives way inside an element that declares the shortcut as its own', () => {
    const body = mount(
      '<div aria-keyshortcuts="Control+K"><input id="own" /></div><div aria-keyshortcuts="Control+S"><input id="other" /></div>',
    );
    expect(press(body.querySelector('#own')!, { key: 'k', ctrlKey: true })).toBe(false);
    expect(press(body.querySelector('#other')!, { key: 'k', ctrlKey: true })).toBe(true);
  });

  it("still opens from the palette's own button, which declares the shortcut", () => {
    const body = mount(
      `<button id="trigger" ${PALETTE_TRIGGER_ATTR} aria-keyshortcuts="Control+K">Search</button>`,
    );
    expect(press(body.querySelector('#trigger')!, { key: 'k', ctrlKey: true })).toBe(true);
  });
});

describe('isApplePlatform', () => {
  it('reads the platform string', () => {
    expect(isApplePlatform({ platform: 'MacIntel' } as Navigator)).toBe(true);
    expect(isApplePlatform({ platform: 'iPhone' } as Navigator)).toBe(true);
    expect(isApplePlatform({ platform: 'Linux x86_64' } as Navigator)).toBe(false);
    expect(isApplePlatform(undefined)).toBe(false);
  });

  it('prefers the client hint when the browser sends one', () => {
    const nav = { platform: 'Linux x86_64', userAgentData: { platform: 'macOS' } };
    expect(isApplePlatform(nav as unknown as Navigator)).toBe(true);
  });
});
