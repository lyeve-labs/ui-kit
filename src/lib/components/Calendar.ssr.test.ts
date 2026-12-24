// @vitest-environment node
import { render } from 'svelte/server';
import { describe, expect, it } from 'vitest';
import Calendar from './Calendar.svelte';

describe('Calendar on the server', () => {
  it('draws the month it is given and marks no day as today', () => {
    // The server's day can be another than the reader's, so the browser marks it.
    const { body } = render(Calendar, {
      props: {
        label: 'Pages by date',
        month: new Date().toISOString().slice(0, 7),
        items: [],
      },
    });
    expect(body.match(/role="gridcell"/g)).toHaveLength(42);
    expect(body).not.toContain('aria-current');
  });
});
