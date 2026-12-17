import { describe, expect, it } from 'vitest';
import { commandKey, matchCommands, rankCommand, RANK } from './command-match.js';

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
  it('keeps every command in its order for an empty query when groups are already together', () => {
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

  it('keeps each group together and orders groups by their best match', () => {
    // "con": Pages has a label prefix, Actions a word prefix.
    expect(labels('con')).toEqual(['Content types', 'New content type']);
    // "new": Actions has a label prefix, so it leads the Pages word prefix.
    const list = [
      { label: 'Release news', group: 'Pages' },
      { label: 'New content type', group: 'Actions' },
    ];
    expect(matchCommands(list, 'new').map((c) => c.label)).toEqual([
      'New content type',
      'Release news',
    ]);
  });

  it('ranks rows inside a group, list order breaking a tie', () => {
    const list = [
      { label: 'Reuse settings', group: 'Pages' },
      { label: 'User roles', group: 'Pages' },
      { label: 'Users', group: 'Pages' },
    ];
    expect(matchCommands(list, 'us').map((c) => c.label)).toEqual([
      'User roles',
      'Users',
      'Reuse settings',
    ]);
  });

  it('never splits a group, even when ranks interleave', () => {
    const list = [
      { label: 'Open a', group: 'First' },
      { label: 'Reopen b', group: 'First' },
      { label: 'Open c', group: 'Second' },
    ];
    // First's rows stay together although Open c outranks Reopen b.
    expect(matchCommands(list, 'open').map((c) => c.label)).toEqual([
      'Open a',
      'Reopen b',
      'Open c',
    ]);
  });

  it('puts ungrouped commands first, with an empty query and with a query', () => {
    const list = [
      { label: 'Users', group: 'Pages' },
      { label: 'Use a template' },
      { label: 'Usage', group: 'Reports' },
    ];
    expect(matchCommands(list, '').map((c) => c.label)).toEqual([
      'Use a template',
      'Users',
      'Usage',
    ]);
    expect(matchCommands(list, 'us').map((c) => c.label)).toEqual([
      'Use a template',
      'Users',
      'Usage',
    ]);
  });

  it('keeps groups in the order given for an empty query', () => {
    const list = [
      { label: 'b', group: 'Second' },
      { label: 'a', group: 'First' },
      { label: 'c', group: 'Second' },
    ];
    expect(matchCommands(list, '').map((c) => c.label)).toEqual(['b', 'c', 'a']);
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

describe('commandKey', () => {
  it('keeps letters, digits and hyphens as they are', () => {
    expect(commandKey('page-12')).toBe('page-12');
  });

  it('writes every other character as its code point', () => {
    expect(commandKey('a b')).toBe('a_20_b');
    expect(commandKey('/admin/users')).toBe('_2f_admin_2f_users');
  });

  it('never writes two ids as one key', () => {
    const ids = ['a_b', 'a b', 'a_5f_b', 'a\u00e9', 'ae\u0301'];
    expect(new Set(ids.map(commandKey)).size).toBe(ids.length);
  });
});
