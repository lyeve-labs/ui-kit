<script lang="ts">
  // The component suite loads no stylesheet unless a case asks for the kit's,
  // so each case that reads a place on screen adds it.
  import { tick, untrack } from 'svelte';
  import Board from '../../src/lib/components/Board.svelte';
  import type { BoardColumn } from '../../src/lib/internal/board.js';

  type Card = { id: string; label: string };

  let {
    count = 3,
    columnCount = 3,
    height = undefined,
    refuse = undefined,
    wait = false,
    total = undefined,
    row = false,
    reload = false,
    oneWay = false,
    reorder = true,
    readonly = false,
    mark = undefined,
  }: {
    /** Cards in the first column. */
    count?: number;
    columnCount?: number;
    /** The board's height in pixels, or none, and the columns grow. */
    height?: number;
    /** The sentence every move is refused with. */
    refuse?: string;
    /** Holds each move until the page's Answer button is pressed. */
    wait?: boolean;
    /** How many cards the first column says it holds in all. */
    total?: number;
    /** Puts the board in a flex row, as an app's page column is. */
    row?: boolean;
    /** Answers a move as a page's form does: every column is read again and the focus is put on the page. */
    reload?: boolean;
    /** Lets a card out of the first column only, and only into the third. */
    oneWay?: boolean;
    reorder?: boolean;
    readonly?: boolean;
    /** The mark beside the second column's heading. */
    mark?: string;
  } = $props();

  const NAMES = ['Draft', 'In review', 'Published', 'Archived', 'Scheduled', 'Canceled'];
  const LABELS = ['Spring sale', 'Trail shoes', 'Opening hours'];
  const cards = (from: number, to: number): Card[] =>
    Array.from({ length: to - from }, (_, i) => ({
      id: `a${from + i}`,
      label: LABELS[from + i] ?? `Entry ${from + i + 1}`,
    }));

  let columns = $state<BoardColumn<Card>[]>(
    untrack(() =>
      NAMES.slice(0, columnCount).map((label, i) => ({
        id: label.toLowerCase().replace(' ', '-'),
        label,
        mark: i === 1 ? mark : undefined,
        count: i === 0 ? (total ?? count) : i === 1 ? 2 : 0,
        cards:
          i === 0
            ? cards(0, count)
            : i === 1
              ? [
                  { id: 'b0', label: 'Winter coats' },
                  { id: 'b1', label: 'Returns policy' },
                ]
              : [],
      })),
    ),
  );
  let asked = $state<string[]>([]);
  let release: (() => void) | undefined;

  async function onmove(move: { card: Card; from: string; to: string; index: number }) {
    asked.push(`${move.card.label}: ${move.from} to ${move.to} at ${move.index}`);
    if (wait) await new Promise<void>((resolve) => (release = resolve));
    if (refuse) throw new Error(refuse);
    if (reload) await answerAsForm(move);
  }

  async function answerAsForm({ card, to }: { card: Card; to: string }) {
    const read = columns.map((column) => {
      const rest = column.cards.filter((c) => c.id !== card.id).map((c) => ({ ...c }));
      const held = column.id === to ? [...rest, { ...card }] : rest;
      return { ...column, count: held.length, cards: held };
    });
    columns = [];
    await tick();
    columns = read;
    await tick();
    document.body.tabIndex = -1;
    document.body.focus();
    document.body.removeAttribute('tabindex');
  }

  async function onloadmore(id: string) {
    const column = columns.find((c) => c.id === id)!;
    column.cards.push(
      ...cards(column.cards.length, Math.min(column.count, column.cards.length + 20)),
    );
  }
</script>

<div style={row ? 'display:flex' : undefined}>
  <Board
    bind:columns
    label="Pages by status"
    {onmove}
    {onloadmore}
    targets={oneWay ? (_, from) => (from === 'draft' ? ['published'] : []) : undefined}
    {reorder}
    {readonly}
    class={height === undefined ? '' : 'story-tall'}
  >
    {#snippet card(item)}
      <a href="#{item.id}">{item.label}</a>
    {/snippet}
  </Board>
</div>
{#if height !== undefined}
  <!-- eslint-disable-next-line -->
  {@html `<style>.story-tall{height:${height}px}</style>`}
{/if}
<p data-testid="order">
  {columns.map((c) => `${c.label}: ${c.cards.map((i) => i.label).join(', ')}`).join(' | ')}
</p>
<p data-testid="asked">{asked.join(' | ')}</p>
<button type="button" onclick={() => release?.()}>Answer</button>
