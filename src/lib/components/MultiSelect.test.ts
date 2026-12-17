import { fireEvent, render } from '@testing-library/svelte';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it, vi } from 'vitest';
import type { FilterFn } from '../internal/filter.js';
import type { ListOption } from '../internal/listbox.svelte.js';
import { PANEL_OPTION_DISABLED } from '../internal/panel.js';
import * as motion from '../motion.js';
import MultiSelect from './MultiSelect.svelte';

vi.mock('../motion.js', async (original) => {
  const real = await original<typeof import('../motion.js')>();
  return { ...real, fade: vi.fn(real.fade) };
});

const options = [
  { value: 'a', label: 'Alpha' },
  { value: 'b', label: 'Beta' },
  { value: 'c', label: 'Gamma' },
];

/** Rows a user reaches by something other than the label. */
const AIRPORTS: ListOption[] = [
  { value: 'zrh', label: 'Zurich', keywords: ['ZRH', 'Switzerland'] },
  { value: 'gva', label: 'Genève' },
];

const source = readFileSync(join(__dirname, 'MultiSelect.svelte'), 'utf8');

/** The trigger and the panel's search box are both comboboxes. This is the trigger. */
function trigger(container: HTMLElement): HTMLElement {
  return container.querySelector('div[role="combobox"]') as HTMLElement;
}

function searchBox(container: HTMLElement): HTMLInputElement {
  return container.querySelector('input[role="combobox"]') as HTMLInputElement;
}

describe('MultiSelect', () => {
  it('shows the placeholder when nothing is selected', () => {
    const { getByText } = render(MultiSelect, {
      props: { options, value: [], placeholder: 'Choose tags' },
    });
    expect(getByText('Choose tags')).toBeTruthy();
  });

  it('states the empty value when no placeholder is passed', () => {
    const { getByText } = render(MultiSelect, { props: { options, value: [] } });
    expect(getByText('None selected')).toBeTruthy();
  });

  it('opens the option list when the trigger is clicked', async () => {
    const { container, getAllByRole } = render(MultiSelect, { props: { options, value: [] } });
    await fireEvent.click(trigger(container));
    expect(getAllByRole('option')).toHaveLength(3);
  });

  it('fires onchange adding the toggled value', async () => {
    const onchange = vi.fn();
    const { container, getByText } = render(MultiSelect, {
      props: { options, value: [], onchange },
    });
    await fireEvent.click(trigger(container));
    await fireEvent.click(getByText('Alpha'));
    expect(onchange).toHaveBeenCalledWith(['a']);
  });

  it('renders a removable chip for each selected value', () => {
    const { getByLabelText } = render(MultiSelect, { props: { options, value: ['a'] } });
    expect(getByLabelText('Remove Alpha')).toBeTruthy();
  });

  it('fires onchange removing a value via its chip', async () => {
    const onchange = vi.fn();
    const { getByLabelText } = render(MultiSelect, {
      props: { options, value: ['a', 'b'], onchange },
    });
    await fireEvent.click(getByLabelText('Remove Alpha'));
    expect(onchange).toHaveBeenCalledWith(['b']);
  });

  it('fades a chip in as its value is chosen and out as it is removed', async () => {
    // A chip appeared and left in one frame, and the chips after it jumped
    // into its place. They close the gap on motion.reorder, as a SortableList
    // row's siblings do.
    const fade = vi.mocked(motion.fade);
    const { getByLabelText, rerender } = render(MultiSelect, {
      props: { options, value: ['a', 'b'] },
    });
    const faded = () => fade.mock.calls.map(([node]) => node.textContent?.trim());
    fade.mockClear();
    await rerender({ value: ['a', 'b', 'c'] });
    expect(faded()).toEqual(['Gamma']);

    fade.mockClear();
    await fireEvent.click(getByLabelText('Remove Alpha'));
    await rerender({ value: ['b', 'c'] });
    expect(faded()).toEqual(['Alpha']);
    // jsdom lays nothing out, so no chip ever moves here. The browser spec
    // watches the chips after a removed one travel.
    expect(source).toMatch(/transition:motion\.fade\|global\s+animate:motion\.reorder/);
  });
});

