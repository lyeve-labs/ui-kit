/**
 * Every overlay scrim dims the page and blurs nothing under it.
 *
 * A backdrop filter is drawn again whenever anything above it changes, so a
 * key typed into an open drawer repainted the whole blurred page. A browser
 * without GPU compositing does that on the CPU, and each key then took a
 * frame budget several times over. The dim alone separates the overlay.
 */

import { fileURLToPath } from 'node:url';
import { test, expect, type Page } from '@playwright/experimental-ct-svelte';
import Dialog from '../../src/lib/components/dialog/Dialog.svelte';
import Drawer from '../../src/lib/components/Drawer.svelte';
import Modal from '../../src/lib/components/Modal.svelte';
import AppShellNarrowStory from './AppShellNarrowStory.svelte';
import AppShellPanelStory from './AppShellPanelStory.svelte';
import { styleWithKit } from './kit-css.js';

const SOURCES = [
  '../../src/lib/components/AppShell.svelte',
  '../../src/lib/components/Drawer.svelte',
  '../../src/lib/components/Modal.svelte',
  '../../src/lib/components/dialog/Dialog.svelte',
].map((path) => fileURLToPath(new URL(path, import.meta.url)));

/** The backdrop filter of every element that dims the page. */
async function scrimFilters(page: Page) {
  const scrims = page.locator('.bg-black\\/60');
  await expect(scrims.first()).toBeAttached();
  return scrims.evaluateAll((els) => els.map((el) => getComputedStyle(el).backdropFilter));
}

test.use({ viewport: { width: 390, height: 844 } });

test('the Drawer scrim blurs nothing', async ({ mount, page }) => {
  await mount(Drawer, { props: { open: true, title: 'Edit key' } });
  await styleWithKit(page, 'light', SOURCES);
  expect(await scrimFilters(page)).toEqual(['none']);
});

test('the Modal scrim blurs nothing', async ({ mount, page }) => {
  await mount(Modal, { props: { open: true, title: 'Are you sure' } });
  await styleWithKit(page, 'light', SOURCES);
  expect(await scrimFilters(page)).toEqual(['none']);
});

test('the Dialog scrim blurs nothing', async ({ mount, page }) => {
  await mount(Dialog, {
    props: {
      entry: {
        id: 'scrim',
        options: { id: 'scrim', title: 'Delete schema' },
        resolve: () => {},
        reject: () => {},
        depth: 0,
      },
    },
  });
  await styleWithKit(page, 'light', SOURCES);
  expect(await scrimFilters(page)).toEqual(['none']);
});

test('the AppShell navigation scrim blurs nothing', async ({ mount, page }) => {
  await mount(AppShellNarrowStory);
  await styleWithKit(page, 'light', SOURCES);
  await page.getByLabel('Open navigation').click();
  expect(await scrimFilters(page)).toEqual(['none']);
});

test('the AppShell panel scrim blurs nothing', async ({ mount, page }) => {
  await mount(AppShellPanelStory, { props: { open: true } });
  await styleWithKit(page, 'light', SOURCES);
  expect(await scrimFilters(page)).toEqual(['none']);
});
