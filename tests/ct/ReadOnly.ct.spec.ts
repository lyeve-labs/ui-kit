/**
 * Read-only controls in a real browser. The browser ignores a readonly
 * attribute on a checkbox and a radio, and jsdom moves no focus on Tab or an
 * arrow, so what a click, a key and a paste do is read here.
 */

import { test, expect, type Locator, type Page } from '@playwright/experimental-ct-svelte';
import ReadOnlyStory from './ReadOnlyStory.svelte';
import { styleWithKit } from './kit-css.js';

const HELD = { plan: 'team', hex: '#2F6FEB', swatch: 'brand', mode: 'team', remember: 'yes' };

const posted = (page: Page) =>
  page.evaluate(() => Object.fromEntries(new FormData(document.querySelector('form')!)));

/** Every way a keyboard moves one of these controls. */
const KEYS = ['Space', 'Enter', 'ArrowDown', 'ArrowRight', 'ArrowUp', 'Home', 'End', 's', 'Delete'];

const controls = (story: Locator): Record<string, Locator> => ({
  plan: story.getByRole('combobox', { name: 'Plan' }),
  hex: story.getByRole('textbox', { name: 'Hex' }),
  swatch: story.getByRole('radio', { name: 'Brand' }),
  mode: story.getByRole('radio', { name: 'Team' }),
  range: story.getByRole('link', { name: 'Week' }),
  remember: story.getByRole('checkbox', { name: 'Remember' }),
  some: story.getByRole('checkbox', { name: 'Some' }),
});

