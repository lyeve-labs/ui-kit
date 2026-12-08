/**
 * Theme utilities: small, framework-agnostic helpers for managing the
 * `data-theme` attribute on `<html>` and persisting the user's choice.
 *
 * `<ThemeToggle />` uses them, and a layout, a route loader or an inline
 * `<script>` that runs before paint can call them too.
 *
 * Two vocabularies, and the distinction is the whole point:
 *
 *   Theme            what is painted. `dark` or `light`. `data-theme` holds
 *                    one of the two, or `system` on a page that runs no
 *                    script, which the stylesheet resolves with a media query.
 *   ThemePreference  what the reader asked for. `dark`, `light`, or `system`,
 *                    which is a standing instruction to follow the operating
 *                    system rather than a color.
 *
 * The kit resolved a preference in exactly one place, the pre-paint script,
 * and nothing else could read it back. A control could therefore offer two
 * states and no third, so a reader who wanted the operating system's choice
 * had to keep re-picking it by hand, and one console forked ThemeToggle rather
 * than ship that. `system` is now a value the storage key holds and every
 * helper here understands.
 */

import { KIT_PALETTES } from './palette.js';

/** What is painted. */
export type Theme = 'dark' | 'light';

/** What the reader asked for. `system` resolves against the OS at read time. */
export type ThemePreference = Theme | 'system';

/**
 * The one key every surface of every consuming application reads and writes.
 *
 * Not exported. A surface that needs the name has `getThemePreference` and
 * `setThemePreference`. A surface that spells the key itself is how two of
 * them ended up on different keys, with the control writing one and the
 * pre-paint script reading the other.
 */
const STORAGE_KEY = 'lyeve-theme';

/**
 * The window event a preference change announces, so every control on the
 * page shows the same choice. Two controls are routinely on screen at once
 * (a header toggle and a settings picker), and each held its own copy: a
 * pick in one left the other showing the old preference, and a toggle still
 * holding `system` repainted the page to the OS theme at dusk over the
 * reader's explicit choice.
 */
const CHANGE_EVENT = 'lyeve-theme-change';

function announce(preference: ThemePreference): void {
  if (typeof window === 'undefined' || typeof CustomEvent === 'undefined') return;
  window.dispatchEvent(new CustomEvent<ThemePreference>(CHANGE_EVENT, { detail: preference }));
}

/** The order a control cycles through, and the order a picker lists. */
export const THEME_PREFERENCES: readonly ThemePreference[] = ['light', 'dark', 'system'];

function isPreference(value: unknown): value is ThemePreference {
  return value === 'light' || value === 'dark' || value === 'system';
}

/**
 * Inline-script payload that should run *before* the first paint to avoid
 * the flash-of-wrong-theme. Drop the returned string into a `<script>` tag
 * in the `<head>` of your app shell, after a `<meta name="theme-color">`.
 *
 * Picks the theme in this order:
 *   1. `localStorage["lyeve-theme"]` when it holds `'light'` or `'dark'`
 *   2. The user's OS preference (`prefers-color-scheme`), which is also what
 *      the stored value `'system'` asks for
 *   3. The markup's own `data-theme`, where neither storage nor `matchMedia`
 *      can be read
 *
 * It paints `meta[name="theme-color"]` with the theme's ink, so the browser
 * chrome matches the page, and repaints it on every later write of
 * `data-theme`. Painted only at load, the chrome kept the old color after a
 * theme control switched the page, until the next load.
 *
 * The output is fixed for a given kit version, so a policy may allow it by
 * its hash as well as by a nonce.
 */
export function themeBootScript(): string {
  return `(function () {
  var root = document.documentElement;
  function paintChrome(theme) {
    var meta = document.querySelector('meta[name="theme-color"]');
    if (meta) meta.setAttribute('content', theme === 'light' ? '${KIT_PALETTES.light.ink}' : '${KIT_PALETTES.dark.ink}');
  }
  var stored = null;
  try {
    stored = localStorage.getItem('${STORAGE_KEY}');
  } catch (e) {}
  try {
    var t = stored === 'light' || stored === 'dark' ? stored : matchMedia('(prefers-color-scheme: light)').matches ? 'light' : 'dark';
    root.setAttribute('data-theme', t);
    paintChrome(t);
  } catch (e) {}
  try {
    new MutationObserver(function () {
      paintChrome(root.getAttribute('data-theme'));
    }).observe(root, { attributes: true, attributeFilter: ['data-theme'] });
  } catch (e) {}
})();`;
}

/**
 * What the operating system is asking for.
 *
 * Dark unless the OS says light, which is the same fallback the pre-paint
 * script uses and the same one a browser without `matchMedia` gets.
 */
export function systemTheme(): Theme {
  if (typeof window === 'undefined' || typeof window.matchMedia !== 'function') return 'dark';
  return window.matchMedia('(prefers-color-scheme: light)').matches ? 'light' : 'dark';
}

