import { render } from '@testing-library/svelte';
import { createRawSnippet } from 'svelte';
import { describe, expect, it } from 'vitest';
import ListToolbar from './ListToolbar.svelte';

const text = (s: string) => createRawSnippet(() => ({ render: () => `<span>${s}</span>` }));

const ALL = { search: text('Search'), filters: text('Filters'), actions: text('Actions') };

const slot = (container: HTMLElement, name: string) =>
  container.querySelector<HTMLElement>(`[data-slot="${name}"]`);

/** A class token, so `ms-auto` does not match inside `md:ms-auto`. */
const has = (el: HTMLElement | null, token: string) =>
  (el?.className.split(/\s+/) ?? []).includes(token);

describe('ListToolbar', () => {
  it('is a toolbar named by its label', () => {
    const { getByRole } = render(ListToolbar, { props: { label: 'Filter entries', ...ALL } });
    expect(getByRole('toolbar', { name: 'Filter entries' })).toBeTruthy();
  });

  it('puts the search first, the filters after it and the actions last', () => {
    // The order is the contract: a page fills the slots and cannot pick
    // another order, whatever order it passes them in.
    const { container, getByRole } = render(ListToolbar, {
      props: {
        label: 'Filter entries',
        actions: ALL.actions,
        filters: ALL.filters,
        search: ALL.search,
      },
    });
    const order = [...getByRole('toolbar').children].map((el) => el.getAttribute('data-slot'));
    expect(order).toEqual(['search', 'filters', 'actions']);
    expect(slot(container, 'search')?.textContent).toBe('Search');
    expect(slot(container, 'filters')?.textContent).toBe('Filters');
    expect(slot(container, 'actions')?.textContent).toBe('Actions');
  });

  it('renders no wrapper for a slot it was not given', () => {
    // An empty wrapper below md is a full row of gap with nothing in it.
    const { container, getByRole } = render(ListToolbar, {
      props: { label: 'Filter entries', search: ALL.search },
    });
    expect(getByRole('toolbar').children).toHaveLength(1);
    expect(slot(container, 'filters')).toBeNull();
    expect(slot(container, 'actions')).toBeNull();
  });

  it('gives each slot a whole row below md and its own width from md', () => {
    const { container } = render(ListToolbar, { props: { label: 'Filter entries', ...ALL } });
    for (const name of ['search', 'filters', 'actions']) {
      const el = slot(container, name);
      expect(has(el, 'w-full'), name).toBe(true);
      expect(has(el, 'md:w-auto'), name).toBe(true);
    }
  });

  it('sits every slot on the bottom edge of the row from md', () => {
    // A field with its label above it and a control without one line up on
    // the field, which the toolbar's center alignment would lift apart.
    const { container } = render(ListToolbar, { props: { label: 'Filter entries', ...ALL } });
    for (const name of ['search', 'filters', 'actions']) {
      expect(has(slot(container, name), 'md:self-end'), name).toBe(true);
    }
  });

  it('pushes the filters to the trailing edge from md', () => {
    const { container } = render(ListToolbar, { props: { label: 'Filter entries', ...ALL } });
    expect(has(slot(container, 'filters'), 'md:ms-auto')).toBe(true);
    expect(has(slot(container, 'actions'), 'md:ms-auto')).toBe(false);
  });

  it('pushes the actions to the trailing edge when no filters come before them', () => {
    const { container } = render(ListToolbar, {
      props: { label: 'Filter entries', search: ALL.search, actions: ALL.actions },
    });
    expect(has(slot(container, 'actions'), 'md:ms-auto')).toBe(true);
  });

  it('leaves the sideways scroll to a segmented control and keeps it off every row', () => {
    // Every panel the kit paints is absolutely positioned, so a scroll
    // container above one clips it to a sliver. Select marks its option
    // groups role="group" and DateTimePicker marks its calendar control the
    // same way, so a scroll on that selector would clip the panels too.
    const { container, getByRole } = render(ListToolbar, {
      props: { label: 'Filter entries', ...ALL },
    });
    const filters = slot(container, 'filters');
    expect(has(filters, '[&_[role=radiogroup]]:overflow-x-auto')).toBe(true);
    expect(has(filters, '[&_[role=radiogroup]]:max-w-full')).toBe(true);
    expect(has(filters, '[&_[role=radiogroup]]:relative')).toBe(true);
    expect(has(filters, '[&_[role=radiogroup]]:whitespace-nowrap')).toBe(true);
    expect(filters?.className).not.toContain('[&_[role=group]]:overflow');
    const scroll = /(?:^|\s)overflow-(?:x-|y-)?(?:auto|scroll|hidden)(?:\s|$)/;
    for (const el of [getByRole('toolbar'), ...getByRole('toolbar').children]) {
      expect(el.className).not.toMatch(scroll);
    }
  });

  it('passes its class to the toolbar', () => {
    const { getByRole } = render(ListToolbar, {
      props: { label: 'Filter entries', search: ALL.search, class: 'mb-4' },
    });
    expect(has(getByRole('toolbar'), 'mb-4')).toBe(true);
  });
});
