import { fireEvent, render } from '@testing-library/svelte';
import { createRawSnippet, tick } from 'svelte';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import Tooltip from './Tooltip.svelte';

const text = (s: string) => createRawSnippet(() => ({ render: () => `<span>${s}</span>` }));

/** A focusable trigger, which is what the tooltip has to attach its name to. */
const trigger = createRawSnippet(() => ({ render: () => '<button type="button">?</button>' }));

beforeEach(() => vi.useFakeTimers());
afterEach(() => vi.useRealTimers());

/** Moves the pointer onto the trigger and lets it rest there until the hint opens. */
async function rest(wrapper: HTMLElement) {
  await fireEvent.mouseEnter(wrapper);
  vi.advanceTimersByTime(300);
  await tick();
}

describe('Tooltip', () => {
  it('renders the trigger children', () => {
    const { getByText } = render(Tooltip, {
      props: { text: 'More info', children: text('?') },
    });
    expect(getByText('?')).toBeTruthy();
  });

  it('hides the tooltip until hovered', () => {
    // In the document and invisible, not absent: the trigger's aria-describedby
    // needs the element to exist, and visibility is what the transition moves.
    const { getByRole } = render(Tooltip, {
      props: { text: 'More info', children: text('?') },
    });
    expect(getByRole('tooltip', { hidden: true }).classList.contains('invisible')).toBe(true);
  });

  it('shows the tooltip text once the pointer rests and hides on leave', async () => {
    const { container, getByRole } = render(Tooltip, {
      props: { text: 'More info', children: text('?') },
    });
    const wrap = container.firstElementChild as HTMLElement;
    await rest(wrap);
    expect(getByRole('tooltip').textContent).toContain('More info');
    expect(getByRole('tooltip').classList.contains('invisible')).toBe(false);
    await fireEvent.mouseLeave(wrap);
    expect(getByRole('tooltip', { hidden: true }).classList.contains('invisible')).toBe(true);
  });

  it('stays shut for a pointer that only crosses the trigger', async () => {
    // It is on its way to a control the hint would cover, and an open hint
    // under the pointer takes the press.
    const { container, getByRole } = render(Tooltip, {
      props: { text: 'More info', children: text('?') },
    });
    const wrap = container.firstElementChild as HTMLElement;
    const shut = () => getByRole('tooltip', { hidden: true }).classList.contains('invisible');
    await fireEvent.mouseEnter(wrap);
    vi.advanceTimersByTime(299);
    await tick();
    expect(shut()).toBe(true);
    await fireEvent.mouseLeave(wrap);
    vi.advanceTimersByTime(1000);
    await tick();
    expect(shut()).toBe(true);
    await rest(wrap);
    expect(shut()).toBe(false);
  });

  it('stays shut when the trigger is pressed before the hint opens', async () => {
    const { container, getByRole } = render(Tooltip, {
      props: { text: 'More info', children: trigger },
    });
    await fireEvent.mouseEnter(container.firstElementChild as HTMLElement);
    await fireEvent.click(getByRole('button'));
    vi.advanceTimersByTime(1000);
    await tick();
    expect(getByRole('tooltip', { hidden: true }).classList.contains('invisible')).toBe(true);
  });

  it('stays shut when focus leaves the trigger before the hint opens', async () => {
    // A key that opens a menu moves focus into it, and a hint over the menu
    // takes its first Escape.
    const { container, getByRole } = render(Tooltip, {
      props: { text: 'More info', children: trigger },
    });
    const button = getByRole('button');
    button.focus();
    await fireEvent.keyDown(button, { key: 'Escape' });
    await fireEvent.mouseEnter(container.firstElementChild as HTMLElement);
    button.blur();
    vi.advanceTimersByTime(1000);
    await tick();
    expect(getByRole('tooltip', { hidden: true }).classList.contains('invisible')).toBe(true);
  });

  it('opens at once for a finger, which crosses no control on its way', async () => {
    const { container, getByRole } = render(Tooltip, {
      props: { text: 'More info', children: trigger },
    });
    await fireEvent.pointerOver(getByRole('button'), { pointerType: 'touch' });
    await fireEvent.mouseEnter(container.firstElementChild as HTMLElement);
    expect(getByRole('tooltip').classList.contains('invisible')).toBe(false);
  });

  it('opens on keyboard focus reaching the trigger', async () => {
    // focus and blur do not bubble, so bound to the wrapper they never fired for
    // the control inside it and the tooltip was mouse-only. focusin does bubble.
    const { container, getByRole } = render(Tooltip, {
      props: { text: 'More info', children: trigger },
    });
    const wrap = container.firstElementChild as HTMLElement;
    expect(getByRole('tooltip', { hidden: true }).classList.contains('invisible')).toBe(true);

    const button = wrap.querySelector('button') as HTMLElement;
    await fireEvent.keyDown(document.body, { key: 'Tab' });
    button.focus();
    await tick();
    expect(getByRole('tooltip').classList.contains('invisible')).toBe(false);

    button.blur();
    await tick();
    expect(getByRole('tooltip', { hidden: true }).classList.contains('invisible')).toBe(true);
  });

  it('stays shut on focus that follows a pointer press, and opens on focus that follows a key', async () => {
    // After a click, focus often lands by code, as when a dialog hands it back
    // to its opener, and a hint opened then stayed with the pointer elsewhere.
    const { container, getByRole } = render(Tooltip, {
      props: { text: 'More info', children: trigger },
    });
    const button = container.querySelector('button') as HTMLElement;
    await fireEvent.pointerDown(document.body);
    button.focus();
    await tick();
    expect(getByRole('tooltip', { hidden: true }).classList.contains('invisible')).toBe(true);

    button.blur();
    await fireEvent.keyDown(document.body, { key: 'Tab' });
    button.focus();
    await tick();
    expect(getByRole('tooltip').classList.contains('invisible')).toBe(false);
  });

  it('points the trigger at the tooltip so it is announced', () => {
    const { container, getByRole } = render(Tooltip, {
      props: { text: 'More info', children: trigger },
    });
    const button = container.querySelector('button') as HTMLElement;
    const tip = getByRole('tooltip', { hidden: true });
    expect(button.getAttribute('aria-describedby')).toBe(tip.id);
    expect(tip.id).toBeTruthy();
  });

  it('dismisses on Escape without moving the pointer or the focus', async () => {
    const { container, getByRole } = render(Tooltip, {
      props: { text: 'More info', children: trigger },
    });
    const wrap = container.firstElementChild as HTMLElement;
    await rest(wrap);
    expect(getByRole('tooltip').classList.contains('invisible')).toBe(false);
    await fireEvent.keyDown(wrap, { key: 'Escape' });
    expect(getByRole('tooltip', { hidden: true }).classList.contains('invisible')).toBe(true);
  });

  it('dismisses on Escape while focus sits on a control outside it', async () => {
    // A hint shown by hover has to close without moving the pointer or the
    // focus, wherever the focus is, and only that first Escape is taken.
    const { container, getByRole } = render(Tooltip, {
      props: { text: 'More info', children: trigger },
    });
    const elsewhere = document.body.appendChild(document.createElement('button'));
    try {
      const heard: string[] = [];
      elsewhere.addEventListener('keydown', (e) => heard.push(e.key));
      elsewhere.focus();
      await rest(container.firstElementChild as HTMLElement);
      expect(getByRole('tooltip').classList.contains('invisible')).toBe(false);
      await fireEvent.keyDown(elsewhere, { key: 'Escape' });
      expect(getByRole('tooltip', { hidden: true }).classList.contains('invisible')).toBe(true);
      expect(heard).toEqual([]);
      await fireEvent.keyDown(elsewhere, { key: 'Escape' });
      expect(heard).toEqual(['Escape']);
    } finally {
      elsewhere.remove();
    }
  });

  it('closes when its trigger is pressed, even by a trigger that stops the event', async () => {
    // What the press opens sits under the hint, and the hint would take its
    // first Escape. A key or a tap reaches the trigger as a click.
    const { container, getByRole } = render(Tooltip, {
      props: { text: 'More info', children: trigger },
    });
    const wrapper = container.firstElementChild as HTMLElement;
    const button = getByRole('button');
    const shut = () => getByRole('tooltip', { hidden: true }).classList.contains('invisible');
    button.addEventListener('pointerdown', (e) => e.stopPropagation());
    button.addEventListener('click', (e) => e.stopPropagation());

    await rest(wrapper);
    expect(shut()).toBe(false);
    await fireEvent.pointerDown(button);
    expect(shut()).toBe(true);

    await rest(wrapper);
    expect(shut()).toBe(false);
    await fireEvent.click(button);
    expect(shut()).toBe(true);
  });
});

