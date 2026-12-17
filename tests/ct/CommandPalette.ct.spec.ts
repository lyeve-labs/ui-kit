/**
 * The command palette in a real browser, with the kit's styles so the list
 * scrolls: the keyboard path, where focus goes, the empty state and the
 * announcement.
 */

import { fileURLToPath } from 'node:url';
import { test, expect, type Page } from '@playwright/experimental-ct-svelte';
import CommandPaletteStory from './CommandPaletteStory.svelte';
import { styleWithKit } from './kit-css.js';

const SOURCES = [
  'components/CommandPalette.svelte',
  'components/Modal.svelte',
  'internal/panel.ts',
  'internal/layout.ts',
  'internal/touch.ts',
].map((path) => fileURLToPath(new URL(`../../src/lib/${path}`, import.meta.url)));

function palette(page: Page) {
  return page.getByRole('dialog', { name: 'Search' });
}

function search(page: Page) {
  return palette(page).getByRole('combobox', { name: 'Search' });
}

/** The label of the option aria-activedescendant names. */
async function active(page: Page) {
  const id = await search(page).getAttribute('aria-activedescendant');
  if (id === null) return null;
  return page.locator(`[id="${id}"]`).innerText();
}

test.describe('CommandPalette', () => {
  test.beforeEach(async ({ mount, page }) => {
    await mount(CommandPaletteStory);
    await styleWithKit(page, 'dark', SOURCES);
  });

  test('opens with focus in a combobox over a grouped listbox', async ({ page }) => {
    const opener = page.getByRole('button', { name: 'Open palette' });
    await opener.click();
    await expect(search(page)).toBeFocused();
    await expect(search(page)).toHaveAttribute('aria-expanded', 'true');
    const listId = await search(page).getAttribute('aria-controls');
    await expect(page.locator(`[id="${listId}"]`)).toHaveAttribute('role', 'listbox');
    await expect(palette(page).getByRole('group', { name: 'Pages' })).toBeVisible();
    await expect(palette(page).getByRole('group', { name: 'Actions' })).toHaveCount(1);
    expect(await active(page)).toContain('Users');
  });

  test('moves the active option with the arrows, Home, End and the page keys', async ({ page }) => {
    await page.getByRole('button', { name: 'Open palette' }).click();
    await page.keyboard.press('ArrowDown');
    expect(await active(page)).toBe('User roles');
    await page.keyboard.press('ArrowUp');
    expect(await active(page)).toContain('Users');

    await page.keyboard.press('End');
    expect(await active(page)).toBe('Switch theme');
    await expect(palette(page).getByRole('option', { name: 'Switch theme' })).toBeInViewport();

    await page.keyboard.press('Home');
    expect(await active(page)).toContain('Users');
    await expect(palette(page).getByRole('option', { name: /Users/ })).toBeInViewport();

    await page.keyboard.press('PageDown');
    const paged = await active(page);
    expect(paged).toMatch(/^Report \d+$/);
    const reached = Number(paged!.split(' ')[1]);
    expect(reached).toBeGreaterThan(1);
    await expect(palette(page).getByRole('option', { name: paged!, exact: true })).toBeInViewport();

    await page.keyboard.press('PageUp');
    expect(await active(page)).toContain('Users');
  });

  test('ranks a label prefix over a word prefix and keyword matches last', async ({ page }) => {
    await page.getByRole('button', { name: 'Open palette' }).click();
    await search(page).fill('us');
    await expect(palette(page).getByRole('option')).toContainText(['Users', 'User roles']);
    await search(page).fill('call');
    await expect(palette(page).getByRole('option')).toHaveText(['Webhooks']);
    // A label prefix in a later group comes before a word prefix in an earlier one.
    await search(page).fill('new');
    await expect(palette(page).getByRole('option')).toHaveText([
      'New content type',
      'Release news',
    ]);
  });

  test('follows a link row on Enter, closes, and returns focus to the opener', async ({ page }) => {
    const opener = page.getByRole('button', { name: 'Open palette' });
    await opener.click();
    await search(page).fill('webh');
    await page.keyboard.press('Enter');
    await expect(palette(page)).toHaveCount(0);
    expect(await page.evaluate(() => location.hash)).toBe('#webhooks');
    // A fragment link leaves focus in the panel, so it goes back to the opener.
    await expect(opener).toBeFocused();
  });

  test('returns focus to the opener after a navigation that keeps focus', async ({ page }) => {
    const opener = page.getByRole('button', { name: 'Open palette' });
    await opener.click();
    await search(page).fill('kept');
    await page.keyboard.press('Enter');
    await expect(palette(page)).toHaveCount(0);
    expect(await page.evaluate(() => location.pathname)).toBe('/kept-page');
    await expect(opener).toBeFocused();
    await page.waitForTimeout(300);
    await expect(opener).toBeFocused();
  });

  test('leaves focus where the new page put it after a link row navigates', async ({ page }) => {
    // Motion stays on, so the exit plays after the route has focused its field.
    expect(await page.evaluate(() => matchMedia('(prefers-reduced-motion: reduce)').matches)).toBe(
      false,
    );
    await page.getByRole('button', { name: 'Open palette' }).click();
    await search(page).fill('next');
    await page.keyboard.press('Enter');
    const field = page.getByRole('textbox', { name: 'Next page field' });
    await expect(field).toBeFocused();
    await page.waitForTimeout(300);
    await expect(palette(page)).toHaveCount(0);
    await expect(field).toBeFocused();
  });

  test('runs an action after the palette closes', async ({ page }) => {
    await page.getByRole('button', { name: 'Open palette' }).click();
    await search(page).fill('switch');
    await page.keyboard.press('Enter');
    await expect(palette(page)).toHaveCount(0);
    await expect(page.getByTestId('ran')).toHaveText('theme');
  });

  test('leaves focus in a dialog the action opens', async ({ page }) => {
    await page.getByRole('button', { name: 'Open palette' }).click();
    await search(page).fill('new con');
    await page.keyboard.press('Enter');
    await expect(palette(page)).toHaveCount(0);
    const modal = page.getByRole('dialog', { name: 'New content type' });
    await expect(modal).toBeVisible();
    // The Modal puts focus on its first control, and the palette's own
    // focus return to the opener does not take it back.
    await expect(modal.locator(':focus')).toHaveCount(1);
    await expect(page.getByRole('button', { name: 'Open palette' })).not.toBeFocused();
  });

  test('shows each group once, ordered by its best match', async ({ page }) => {
    await page.getByRole('button', { name: 'Open palette' }).click();
    // "r" starts Release news and every report, starts a word in User roles
    // and sits inside Users, all three in Pages.
    await search(page).fill('r');
    const groups = palette(page).getByRole('group');
    await expect(groups).toHaveCount(2);
    expect(await groups.evaluateAll((all) => all.map((g) => g.getAttribute('aria-label')))).toEqual(
      ['Pages', 'Reports'],
    );
    await expect(
      palette(page).getByRole('group', { name: 'Pages' }).getByRole('option'),
    ).toHaveText(['Release news', 'User roles', /Users/]);
    // A label prefix in a later group puts that group first.
    await search(page).fill('new');
    expect(await groups.evaluateAll((all) => all.map((g) => g.getAttribute('aria-label')))).toEqual(
      ['Actions', 'Pages'],
    );
  });

  test('names the active option after its command, not its place', async ({ page }) => {
    await page.getByRole('button', { name: 'Open palette' }).click();
    const first = await search(page).getAttribute('aria-activedescendant');
    expect(first).toMatch(/-option-users$/);
    await search(page).fill('webh');
    const next = await search(page).getAttribute('aria-activedescendant');
    expect(next).toMatch(/-option-webhooks$/);
    expect(next).not.toBe(first);
  });

  test('closes on Escape and returns focus to the opener', async ({ page }) => {
    const opener = page.getByRole('button', { name: 'Open palette' });
    await opener.click();
    await search(page).fill('rep');
    await page.keyboard.press('Escape');
    await expect(palette(page)).toHaveCount(0);
    await expect(opener).toBeFocused();
    // A new opening starts from an empty search.
    await opener.click();
    await expect(search(page)).toHaveValue('');
  });

  test('keeps Tab in the search field', async ({ page }) => {
    await page.getByRole('button', { name: 'Open palette' }).click();
    await page.keyboard.press('Tab');
    await expect(search(page)).toBeFocused();
    await page.keyboard.press('Shift+Tab');
    await expect(search(page)).toBeFocused();
  });

  test('says when nothing matches, and announces the count once typing settles', async ({
    page,
  }) => {
    await page.getByRole('button', { name: 'Open palette' }).click();
    const region = palette(page).locator('[aria-live="polite"]');
    await search(page).fill('zzz');
    // Nothing is said while the reader may still be typing.
    await page.waitForTimeout(200);
    expect(await region.textContent()).toBe('');
    await expect(
      palette(page).getByText('No commands match.', { exact: true }).first(),
    ).toBeVisible();
    await expect(palette(page).getByRole('option')).toHaveCount(0);
    await expect(search(page)).not.toHaveAttribute('aria-activedescendant');
    await expect(region).toHaveText('No commands match.');
    await search(page).fill('webhooks');
    await expect(region).toHaveText('1 command');
    await search(page).fill('report 1');
    await expect(region).toHaveText('11 commands');
  });
});

