/**
 * The half of a server search every list with a typed query shares: the wait
 * before the loading row, and the first result going active once a search
 * answers. Autocomplete, MultiSelect and Select each call it once while they
 * initialize, because it registers effects.
 *
 * Not exported from the package entry point: this is an implementation detail.
 */

import { untrack } from 'svelte';
import type { Listbox } from './listbox.svelte.js';

// A wait under a second needs no indicator, and one drawn on every keystroke
// flashes.
export const LOADING_AFTER = 1000;

export interface ServerSearchConfig {
  box: Listbox;
  /** Read only to rerun when the host passes new results. */
  options: () => unknown;
  loading: () => boolean;
  /** A query typed since the list opened is waiting on the host's answer. */
  awaiting: () => boolean;
}

export interface ServerSearch {
  /** The search has run long enough to show the loading row and the busy state. */
  readonly slow: boolean;
}

export function serverSearch(config: ServerSearchConfig): ServerSearch {
  let slow = $state(false);

  $effect(() => {
    if (!config.loading()) {
      slow = false;
      return;
    }
    const timer = setTimeout(() => {
      slow = true;
    }, LOADING_AFTER);
    return () => clearTimeout(timer);
  });

  // A search that answers lands the keyboard on its first result, as a local
  // filter does, so Enter works the same way and a screen reader hears the
  // active row change from none to the first result. Read on options and
  // loading only: a keystroke alone must leave no row active.
  $effect(() => {
    void config.options();
    const searching = config.loading();
    untrack(() => {
      if (searching || !config.awaiting() || !config.box.open) return;
      config.box.setActive(-1);
      config.box.openList();
    });
  });

  return {
    get slow() {
      return slow;
    },
  };
}
