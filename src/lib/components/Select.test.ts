import Settings from '@lucide/svelte/icons/settings';
import { fireEvent, render } from '@testing-library/svelte';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { createRawSnippet } from 'svelte';
import { describe, expect, it, vi } from 'vitest';
import { drawn, fixture } from '../../../tests/fixtures/markup.js';
import type { FilterFn } from '../internal/filter.js';
import { PANEL_OPTION_DISABLED } from '../internal/panel.js';
import Select from './Select.svelte';
import type { SelectOption } from './Select.svelte';

/**
 * One select, drawn by the kit. The cases below are the ones a caller can break
 * without noticing: whether a form carries the value at all, when the change
 * callback fires relative to that value, and the parts that must come from the
 * shared modules rather than from another copy of them.
 */

/** Two rows with nothing in common, so a matcher cannot pass by accident. */
const PLANS: SelectOption[] = [
  { value: 'alpha', label: 'First' },
  { value: 'beta', label: 'Second' },
];

/** Two groups, one row outside them, in source order. */
const GROUPED: SelectOption[] = [
  { value: 'usd', label: 'US dollar', group: 'Americas' },
  { value: 'cad', label: 'Canadian dollar', group: 'Americas' },
  { value: 'eur', label: 'Euro', group: 'Europe' },
  { value: 'xdr', label: 'Special drawing rights' },
];

const ICONS: SelectOption[] = [
  { value: 'settings', label: 'Settings', icon: Settings },
  { value: 'plain', label: 'Plain' },
];

const source = readFileSync(join(__dirname, 'Select.svelte'), 'utf8');

const trigger = (container: HTMLElement): HTMLButtonElement =>
  container.querySelector('button[aria-haspopup="listbox"]') as HTMLButtonElement;

const rows = (container: HTMLElement): HTMLElement[] =>
  Array.from(container.querySelectorAll('[role="option"]'));

const labels = (container: HTMLElement): string[] =>
  rows(container).map((row) => (row.textContent ?? '').trim());

describe('Select: never the native element', () => {
  it('renders no native select, option or optgroup', async () => {
    const { container } = render(Select, {
      props: { name: 'plan', options: GROUPED, value: 'usd' },
    });
    await fireEvent.click(trigger(container));
    expect(container.querySelector('select, option, optgroup')).toBeNull();
    expect(container.querySelector('[role="listbox"]')).toBeTruthy();
  });

  it('keeps no native branch in the source', () => {
    expect(source).not.toMatch(/<select|<option|<optgroup/);
  });

  it('shows an error message and the danger border', () => {
    const { container, getByText } = render(Select, {
      props: { options: PLANS, error: 'Pick one' },
    });
    expect(getByText('Pick one').className).toContain('text-danger');
    expect(trigger(container).className).toContain('border-danger');
  });

  it('rests the trigger on the field edge and firms it under the pointer', () => {
    // The value and the chevron identify the trigger, the chevron at 4.6:1 or
    // better, so its border is not the only mark of the control and takes the
    // card's soft line. line-strong drew a gray frame round every select.
    const { container } = render(Select, { props: { options: PLANS } });
    const classes = trigger(container).className.split(/\s+/);
    expect(classes).toContain('border-line-field');
    expect(classes).not.toContain('border-line-strong');
    expect(classes).toContain(
      'not-disabled:not-aria-disabled:not-focus:hover:border-line-field-hover',
    );
    expect(classes).toContain('focus:border-focus');
  });

  it('disables the trigger and the submitted value together', () => {
    const { container } = render(Select, {
      props: { name: 'plan', options: PLANS, disabled: true },
    });
    expect(trigger(container).disabled).toBe(true);
    expect((container.querySelector('input[type="hidden"]') as HTMLInputElement).disabled).toBe(
      true,
    );
  });

  it('fires onvaluechange after the hidden input holds the new value', async () => {
    // A page that submits on change reads the form in this callback, so the
    // value it posts has to be the one just picked.
    let posted = '';
    const { container } = render(Select, {
      props: {
        name: 'plan',
        options: PLANS,
        value: 'alpha',
        onvaluechange: () => {
          posted = (container.querySelector('input[name="plan"]') as HTMLInputElement).value;
        },
      },
    });
    await fireEvent.click(trigger(container));
    await fireEvent.click(rows(container)[1]);
    await vi.waitFor(() => expect(posted).toBe('beta'));
  });
});

