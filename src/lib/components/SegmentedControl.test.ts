import Moon from '@lucide/svelte/icons/moon';
import Sun from '@lucide/svelte/icons/sun';
import { fireEvent, render, waitFor } from '@testing-library/svelte';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { tick } from 'svelte';
import { describe, expect, it, vi } from 'vitest';
import { drawn, fixture } from '../../../tests/fixtures/markup.js';
import SegmentedControl from './SegmentedControl.svelte';

const options = [
  { value: 'light', label: 'Light' },
  { value: 'dark', label: 'Dark' },
  { value: 'system', label: 'System' },
];

const source = readFileSync(join(__dirname, 'SegmentedControl.svelte'), 'utf8');

/** The source with its comments removed, so a guard cannot pass on its own prose. */
const code = source
  .replace(/<!--[\s\S]*?-->/g, '')
  .replace(/\/\*[\s\S]*?\*\//g, '')
  .replace(/\/\/[^\n]*/g, '');

function segments(container: HTMLElement): HTMLButtonElement[] {
  return [...container.querySelectorAll<HTMLButtonElement>('[role="radio"]')];
}

function checked(container: HTMLElement): (string | null)[] {
  return segments(container).map((s) => s.getAttribute('aria-checked'));
}

function tabbable(container: HTMLElement): HTMLButtonElement[] {
  return segments(container).filter((s) => s.getAttribute('tabindex') === '0');
}

describe('SegmentedControl', () => {
  it('renders one radio per option inside a radiogroup', () => {
    const { container, getByRole } = render(SegmentedControl, {
      props: { label: 'Theme', options, value: 'light' },
    });
    expect(getByRole('radiogroup')).toBeTruthy();
    expect(segments(container)).toHaveLength(3);
  });

  it.each([false, true])('has an accessible name with labelHidden=%s', (labelHidden) => {
    // An unnamed group announces as a bare set of controls, so the reader is
    // left to work out what the set is for from the segments alone.
    const { getByRole, queryByText } = render(SegmentedControl, {
      props: { label: 'Theme', options, value: 'light', labelHidden },
    });
    expect(getByRole('radiogroup', { name: 'Theme' })).toBeTruthy();
    // Hidden takes the caption off the page. The name is on the group either
    // way, so nothing is lost and nothing is announced twice.
    expect(queryByText('Theme') === null).toBe(labelHidden);
  });

  it('reports the chosen value and moves the selection to it', async () => {
    const onchange = vi.fn();
    const { container } = render(SegmentedControl, {
      props: { label: 'Theme', options, value: 'light', onchange },
    });

    await fireEvent.click(segments(container)[1]);

    expect(onchange).toHaveBeenCalledWith('dark');
    expect(checked(container)).toEqual(['false', 'true', 'false']);
  });

  it('stays quiet when the segment already chosen is pressed', async () => {
    const onchange = vi.fn();
    const { container } = render(SegmentedControl, {
      props: { label: 'Theme', options, value: 'light', onchange },
    });

    await fireEvent.click(segments(container)[0]);

    expect(onchange).not.toHaveBeenCalled();
    expect(checked(container)).toEqual(['true', 'false', 'false']);
  });

  it('renders the icon a segment carries', () => {
    const { container } = render(SegmentedControl, {
      props: {
        label: 'Theme',
        value: 'light',
        options: [
          { value: 'light', label: 'Light', icon: Sun },
          { value: 'dark', label: 'Dark', icon: Moon },
        ],
      },
    });
    expect(container.querySelector('.lucide-sun')).toBeTruthy();
    expect(container.querySelector('.lucide-moon')).toBeTruthy();
    // Sized by the control, so the caller does not guess.
    expect(container.querySelector('svg')?.getAttribute('width')).toBe('16');
  });

  it('keys every segment by its value', () => {
    // An unkeyed each reuses the node in place, so reordering the options
    // leaves the selected treatment on whatever used to sit at that index.
    expect(code).toContain('(option.value)');
  });
});

describe('SegmentedControl named from outside', () => {
  it('takes its name from a caption it is handed, a Field one for instance', () => {
    const caption = document.createElement('span');
    caption.id = 'period-label';
    caption.textContent = 'Reporting period';
    document.body.append(caption);
    const { getByRole } = render(SegmentedControl, {
      props: {
        value: 'light',
        options,
        label: 'Period',
        labelHidden: true,
        labeledBy: 'period-label',
      },
    });
    const group = getByRole('radiogroup', { name: 'Reporting period' });
    expect(group.getAttribute('aria-labelledby')).toBe('period-label');
    expect(group.hasAttribute('aria-label')).toBe(false);
    caption.remove();
  });
});

describe('SegmentedControl aria state', () => {
  it('tracks the value with aria-checked', async () => {
    const { container, rerender } = render(SegmentedControl, {
      props: { label: 'Theme', options, value: 'light' },
    });
    expect(checked(container)).toEqual(['true', 'false', 'false']);

    await rerender({ label: 'Theme', options, value: 'system' });
    expect(checked(container)).toEqual(['false', 'false', 'true']);
  });

  it('carries the selection in weight as well as in color', () => {
    // The theme picker this replaces marked its choice with a background color
    // and nothing else, so a color-blind user could not see which option was
    // active and a screen reader user was told nothing at all.
    const { container } = render(SegmentedControl, {
      props: { label: 'Theme', options, value: 'dark' },
    });
    const weights = segments(container).map(
      (s) => (s.querySelector('span.grid > span:last-child') as HTMLElement).className,
    );
    expect(weights[0]).toContain('font-normal');
    expect(weights[1]).toContain('font-semibold');
    expect(weights[2]).toContain('font-normal');
  });
});

describe('SegmentedControl roving tabindex', () => {
  it('holds exactly one tab stop, on the chosen segment', () => {
    const { container } = render(SegmentedControl, {
      props: { label: 'Theme', options, value: 'dark' },
    });
    expect(tabbable(container)).toHaveLength(1);
    expect(tabbable(container)[0]).toBe(segments(container)[1]);
    expect(segments(container).map((s) => s.getAttribute('tabindex'))).toEqual(['-1', '0', '-1']);
  });

  it('keeps exactly one tab stop after the selection moves', async () => {
    const { container } = render(SegmentedControl, {
      props: { label: 'Theme', options, value: 'light' },
    });
    await fireEvent.keyDown(segments(container)[0], { key: 'ArrowRight' });
    expect(tabbable(container)).toHaveLength(1);
    expect(tabbable(container)[0]).toBe(segments(container)[1]);
  });

  it('holds the tab stop on the first segment when the value matches no option', () => {
    // Every segment at tabindex -1 drops the whole control out of the tab order,
    // so a group with nothing chosen would be unreachable by keyboard.
    const { container } = render(SegmentedControl, {
      props: { label: 'Theme', options, value: 'sepia' },
    });
    expect(checked(container)).toEqual(['false', 'false', 'false']);
    expect(tabbable(container)).toHaveLength(1);
    expect(tabbable(container)[0]).toBe(segments(container)[0]);
  });
});

describe('SegmentedControl keyboard', () => {
  it('moves the selection right with ArrowRight and ArrowDown', async () => {
    const onchange = vi.fn();
    const { container } = render(SegmentedControl, {
      props: { label: 'Theme', options, value: 'light', onchange },
    });

    await fireEvent.keyDown(segments(container)[0], { key: 'ArrowRight' });
    expect(checked(container)).toEqual(['false', 'true', 'false']);

    await fireEvent.keyDown(segments(container)[1], { key: 'ArrowDown' });
    expect(checked(container)).toEqual(['false', 'false', 'true']);
    expect(onchange.mock.calls).toEqual([['dark'], ['system']]);
  });

  it('moves the selection left with ArrowLeft and ArrowUp', async () => {
    const { container } = render(SegmentedControl, {
      props: { label: 'Theme', options, value: 'system' },
    });

    await fireEvent.keyDown(segments(container)[2], { key: 'ArrowLeft' });
    expect(checked(container)).toEqual(['false', 'true', 'false']);

    await fireEvent.keyDown(segments(container)[1], { key: 'ArrowUp' });
    expect(checked(container)).toEqual(['true', 'false', 'false']);
  });

  it('wraps past the last segment and before the first', async () => {
    const { container } = render(SegmentedControl, {
      props: { label: 'Theme', options, value: 'system' },
    });

    await fireEvent.keyDown(segments(container)[2], { key: 'ArrowRight' });
    expect(checked(container)).toEqual(['true', 'false', 'false']);

    await fireEvent.keyDown(segments(container)[0], { key: 'ArrowLeft' });
    expect(checked(container)).toEqual(['false', 'false', 'true']);
  });

  it('goes to the ends with Home and End', async () => {
    const { container } = render(SegmentedControl, {
      props: { label: 'Theme', options, value: 'dark' },
    });

    await fireEvent.keyDown(segments(container)[1], { key: 'End' });
    expect(checked(container)).toEqual(['false', 'false', 'true']);

    await fireEvent.keyDown(segments(container)[2], { key: 'Home' });
    expect(checked(container)).toEqual(['true', 'false', 'false']);
  });

  it('takes focus with the selection', async () => {
    // The one tab stop is only one tab stop if focus follows it. Left behind,
    // the next arrow press starts from the segment the user has already left.
    const { container } = render(SegmentedControl, {
      props: { label: 'Theme', options, value: 'light' },
    });

    await fireEvent.keyDown(segments(container)[0], { key: 'End' });
    expect(document.activeElement).toBe(segments(container)[2]);

    await fireEvent.keyDown(segments(container)[2], { key: 'Home' });
    expect(document.activeElement).toBe(segments(container)[0]);
  });

  it('stops the arrows and the ends from scrolling the page', async () => {
    const { container } = render(SegmentedControl, {
      props: { label: 'Theme', options, value: 'light' },
    });
    for (const key of ['ArrowRight', 'ArrowLeft', 'ArrowUp', 'ArrowDown', 'Home', 'End']) {
      const event = new KeyboardEvent('keydown', { key, bubbles: true, cancelable: true });
      segments(container)[0].dispatchEvent(event);
      expect(event.defaultPrevented, key).toBe(true);
    }
  });

  it('leaves every other key to the page', async () => {
    const { container } = render(SegmentedControl, {
      props: { label: 'Theme', options, value: 'light' },
    });
    const event = new KeyboardEvent('keydown', { key: 'Tab', bubbles: true, cancelable: true });
    segments(container)[0].dispatchEvent(event);
    expect(event.defaultPrevented).toBe(false);
    expect(checked(container)).toEqual(['true', 'false', 'false']);
  });
});

describe('SegmentedControl disabled', () => {
  it('blocks a change from the pointer and from the keyboard', async () => {
    const onchange = vi.fn();
    const { container } = render(SegmentedControl, {
      props: { label: 'Theme', options, value: 'light', disabled: true, onchange },
    });

    expect(segments(container).map((s) => s.disabled)).toEqual([true, true, true]);

    await fireEvent.click(segments(container)[1]);
    await fireEvent.keyDown(segments(container)[0], { key: 'ArrowRight' });

    expect(onchange).not.toHaveBeenCalled();
    expect(checked(container)).toEqual(['true', 'false', 'false']);
  });
});

describe('SegmentedControl form submission', () => {
  it('carries the value in a hidden input when name is set', async () => {
    // A div with role="radiogroup" submits nothing.
    const { container } = render(SegmentedControl, {
      props: { label: 'Theme', options, value: 'light', name: 'theme' },
    });
    const hidden = container.querySelector('input[type="hidden"]') as HTMLInputElement;
    expect(hidden).toBeTruthy();
    expect(hidden.name).toBe('theme');
    expect(hidden.value).toBe('light');

    await fireEvent.click(segments(container)[2]);
    expect(hidden.value).toBe('system');
  });

  it('renders no hidden input when there is no name to post it under', () => {
    const { container } = render(SegmentedControl, {
      props: { label: 'Theme', options, value: 'light' },
    });
    expect(container.querySelector('input[type="hidden"]')).toBeNull();
  });

  it('posts one value, not one per segment', () => {
    const { container } = render(SegmentedControl, {
      props: { label: 'Theme', options, value: 'light', name: 'theme' },
    });
    expect(container.querySelectorAll('input')).toHaveLength(1);
  });
});

describe('SegmentedControl presentation', () => {
  it('lets the consumer position it', () => {
    const { container } = render(SegmentedControl, {
      props: { label: 'Theme', options, value: 'light', class: 'mt-4' },
    });
    expect((container.firstElementChild as HTMLElement).className).toContain('mt-4');
  });

  it.each([
    { size: 'sm' as const, row: 'h-8' },
    { size: 'md' as const, row: 'h-control' },
  ])('states the $size row height as a utility, never as a literal', ({ size, row }) => {
    const { getByRole } = render(SegmentedControl, {
      props: { label: 'Theme', options, value: 'light', size },
    });
    expect(getByRole('radiogroup').className).toContain(row);
  });

  it('rests its track on the soft line a button draws, since the labels mark it', () => {
    const { getByRole } = render(SegmentedControl, {
      props: { label: 'Theme', options, value: 'light' },
    });
    const classes = getByRole('radiogroup').className.split(/\s+/);
    expect(classes).toContain('border-line');
    expect(classes).toContain('coarse:outline-line');
    expect(classes).not.toContain('border-line-strong');
  });

  it('draws its focus ring inset, once, outside the selected branch', () => {
    // A segment sits flush inside the row's padding, so the global 2px outset
    // outline is drawn over the row's own border.
    const { container } = render(SegmentedControl, {
      props: { label: 'Theme', options, value: 'dark' },
    });
    for (const segment of segments(container)) {
      const classes = segment.className.split(/\s+/);
      expect(classes, segment.textContent ?? '').toContain('focus-visible:ring-2');
      expect(classes).toContain('focus-visible:ring-inset');
      expect(classes).toContain('focus-visible:ring-focus');
    }
  });
});

describe('SegmentedControl under a finger', () => {
  /*
   * An unselected segment previews where the press will land, which is the
   * feedback a touch screen otherwise has none of: `hover:` is compiled inside
   * `@media (hover: hover)` and never matches.
   */
  it('shows an unselected segment being held', () => {
    const { getByRole } = render(SegmentedControl, {
      props: { label: 'Theme', options, value: 'light' },
    });
    const unselected = getByRole('radio', { name: 'Dark' });
    expect(unselected.className).toMatch(/\bactive:/);
  });
});

describe('SegmentedControl href mode', () => {
  const links = [
    { value: '6h', label: '6h', href: '?window=6h' },
    { value: '24h', label: '24h', href: '?window=24h' },
    { value: '7d', label: '7d', href: '?window=7d' },
  ];

  function anchors(container: HTMLElement): HTMLAnchorElement[] {
    return [...container.querySelectorAll<HTMLAnchorElement>('a')];
  }

  it('renders each segment as an anchor with its href and no radio role', () => {
    // A window switch is a set of links on purpose: the choice survives a
    // reload and the control works before any script has loaded.
    const { container, getByRole, queryByRole } = render(SegmentedControl, {
      props: { label: 'Window', options: links, value: '24h' },
    });
    expect(getByRole('group', { name: 'Window' })).toBeTruthy();
    expect(queryByRole('radiogroup')).toBeNull();
    expect(segments(container)).toHaveLength(0);
    expect(anchors(container).map((a) => a.getAttribute('href'))).toEqual([
      '?window=6h',
      '?window=24h',
      '?window=7d',
    ]);
    expect(container.querySelector('button')).toBeNull();
  });

  it('marks the chosen segment with aria-current="page" and nothing else', () => {
    const { container } = render(SegmentedControl, {
      props: { label: 'Window', options: links, value: '24h' },
    });
    expect(anchors(container).map((a) => a.getAttribute('aria-current'))).toEqual([
      null,
      'page',
      null,
    ]);
    expect(anchors(container).some((a) => a.hasAttribute('aria-checked'))).toBe(false);
  });

  it('attaches no click handler, so the browser performs the navigation', async () => {
    const onchange = vi.fn();
    const { container } = render(SegmentedControl, {
      props: { label: 'Window', options: links, value: '24h', onchange },
    });
    // Read at the document, after the segment's own handlers had their turn,
    // then canceled there so jsdom does not try to follow the link.
    let prevented: boolean | undefined;
    const seen = (e: Event) => {
      prevented = e.defaultPrevented;
      e.preventDefault();
    };
    document.addEventListener('click', seen);
    await fireEvent.click(anchors(container)[2]);
    document.removeEventListener('click', seen);
    expect(prevented).toBe(false);
    expect(onchange).not.toHaveBeenCalled();
    // The choice is the URL. Nothing in the control moved it.
    expect(anchors(container)[1].getAttribute('aria-current')).toBe('page');
    expect(anchors(container)[2].hasAttribute('aria-current')).toBe(false);
  });

  it('refuses an href a browser would run as script', () => {
    const { container } = render(SegmentedControl, {
      props: {
        label: 'Window',
        value: 'a',
        options: [
          { value: 'a', label: 'A', href: 'javascript:alert(1)' },
          { value: 'b', label: 'B', href: '?b' },
        ],
      },
    });
    expect(anchors(container)[0].hasAttribute('href')).toBe(false);
    expect(anchors(container)[1].getAttribute('href')).toBe('?b');
  });

  it('holds one tab stop, on the current segment', () => {
    const { container } = render(SegmentedControl, {
      props: { label: 'Window', options: links, value: '7d' },
    });
    expect(anchors(container).map((a) => a.getAttribute('tabindex'))).toEqual(['-1', '-1', '0']);
  });

  it('moves focus between segments with the arrows without moving the choice', async () => {
    const { container } = render(SegmentedControl, {
      props: { label: 'Window', options: links, value: '6h' },
    });
    const [a, b, c] = anchors(container);

    await fireEvent.keyDown(a, { key: 'ArrowRight' });
    expect(document.activeElement).toBe(b);
    await fireEvent.keyDown(b, { key: 'End' });
    expect(document.activeElement).toBe(c);
    await fireEvent.keyDown(c, { key: 'ArrowRight' });
    expect(document.activeElement).toBe(a);
    await fireEvent.keyDown(a, { key: 'ArrowLeft' });
    expect(document.activeElement).toBe(c);

    // The tab stop followed focus inside the group. The current page did not.
    expect(c.getAttribute('tabindex')).toBe('0');
    expect(anchors(container).map((x) => x.getAttribute('aria-current'))).toEqual([
      'page',
      null,
      null,
    ]);
  });

  it('returns the tab stop to the current segment when focus leaves the group', async () => {
    const { container } = render(SegmentedControl, {
      props: { label: 'Window', options: links, value: '6h' },
    });
    const [a, b] = anchors(container);
    await fireEvent.keyDown(a, { key: 'ArrowRight' });
    expect(b.getAttribute('tabindex')).toBe('0');

    const outside = document.createElement('button');
    document.body.append(outside);
    await fireEvent.focusOut(b, { relatedTarget: outside });
    expect(a.getAttribute('tabindex')).toBe('0');
    expect(b.getAttribute('tabindex')).toBe('-1');
    outside.remove();
  });

  it('stops the arrows from scrolling the page in link mode too', () => {
    const { container } = render(SegmentedControl, {
      props: { label: 'Window', options: links, value: '6h' },
    });
    for (const key of ['ArrowRight', 'ArrowLeft', 'ArrowUp', 'ArrowDown', 'Home', 'End']) {
      const event = new KeyboardEvent('keydown', { key, bubbles: true, cancelable: true });
      anchors(container)[0].dispatchEvent(event);
      expect(event.defaultPrevented, key).toBe(true);
    }
  });

  it('drops the hrefs when disabled and says so', async () => {
    // An anchor cannot be disabled. One with no href is not a link, and
    // aria-disabled tells a reader why the row does nothing.
    const { container } = render(SegmentedControl, {
      props: { label: 'Window', options: links, value: '6h', disabled: true },
    });
    for (const a of anchors(container)) {
      expect(a.hasAttribute('href')).toBe(false);
      expect(a.getAttribute('aria-disabled')).toBe('true');
      expect(a.getAttribute('tabindex')).toBe('-1');
    }
    await fireEvent.keyDown(anchors(container)[0], { key: 'ArrowRight' });
    expect(document.activeElement).not.toBe(anchors(container)[1]);
  });

  it('keeps the value mode as it was', () => {
    const { container, getByRole } = render(SegmentedControl, {
      props: { label: 'Theme', options, value: 'light' },
    });
    expect(getByRole('radiogroup')).toBeTruthy();
    expect(anchors(container)).toHaveLength(0);
    expect(segments(container)).toHaveLength(3);
  });

  it('refuses a control that mixes links and radios', () => {
    // A radio beside two links would report a choice the URL never learns
    // about, and nothing on screen would show the caller which is which.
    const mixed = [
      { value: '6h', label: '6h', href: '?window=6h' },
      { value: '24h', label: '24h' },
      { value: '7d', label: '7d', href: '?window=7d' },
    ];
    expect(() =>
      render(SegmentedControl, { props: { label: 'Window', options: mixed, value: '6h' } }),
    ).toThrow(/every option carries href or none does, 2 of 3 did/);
  });

  it('documents that the modes cannot be mixed', () => {
    expect(source.replace(/\n\s*\*\s?/g, ' ')).toContain(
      'Every option carries one or none does. The modes cannot be mixed in one control.',
    );
  });

  it('marks the chosen segment in the brand tone, not by weight alone', () => {
    // On a surface-2 track the chosen segment read as a slightly lighter box,
    // and in the dark theme the only visible difference was the bold label.
    const { container } = render(SegmentedControl, {
      props: { label: 'Theme', options, value: 'dark' },
    });
    const chosen = segments(container).find(
      (s) => s.getAttribute('aria-checked') === 'true',
    ) as HTMLElement;
    expect(chosen.className).toContain('text-brand');
    for (const s of segments(container).filter((x) => x !== chosen))
      expect(s.className).not.toContain('text-brand');
  });

  it('fills the chosen segment with the brand tint and draws no edge round it', () => {
    // The chosen segment is drawn as the sidebar draws the page you are on.
    // A thin cyan ring and a raised chip round it read harsh beside the soft
    // edges every other control rests on.
    const { container } = render(SegmentedControl, {
      props: { label: 'Theme', options, value: 'dark' },
    });
    const chosen = segments(container).find(
      (s) => s.getAttribute('aria-checked') === 'true',
    ) as HTMLElement;
    const tokens = chosen.className.split(/\s+/);
    expect(tokens).toContain('bg-brand/12');
    expect(
      tokens.filter((t) => /^(ring-1|ring-brand|shadow-raised|inset-shadow-highlight)/.test(t)),
    ).toEqual([]);
  });
});

describe('SegmentedControl, field props', () => {
  const two = [
    { value: 'light', label: 'Light' },
    { value: 'dark', label: 'Dark' },
  ];
  const twoLinks = two.map((o) => ({ ...o, href: `?theme=${o.value}` }));

  it('renders what it rendered before the field props, when given none of them', () => {
    const radios = render(SegmentedControl, {
      props: { label: 'Theme', options: two, value: 'dark', name: 'theme' },
    });
    expect(drawn(radios.container.innerHTML)).toBe(drawn(fixture('segmented-control-radios.html')));
    const links = render(SegmentedControl, {
      props: { label: 'Theme', options: twoLinks, value: 'dark' },
    });
    expect(drawn(links.container.innerHTML)).toBe(drawn(fixture('segmented-control-links.html')));
  });

  it('puts the id on the group and describes the group with the hint', () => {
    const { getByRole, getByText } = render(SegmentedControl, {
      props: { label: 'Theme', options: two, value: 'dark', id: 'theme', hint: 'Applies at once' },
    });
    const group = getByRole('radiogroup');
    expect(group.id).toBe('theme');
    expect(getByText('Applies at once').id).toBe('theme-hint');
    expect(group.getAttribute('aria-describedby')).toBe('theme-hint');
    expect(group.hasAttribute('aria-invalid')).toBe(false);
  });

  it('replaces the hint with the error and marks the radiogroup invalid', () => {
    const { getByRole, getByText, queryByText } = render(SegmentedControl, {
      props: {
        label: 'Plan',
        options: two,
        value: 'dark',
        id: 'plan',
        hint: 'Pick one',
        error: 'Required',
      },
    });
    const group = getByRole('radiogroup');
    expect(queryByText('Pick one')).toBeNull();
    expect(getByText('Required').id).toBe('plan-error');
    expect(getByText('Required').className).toContain('text-danger');
    expect(group.getAttribute('aria-describedby')).toBe('plan-error');
    expect(group.getAttribute('aria-invalid')).toBe('true');
    expect(group.className).toContain('border-danger');
    expect(group.className.split(/\s+/)).not.toContain('border-line');
  });

  it('gives the messages a generated id when the caller names none', () => {
    const { getByRole, getByText } = render(SegmentedControl, {
      props: { label: 'Theme', options: two, value: 'dark', hint: 'Applies at once' },
    });
    const group = getByRole('radiogroup');
    const hint = getByText('Applies at once');
    expect(group.hasAttribute('id')).toBe(false);
    expect(hint.id).toMatch(/-hint$/);
    expect(group.getAttribute('aria-describedby')).toBe(hint.id);
  });

  it('reads the caller ids after its own message', () => {
    const own = render(SegmentedControl, {
      props: {
        label: 'Theme',
        options: two,
        value: 'dark',
        id: 't',
        hint: 'h',
        describedBy: 'note',
      },
    });
    expect(own.getByRole('radiogroup', { name: 'Theme' }).getAttribute('aria-describedby')).toBe(
      't-hint note',
    );
    const alone = render(SegmentedControl, {
      props: { label: 'Size', options: two, value: 'dark', describedBy: 'size-note other' },
    });
    expect(alone.getByRole('radiogroup', { name: 'Size' }).getAttribute('aria-describedby')).toBe(
      'size-note other',
    );
  });

  it('keeps its links working with every field prop set', () => {
    const { getByRole, getByText, container } = render(SegmentedControl, {
      props: {
        label: 'Theme',
        options: twoLinks,
        value: 'dark',
        id: 'theme',
        error: 'Not saved',
        describedBy: 'note',
      },
    });
    const group = getByRole('group', { name: 'Theme' });
    expect(group.id).toBe('theme');
    expect(getByText('Not saved').id).toBe('theme-error');
    expect(group.getAttribute('aria-describedby')).toBe('theme-error note');
    // ARIA allows aria-invalid on a radiogroup and not on a group.
    expect(group.hasAttribute('aria-invalid')).toBe(false);
    const links = [...container.querySelectorAll('a')];
    expect(links.map((a) => a.getAttribute('href'))).toEqual(['?theme=light', '?theme=dark']);
    expect(links[1].getAttribute('aria-current')).toBe('page');
  });
});

describe('SegmentedControl drawn as icons', () => {
  const iconOptions = [
    { value: 'light', label: 'Light', icon: Sun },
    { value: 'dark', label: 'Dark', icon: Moon },
  ];

  it('draws each icon without its label and keeps the label as the name', () => {
    const { container, getByRole } = render(SegmentedControl, {
      props: { label: 'Palette', options: iconOptions, value: 'light', iconOnly: true },
    });
    const dark = getByRole('radio', { name: 'Dark' });
    expect(dark.querySelector('.lucide-moon')).toBeTruthy();
    expect(dark.querySelector('span.sr-only')?.textContent).toBe('Dark');
    expect(container.querySelector('span.grid')).toBeNull();
  });

  it('shows the label as a hint on hover and on focus, without describing the segment twice', async () => {
    const { getByRole } = render(SegmentedControl, {
      props: { label: 'Palette', options: iconOptions, value: 'light', iconOnly: true },
    });
    const dark = getByRole('radio', { name: 'Dark' });
    const hint = dark.nextElementSibling as HTMLElement;
    expect(hint.textContent?.trim()).toBe('Dark');
    expect(hint.getAttribute('aria-hidden')).toBe('true');
    expect(dark.hasAttribute('aria-describedby')).toBe(false);
    expect(hint.className).toContain('invisible');
    await fireEvent.keyDown(document.body, { key: 'Tab' });
    dark.focus();
    await tick();
    expect(hint.className).not.toContain('invisible');
    dark.blur();
    await tick();
    await fireEvent.mouseEnter(dark.parentElement as HTMLElement);
    await waitFor(() => expect(hint.className).not.toContain('invisible'));
  });

  it('draws the chosen icon heavier, so the choice shows in more than color', () => {
    const { getByRole } = render(SegmentedControl, {
      props: { label: 'Palette', options: iconOptions, value: 'dark', iconOnly: true },
    });
    const stroke = (name: string) =>
      getByRole('radio', { name }).querySelector('svg')?.getAttribute('class') ?? '';
    expect(stroke('Dark')).toContain('stroke-[2.5]');
    expect(stroke('Light')).not.toContain('stroke-[2.5]');
  });

  it('draws a square segment, its padding across the room above and below the icon', () => {
    const { getByRole } = render(SegmentedControl, {
      props: { label: 'Palette', options: iconOptions, value: 'light', iconOnly: true, size: 'sm' },
    });
    const classes = getByRole('radio', { name: 'Light' }).className.split(/\s+/);
    expect(classes).toContain('px-1.5');
    expect(classes).not.toContain('px-2.5');
    expect(getByRole('radio', { name: 'Light' }).querySelector('svg')?.getAttribute('width')).toBe(
      '14',
    );
  });

  it('keeps the label of a segment that carries no icon', () => {
    const { getByRole } = render(SegmentedControl, {
      props: {
        label: 'Width',
        options: [{ value: 'full', label: 'Full width' }, ...iconOptions],
        value: 'full',
        iconOnly: true,
      },
    });
    const full = getByRole('radio', { name: 'Full width' });
    expect(full.querySelector('span.grid')).toBeTruthy();
    expect(full.parentElement?.getAttribute('role')).toBe('radiogroup');
  });

  it('draws the words as before when it is not asked for icons', () => {
    const { getByRole } = render(SegmentedControl, {
      props: { label: 'Palette', options: iconOptions, value: 'light' },
    });
    const light = getByRole('radio', { name: 'Light' });
    expect(light.querySelector('span.grid')).toBeTruthy();
    expect(light.querySelector('span.sr-only')).toBeNull();
    expect(light.parentElement?.getAttribute('role')).toBe('radiogroup');
  });
});

describe('SegmentedControl marks', () => {
  it('draws a dot on a marked segment and on no other, hidden from a screen reader', () => {
    const { getByRole } = render(SegmentedControl, {
      props: {
        label: 'Width',
        value: 'desktop',
        options: [
          { value: 'desktop', label: 'Desktop' },
          { value: 'tablet', label: 'Tablet', marked: true },
        ],
        describedBy: 'own',
      },
    });
    const dot = getByRole('radio', { name: 'Tablet' }).querySelector('[data-mark]');
    expect(dot?.getAttribute('aria-hidden')).toBe('true');
    expect(getByRole('radio', { name: 'Desktop' }).querySelector('[data-mark]')).toBeNull();
    expect(getByRole('radiogroup').getAttribute('aria-describedby')).toBe('own');
  });
});

describe('SegmentedControl read-only', () => {
  it('refuses a click and a key, and keeps one tab stop', async () => {
    const onchange = vi.fn();
    const { container, getByRole } = render(SegmentedControl, {
      props: { label: 'Theme', options, value: 'light', readonly: true, onchange },
    });
    expect(getByRole('radiogroup').getAttribute('aria-readonly')).toBe('true');
    expect(segments(container).some((s) => s.disabled)).toBe(false);

    await fireEvent.click(segments(container)[1]);
    await fireEvent.keyDown(segments(container)[0], { key: 'ArrowRight' });

    expect(onchange).not.toHaveBeenCalled();
    expect(checked(container)).toEqual(['true', 'false', 'false']);
    // The arrow moved the focus, so every segment can still be read.
    expect(document.activeElement).toBe(segments(container)[1]);
    expect(tabbable(container)).toEqual([segments(container)[1]]);
  });

  it('drops the hrefs of a row of links and keeps each one focusable', () => {
    const { getAllByRole, getByRole } = render(SegmentedControl, {
      props: {
        label: 'Range',
        value: 'week',
        readonly: true,
        options: [
          { value: 'week', label: 'Week', href: '?range=week' },
          { value: 'month', label: 'Month', href: '?range=month' },
        ],
      },
    });
    const links = getAllByRole('link');
    expect(links.map((a) => a.getAttribute('href'))).toEqual([null, null]);
    expect(links.map((a) => a.getAttribute('aria-disabled'))).toEqual(['true', 'true']);
    expect(links.map((a) => a.tabIndex)).toEqual([0, -1]);
    // ARIA allows aria-readonly on a radiogroup and not on a group.
    expect(getByRole('group').hasAttribute('aria-readonly')).toBe(false);
  });
});
