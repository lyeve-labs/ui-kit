/**
 * Select component test: browser-rendered interaction.
 *
 * Playwright Component Testing exercises real browser behavior that jsdom
 * cannot: the panel opening, a pick by pointer, and keyboard navigation.
 */

import { test, expect, type Locator, type Page } from '@playwright/experimental-ct-svelte';
import Select from '../../src/lib/components/Select.svelte';
import { styleWithKit } from './kit-css.js';

// A disabled row takes no pointer events, so a real press lands on whatever
// sits behind it. Playwright's own click would wait for the row to take one.
async function pressBehind(page: Page, row: Locator) {
  const b = await row.boundingBox();
  if (b === null) throw new Error('row not rendered');
  await page.mouse.click(b.x + b.width / 2, b.y + b.height / 2);
}

const options = [
  { value: '1', label: 'Alpha' },
  { value: '2', label: 'Beta' },
];

test.describe('Select', () => {
  test('opens the kit panel, never a native list', async ({ mount }) => {
    const component = await mount(Select, { props: { options, placeholder: 'Choose' } });
    await expect(component).toContainText('Choose');
    await component.getByRole('combobox').click();
    await expect(component.getByRole('option', { name: 'Alpha' })).toBeVisible();
    await expect(component.locator('select')).toHaveCount(0);
  });

  test('a pick fires onvaluechange and fills the hidden input', async ({ mount }) => {
    let selected = '';
    const component = await mount(Select, {
      props: { name: 'plan', options, onvaluechange: (v: string) => (selected = v) },
    });
    await component.getByRole('combobox').click();
    await component.getByRole('option', { name: 'Beta' }).click();
    await expect.poll(() => selected).toBe('2');
    await expect(component.locator('input[name="plan"]')).toHaveValue('2');
  });

  test('keyboard arrow and enter selects value', async ({ mount, page }) => {
    let selected = '';
    const component = await mount(Select, {
      props: { options, onvaluechange: (v: string) => (selected = v) },
    });
    await component.getByRole('combobox').focus();
    await page.keyboard.press('ArrowDown');
    await page.keyboard.press('Enter');
    await expect.poll(() => selected).not.toBe('');
  });

  test('reports the typed text and chooses a result the host sent back', async ({
    mount,
    page,
  }) => {
    const queries: string[] = [];
    let selected = '';
    const component = await mount(Select, {
      props: {
        options,
        searchable: true,
        filter: false,
        onquery: (q: string) => {
          queries.push(q);
        },
        onvaluechange: (v: string) => {
          selected = v;
        },
      },
    });
    await component.getByRole('combobox').click();
    await component.locator('input[type="text"]').pressSequentially('xe');
    expect(queries).toEqual(['x', 'xe']);
    await component.update({ props: { loading: true, options: [] } });
    await expect(component.locator('[role="listbox"]')).toHaveAttribute('aria-busy', 'true');
    await expect(component.getByText('Loading results')).toBeVisible();
    await component.update({
      props: { loading: false, options: [{ label: 'Xenon', value: 'x' }] },
    });
    // The first result is active once it arrives, so Enter alone takes it.
    await page.keyboard.press('Enter');
    await expect.poll(() => selected).toBe('x');
    await expect(component.locator('button[role="combobox"]')).toHaveText('Xenon');
  });

  test('a press on a row while the search loads keeps the list and the query', async ({
    mount,
    page,
  }) => {
    let selected = '';
    const component = await mount(Select, {
      props: {
        options,
        searchable: true,
        filter: false,
        onquery: () => {},
        onvaluechange: (v: string) => {
          selected = v;
        },
      },
    });
    await component.getByRole('combobox').click();
    const search = component.locator('input[type="text"]');
    await search.pressSequentially('xe');
    await component.update({ props: { loading: true } });
    await styleWithKit(page, 'dark');
    await pressBehind(page, component.getByRole('option', { name: 'Beta' }));
    await expect(component.locator('button[role="combobox"]')).toHaveAttribute(
      'aria-expanded',
      'true',
    );
    await expect(search).toBeFocused();
    await expect(search).toHaveValue('xe');
    expect(selected).toBe('');
  });

  test('a press on a disabled row keeps the list and the query', async ({ mount, page }) => {
    let selected = '';
    const component = await mount(Select, {
      props: {
        options: [...options, { value: '3', label: 'Gamma', disabled: true }],
        searchable: true,
        onvaluechange: (v: string) => {
          selected = v;
        },
      },
    });
    await component.getByRole('combobox').click();
    const search = component.locator('input[type="text"]');
    await search.pressSequentially('a');
    await styleWithKit(page, 'dark');
    await pressBehind(page, component.getByRole('option', { name: 'Gamma' }));
    await expect(component.locator('button[role="combobox"]')).toHaveAttribute(
      'aria-expanded',
      'true',
    );
    await expect(search).toBeFocused();
    await expect(search).toHaveValue('a');
    expect(selected).toBe('');
  });
});
