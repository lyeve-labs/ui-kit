/**
 * Matching and ranking for the command palette.
 *
 * A reader types the start of what they want far more often than its middle,
 * so a label that starts with the query comes first, then a label with a word
 * that starts with it, then a label holding it anywhere, and last a command
 * found only by one of its keywords. Within a rank the commands keep the order
 * of their groups and the order the caller listed them in, so the list does
 * not reshuffle a group the reader already knows.
 *
 * Not exported from the package entry point: this is an implementation detail.
 */

import { normalize } from './filter.js';

/** The least a command has to carry to be matched. */
export interface Matchable {
  label: string;
  group?: string;
  keywords?: readonly string[];
}

/** How well a command matched, best first. */
export const RANK = {
  labelPrefix: 0,
  wordPrefix: 1,
  substring: 2,
  keyword: 3,
} as const;

export type Rank = (typeof RANK)[keyof typeof RANK];

/** A letter or a digit in any script. Anything else separates two words. */
const WORD_CHAR = /[\p{L}\p{N}]/u;

/**
 * The rank one command earns for a folded needle, or undefined when it does
 * not match at all. An empty needle matches every command at the best rank.
 */
export function rankCommand(command: Matchable, needle: string): Rank | undefined {
  if (needle === '') return RANK.labelPrefix;
  const label = normalize(command.label);
  if (label.startsWith(needle)) return RANK.labelPrefix;

  let from = label.indexOf(needle);
  if (from !== -1) {
    while (from !== -1) {
      if (!WORD_CHAR.test(label[from - 1])) return RANK.wordPrefix;
      from = label.indexOf(needle, from + 1);
    }
    return RANK.substring;
  }

  const keywords = command.keywords;
  if (keywords !== undefined && keywords.some((word) => normalize(word).includes(needle))) {
    return RANK.keyword;
  }
  return undefined;
}

/**
 * The commands that match a query, best rank first, in group order within a
 * rank and in list order within a group. Groups are ordered by where each
 * first appears in the list. An empty query keeps every command in its order.
 */
export function matchCommands<T extends Matchable>(commands: readonly T[], query: string): T[] {
  const needle = normalize(query);
  const groupAt = new Map<string | undefined, number>();
  for (const command of commands) {
    if (!groupAt.has(command.group)) groupAt.set(command.group, groupAt.size);
  }

  const hits: { command: T; rank: Rank; group: number; index: number }[] = [];
  commands.forEach((command, index) => {
    const rank = rankCommand(command, needle);
    if (rank !== undefined) {
      hits.push({ command, rank, group: groupAt.get(command.group) ?? 0, index });
    }
  });

  hits.sort((a, b) => a.rank - b.rank || a.group - b.group || a.index - b.index);
  return hits.map((hit) => hit.command);
}
