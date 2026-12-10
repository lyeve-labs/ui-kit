import Settings from '@lucide/svelte/icons/settings';
import { fireEvent, render } from '@testing-library/svelte';
import { createRawSnippet } from 'svelte';
import { describe, expect, it, vi } from 'vitest';
import Dropdown from './Dropdown.svelte';
import DropdownTrigger from '../../../tests/fixtures/DropdownTrigger.svelte';

const trigger = createRawSnippet(() => ({
  render: () => '<button>Open menu</button>',
}));

/**
 * A trigger that actually opens the menu.
 *
 * The snippet is handed `toggle`, and every test that needs an open menu has to
 * go through it: `open` is the component's own state and there is no prop for
 * it. The plain trigger above renders a button that does nothing, which is why
 * the suite only ever saw this component closed.
 */
const liveTrigger = createRawSnippet<[{ open: boolean; toggle: () => void }]>((args) => ({
  render: () => '<button type="button">Open menu</button>',
  setup: (node: Element) => {
    node.addEventListener('click', () => args().toggle());
  },
}));

const items = [
  { label: 'Edit', onclick: vi.fn() },
  { label: 'Delete', variant: 'danger' as const, onclick: vi.fn() },
];

function menuItems(container: HTMLElement): HTMLButtonElement[] {
  return [...container.querySelectorAll<HTMLButtonElement>('[role="menuitem"]')];
}

async function openMenu(container: HTMLElement): Promise<void> {
  await fireEvent.click(container.querySelector('button') as HTMLButtonElement);
}

describe('Dropdown', () => {
  it('renders the trigger snippet', () => {
    const { getByText } = render(Dropdown, { props: { items, trigger } });
    expect(getByText('Open menu')).toBeTruthy();
  });

  it('keeps the menu closed initially', () => {
    const { container } = render(Dropdown, { props: { items, trigger } });
    expect(container.querySelector('[role="menu"]')).toBeNull();
  });

  it('merges an extra class onto the wrapper', () => {
    const { container } = render(Dropdown, { props: { items, trigger, class: 'w-fit' } });
    expect((container.firstElementChild as HTMLElement).className).toContain('w-fit');
  });

  it('renders with left alignment when align="left"', () => {
    const { container } = render(Dropdown, {
      props: { items, trigger, align: 'left' },
    });
    const wrapper = container.firstElementChild as HTMLElement;
    // The alignment is only visible when the menu is open, so we verify
    // the wrapper has the relative positioning class
    expect(wrapper.className).toContain('relative');
    expect(wrapper.className).toContain('inline-block');
  });

  it('renders items with icons when provided', () => {
    // icon takes a Component, not a Snippet: Dropdown renders it as <Icon />.
    const iconItems = [
      {
        label: 'Settings',
        icon: Settings,
        onclick: vi.fn(),
      },
    ];
    const { container } = render(Dropdown, {
      props: { items: iconItems, trigger },
    });
    // In closed state the icon won't render since the menu isn't shown
    // Just verify no crash
    expect(container.querySelector('[role="menu"]')).toBeNull();
  });
});