test.describe('read-only controls', () => {
  test('Tab reaches each one in order', async ({ mount, page }) => {
    const story = await mount(ReadOnlyStory);
    await story.getByRole('button', { name: 'Before' }).focus();
    for (const control of Object.values(controls(story))) {
      await page.keyboard.press('Tab');
      await expect(control).toBeFocused();
    }
    await page.keyboard.press('Tab');
    await expect(story.getByRole('button', { name: 'After' })).toBeFocused();
  });

  test('each one announces its value and that it is read-only', async ({ mount }) => {
    const story = await mount(ReadOnlyStory);
    const { plan, hex, swatch, mode, range, remember, some } = controls(story);
    await expect(plan).toHaveAttribute('aria-readonly', 'true');
    await expect(plan).toHaveText('Team');
    // The browser maps the native attribute to the same announcement.
    await expect(hex).toHaveAttribute('readonly', '');
    await expect(hex).toHaveValue('#2F6FEB');
    for (const name of ['Swatch', 'Mode'])
      await expect(story.getByRole('radiogroup', { name })).toHaveAttribute(
        'aria-readonly',
        'true',
      );
    await expect(swatch).toBeChecked();
    await expect(mode).toBeChecked();
    await expect(range).toHaveAttribute('aria-current', 'page');
    await expect(range).toHaveAttribute('aria-disabled', 'true');
    await expect(remember).toHaveAttribute('aria-readonly', 'true');
    await expect(remember).toBeChecked();
    await expect(some).toHaveAttribute('aria-checked', 'mixed');
  });

  test('a click changes nothing', async ({ mount, page }) => {
    const moved: string[] = [];
    const story = await mount(ReadOnlyStory, {
      props: { onmove: (name: string) => moved.push(name) },
    });
    const url = page.url();
    await styleWithKit(page, 'dark');
    const { plan, hex, remember, some } = controls(story);
    await plan.click();
    await expect(page.getByRole('listbox')).toHaveCount(0);
    await hex.click();
    await story.getByTitle('Accent').click();
    await story.getByRole('radio', { name: 'Scale' }).click();
    await story.getByRole('link', { name: 'Month' }).click({ force: true });
    await story.getByText('Remember').click();
    await remember.click({ force: true });
    await some.click({ force: true });

    expect(await posted(page)).toEqual(HELD);
    expect(await some.evaluate((el: HTMLInputElement) => el.indeterminate)).toBe(true);
    await expect(some).not.toBeChecked();
    expect(moved).toEqual([]);
    expect(page.url()).toBe(url);
  });

  test('a key and a paste change nothing', async ({ mount, page, context }) => {
    await context.grantPermissions(['clipboard-read', 'clipboard-write']);
    const moved: string[] = [];
    const story = await mount(ReadOnlyStory, {
      props: { onmove: (name: string) => moved.push(name) },
    });
    const url = page.url();
    await page.evaluate(() => navigator.clipboard.writeText('#F59E0B'));
    for (const control of Object.values(controls(story))) {
      for (const key of [...KEYS, 'ControlOrMeta+v']) {
        await control.focus();
        await page.keyboard.press(key);
        expect(await posted(page), key).toEqual(HELD);
      }
      await expect(page.getByRole('listbox')).toHaveCount(0);
    }
    expect(moved).toEqual([]);
    expect(page.url()).toBe(url);
  });

  test('the arrows still read the other choices of a group', async ({ mount, page }) => {
    const story = await mount(ReadOnlyStory);
    const { swatch, mode, range } = controls(story);
    await swatch.focus();
    await page.keyboard.press('ArrowRight');
    await expect(story.getByRole('radio', { name: 'Accent' })).toBeFocused();
    await expect(swatch).toBeChecked();
    await mode.focus();
    await page.keyboard.press('ArrowRight');
    await expect(story.getByRole('radio', { name: 'Scale' })).toBeFocused();
    await expect(mode).toBeChecked();
    // Tab leaves the row, and coming back lands on the chosen segment.
    await page.keyboard.press('Tab');
    await expect(range).toBeFocused();
    await page.keyboard.press('Shift+Tab');
    await expect(mode).toBeFocused();
  });

  test('a form reset leaves the locked values in place', async ({ mount, page }) => {
    const story = await mount(ReadOnlyStory);
    await story.getByRole('button', { name: 'Reset' }).click();
    await expect(controls(story).remember).toBeChecked();
    await expect(controls(story).swatch).toBeChecked();
    const { swatch, remember, mode, plan } = await posted(page);
    expect({ swatch, remember, mode, plan }).toEqual({
      swatch: 'brand',
      remember: 'yes',
      mode: 'team',
      plan: 'team',
    });
  });

  test('is drawn at full strength without a pointer cursor', async ({ mount, page }) => {
    const story = await mount(ReadOnlyStory);
    await styleWithKit(page, 'light');
    const { plan, mode, range, remember, some } = controls(story);
    for (const control of [
      plan,
      mode,
      range,
      remember,
      some,
      story.getByTitle('Accent').locator('span'),
    ])
      await expect(control).toHaveCSS('cursor', 'default');
    // The chevron promises a list that a read-only select never opens.
    await expect(plan.locator('xpath=following-sibling::span')).toBeHidden();
    for (const control of [plan, mode, range]) await expect(control).toHaveCSS('opacity', '1');
    const box = remember.locator('xpath=following-sibling::span');
    const other = some.locator('xpath=following-sibling::span');
    const rest = await other.evaluate((el) => getComputedStyle(el).borderColor);
    await some.hover({ force: true });
    await page.waitForFunction(() => document.getAnimations().length === 0);
    await expect(other).toHaveCSS('border-color', rest);
    await expect(box).toHaveCSS('opacity', '1');
  });

  // The control: the same moves reach a story that is not locked.
  test('the same click and key move an editable control', async ({ mount, page }) => {
    const story = await mount(ReadOnlyStory, { props: { readonly: false } });
    const { remember, mode, swatch } = controls(story);
    await remember.focus();
    await page.keyboard.press('Space');
    await mode.focus();
    await page.keyboard.press('ArrowRight');
    await swatch.focus();
    await page.keyboard.press('ArrowRight');
    await story.getByRole('combobox', { name: 'Plan' }).click();
    await page.getByRole('option', { name: 'Scale' }).click();
    expect(await posted(page)).toEqual({
      plan: 'scale',
      hex: '#2F6FEB',
      swatch: 'accent',
      mode: 'scale',
    });
  });
});
