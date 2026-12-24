import { describe, expect, it } from 'vitest';
import { calendarNames, calendarRange, parseMonth, toMonth, weekStart } from './calendar-locale.js';

describe('weekStart', () => {
  it.each([
    ['en-US', 0],
    ['en', 0],
    ['pt-BR', 0],
    ['ja', 0],
    ['en-GB', 1],
    ['de-DE', 1],
    ['fr', 1],
    ['ar-EG', 6],
    ['fa', 6],
    ['dv-MV', 5],
  ])('starts the week where %s is spoken', (locale, day) => {
    expect(weekStart(locale)).toBe(day);
  });
});

describe('parseMonth', () => {
  it.each(['', undefined, '2026', '2026-7', '2026-00', '2026-13', '2026-07-01'])(
    'refuses %s',
    (value) => {
      expect(parseMonth(value)).toBeNull();
    },
  );

  it('reads what toMonth writes', () => {
    expect(parseMonth(toMonth({ y: 24, m: 1 }))).toEqual({ y: 24, m: 1 });
    expect(toMonth({ y: 2026, m: 7 })).toBe('2026-07');
  });
});

describe('calendarRange', () => {
  it('covers the six weeks the grid draws, from the day the locale starts a week', () => {
    expect(calendarRange('2026-07')).toEqual({ start: '2026-06-28', end: '2026-08-08' });
    expect(calendarRange('2026-07', 'de-DE')).toEqual({ start: '2026-06-29', end: '2026-08-09' });
    expect(calendarRange('2026-07', 'ar-EG')).toEqual({ start: '2026-06-27', end: '2026-08-07' });
  });

  it('refuses a month it cannot read rather than answering for another', () => {
    expect(() => calendarRange('2026-13')).toThrow(RangeError);
  });
});

describe('calendarNames', () => {
  it('names the day it is given, whatever zone the reader is in', () => {
    const names = calendarNames('en-US');
    const date = { y: 2026, m: 7, d: 1 };
    expect(names.month(date)).toBe('July 2026');
    expect(names.day(date)).toBe('Wednesday, July 1, 2026');
    expect(names.weekday(date)).toBe('Wednesday');
    expect(names.weekdayShort(date)).toBe('Wed');
    expect(names.number(date)).toBe('1');
  });

  it('names a year under 100 without moving it to the twentieth century', () => {
    expect(calendarNames('en-US').month({ y: 24, m: 1, d: 1 })).toBe('January 24');
  });

  it('keeps to the calendar the grid counts in where a locale has its own', () => {
    expect(calendarNames('th-TH').month({ y: 2026, m: 7, d: 1 })).toContain('2026');
  });
});
