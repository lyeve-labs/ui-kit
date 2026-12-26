/**
 * Dictation against the browser's own MediaRecorder and a synthetic
 * microphone, which the vitest DOM has neither of.
 */

import AxeBuilder from '@axe-core/playwright';
import { test, expect } from '@playwright/experimental-ct-svelte';
import DictationStory from './DictationStory.svelte';
import { styleWithKit } from './kit-css.js';

const SOURCES = ['Dictation', 'Button'].map((name) => `src/lib/components/${name}.svelte`);

test.use({
  permissions: ['microphone'],
  launchOptions: {
    args: ['--use-fake-device-for-media-stream', '--use-fake-ui-for-media-stream'],
  },
});

test('records real audio on a click, and a second take appends', async ({ mount, page }) => {
  await mount(DictationStory);
  for (const text of ['some words', 'some words some words']) {
    await page.getByRole('button', { name: 'Dictate' }).click();
    await expect(page.getByText(/Listening 0:01/)).toBeVisible();
    await page.getByRole('button', { name: 'Stop dictation' }).click();
    await expect(page.getByLabel('Message')).toHaveValue(text);
  }
  await expect(page.getByTestId('sent')).toHaveText(/^audio\/webm;codecs=opus [1-9]\d{2,}$/);
});

test('holding the shortcut in the field records, and release types no space', async ({
  mount,
  page,
}) => {
  await mount(DictationStory);
  const field = page.getByLabel('Message');
  await field.focus();
  await page.keyboard.down('Control');
  await page.keyboard.down('Shift');
  await page.keyboard.down('Space');
  await expect(page.getByText(/Listening 0:01/)).toBeVisible();
  await expect(field).toBeFocused();
  await page.keyboard.up('Space');
  await page.keyboard.up('Shift');
  await page.keyboard.up('Control');
  await expect(field).toHaveValue('some words');
});

test('the shortcut held on the button itself does not click it as well', async ({
  mount,
  page,
}) => {
  await mount(DictationStory);
  await page.getByRole('button', { name: 'Dictate' }).focus();
  await page.keyboard.down('Control');
  await page.keyboard.down('Shift');
  await page.keyboard.down('Space');
  await expect(page.getByText(/Listening 0:0/)).toBeVisible();
  await page.keyboard.up('Shift');
  await page.keyboard.up('Space');
  await page.keyboard.up('Control');
  await expect(page.getByLabel('Message')).toHaveValue('some words');
  await expect(page.getByRole('button')).toHaveText('Dictate');
});

test('focus stays on the button when the app disables it as the take ends', async ({
  mount,
  page,
}) => {
  await mount(DictationStory, { props: { busy: true } });
  const button = page.getByRole('button');
  await button.focus();
  await page.keyboard.press('Enter');
  await expect(page.getByText(/Listening 0:01/)).toBeVisible();
  await page.keyboard.press('Enter');
  await expect(page.getByLabel('Message')).toHaveValue('some words');
  await expect(button).toHaveText('Dictate');
  // A browser moves focus off a disabled control as it draws the next frame.
  await page.evaluate(() => new Promise((done) => requestAnimationFrame(() => setTimeout(done))));
  await expect(button).toBeFocused();
  await expect(button).toHaveAttribute('aria-disabled', 'true');
});

for (const theme of ['light', 'dark'] as const) {
  test(`every state clears axe in the ${theme} theme`, async ({ mount, page }) => {
    await mount(DictationStory, { props: { refuse: true, maxSeconds: 11, delay: 1500 } });
    await styleWithKit(page, theme, SOURCES);
    const clean = async () => {
      const { violations } = await new AxeBuilder({ page }).include('#root').analyze();
      expect(violations).toEqual([]);
    };
    await clean();
    await page.getByRole('button', { name: 'Dictate' }).click();
    await expect(page.getByText(/stops at 0:11/)).toBeVisible();
    await clean();
    await page.getByRole('button', { name: 'Stop dictation' }).click();
    await expect(page.getByText('Transcribing').first()).toBeVisible();
    await clean();
    await expect(page.getByText(/Could not transcribe/).first()).toBeVisible();
    await clean();
  });
}
