/**
 * The reader's last input, a key or a pointer press, which decides whether
 * focus opens a hint. Focus that follows a click often lands by code: a dialog
 * hands it back to its opener, and a pane's fold hands it to the control that
 * undoes it. A button click on macOS takes no focus at all, and the focus ring
 * a browser then draws on focus moved by code follows rules that differ from
 * one browser to the next, so the hint reads the input itself. A press inside
 * a frame never reaches these listeners, so focus that a frame's script moves
 * onto the page is judged by the last press the page heard.
 */
let last: 'key' | 'pointer' | null = null;
let listening = false;

const MODIFIERS = new Set(['Shift', 'Control', 'Alt', 'Meta']);

/** Starts listening, once per page. A server render has no document and listens to nothing. */
export function listenForInput(): void {
  if (listening || typeof document === 'undefined') return;
  listening = true;
  document.addEventListener(
    'keydown',
    (e) => {
      if (!MODIFIERS.has(e.key)) last = 'key';
    },
    { capture: true },
  );
  document.addEventListener(
    'pointerdown',
    () => {
      last = 'pointer';
    },
    { capture: true, passive: true },
  );
}

/** Whether the reader's last input was a pointer press. */
export function afterPointer(): boolean {
  return last === 'pointer';
}