test.describe('CommandPalette with a noun of its own', () => {
  test('says the noun in the empty state and the count', async ({ mount, page }) => {
    await mount(CommandPaletteStory, { props: { noun: { one: 'page', other: 'pages' } } });
    await page.getByRole('button', { name: 'Open palette' }).click();
    const region = palette(page).locator('[aria-live="polite"]');
    await search(page).fill('zzz');
    await expect(palette(page).getByText('No pages match.', { exact: true }).first()).toBeVisible();
    await expect(region).toHaveText('No pages match.');
    await search(page).fill('webhooks');
    await expect(region).toHaveText('1 page');
    await search(page).fill('report 1');
    await expect(region).toHaveText('11 pages');
  });
});

/**
 * Opens the palette and acts before its first paint, ahead of the frame that
 * draws the rest of the rows. Frame callbacks run in the order they were
 * asked for, and this one is asked for before the click. Returns how many
 * rows were drawn when it acted.
 */
function actInFirstFrame(page: Page, act: { keys?: string[]; type?: string }) {
  return page.evaluate(
    (act) =>
      new Promise<number>((resolve) => {
        requestAnimationFrame(() => {
          const field = document.querySelector<HTMLInputElement>('[role="combobox"]')!;
          const drawn = document.querySelectorAll('[role="option"]').length;
          for (const key of act.keys ?? []) {
            field.dispatchEvent(
              new KeyboardEvent('keydown', { key, bubbles: true, cancelable: true }),
            );
          }
          if (act.type !== undefined) {
            field.value = act.type;
            field.dispatchEvent(new Event('input', { bubbles: true }));
          }
          resolve(drawn);
        });
        [...document.querySelectorAll('button')]
          .find((b) => b.textContent === 'Open palette')!
          .click();
      }),
    act,
  );
}