describe('the trigger and the panel', () => {
  it('keeps the check mark of an option mounted and fades and grows it', async () => {
    // A mark that mounted in one frame popped into a box whose color eased
    // over. It stays in the box and moves opacity and scale on the fast rung.
    // The drawing is hidden: the option's aria-selected is what a screen
    // reader hears.
    const { container, getAllByRole, rerender } = render(MultiSelect, {
      props: { options, value: [] as string[] },
    });
    await fireEvent.click(trigger(container));
    const option = getAllByRole('option')[0];
    const mark = option.querySelector('path') as SVGPathElement;
    expect(mark).toBeTruthy();
    expect(mark.closest('svg')?.getAttribute('aria-hidden')).toBe('true');
    expect(mark.classList).toContain('transition-[opacity,transform]');
    expect(mark.classList).toContain('origin-center');
    expect(mark.className.baseVal).not.toMatch(/duration-|ease-/);
    expect(mark.classList).toContain('opacity-0');
    expect(mark.classList).toContain('transform-[scale(0.5)]');

    await rerender({ value: ['a'] });
    expect(getAllByRole('option')[0].querySelector('path')).toBe(mark);
    expect(mark.classList).toContain('opacity-100');
    expect(mark.classList).toContain('transform-none');
  });

  it('are linked by aria-controls and the panel id', async () => {
    // The trigger claimed aria-haspopup and aria-expanded while the panel had
    // no id at all, so the two stood unconnected in the accessibility tree.
    const { container } = render(MultiSelect, { props: { options } });
    const control = trigger(container);
    expect(control.getAttribute('aria-controls')).toBeNull();
    expect(control.getAttribute('aria-expanded')).toBe('false');

    await fireEvent.click(control);
    const list = container.querySelector('[role="listbox"]') as HTMLElement;
    expect(list.id).not.toBe('');
    expect(control.getAttribute('aria-expanded')).toBe('true');
    expect(control.getAttribute('aria-controls')).toBe(list.id);
  });

  it('draws every id from $props.id(), never from a random number', () => {
    // A random id differs between the server render and hydration, so every
    // idref built from it names an element the client never rendered.
    expect(source).not.toMatch(/Math\.random/);

    const first = render(MultiSelect, { props: { options } });
    const second = render(MultiSelect, { props: { options } });
    expect(trigger(first.container).id).not.toBe('');
    expect(trigger(first.container).id).not.toBe(trigger(second.container).id);
  });

  it('says the list takes more than one value', async () => {
    const { container, getAllByRole } = render(MultiSelect, { props: { options, value: ['b'] } });
    await fireEvent.click(trigger(container));
    const list = container.querySelector('[role="listbox"]') as HTMLElement;
    expect(list.getAttribute('aria-multiselectable')).toBe('true');
    expect(getAllByRole('option').map((row) => row.getAttribute('aria-selected'))).toEqual([
      'false',
      'true',
      'false',
    ]);
  });
});

describe('the keyboard', () => {
  it('names the active row with aria-activedescendant', async () => {
    // Nothing in the kit set this, so a screen reader was never told which row
    // the arrows were resting on.
    const { container, getAllByRole } = render(MultiSelect, { props: { options } });
    const control = trigger(container);
    await fireEvent.click(control);

    const rows = getAllByRole('option');
    const search = searchBox(container);
    expect(search.getAttribute('aria-activedescendant')).toBe(rows[0].id);

    await fireEvent.keyDown(search, { key: 'ArrowDown' });
    expect(search.getAttribute('aria-activedescendant')).toBe(rows[1].id);
    expect(control.getAttribute('aria-activedescendant')).toBe(rows[1].id);
  });

  it('picks the active row with Enter and leaves the list open for the next one', async () => {
    const onchange = vi.fn();
    const { container, getAllByRole } = render(MultiSelect, { props: { options, onchange } });
    await fireEvent.click(trigger(container));
    const search = searchBox(container);

    await fireEvent.keyDown(search, { key: 'ArrowDown' });
    await fireEvent.keyDown(search, { key: 'Enter' });
    expect(onchange).toHaveBeenCalledWith(['b']);

    await fireEvent.keyDown(search, { key: 'ArrowDown' });
    await fireEvent.keyDown(search, { key: 'Enter' });
    expect(onchange).toHaveBeenLastCalledWith(['b', 'c']);
    expect(getAllByRole('option')).toHaveLength(3);
  });

  it('opens the closed list from the trigger with Enter and with Space', async () => {
    for (const key of ['Enter', ' ']) {
      const { container, getAllByRole, unmount } = render(MultiSelect, { props: { options } });
      await fireEvent.keyDown(trigger(container), { key });
      expect(getAllByRole('option'), key).toHaveLength(3);
      unmount();
    }
  });

  it('keeps every option out of the tab sequence', async () => {
    // The rows shipped as plain buttons, so Tab stepped through every option
    // before it reached the next control.
    const { container, getAllByRole } = render(MultiSelect, { props: { options } });
    await fireEvent.click(trigger(container));
    for (const row of getAllByRole('option')) {
      expect(row.getAttribute('tabindex')).toBe('-1');
    }
  });

  it('leaves the chip remove buttons their own keys', async () => {
    // The trigger took Enter from anything inside it, so a chip could not be
    // removed from the keyboard: the key opened the panel instead.
    const onchange = vi.fn();
    const { container, getByLabelText, queryAllByRole } = render(MultiSelect, {
      props: { options, value: ['a'], onchange },
    });
    const chip = getByLabelText('Remove Alpha');
    await fireEvent.keyDown(chip, { key: 'Enter' });
    expect(queryAllByRole('option')).toHaveLength(0);
    expect(container.querySelector('[role="listbox"]')).toBeNull();
  });
});

