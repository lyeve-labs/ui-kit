/**
 * The order arithmetic and the sentences of a Board.
 *
 * A move is a request the caller answers, so the board draws the columns it
 * was given with each unanswered move laid over them. A refusal takes its move
 * away and the card is back where it was, whatever else moved meanwhile.
 *
 * Not exported from the package entry point: this is an implementation detail.
 */

/** One card a person can move. */
export interface BoardCard {
  /** Stable, and unique across the whole board. */
  id: string;
  /** What the card is called. Its handle reads "Move <label>", and each move is announced by it. */
  label: string;
}

/** One column, with the cards loaded so far. */
export interface BoardColumn<C extends BoardCard> {
  id: string;
  /** The column's heading. */
  label: string;
  /**
   * How many cards the column holds in all, loaded or not. The heading shows
   * it, and while it is more than `cards` holds, the column offers the rest.
   */
  count: number;
  /** The cards loaded so far, in order. */
  cards: C[];
  /** A word or two drawn beside the heading, such as "Removed option". */
  mark?: string;
}

/** Where a move puts a card. */
export interface Placement {
  card: string;
  /** The id of the column it left. */
  from: string;
  /** The target column's id. */
  to: string;
  /** The card's place among the target column's other cards. */
  index: number;
  /**
   * The card it was put in front of, or null at the end. It holds the place
   * when the cards above it change while the move waits for its answer.
   */
  before: string | null;
}

/** Where a card is: the column's index and the card's index in it. */
export function locate<C extends BoardCard>(
  columns: readonly BoardColumn<C>[],
  id: string,
): { column: number; index: number } | null {
  for (let column = 0; column < columns.length; column++) {
    const index = columns[column].cards.findIndex((card) => card.id === id);
    if (index >= 0) return { column, index };
  }
  return null;
}

/**
 * The columns with one move made, both counts included. Columns that need no
 * change are returned as they are: the card or the column is gone, or the
 * caller already holds the card in its new column, in an order of its own.
 */
export function place<C extends BoardCard>(
  columns: BoardColumn<C>[],
  move: Placement,
): BoardColumn<C>[] {
  const at = locate(columns, move.card);
  const target = columns.findIndex((column) => column.id === move.to);
  if (!at || target < 0) return columns;
  const from = columns[at.column];
  const card = from.cards[at.index];
  const rest = columns[target].cards.filter((c) => c.id !== move.card);
  const found = move.before === null ? -1 : rest.findIndex((c) => c.id === move.before);
  const index = found < 0 ? Math.min(move.index, rest.length) : found;
  if (at.column === target && (move.from !== move.to || index === at.index)) return columns;
  const next = columns.slice();
  if (at.column !== target) {
    next[at.column] = {
      ...from,
      count: from.count - 1,
      cards: from.cards.filter((c) => c.id !== move.card),
    };
  }
  next[target] = {
    ...columns[target],
    count: columns[target].count + (at.column === target ? 0 : 1),
    cards: [...rest.slice(0, index), card, ...rest.slice(index)],
  };
  return next;
}

/** Where a card stands, as the live region says it: "position 2 of 5 in Draft". */
export function standing<C extends BoardCard>(
  columns: readonly BoardColumn<C>[],
  id: string,
): string {
  const at = locate(columns, id);
  if (!at) return '';
  const { label, count, cards } = columns[at.column];
  return `position ${at.index + 1} of ${Math.max(count, cards.length)} in ${label}`;
}

/**
 * The sentence a refusal carries, or an empty string when it carries none. A
 * TypeError or a DOMException is raised by the browser, as when the connection
 * drops. Its words are never for the reader, and it is no answer: what was
 * asked for may have been done.
 */
export function refusalText(reason: unknown): string {
  const own =
    typeof reason === 'string'
      ? reason
      : reason instanceof Error &&
          !(reason instanceof TypeError) &&
          !(typeof DOMException !== 'undefined' && reason instanceof DOMException)
        ? reason.message
        : '';
  return own.trim();
}
