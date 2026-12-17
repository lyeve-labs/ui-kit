/**
 * When Ctrl+K, or Cmd+K on an Apple platform, opens the command palette.
 *
 * The shortcut is global, so it has to give way to anything on the page that
 * already uses the same keys. A rich text editor binds Ctrl+K to its link
 * dialog, and a widget of an app's own may bind it too. Three things win
 * over the palette: a handler that already called preventDefault, focus
 * inside an editable region, and focus inside an element that declares the
 * shortcut in aria-keyshortcuts, which is how a control says it takes those
 * keys itself.
 *
 * Only the platform's own modifier counts. On a Mac, Ctrl+K in a text field
 * deletes to the end of the line, and taking it would break that.
 *
 * Not exported from the package entry point: this is an implementation detail.
 */

/** Marks the palette's own button, which declares the shortcut and still opens it. */
export const PALETTE_TRIGGER_ATTR = 'data-palette-trigger';

/** True on macOS, iPadOS and iOS, where Cmd is the modifier. */
export function isApplePlatform(nav: Navigator | undefined): boolean {
  if (nav === undefined) return false;
  const hinted = (nav as Navigator & { userAgentData?: { platform?: string } }).userAgentData
    ?.platform;
  return /mac|iphone|ipad|ipod/i.test(hinted ?? nav.platform ?? '');
}

/** The shortcut as aria-keyshortcuts spells it. */
export function paletteShortcut(apple: boolean): string {
  return apple ? 'Meta+K' : 'Control+K';
}

function declaresShortcut(value: string | null): boolean {
  if (value === null) return false;
  return value
    .toLowerCase()
    .split(/\s+/)
    .some((keys) => keys === 'control+k' || keys === 'meta+k');
}

/**
 * Whether the key is K. Chrome's autofill sends a keydown with no key at all.
 * A Cyrillic, Greek or Hebrew layout reports its own letter for the K key,
 * so the physical key counts when the reported one is not a Latin letter.
 */
function pressesK(event: KeyboardEvent): boolean {
  const key: unknown = event.key;
  if (typeof key !== 'string') return false;
  if (/^[a-z]$/i.test(key)) return key.toLowerCase() === 'k';
  return event.code === 'KeyK';
}

/** Whether this keydown should open the palette. */
export function opensPalette(event: KeyboardEvent, apple: boolean): boolean {
  if (event.defaultPrevented || event.isComposing) return false;
  if (!pressesK(event) || event.altKey || event.shiftKey) return false;
  const modifier = apple ? event.metaKey && !event.ctrlKey : event.ctrlKey && !event.metaKey;
  if (!modifier) return false;

  const target = event.target;
  if (!(target instanceof Element)) return true;
  if ((target as HTMLElement).isContentEditable === true) return false;
  if (target.closest('[contenteditable]:not([contenteditable="false"])') !== null) return false;
  let owner: Element | null = target.closest('[aria-keyshortcuts]');
  while (owner !== null) {
    const own = !owner.hasAttribute(PALETTE_TRIGGER_ATTR);
    if (own && declaresShortcut(owner.getAttribute('aria-keyshortcuts'))) return false;
    owner = owner.parentElement?.closest('[aria-keyshortcuts]') ?? null;
  }
  return true;
}
