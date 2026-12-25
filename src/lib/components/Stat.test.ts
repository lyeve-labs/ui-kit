import { render, within } from '@testing-library/svelte';
import { describe, expect, it } from 'vitest';
import Stat from './Stat.svelte';

describe('Stat', () => {
  it('renders the label and value', () => {
    const { getByText } = render(Stat, { props: { label: 'Revenue', value: '$1,200' } });
    expect(getByText('Revenue')).toBeTruthy();
    expect(getByText('$1,200')).toBeTruthy();
  });

  it('draws the value in the text color when no tone is given', () => {
    const { getByText } = render(Stat, { props: { label: 'Users', value: 42 } });
    expect(getByText('42').className.split(/\s+/)).toContain('text-fg');
  });

  it.each(['brand', 'violet', 'success', 'neutral'] as const)(
    'accepts the %s accent and leaves the value in the text color',
    (accent) => {
      // A value's color says what it means. An accent said nothing, so a row
      // of figures in brand read as five statuses that did not exist.
      const { getByText } = render(Stat, { props: { label: 'Users', value: 7, accent } });
      const words = getByText('7').className.split(/\s+/);
      expect(words).toContain('text-fg');
      expect(words.filter((w) => w.startsWith('text-') && /brand|violet|success/.test(w))).toEqual(
        [],
      );
    },
  );

  it('draws no band along the top edge', () => {
    // The rounded corners trimmed a strip inside the border into a slanted
    // cut that read as a glitch, and no other card wears one.
    const { container } = render(Stat, { props: { label: 'Users', value: 7 } });
    const card = container.firstElementChild as HTMLElement;
    expect(card.className.split(/\s+/).filter((w) => w.startsWith('before:'))).toEqual([]);
    expect(card.className).not.toContain('bg-accent');
  });

  it('renders an up trend with its change and success color', () => {
    const { getByText } = render(Stat, {
      props: { label: 'Sales', value: 10, trend: 'up', change: '12%' },
    });
    const el = getByText(/12%/);
    expect(el.textContent).toContain('Up');
    expect(el.querySelector('svg.lucide-arrow-up')?.getAttribute('aria-hidden')).toBe('true');
    expect(el.className).toContain('text-success');
  });

  it('renders a sub label', () => {
    const { getByText } = render(Stat, {
      props: { label: 'Sales', value: 10, sub: 'vs last week' },
    });
    expect(getByText('vs last week')).toBeTruthy();
  });

  it('renders a down trend with danger color', () => {
    const { getByText } = render(Stat, {
      props: { label: 'Bounce', value: 42, trend: 'down', change: '5%' },
    });
    const el = getByText(/5%/);
    expect(el.textContent).toContain('Down');
    expect(el.querySelector('svg.lucide-arrow-down')?.getAttribute('aria-hidden')).toBe('true');
    expect(el.className).toContain('text-danger');
  });

  it('renders a flat trend with muted color', () => {
    const { getByText } = render(Stat, {
      props: { label: 'Stable', value: 0, trend: 'flat', change: '0%' },
    });
    const el = getByText(/0%/);
    expect(el.textContent).toContain('Unchanged');
    expect(el.querySelector('svg.lucide-arrow-right')?.getAttribute('aria-hidden')).toBe('true');
    expect(el.className).toContain('text-muted');
  });

  it('renders sub without trend', () => {
    const { getByText } = render(Stat, {
      props: { label: 'Test', value: 1, sub: 'sub text' },
    });
    expect(getByText('sub text')).toBeTruthy();
  });

  it('applies the md size by default and sm when requested', () => {
    // The two local Stat snippets this replaces were a bordered card and a bare
    // div at body size. One component now covers both densities.
    const md = render(Stat, { props: { label: 'Users', value: 42 } });
    expect(within(md.container).getByText('42').className).toContain('text-2xl');
    expect(md.container.querySelector('.p-card')).toBeTruthy();

    const sm = render(Stat, { props: { label: 'Users', value: 42, size: 'sm' } });
    expect(within(sm.container).getByText('42').className).toContain('text-lg');
    expect(sm.container.querySelector('.p-card-sm')).toBeTruthy();
  });

  it.each([
    ['neutral', 'text-fg'],
    ['brand', 'text-brand'],
    ['success', 'text-success'],
    ['warn', 'text-warn'],
    ['danger', 'text-danger'],
  ] as const)('colors the value for the %s tone', (tone, expected) => {
    const { getByText } = render(Stat, { props: { label: 'Quota', value: 9, tone } });
    expect(getByText('9').className).toContain(expected);
  });

  it('lets the tone win over the accent', () => {
    const { getByText } = render(Stat, {
      props: { label: 'Quota', value: 9, accent: 'brand', tone: 'danger' },
    });
    expect(getByText('9').className).toContain('text-danger');
    expect(getByText('9').className).not.toContain('text-brand');
  });

  it('holds a ticking value on one advance with tabular figures and the mono family', () => {
    // A proportional 1 is narrower than a proportional 0, so a counter shoves
    // its neighbors sideways on nearly every update. The family alone still
    // leaves the digits proportional in some faces, so the figures stay set.
    const { getByText } = render(Stat, { props: { label: 'Requests', value: 1011, mono: true } });
    expect(getByText('1011').className).toContain('font-mono');
    expect(getByText('1011').className).toContain('tabular-nums');
  });

  it('holds a ticking value on one advance in the body face when mono is not asked for', () => {
    const { getByText } = render(Stat, { props: { label: 'Requests', value: 1011 } });
    expect(getByText('1011').className).not.toContain('font-mono');
    expect(getByText('1011').className).toContain('tabular-nums');
  });
});