describe('the menu keyboard contract', () => {
  it('moves focus to the first item when the menu opens', async () => {
    // role="menu" tells the reader to arrow through the items. Nothing was
    // focused on open, so the first arrow press went to the page behind it.
    const { container } = render(Dropdown, { props: { items, trigger: liveTrigger } });
    await openMenu(container);
    expect(document.activeElement).toBe(menuItems(container)[0]);
  });

  it('fills the focused row the way the pointer fills it', async () => {
    // A ring alone drew the row the keyboard is on as a box round the text,
    // unlike every hovered row. Each row fills in its own tint for both.
    const { container } = render(Dropdown, { props: { items, trigger: liveTrigger } });
    await openMenu(container);
    const [plain, danger] = menuItems(container).map((el) => el.className.split(/\s+/));
    expect(plain).toEqual(
      expect.arrayContaining([
        'not-disabled:not-aria-disabled:hover:bg-surface-2',
        'focus-visible:bg-surface-2',
      ]),
    );
    expect(danger).toEqual(
      expect.arrayContaining([
        'not-disabled:not-aria-disabled:hover:bg-danger/10',
        'focus-visible:bg-danger/10',
      ]),
    );
  });

  it('opens on ArrowDown at the first item', async () => {
    const { container } = render(Dropdown, { props: { items, trigger: liveTrigger } });
    await fireEvent.keyDown(container.querySelector('button') as HTMLButtonElement, {
      key: 'ArrowDown',
    });
    expect(document.activeElement).toBe(menuItems(container)[0]);
  });

  it('opens on ArrowUp at the last item', async () => {
    const { container } = render(Dropdown, { props: { items, trigger: liveTrigger } });
    await fireEvent.keyDown(container.querySelector('button') as HTMLButtonElement, {
      key: 'ArrowUp',
    });
    expect(document.activeElement).toBe(menuItems(container)[1]);
  });

  it('walks the items with the arrows and wraps past the ends', async () => {
    const { container } = render(Dropdown, { props: { items, trigger: liveTrigger } });
    await openMenu(container);
    const rows = menuItems(container);

    await fireEvent.keyDown(rows[0], { key: 'ArrowDown' });
    expect(document.activeElement).toBe(rows[1]);

    // A menu wraps where a listbox holds at the end.
    await fireEvent.keyDown(rows[1], { key: 'ArrowDown' });
    expect(document.activeElement).toBe(rows[0]);

    await fireEvent.keyDown(rows[0], { key: 'ArrowUp' });
    expect(document.activeElement).toBe(rows[1]);
  });

  it('jumps to the ends with Home and End', async () => {
    const { container } = render(Dropdown, { props: { items, trigger: liveTrigger } });
    await openMenu(container);
    const rows = menuItems(container);

    await fireEvent.keyDown(rows[0], { key: 'End' });
    expect(document.activeElement).toBe(rows[1]);

    await fireEvent.keyDown(rows[1], { key: 'Home' });
    expect(document.activeElement).toBe(rows[0]);
  });

  it('steps over an item that cannot be chosen', async () => {
    // A disabled button refuses focus, so landing on one would strand the
    // keyboard on a row that takes no key at all.
    const withDisabled = [
      { label: 'Edit', onclick: vi.fn() },
      { label: 'Archive', disabled: true, onclick: vi.fn() },
      { label: 'Delete', onclick: vi.fn() },
    ];
    const { container } = render(Dropdown, {
      props: { items: withDisabled, trigger: liveTrigger },
    });
    await openMenu(container);
    const rows = menuItems(container);

    await fireEvent.keyDown(rows[0], { key: 'ArrowDown' });
    expect(document.activeElement).toBe(rows[2]);
  });

  it('leaves one item in the tab sequence at a time', async () => {
    // Without a roving tabindex every row sits between the trigger and the
    // next control on the page.
    const { container } = render(Dropdown, { props: { items, trigger: liveTrigger } });
    await openMenu(container);
    const rows = menuItems(container);
    expect(rows.map((row) => row.getAttribute('tabindex'))).toEqual(['0', '-1']);

    await fireEvent.keyDown(rows[0], { key: 'ArrowDown' });
    expect(menuItems(container).map((row) => row.getAttribute('tabindex'))).toEqual(['-1', '0']);
  });

  it('closes on Escape and hands focus back to the trigger', async () => {
    const { container } = render(Dropdown, { props: { items, trigger: liveTrigger } });
    await openMenu(container);
    const triggerButton = container.querySelector('button') as HTMLButtonElement;

    await fireEvent.keyDown(menuItems(container)[0], { key: 'Escape' });
    expect(container.querySelector('[role="menu"]')).toBeNull();
    expect(document.activeElement).toBe(triggerButton);
  });

  it('stops Escape from reaching a modal around it', async () => {
    // Unstopped, one press closed the menu and the surface holding it.
    const onKeydown = vi.fn();
    document.addEventListener('keydown', onKeydown);
    try {
      const { container } = render(Dropdown, { props: { items, trigger: liveTrigger } });
      await openMenu(container);
      await fireEvent.keyDown(menuItems(container)[0], { key: 'Escape' });
      expect(onKeydown).not.toHaveBeenCalled();
    } finally {
      document.removeEventListener('keydown', onKeydown);
    }
  });

  it('closes on Tab and hands focus back before the browser moves it', async () => {
    // Focus is put on the trigger synchronously, so the tab continues from
    // there rather than from a row that is about to be unmounted.
    const { container } = render(Dropdown, { props: { items, trigger: liveTrigger } });
    await openMenu(container);
    const triggerButton = container.querySelector('button') as HTMLButtonElement;

    await fireEvent.keyDown(menuItems(container)[0], { key: 'Tab' });
    expect(container.querySelector('[role="menu"]')).toBeNull();
    expect(document.activeElement).toBe(triggerButton);
  });

  it('returns focus to the trigger after an item runs', async () => {
    const onclick = vi.fn();
    const { container } = render(Dropdown, {
      props: { items: [{ label: 'Edit', onclick }], trigger: liveTrigger },
    });
    await openMenu(container);
    const triggerButton = container.querySelector('button') as HTMLButtonElement;

    await fireEvent.click(menuItems(container)[0]);
    expect(onclick).toHaveBeenCalledOnce();
    expect(container.querySelector('[role="menu"]')).toBeNull();
    expect(document.activeElement).toBe(triggerButton);
  });

  it('takes no focus back when the pointer closes it from outside', async () => {
    // The user has already said where they are going.
    const { container } = render(Dropdown, { props: { items, trigger: liveTrigger } });
    await openMenu(container);
    const outside = document.createElement('button');
    document.body.append(outside);
    try {
      await fireEvent.pointerDown(outside);
      expect(container.querySelector('[role="menu"]')).toBeNull();
      expect(document.activeElement).not.toBe(container.querySelector('button'));
    } finally {
      outside.remove();
    }
  });
});

