import { cleanup, fireEvent, render, within } from '@testing-library/svelte';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { tick } from 'svelte';
import Calendar, { type CalendarItem } from './Calendar.svelte';

beforeEach(() => {
  vi.useFakeTimers({ toFake: ['Date'] });
  vi.setSystemTime(new Date(2026, 6, 8, 12));
});
afterEach(() => {
  cleanup();
  vi.useRealTimers();
});

const ITEMS: CalendarItem[] = [
  ...['Sale', 'Shoes', 'Hours', 'Returns', 'Gifts'].map((label) => ({
    id: label,
    label,
    date: '2026-07-15',
    href: `/pages/${label.toLowerCase()}`,
  })),
  { id: 'closed', label: 'Closed', date: '2026-07-06' },
  { id: 'august', label: 'Letter', date: '2026-08-04', href: '/pages/letter' },
  { id: 'nowhere', label: 'Undated', date: '' },
];

function setup(
  props: Partial<{ month: string; locale: string; items: CalendarItem[]; level: 2 | 3 }> = {},
) {
  const onrangechange = vi.fn();
  const result = render(Calendar, {
    props: { label: 'Pages by date', items: ITEMS, month: '2026-07', onrangechange, ...props },
  });
  return {
    ...result,
    onrangechange,
    day: (iso: string) => result.container.querySelector(`[data-day="${iso}"]`) as HTMLElement,
    title: () => result.getByRole('heading').textContent?.trim(),
    focused: () => (document.activeElement as HTMLElement).dataset.day,
    said: () => result.container.querySelector('[aria-live]')?.textContent?.trim(),
  };
}

