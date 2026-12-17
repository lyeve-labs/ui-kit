import { render } from '@testing-library/svelte';
import { afterEach, describe, expect, it, vi } from 'vitest';

// Each part a box draws only when it has something to show, counted as it
// mounts. A form of fifty boxes paid for all three on every box.
const mounted = vi.hoisted(() => ({ message: 0, label: 0, actions: 0 }));

vi.mock('../internal/FieldMessage.svelte', async (original) => {
  const real = ((await original()) as { default: (...a: unknown[]) => unknown }).default;
  return { default: (...a: unknown[]) => (mounted.message++, real(...a)) };
});
vi.mock('../internal/FieldLabel.svelte', async (original) => {
  const real = ((await original()) as { default: (...a: unknown[]) => unknown }).default;
  return { default: (...a: unknown[]) => (mounted.label++, real(...a)) };
});
vi.mock('../internal/AssistActions.svelte', async (original) => {
  const real = ((await original()) as { default: (...a: unknown[]) => unknown }).default;
  return { default: (...a: unknown[]) => (mounted.actions++, real(...a)) };
});

const { default: Checkbox } = await import('./Checkbox.svelte');

afterEach(() => {
  mounted.message = 0;
  mounted.label = 0;
  mounted.actions = 0;
});

describe('Checkbox with nothing but a label', () => {
  it('builds no message, no assist label and no assist actions', () => {
    const { getByRole } = render(Checkbox, {
      props: { label: 'Accept terms', name: 'terms', required: true },
    });
    expect(getByRole('checkbox', { name: 'Accept terms' })).toBeTruthy();
    expect(mounted).toEqual({ message: 0, label: 0, actions: 0 });
  });

  it('builds the message once there is one to show', () => {
    render(Checkbox, { props: { label: 'Accept terms', error: 'Tick this box.' } });
    expect(mounted.message).toBe(1);
  });
});