describe('Tooltip describe', () => {
  it('leaves the trigger undescribed and the text out of the tree when switched off', () => {
    const { container } = render(Tooltip, {
      props: { text: 'Delete', describe: false, children: trigger },
    });
    const button = container.querySelector('button')!;
    expect(button.getAttribute('aria-describedby')).toBeNull();
    expect(container.querySelector('[role="tooltip"]')).toBeNull();
    expect(container.querySelector('[aria-hidden="true"]')?.textContent).toContain('Delete');
  });
});

/*
 * The box is fixed to the viewport and sized to its text. Inside the wrapper
 * it took the wrapper's width and any scrolling ancestor clipped it, which a
 * hint on a row action in a table met on its first day.
 */
describe('Tooltip placement', () => {
  it('sizes to its text and positions itself fixed from the trigger', async () => {
    const { container } = render(Tooltip, { props: { text: 'Delete default', children: trigger } });
    const wrapper = container.firstElementChild as HTMLElement;
    wrapper.getBoundingClientRect = () =>
      ({ top: 100, bottom: 130, left: 400, right: 430, width: 30, height: 30 }) as DOMRect;

    await rest(wrapper);

    const tip = container.querySelector<HTMLElement>('[role="tooltip"]')!;
    expect(tip.className).toContain('fixed');
    expect(tip.className).toContain('w-max');
    expect(tip.style.top).toBe('92px');
    expect(tip.style.left).toBe('415px');
  });

  it('closes when anything scrolls, since a fixed box cannot follow its trigger', async () => {
    const { container } = render(Tooltip, { props: { text: 'Delete', children: trigger } });
    const wrapper = container.firstElementChild as HTMLElement;
    await rest(wrapper);
    const tip = container.querySelector<HTMLElement>('[role="tooltip"]')!;
    expect(tip.classList.contains('invisible')).toBe(false);

    await fireEvent.scroll(window);

    expect(tip.classList.contains('invisible')).toBe(true);
  });
});

