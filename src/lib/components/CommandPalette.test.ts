import { fireEvent, render } from '@testing-library/svelte';
import { tick } from 'svelte';
import { afterEach, describe, expect, it, vi } from 'vitest';
import CommandPalette, { ANNOUNCE_SETTLE_MS, type PaletteCommand } from './CommandPalette.svelte';

const commands: PaletteCommand[] = [
  { id: 'users', label: 'Users', href: '#users' },
  { id: 'roles', label: 'User roles', href: '#roles' },
  { id: 'webhooks', label: 'Webhooks', href: '#webhooks' },
];

async function typeAndSettle(field: HTMLElement, value: string) {
  await fireEvent.input(field, { target: { value } });
  vi.advanceTimersByTime(ANNOUNCE_SETTLE_MS);
  await tick();
}

describe('CommandPalette names what its rows are', () => {
  afterEach(() => {
    vi.useRealTimers();
  });

  it('says commands unless told otherwise', async () => {
    vi.useFakeTimers();
    const { getByRole, getByText, container } = render(CommandPalette, {
      props: { open: true, commands },
    });
    const live = container.ownerDocument.querySelector('[aria-live="polite"]')!;
    const field = getByRole('combobox');
    await typeAndSettle(field, 'zzz');
    expect(getByText('No commands match.', { selector: 'p' })).toBeTruthy();
    expect(live.textContent).toBe('No commands match.');
    await typeAndSettle(field, 'webh');
    expect(live.textContent).toBe('1 command');
    await typeAndSettle(field, 'user');
    expect(live.textContent).toBe('2 commands');
  });

  it('uses the noun the app gives, in the singular and the plural', async () => {
    vi.useFakeTimers();
    const { getByRole, getByText, container } = render(CommandPalette, {
      props: { open: true, commands, noun: { one: 'page', other: 'pages' } },
    });
    const live = container.ownerDocument.querySelector('[aria-live="polite"]')!;
    const field = getByRole('combobox');
    await typeAndSettle(field, 'zzz');
    expect(getByText('No pages match.', { selector: 'p' })).toBeTruthy();
    expect(live.textContent).toBe('No pages match.');
    await typeAndSettle(field, 'webh');
    expect(live.textContent).toBe('1 page');
    await typeAndSettle(field, 'user');
    expect(live.textContent).toBe('2 pages');
  });
});