describe('Select: the listbox', () => {
  it('renders a hidden input that carries the value', async () => {
    const { container } = render(Select, {
      props: { name: 'plan', options: PLANS, value: 'alpha' },
    });
    const hidden = container.querySelector('input[type="hidden"]') as HTMLInputElement;
    expect(hidden.name).toBe('plan');
    expect(hidden.value).toBe('alpha');

    await fireEvent.click(trigger(container));
    await fireEvent.click(rows(container)[1]);
    expect(hidden.value).toBe('beta');
  });

  it('takes its keyboard navigation from the shared listbox module', async () => {
    const { container } = render(Select, { props: { options: GROUPED } });
    const button = trigger(container);

    // Closed, and naming nothing: a dangling idref announces as silence.
    expect(button.getAttribute('aria-expanded')).toBe('false');
    expect(button.getAttribute('aria-activedescendant')).toBeNull();

    await fireEvent.keyDown(button, { key: 'ArrowDown' });
    expect(button.getAttribute('aria-expanded')).toBe('true');
    expect(button.getAttribute('aria-activedescendant')).toBe(rows(container)[0].id);

    await fireEvent.keyDown(button, { key: 'ArrowDown' });
    expect(button.getAttribute('aria-activedescendant')).toBe(rows(container)[1].id);

    // Home and End are the two the kit's only hand-rolled keyboard never had.
    await fireEvent.keyDown(button, { key: 'End' });
    expect(button.getAttribute('aria-activedescendant')).toBe(rows(container)[3].id);
    await fireEvent.keyDown(button, { key: 'Home' });
    expect(button.getAttribute('aria-activedescendant')).toBe(rows(container)[0].id);

    await fireEvent.keyDown(button, { key: 'Enter' });
    expect(button.getAttribute('aria-expanded')).toBe('false');
    expect((container.querySelector('input[type="hidden"]') as HTMLInputElement).value).toBe('usd');
  });

  it('writes no keyboard model, no panel class and no listbox ARIA of its own', () => {
    // The four lists that shipped before this each hand-rolled all three, and
    // every copy was wrong somewhere different.
    expect(source).toContain('createListbox');
    expect(source).toContain('panelOption');
    expect(source).toContain('applyFilter');
    // The attribute, not the word: a comment is free to name what the module
    // emits. role and aria-expanded are the two the compiler has to read in the
    // source to check the rest, so they are stated as well as spread.
    expect(source).not.toMatch(/aria-activedescendant=|role="listbox"|aria-controls=/);
    expect(source).not.toMatch(/'(ArrowDown|ArrowUp|Home|End|Escape|Tab)'/);
  });

  it('reports its value through onvaluechange, leaving the event signature frozen', async () => {
    const onvaluechange = vi.fn();
    const { container } = render(Select, {
      props: { options: PLANS, onvaluechange },
    });
    await fireEvent.click(trigger(container));
    await fireEvent.click(rows(container)[1]);
    expect(onvaluechange).toHaveBeenCalledWith('beta');
  });

  it('names each group once and puts its rows inside it', async () => {
    const { container } = render(Select, { props: { options: GROUPED } });
    await fireEvent.click(trigger(container));

    const groups = Array.from(container.querySelectorAll('[role="group"]'));
    expect(groups.map((g) => g.getAttribute('aria-label'))).toEqual(['Americas', 'Europe']);
    expect(groups[0].querySelectorAll('[role="option"]')).toHaveLength(2);
    expect(
      (container.querySelector('[role="option"][id$="-option-3"]') as HTMLElement).closest(
        '[role="group"]',
      ),
    ).toBeNull();
  });
});

