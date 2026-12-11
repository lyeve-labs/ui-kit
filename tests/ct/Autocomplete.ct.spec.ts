/**
 * Autocomplete component test: browser-rendered interaction + accessibility.
 *
 * Playwright Component Testing exercises real browser behavior that jsdom cannot:
 * focus management, keyboard navigation, ARIA attribute correctness, and
 * visual rendering.
 */

import { test, expect, type Locator, type Page } from '@playwright/experimental-ct-svelte';
import Autocomplete from '../../src/lib/components/Autocomplete.svelte';
import { styleWithKit } from './kit-css.js';

// A disabled row takes no pointer events, so a real press lands on whatever
// sits behind it. Playwright's own click would wait for the row to take one.
async function pressBehind(page: Page, row: Locator) {
  const b = await row.boundingBox();
  if (b === null) throw new Error('row not rendered');
  await page.mouse.click(b.x + b.width / 2, b.y + b.height / 2);
}

test.describe('Autocomplete', () => {
  test('renders with options and empty value', async ({ mount }) => {
    const component = await mount(Autocomplete, {
      props: { options: [{ label: 'Item 1', value: '1' }], value: '' },
    });
    await expect(component).toBeVisible();
    await expect(component.locator('input[role="combobox"]')).toBeVisible();
  });

  test('click opens dropdown and selects option', async ({ mount }) => {
    let selected = '';
    const component = await mount(Autocomplete, {
      props: {
        options: [
          { label: 'Alpha', value: 'a' },
          { label: 'Beta', value: 'b' },
        ],
        value: '',
        onchange: (v: string) => {
          selected = v;
        },
      },
    });
    await component.locator('input[role="combobox"]').click();
    await expect(component.locator('[role="listbox"]')).toBeVisible();
    await component.locator('[role="option"]').first().click();
    await expect(component.locator('[role="listbox"]')).not.toBeVisible();
    expect(selected).toBe('a');
  });

  test('keyboard navigation selects option', async ({ mount, page }) => {
    let selected = '';
    await mount(Autocomplete, {
      props: {
        options: [
          { label: 'Alpha', value: 'a' },
          { label: 'Beta', value: 'b' },
        ],
        value: '',
        onchange: (v: string) => {
          selected = v;
        },
      },
    });
    await page.keyboard.press('Tab');
    await expect(page.locator('[role="listbox"]')).toBeVisible();
    // Focus opens the list on the first row, so one ArrowDown rests on the second.
    await page.keyboard.press('ArrowDown');
    await page.keyboard.press('Enter');
    expect(selected).toBe('b');
  });

  test('reports the typed text and chooses a result the host sent back', async ({
    mount,
    page,
  }) => {
    const queries: string[] = [];
    let selected = '';
    const component = await mount(Autocomplete, {
      props: {
        options: [{ label: 'Alpha', value: 'a' }],
        value: '',
        filter: false,
        onquery: (q: string) => {
          queries.push(q);
        },
        onchange: (v: string) => {
          selected = v;
        },
      },
    });
    await component.locator('input[role="combobox"]').pressSequentially('xe');
    expect(queries).toEqual(['x', 'xe']);
    await component.update({ props: { loading: true, options: [] } });
    await expect(component.locator('[role="listbox"]')).toHaveAttribute('aria-busy', 'true');
    await expect(component.getByText('Loading results')).toBeVisible();
    await component.update({
      props: { loading: false, options: [{ label: 'Xenon', value: 'x' }] },
    });
    // The first result is active once it arrives, so Enter alone takes it.
    await page.keyboard.press('Enter');
    expect(selected).toBe('x');
    await expect(component.locator('input[role="combobox"]')).toHaveValue('Xenon');
  });

  test('a press on a row while the search loads keeps the list and the query', async ({
    mount,
    page,
  }) => {
    let chosen = '';
    const component = await mount(Autocomplete, {
      props: {
        options: [
          { label: 'Alpha', value: 'a' },
          { label: 'Beta', value: 'b' },
        ],
        filter: false,
        onquery: () => {},
        onchange: (v: string) => {
          chosen = v;
        },
      },
    });
    const input = component.locator('input[role="combobox"]');
    await input.click();
    await input.pressSequentially('xe');
    await component.update({ props: { loading: true } });
    await styleWithKit(page, 'dark');
    await pressBehind(page, component.getByRole('option', { name: 'Beta' }));
    await expect(input).toHaveAttribute('aria-expanded', 'true');
    await expect(input).toBeFocused();
    await expect(input).toHaveValue('xe');
    expect(chosen).toBe('');
  });

  test('a press on a disabled row keeps the list and the query', async ({ mount, page }) => {
    let chosen = '';
    const component = await mount(Autocomplete, {
      props: {
        options: [
          { label: 'Alpha', value: 'a' },
          { label: 'Gamma', value: 'g', disabled: true },
        ],
        onchange: (v: string) => {
          chosen = v;
        },
      },
    });
    const input = component.locator('input[role="combobox"]');
    await input.click();
    await input.pressSequentially('a');
    await styleWithKit(page, 'dark');
    await pressBehind(page, component.getByRole('option', { name: 'Gamma' }));
    await expect(input).toHaveAttribute('aria-expanded', 'true');
    await expect(input).toBeFocused();
    await expect(input).toHaveValue('a');
    expect(chosen).toBe('');
  });
});
