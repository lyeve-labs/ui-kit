// @vitest-environment node

import { createRawSnippet } from 'svelte';
import { render } from 'svelte/server';
import { describe, expect, it } from 'vitest';
import ListToolbar from './ListToolbar.svelte';

const text = (s: string) => createRawSnippet(() => ({ render: () => `<span>${s}</span>` }));

/**
 * The server render is the whole row for a reader whose page has not hydrated
 * yet, so the toolbar's name and the order of its slots are in this markup.
 */
describe('ListToolbar, rendered on the server', () => {
  it('names the toolbar and draws the slots in order', () => {
    const { body } = render(ListToolbar, {
      props: {
        label: 'Filter entries',
        search: text('Search'),
        filters: text('Filters'),
        actions: text('Actions'),
      },
    });
    expect(body).toMatch(/<div[^>]*role="toolbar"[^>]*aria-label="Filter entries"/);
    const slots = [...body.matchAll(/data-slot="([a-z]+)"/g)].map((m) => m[1]);
    expect(slots).toEqual(['search', 'filters', 'actions']);
  });

  it('draws no wrapper for a slot it was not given', () => {
    const { body } = render(ListToolbar, {
      props: { label: 'Filter entries', search: text('Search') },
    });
    expect(body).toContain('data-slot="search"');
    expect(body).not.toContain('data-slot="filters"');
    expect(body).not.toContain('data-slot="actions"');
  });
});