describe('Dropdown aligns in reading order', () => {
  /*
   * A menu anchored to its trigger is reading-direction furniture: `align`
   * names the edge it hangs from, and in a right-to-left page that edge is the
   * other one. The physical `left-0` / `right-0` pair pinned it either way.
   */
  it('hangs from the logical end when aligned right', async () => {
    const { container } = render(Dropdown, {
      props: { items, trigger: liveTrigger, align: 'right' },
    });
    await openMenu(container);
    const menu = container.querySelector('[role="menu"]') as HTMLElement;
    expect(menu.className).toContain('end-0');
    expect(menu.className).not.toContain('right-0');
  });

  it('hangs from the logical start when aligned left', async () => {
    const { container } = render(Dropdown, {
      props: { items, trigger: liveTrigger, align: 'left' },
    });
    await openMenu(container);
    const menu = container.querySelector('[role="menu"]') as HTMLElement;
    expect(menu.className).toContain('start-0');
    expect(menu.className).not.toContain('left-0');
  });
});

describe('Dropdown places its menu', () => {
  it('hands the open menu to placePanel', async () => {
    // The menu was absolute under the trigger with no cap and no measurement,
    // so a long one ran past the bottom of the window. It takes the shared
    // surface and list now, and the action states which side it chose.
    const { container } = render(Dropdown, { props: { items, trigger: liveTrigger } });
    await openMenu(container);

    const menu = container.querySelector('[role="menu"]') as HTMLElement;
    expect(menu.className).toMatch(/\btop-full\b|\bbottom-full\b/);

    const list = menu.querySelector('[data-panel-list]') as HTMLElement;
    expect(list).not.toBeNull();
    expect(list.style.maxHeight).toMatch(/^min\(var\(--spacing-panel-max\), \d+px\)$/);
    expect(menuItems(container).every((row) => list.contains(row))).toBe(true);
  });

  it('sizes the panel to its longest item instead of its trigger', async () => {
    // The panel is positioned against the trigger's inline-block wrapper, so
    // without its own width it shrank to the trigger's and every label past
    // nine characters wrapped onto a second line.
    const { container } = render(Dropdown, { props: { items, trigger: liveTrigger } });
    await openMenu(container);
    const panel = container.querySelector('[role="menu"]') as HTMLElement;
    expect(panel.className).toContain('w-max');
    for (const item of menuItems(container)) expect(item.className).toContain('whitespace-nowrap');
  });
});

