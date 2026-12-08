/**
 * The chips of a MultiSelect in a real browser. A chosen value's chip fades in
 * where it lands and out where it stood, and the chips after a removed one
 * close the gap on the move curve, as the rows of a SortableList do.
 */

import { fileURLToPath } from 'node:url';
import { test, expect } from '@playwright/experimental-ct-svelte';
import MultiSelect from '../../src/lib/components/MultiSelect.svelte';
import { styleWithKit } from './kit-css.js';
import { holdAt, pauseOnStart, pauseWhen, playing, resume, settled } from './motion.js';

const sources = [
  fileURLToPath(new URL('../../src/lib/components/MultiSelect.svelte', import.meta.url)),
];

const options = [
  { value: 'a', label: 'Alpha' },
  { value: 'b', label: 'Beta' },
  { value: 'c', label: 'Gamma' },
];

test('a chip fades out where it stood and the chips after it close the gap', async ({
  mount,
  page,
}) => {
  await mount(MultiSelect, {
    props: { label: 'Tags', options, value: ['a', 'b', 'c'] },
  });
  await styleWithKit(page, 'dark', sources);
  const chip = (name: string) => page.getByLabel(`Remove ${name}`).locator('..');
  const field = page.locator('body');
  // The chips fade in as the field mounts. Svelte takes a leaving chip out of
  // the flow only once nothing animates on it, so a chip removed while it was
  // still arriving kept its room and the chips after it never moved.
  for (const name of ['Alpha', 'Beta', 'Gamma']) await settled(chip(name));

  await pauseOnStart(page);
  await page.getByLabel('Remove Alpha').click();
  await pauseWhen(field, 3);
  expect((await playing(chip('Alpha'))).map((a) => [a.duration, a.properties])).toEqual([
    [120, ['opacity']],
  ]);
  for (const name of ['Beta', 'Gamma']) {
    const [move] = await playing(chip(name));
    expect([move.duration, move.properties]).toEqual([200, ['transform']]);
  }
  await resume(field);
  await expect(page.getByLabel('Remove Alpha')).toHaveCount(0);
});

test('a chosen value arrives as a chip that fades in on the base rung', async ({ mount, page }) => {
  await mount(MultiSelect, {
    props: { label: 'Tags', options, value: ['b'] },
  });
  await styleWithKit(page, 'dark', sources);
  const field = page.locator('body');
  await page.getByRole('combobox', { name: 'Tags' }).click();
  await pauseOnStart(page);
  await page.getByRole('option', { name: 'Alpha' }).click();
  const chip = page.getByLabel('Remove Alpha').locator('..');
  await expect(chip).toHaveCount(1);
  await pauseWhen(chip, 1);
  const [enter] = await playing(chip);
  expect([enter.duration, enter.properties, enter.from.opacity]).toEqual([200, ['opacity'], '0']);
  await resume(field);
});

test('a chip removed while it still closes an earlier gap leaves the flow at once', async ({
  mount,
  page,
}) => {
  await mount(MultiSelect, {
    props: { label: 'Tags', options, value: ['a', 'b', 'c'] },
  });
  await styleWithKit(page, 'dark', sources);
  const chip = (name: string) => page.getByLabel(`Remove ${name}`).locator('..');
  const field = page.locator('body');
  for (const name of ['Alpha', 'Beta', 'Gamma']) await settled(chip(name));
  const left = (name: string) => chip(name).evaluate((el) => (el as HTMLElement).offsetLeft);
  const first = await left('Alpha');

  await pauseOnStart(page);
  await page.getByLabel('Remove Alpha').click();
  await pauseWhen(field, 3);
  // 50ms into Beta's 200ms move toward the place Alpha left.
  await holdAt(field, 0.25);
  const drawn = () => chip('Beta').evaluate((el) => el.getBoundingClientRect().left);
  const before = await drawn();
  await page.getByLabel('Remove Beta').dispatchEvent('click');

  // A leaving chip that kept its room held Gamma one place short until its
  // fade ended, and Gamma then jumped. Out of the flow, it lets Gamma's own
  // move carry it straight to the first place.
  await expect
    .poll(() => chip('Beta').evaluate((el) => getComputedStyle(el).position))
    .toBe('absolute');
  expect(await left('Gamma')).toBe(first);
  // It fades from the place it is drawn, not from the end of the slide it
  // was cut off from.
  expect(Math.abs((await drawn()) - before)).toBeLessThan(2);
  await resume(field);
  await expect(page.getByLabel('Remove Beta')).toHaveCount(0);
});
