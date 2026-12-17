import { render } from '@testing-library/svelte';
import { flushSync } from 'svelte';
import { describe, expect, it, vi, afterEach } from 'vitest';
import DialogContainer from './DialogContainer.svelte';
import {
  openDialog,
  closeDialog,
  dismissAllDialogs,
  getDialogStack,
} from './dialog-manager.svelte';

describe('DialogContainer', () => {
  afterEach(() => {
    dismissAllDialogs();
  });

  it('renders nothing visible when the stack is empty', () => {
    const { container } = render(DialogContainer);
    // Svelte emits a comment node for empty #each blocks
    expect(container.querySelector('[role="dialog"]')).toBeNull();
  });

  it('renders a dialog when one is pushed onto the stack', () => {
    openDialog({ id: 'dc1', title: 'Test Dialog' });
    const { container } = render(DialogContainer);
    expect(container.querySelector('[role="dialog"]')).toBeTruthy();
    expect(container.querySelector('h2')?.textContent).toBe('Test Dialog');
    closeDialog(undefined, 'dc1');
  });

  it('renders multiple stacked dialogs', () => {
    // openDialog rejects with an AbortError when the dialog is dismissed.
    // Swallow those expected rejections so they don't surface as unhandled.
    openDialog({ id: 'bottom', title: 'Bottom' }).catch(() => {});
    openDialog({ id: 'top', title: 'Top' }).catch(() => {});
    const { container } = render(DialogContainer);
    const dialogs = container.querySelectorAll('[role="dialog"]');
    // Both should be present. The topmost renders last
    expect(dialogs.length).toBe(2);
    dismissAllDialogs();
  });
});

describe('two mounted DialogContainers', () => {
  afterEach(() => {
    dismissAllDialogs();
  });

  // A layout and a nested layout can each mount one. Both drew the whole
  // stack, so every confirm showed twice, with two focus traps.
  it('draw each dialog once, from the first one mounted', () => {
    const first = render(DialogContainer);
    const second = render(DialogContainer);
    openDialog({ id: 'once', title: 'Once' }).catch(() => {});
    flushSync();
    expect(document.querySelectorAll('[role="dialog"]')).toHaveLength(1);
    expect(first.container.querySelector('[role="dialog"]')).toBeTruthy();
    expect(second.container.querySelector('[role="dialog"]')).toBeNull();
  });

  it('hand the stack to the next one when the first unmounts', () => {
    const first = render(DialogContainer);
    const second = render(DialogContainer);
    openDialog({ id: 'handed', title: 'Handed' }).catch(() => {});
    flushSync();
    expect(second.container.querySelector('[role="dialog"]')).toBeNull();
    first.unmount();
    flushSync();
    expect(document.querySelectorAll('[role="dialog"]')).toHaveLength(1);
    expect(second.container.querySelector('[role="dialog"]')).toBeTruthy();
  });
});
