/**
 * The header row lines up with the page under it at every width, the 2560px
 * window included, where the page stops at its cap and the bar's surface
 * still runs to the window's edge. The scroll bars are drawn, as on a
 * desktop, because the page centers in its box less the bar's gutter.
 */

import { fileURLToPath } from 'node:url';
import { test, expect } from '@playwright/experimental-ct-svelte';
import AppShellPageStory from './AppShellPageStory.svelte';
import { styleWithKit } from './kit-css.js';

const SOURCES = [
  '../../src/lib/components/AppShell.svelte',
  '../../src/lib/internal/layout.ts',
  '../../src/lib/components/PageHeader.svelte',
  '../../src/lib/components/PageShell.svelte',
  '../../src/lib/components/Table.svelte',
  './AppShellPageStory.svelte',
].map((path) => fileURLToPath(new URL(path, import.meta.url)));

test.use({ launchOptions: { ignoreDefaultArgs: ['--hide-scrollbars'] } });

for (const [width, height] of [
  [1440, 900],
  [2560, 1440],
] as const) {
  for (const long of [false, true]) {
    test(`starts and ends the header row with the page at ${width}px on a ${long ? 'long' : 'short'} page`, async ({
      mount,
      page,
    }) => {
      await page.setViewportSize({ width, height });
      await mount(AppShellPageStory, { props: { long } });
      await styleWithKit(page, 'light', SOURCES);
      const at = await page.evaluate(() => {
        const box = (sel: string) => document.querySelector(sel)!.getBoundingClientRect();
        const header = box('header');
        const main = box('main');
        return {
          crumb: box('[data-testid="app-crumb"]').left,
          title: box('[data-testid="page-title"]').left,
          headerEnd: box('header > div > div:last-child').right,
          pageEnd: box('[data-testid="page-actions"]').right,
          headerSpan: [header.left, header.right],
          mainSpan: [main.left, main.right],
        };
      });
      expect(Math.abs(at.crumb - at.title)).toBeLessThan(1);
      expect(Math.abs(at.headerEnd - at.pageEnd)).toBeLessThan(1);
      expect(at.headerSpan).toEqual(at.mainSpan);
    });
  }
}