describe('where focus goes', () => {
  it('moves into the search box on open and hands it back on Escape', async () => {
    // The search box carried a bare autofocus attribute behind a suppressed
    // warning, so focus went into the panel with nothing to bring it back out.
    expect(source).not.toMatch(/svelte-ignore/);

    const { container, queryAllByRole } = render(MultiSelect, { props: { options } });
    const control = trigger(container);
    await fireEvent.click(control);
    expect(searchBox(container).hasAttribute('autofocus')).toBe(false);
    expect(document.activeElement).toBe(searchBox(container));

    await fireEvent.keyDown(searchBox(container), { key: 'Escape' });
    expect(queryAllByRole('option')).toHaveLength(0);
    expect(document.activeElement).toBe(control);
  });

  it('hands it back on Tab, rather than into a panel that is closing', async () => {
    const { container, queryAllByRole } = render(MultiSelect, { props: { options } });
    const control = trigger(container);
    await fireEvent.click(control);

    await fireEvent.keyDown(searchBox(container), { key: 'Tab' });
    expect(queryAllByRole('option')).toHaveLength(0);
    expect(document.activeElement).toBe(control);
  });

  it('stays on the trigger when the field has no search box', async () => {
    const { container } = render(MultiSelect, { props: { options, searchable: false } });
    const control = trigger(container);
    control.focus();
    await fireEvent.click(control);
    expect(container.querySelector('input[role="combobox"]')).toBeNull();
    expect(document.activeElement).toBe(control);
  });
});

describe('dismissal', () => {
  it('closes on a pointer press outside the field', async () => {
    const { container, queryAllByRole } = render(MultiSelect, { props: { options } });
    await fireEvent.click(trigger(container));
    await fireEvent.pointerDown(document.body);
    expect(queryAllByRole('option')).toHaveLength(0);
  });

  it('stops Escape from reaching a modal around it', async () => {
    // Unstopped, one press closed the list and the modal holding it. Consumed
    // while closed, Escape would never reach the modal at all.
    const outer = vi.fn();
    document.addEventListener('keydown', outer);
    try {
      const { container, queryAllByRole } = render(MultiSelect, { props: { options } });
      const control = trigger(container);
      await fireEvent.click(control);

      await fireEvent.keyDown(searchBox(container), { key: 'Escape' });
      expect(queryAllByRole('option')).toHaveLength(0);
      expect(outer).not.toHaveBeenCalled();

      await fireEvent.keyDown(control, { key: 'Escape' });
      expect(outer).toHaveBeenCalledTimes(1);
    } finally {
      document.removeEventListener('keydown', outer);
    }
  });

  it('empties the query it was dismissed with', async () => {
    const { container, getAllByRole } = render(MultiSelect, { props: { options } });
    const control = trigger(container);
    await fireEvent.click(control);
    await fireEvent.input(searchBox(container), { target: { value: 'gam' } });
    expect(getAllByRole('option')).toHaveLength(1);

    await fireEvent.keyDown(searchBox(container), { key: 'Escape' });
    await fireEvent.click(control);
    expect(searchBox(container).value).toBe('');
    expect(getAllByRole('option')).toHaveLength(3);
  });
});

