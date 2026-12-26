import { cleanup, fireEvent, render, within } from '@testing-library/svelte';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { createRawSnippet, tick } from 'svelte';
import type { BoardColumn } from '../internal/board.js';
import Board from './Board.svelte';

afterEach(cleanup);

type Card = { id: string; label: string };

const cards = (...labels: string[]): Card[] =>
  labels.map((label) => ({ id: label.toLowerCase(), label }));

const COLUMNS = (): BoardColumn<Card>[] => [
  { id: 'draft', label: 'Draft', count: 3, cards: cards('Sale', 'Shoes', 'Hours') },
  { id: 'review', label: 'In review', count: 2, cards: cards('Coats', 'Returns') },
  { id: 'live', label: 'Published', count: 0, cards: [] },
];

const card = createRawSnippet((item: () => Card) => ({
  render: () => `<a href="#${item().id}">${item().label}</a>`,
}));

/** A promise a case settles itself, as a caller's request does. */
function deferred() {
  let resolve!: () => void;
  let reject!: (reason?: unknown) => void;
  const promise = new Promise<void>((yes, no) => ([resolve, reject] = [yes, no]));
  return { promise, resolve, reject };
}

/** Lets an answer land and its sentence follow, two frames after the focus. */
async function settled() {
  await new Promise((resolve) => setTimeout(resolve));
  await new Promise((resolve) => requestAnimationFrame(() => requestAnimationFrame(resolve)));
  await tick();
}

function setup(
  props: Partial<{
    columns: BoardColumn<Card>[];
    onmove: (move: unknown) => Promise<void> | void;
    onloadmore: (column: string) => Promise<void> | void;
    level: 2 | 3;
    targets: (card: Card, from: string) => string[];
    reorder: boolean;
    readonly: boolean;
  }> = {},
) {
  const onmove = vi.fn(props.onmove ?? (() => {}));
  const result = render(Board<Card>, {
    props: { columns: COLUMNS(), label: 'Pages by status', card, ...props, onmove },
  });
  const column = (name: string) =>
    result.getByRole('group', { name: new RegExp(`^${name}, [\\d,]+ cards?$`) });
  return {
    ...result,
    onmove,
    column,
    order: () =>
      ['Draft', 'In review', 'Published'].map((name) =>
        within(column(name))
          .queryAllByRole('link')
          .map((a) => a.textContent)
          .join(' '),
      ),
    count: (name: string) => column(name).querySelector('h2 + *')?.textContent?.trim(),
    handle: (name: string) => result.getByRole('button', { name: `Move ${name}` }),
    said: () => result.container.querySelector('[aria-live="polite"]')?.textContent?.trim(),
  };
}

const alt = (key: string, extra: Partial<KeyboardEventInit> = {}) => ({
  key,
  altKey: true,
  ...extra,
});