describe('Select: filtering', () => {
  it('replaces the default matcher with a custom filter', async () => {
    // 'bet' is in no label, so the default matcher keeps nothing. This one
    // reads the value, which is the case a list keyed by machine name needs.
    const byValue: FilterFn<SelectOption> = (option, ctx) => option.value.includes(ctx.needle);
    const { container } = render(Select, {
      props: { options: PLANS, searchable: true, filter: byValue },
    });
    await fireEvent.click(trigger(container));
    const search = container.querySelector('input[type="text"]') as HTMLInputElement;

    await fireEvent.input(search, { target: { value: 'bet' } });
    expect(labels(container)).toEqual(['Second']);
  });

  it('keeps every row when filter is false', async () => {
    // The list arrived narrowed by a server query, so a keystroke still in the
    // box must not cut it again.
    const { container } = render(Select, {
      props: { options: PLANS, searchable: true, filter: false },
    });
    await fireEvent.click(trigger(container));
    const search = container.querySelector('input[type="text"]') as HTMLInputElement;

    await fireEvent.input(search, { target: { value: 'nothing matches this' } });
    expect(labels(container)).toEqual(['First', 'Second']);
  });

  it('falls back to the default matcher over labels and keywords', async () => {
    const withKeywords: SelectOption[] = [
      { value: 'alpha', label: 'First', keywords: ['primary'] },
      { value: 'beta', label: 'Second' },
    ];
    const { container } = render(Select, {
      props: { options: withKeywords, searchable: true },
    });
    await fireEvent.click(trigger(container));
    const search = container.querySelector('input[type="text"]') as HTMLInputElement;

    await fireEvent.input(search, { target: { value: 'primary' } });
    expect(labels(container)).toEqual(['First']);
  });
});

describe('Select: the search a host can read', () => {
  /** Props whose query the control writes back, the way bind:query does. */
  function bound(extra: Record<string, unknown> = {}) {
    const host = { query: '' };
    const props = {
      options: PLANS,
      searchable: true,
      ...extra,
      get query() {
        return host.query;
      },
      set query(next: string) {
        host.query = next;
      },
    };
    return { host, props };
  }

  const searchBox = (container: HTMLElement): HTMLInputElement =>
    container.querySelector('input[type="text"]') as HTMLInputElement;

  it('reports every keystroke in the search box', async () => {
    const { host, props } = bound();
    const { container } = render(Select, { props });
    await fireEvent.click(trigger(container));
    await fireEvent.input(searchBox(container), { target: { value: 'se' } });
    expect(host.query).toBe('se');
    await fireEvent.input(searchBox(container), { target: { value: 'sec' } });
    expect(host.query).toBe('sec');
  });

  it('reports the empty search it resets to on close', async () => {
    const { host, props } = bound();
    const { container } = render(Select, { props });
    await fireEvent.click(trigger(container));
    await fireEvent.input(searchBox(container), { target: { value: 'sec' } });
    expect(host.query).toBe('sec');
    await fireEvent.keyDown(searchBox(container), { key: 'Escape' });
    expect(host.query).toBe('');
  });

  it('draws exactly the rows a host narrowed for the search', async () => {
    // Second matches nothing in 'zz', so only the host's list can put it here.
    const { host, props } = bound({ filter: false });
    const { container, rerender } = render(Select, { props });
    await fireEvent.click(trigger(container));
    await fireEvent.input(searchBox(container), { target: { value: 'zz' } });
    expect(host.query).toBe('zz');
    await rerender({ options: [PLANS[1]] });
    expect(labels(container)).toEqual(['Second']);
  });
});

describe('Select: icons and a custom trigger', () => {
  it('draws an option icon', async () => {
    const { container } = render(Select, { props: { options: ICONS } });
    await fireEvent.click(trigger(container));

    const [withIcon, without] = rows(container);
    expect(withIcon.querySelector('svg')).toBeTruthy();
    expect(without.querySelector('svg')).toBeNull();
  });

  it('hands the custom trigger the selected option and the open state', () => {
    const custom = createRawSnippet<[{ selected: SelectOption | undefined; open: boolean }]>(
      (arg) => ({
        render: () =>
          `<span data-testid="custom">${arg().selected?.label ?? 'nothing'} / ${arg().open ? 'open' : 'closed'}</span>`,
      }),
    );
    const { container, getByTestId } = render(Select, {
      props: { options: PLANS, value: 'beta', trigger: custom },
    });

    expect(getByTestId('custom').textContent).toBe('Second / closed');
    // It fills the trigger rather than replacing it, so the id, the label
    // association and the ARIA stay on one focusable element.
    expect(getByTestId('custom').closest('button')).toBe(trigger(container));
  });

  it('shows the placeholder when nothing is selected', () => {
    const { container } = render(Select, { props: { options: PLANS, placeholder: 'Pick a plan' } });
    expect(trigger(container).textContent).toContain('Pick a plan');
  });
});

