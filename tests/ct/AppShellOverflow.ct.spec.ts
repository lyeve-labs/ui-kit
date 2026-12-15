/**
 * The shell fills the window and never runs past it. A box one pixel too wide
 * gives the page a sideways scroll on a desktop and a sliver of page beside the
 * panel on a phone, so the document's scroll width has to equal the window's
 * at every width, with the side panel shut and open, in both themes.
 */

import { fileURLToPath } from 'node:url';
import { test, expect, type Page } from '@playwright/experimental-ct-svelte';
import AppShellPanelStory from './AppShellPanelStory.svelte';
import { styleWithKit } from './kit-css.js';

const SOURCES = [
  '../../src/lib/components/AppShell.svelte',
  '../../src/lib/components/SidebarNav.svelte',
  './AppShellPanelStory.svelte',
].map((path) => fileURLToPath(new URL(path, import.meta.url)));

/** Waits out every transition, so the panel is measured where it comes to rest. */
const settle = (page: Page) =>
  page.evaluate(() => Promise.all(document.getAnimations().map((a) => a.finished)));

/**
 * The document's sideways overflow, with the boxes that end past the window
 * named, so a failure says which one is too wide.
 */
const overflow = (page: Page) =>
  page.evaluate(() => {
    const root = document.documentElement;
    const past = [...document.querySelectorAll<HTMLElement>('body *')]
      .filter((el) => el.getBoundingClientRect().right > root.clientWidth)
      .map((el) => `${el.tagName.toLowerCase()}.${el.dataset.testid ?? ''}`);
    return { by: root.scrollWidth - root.clientWidth, past };
  });

for (const theme of ['light', 'dark'] as const) {
  for (const width of [390, 1024, 1280, 1440]) {
    for (const open of [false, true]) {
      test(`fits a ${width}px window in ${theme} with the panel ${open ? 'open' : 'shut'}`, async ({
        mount,
        page,
      }) => {
        await page.setViewportSize({ width, height: 800 });
        await styleWithKit(page, theme, SOURCES);
        await mount(AppShellPanelStory, { props: { open } });
        await settle(page);
        expect(await overflow(page)).toEqual({ by: 0, past: [] });
      });
    }
  }
}
