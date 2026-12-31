import { fireEvent, render } from '@testing-library/svelte';
import DialogContainer from './DialogContainer.svelte';
import { confirm, dismissAllDialogs } from './dialog-manager.svelte';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { DialogEntry } from './types.js';
import ConfirmDialog from './ConfirmDialog.svelte';

function makeEntry(overrides: Partial<DialogEntry<boolean>> = {}): DialogEntry<boolean> {
  return {
    id: 'confirm-test',
    options: { id: 'confirm-test' },
    resolve: vi.fn(),
    reject: vi.fn(),
    depth: 0,
    meta: {},
    ...overrides,
  };
}

describe('ConfirmDialog', () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it('renders a warning icon', () => {
    const entry = makeEntry();
    const { container } = render(ConfirmDialog, { props: { entry } });
    expect(container.querySelector('svg')).toBeTruthy();
  });

  it('renders the confirm title from meta', () => {
    const entry = makeEntry({ meta: { confirmTitle: 'Delete Item?' } });
    const { getByText } = render(ConfirmDialog, { props: { entry } });
    expect(getByText('Delete Item?')).toBeTruthy();
  });

  it('falls back to "Confirm" as title text when no title in meta', () => {
    const entry = makeEntry();
    const { container } = render(ConfirmDialog, { props: { entry } });
    // The title <p> uses a specific class. Check it directly
    const titleEl = container.querySelector('p.text-sm.text-fg');
    expect(titleEl).toBeTruthy();
    expect(titleEl?.textContent).toBe('Confirm');
  });

  it('renders the confirm message when provided in meta', () => {
    const entry = makeEntry({ meta: { confirmTitle: 'T', confirmMessage: 'Are you sure?' } });
    const { getByText } = render(ConfirmDialog, { props: { entry } });
    expect(getByText('Are you sure?')).toBeTruthy();
  });

  it('does not add a message paragraph when confirmMessage is empty', () => {
    const entry = makeEntry({ meta: { confirmTitle: 'T', confirmMessage: '' } });
    const { container } = render(ConfirmDialog, { props: { entry } });
    // Only the title <p> should exist. No message <p>
    const paragraphs = container.querySelectorAll('p');
    expect(paragraphs.length).toBe(1);
  });

  it('renders a Cancel button', () => {
    const entry = makeEntry();
    const { getByText } = render(ConfirmDialog, { props: { entry } });
    expect(getByText('Cancel')).toBeTruthy();
  });

  it('renders a Confirm button with danger variant', () => {
    const entry = makeEntry();
    const { container } = render(ConfirmDialog, { props: { entry } });
    // The confirm button should have a danger background class
    const buttons = container.querySelectorAll('button');
    const confirmBtn = Array.from(buttons).find((b) => b.textContent?.includes('Confirm'));
    expect(confirmBtn).toBeTruthy();
    expect((confirmBtn as HTMLElement).className).toContain('bg-danger');
  });

  it('draws no danger and no warning when nothing is lost', () => {
    const entry = makeEntry({ meta: { confirmTitle: 'Restore?', confirmTone: 'primary' } });
    const { container, getByRole } = render(ConfirmDialog, { props: { entry } });
    expect(getByRole('button', { name: 'Confirm' }).className).toContain('bg-brand');
    expect(container.innerHTML).not.toMatch(/\b(?:bg|text)-(?:danger|warn)\b/);
    expect(container.querySelector('.lucide-info')).toBeTruthy();
    expect(container.querySelector('.lucide-triangle-alert')).toBeNull();
  });

  it('sets an identifier apart from the sentence, in monospace', () => {
    const entry = makeEntry({
      meta: { confirmTitle: 'T', confirmMessage: 'Gone for good.', confirmDetail: 'abc-123' },
    });
    const { getByText } = render(ConfirmDialog, { props: { entry } });
    expect(getByText('Gone for good.').textContent).not.toContain('abc-123');
    expect(getByText('abc-123').className).toContain('font-mono');
  });

  it('asks for focus on Cancel, never on the danger button', () => {
    const entry = makeEntry({ meta: { confirmTitle: 'T' } });
    const { container } = render(ConfirmDialog, { props: { entry } });
    const marked = container.querySelector('[data-initial-focus]');
    expect(marked?.textContent?.trim()).toBe('Cancel');
  });

  it('uses custom button labels from meta', () => {
    const entry = makeEntry({
      meta: { confirmTitle: 'T', confirmLabel: 'Yes', cancelLabel: 'No' },
    });
    const { getByText } = render(ConfirmDialog, { props: { entry } });
    expect(getByText('Yes')).toBeTruthy();
    expect(getByText('No')).toBeTruthy();
  });

  describe('through the real stack', () => {
    afterEach(() => dismissAllDialogs());

    it('resolves true when the reader confirms and false when they cancel', async () => {
      const { getByRole } = render(DialogContainer);

      const accepted = confirm('Delete webhook?', 'This cannot be undone.', {
        confirmLabel: 'Delete',
      });
      await Promise.resolve();
      await fireEvent.click(getByRole('button', { name: 'Delete' }));
      await expect(accepted).resolves.toBe(true);

      const declined = confirm('Delete webhook?');
      await Promise.resolve();
      await fireEvent.click(getByRole('button', { name: 'Cancel' }));
      await expect(declined).resolves.toBe(false);
    });

    it('asks in the tone its caller names', async () => {
      const { getByRole } = render(DialogContainer);
      const answer = confirm('Restore this version?', 'Nothing is lost.', {
        confirmLabel: 'Restore',
        tone: 'primary',
      });
      await Promise.resolve();
      const button = getByRole('button', { name: 'Restore' });
      expect(button.className).not.toContain('bg-danger');
      await fireEvent.click(button);
      await expect(answer).resolves.toBe(true);
    });
  });
});
