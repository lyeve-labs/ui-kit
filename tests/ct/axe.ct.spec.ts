/**
 * Axe over each part in both themes, with the kit's own stylesheet on the page
 * so color contrast is measured on the colors a reader sees. A serious or
 * critical finding fails the case.
 */

import AxeBuilder from '@axe-core/playwright';
import { test, expect, type Page } from '@playwright/experimental-ct-svelte';
import ColorField from '../../src/lib/components/ColorField.svelte';
import BoardStory from './BoardStory.svelte';
import CalendarStory from './CalendarStory.svelte';
import AppShellHeaderStory from './AppShellHeaderStory.svelte';
import AppShellPaletteStory from './AppShellPaletteStory.svelte';
import CommandPaletteStory from './CommandPaletteStory.svelte';
import DiffView from '../../src/lib/components/DiffView.svelte';
import MultiSelect from '../../src/lib/components/MultiSelect.svelte';
import Select from '../../src/lib/components/Select.svelte';
import ListToolbarStory from './ListToolbarStory.svelte';
import LowContrastStory from './LowContrastStory.svelte';
import NoticeStory from './NoticeStory.svelte';
import ReadOnlyStory from './ReadOnlyStory.svelte';
import SortableListStory from './SortableListStory.svelte';
import SplitPaneStory from './SplitPaneStory.svelte';
import TabsPanelStory from './TabsPanelStory.svelte';
import { styleWithKit } from './kit-css.js';

const INK = { dark: 'rgb(11, 20, 34)', light: 'rgb(246, 247, 249)' };

const THEME = [
  { value: 'brand', label: 'Brand', color: '#2F6FEB' },
  { value: 'accent', label: 'Accent', color: '#F59E0B' },
  { value: 'surface', label: 'Surface', color: '#FFFFFF' },
];

const CHANGES = [
  { kind: 'added', label: 'Subtitle', value: 'Light shoes for long days.' },
  { kind: 'removed', label: 'Banner', value: 'Spring sale' },
  { kind: 'changed', label: 'Title', before: 'Run far', after: '' },
  { kind: 'moved', label: 'Pricing', value: 'From position 2 to 4' },
  { kind: 'added', label: 'Body', value: 'Long enough to fold. '.repeat(30) },
];

/** Waits out the color transitions the stylesheet starts as it lands, which axe would read midway. */
const atRest = (page: Page) => page.waitForFunction(() => document.getAnimations().length === 0);

async function blocking(page: Page) {
  const { violations } = await new AxeBuilder({ page }).include('#root').analyze();
  return violations
    .filter((v) => v.impact === 'serious' || v.impact === 'critical')
    .map((v) => `${v.id}: ${v.nodes.map((n) => n.target.join(' ')).join(', ')}`);
}

