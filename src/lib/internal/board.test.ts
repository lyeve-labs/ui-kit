import { describe, expect, it } from 'vitest';
import { locate, place, refusalText, standing, type BoardColumn } from './board.js';

type Card = { id: string; label: string };

const card = (id: string): Card => ({ id, label: id.toUpperCase() });
const column = (id: string, ids: string, count = ids.length): BoardColumn<Card> => ({
  id,
  label: `Column ${id}`,
  count,
  cards: [...ids].map(card),
});
const order = (columns: BoardColumn<Card>[]) =>
  columns.map((c) => `${c.id}:${c.cards.map((i) => i.id).join('')}:${c.count}`).join(' ');

const BOARD = [column('x', 'abc', 40), column('y', 'de'), column('z', '')];

describe('place', () => {
  it.each([
    [
      'down its column',
      { card: 'a', from: 'x', to: 'x', index: 1, before: 'c' },
      'x:bac:40 y:de:2 z::0',
    ],
    [
      'to the end of its column',
      { card: 'a', from: 'x', to: 'x', index: 2, before: null },
      'x:bca:40 y:de:2 z::0',
    ],
    [
      'into another column',
      { card: 'b', from: 'x', to: 'y', index: 1, before: 'e' },
      'x:ac:39 y:dbe:3 z::0',
    ],
    [
      'into an empty column',
      { card: 'b', from: 'x', to: 'z', index: 0, before: null },
      'x:ac:39 y:de:2 z:b:1',
    ],
    [
      'past the end of a shorter column',
      { card: 'c', from: 'x', to: 'y', index: 9, before: null },
      'x:ab:39 y:dec:3 z::0',
    ],
  ])('moves a card %s and keeps both counts true', (_name, move, expected) => {
    expect(order(place(BOARD, move))).toBe(expected);
    expect(order(BOARD)).toBe('x:abc:40 y:de:2 z::0');
  });

  it('holds its place by the card below it when the cards above have changed', () => {
    const grown = [column('x', 'abc'), column('y', 'fde')];
    expect(order(place(grown, { card: 'a', from: 'x', to: 'y', index: 1, before: 'e' }))).toBe(
      'x:bc:2 y:fdae:4',
    );
  });

  it('falls back to the index once the card below it is gone', () => {
    const shrunk = [column('x', 'abc'), column('y', 'd')];
    expect(order(place(shrunk, { card: 'a', from: 'x', to: 'y', index: 1, before: 'e' }))).toBe(
      'x:bc:2 y:da:2',
    );
  });

  it.each([
    ['the card is gone', { card: 'q', from: 'x', to: 'y', index: 0, before: null }],
    ['the column is gone', { card: 'a', from: 'x', to: 'q', index: 0, before: null }],
    ['the card is already there', { card: 'a', from: 'x', to: 'x', index: 0, before: 'b' }],
  ])('returns the same columns when %s', (_name, move) => {
    expect(place(BOARD, move)).toBe(BOARD);
  });

  it("keeps the caller's own order once the card is in its new column", () => {
    const reloaded = [column('x', 'bc'), column('y', 'dea')];
    expect(place(reloaded, { card: 'a', from: 'x', to: 'y', index: 0, before: 'd' })).toBe(
      reloaded,
    );
  });
});

describe('standing', () => {
  it('counts the cards that are not loaded yet', () => {
    expect(standing(BOARD, 'b')).toBe('position 2 of 40 in Column x');
  });

  it('never counts fewer cards than it shows', () => {
    expect(standing([column('x', 'abc', 1)], 'c')).toBe('position 3 of 3 in Column x');
  });

  it('says nothing for a card that is not on the board', () => {
    expect(standing(BOARD, 'q')).toBe('');
    expect(locate(BOARD, 'q')).toBeNull();
  });
});

describe('refusalText', () => {
  it.each([
    ['a sentence', 'Only an editor can publish.', 'Only an editor can publish.'],
    ["an error's message", new Error('Only an editor can publish.'), 'Only an editor can publish.'],
    ['nothing', undefined, 'Try again.'],
    ['an empty message', new Error(''), 'Try again.'],
    ["a dropped connection's own words", new TypeError('Failed to fetch'), 'Try again.'],
    ["an aborted request's own words", new DOMException('Aborted', 'AbortError'), 'Try again.'],
  ])('reads %s', (_name, reason, expected) => {
    expect(refusalText(reason)).toBe(expected);
  });
});
