/**
 * Matching and ranking for the command palette.
 *
 * A reader types the start of what they want far more often than its middle,
 * so a label that starts with the query comes first, then a label with a word
 * that starts with it, then a label holding it anywhere, and last a command
 * found only by one of its keywords. A group's rows stay together under one
 * heading, so the ranking orders the rows inside a group and the groups by
 * their best row.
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
 * The commands that match a query, each group's rows together so its heading
 * shows once. Ungrouped commands come first. With an empty query every
 * command matches and the groups keep the order they first appear in. With a
 * query, rows sort by rank within their group, list order breaking a tie, and
 * the groups sort by their best match, first appearance breaking a tie.
 */
export function matchCommands<T extends Matchable>(commands: readonly T[], query: string): T[] {
  const needle = normalize(query);
  const groups = new Map<
    string | undefined,
    { best: number; hits: { command: T; rank: Rank }[] }
  >();
  // The ungrouped block exists from the start, so it always sorts first.
  groups.set(undefined, { best: -1, hits: [] });
  for (const command of commands) {
    const rank = rankCommand(command, needle);
    let group = groups.get(command.group);
    if (group === undefined) {
      group = { best: Infinity, hits: [] };
      groups.set(command.group, group);
    }
    if (rank === undefined) continue;
    group.hits.push({ command, rank });
    if (command.group !== undefined) group.best = Math.min(group.best, rank);
  }

  // Array.prototype.sort is stable, so equal ranks keep list order and equal
  // groups keep the order they first appeared in.
  return [...groups.values()]
    .filter((group) => group.hits.length > 0)
    .sort((a, b) => a.best - b.best)
    .flatMap((group) => group.hits.sort((a, b) => a.rank - b.rank).map((hit) => hit.command));
}

/**
 * A command id written with only the characters an id selector takes as is.
 * Each other character becomes its code point in hex between underscores, so
 * two different ids never write the same key.
 */
export function commandKey(id: string): string {
  return Array.from(id, (ch) =>
    /[A-Za-z0-9-]/.test(ch) ? ch : `_${ch.codePointAt(0)!.toString(16)}_`,
  ).join('');
}