describe('Calendar', () => {
  it('draws six weeks of a named grid, each day with its full name', () => {
    const { getByRole, getAllByRole, title, day } = setup();
    expect(getByRole('grid', { name: 'Pages by date' })).toBeTruthy();
    expect(title()).toBe('July 2026');
    expect(getAllByRole('gridcell')).toHaveLength(42);
    expect(day('2026-07-01').querySelector('.sr-only')?.textContent).toBe(
      'Wednesday, July 1, 2026',
    );
    const more = within(day('2026-07-15')).getByRole('button');
    expect(document.getElementById(more.getAttribute('aria-describedby')!)?.textContent).toBe(
      'Wednesday, July 15, 2026',
    );
  });

  it.each([
    ['en-US', 'Sun', '2026-06-28'],
    ['de-DE', 'Mo', '2026-06-29'],
    ['fa-IR', undefined, '2026-06-27'],
  ])('starts the week where %s does', (locale, name, first) => {
    const { getAllByRole } = setup({ locale });
    if (name) expect(getAllByRole('columnheader')[0].textContent?.trim()).toBe(name);
    expect(getAllByRole('gridcell')[0].dataset.day).toBe(first);
  });

  it('puts each item on its day, on the days of the next month too, and drops one with no day', () => {
    const { day, queryByText } = setup();
    expect(within(day('2026-07-06')).getByText('Closed').tagName).toBe('SPAN');
    const link = within(day('2026-08-04')).getByRole('link', { hidden: true });
    expect(link.getAttribute('href')).toBe('/pages/letter');
    expect(queryByText('Undated')).toBeNull();
  });

  it('marks today', () => {
    const { container } = setup();
    const marked = [...container.querySelectorAll<HTMLElement>('[aria-current="date"]')];
    expect(marked.map((el) => el.dataset.day)).toEqual(['2026-07-08']);
  });

  it('shows three items and a button for the rest, which lists the whole day', async () => {
    const { day, getByRole, queryByRole } = setup();
    const cell = day('2026-07-15');
    expect(cell.querySelectorAll('li')).toHaveLength(3);
    const more = within(cell).getByRole('button');
    expect(more.textContent).toContain('2 more');
    await fireEvent.click(more);
    await tick();
    const list = getByRole('dialog', { name: 'Wednesday, July 15, 2026' });
    const links = within(list).getAllByRole('link');
    expect(links.map((a) => a.textContent)).toEqual(['Sale', 'Shoes', 'Hours', 'Returns', 'Gifts']);
    expect(document.activeElement).toBe(links[0]);
    await fireEvent.keyDown(links[0], { key: 'Escape' });
    expect(queryByRole('dialog')).toBeNull();
    expect(document.activeElement).toBe(cell);
  });

  it('changes the month from its buttons, says it and reports the days to load', async () => {
    const { getByRole, title, onrangechange, said } = setup();
    expect(onrangechange).not.toHaveBeenCalled();
    await fireEvent.click(getByRole('button', { name: 'Next month' }));
    expect(title()).toBe('August 2026');
    expect(said()).toBe('August 2026');
    expect(onrangechange).toHaveBeenLastCalledWith({ start: '2026-07-26', end: '2026-09-05' });
    await fireEvent.click(getByRole('button', { name: 'Previous month' }));
    await fireEvent.click(getByRole('button', { name: 'Previous month' }));
    expect(title()).toBe('June 2026');
    expect(onrangechange).toHaveBeenLastCalledWith({ start: '2026-05-31', end: '2026-07-11' });
  });

  it('keeps one day in the tab order: today, or the first of another month', async () => {
    const { container, getByRole } = setup();
    const stops = () =>
      [...container.querySelectorAll<HTMLElement>('td[tabindex="0"]')].map((el) => el.dataset.day);
    expect(stops()).toEqual(['2026-07-08']);
    await fireEvent.click(getByRole('button', { name: 'Next month' }));
    expect(stops()).toEqual(['2026-08-01']);
  });

  it('puts the items of a day in the tab order only while the day is', async () => {
    const { day } = setup();
    const link = () => day('2026-07-15').querySelector('a')!;
    expect(link().tabIndex).toBe(-1);
    day('2026-07-15').focus();
    await tick();
    expect(link().tabIndex).toBe(0);
  });

  it.each([
    ['ArrowRight', '2026-07-09'],
    ['ArrowLeft', '2026-07-07'],
    ['ArrowDown', '2026-07-15'],
    ['ArrowUp', '2026-07-01'],
    ['Home', '2026-07-05'],
    ['End', '2026-07-11'],
    ['PageDown', '2026-08-08'],
    ['PageUp', '2026-06-08'],
  ])('moves the focus on %s', async (key, to) => {
    const { day, focused } = setup();
    day('2026-07-08').focus();
    const passed = await fireEvent.keyDown(day('2026-07-08'), { key });
    await tick();
    expect(passed).toBe(false);
    expect(focused()).toBe(to);
  });

  it('turns to the month a key leads into, and reports its days', async () => {
    const { day, focused, title, onrangechange } = setup();
    day('2026-07-31').focus();
    await fireEvent.keyDown(day('2026-07-31'), { key: 'ArrowRight' });
    await tick();
    expect(title()).toBe('August 2026');
    expect(focused()).toBe('2026-08-01');
    expect(onrangechange).toHaveBeenCalledExactlyOnceWith({
      start: '2026-07-26',
      end: '2026-09-05',
    });
  });

  it('lists a day on Enter, and does nothing on one with no items', async () => {
    const { day, queryByRole, getByRole } = setup();
    day('2026-07-07').focus();
    await fireEvent.keyDown(day('2026-07-07'), { key: 'Enter' });
    await tick();
    expect(queryByRole('dialog')).toBeNull();
    day('2026-07-06').focus();
    await fireEvent.keyDown(day('2026-07-06'), { key: 'Enter' });
    await tick();
    expect(getByRole('dialog').textContent).toContain('Closed');
    expect(document.activeElement).toBe(getByRole('dialog'));
  });

  it('heads the month at the level the page needs', () => {
    expect(setup().getByRole('heading', { level: 2 })).toBeTruthy();
    cleanup();
    expect(setup({ level: 3 }).getByRole('heading', { level: 3 })).toBeTruthy();
  });

  it('opens on the current month when none is given', () => {
    expect(setup({ month: undefined }).title()).toBe('July 2026');
  });
});
