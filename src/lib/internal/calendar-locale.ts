/**
 * What a locale says about a month: the day its weeks start on and the names
 * of its days and months.
 *
 * The dates stay the integers of calendar.ts. A Date is built here only to
 * hand Intl one to name, in UTC and read back in UTC, so no zone can move it.
 *
 * Not exported from the package entry point: this is an implementation detail.
 */
import { monthGrid, toISODate, type CalendarDate, type WeekStart } from './calendar.js';

/**
 * The regions whose week does not start on Monday, from CLDR 48.
 *
 * A table rather than `Intl.Locale.getWeekInfo`, which not every browser has.
 * A server that had it and a browser that did not would draw the same month
 * from two different days.
 */
const WEEK_START: [WeekStart, string][] = [
  [5, 'MV'],
  [6, 'AF BH DJ DZ EG IQ IR JO KW LY OM QA SD SY'],
  [
    0,
    'AG AS BD BR BS BT BU BW BZ CA CO DM DO ET GT GU HK HN ID IL IN IS JM JP KE KH KR LA MH MM ' +
      'MO MT MX MZ NI NP PA PE PH PK PR PT PY RH SA SG SV TH TT TW UM US VE VI WS YD YE ZA ZW',
  ],
];

/** The day a week starts on where this locale is spoken. A locale with no region takes its likeliest one. */
export function weekStart(locale: string): WeekStart {
  const region = new Intl.Locale(locale).maximize().region ?? '';
  return WEEK_START.find(([, regions]) => regions.split(' ').includes(region))?.[0] ?? 1;
}

/** Reads `YYYY-MM`, or null when the string is not a month. */
export function parseMonth(s: string | undefined | null): { y: number; m: number } | null {
  const parts = /^(\d{4})-(\d{2})$/.exec(s ?? '');
  if (!parts) return null;
  const m = Number(parts[2]);
  return m >= 1 && m <= 12 ? { y: Number(parts[1]), m } : null;
}

/** Writes `YYYY-MM`. */
export function toMonth(date: { y: number; m: number }): string {
  return toISODate({ ...date, d: 1 }).slice(0, 7);
}

/** The first and the last day a month's grid draws, both included. */
export interface CalendarRange {
  /** `YYYY-MM-DD` */
  start: string;
  /** `YYYY-MM-DD` */
  end: string;
}

/**
 * The days a Calendar draws for a month, which reach into the months on either
 * side. For a page that loads the first month before the Calendar is on it.
 * The month is `YYYY-MM`, and the locale has to be the Calendar's own.
 */
export function calendarRange(month: string, locale = 'en-US'): CalendarRange {
  const parsed = parseMonth(month);
  if (!parsed) throw new RangeError(`calendarRange: "${month}" is not a month spelled YYYY-MM`);
  const cells = monthGrid(parsed.y, parsed.m, weekStart(locale));
  return { start: toISODate(cells[0].date), end: toISODate(cells[cells.length - 1].date) };
}

/** The names of one locale's days and months, on the calendar the grid counts in. */
export interface CalendarNames {
  /** "July 2026" */
  month(date: CalendarDate): string;
  /** "Sunday, July 12, 2026" */
  day(date: CalendarDate): string;
  /** "Sunday" */
  weekday(date: CalendarDate): string;
  /** "Sun" */
  weekdayShort(date: CalendarDate): string;
  /** "12", in the locale's own digits. */
  number(date: CalendarDate): string;
}

export function calendarNames(locale: string): CalendarNames {
  const named = (options: Intl.DateTimeFormatOptions) => {
    const format = new Intl.DateTimeFormat(locale, {
      ...options,
      calendar: 'gregory',
      timeZone: 'UTC',
    });
    return ({ y, m, d }: CalendarDate) => {
      // The setter takes a year under 100 as it is written. The constructor
      // moves it to the twentieth century.
      const at = new Date(0);
      at.setUTCFullYear(y, m - 1, d);
      return format.format(at);
    };
  };
  const digits = new Intl.NumberFormat(locale);
  return {
    month: named({ month: 'long', year: 'numeric' }),
    day: named({ weekday: 'long', month: 'long', day: 'numeric', year: 'numeric' }),
    weekday: named({ weekday: 'long' }),
    weekdayShort: named({ weekday: 'short' }),
    number: ({ d }) => digits.format(d),
  };
}
