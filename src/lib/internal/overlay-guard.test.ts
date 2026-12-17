import { fireEvent, render } from '@testing-library/svelte';
import { createRawSnippet, tick } from 'svelte';
import { afterEach, describe, expect, it, vi } from 'vitest';
import Drawer from '../components/Drawer.svelte';
import Modal from '../components/Modal.svelte';
import { dismissAllDialogs, getDialogStack } from '../components/dialog/dialog-manager.svelte.js';

const body = createRawSnippet(() => ({ render: () => '<input />' }));

afterEach(() => {
  dismissAllDialogs();
  vi.restoreAllMocks();
});

describe.each([
  ['Drawer', Drawer],
  ['Modal', Modal],
] as const)('a dirty %s with no DialogContainer mounted', (_, Overlay) => {
  // The question opens in the dialog stack, and with no container to draw it
  // the answer never comes. The panel then could not close at all.
  it('closes on Escape as a clean one does, and warns', async () => {
    const warn = vi.spyOn(console, 'warn').mockImplementation(() => {});
    const onclose = vi.fn();
    const { container } = render(Overlay, {
      props: { open: true, dirty: true, onclose, children: body },
    });
    await fireEvent.keyDown(window, { key: 'Escape' });
    await tick();
    expect(onclose).toHaveBeenCalledOnce();
    expect(container.querySelector('[role="dialog"]')).toBeNull();
    expect(getDialogStack()).toHaveLength(0);
    expect(warn).toHaveBeenCalledOnce();
  });
});
