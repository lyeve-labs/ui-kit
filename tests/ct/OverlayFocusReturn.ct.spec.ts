/**
 * Where focus goes when an overlay closes and the control that opened it is
 * gone, such as a row deleted from its own dialog.
 */

import { test, expect } from '@playwright/experimental-ct-svelte';
import OpenerGoneStory from './OpenerGoneStory.svelte';

test('returns focus to the opener while it is still there', async ({ mount, page }) => {
  await mount(OpenerGoneStory);
  const opener = page.getByRole('button', { name: 'Delete alpha' });
  await opener.click();
  await expect(page.getByRole('dialog', { name: 'Delete row' })).toBeVisible();
  await page.keyboard.press('Escape');
  await expect(page.getByRole('dialog', { name: 'Delete row' })).toHaveCount(0);
  await expect(opener).toBeFocused();
});

test('moves focus to the main region when the opener is gone', async ({ mount, page }) => {
  await mount(OpenerGoneStory);
  await page.getByRole('button', { name: 'Delete alpha' }).click();
  await page
    .getByRole('dialog', { name: 'Delete row' })
    .getByRole('button', { name: 'Delete' })
    .click();
  await expect(page.getByRole('dialog', { name: 'Delete row' })).toHaveCount(0);
  await expect(page.getByRole('main')).toBeFocused();
});

test('moves focus into the overlay still open under it before the main region', async ({
  mount,
  page,
}) => {
  await mount(OpenerGoneStory, { props: { inDrawer: true } });
  const drawer = page.getByRole('dialog', { name: 'Rows panel' });
  await drawer.getByRole('button', { name: 'Delete alpha' }).click();
  await page
    .getByRole('dialog', { name: 'Delete row' })
    .getByRole('button', { name: 'Delete' })
    .click();
  await expect(page.getByRole('dialog', { name: 'Delete row' })).toHaveCount(0);
  await expect(drawer.locator(':focus')).toHaveCount(1);
});
