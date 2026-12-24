// @vitest-environment node
import { createRawSnippet } from 'svelte';
import { render } from 'svelte/server';
import { describe, expect, it } from 'vitest';
import Board from './Board.svelte';

describe('Board on the server', () => {
  it('draws every column, its count and its cards', () => {
    const { body } = render(Board, {
      props: {
        columns: [
          { id: 'draft', label: 'Draft', count: 12, cards: [{ id: 'a', label: 'Sale' }] },
          { id: 'live', label: 'Published', count: 0, cards: [] },
        ],
        label: 'Pages by status',
        card: createRawSnippet((item: () => { id: string; label: string }) => ({
          render: () => `<b>${item().label}</b>`,
        })),
        onmove: () => {},
      },
    });
    expect(body).toContain('Published');
    expect(body).toContain('>12<');
    expect(body).toContain('<b>Sale</b>');
    expect(body).toContain('aria-label="Move Sale"');
  });
});
