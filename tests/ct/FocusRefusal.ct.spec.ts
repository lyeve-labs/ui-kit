/**
 * After a refused submit, focus moves to the first field the refusal names,
 * or else to the refusal itself, so a keyboard or screen reader user hears
 * the answer rather than staying on the button below it.
 */

import { test, expect } from '@playwright/experimental-ct-svelte';
import FocusRefusalStory from './FocusRefusalStory.svelte';

test('moves focus to the first invalid field, which reads its error', async ({ mount, page }) => {
  await mount(FocusRefusalStory, {
    props: {
      answers: [{ error: 'Check the fields below.', emailError: 'Enter an email address.', at: 1 }],
    },
  });
  await page.getByRole('button', { name: 'Save' }).click();
  const email = page.getByRole('textbox', { name: 'Email' });
  await expect(email).toBeFocused();
  await expect(email).toHaveAccessibleDescription(/Enter an email address\./);
});

test('moves focus to the refusal when no field is named', async ({ mount, page }) => {
  await mount(FocusRefusalStory, {
    props: { answers: [{ error: 'The server is busy. Try again.', at: 1 }] },
  });
  await page.getByRole('button', { name: 'Save' }).click();
  const alert = page.getByRole('alert');
  await expect(alert).toBeFocused();
  await expect(alert).toContainText('The server is busy. Try again.');
});

test('moves focus again on each refusal', async ({ mount, page }) => {
  await mount(FocusRefusalStory, {
    props: {
      answers: [
        { error: 'The server is busy. Try again.', at: 1 },
        { error: 'The server is busy. Try again.', at: 2 },
      ],
    },
  });
  const save = page.getByRole('button', { name: 'Save' });
  await save.click();
  await expect(page.getByRole('alert')).toBeFocused();
  await save.focus();
  await page.keyboard.press('Enter');
  await expect(page.getByRole('alert')).toBeFocused();
});

test('leaves focus alone after a save, beside a standing warning', async ({ mount, page }) => {
  await mount(FocusRefusalStory, { props: { answers: [{ at: 1 }], standing: true } });
  const save = page.getByRole('button', { name: 'Save' });
  await save.click();
  await expect(save).toBeFocused();
});

test('opens a closed details to reach the invalid field', async ({ mount, page }) => {
  await mount(FocusRefusalStory, {
    props: { answers: [{ emailError: 'Enter an email address.', at: 1 }], tuck: 'details' },
  });
  await page.getByRole('button', { name: 'Save' }).click();
  await expect(page.locator('details')).toHaveAttribute('open', '');
  await expect(page.getByRole('textbox', { name: 'Email' })).toBeFocused();
});

test('falls back to the refusal when the invalid field cannot take focus', async ({
  mount,
  page,
}) => {
  await mount(FocusRefusalStory, {
    props: {
      answers: [{ error: 'Check the fields.', emailError: 'Enter an email address.', at: 1 }],
      tuck: 'hidden',
    },
  });
  await page.getByRole('button', { name: 'Save' }).click();
  await expect(page.getByRole('alert')).toBeFocused();
});