describe('Board', () => {
  it('names the board, each column and every handle, and shows the count it is given', () => {
    const columns = COLUMNS();
    columns[0].count = 1204;
    const { getByRole, column, handle, count } = setup({ columns });
    expect(getByRole('group', { name: 'Pages by status' })).toBeTruthy();
    expect(within(column('Draft')).getByRole('heading', { name: 'Draft' })).toBeTruthy();
    expect(count('Draft')).toBe('1,204');
    expect(count('Published')).toBe('0');
    const how = document.getElementById(handle('Sale').getAttribute('aria-describedby')!);
    expect(how?.textContent?.trim()).toBe(
      'Press Alt with an arrow key to move a card, or Enter for a menu.',
    );
  });

  it('names a column once, by its heading and its count', () => {
    const columns = COLUMNS();
    columns[2] = { ...columns[2], count: 1, cards: cards('News') };
    const { getAllByRole, getByRole } = setup({ columns });
    expect(getByRole('group', { name: 'Draft, 3 cards' })).toBeTruthy();
    expect(getByRole('group', { name: 'Published, 1 card' })).toBeTruthy();
    for (const list of getAllByRole('list')) {
      expect(list.hasAttribute('aria-labelledby') || list.hasAttribute('aria-label')).toBe(false);
    }
  });

  it('heads its columns at the level the page needs', () => {
    expect(setup().getAllByRole('heading', { level: 2 })).toHaveLength(3);
    cleanup();
    expect(setup({ level: 3 }).getAllByRole('heading', { level: 3 })).toHaveLength(3);
  });

  it('asks for a move to the next column on Alt+ArrowRight and keeps the focus on the card', async () => {
    const { handle, order, count, onmove, said } = setup();
    handle('Shoes').focus();
    await fireEvent.keyDown(handle('Shoes'), alt('ArrowRight'));
    await settled();
    expect(onmove).toHaveBeenCalledExactlyOnceWith({
      card: { id: 'shoes', label: 'Shoes' },
      from: 'draft',
      to: 'review',
      index: 1,
    });
    expect(order()).toEqual(['Sale Hours', 'Coats Shoes Returns', '']);
    expect([count('Draft'), count('In review')]).toEqual(['2', '3']);
    expect(document.activeElement).toBe(handle('Shoes'));
    expect(said()).toBe('Shoes moved to position 2 of 3 in In review.');
  });

  it('moves a card within its column on Alt+ArrowDown and Alt+ArrowUp', async () => {
    const { handle, order, onmove, said } = setup();
    handle('Sale').focus();
    await fireEvent.keyDown(handle('Sale'), alt('ArrowDown'));
    await settled();
    expect(order()[0]).toBe('Shoes Sale Hours');
    expect(onmove).toHaveBeenLastCalledWith(
      expect.objectContaining({ from: 'draft', to: 'draft', index: 1 }),
    );
    expect(said()).toBe('Sale moved to position 2 of 3 in Draft.');
    expect(document.activeElement).toBe(handle('Sale'));
    await fireEvent.keyDown(handle('Sale'), alt('ArrowUp'));
    await settled();
    expect(order()[0]).toBe('Sale Shoes Hours');
  });

  it('says nothing about a move until it is answered, and shows the card waiting', async () => {
    const answer = deferred();
    const { handle, order, said } = setup({ onmove: () => answer.promise });
    await fireEvent.keyDown(handle('Sale'), alt('ArrowRight'));
    await settled();
    expect(order()).toEqual(['Shoes Hours', 'Sale Coats Returns', '']);
    expect(said()).toBe('');
    expect(handle('Sale').getAttribute('aria-busy')).toBe('true');
    answer.resolve();
    await settled();
    expect(said()).toBe('Sale moved to position 1 of 3 in In review.');
    expect(handle('Sale').hasAttribute('aria-busy')).toBe(false);
  });

  it('puts a refused card back where it was and shows why as a failure', async () => {
    const answer = deferred();
    const { handle, order, count, said, getByRole, queryByRole, container } = setup({
      onmove: () => answer.promise,
    });
    handle('Shoes').focus();
    await fireEvent.keyDown(handle('Shoes'), alt('ArrowRight'));
    await settled();
    expect(queryByRole('alert')).toBeNull();
    answer.reject(new Error('Only an editor can start a review.'));
    await settled();
    expect(order()).toEqual(['Sale Shoes Hours', 'Coats Returns', '']);
    expect([count('Draft'), count('In review')]).toEqual(['3', '2']);
    expect(getByRole('alert').textContent).toContain('Could not move Shoes.');
    expect(getByRole('alert').textContent).toContain('Only an editor can start a review.');
    expect(said()).toBe('Shoes is back at position 2 of 3 in Draft.');
    expect(container.textContent).not.toContain('Shoes moved to');
    expect(document.activeElement).toBe(handle('Shoes'));
  });

  it.each([
    ['the connection drops', new TypeError('Failed to fetch')],
    ['the caller gives no reason', undefined],
  ])('claims nothing about the change when %s', async (_name, reason) => {
    const { handle, order, said, getByRole } = setup({ onmove: () => Promise.reject(reason) });
    handle('Shoes').focus();
    await fireEvent.keyDown(handle('Shoes'), alt('ArrowRight'));
    await settled();
    expect(order()[0]).toBe('Sale Shoes Hours');
    const alert = getByRole('alert').textContent;
    expect(alert).toContain('Could not confirm the move of Shoes.');
    expect(alert).toContain('Check whether your change was saved, then try again.');
    expect(alert).not.toContain('fetch');
    // The move may have been saved, so no sentence says where the card is.
    expect(said()).toBe('');
    expect(document.activeElement).toBe(handle('Shoes'));
  });

  it('keeps a refusal until it is closed or the same card is moved again', async () => {
    let refuse = true;
    const onmove = () => (refuse ? Promise.reject('Not yet.') : Promise.resolve());
    const { handle, getByRole, queryByRole } = setup({ onmove });
    await fireEvent.keyDown(handle('Sale'), alt('ArrowRight'));
    await settled();
    await fireEvent.click(within(getByRole('alert')).getByRole('button', { name: 'Close' }));
    expect(queryByRole('alert')).toBeNull();
    await fireEvent.keyDown(handle('Sale'), alt('ArrowRight'));
    await settled();
    expect(getByRole('alert')).toBeTruthy();
    refuse = false;
    await fireEvent.keyDown(handle('Sale'), alt('ArrowRight'));
    await settled();
    expect(queryByRole('alert')).toBeNull();
  });

  it('leaves the focus alone when the reader has moved on before a refusal', async () => {
    const answer = deferred();
    const { handle } = setup({ onmove: () => answer.promise });
    handle('Sale').focus();
    await fireEvent.keyDown(handle('Sale'), alt('ArrowRight'));
    await settled();
    handle('Hours').focus();
    answer.reject('Not yet.');
    await settled();
    expect(document.activeElement).toBe(handle('Hours'));
  });

  it('takes one card back and leaves the others, whatever order the answers come in', async () => {
    const answers = [deferred(), deferred()];
    let asked = 0;
    const { handle, order } = setup({ onmove: () => answers[asked++].promise });
    await fireEvent.keyDown(handle('Sale'), alt('ArrowRight'));
    await fireEvent.keyDown(handle('Shoes'), alt('ArrowRight'));
    await settled();
    expect(order()).toEqual(['Hours', 'Shoes Sale Coats Returns', '']);
    answers[1].resolve();
    await settled();
    expect(order()).toEqual(['Hours', 'Shoes Sale Coats Returns', '']);
    answers[0].reject('Not yet.');
    await settled();
    expect(order()).toEqual(['Sale Hours', 'Shoes Coats Returns', '']);
  });

  it('keeps the order a reload brings while the move was waiting', async () => {
    const answer = deferred();
    const { handle, order, count, rerender } = setup({ onmove: () => answer.promise });
    await fireEvent.keyDown(handle('Sale'), alt('ArrowRight'));
    await settled();
    await rerender({
      columns: [
        { id: 'draft', label: 'Draft', count: 2, cards: cards('Shoes', 'Hours') },
        { id: 'review', label: 'In review', count: 3, cards: cards('Coats', 'Returns', 'Sale') },
        { id: 'live', label: 'Published', count: 0, cards: [] },
      ],
    });
    answer.resolve();
    await settled();
    expect(order()).toEqual(['Shoes Hours', 'Coats Returns Sale', '']);
    expect(count('In review')).toBe('3');
  });

  it('refuses a second move of a card that is still waiting', async () => {
    const { handle, onmove, said } = setup({ onmove: () => new Promise<void>(() => {}) });
    await fireEvent.keyDown(handle('Sale'), alt('ArrowRight'));
    await settled();
    await fireEvent.keyDown(handle('Sale'), alt('ArrowRight'));
    expect(onmove).toHaveBeenCalledOnce();
    expect(said()).toBe('Sale is still being moved.');
  });

  it.each([
    ['Sale', 'ArrowUp', 'Sale is already first in Draft.'],
    ['Hours', 'ArrowDown', 'Hours is already last in Draft.'],
    ['Sale', 'ArrowLeft', 'Sale is already in the first column.'],
  ])(
    'says %s cannot go further on Alt+%s, and keeps the key from the page',
    async (name, key, text) => {
      const { handle, onmove, said } = setup();
      // Alt and the left arrow leave the page when nothing takes them.
      const passed = await fireEvent.keyDown(handle(name), alt(key));
      expect(passed).toBe(false);
      expect(said()).toBe(text);
      expect(onmove).not.toHaveBeenCalled();
    },
  );

  it('moves nothing on an arrow without Alt or with another modifier', async () => {
    const { handle, onmove } = setup();
    await fireEvent.keyDown(handle('Sale'), { key: 'ArrowRight' });
    await fireEvent.keyDown(handle('Sale'), alt('ArrowRight', { shiftKey: true }));
    expect(onmove).not.toHaveBeenCalled();
  });

  it('reaches every other column from the menu', async () => {
    const { handle, getAllByRole, getByRole, order } = setup();
    await fireEvent.click(handle('Hours'));
    expect(getAllByRole('menuitem').map((i) => i.textContent?.trim())).toEqual([
      'Move up',
      'Move down',
      'Move to In review',
      'Move to Published',
    ]);
    expect((getByRole('menuitem', { name: 'Move down' }) as HTMLButtonElement).disabled).toBe(true);
    await fireEvent.click(getByRole('menuitem', { name: 'Move to Published' }));
    await settled();
    expect(order()).toEqual(['Sale Shoes', 'Coats Returns', 'Hours']);
  });

  describe('the focus after a move the host answers', () => {
    /** The columns a reload brings once Shoes is in another column, every object new. */
    const reloaded = (to: 'review' | 'gone'): BoardColumn<Card>[] => [
      { id: 'draft', label: 'Draft', count: 2, cards: cards('Sale', 'Hours') },
      {
        id: 'review',
        label: 'In review',
        count: to === 'gone' ? 2 : 3,
        cards: to === 'gone' ? cards('Coats', 'Returns') : cards('Coats', 'Returns', 'Shoes'),
      },
      { id: 'live', label: 'Published', count: 0, cards: [] },
    ];

    /** Puts the focus on the page, as a framework does once it has applied a form's answer. */
    function resetFocus() {
      document.body.tabIndex = -1;
      document.body.focus();
      document.body.removeAttribute('tabindex');
      expect(document.activeElement).toBe(document.body);
    }

    async function fromMenu(view: ReturnType<typeof setup>) {
      await fireEvent.click(view.handle('Shoes'));
      await fireEvent.click(view.getByRole('menuitem', { name: 'Move to In review' }));
    }

    async function fromKeys(view: ReturnType<typeof setup>) {
      view.handle('Shoes').focus();
      await fireEvent.keyDown(view.handle('Shoes'), alt('ArrowRight'));
    }

    it.each([
      ['the menu', fromMenu],
      ['Alt and an arrow', fromKeys],
    ])('is on the handle after %s, though the reload took it to the page', async (_name, ask) => {
      const view = setup({
        onmove: async () => {
          await view.rerender({ columns: reloaded('review') });
          resetFocus();
        },
      });
      await ask(view);
      await settled();
      expect(view.order()[1]).toBe('Coats Returns Shoes');
      expect(document.activeElement).toBe(view.handle('Shoes'));
    });

    it.each([
      ['the menu', fromMenu],
      ['Alt and an arrow', fromKeys],
    ])('is on the handle after %s and a redraw that comes later', async (_name, ask) => {
      const view = setup();
      await ask(view);
      await settled();
      await view.rerender({ columns: [] });
      expect(document.activeElement).toBe(document.body);
      await view.rerender({ columns: reloaded('review') });
      expect(document.activeElement).toBe(view.handle('Shoes'));
    });

    it('is on the heading of the column the card went to once the card is gone', async () => {
      const view = setup({
        onmove: async () => {
          await view.rerender({ columns: reloaded('gone') });
          resetFocus();
        },
      });
      await fromKeys(view);
      await settled();
      expect(document.activeElement).toBe(view.getByRole('heading', { name: 'In review' }));
    });

    it('is on the heading of the column a refused card came from once the card is gone', async () => {
      const view = setup({ onmove: () => Promise.reject('Not yet.') });
      await fromKeys(view);
      await settled();
      expect(document.activeElement).toBe(view.handle('Shoes'));
      await view.rerender({ columns: reloaded('gone') });
      expect(document.activeElement).toBe(view.getByRole('heading', { name: 'Draft' }));
    });

    it('is not put on that heading again, nor the heading scrolled to, by a later redraw', async () => {
      const view = setup();
      await fromKeys(view);
      await settled();
      await view.rerender({ columns: reloaded('gone') });
      const heading = view.getByRole('heading', { name: 'In review' });
      expect(document.activeElement).toBe(heading);
      const focus = vi.spyOn(heading, 'focus');
      const scroll = (heading.scrollIntoView = vi.fn());
      await view.rerender({ columns: reloaded('gone') });
      expect(document.activeElement).toBe(heading);
      expect(focus).not.toHaveBeenCalled();
      expect(scroll).not.toHaveBeenCalled();
    });

    it('stays where the reader put it when a redraw comes later', async () => {
      const view = setup();
      await fromKeys(view);
      await settled();
      view.handle('Sale').focus();
      await view.rerender({ columns: [] });
      await view.rerender({ columns: reloaded('review') });
      expect(document.activeElement).toBe(document.body);
    });

    it('stays off the board once the reader has pressed somewhere else', async () => {
      const view = setup();
      await fromKeys(view);
      await settled();
      await fireEvent.pointerDown(document.body);
      resetFocus();
      await view.rerender({ columns: reloaded('review') });
      expect(document.activeElement).toBe(document.body);
    });
  });

  describe('with the columns each card may go to', () => {
    const targets = (item: Card, from: string) =>
      from === 'draft' && item.id !== 'hours' ? ['live'] : [];
    const items = (view: ReturnType<typeof setup>) =>
      view.getAllByRole('menuitem').map((i) => i.textContent?.trim());

    it('offers only those in the menu', async () => {
      const view = setup({ targets });
      await fireEvent.click(view.handle('Shoes'));
      expect(items(view)).toEqual(['Move up', 'Move down', 'Move to Published']);
    });

    it('asks once for each card on a redraw, and once for the menu', async () => {
      const asked = vi.fn(targets);
      const view = setup({ targets: asked, reorder: false });
      expect(asked).toHaveBeenCalledTimes(5);
      asked.mockClear();
      await view.rerender({ columns: COLUMNS() });
      expect(asked).toHaveBeenCalledTimes(5);
      asked.mockClear();
      await fireEvent.click(view.handle('Shoes'));
      expect(items(view)).toEqual(['Move to Published']);
      expect(asked).toHaveBeenCalledTimes(1);
    });

    it('goes past a withheld column on Alt+ArrowRight', async () => {
      const { handle, order, onmove } = setup({ targets });
      await fireEvent.keyDown(handle('Shoes'), alt('ArrowRight'));
      await settled();
      expect(onmove).toHaveBeenCalledExactlyOnceWith(
        expect.objectContaining({ from: 'draft', to: 'live' }),
      );
      expect(order()).toEqual(['Sale Hours', 'Coats Returns', 'Shoes']);
    });

    it('says so when no column on that side takes the card', async () => {
      const { handle, onmove, said } = setup({ targets });
      const passed = await fireEvent.keyDown(handle('Hours'), alt('ArrowRight'));
      expect(passed).toBe(false);
      expect(said()).toBe('Hours cannot move to a column on that side.');
      expect(onmove).not.toHaveBeenCalled();
    });

    it("leaves out the places within a column when the order is not the reader's", async () => {
      const view = setup({ targets, reorder: false });
      await fireEvent.click(view.handle('Shoes'));
      expect(items(view)).toEqual(['Move to Published']);
      await fireEvent.keyDown(view.handle('Shoes'), alt('ArrowDown'));
      expect(view.said()).toBe('Cards keep their order in Draft.');
      expect(view.onmove).not.toHaveBeenCalled();
      const how = document.getElementById(view.handle('Shoes').getAttribute('aria-describedby')!);
      expect(how?.textContent?.trim()).toBe(
        'Press Alt with the left or right arrow key to move a card, or Enter for a menu.',
      );
    });

    it("names the column alone when the order is not the reader's", async () => {
      const { handle, said } = setup({ reorder: false });
      await fireEvent.keyDown(handle('Shoes'), alt('ArrowRight'));
      await settled();
      expect(said()).toBe('Shoes moved to In review.');
    });

    it('says a card with nowhere to go cannot be moved', async () => {
      const view = setup({ targets, reorder: false });
      const how = document.getElementById(view.handle('Hours').getAttribute('aria-describedby')!);
      expect(how?.textContent?.trim()).toBe('This card cannot be moved.');
      await fireEvent.click(view.handle('Hours'));
      expect(items(view)).toEqual(['This card cannot be moved']);
      expect((view.getByRole('menuitem') as HTMLButtonElement).disabled).toBe(true);
    });
  });

  it('draws a read-only board with the cards and nothing that moves them', async () => {
    const { container, queryAllByRole, getByRole, order, onmove } = setup({ readonly: true });
    expect(order()).toEqual(['Sale Shoes Hours', 'Coats Returns', '']);
    expect(queryAllByRole('button')).toEqual([]);
    expect(container.querySelector('[data-handle]')).toBeNull();
    expect(container.textContent).not.toContain('Press Alt');
    const link = getByRole('link', { name: 'Sale' });
    // The key is the browser's again.
    expect(await fireEvent.keyDown(link, alt('ArrowRight'))).toBe(true);
    expect(onmove).not.toHaveBeenCalled();
  });

  it('takes the focus itself when read-only, so a key can scroll it', () => {
    const board = () => setup({ readonly: true }).getByRole('group', { name: 'Pages by status' });
    expect(board().getAttribute('tabindex')).toBe('0');
    cleanup();
    const editable = setup().getByRole('group', { name: 'Pages by status' });
    expect(editable.hasAttribute('tabindex')).toBe(false);
  });

  it('holds touch scrolling back only on a board whose cards can be lifted', () => {
    const listen = vi.spyOn(EventTarget.prototype, 'addEventListener');
    const blocking = () =>
      listen.mock.calls.filter(
        ([type, , options]) =>
          type === 'touchmove' && typeof options === 'object' && options?.passive === false,
      ).length;
    setup();
    expect(blocking()).toBe(1);
    cleanup();
    listen.mockClear();
    setup({ readonly: true });
    expect(blocking()).toBe(0);
    listen.mockRestore();
  });

  it('marks a column beside its heading and in its name', () => {
    const columns = COLUMNS();
    columns[1].mark = 'Removed option';
    const { getByRole, count } = setup({ columns });
    const marked = getByRole('group', { name: 'In review, Removed option, 2 cards' });
    expect(within(marked).getByText('Removed option')).toBeTruthy();
    expect(within(marked).getByRole('heading', { name: 'In review' })).toBeTruthy();
    expect(count('Draft')).toBe('3');
  });

  it('offers more cards while the count is past the ones it holds, and says how many came', async () => {
    const columns = COLUMNS();
    columns[0].count = 5;
    const onloadmore = vi.fn(async () => {
      const grown = COLUMNS();
      grown[0] = { ...grown[0], count: 5, cards: cards('Sale', 'Shoes', 'Hours', 'Gifts', 'Jobs') };
      await view.rerender({ columns: grown });
    });
    const view = setup({ columns, onloadmore });
    expect(view.queryByRole('button', { name: 'Load more in In review' })).toBeNull();
    const more = view.getByRole('button', { name: 'Load more in Draft' });
    more.focus();
    await fireEvent.click(more);
    await settled();
    expect(onloadmore).toHaveBeenCalledExactlyOnceWith('draft');
    expect(view.order()[0]).toBe('Sale Shoes Hours Gifts Jobs');
    expect(view.said()).toBe('2 more loaded in Draft.');
    expect(view.queryByRole('button', { name: 'Load more in Draft' })).toBeNull();
    expect(document.activeElement).toBe(view.handle('Gifts'));
  });

  it('draws a failed load as a failure and keeps the button', async () => {
    const columns = COLUMNS();
    columns[0].count = 5;
    const { getByRole } = setup({
      columns,
      onloadmore: () => Promise.reject(new TypeError('Failed to fetch')),
    });
    await fireEvent.click(getByRole('button', { name: 'Load more in Draft' }));
    await settled();
    expect(getByRole('alert').textContent).toContain('Could not load more.');
    expect(getByRole('alert').textContent).not.toContain('fetch');
    expect(getByRole('button', { name: 'Load more in Draft' })).toBeTruthy();
  });

  it('announces through a polite div that carries no status role', () => {
    const live = setup().container.querySelector('[aria-live]')!;
    expect(live.tagName).toBe('DIV');
    expect(live.getAttribute('aria-live')).toBe('polite');
    expect(live.hasAttribute('role')).toBe(false);
  });
});