test.describe('CommandPalette before its rows are all drawn', () => {
  test.beforeEach(async ({ mount, page }) => {
    await mount(CommandPaletteStory);
    await styleWithKit(page, 'dark', SOURCES);
  });

  test('lands End on the last command and shows it', async ({ page }) => {
    const drawn = await actInFirstFrame(page, { keys: ['End'] });
    expect(drawn).toBeLessThan(38);
    expect(await active(page)).toBe('Switch theme');
    await expect(palette(page).getByRole('option', { name: 'Switch theme' })).toBeInViewport();
    await expect(palette(page).getByRole('option')).toHaveCount(38);
  });

  test('carries Page Down past the rows drawn and shows the row it reached', async ({ page }) => {
    const drawn = await actInFirstFrame(page, { keys: ['PageDown', 'PageDown', 'PageDown'] });
    const reached = await active(page);
    const labels = await palette(page).getByRole('option').allInnerTexts();
    expect(labels.findIndex((label) => label === reached)).toBeGreaterThanOrEqual(drawn);
    await expect(
      palette(page).getByRole('option', { name: reached!, exact: true }),
    ).toBeInViewport();
  });

  test('narrows the whole list to what is typed', async ({ page }) => {
    await actInFirstFrame(page, { type: 'switch' });
    await expect(palette(page).getByRole('option')).toHaveText(['Switch theme']);
    expect(await active(page)).toBe('Switch theme');
    await expect(palette(page).locator('[aria-live="polite"]')).toHaveText('1 command');
  });
});