describe('matching', () => {
  it('reads the keywords an option carries', async () => {
    const { container, getAllByRole } = render(MultiSelect, { props: { options: AIRPORTS } });
    await fireEvent.click(trigger(container));
    await fireEvent.input(searchBox(container), { target: { value: 'switz' } });
    const rows = getAllByRole('option');
    expect(rows).toHaveLength(1);
    expect(rows[0].textContent).toContain('Zurich');
  });

  it('folds the accent off a label rather than comparing raw code points', async () => {
    const { container, getAllByRole } = render(MultiSelect, { props: { options: AIRPORTS } });
    await fireEvent.click(trigger(container));
    await fireEvent.input(searchBox(container), { target: { value: 'geneve' } });
    expect(getAllByRole('option')[0].textContent).toContain('Genève');
  });

  it('takes a matcher from the caller', async () => {
    const byValue: FilterFn<ListOption> = (option, ctx) => option.value.startsWith(ctx.needle);
    const { container, getAllByRole } = render(MultiSelect, {
      props: { options, filter: byValue },
    });
    await fireEvent.click(trigger(container));
    await fireEvent.input(searchBox(container), { target: { value: 'c' } });
    const rows = getAllByRole('option');
    expect(rows).toHaveLength(1);
    expect(rows[0].textContent).toContain('Gamma');
  });

  it('leaves a list the caller has already narrowed alone', async () => {
    const { container, getAllByRole } = render(MultiSelect, {
      props: { options, filter: false },
    });
    await fireEvent.click(trigger(container));
    await fireEvent.input(searchBox(container), { target: { value: 'zzz' } });
    expect(getAllByRole('option')).toHaveLength(3);
  });
});