/** The theme a preference resolves to right now. */
export function resolveTheme(preference: ThemePreference): Theme {
  return preference === 'system' ? systemTheme() : preference;
}

/**
 * What the reader asked for, from storage.
 *
 * `system` when nothing is stored, which is the default this kit resolves by
 * and not a guess: an unanswered question is answered by the operating system,
 * because the reader already answered it there.
 */
export function getThemePreference(): ThemePreference {
  if (typeof localStorage === 'undefined') return 'system';
  try {
    const stored = localStorage.getItem(STORAGE_KEY);
    return isPreference(stored) ? stored : 'system';
  } catch {
    // Storage may be disabled (private mode, quota). Follow the OS.
    return 'system';
  }
}

/**
 * Read the current theme. SSR-safe. Returns `'dark'` on the server.
 *
 * `system` reads as what the operating system asks for, which is what the
 * stylesheet paints for it.
 */
export function getTheme(): Theme {
  if (typeof document === 'undefined') return 'dark';
  const attribute = document.documentElement.getAttribute('data-theme');
  if (attribute === 'system') return systemTheme();
  return attribute === 'light' ? 'light' : 'dark';
}

/**
 * Record a preference, apply what it resolves to, and return the applied theme.
 *
 * `system` is stored under its own name rather than by clearing the key. The
 * two are indistinguishable on the next read otherwise, and they are not the
 * same thing: one reader chose to follow the OS and the other has not chosen
 * anything yet. Both resolve identically today. Only one of them is a decision
 * a later default may not override.
 */
export function setThemePreference(preference: ThemePreference): Theme {
  const theme = resolveTheme(preference);
  if (typeof document !== 'undefined') {
    document.documentElement.setAttribute('data-theme', theme);
  }
  try {
    localStorage.setItem(STORAGE_KEY, preference);
  } catch {
    // Storage may be disabled (private mode, quota). The attribute is applied
    // either way, so the session the reader is in still honors the choice.
  }
  announce(preference);
  return theme;
}

/** Apply a theme and persist the choice to `localStorage`. */
export function setTheme(theme: Theme): void {
  if (typeof document === 'undefined') return;
  document.documentElement.setAttribute('data-theme', theme);
  try {
    localStorage.setItem(STORAGE_KEY, theme);
  } catch {
    // Storage may be disabled (private mode, quota). Fall through silently.
  }
  announce(theme);
}

/**
 * The next preference in `order`, wrapping at the end.
 *
 * Takes the list so a surface that offers only two states cycles through only
 * those two. A preference that is not in the list starts the cycle at its
 * first entry rather than falling out of it.
 */
export function nextThemePreference(
  current: ThemePreference,
  order: readonly ThemePreference[] = THEME_PREFERENCES,
): ThemePreference {
  if (order.length === 0) return current;
  const at = order.indexOf(current);
  return at === -1 ? order[0] : order[(at + 1) % order.length];
}

/** Flip between dark and light. Returns the new theme. */
export function toggleTheme(): Theme {
  const next: Theme = getTheme() === 'dark' ? 'light' : 'dark';
  setTheme(next);
  return next;
}

/**
 * Call `onChange` whenever the operating system's choice changes. Returns the
 * unsubscribe function, and a no-op one where there is no `matchMedia`.
 *
 * A page resolving `system` has to repaint when the OS flips at dusk. Without
 * this the preference is honored once, at load, and reads as ignored for the
 * rest of the session.
 */
export function watchSystemTheme(onChange: (theme: Theme) => void): () => void {
  if (typeof window === 'undefined' || typeof window.matchMedia !== 'function') return () => {};
  const query = window.matchMedia('(prefers-color-scheme: light)');
  const handler = () => onChange(query.matches ? 'light' : 'dark');
  query.addEventListener('change', handler);
  return () => query.removeEventListener('change', handler);
}

/**
 * Call `onChange` with the new preference whenever any control on this page
 * sets one, or another tab of the same origin stores one. Returns the
 * unsubscribe function, and a no-op one on the server.
 *
 * A control that shows the preference subscribes, so it follows a change made
 * anywhere else rather than keeping the value it read at mount.
 */
export function watchThemePreference(onChange: (preference: ThemePreference) => void): () => void {
  if (typeof window === 'undefined') return () => {};
  const local = (e: Event) => {
    const next = (e as CustomEvent<unknown>).detail;
    if (isPreference(next)) onChange(next);
  };
  const other = (e: StorageEvent) => {
    if (e.key === STORAGE_KEY) onChange(getThemePreference());
  };
  window.addEventListener(CHANGE_EVENT, local);
  window.addEventListener('storage', other);
  return () => {
    window.removeEventListener(CHANGE_EVENT, local);
    window.removeEventListener('storage', other);
  };
}