describe('Select required marker', () => {
  const rows: SelectOption[] = [
    { value: 'free', label: 'Free' },
    { value: 'team', label: 'Team' },
  ];

  it('states the requirement on the trigger, not in its accessible name', () => {
    // The trigger carries aria-required, and combobox is a role that supports
    // it. The marker stays out of the name, so the field never announces as
    // "Plan required".
    const { container, getByRole } = render(Select, {
      props: { label: 'Plan', options: rows, required: true },
    });
    expect(getByRole('combobox', { name: 'Plan' })).toBeTruthy();
    const trigger = container.querySelector('[role="combobox"]') as HTMLElement;
    expect(trigger.getAttribute('aria-required')).toBe('true');
    const marker = container.querySelector('label span') as HTMLElement;
    expect(marker.getAttribute('aria-hidden')).toBe('true');
    expect(marker.hasAttribute('aria-label')).toBe(false);
  });
});

describe('Select: dismissal', () => {
  it('closes the panel on Escape and puts focus back on the trigger', async () => {
    const { container } = render(Select, { props: { options: PLANS } });
    const button = trigger(container);

    await fireEvent.keyDown(button, { key: 'ArrowDown' });
    expect(button.getAttribute('aria-expanded')).toBe('true');

    await fireEvent.keyDown(button, { key: 'Escape' });
    expect(button.getAttribute('aria-expanded')).toBe('false');
    expect(rows(container)).toEqual([]);
    expect(document.activeElement).toBe(button);
  });

  it('hands focus back from the search box, which is about to be unmounted', async () => {
    const { container } = render(Select, {
      props: { options: PLANS, searchable: true },
    });
    const button = trigger(container);
    await fireEvent.click(button);

    const search = container.querySelector('input[type="text"]') as HTMLInputElement;
    await fireEvent.keyDown(search, { key: 'Escape' });
    expect(button.getAttribute('aria-expanded')).toBe('false');
    expect(document.activeElement).toBe(button);
  });

  it('stops Escape from reaching a modal around it', async () => {
    // Unstopped, one press closes both the panel and the surface holding it.
    // Consumed while closed, Escape would never reach the modal at all.
    const outer = vi.fn();
    const onKeydown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') outer();
    };
    document.addEventListener('keydown', onKeydown);
    try {
      const { container } = render(Select, { props: { options: PLANS } });
      const button = trigger(container);

      await fireEvent.keyDown(button, { key: 'ArrowDown' });
      await fireEvent.keyDown(button, { key: 'Escape' });
      expect(outer).not.toHaveBeenCalled();

      await fireEvent.keyDown(button, { key: 'Escape' });
      expect(outer).toHaveBeenCalledTimes(1);
    } finally {
      document.removeEventListener('keydown', onKeydown);
    }
  });
});

describe('Select: panel placement', () => {
  it('hands the open panel to placePanel', async () => {
    // The surface used to sit under the trigger unconditionally, so a listbox
    // near the bottom of a modal opened into space that was not there. The
    // action marks the side it chose, and it needs the list marked to cap it.
    const { container } = render(Select, { props: { options: PLANS } });
    await fireEvent.click(trigger(container));

    const list = container.querySelector('[role="listbox"]') as HTMLElement;
    expect(list.hasAttribute('data-panel-list')).toBe(true);
    expect(list.style.maxHeight).toMatch(/^min\(var\(--spacing-panel-max\), \d+px\)$/);

    const surface = list.parentElement as HTMLElement;
    expect(surface.className).toMatch(/\btop-full\b|\bbottom-full\b/);
    expect(surface.className).not.toMatch(/\btop-full\b.*\bbottom-full\b/);
  });
});

describe('Select describedBy', () => {
  const rows = [
    { value: 'a', label: 'Alpha' },
    { value: 'b', label: 'Beta' },
  ];

  it('renders what it rendered before describedBy, when not given it', () => {
    const { container } = render(Select, {
      props: { label: 'Plan', options: rows, value: 'b', error: 'Pick one', name: 'plan' },
    });
    expect(drawn(container.innerHTML)).toBe(drawn(fixture('select-default.html')));
  });

  it('reads the caller ids after its own message', () => {
    const { getByRole } = render(Select, {
      props: { label: 'Plan', options: rows, error: 'Pick one', describedBy: 'note' },
    });
    const combobox = getByRole('combobox');
    expect(combobox.getAttribute('aria-describedby')).toBe(`${combobox.id}-error note`);
  });

  it('points at the caller ids alone when it shows no message', () => {
    const { getByRole } = render(Select, {
      props: { label: 'Plan', options: rows, describedBy: 'note' },
    });
    expect(getByRole('combobox').getAttribute('aria-describedby')).toBe('note');
  });
});

