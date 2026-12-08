/**
 * FormAssist's suggestion bar in a real browser, where a preset plays. It
 * arrives and leaves as an Alert does, on the toast preset: base in, fast out.
 */

import { fileURLToPath } from 'node:url';
import { test, expect, type Locator } from '@playwright/experimental-ct-svelte';
import FormAssistStory from './FormAssistStory.svelte';
import FormAssistFieldStory from './FormAssistFieldStory.svelte';
import { styleWithKit } from './kit-css.js';
import { holdAt, pauseOnStart, pauseWhen, playing, resume, settled } from './motion.js';

// The field's label line takes the suggestion's accept and reject buttons, so
// their rules are built too. The compiler keeps every class a worker has seen,
// and without these the page drew the buttons at full size only after another
// spec had, which hid the label line growing under them.
const sources = [
  'components/FormAssist',
  'components/Input',
  'components/Button',
  'internal/AssistActions',
].map((name) => fileURLToPath(new URL(`../../src/lib/${name}.svelte`, import.meta.url)));

async function top(target: Locator): Promise<number> {
  const box = await target.boundingBox();
  if (!box) throw new Error('the target has no box');
  return box.y;
}

const MOVES = ['opacity', 'transform'];

test('the suggestion bar enters on the base rung and leaves one rung faster', async ({
  mount,
  page,
}) => {
  await mount(FormAssistStory);
  // One read after the click can land before Svelte starts the preset, and
  // an exit then reads as nothing playing. Each read waits for its preset.
  await pauseOnStart(page);
  await page.getByRole('button', { name: 'Suggest' }).click();
  const bar = page.getByRole('button', { name: 'Reject all' }).locator('xpath=../..');

  await pauseWhen(bar, 1);
  const enter = await playing(bar);
  expect(enter.map((a) => a.duration)).toEqual([200]);
  expect(enter[0].properties).toEqual(MOVES);
  expect(enter[0].from.opacity).toBe('0');
  await resume(bar);
  await settled(bar);

  await page.getByRole('button', { name: 'Reject all' }).click();
  await pauseWhen(bar, 1);
  const exit = await playing(bar);
  expect(exit.map((a) => a.duration)).toEqual([120]);
  expect(exit[0].properties).toEqual(MOVES);
  await resume(bar);
  await expect(bar).toHaveCount(0);
});

test('the form below moves with the bar, never jumping after it has gone', async ({
  mount,
  page,
}) => {
  await mount(FormAssistStory);
  await styleWithKit(page, 'dark', sources);
  const field = page.getByRole('textbox', { name: 'Name' });
  const form = page.locator('form');
  const atRest = await top(field);

  await pauseOnStart(page);
  await page.getByRole('button', { name: 'Suggest' }).click();
  await pauseWhen(form, 2);
  // At the first frame the bar holds no room, its gap included.
  await holdAt(form, 0);
  expect(await top(field)).toBe(atRest);
  await resume(form);
  const bar = page.getByRole('button', { name: 'Reject all' }).locator('xpath=../..');
  await settled(bar.locator('xpath=../..'));
  await settled(bar);
  const opened = await top(field);
  expect(opened).toBeGreaterThan(atRest);

  await page.getByRole('button', { name: 'Reject all' }).click();
  await pauseWhen(form, 2);
  // Halfway out, the form is on its way up, not waiting for the bar to go.
  await holdAt(form, 0.5);
  const halfway = await top(field);
  expect(halfway).toBeLessThan(opened);
  expect(halfway).toBeGreaterThan(atRest);
  await holdAt(form, 0.999);
  expect(Math.abs((await top(field)) - atRest)).toBeLessThan(1);
  await resume(form);
  await expect(bar).toHaveCount(0);
  expect(await top(field)).toBe(atRest);
});

// The accept and reject buttons grow to the control height under a finger,
// which is taller than a label line. Their touch classes live in a shared
// module, so it is built here too.
const fieldSources = [
  'components/ColorField.svelte',
  'components/SegmentedControl.svelte',
  'internal/AssistActions.svelte',
  'internal/AssistRow.svelte',
  'internal/FieldLabel.svelte',
  'internal/touch.ts',
].map((name) => fileURLToPath(new URL(`../../src/lib/${name}`, import.meta.url)));

for (const touch of [false, true]) {
  test.describe(touch ? 'under a finger' : 'under a mouse', () => {
    test.use({ hasTouch: touch, isMobile: touch });

    for (const kind of ['input', 'segments', 'swatches'] as const) {
      test(`a suggestion moves nothing below the label line of a ${kind} field`, async ({
        mount,
        page,
      }) => {
        await mount(FormAssistFieldStory, { props: { kind } });
        await styleWithKit(page, 'dark', [...sources, ...fieldSources]);
        expect(await page.evaluate(() => matchMedia('(pointer: coarse)').matches)).toBe(touch);
        const below = page.getByTestId('below');
        const form = page.locator('form');
        const atRest = await top(below);

        await pauseOnStart(page);
        await page.getByRole('button', { name: 'Suggest' }).click();
        await expect(page.getByRole('button', { name: /^Accept the suggestion/ })).toHaveCount(1);
        await pauseWhen(form, 2);
        // At the bar's first frame the bar holds no room, so any move here is
        // the label line growing around the buttons.
        await holdAt(form, 0);
        expect(await top(below)).toBe(atRest);
        await resume(form);
      });
    }

    test('a field with no label keeps no empty line above it', async ({ mount, page }) => {
      await mount(FormAssistFieldStory, { props: { kind: 'bare' } });
      await styleWithKit(page, 'dark', [...sources, ...fieldSources]);
      const field = page.locator('[data-field]');
      expect(await top(page.getByRole('textbox', { name: 'Name' }))).toBe(await top(field));
    });
  });
}