describe('the search a host can read', () => {
  /** Props whose query the control writes back, the way bind:query does. */
  function bound(extra: Record<string, unknown> = {}) {
    const host = { query: '' };
    const props = {
      options,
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

  it('reports every keystroke in the search box', async () => {
    const { host, props } = bound();
    const { container } = render(MultiSelect, { props });
    await fireEvent.click(trigger(container));
    await fireEvent.input(searchBox(container), { target: { value: 'ga' } });
    expect(host.query).toBe('ga');
    await fireEvent.input(searchBox(container), { target: { value: 'gam' } });
    expect(host.query).toBe('gam');
  });

  it('reports the empty search it resets to on close', async () => {
    const { host, props } = bound();
    const { container } = render(MultiSelect, { props });
    await fireEvent.click(trigger(container));
    await fireEvent.input(searchBox(container), { target: { value: 'gam' } });
    expect(host.query).toBe('gam');
    await fireEvent.keyDown(searchBox(container), { key: 'Escape' });
    expect(host.query).toBe('');
  });

  it('draws exactly the rows a host narrowed for the search', async () => {
    // Beta matches nothing in 'zz', so only the host's list can put it here.
    const { host, props } = bound({ filter: false });
    const { container, getAllByRole, rerender } = render(MultiSelect, { props });
    await fireEvent.click(trigger(container));
    await fireEvent.input(searchBox(container), { target: { value: 'zz' } });
    expect(host.query).toBe('zz');
    await rerender({ options: [options[1]] });
    const rows = getAllByRole('option');
    expect(rows).toHaveLength(1);
    expect(rows[0].textContent).toContain('Beta');
  });
});

describe('the parts it no longer owns', () => {
  it('shares one option type with Autocomplete rather than declaring a second', () => {
    // The interface was written out in both files, character for character.
    // It lives in the listbox module now, beside the item it extends.
    expect(source).toContain("import type { ListOption } from '../internal/listbox.svelte.js'");
    expect(source).not.toMatch(/interface Option\b/);
  });

  it('spells no filter expression of its own', () => {
    expect(source).toContain('applyFilter(');
    expect(source).not.toMatch(/toLowerCase\(\)/);
  });

  it('registers no document listener of its own', () => {
    // The dismiss effect was byte identical in three components, and each copy
    // left its capture listener on the document when the field unmounted open.
    expect(source).not.toMatch(/document\.addEventListener/);
    expect(source).toContain('use:anchor');
  });

  it('draws every panel class from the shared constants', () => {
    expect(source).toContain("from '../internal/panel.js'");
    expect(source).not.toMatch(/max-h-60|shadow-2xl/);
  });
});

describe('MultiSelect required marker', () => {
  it('states the requirement on the trigger, not in its accessible name', () => {
    // The marker carried aria-label="required" inside the label the trigger
    // names itself from, so the field announced as "Tags required". The trigger
    // is a div, not a form control, so aria-required is what it can carry.
    const { container, getByRole } = render(MultiSelect, {
      props: { label: 'Tags', options, required: true },
    });
    expect(getByRole('combobox', { name: 'Tags' })).toBeTruthy();
    const trigger = container.querySelector('[role="combobox"]') as HTMLElement;
    expect(trigger.getAttribute('aria-required')).toBe('true');
    const marker = container.querySelector('label span') as HTMLElement;
    expect(marker.textContent).toBe('*');
    expect(marker.getAttribute('aria-hidden')).toBe('true');
    expect(marker.hasAttribute('aria-label')).toBe(false);
  });
});

describe("a chip's remove button", () => {
  it('puts no control inside the combobox', () => {
    // A remove button inside role="combobox" is a control nested in a
    // control. The chips sit beside the combobox in the field instead.
    const { container, getByLabelText } = render(MultiSelect, {
      props: { options, value: ['a', 'b'] },
    });
    const combobox = trigger(container);
    expect(combobox.querySelector('button, a, input, select, textarea, [tabindex]')).toBeNull();
    expect(combobox.contains(getByLabelText('Remove Alpha'))).toBe(false);
    expect(combobox.textContent).toContain('Alpha, Beta');
  });

  it('opens from a press anywhere on the field, with focus on the combobox', async () => {
    // With a search box, focus moves on into it, so this field has none.
    const { container, getByLabelText } = render(MultiSelect, {
      props: { options, value: ['a'], searchable: false },
    });
    const chip = getByLabelText('Remove Alpha').parentElement as HTMLElement;
    await fireEvent.click(chip);
    expect(trigger(container).getAttribute('aria-expanded')).toBe('true');
    expect(document.activeElement).toBe(trigger(container));
  });

  it('puts the combobox first in the tab order, ahead of the remove buttons', () => {
    // Tab from the label landed on "Remove Alpha", and Enter there deleted a
    // value before the reader had reached the field.
    const { container } = render(MultiSelect, {
      props: { label: 'Tags', options, value: ['a', 'b'] },
    });
    const stops = [
      ...container.querySelectorAll<HTMLElement>(
        'button:not([disabled]), input:not([disabled]), [tabindex]:not([tabindex="-1"])',
      ),
    ].filter((el) => el.tabIndex >= 0);
    expect(stops[0]).toBe(trigger(container));
    expect(stops.slice(1).map((el) => el.getAttribute('aria-label'))).toEqual([
      'Remove Alpha',
      'Remove Beta',
    ]);
  });

  it('draws the field in the order Tab reaches it', () => {
    // The combobox came first in the markup and was drawn after the chips by
    // a flex order, so Tab went to the end of the row and then back to its
    // start. The combobox now spans the frame as the field itself, and the
    // chips sit on it in the order Tab reaches their remove buttons.
    const { container } = render(MultiSelect, {
      props: { label: 'Tags', options, value: ['a', 'b'] },
    });
    const combobox = trigger(container);
    const frame = combobox.parentElement as HTMLElement;
    expect(frame.firstElementChild).toBe(combobox);
    const reordered = [frame, ...frame.querySelectorAll('*')].flatMap((el) =>
      [...el.classList].filter((c) => /(^|:)order-/.test(c)),
    );
    expect(reordered).toEqual([]);
    expect(frame.classList).toContain('relative');
    expect(combobox.classList).toContain('absolute');
    expect(combobox.classList).toContain('inset-0');
  });

  it('removes nothing and offers no remove stop while disabled', async () => {
    const onchange = vi.fn();
    const { getByLabelText } = render(MultiSelect, {
      props: { options, value: ['a'], disabled: true, onchange },
    });
    const remove = getByLabelText('Remove Alpha') as HTMLButtonElement;
    expect(remove.tabIndex).toBe(-1);
    await fireEvent.click(remove);
    expect(onchange).not.toHaveBeenCalled();
  });

  it('hands focus to the combobox after a remove', async () => {
    // The button the reader pressed is gone, and focus would fall to the body.
    const { container, getByLabelText } = render(MultiSelect, {
      props: { options, value: ['a', 'b'] },
    });
    const remove = getByLabelText('Remove Alpha');
    remove.focus();
    await fireEvent.click(remove);
    expect(document.activeElement).toBe(trigger(container));
  });

  it('has a target that clears 24px', () => {
    // SC 2.5.8 at AA. The button sits inside the trigger, so the spacing
    // exception cannot apply to it. jsdom lays nothing out, so the box is
    // computed from what the markup states: a 12px glyph inside 6px of padding
    // on each side is 24px square.
    const { getByLabelText } = render(MultiSelect, { props: { options, value: ['a'] } });
    const button = getByLabelText('Remove Alpha');
    const glyph = Number(button.querySelector('svg')?.getAttribute('width'));
    expect(button.className).toContain('p-1.5');
    expect(glyph + 2 * 6).toBeGreaterThanOrEqual(24);
  });

  it('lays the chip out as it did before the target grew', () => {
    // The button is in normal flow here, so the padding comes straight back off
    // on both axes and the chip keeps its size and its gaps.
    const { getByLabelText } = render(MultiSelect, { props: { options, value: ['a'] } });
    expect(getByLabelText('Remove Alpha').className).toContain('-m-1.5');
  });
});

describe('a server search', () => {
  const PAGE: ListOption[] = [
    { value: 'a', label: 'Alpha' },
    { value: 'b', label: 'Beta' },
  ];
  const FOUND: ListOption[] = [
    { value: 'x', label: 'Xenon' },
    { value: 'y', label: 'Yttrium' },
  ];

  const chipLabels = (container: HTMLElement): string[] =>
    Array.from(container.querySelectorAll('button[aria-label^="Remove "]')).map((b) =>
      (b.getAttribute('aria-label') ?? '').replace(/^Remove /, ''),
    );

  it('reports the typed text to the host', async () => {
    const onquery = vi.fn();
    const { container } = render(MultiSelect, {
      props: { options: PAGE, filter: false, onquery },
    });
    await fireEvent.click(trigger(container));
    await fireEvent.input(searchBox(container), { target: { value: 'x' } });
    await fireEvent.input(searchBox(container), { target: { value: 'xe' } });
    expect(onquery.mock.calls).toEqual([['x'], ['xe']]);
  });

  it('reports an empty query once a typed one is put away', async () => {
    const onquery = vi.fn();
    const { container } = render(MultiSelect, {
      props: { options: PAGE, filter: false, onquery },
    });
    await fireEvent.click(trigger(container));
    await fireEvent.input(searchBox(container), { target: { value: 'xe' } });
    await fireEvent.keyDown(searchBox(container), { key: 'Escape' });
    expect(onquery.mock.calls).toEqual([['xe'], ['']]);
  });

  it('reports nothing on close when no query was typed', async () => {
    const onquery = vi.fn();
    const { container } = render(MultiSelect, {
      props: { options: PAGE, filter: false, onquery },
    });
    await fireEvent.click(trigger(container));
    await fireEvent.keyDown(searchBox(container), { key: 'Escape' });
    expect(onquery).not.toHaveBeenCalled();
  });

  it('reports one empty query when an erased query is put away', async () => {
    const onquery = vi.fn();
    const { container } = render(MultiSelect, {
      props: { options: PAGE, filter: false, onquery },
    });
    await fireEvent.click(trigger(container));
    await fireEvent.input(searchBox(container), { target: { value: 'x' } });
    await fireEvent.input(searchBox(container), { target: { value: '' } });
    await fireEvent.keyDown(searchBox(container), { key: 'Escape' });
    expect(onquery.mock.calls).toEqual([['x'], ['']]);
  });

  it('picks nothing on Enter before the results arrive', async () => {
    // The old rows stay in the list until the host answers, and the first of
    // them was active, so Enter took a row the query had ruled out.
    const onchange = vi.fn();
    const { container } = render(MultiSelect, {
      props: { options: PAGE, filter: false, onquery: () => {}, onchange },
    });
    await fireEvent.click(trigger(container));
    const search = searchBox(container);
    await fireEvent.input(search, { target: { value: 'xe' } });
    expect(search.getAttribute('aria-activedescendant')).toBeNull();
    await fireEvent.keyDown(search, { key: 'Enter' });
    expect(onchange).not.toHaveBeenCalled();
  });

  it('makes the first result active once the results arrive', async () => {
    const onchange = vi.fn();
    const { container, getAllByRole, rerender } = render(MultiSelect, {
      props: { options: PAGE, filter: false, onquery: () => {}, onchange },
    });
    await fireEvent.click(trigger(container));
    const search = searchBox(container);
    await fireEvent.input(search, { target: { value: 'y' } });
    await rerender({ loading: true });
    expect(search.getAttribute('aria-activedescendant')).toBeNull();
    await rerender({ options: FOUND, loading: false });
    expect(search.getAttribute('aria-activedescendant')).toBe(getAllByRole('option')[0].id);
    await fireEvent.keyDown(search, { key: 'Enter' });
    expect(onchange).toHaveBeenCalledWith(['x']);
  });

  it('lets no stale row be chosen while a search runs', async () => {
    const onchange = vi.fn();
    const { container, getByText, rerender } = render(MultiSelect, {
      props: { options: PAGE, filter: false, onquery: () => {}, onchange },
    });
    await fireEvent.click(trigger(container));
    const search = searchBox(container);
    await fireEvent.input(search, { target: { value: 'x' } });
    await rerender({ loading: true });
    await fireEvent.keyDown(search, { key: 'ArrowDown' });
    await fireEvent.keyDown(search, { key: 'Enter' });
    await fireEvent.click(getByText('Alpha'));
    expect(onchange).not.toHaveBeenCalled();
    const stale = getByText('Alpha').closest('[role="option"]') as HTMLElement;
    expect(stale.getAttribute('aria-disabled')).toBe('true');
    expect(stale.className).toContain(PANEL_OPTION_DISABLED);
  });

  it('draws a loading row and no empty row while a search runs', async () => {
    vi.useFakeTimers();
    try {
      const { container, queryByText, rerender } = render(MultiSelect, {
        props: { options: PAGE, filter: false, noun: 'tags', onquery: () => {} },
      });
      await fireEvent.click(trigger(container));
      await fireEvent.input(searchBox(container), { target: { value: 'zz' } });
      await rerender({ options: [], loading: true });

      const list = container.querySelector('[role="listbox"]') as HTMLElement;
      expect(queryByText('No tags match')).toBeNull();
      await vi.advanceTimersByTimeAsync(999);
      expect(queryByText('Loading tags')).toBeNull();
      expect(list.getAttribute('aria-busy')).toBeNull();
      await vi.advanceTimersByTimeAsync(1);
      expect(queryByText('Loading tags')).toBeTruthy();
      expect(list.getAttribute('aria-busy')).toBe('true');

      await rerender({ loading: false });
      expect(queryByText('Loading tags')).toBeNull();
      expect(queryByText('No tags match')).toBeTruthy();
      expect(list.getAttribute('aria-busy')).toBeNull();
    } finally {
      vi.useRealTimers();
    }
  });

  it('keeps its default copy for a host that names no noun', async () => {
    const { container, getByText, rerender } = render(MultiSelect, {
      props: { options: [], filter: false },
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

  it('keeps the chip of a value picked from results the host then replaced', async () => {
    const onchange = vi.fn();
    const { container, getByText, rerender } = render(MultiSelect, {
      props: { options: PAGE, value: ['a'], filter: false, onquery: () => {}, onchange },
    });
    await fireEvent.click(trigger(container));
    await fireEvent.input(searchBox(container), { target: { value: 'xe' } });
    await rerender({ options: FOUND });
    await fireEvent.click(getByText('Xenon'));
    await fireEvent.keyDown(searchBox(container), { key: 'Escape' });
    // The host holds the value it was told about and passes it back.
    await rerender({ options: PAGE, value: onchange.mock.lastCall?.[0] });
    expect(chipLabels(container)).toEqual(['Alpha', 'Xenon']);
    expect(trigger(container).textContent).toContain('Alpha, Xenon');
  });

  it('shows the labels the host gives for values outside the options', () => {
    const { container } = render(MultiSelect, {
      props: {
        options: PAGE,
        value: ['y', 'a'],
        valueLabels: { y: 'Yttrium' },
        filter: false,
        onquery: () => {},
      },
    });
    expect(chipLabels(container)).toEqual(['Yttrium', 'Alpha']);
  });

  it('prefers the label the host gives over one it remembers', async () => {
    const { container, getByText, rerender } = render(MultiSelect, {
      props: { options: [{ value: 'x', label: 'Xenon' }], filter: false, onquery: () => {} },
    });
    await fireEvent.click(trigger(container));
    await fireEvent.click(getByText('Xenon'));
    await rerender({ options: [], value: ['x'], valueLabels: { x: 'Xenon renamed' } });
    expect(chipLabels(container)).toEqual(['Xenon renamed']);
  });

  it('keeps the chips in the order they were picked while the results change', async () => {
    // The options change on every keystroke. Chips drawn in their order would
    // trade places while the reader types.
    const { container, rerender } = render(MultiSelect, {
      props: { options: PAGE, value: ['b', 'a'], filter: false, onquery: () => {} },
    });
    expect(chipLabels(container)).toEqual(['Beta', 'Alpha']);
    await rerender({ options: [PAGE[1], PAGE[0]] });
    expect(chipLabels(container)).toEqual(['Beta', 'Alpha']);
  });

  it('keeps the chips in option order for a host with no server search', () => {
    const { container } = render(MultiSelect, {
      props: { options: PAGE, value: ['b', 'a'] },
    });
    expect(chipLabels(container)).toEqual(['Alpha', 'Beta']);
  });

  it('keeps the chip of a picked row the host drops, with no server search', async () => {
    const onchange = vi.fn();
    const { container, getByText, rerender } = render(MultiSelect, {
      props: { options: PAGE, onchange },
    });
    await fireEvent.click(trigger(container));
    await fireEvent.click(getByText('Beta'));
    // The host holds the value it was told about and passes it back.
    await rerender({ options: [PAGE[0]], value: onchange.mock.lastCall?.[0] });
    expect(chipLabels(container)).toEqual(['Beta']);
  });

  it('leaves the active row where it is when the host rebuilds the options after a pick', async () => {
    // The list stays open for the next pick. Landing on the first result
    // again on every new options array threw the keyboard back to the top.
    const onchange = vi.fn();
    const { container, getAllByRole, rerender } = render(MultiSelect, {
      props: { options: PAGE, filter: false, onquery: () => {}, onchange },
    });
    await fireEvent.click(trigger(container));
    const search = searchBox(container);
    await fireEvent.input(search, { target: { value: 'y' } });
    await rerender({ options: FOUND });
    await fireEvent.keyDown(search, { key: 'ArrowDown' });
    expect(search.getAttribute('aria-activedescendant')).toBe(getAllByRole('option')[1].id);
    await fireEvent.keyDown(search, { key: 'Enter' });
    expect(onchange).toHaveBeenCalledWith(['y']);
    await rerender({ options: FOUND.map((option) => ({ ...option })), value: ['y'] });
    expect(search.getAttribute('aria-activedescendant')).toBe(getAllByRole('option')[1].id);
  });

  it('posts every chosen value, with a label or without', () => {
    const { container } = render(MultiSelect, {
      props: { options: PAGE, value: ['a', 'q'], name: 'tags', filter: false },
    });
    const posted = Array.from(
      container.querySelectorAll<HTMLInputElement>('input[type="hidden"][name="tags"]'),
    ).map((input) => input.value);
    expect(posted).toEqual(['a', 'q']);
  });
});

describe('MultiSelect named by a label outside it', () => {
  // A form that draws the field's label itself names the trigger by that
  // label's id. Unnamed, the trigger is a combobox read with no name.
  function withOutsideLabel(own?: string) {
    const label = document.createElement('span');
    label.id = 'tags-label';
    label.textContent = 'Tags';
    document.body.append(label);
    const view = render(MultiSelect, {
      props: { options, label: own, labelledby: 'tags-label' },
    });
    return { ...view, done: () => label.remove() };
  }

  it('names its trigger by that label', () => {
    const { container, getByRole, done } = withOutsideLabel();
    expect(trigger(container).getAttribute('aria-labelledby')).toBe('tags-label');
    expect(getByRole('combobox', { name: 'Tags' })).toBe(trigger(container));
    done();
  });

  it('names its search box by that label too', async () => {
    const { container, getByRole, done } = withOutsideLabel();
    await fireEvent.click(trigger(container));
    expect(getByRole('combobox', { name: 'Search Tags' })).toBe(searchBox(container));
    done();
  });

  it('draws no label of its own beside it, so what shows is what is read', () => {
    // A visible label that differs from the spoken name fails WCAG 2.5.3.
    const { container, queryByText, done } = withOutsideLabel('Labels');
    expect(queryByText('Labels')).toBeNull();
    expect(container.querySelector(`#${trigger(container).id}-label`)).toBeNull();
    expect(trigger(container).getAttribute('aria-labelledby')).toBe('tags-label');
    done();
  });

  it('names its trigger by its own label without one', () => {
    const { container } = render(MultiSelect, { props: { options, label: 'Labels' } });
    const id = trigger(container).id;
    expect(trigger(container).getAttribute('aria-labelledby')).toBe(`${id}-label`);
  });
});