describe('Select: a server search', () => {
  const PAGE: SelectOption[] = [
    { value: 'a', label: 'Alpha' },
    { value: 'b', label: 'Beta' },
  ];
  const FOUND: SelectOption[] = [
    { value: 'x', label: 'Xenon' },
    { value: 'y', label: 'Yttrium' },
  ];

  const searchBox = (container: HTMLElement): HTMLInputElement =>
    container.querySelector('input[type="text"]') as HTMLInputElement;

  async function typed(container: HTMLElement, text: string): Promise<HTMLInputElement> {
    await fireEvent.click(trigger(container));
    const search = searchBox(container);
    await fireEvent.input(search, { target: { value: text } });
    return search;
  }

  it('reports the typed text to the host', async () => {
    const onquery = vi.fn();
    const { container } = render(Select, {
      props: { options: PAGE, searchable: true, filter: false, onquery },
    });
    const search = await typed(container, 'x');
    await fireEvent.input(search, { target: { value: 'xe' } });
    expect(onquery.mock.calls).toEqual([['x'], ['xe']]);
  });

  it('reports an empty query once a typed one is put away', async () => {
    const onquery = vi.fn();
    const { container } = render(Select, {
      props: { options: PAGE, searchable: true, filter: false, onquery },
    });
    const search = await typed(container, 'xe');
    await fireEvent.keyDown(search, { key: 'Escape' });
    expect(onquery.mock.calls).toEqual([['xe'], ['']]);
  });

  it('reports one empty query when an erased query is put away', async () => {
    const onquery = vi.fn();
    const { container } = render(Select, {
      props: { options: PAGE, searchable: true, filter: false, onquery },
    });
    const search = await typed(container, 'x');
    await fireEvent.input(search, { target: { value: '' } });
    await fireEvent.keyDown(search, { key: 'Escape' });
    expect(onquery.mock.calls).toEqual([['x'], ['']]);
  });

  it('reports nothing on close when no query was typed', async () => {
    const onquery = vi.fn();
    const { container } = render(Select, {
      props: { options: PAGE, searchable: true, filter: false, onquery },
    });
    await fireEvent.click(trigger(container));
    await fireEvent.keyDown(searchBox(container), { key: 'Escape' });
    expect(onquery).not.toHaveBeenCalled();
  });

  it('chooses nothing on Enter before the results arrive', async () => {
    const onvaluechange = vi.fn();
    const { container } = render(Select, {
      props: { options: PAGE, searchable: true, filter: false, onquery: () => {}, onvaluechange },
    });
    const search = await typed(container, 'xe');
    expect(search.getAttribute('aria-activedescendant')).toBeNull();
    await fireEvent.keyDown(search, { key: 'Enter' });
    expect(onvaluechange).not.toHaveBeenCalled();
    expect(rows(container)).toHaveLength(2);
  });

  it('makes the first result active once the results arrive', async () => {
    const onvaluechange = vi.fn();
    const { container, rerender } = render(Select, {
      props: { options: PAGE, searchable: true, filter: false, onquery: () => {}, onvaluechange },
    });
    const search = await typed(container, 'y');
    await rerender({ loading: true });
    expect(search.getAttribute('aria-activedescendant')).toBeNull();
    await rerender({ options: FOUND, loading: false });
    expect(search.getAttribute('aria-activedescendant')).toBe(rows(container)[0].id);
    await fireEvent.keyDown(search, { key: 'Enter' });
    await vi.waitFor(() => expect(onvaluechange).toHaveBeenCalledWith('x'));
    expect(trigger(container).textContent).toContain('Xenon');
  });

  it('lets no stale row be chosen while a search runs', async () => {
    const onvaluechange = vi.fn();
    const { container, getByText, rerender } = render(Select, {
      props: { options: PAGE, searchable: true, filter: false, onquery: () => {}, onvaluechange },
    });
    const search = await typed(container, 'x');
    await rerender({ loading: true });
    await fireEvent.keyDown(search, { key: 'ArrowDown' });
    await fireEvent.keyDown(search, { key: 'Enter' });
    await fireEvent.click(getByText('Alpha'));
    await Promise.resolve();
    expect(onvaluechange).not.toHaveBeenCalled();
    const stale = getByText('Alpha').closest('[role="option"]') as HTMLElement;
    expect(stale.getAttribute('aria-disabled')).toBe('true');
    expect(stale.className).toContain(PANEL_OPTION_DISABLED);
  });

  it('draws a loading row and no empty row while a search runs', async () => {
    vi.useFakeTimers();
    try {
      const { container, queryByText, rerender } = render(Select, {
        props: {
          options: PAGE,
          searchable: true,
          filter: false,
          noun: 'entries',
          onquery: () => {},
        },
      });
      await typed(container, 'zz');
      await rerender({ options: [], loading: true });

      const list = container.querySelector('[role="listbox"]') as HTMLElement;
      expect(queryByText('No entries match')).toBeNull();
      await vi.advanceTimersByTimeAsync(999);
      expect(queryByText('Loading entries')).toBeNull();
      expect(list.getAttribute('aria-busy')).toBeNull();
      await vi.advanceTimersByTimeAsync(1);
      expect(queryByText('Loading entries')).toBeTruthy();
      expect(list.getAttribute('aria-busy')).toBe('true');

      await rerender({ loading: false });
      expect(queryByText('Loading entries')).toBeNull();
      expect(queryByText('No entries match')).toBeTruthy();
      expect(list.getAttribute('aria-busy')).toBeNull();
    } finally {
      vi.useRealTimers();
    }
  });

  it('keeps its default copy for a host that names no noun', async () => {
    const { container, getByText, rerender } = render(Select, {
      props: { options: [], searchable: true, filter: false },
    });
    await fireEvent.click(trigger(container));
    expect(getByText('No matches')).toBeTruthy();
    vi.useFakeTimers();
    try {
      await rerender({ loading: true });
      await vi.advanceTimersByTimeAsync(1000);
      expect(getByText('Loading results')).toBeTruthy();
    } finally {
      vi.useRealTimers();
    }
  });

  it('keeps the label of a value chosen from results the host then replaced', async () => {
    const { container, getByText, rerender } = render(Select, {
      props: { options: PAGE, searchable: true, filter: false, onquery: () => {} },
    });
    await typed(container, 'xe');
    await rerender({ options: FOUND });
    await fireEvent.click(getByText('Xenon'));
    await rerender({ options: PAGE });
    expect(trigger(container).textContent?.trim()).toBe('Xenon');
  });

  it('shows the label the host gives for a value outside the options', () => {
    const { container } = render(Select, {
      props: { options: PAGE, value: 'y', valueLabel: 'Yttrium', placeholder: 'Choose' },
    });
    expect(trigger(container).textContent?.trim()).toBe('Yttrium');
  });

  it('prefers the label the host gives over one it remembers', async () => {
    const { container, getByText, rerender } = render(Select, {
      props: { options: [{ value: 'x', label: 'Xenon' }] },
    });
    await fireEvent.click(trigger(container));
    await fireEvent.click(getByText('Xenon'));
    await rerender({ options: [], valueLabel: 'Xenon renamed' });
    expect(trigger(container).textContent?.trim()).toBe('Xenon renamed');
  });
});