/*
 * jsdom has no layout, so the trigger's box, the hint's size and the window
 * are stubbed. A hint centered on a trigger at the window's edge was cut off.
 */
describe('Tooltip stays inside the window', () => {
  const real = { width: window.innerWidth, height: window.innerHeight };

  function windowSize(width: number, height: number) {
    Object.defineProperty(window, 'innerWidth', { value: width, configurable: true });
    Object.defineProperty(window, 'innerHeight', { value: height, configurable: true });
  }

  afterEach(() => windowSize(real.width, real.height));

  async function open(
    rect: { top: number; left: number; width: number; height: number },
    position: 'top' | 'bottom' | 'left' | 'right' = 'top',
  ) {
    windowSize(1440, 900);
    const { container } = render(Tooltip, {
      props: { text: 'Delete', position, children: trigger },
    });
    const wrapper = container.firstElementChild as HTMLElement;
    wrapper.getBoundingClientRect = () =>
      ({
        ...rect,
        right: rect.left + rect.width,
        bottom: rect.top + rect.height,
      }) as DOMRect;
    const tip = container.querySelector<HTMLElement>('[role="tooltip"]')!;
    Object.defineProperty(tip, 'offsetWidth', { value: 120, configurable: true });
    Object.defineProperty(tip, 'offsetHeight', { value: 30, configurable: true });
    await rest(wrapper);
    return tip;
  }

  it('keeps a hint on a trigger at the right edge 8px inside the window', async () => {
    const tip = await open({ top: 100, left: 1410, width: 20, height: 30 });
    const center = parseFloat(tip.style.left);
    expect(center + 60).toBeLessThanOrEqual(1432);
    expect(center - 60).toBeGreaterThanOrEqual(8);
  });

  it('flips below a trigger at the top of the window', async () => {
    const tip = await open({ top: 4, left: 400, width: 30, height: 30 });
    expect(tip.style.top).toBe('42px');
    expect(tip.className).not.toContain('-translate-y-full');
  });

  it('places a hint with room on every side exactly as before', async () => {
    const tip = await open({ top: 100, left: 400, width: 30, height: 30 });
    expect(tip.style.top).toBe('92px');
    expect(tip.style.left).toBe('415px');
    expect(tip.className).toContain('-translate-x-1/2 -translate-y-full');
  });

  it('flips a left hint to the right of a trigger at the left edge', async () => {
    const tip = await open({ top: 400, left: 10, width: 30, height: 30 }, 'left');
    expect(tip.style.left).toBe('48px');
    expect(tip.style.top).toBe('415px');
    expect(tip.className).not.toContain('-translate-x-full');
  });

  it('flips a right hint to the left of a trigger at the right edge', async () => {
    const tip = await open({ top: 400, left: 1400, width: 30, height: 30 }, 'right');
    expect(tip.style.left).toBe('1392px');
    expect(tip.style.top).toBe('415px');
    expect(tip.className).toContain('-translate-x-full');
  });
});

