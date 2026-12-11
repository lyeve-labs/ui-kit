/**
 * MultiSelect against a host that searches on the server, in a real browser:
 * the typed query reaches the host, the loading row waits on a real timer,
 * and a picked result keeps its chip once the host restores its first page.
 */

import { test, expect } from '@playwright/experimental-ct-svelte';
import MultiSelect from '../../src/lib/components/MultiSelect.svelte';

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
});
