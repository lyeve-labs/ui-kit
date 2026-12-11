/**
 * MultiSelect against a host that searches on the server, in a real browser:
 * the typed query reaches the host, the loading row waits on a real timer,
 * and a picked result keeps its chip once the host restores its first page.
 */

import { test, expect } from '@playwright/experimental-ct-svelte';
import MultiSelect from '../../src/lib/components/MultiSelect.svelte';
import { pressBehind } from './keys.js';
import { styleWithKit } from './kit-css.js';

test.describe('MultiSelect', () => {
  test('reports the typed text and picks a result the host sent back', async ({ mount, page }) => {
    const queries: string[] = [];
    let chosen: string[] = [];
    const component = await mount(MultiSelect, {
      props: {
        label: 'Tags',
        options: [{ label: 'Alpha', value: 'a' }],
        filter: false,
        onquery: (q: string) => {
          queries.push(q);
        },
        onchange: (v: string[]) => {
          chosen = v;
        },
      },
    });
    await component.locator('div[role="combobox"]').click();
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
    expect(chosen).toEqual(['x']);
    await page.keyboard.press('Escape');
    expect(queries).toEqual(['x', 'xe', '']);
    await component.update({ props: { options: [{ label: 'Alpha', value: 'a' }] } });
    await expect(component.getByRole('button', { name: 'Remove Xenon' })).toBeVisible();
  });

  test('a press on a row while the search loads keeps the list and the query', async ({
    mount,
    page,
  }) => {
    let chosen: string[] = [];
    const component = await mount(MultiSelect, {
      props: {
        label: 'Tags',
        options: [
          { label: 'Alpha', value: 'a' },
          { label: 'Beta', value: 'b' },
        ],
        filter: false,
        onquery: () => {},
        onchange: (v: string[]) => {
          chosen = v;
        },
      },
    });
    await component.locator('div[role="combobox"]').click();
    const search = component.locator('input[role="combobox"]');
    await search.pressSequentially('xe');
    await component.update({ props: { loading: true } });
    await styleWithKit(page, 'dark');
    await pressBehind(page, component.getByRole('option', { name: 'Beta' }));
    await expect(component.locator('div[role="combobox"]')).toHaveAttribute(
      'aria-expanded',
      'true',
    );
    await expect(search).toBeFocused();
    await expect(search).toHaveValue('xe');
    expect(chosen).toEqual([]);
    await expect(component.getByRole('button', { name: 'Remove Beta' })).toHaveCount(0);
  });

  test('a press on a disabled row keeps the list and the query', async ({ mount, page }) => {
    let chosen: string[] = [];
    const component = await mount(MultiSelect, {
      props: {
        label: 'Tags',
        options: [
          { label: 'Alpha', value: 'a' },
          { label: 'Gamma', value: 'g', disabled: true },
        ],
        searchable: true,
        onchange: (v: string[]) => {
          chosen = v;
        },
      },
    });
    await component.locator('div[role="combobox"]').click();
    const search = component.locator('input[role="combobox"]');
    await search.pressSequentially('a');
    await styleWithKit(page, 'dark');
    await pressBehind(page, component.getByRole('option', { name: 'Gamma' }));
    await expect(component.locator('div[role="combobox"]')).toHaveAttribute(
      'aria-expanded',
      'true',
    );
    await expect(search).toBeFocused();
    await expect(search).toHaveValue('a');
    expect(chosen).toEqual([]);
    await expect(component.getByRole('button', { name: 'Remove Gamma' })).toHaveCount(0);
  });
});