/*
 * The box sits a gap away from its trigger, and a pointer on its way there
 * leaves both for a moment. jsdom has no layout, so the trigger and the box
 * are placed by hand: a 30 px trigger at (400, 100) and a 120 by 30 box 8 px
 * above it.
 */
describe('Tooltip crossing to its hint', () => {
  type Edges = { top: number; bottom: number; left: number; right: number };

  async function hover(
    text = 'Delete',
    at: Edges = { top: 100, bottom: 130, left: 400, right: 430 },
    box: Edges = { top: 62, bottom: 92, left: 355, right: 475 },
  ) {
    const { container } = render(Tooltip, { props: { text, children: trigger } });
    const wrapper = container.firstElementChild as HTMLElement;
    wrapper.getBoundingClientRect = () => at as DOMRect;
    const tip = container.querySelector<HTMLElement>('[role="tooltip"]')!;
    tip.getBoundingClientRect = () => box as DOMRect;
    await rest(wrapper);
    return { wrapper, tip, shut: () => tip.classList.contains('invisible') };
  }

  it('stays open while the pointer crosses to it, and closes once the pointer turns away', async () => {
    const { wrapper, shut } = await hover();
    await fireEvent.mouseLeave(wrapper, {
      clientX: 415,
      clientY: 99,
      relatedTarget: document.body,
    });
    expect(shut()).toBe(false);
    await fireEvent.pointerMove(document.body, { clientX: 412, clientY: 95 });
    expect(shut()).toBe(false);
    await fireEvent.pointerMove(document.body, { clientX: 520, clientY: 95 });
    expect(shut()).toBe(true);
  });

  it('holds a fast step out of the trigger that lands nearer a hint shifted to one side', async () => {
    // Where the pointer comes out does not say which one it left.
    const { wrapper, shut } = await hover(
      'Delete',
      { top: 100, bottom: 132, left: 100, right: 140 },
      { top: 62, bottom: 92, left: 130, right: 260 },
    );
    await fireEvent.mouseLeave(wrapper, {
      clientX: 145,
      clientY: 96,
      relatedTarget: document.body,
    });
    await fireEvent.pointerMove(document.body, { clientX: 147, clientY: 94 });
    await fireEvent.pointerMove(document.body, { clientX: 149, clientY: 93 });
    expect(shut()).toBe(false);
  });

  it('stays open on the way back from it to the trigger', async () => {
    const { wrapper, tip, shut } = await hover();
    await fireEvent.pointerOver(tip);
    await fireEvent.mouseLeave(wrapper, {
      clientX: 415,
      clientY: 93,
      relatedTarget: document.body,
    });
    await fireEvent.pointerMove(document.body, { clientX: 415, clientY: 99 });
    expect(shut()).toBe(false);
    await fireEvent.pointerMove(document.body, { clientX: 520, clientY: 95 });
    expect(shut()).toBe(true);
  });

  it('stays open on the way back inside a layer that stops pointer over', async () => {
    const { wrapper, tip, shut } = await hover();
    const layer = document.createElement('div');
    wrapper.before(layer);
    layer.append(wrapper);
    layer.addEventListener('pointerover', (e) => e.stopPropagation());
    await fireEvent.pointerOver(tip);
    await fireEvent.mouseLeave(wrapper, {
      clientX: 415,
      clientY: 93,
      relatedTarget: document.body,
    });
    await fireEvent.pointerMove(document.body, { clientX: 415, clientY: 99 });
    expect(shut()).toBe(false);
  });

  it('closes at once when the pointer leaves by the side away from it', async () => {
    const { wrapper, shut } = await hover();
    await fireEvent.mouseLeave(wrapper, {
      clientX: 415,
      clientY: 131,
      relatedTarget: document.body,
    });
    expect(shut()).toBe(true);
  });

  it('closes at once when the pointer leaves the window, which sends no more moves', async () => {
    const { wrapper, shut } = await hover();
    await fireEvent.mouseLeave(wrapper, { clientX: 415, clientY: 99, relatedTarget: null });
    expect(shut()).toBe(true);
  });

  it('closes on a press while the pointer crosses', async () => {
    // The press lands on what lies under the gap, and what it opens would sit
    // under the hint.
    const { wrapper, shut } = await hover();
    await fireEvent.mouseLeave(wrapper, {
      clientX: 415,
      clientY: 99,
      relatedTarget: document.body,
    });
    await fireEvent.pointerDown(document.body, { clientX: 415, clientY: 96 });
    expect(shut()).toBe(true);
  });

  it('ends the crossing once the pointer is back on the trigger', async () => {
    const { wrapper, shut } = await hover();
    await fireEvent.mouseLeave(wrapper, {
      clientX: 415,
      clientY: 99,
      relatedTarget: document.body,
    });
    await fireEvent.pointerMove(wrapper.querySelector('button')!, { clientX: 415, clientY: 101 });
    await fireEvent.pointerMove(document.body, { clientX: 520, clientY: 95 });
    expect(shut()).toBe(false);
  });

  it('closes when another hint opens while the pointer crosses to it', async () => {
    // The way across can pass over a neighbor's trigger.
    const first = await hover();
    await fireEvent.mouseLeave(first.wrapper, {
      clientX: 415,
      clientY: 99,
      relatedTarget: document.body,
    });
    const second = await hover('Archive');
    expect(first.shut()).toBe(true);
    expect(second.shut()).toBe(false);
  });

  it('closes a hint the keyboard opened when the pointer opens another', async () => {
    const { container } = render(Tooltip, { props: { text: 'Delete', children: trigger } });
    const tip = container.querySelector('[role="tooltip"]')!;
    await fireEvent.keyDown(document.body, { key: 'Tab' });
    container.querySelector('button')!.focus();
    await tick();
    expect(tip.classList.contains('invisible')).toBe(false);

    const second = await hover('Archive');
    expect(tip.classList.contains('invisible')).toBe(true);
    expect(second.shut()).toBe(false);
  });

  it('closes a hint that stayed open while focus moved between its controls', async () => {
    const pair = createRawSnippet(() => ({
      render: () => '<span><button type="button">1</button><button type="button">2</button></span>',
    }));
    const { container } = render(Tooltip, { props: { text: 'Zoom', children: pair } });
    const tip = container.querySelector('[role="tooltip"]')!;
    const [one, two] = container.querySelectorAll('button');
    await fireEvent.keyDown(document.body, { key: 'Tab' });
    one.focus();
    await tick();
    two.focus();
    await tick();
    expect(tip.classList.contains('invisible')).toBe(false);

    await hover('Archive');
    expect(tip.classList.contains('invisible')).toBe(true);
  });
});