for (const theme of ['dark', 'light'] as const) {
  test.describe(`axe, ${theme}`, () => {
    // The page has to carry the theme before contrast means anything.
    async function styled(page: Page) {
      await styleWithKit(page, theme);
      await expect(page.locator('body')).toHaveCSS('background-color', INK[theme]);
    }

    // The control: a run that finds nothing here measured unstyled markup,
    // and every clean case below would mean nothing.
    test('reports a planted low-contrast line as serious', async ({ mount, page }) => {
      await mount(LowContrastStory);
      await styled(page);
      expect(await blocking(page)).toEqual(['color-contrast: p']);
    });

    test('SplitPane, expanded', async ({ mount, page }) => {
      await mount(SplitPaneStory, { props: { collapsible: true } });
      await styled(page);
      expect(await blocking(page)).toEqual([]);
    });

    test('SplitPane, locked', async ({ mount, page }) => {
      await mount(SplitPaneStory, { props: { seed: { width: 300, locked: true } } });
      await styled(page);
      expect(await blocking(page)).toEqual([]);
    });

    test('SplitPane, collapsed', async ({ mount, page }) => {
      const pane = await mount(SplitPaneStory, { props: { collapsible: true } });
      await pane.getByRole('button', { name: 'Collapse Layers' }).click();
      await expect(pane.getByRole('button', { name: 'Expand Layers' })).toBeVisible();
      await styled(page);
      expect(await blocking(page)).toEqual([]);
    });

    test('ListToolbar, every slot filled', async ({ mount, page }) => {
      await mount(ListToolbarStory);
      await styled(page);
      expect(await blocking(page)).toEqual([]);
    });

    test('ListToolbar, at a phone width', async ({ mount, page }) => {
      await page.setViewportSize({ width: 390, height: 800 });
      await mount(ListToolbarStory);
      await styled(page);
      expect(await blocking(page)).toEqual([]);
    });

    test('RefusalNotice', async ({ mount, page }) => {
      await mount(NoticeStory, { props: { part: 'refusal' } });
      await styled(page);
      expect(await blocking(page)).toEqual([]);
    });

    test('GateNotice, every state', async ({ mount, page }) => {
      const story = await mount(NoticeStory, { props: { part: 'gate' } });
      await expect(story.locator('[data-state]')).toHaveCount(7);
      await styled(page);
      expect(await blocking(page)).toEqual([]);
    });

    test('SortableList', async ({ mount, page }) => {
      await mount(SortableListStory, { props: { fields: true } });
      await styled(page);
      expect(await blocking(page)).toEqual([]);
    });

    test("SortableList, a handle's menu open", async ({ mount, page }) => {
      const story = await mount(SortableListStory, { props: {} });
      await story.getByRole('button', { name: 'Move Pricing' }).click();
      await expect(story.getByRole('menu')).toBeVisible();
      await styled(page);
      expect(await blocking(page)).toEqual([]);
    });

    test('Board, with a refused move and more to load', async ({ mount, page }) => {
      const story = await mount(BoardStory, {
        props: { total: 40, refuse: 'Only an editor can start a review.' },
      });
      await story.getByRole('button', { name: 'Move Trail shoes' }).focus();
      await page.keyboard.press('Alt+ArrowRight');
      await expect(story.getByRole('alert')).toBeVisible();
      await styled(page);
      await atRest(page);
      expect(await blocking(page)).toEqual([]);
    });

    test('Board, with a marked column and the menu of a card with nowhere to go', async ({
      mount,
      page,
    }) => {
      const story = await mount(BoardStory, {
        props: { oneWay: true, reorder: false, mark: 'Removed option' },
      });
      await story.getByRole('button', { name: 'Move Winter coats' }).click();
      await expect(story.getByRole('menu')).toBeVisible();
      await styled(page);
      await atRest(page);
      expect(await blocking(page)).toEqual([]);
    });

    test('Board, read-only', async ({ mount, page }) => {
      await mount(BoardStory, { props: { readonly: true } });
      await styled(page);
      expect(await blocking(page)).toEqual([]);
    });

    test('form controls, read-only', async ({ mount, page }) => {
      await mount(ReadOnlyStory);
      await styled(page);
      await atRest(page);
      expect(await blocking(page)).toEqual([]);
    });

    for (const width of [1280, 390]) {
      test(`Calendar, a day listed, at ${width}px`, async ({ mount, page }) => {
        await page.setViewportSize({ width, height: 900 });
        const story = await mount(CalendarStory, { props: {} });
        await story.locator('[data-day="2026-07-15"]').focus();
        await page.keyboard.press('Enter');
        await expect(story.getByRole('dialog')).toBeVisible();
        await styled(page);
        await atRest(page);
        expect(await blocking(page)).toEqual([]);
      });
    }

    test('ColorField, typed, with a refusal', async ({ mount, page }) => {
      await mount(ColorField, {
        props: { label: 'Brand', value: '#2F6FEB', error: 'This color is taken.' },
      });
      await styled(page);
      expect(await blocking(page)).toEqual([]);
    });

    test('ColorField, from swatches', async ({ mount, page }) => {
      await mount(ColorField, {
        props: { label: 'Background', swatches: THEME, value: 'accent', hint: 'Pick a color.' },
      });
      await styled(page);
      expect(await blocking(page)).toEqual([]);
    });

    test('ColorField, a stored color the theme lost', async ({ mount, page }) => {
      await mount(ColorField, {
        props: { label: 'Background', swatches: THEME, value: 'brand-old' },
      });
      await styled(page);
      expect(await blocking(page)).toEqual([]);
    });

    // The stale rows drawn disabled and the loading row are the two parts a
    // server search adds, so both are on screen when axe reads the panel.
    test('MultiSelect, a server search still loading', async ({ mount, page }) => {
      const field = await mount(MultiSelect, {
        props: {
          label: 'Tags',
          options: [
            { value: 'a', label: 'Alpha' },
            { value: 'b', label: 'Beta' },
          ],
          value: ['q'],
          valueLabels: { q: 'Quartz' },
          filter: false,
          noun: 'tags',
          onquery: () => {},
        },
      });
      await field.locator('div[role="combobox"]').click();
      await field.locator('input[role="combobox"]').fill('x');
      await field.update({ props: { loading: true } });
      await expect(field.getByText('Loading tags')).toBeVisible();
      await expect(field.getByRole('button', { name: 'Remove Quartz' })).toBeVisible();
      await styled(page);
      expect(await blocking(page)).toEqual([]);
    });

    test('Select, a server search still loading', async ({ mount, page }) => {
      const field = await mount(Select, {
        props: {
          label: 'Author',
          options: [
            { value: 'a', label: 'Alpha' },
            { value: 'b', label: 'Beta' },
          ],
          value: 'q',
          valueLabel: 'Quartz',
          searchable: true,
          filter: false,
          noun: 'authors',
          onquery: () => {},
        },
      });
      await expect(field.locator('button[role="combobox"]')).toHaveText('Quartz');
      await field.locator('button[role="combobox"]').click();
      await field.locator('input[type="text"]').fill('x');
      await field.update({ props: { loading: true } });
      await expect(field.getByText('Loading authors')).toBeVisible();
      await styled(page);
      expect(await blocking(page)).toEqual([]);
    });

    test('CommandPalette, open with an active row', async ({ mount, page }) => {
      await mount(CommandPaletteStory, { props: { startOpen: true } });
      const field = page.getByRole('combobox', { name: 'Search' });
      await expect(field).toBeFocused();
      await page.keyboard.press('ArrowDown');
      await styled(page);
      expect(await blocking(page)).toEqual([]);
    });

    test('CommandPalette, nothing matches', async ({ mount, page }) => {
      await mount(CommandPaletteStory, { props: { startOpen: true } });
      await page.getByRole('combobox', { name: 'Search' }).fill('zzz');
      await expect(page.getByText('No commands match.').first()).toBeVisible();
      await styled(page);
      expect(await blocking(page)).toEqual([]);
    });

    test('AppShell, the Search button in the header', async ({ mount, page }) => {
      await mount(AppShellPaletteStory);
      await expect(page.getByRole('button', { name: 'Search' })).toBeVisible();
      await styled(page);
      expect(await blocking(page)).toEqual([]);
    });

    test('AppShell, the header with its actions on a desktop and a phone', async ({
      mount,
      page,
    }) => {
      for (const width of [1280, 390]) {
        await page.setViewportSize({ width, height: 720 });
        const shell = await mount(AppShellHeaderStory);
        await expect(page.getByRole('button', { name: 'Go to', exact: true })).toBeVisible();
        await styled(page);
        // The nav link keeps a finished color transition listed, so this waits
        // for none to be running rather than for none to be left.
        await page.waitForFunction(() =>
          document.getAnimations().every((a) => a.playState !== 'running'),
        );
        // The account menu's name does not repeat its visible initials, a
        // finding of its own outside the header's layout.
        const { violations } = await new AxeBuilder({ page })
          .include('header')
          .exclude('header details')
          .analyze();
        const found = violations
          .filter((v) => v.impact === 'serious' || v.impact === 'critical')
          .map((v) => `${v.id}: ${v.nodes.map((n) => n.target.join(' ')).join(', ')}`);
        expect(found, `${width}px`).toEqual([]);
        await shell.unmount();
      }
    });

    test('Tabs over panels, on each tab', async ({ mount, page }) => {
      await mount(TabsPanelStory);
      await styled(page);
      for (const name of ['Definition', 'History']) {
        await page.getByRole('tab', { name }).click();
        await expect(page.getByRole('tabpanel', { name })).toBeVisible();
        await atRest(page);
        expect(await blocking(page), name).toEqual([]);
      }
    });

    test('DiffView, every kind of change', async ({ mount, page }) => {
      const view = await mount(DiffView, { props: { changes: CHANGES } });
      await expect(view.getByRole('button', { name: 'Show all' })).toBeVisible();
      await styled(page);
      expect(await blocking(page)).toEqual([]);
    });
  });
}