describe('Select read-only', () => {
  it('opens for neither a click nor a key, and still posts its value', async () => {
    const onvaluechange = vi.fn();
    const { container } = render(Select, {
      props: {
        label: 'Plan',
        name: 'plan',
        options: PLANS,
        value: 'beta',
        readonly: true,
        onvaluechange,
      },
    });
    const button = trigger(container);
    expect(button.getAttribute('aria-readonly')).toBe('true');
    expect(button.disabled).toBe(false);
    expect(button.textContent).toContain('Second');

    await fireEvent.click(button);
    for (const key of ['ArrowDown', 'Enter', ' ', 'F']) await fireEvent.keyDown(button, { key });

    expect(rows(container)).toEqual([]);
    expect(onvaluechange).not.toHaveBeenCalled();
    const hidden = container.querySelector('input[type="hidden"]') as HTMLInputElement;
    expect([hidden.value, hidden.disabled]).toEqual(['beta', false]);
  });

  it('closes an open list when it turns read-only', async () => {
    const { container, rerender } = render(Select, { props: { label: 'Plan', options: PLANS } });
    await fireEvent.click(trigger(container));
    expect(trigger(container).getAttribute('aria-expanded')).toBe('true');
    await rerender({ readonly: true });
    expect(trigger(container).getAttribute('aria-expanded')).toBe('false');
  });
});
