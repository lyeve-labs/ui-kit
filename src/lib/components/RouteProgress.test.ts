import { render } from '@testing-library/svelte';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { flushSync } from 'svelte';
import RouteProgress from './RouteProgress.svelte';

describe('RouteProgress', () => {
  beforeEach(() => vi.useFakeTimers());
  afterEach(() => vi.useRealTimers());

  it('shows no bar for a navigation that ends within its delay', async () => {
    const { container, rerender } = render(RouteProgress, { props: { active: true } });
    vi.advanceTimersByTime(100);
    await rerender({ active: false });
    vi.advanceTimersByTime(1000);
    expect(container.querySelector('[role="progressbar"]')).toBeNull();
  });

  it('shows the bar, named, once a navigation outlasts the delay', () => {
    const { getByRole } = render(RouteProgress, { props: { active: true, label: 'Opening' } });
    vi.advanceTimersByTime(200);
    flushSync();
    expect(getByRole('progressbar', { name: 'Opening' })).toBeTruthy();
  });
});