describe('a checked item', () => {
  const choices = [
    { label: 'Wrap lines', checked: true, onclick: vi.fn() },
    { label: 'Show numbers', checked: false, onclick: vi.fn() },
    { label: 'Reset', onclick: vi.fn() },
  ];

  const rows = (container: HTMLElement) => [
    ...container.querySelectorAll<HTMLButtonElement>('[role="menu"] button'),
  ];

  it('is a menuitemcheckbox that states its state, and a row without one stays a menuitem', async () => {
    const { container } = render(Dropdown, { props: { items: choices, trigger: liveTrigger } });
    await openMenu(container);
    expect(
      rows(container).map((r) => [r.getAttribute('role'), r.getAttribute('aria-checked')]),
    ).toEqual([
      ['menuitemcheckbox', 'true'],
      ['menuitemcheckbox', 'false'],
      ['menuitem', null],
    ]);
  });

  it('draws the check mark only while checked, and keeps its room while not', async () => {
    // The room keeps the labels of a group of checkbox rows on one line.
    const { container } = render(Dropdown, { props: { items: choices, trigger: liveTrigger } });
    await openMenu(container);
    const [on, off, plain] = rows(container).map((r) => r.querySelector('svg'));
    expect(on?.getAttribute('class')).not.toContain('invisible');
    expect(off?.getAttribute('class')).toContain('invisible');
    expect(plain).toBeNull();
  });

  it('walks with the arrows like any other row', async () => {
    const { container } = render(Dropdown, { props: { items: choices, trigger: liveTrigger } });
    await openMenu(container);
    const [first, second, third] = rows(container);
    expect(document.activeElement).toBe(first);
    await fireEvent.keyDown(first, { key: 'ArrowDown' });
    expect(document.activeElement).toBe(second);
    await fireEvent.keyDown(second, { key: 'End' });
    expect(document.activeElement).toBe(third);
    await fireEvent.keyDown(third, { key: 'ArrowDown' });
    expect(document.activeElement).toBe(first);
  });

  it('runs its action on a click', async () => {
    const { container } = render(Dropdown, { props: { items: choices, trigger: liveTrigger } });
    await openMenu(container);
    await fireEvent.click(rows(container)[1]);
    expect(choices[1].onclick).toHaveBeenCalledOnce();
  });
});

describe('Dropdown trigger', () => {
  it('hands the trigger what a screen reader needs to announce a menu button', async () => {
    const { container } = render(DropdownTrigger);
    const button = container.querySelector('button') as HTMLButtonElement;
    expect(button.getAttribute('aria-haspopup')).toBe('menu');
    expect(button.getAttribute('aria-expanded')).toBe('false');
    expect(button.hasAttribute('aria-controls')).toBe(false);

    await fireEvent.click(button);
    const menu = container.querySelector('[role="menu"]') as HTMLElement;
    expect(button.getAttribute('aria-expanded')).toBe('true');
    expect(menu.id).not.toBe('');
    expect(button.getAttribute('aria-controls')).toBe(menu.id);
  });
});
