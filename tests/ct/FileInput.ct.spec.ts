import { test, expect } from '@playwright/experimental-ct-svelte';
import type { Locator, Page } from '@playwright/test';
import FileInput from '../../src/lib/components/FileInput.svelte';
import FileInputFormStory from './FileInputFormStory.svelte';

test.describe('FileInput', () => {
  test('renders file input element', async ({ mount }) => {
    const c = await mount(FileInput, { props: { accept: '.pdf,.png' } });
    await expect(c).toBeVisible();
    const input = c.locator('input[type="file"]');
    await expect(input).toBeVisible();
  });

  test('shows accepted formats', async ({ mount }) => {
    const c = await mount(FileInput, { props: { accept: '.pdf,.jpg' } });
    await expect(c).toBeVisible();
  });
});

/** Drops files built in the page onto the drop target, as a drag from the desktop would. */
async function drop(
  page: Page,
  target: Locator,
  files: { name: string; type: string }[],
): Promise<void> {
  const dataTransfer = await page.evaluateHandle((list) => {
    const dt = new DataTransfer();
    for (const f of list) dt.items.add(new File(['{}'], f.name, { type: f.type }));
    return dt;
  }, files);
  await target.dispatchEvent('drop', { dataTransfer });
}

/**
 * The names of the files a native post of the form would send under the
 * field's name. An empty file input posts one nameless entry, which is
 * no file.
 */
function posted(page: Page): Promise<string[]> {
  return page.locator('form').evaluate((form: HTMLFormElement) =>
    new FormData(form)
      .getAll('upload')
      .map((v) => (v as File).name)
      .filter(Boolean),
  );
}

const JSON_FILE = { name: 'flow.json', type: 'application/json' };
const PNG_FILE = { name: 'logo.png', type: 'image/png' };

test.describe('FileInput drop', () => {
  test('puts a dropped file on the input, so a native post carries it', async ({ mount, page }) => {
    const c = await mount(FileInputFormStory, { props: {} });
    await drop(page, c.locator('label').last(), [JSON_FILE]);
    expect(await posted(page)).toEqual(['flow.json']);
    await expect(c.getByText('flow.json')).toBeVisible();
  });

  test('keeps only the types the field accepts, as the picker does', async ({ mount, page }) => {
    const c = await mount(FileInputFormStory, { props: { accept: '.json', multiple: true } });
    await drop(page, c.locator('label').last(), [JSON_FILE, PNG_FILE]);
    expect(await posted(page)).toEqual(['flow.json']);
  });

  test('takes one file on a field that takes one', async ({ mount, page }) => {
    const c = await mount(FileInputFormStory, { props: {} });
    await drop(page, c.locator('label').last(), [JSON_FILE, { ...JSON_FILE, name: 'other.json' }]);
    expect(await posted(page)).toEqual(['flow.json']);
  });

  test('leaves the choice alone when nothing dropped is accepted', async ({ mount, page }) => {
    const c = await mount(FileInputFormStory, { props: { accept: '.json' } });
    const target = c.locator('label').last();
    await drop(page, target, [JSON_FILE]);
    await drop(page, target, [PNG_FILE]);
    expect(await posted(page)).toEqual(['flow.json']);
  });

  test('says which dropped files it left out, and keeps the earlier choice', async ({
    mount,
    page,
  }) => {
    const c = await mount(FileInputFormStory, { props: { accept: '.json' } });
    const target = c.locator('label').last();
    await drop(page, target, [JSON_FILE]);
    await drop(page, target, [PNG_FILE]);
    await expect(c.getByText('logo.png was not added. This field accepts JSON.')).toBeVisible();
    await expect(c.locator('input[type="file"]')).toHaveAttribute('aria-invalid', 'true');
    await expect(c.getByText('flow.json')).toBeVisible();
    await drop(page, target, [{ ...JSON_FILE, name: 'other.json' }]);
    await expect(c.getByText('logo.png was not added. This field accepts JSON.')).toHaveCount(0);
    expect(await posted(page)).toEqual(['other.json']);
  });

  test('names what it left out of a drop that kept some files', async ({ mount, page }) => {
    const c = await mount(FileInputFormStory, { props: { accept: '.json', multiple: true } });
    await drop(page, c.locator('label').last(), [JSON_FILE, PNG_FILE]);
    await expect(c.getByText('logo.png was not added. This field accepts JSON.')).toBeVisible();
    expect(await posted(page)).toEqual(['flow.json']);
  });

  test('clears the choice from the keyboard', async ({ mount, page }) => {
    const c = await mount(FileInputFormStory, { props: {} });
    await drop(page, c.locator('label').last(), [JSON_FILE]);
    await page.keyboard.press('Tab');
    await page.keyboard.press('Tab');
    await expect(c.getByRole('button', { name: 'Remove flow.json' })).toBeFocused();
    await page.keyboard.press('Enter');
    expect(await posted(page)).toEqual([]);
    await expect(c.getByText('flow.json')).toHaveCount(0);
  });

  test('clears the shown choice when its form resets', async ({ mount, page }) => {
    const c = await mount(FileInputFormStory, { props: {} });
    await drop(page, c.locator('label').last(), [JSON_FILE]);
    await page.locator('form').evaluate((form: HTMLFormElement) => form.reset());
    await expect(c.getByText('flow.json')).toHaveCount(0);
  });
});
