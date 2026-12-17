/**
 * The shell's way into the command palette: the header button and the
 * shortcut, and the places on a page that keep Ctrl+K for themselves.
 */

import { test, expect, type Page } from '@playwright/experimental-ct-svelte';
import AppShellPaletteStory from './AppShellPaletteStory.svelte';

function palette(page: Page) {
  return page.getByRole('dialog', { name: 'Go to' });
}

function search(page: Page) {
  return palette(page).getByRole('combobox', { name: 'Go to' });
}

test.describe('AppShell with commands', () => {
  test('opens the palette from the header button and returns focus to it', async ({
    mount,
    page,
  }) => {
    await mount(AppShellPaletteStory);
    const button = page.getByRole('button', { name: 'Search' });
    await expect(button).toHaveAttribute('aria-keyshortcuts', 'Control+K');
    await button.click();
    await expect(search(page)).toBeFocused();
    await page.keyboard.press('Escape');
    await expect(palette(page)).toHaveCount(0);
    await expect(button).toBeFocused();
  });

  test('opens the palette on Ctrl+K from a field and returns focus to it', async ({
    mount,
    page,
  }) => {
    await mount(AppShellPaletteStory);
    const plain = page.getByTestId('plain');
    await plain.focus();
    await page.keyboard.press('Control+k');
    await expect(search(page)).toBeFocused();
    await page.keyboard.press('Escape');
    await expect(plain).toBeFocused();
  });

  test('leaves Ctrl+K to rich text, to a declared owner and to a handler that took it', async ({
    mount,
    page,
  }) => {
    await mount(AppShellPaletteStory);
    for (const id of ['rich', 'declared', 'handled']) {
      await page.getByTestId(id).focus();
      await page.keyboard.press('Control+k');
      await expect(palette(page), id).toHaveCount(0);
    }
    // The control: the same keys from a plain field do open it.
    await page.getByTestId('plain').focus();
    await page.keyboard.press('Control+k');
    await expect(palette(page)).toBeVisible();
  });

  test('adds no button and no shortcut without commands', async ({ mount, page }) => {
    await mount(AppShellPaletteStory, { props: { withCommands: false } });
    await expect(page.getByRole('banner')).toBeVisible();
    await expect(page.getByRole('button', { name: 'Search' })).toHaveCount(0);
    await page.getByTestId('plain').focus();
    await page.keyboard.press('Control+k');
    await expect(page.getByRole('dialog')).toHaveCount(0);
  });
});

test.describe('AppShell with commands, Escape over a drawer', () => {
  test('closes only the palette when it opened over the navigation drawer', async ({
    mount,
    page,
  }) => {
    await page.setViewportSize({ width: 390, height: 720 });
    await mount(AppShellPaletteStory);
    await page.getByRole('button', { name: 'Open navigation' }).click();
    const drawer = page.getByRole('dialog', { name: 'Navigation' });
    await expect(drawer).toBeVisible();
    await page.keyboard.press('Control+k');
    await expect(search(page)).toBeFocused();
    await page.keyboard.press('Escape');
    await expect(palette(page)).toHaveCount(0);
    await expect(drawer).toBeVisible();
    // The next Escape is the drawer's.
    await page.keyboard.press('Escape');
    await expect(drawer).toHaveCount(0);
  });

  test('closes only the palette when it opened over the side panel drawer', async ({
    mount,
    page,
  }) => {
    await page.setViewportSize({ width: 900, height: 720 });
    await mount(AppShellPaletteStory, { props: { panelOpen: true } });
    const panel = page.getByRole('dialog', { name: 'Assistant' });
    await expect(panel).toBeVisible();
    await page.keyboard.press('Control+k');
    await expect(search(page)).toBeFocused();
    await page.keyboard.press('Escape');
    await expect(palette(page)).toHaveCount(0);
    await expect(panel).toBeVisible();
    await page.keyboard.press('Escape');
    await expect(panel).toHaveCount(0);
  });
});
