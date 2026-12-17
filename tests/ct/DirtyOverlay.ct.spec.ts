/**
 * A Drawer or Modal holding unsaved edits asks before any close path drops
 * them, and Cancel leaves the panel open with focus where it was.
 */

import { test, expect, type Page } from '@playwright/experimental-ct-svelte';
import DirtyOverlayStory from './DirtyOverlayStory.svelte';
import { styleWithKit } from './kit-css.js';

const QUESTION = 'Discard your unsaved changes?';

// The question mounts after the page is styled, so its classes come from its
// sources: unstyled, it would sit under the panel it asks about. The stack
// takes its layer from the modal token, which the Modal's class emits.
const ASK = ['dialog/Dialog.svelte', 'dialog/ConfirmDialog.svelte', 'Modal.svelte'].map(
  (file) => new URL(`../../src/lib/components/${file}`, import.meta.url).pathname,
);

// Each path, and the control focus was on when it ran: a press on the cross
// focuses the cross, and the scrim takes no focus from the field.
const closePaths: [string, (page: Page) => Promise<void>, string][] = [
  ['Escape', (page) => page.keyboard.press('Escape'), 'Name'],
  ['the close cross', (page) => page.getByRole('button', { name: 'Close' }).click(), 'Close'],
  ['the scrim', (page) => page.mouse.click(4, 4), 'Name'],
];

for (const kind of ['drawer', 'modal'] as const) {
  test.describe(`a dirty ${kind}`, () => {
    for (const [path, close, focused] of closePaths) {
      test(`asks on ${path}, and Cancel keeps it open with focus in place`, async ({
        mount,
        page,
      }) => {
        await mount(DirtyOverlayStory, { props: { kind } });
        await styleWithKit(page, 'light', ASK);
        const panel = page.getByRole('dialog', { name: 'Edit key' });
        const field = panel.getByRole('textbox', { name: 'Name' });
        await field.fill('draft');
        await expect(field).toBeFocused();

        await close(page);
        const ask = page.getByRole('dialog', { name: QUESTION });
        await expect(ask).toBeVisible();
        await expect(panel).toBeVisible();

        await ask.getByRole('button', { name: 'Cancel' }).click();
        await expect(ask).toHaveCount(0);
        await expect(panel).toBeVisible();
        await expect(field).toHaveValue('draft');
        await expect(
          panel.getByRole(focused === 'Name' ? 'textbox' : 'button', { name: focused }),
        ).toBeFocused();
        await expect(page.getByTestId('closes')).toHaveText('0');
      });
    }

    test('closes on Discard', async ({ mount, page }) => {
      await mount(DirtyOverlayStory, { props: { kind } });
      const panel = page.getByRole('dialog', { name: 'Edit key' });
      await panel.getByRole('textbox', { name: 'Name' }).fill('draft');
      await page.keyboard.press('Escape');
      await page
        .getByRole('dialog', { name: QUESTION })
        .getByRole('button', { name: 'Discard' })
        .click();
      await expect(panel).toHaveCount(0);
      await expect(page.getByTestId('closes')).toHaveText('1');
    });

    test('closes on a save without asking', async ({ mount, page }) => {
      await mount(DirtyOverlayStory, { props: { kind } });
      const panel = page.getByRole('dialog', { name: 'Edit key' });
      await panel.getByRole('textbox', { name: 'Name' }).fill('draft');
      await panel.getByRole('button', { name: 'Save' }).click();
      await expect(panel).toHaveCount(0);
      await expect(page.getByRole('dialog', { name: QUESTION })).toHaveCount(0);
    });

    for (const [how, event] of [
      ['closes', 'story-close'],
      ['unmounts', 'story-unmount'],
    ] as const) {
      test(`takes the question away when the panel ${how} under it`, async ({ mount, page }) => {
        await mount(DirtyOverlayStory, { props: { kind } });
        await styleWithKit(page, 'light', ASK);
        const panel = page.getByRole('dialog', { name: 'Edit key' });
        await panel.getByRole('textbox', { name: 'Name' }).fill('draft');
        await page.keyboard.press('Escape');
        const ask = page.getByRole('dialog', { name: QUESTION });
        await expect(ask).toBeVisible();

        await page.evaluate((name) => window.dispatchEvent(new Event(name)), event);
        await expect(panel).toHaveCount(0);
        await expect(ask).toHaveCount(0);
        // The panel closed from code, so its onclose never runs for it.
        await expect(page.getByTestId('closes')).toHaveText('0');
      });
    }

    test('closes a clean panel without asking', async ({ mount, page }) => {
      await mount(DirtyOverlayStory, { props: { kind } });
      const panel = page.getByRole('dialog', { name: 'Edit key' });
      await page.keyboard.press('Escape');
      await expect(panel).toHaveCount(0);
      await expect(page.getByRole('dialog', { name: QUESTION })).toHaveCount(0);
    });
  });
}
