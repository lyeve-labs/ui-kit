import { describe, expect, it } from 'vitest';
import { matchCommands, rankCommand, RANK } from './command-match.js';

/** Café with a precomposed e-acute, written as an escape so no editor folds it. */
const CAFE = 'Café menu';

const COMMANDS = [
  { label: 'Users', group: 'Pages' },
  { label: 'User roles', group: 'Pages' },
  { label: 'Webhooks', group: 'Pages', keywords: ['hooks', 'callbacks'] },
  { label: 'Content types', group: 'Pages' },
  { label: 'New content type', group: 'Actions' },
  { label: 'Sign out', group: 'Actions', keywords: ['log out'] },
  { label: 'Reuse settings', group: 'Actions' },
  { label: CAFE, group: 'Actions' },
];

const labels = (query: string) => matchCommands(COMMANDS, query).map((c) => c.label);

describe('rankCommand', () => {
  it('ranks a label that starts with the query first', () => {
    expect(rankCommand({ label: 'Users' }, 'us')).toBe(RANK.labelPrefix);
  });

  it('ranks a later word that starts with the query second', () => {
    expect(rankCommand({ label: 'New content type' }, 'con')).toBe(RANK.wordPrefix);
  });

  it('counts a word boundary after any separator, not only a space', () => {
    expect(rankCommand({ label: 'Single-sign on' }, 'sign')).toBe(RANK.wordPrefix);
    expect(rankCommand({ label: 'Audit/log' }, 'log')).toBe(RANK.wordPrefix);
  });

  it('finds a word prefix past an earlier substring hit', () => {
    // "use" first appears inside "Reuse", then starts "users".
    expect(rankCommand({ label: 'Reuse users' }, 'use')).toBe(RANK.wordPrefix);
  });

  it('ranks a match inside a word third', () => {
    expect(rankCommand({ label: 'Reuse settings' }, 'use')).toBe(RANK.substring);
  });

  it('ranks a keyword match last', () => {
    expect(rankCommand({ label: 'Webhooks', keywords: ['callbacks'] }, 'callb')).toBe(RANK.keyword);
  });

  it('prefers the label over a keyword the query also matches', () => {
    expect(rankCommand({ label: 'Webhooks', keywords: ['hooks'] }, 'hook')).toBe(RANK.substring);
  });

  it('returns nothing for a command that does not match', () => {
    expect(rankCommand({ label: 'Users', keywords: ['people'] }, 'zz')).toBeUndefined();
  });
});

describe('matchCommands', () => {
  it('keeps every command in its order for an empty query', () => {
    expect(labels('')).toEqual(COMMANDS.map((c) => c.label));
    expect(labels('   ')).toEqual(COMMANDS.map((c) => c.label));
  });

  it('ignores case', () => {
    expect(labels('USERS')).toEqual(['Users']);
  });

  it('ignores accents on either side', () => {
    expect(labels('cafe')).toEqual([CAFE]);
    expect(labels('café')).toEqual([CAFE]);
  });

  it('orders by rank before group, and by group order within a rank', () => {
    // "con": label prefix in Pages, word prefix in Actions.
    expect(labels('con')).toEqual(['Content types', 'New content type']);
    // "us": two label prefixes in Pages, then a substring in Actions.
    expect(labels('us')).toEqual(['Users', 'User roles', 'Reuse settings']);
  });

  it('keeps group order within a rank whatever the list order', () => {
    const mixed = [
      { label: 'Open a', group: 'Second' },
      { label: 'Open b', group: 'First' },
      { label: 'Open c', group: 'Second' },
    ];
    // Groups are ordered by first appearance, so Second leads.
    expect(matchCommands(mixed, 'open').map((c) => c.label)).toEqual([
      'Open a',
      'Open c',
      'Open b',
    ]);
  });

  it('puts a keyword match after every label match', () => {
    expect(labels('out')).toEqual(['Sign out']);
    expect(labels('hooks')).toEqual(['Webhooks']);
    expect(labels('log')).toEqual(['Sign out']);
  });

  it('returns nothing when nothing matches', () => {
    expect(labels('zzz')).toEqual([]);
  });
});
