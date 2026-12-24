/**
 * The header's palette trigger at each width, beside the actions a console
 * puts there. From lg it is drawn as a quiet search field, between sm and lg
 * as a ghost button with its word, and below sm as the icon alone. The row
 * never wraps, the section name truncates, and the trigger keeps its width
 * when a Mac swaps Cmd in for Ctrl.
 */
import { test, expect, type Page } from '@playwright/experimental-ct-svelte';
import { fileURLToPath } from 'node:url';
import AppShellHeaderStory from './AppShellHeaderStory.svelte';
import { styleWithKit } from './kit-css.js';

const SOURCES = [
  '../../src/lib/components/AppShell.svelte',
  '../../src/lib/components/AccountMenu.svelte',
  '../../src/lib/components/Badge.svelte',
  '../../src/lib/components/Button.svelte',
  '../../src/lib/components/SidebarNav.svelte',
  '../../src/lib/components/ThemeToggle.svelte',
  '../../src/lib/internal/layout.ts',
  './AppShellHeaderStory.svelte',
].map((path) => fileURLToPath(new URL(path, import.meta.url)));

async function onPlatform(page: Page, platform: string) {
  await page.evaluate((value) => {
    Object.defineProperty(navigator, 'platform', { get: () => value, configurable: true });
    Object.defineProperty(navigator, 'userAgentData', {
      get: () => ({ platform: value }),
      configurable: true,
    });
  }, platform);
}

/** A token's color as the browser computes it, to compare with a computed style. */
const token = (page: Page, name: string) =>
  page.evaluate((n) => {
    const probe = document.createElement('i');
    probe.style.color = `var(${n})`;
    document.body.append(probe);
    const color = getComputedStyle(probe).color;
    probe.remove();
    return color;
  }, name);

/** Where the header's parts sit, so a failure says which one moved. */
const header = (page: Page) =>
  page.getByRole('banner').evaluate((bar) => {
    // The row holds the section and the actions. The box after it is the
    // scroll bar's gutter.
    const actions = bar.firstElementChild!.lastElementChild as HTMLElement;
    const section = bar.querySelector<HTMLElement>('span.truncate')!;
    const centers = [...actions.children]
      .map((el) => el.getBoundingClientRect())
      .filter((r) => r.width > 0)
      .map((r) => Math.round(r.top + r.height / 2));
    const root = document.documentElement;
    return {
      height: bar.getBoundingClientRect().height,
      rows: new Set(centers).size,
      sectionEnd: section.getBoundingClientRect().right,
      actionsStart: actions.getBoundingClientRect().left,
      overflow: root.scrollWidth - root.clientWidth,
    };
  });

const WIDTHS = [
  { width: 1280, look: 'field' },
  { width: 1024, look: 'field' },
  { width: 768, look: 'ghost' },
  { width: 390, look: 'icon' },
] as const;

for (const theme of ['dark', 'light'] as const) {
  for (const { width, look } of WIDTHS) {
    test(`draws the trigger as a ${look} at ${width}px in ${theme} and fits the row`, async ({
      mount,
      page,
    }) => {
      await page.setViewportSize({ width, height: 720 });
      await mount(AppShellHeaderStory);
      await styleWithKit(page, theme, SOURCES);
      const trigger = page.getByRole('button', { name: 'Go to', exact: true });
      await expect(trigger).toHaveAttribute('aria-keyshortcuts', 'Control+K');
      await expect(trigger).toHaveAttribute('aria-haspopup', 'dialog');
      await expect(trigger).toHaveAttribute('data-palette-trigger', '');

      const word = trigger.getByText('Go to', { exact: true });
      const chip = trigger.locator('kbd');
      const style = await trigger.evaluate((el) => {
        const s = getComputedStyle(el);
        return { border: s.borderTopColor, bg: s.backgroundColor, height: el.offsetHeight };
      });
      if (look === 'field') {
        expect(style.border).toBe(await token(page, '--color-line'));
        expect(style.bg).toBe(await token(page, '--color-surface'));
        expect(style.height).toBe(32);
        await expect(word).toBeVisible();
        await expect(word).toHaveCSS('color', await token(page, '--color-faint'));
        await expect(chip).toBeVisible();
      } else {
        expect(style.border).toBe('rgba(0, 0, 0, 0)');
        // Below sm the word is kept for a screen reader in a 1px box.
        const shown = (await word.boundingBox())!.width > 1;
        expect(shown).toBe(look === 'ghost');
        await expect(chip).toBeVisible({ visible: look === 'ghost' });
      }
      if (look !== 'icon') await expect(chip).toHaveText(/Ctrl K/);

      const bar = await header(page);
      expect(bar.height).toBe(56);
      expect(bar.rows).toBe(1);
      expect(bar.sectionEnd).toBeLessThanOrEqual(bar.actionsStart);
      expect(bar.overflow).toBe(0);
    });
  }
}

test('turns the field border and word one step stronger under the pointer', async ({
  mount,
  page,
}) => {
  await page.setViewportSize({ width: 1280, height: 720 });
  await mount(AppShellHeaderStory);
  await styleWithKit(page, 'dark', SOURCES);
  const trigger = page.getByRole('button', { name: 'Go to', exact: true });
  await expect(trigger).toHaveCSS('transition-property', /^color, background-color, border-color/);
  await trigger.hover();
  await expect(trigger).toHaveCSS('border-top-color', await token(page, '--color-line-strong'));
  await expect(trigger).toHaveCSS('background-color', await token(page, '--color-surface'));
  await expect(trigger.getByText('Go to', { exact: true })).toHaveCSS(
    'color',
    await token(page, '--color-muted'),
  );
});

for (const { width } of WIDTHS) {
  test(`keeps the trigger one width at ${width}px when a Mac swaps Cmd in`, async ({
    mount,
    page,
  }) => {
    await page.setViewportSize({ width, height: 720 });
    const widths: number[] = [];
    for (const platform of ['Linux x86_64', 'MacIntel']) {
      await onPlatform(page, platform);
      const shell = await mount(AppShellHeaderStory);
      await styleWithKit(page, 'dark', SOURCES);
      const trigger = page.getByRole('button', { name: 'Go to', exact: true });
      await expect(trigger).toHaveAttribute(
        'aria-keyshortcuts',
        platform === 'MacIntel' ? 'Meta+K' : 'Control+K',
      );
      widths.push((await trigger.boundingBox())!.width);
      await shell.unmount();
    }
    test.info().annotations.push({ type: 'width', description: `${width}: ${widths.join(' ')}` });
    expect(widths[1]).toBe(widths[0]);
  });
}
