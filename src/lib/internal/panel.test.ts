import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import {
  PANEL_ABOVE,
  PANEL_BELOW,
  PANEL_EMPTY,
  PANEL_GROUP_LABEL,
  PANEL_LIST,
  PANEL_LIST_UNCAPPED,
  PANEL_OPTION,
  PANEL_OPTION_ACTIVE,
  PANEL_OPTION_DISABLED,
  PANEL_OPTION_SELECTED,
  PANEL_SURFACE,
  panelOption,
  placePanel,
} from './panel.js';

/**
 * These assertions are the guards the panel classes have to pass, restated
 * against the constants themselves. The consistency suite reads the .svelte
 * files, so a class string that moved into a .ts module leaves its scope. A
 * regression here would ship with the whole suite green.
 */

const CONSTANTS: [string, string][] = [
  ['PANEL_SURFACE', PANEL_SURFACE],
  ['PANEL_LIST', PANEL_LIST],
  ['PANEL_OPTION', PANEL_OPTION],
  ['PANEL_OPTION_ACTIVE', PANEL_OPTION_ACTIVE],
  ['PANEL_OPTION_SELECTED', PANEL_OPTION_SELECTED],
  ['PANEL_OPTION_DISABLED', PANEL_OPTION_DISABLED],
  ['PANEL_EMPTY', PANEL_EMPTY],
  ['PANEL_GROUP_LABEL', PANEL_GROUP_LABEL],
];

const tokens = (cls: string): string[] => cls.split(/\s+/).filter(Boolean);

const hasAll = (cls: string, part: string): boolean => {
  const present = new Set(tokens(cls));
  return tokens(part).every((t) => present.has(t));
};

const hasAny = (cls: string, part: string): boolean => {
  const present = new Set(tokens(cls));
  return tokens(part).some((t) => present.has(t));
};

/** Utilities that set the same property, minus their variant prefix. */
const bare = (cls: string): string[] => tokens(cls).filter((t) => !t.includes(':'));

describe('panel class strings', () => {
  it.each(CONSTANTS)('%s uses no arbitrary value', (_name, cls) => {
    // DatePicker sized its panel w-[17rem]. An arbitrary value answers to no
    // token, so changing the scale leaves it behind.
    expect(cls).not.toMatch(/\[[^\]]*\]/);
  });

  it.each(CONSTANTS)('%s builds no class out of a runtime value', (_name, cls) => {
    // Tailwind matches whole class names in source text. An interpolated class
    // matches no candidate, so it generates no rule and silently does nothing.
    expect(cls).not.toMatch(/[{}$]/);
  });

  it.each(CONSTANTS)('%s names no color the palette does not own', (_name, cls) => {
    expect(cls).not.toMatch(/#[0-9a-fA-F]{3,8}/);
    expect(cls).not.toMatch(
      /\b(?:slate|gray|zinc|neutral|stone|red|orange|amber|yellow|lime|green|emerald|teal|cyan|sky|blue|indigo|violet|purple|fuchsia|pink|rose)-\d{2,3}\b/,
    );
  });

  it.each(CONSTANTS)('%s names no duration the theme does not', (_name, cls) => {
    // The theme's defaults complete a bare transition-colors. A number beside
    // it is a speed nobody chose.
    expect(cls).not.toMatch(/duration-\d/);
  });
});

describe('the surface', () => {
  it('draws the border every other floating surface draws, lifted by its shadow and lit edge', () => {
    // line-strong drew a gray frame round every menu and listbox, harder than
    // the account menu, the dialog and the card beside them, and it buried the
    // top highlight. The shadow and the highlight set the panel apart now.
    expect(hasAll(PANEL_SURFACE, 'border-line')).toBe(true);
    expect(PANEL_SURFACE).not.toMatch(/border-line-strong/);
    expect(hasAll(PANEL_SURFACE, 'shadow-popover')).toBe(true);
    expect(hasAll(PANEL_SURFACE, 'inset-shadow-highlight')).toBe(true);
  });

  it('clips its rows to its rounded shape', () => {
    // A backstop for a caller's stray full-width child. The rows themselves
    // stay inside the frame by construction, see below.
    expect(hasAll(PANEL_SURFACE, 'overflow-hidden')).toBe(true);
    expect(hasAll(PANEL_SURFACE, 'rounded-xl')).toBe(true);
  });

  it('leaves the offset and the side to placePanel', () => {
    // mt-1 on the surface would survive a flip and push an upward panel down
    // into its own trigger. The action states top-full mt-1 or bottom-full
    // mb-1, and nothing else may.
    expect(bare(PANEL_SURFACE).filter((t) => /^(?:mt|mb|top|bottom)-/.test(t))).toEqual([]);
    expect(hasAll(PANEL_BELOW, 'top-full mt-1')).toBe(true);
    expect(hasAll(PANEL_ABOVE, 'bottom-full mb-1')).toBe(true);
  });
  it('leaves the width to the caller', () => {
    // w-full suits a listbox and min-w-36 a menu. Fixing one here would make
    // the calendar wrong.
    expect(bare(PANEL_SURFACE).filter((t) => /^(?:w|min-w|max-w)-/.test(t))).toEqual([]);
  });

  it('carries the resting text color so a row overrides it once', () => {
    expect(hasAll(PANEL_SURFACE, 'text-fg')).toBe(true);
    expect(bare(PANEL_OPTION).filter((t) => /^text-(?:fg|brand|faint|muted)$/.test(t))).toEqual([]);
  });
});

describe('the rows inside the frame', () => {
  it('insets the rows so a ring never reaches the rounded corners', () => {
    // The ring on a full-width square row was cut at the panel's corners on
    // the first and last row, an arc that read unfinished.
    expect(hasAll(PANEL_LIST, 'px-1')).toBe(true);
    expect(hasAll(PANEL_OPTION, 'rounded-lg')).toBe(true);
    expect(hasAll(PANEL_OPTION_ACTIVE, 'ring-inset')).toBe(true);
  });

  it('marks the row the keyboard is on in the focus color', () => {
    // The active row is where focus is in a list whose input holds DOM focus,
    // so it draws the focus ring's color rather than full brand.
    expect(hasAll(PANEL_OPTION_ACTIVE, 'ring-focus')).toBe(true);
  });

  it('keeps the heading and the empty line flush with row text', () => {
    // The list's inset moved the rows in. A heading at its old padding would
    // hang past the labels under it.
    const pad = (cls: string): string[] => bare(cls).filter((t) => /^px-/.test(t));
    expect(pad(PANEL_GROUP_LABEL)).toEqual(pad(PANEL_OPTION));
    expect(pad(PANEL_EMPTY)).toEqual(pad(PANEL_OPTION));
  });
});

describe('the scrolling region', () => {
  const theme = readFileSync(join(__dirname, '../styles/theme.css'), 'utf8');

  it('caps its height with a token, not with max-h-60', () => {
    expect(hasAll(PANEL_LIST, 'max-h-panel-max')).toBe(true);
    expect(PANEL_LIST).not.toContain('max-h-60');
  });

  it('has a token to resolve against', () => {
    // max-h-panel-max with no --spacing-panel-max generates no rule at all,
    // which reads as a panel that simply never scrolls.
    expect(theme).toMatch(/--spacing-control:[^\n]*\n\s*--spacing-panel-max:\s*15rem;/);
  });

  it('is positioned, so a hidden label in a row cannot scroll the surface', () => {
    // The surface clips, and a clipping box still scrolls when told to. A
    // hidden label below the list's fold, held by the surface rather than the
    // list, gave the surface a scroll range that focusing a row could use,
    // and the search field above the list went with it.
    expect(hasAll(PANEL_LIST, 'relative')).toBe(true);
  });

  it('owns the scroll, so the surface does not', () => {
    // Autocomplete scrolled the surface and MultiSelect an inner region. On the
    // surface the sticky search field scrolls away with the options.
    expect(hasAll(PANEL_LIST, 'overflow-y-auto')).toBe(true);
    // The surface clips. It never scrolls.
    expect(PANEL_SURFACE).not.toMatch(/overflow(?:-[xy])?-(?:auto|scroll)/);
  });
});

describe('panelOption', () => {
  const ROWS = [
    { active: false, selected: false, disabled: false },
    { active: true, selected: false, disabled: false },
    { active: false, selected: true, disabled: false },
    { active: true, selected: true, disabled: false },
    { active: false, selected: false, disabled: true },
    { active: true, selected: false, disabled: true },
    { active: false, selected: true, disabled: true },
    { active: true, selected: true, disabled: true },
  ];

  it.each(ROWS)(
    'active=$active selected=$selected disabled=$disabled',
    ({ active, selected, disabled }) => {
      const out = panelOption({ active, selected, disabled });

      expect(hasAll(out, PANEL_OPTION), 'every row keeps the shared base').toBe(true);
      expect(hasAll(out, PANEL_OPTION_SELECTED)).toBe(selected);
      expect(hasAny(out, PANEL_OPTION_SELECTED)).toBe(selected);
      expect(hasAll(out, PANEL_OPTION_DISABLED)).toBe(disabled);
      expect(hasAny(out, PANEL_OPTION_DISABLED)).toBe(disabled);
      expect(hasAll(out, PANEL_OPTION_ACTIVE)).toBe(active && !disabled);
      expect(hasAny(out, PANEL_OPTION_ACTIVE)).toBe(active && !disabled);
    },
  );

  it('never paints a disabled row as the active descendant', () => {
    // Arrowing past a disabled row leaves it active. Ringing it says Enter will
    // choose it, and Enter will not.
    const out = panelOption({ active: true, selected: false, disabled: true });
    expect(tokens(out)).not.toContain('ring-1');
    expect(tokens(out)).not.toContain('bg-surface-2');
    expect(tokens(out)).toContain('pointer-events-none');
  });

  it('keeps a selected row selected after it is disabled', () => {
    const out = panelOption({ active: false, selected: true, disabled: true });
    expect(tokens(out)).toContain('text-brand');
  });

  it.each(ROWS)(
    'gives one utility per property at active=$active selected=$selected disabled=$disabled',
    ({ active, selected, disabled }) => {
      // Two utilities for one property resolve in the order Tailwind emits
      // them, not the order they were written, so the loser is unpredictable.
      const out = panelOption({ active, selected, disabled });
      expect(new Set(tokens(out)).size, 'a class is repeated').toBe(tokens(out).length);
      expect(bare(out).filter((t) => /^bg-/.test(t)).length).toBeLessThanOrEqual(1);
      expect(
        bare(out).filter((t) => /^text-(?:fg|brand|faint|muted|danger|warn|success)$/.test(t))
          .length,
      ).toBeLessThanOrEqual(1);
    },
  );
});

describe('placePanel', () => {
  const rect = (top: number, bottom: number): DOMRect =>
    ({ top, bottom, left: 0, right: 0, width: 0, height: bottom - top, x: 0, y: top }) as DOMRect;

  interface Fixture {
    clip: HTMLDivElement;
    anchor: HTMLDivElement;
    surface: HTMLDivElement;
    list: HTMLDivElement;
  }

  /**
   * A wrapper inside an optional scroller, holding a surface with a list, the
   * shape every control renders. jsdom lays nothing out, so every rect and
   * the panel's natural height are stated by the test.
   */
  function mount(opts: {
    anchor: [number, number];
    clip?: [number, number];
    natural: number;
    viewport?: number;
  }): Fixture {
    const clip = document.createElement('div');
    if (opts.clip !== undefined) {
      clip.style.overflowY = 'auto';
      clip.getBoundingClientRect = () => rect(opts.clip![0], opts.clip![1]);
      // The room is read inside the clip's borders and scrollbars. Here it has
      // neither, unless a test states a scrollbar, so the inner box follows
      // whatever rect the test gives the clip.
      Object.defineProperty(clip, 'clientHeight', {
        configurable: true,
        get: () => clip.getBoundingClientRect().height,
      });
      Object.defineProperty(clip, 'clientWidth', {
        configurable: true,
        get: () => clip.getBoundingClientRect().right - clip.getBoundingClientRect().left,
      });
    }
    const anchor = document.createElement('div');
    anchor.getBoundingClientRect = () => rect(opts.anchor[0], opts.anchor[1]);
    const surface = document.createElement('div');
    surface.className = PANEL_SURFACE;
    Object.defineProperty(surface, 'scrollHeight', { get: () => opts.natural });
    const list = document.createElement('div');
    list.className = PANEL_LIST;
    list.setAttribute('data-panel-list', '');
    surface.append(list);
    anchor.append(surface);
    clip.append(anchor);
    document.body.append(clip);
    Object.defineProperty(window, 'innerHeight', {
      configurable: true,
      value: opts.viewport ?? 800,
    });
    return { clip, anchor, surface, list };
  }

  afterEach(() => {
    document.body.innerHTML = '';
    vi.restoreAllMocks();
  });

  it('stays below when the panel fits there', () => {
    const f = mount({ anchor: [100, 140], natural: 200 });
    const action = placePanel(f.surface);
    expect(hasAll(f.surface.className, PANEL_BELOW)).toBe(true);
    expect(hasAny(f.surface.className, PANEL_ABOVE)).toBe(false);
    // 800 - 140 - 8
    expect(f.list.style.maxHeight).toBe('min(var(--spacing-panel-max), 652px)');
    action.destroy();
  });

  it('flips above when nothing fits below and the room above is larger', () => {
    const f = mount({ anchor: [700, 740], natural: 200 });
    const action = placePanel(f.surface);
    expect(hasAll(f.surface.className, PANEL_ABOVE)).toBe(true);
    expect(hasAny(f.surface.className, PANEL_BELOW)).toBe(false);
    // 700 - 0 - 8
    expect(f.list.style.maxHeight).toBe('min(var(--spacing-panel-max), 692px)');
    action.destroy();
  });

  it('stays below when it fits there even with more room above', () => {
    // Below is where a native select opens. Flipping for room alone would put
    // every list in the lower half of a page above its field.
    const f = mount({ anchor: [500, 540], natural: 200 });
    const action = placePanel(f.surface);
    expect(hasAll(f.surface.className, PANEL_BELOW)).toBe(true);
    action.destroy();
  });

  it('keeps the side with more room when neither fits', () => {
    const f = mount({ anchor: [300, 340], natural: 600 });
    const action = placePanel(f.surface);
    // 460 below, 292 above: below wins and the list is capped to it.
    expect(hasAll(f.surface.className, PANEL_BELOW)).toBe(true);
    expect(f.list.style.maxHeight).toBe('min(var(--spacing-panel-max), 452px)');
    action.destroy();
  });

  it('measures against a scrolling ancestor rather than the viewport', () => {
    // A modal body clips what floats past it. The window had room. The body
    // did not, and the panel opened into the part of it nobody could reach.
    const f = mount({ anchor: [400, 440], clip: [100, 500], natural: 200 });
    const action = placePanel(f.surface);
    expect(hasAll(f.surface.className, PANEL_ABOVE)).toBe(true);
    // 400 - 100 - 8
    expect(f.list.style.maxHeight).toBe('min(var(--spacing-panel-max), 292px)');
    action.destroy();
  });

  it('flips above when its container runs past the bottom of the window', () => {
    // A list taller than the window: the container has room below the row and
    // the window has none, so the menu opened out of sight.
    const f = mount({ anchor: [594, 622], clip: [100, 1000], natural: 118, viewport: 720 });
    const action = placePanel(f.surface);
    expect(hasAll(f.surface.className, PANEL_ABOVE)).toBe(true);
    // 594 - 100 - 8
    expect(f.list.style.maxHeight).toBe('min(var(--spacing-panel-max), 486px)');
    action.destroy();
  });

  it('keeps to the part of its container an outer scroller shows, and follows its scroll', () => {
    const f = mount({ anchor: [70, 98], clip: [-400, 1000], natural: 118, viewport: 720 });
    const outer = document.createElement('div');
    outer.style.overflowY = 'auto';
    outer.getBoundingClientRect = () => rect(56, 300);
    Object.defineProperty(outer, 'clientHeight', { value: 244 });
    Object.defineProperty(outer, 'clientWidth', { value: 0 });
    f.clip.replaceWith(outer);
    outer.append(f.clip);
    const action = placePanel(f.surface);
    expect(hasAll(f.surface.className, PANEL_BELOW)).toBe(true);
    // 300 - 98 - 8
    expect(f.list.style.maxHeight).toBe('min(var(--spacing-panel-max), 194px)');
    f.anchor.getBoundingClientRect = () => rect(200, 228);
    outer.dispatchEvent(new Event('scroll'));
    expect(hasAll(f.surface.className, PANEL_ABOVE)).toBe(true);
    // 200 - 56 - 8
    expect(f.list.style.maxHeight).toBe('min(var(--spacing-panel-max), 136px)');
    action.destroy();
  });

  it('keeps the place in its list when a container scrolls', () => {
    const f = mount({ anchor: [300, 340], clip: [100, 700], natural: 440 });
    const action = placePanel(f.surface);
    f.list.scrollTop = 120;
    // A browser clamps the place while the list stands at its full height.
    const style = f.list.style;
    let height = style.maxHeight;
    Object.defineProperty(style, 'maxHeight', {
      configurable: true,
      get: () => height,
      set: (next: string) => {
        height = next;
        if (next === '') f.list.scrollTop = 40;
      },
    });
    f.clip.dispatchEvent(new Event('scroll'));
    expect(f.list.scrollTop).toBe(120);
    action.destroy();
  });

  it('ignores the scrollers around a fixed overlay, which do not clip it', () => {
    const f = mount({ anchor: [400, 440], clip: [100, 700], natural: 200 });
    const outer = document.createElement('div');
    outer.style.overflowY = 'auto';
    outer.getBoundingClientRect = () => rect(0, 450);
    Object.defineProperty(outer, 'clientHeight', { value: 450 });
    const overlay = document.createElement('div');
    overlay.style.position = 'fixed';
    f.clip.replaceWith(outer);
    outer.append(overlay);
    overlay.append(f.clip);
    const action = placePanel(f.surface);
    expect(hasAll(f.surface.className, PANEL_BELOW)).toBe(true);
    action.destroy();
  });

  it('caps an uncapped region by the room alone', () => {
    // A calendar is a fixed grid taller than the token cap sized for a list of
    // rows. Under the token every month would scroll. Under the room alone it
    // scrolls only inside a modal too short to hold it.
    const f = mount({ anchor: [400, 440], clip: [100, 500], natural: 290 });
    f.list.setAttribute('data-panel-list', PANEL_LIST_UNCAPPED);
    const action = placePanel(f.surface);
    expect(hasAll(f.surface.className, PANEL_ABOVE)).toBe(true);
    expect(f.list.style.maxHeight).toBe('292px');
    action.destroy();
  });

  it('re-measures when the scrolling ancestor scrolls', () => {
    const f = mount({ anchor: [400, 440], clip: [100, 500], natural: 200 });
    const action = placePanel(f.surface);
    expect(hasAll(f.surface.className, PANEL_ABOVE)).toBe(true);

    f.anchor.getBoundingClientRect = () => rect(150, 190);
    f.clip.dispatchEvent(new Event('scroll'));
    expect(hasAll(f.surface.className, PANEL_BELOW)).toBe(true);
    expect(f.list.style.maxHeight).toBe('min(var(--spacing-panel-max), 302px)');
    action.destroy();
  });

  it('slides a panel wider than the room beside its anchor back inside the viewport', () => {
    // The calendar under a finger is 320px and its field starts at the page
    // gutter, so on a 320px phone it ran 24px past the right edge.
    const width = Object.getOwnPropertyDescriptor(window, 'innerWidth');
    Object.defineProperty(window, 'innerWidth', { configurable: true, value: 320 });
    try {
      const at = (left: number, panel: number) => {
        const f = mount({ anchor: [100, 140], natural: 200 });
        f.anchor.getBoundingClientRect = () => ({ ...rect(100, 140), left }) as DOMRect;
        Object.defineProperty(f.surface, 'offsetWidth', { value: panel });
        const action = placePanel(f.surface);
        const shift = f.surface.style.translate;
        action.destroy();
        return shift;
      };
      expect(at(24, 320)).toBe('-24px');
      expect(at(24, 272)).toBe('');
      // Wider than the screen, it keeps its start edge on the screen.
      expect(at(24, 400)).toBe('-24px');
      // A start edge off the left, as an end-anchored panel in a right-to-left
      // page, comes back inside and keeps the gap from the edge.
      expect(at(-16, 300)).toBe('24px');
    } finally {
      if (width) Object.defineProperty(window, 'innerWidth', width);
    }
  });

  it('keeps a panel inside the clip it scrolls in as well as the viewport', () => {
    // A Modal body on a 360px phone clips at 17 and 343. Clamped to the
    // viewport alone, the 320px touch calendar ran 10px past the body and was
    // cut, and the body scrolled sideways.
    const width = Object.getOwnPropertyDescriptor(window, 'innerWidth');
    Object.defineProperty(window, 'innerWidth', { configurable: true, value: 360 });
    try {
      const at = (left: number, panel: number, rtl = false) => {
        const f = mount({ anchor: [100, 140], clip: [0, 800], natural: 200 });
        f.clip.getBoundingClientRect = () => ({ ...rect(0, 800), left: 17, right: 343 }) as DOMRect;
        f.anchor.getBoundingClientRect = () => ({ ...rect(100, 140), left }) as DOMRect;
        Object.defineProperty(f.surface, 'offsetWidth', { value: panel });
        if (rtl) f.surface.style.direction = 'rtl';
        const action = placePanel(f.surface);
        const shift = f.surface.style.translate;
        cap = f.surface.style.maxWidth;
        action.destroy();
        return shift;
      };
      let cap = '';
      // 33 + 320 = 353, 10px past the clip.
      expect(at(33, 320)).toBe('-10px');
      expect(cap, 'a panel that fits keeps its width').toBe('');
      expect(at(33, 300)).toBe('');
      // Wider than the 326px of room, it shrinks to the room, so a Modal body
      // on a narrow phone does not scroll sideways, and keeps its start edge
      // at the clip's.
      expect(at(33, 340)).toBe('-16px');
      expect(cap).toBe('326px');
      // In a right-to-left page the start edge is the right one.
      expect(at(33, 340, true)).toBe('-30px');
      expect(cap).toBe('326px');
    } finally {
      if (width) Object.defineProperty(window, 'innerWidth', width);
    }
  });

  it('keeps the room inside the clip scrollbar', () => {
    // A filter row's last date field in a shell region that shows a 15px
    // scrollbar: the border box reaches 343 and the content shows to 328.
    // Slid to the border box, the calendar ended under the scrollbar.
    const width = Object.getOwnPropertyDescriptor(window, 'innerWidth');
    Object.defineProperty(window, 'innerWidth', { configurable: true, value: 360 });
    try {
      const f = mount({ anchor: [100, 140], clip: [0, 800], natural: 200 });
      f.clip.getBoundingClientRect = () => ({ ...rect(0, 800), left: 17, right: 343 }) as DOMRect;
      Object.defineProperty(f.clip, 'clientWidth', { configurable: true, value: 311 });
      f.anchor.getBoundingClientRect = () =>
        ({ ...rect(100, 140), left: 33, right: 177 }) as DOMRect;
      Object.defineProperty(f.surface, 'offsetWidth', { value: 300 });
      const action = placePanel(f.surface);
      // 33 + 300 = 333, 5px past 328. Its field's end is too far left to align with.
      expect(f.surface.style.translate).toBe('-5px');
      action.destroy();
    } finally {
      if (width) Object.defineProperty(window, 'innerWidth', width);
    }
  });

  describe('beside the edge of the window', () => {
    const at = (anchor: [number, number], panel: number, opts: { rtl?: boolean } = {}) => {
      const f = mount({ anchor: [100, 140], natural: 200 });
      f.anchor.getBoundingClientRect = () =>
        ({ ...rect(100, 140), left: anchor[0], right: anchor[1] }) as DOMRect;
      Object.defineProperty(f.surface, 'offsetWidth', { value: panel });
      if (opts.rtl) {
        // An end-anchored panel: its right edge sits at its anchor's.
        f.surface.style.direction = 'rtl';
        Object.defineProperty(f.surface, 'offsetLeft', { value: anchor[1] - anchor[0] - panel });
      }
      const action = placePanel(f.surface);
      const shift = f.surface.style.translate;
      action.destroy();
      return shift;
    };
    let width: PropertyDescriptor | undefined;
    beforeEach(() => {
      width = Object.getOwnPropertyDescriptor(window, 'innerWidth');
      Object.defineProperty(window, 'innerWidth', { configurable: true, value: 1280 });
    });
    afterEach(() => {
      if (width) Object.defineProperty(window, 'innerWidth', width);
    });

    it('aligns with the end of its anchor before it slides', () => {
      // A 144px date field ending at 1248 and its 272px calendar. Slid by its
      // overflow it started 96px left of the field and ended 32px past it.
      expect(at([1104, 1248], 272)).toBe('-128px');
    });

    it('aligns with the start of its anchor in a right-to-left page', () => {
      expect(at([40, 184], 272, { rtl: true })).toBe('128px');
    });

    it('keeps a gap from the edge when neither edge of its anchor fits', () => {
      // 1100px from 200 runs to 1300. Aligned with its anchor's end at 250 it
      // would start off the screen, so it slides, and stops 8px short of the
      // edge rather than on it.
      expect(at([200, 250], 1100)).toBe('-28px');
    });

    it('stays where it is when it fits', () => {
      expect(at([400, 544], 272)).toBe('');
    });

    it('stays aligned with an anchor that touches the edge when it fits', () => {
      // A field flush with the room's start edge. Read against the gap, a 400px
      // field sent its calendar to the far end, and a 144px one slid it 8px off
      // its field.
      expect(at([0, 400], 272)).toBe('');
      expect(at([0, 144], 272)).toBe('');
      expect(at([1136, 1280], 272, { rtl: true })).toBe('');
    });
  });

  describe('in a container too short for it on either side', () => {
    /**
     * A one-field modal body is about 100px tall, so either side of its field
     * holds about 30px. Capped to that, a calendar showed its month row and
     * nothing else, and a list showed no whole row.
     */
    function short(opts: { natural: number; rows?: number; row?: number; uncapped?: boolean }) {
      const f = mount({ anchor: [130, 174], clip: [100, 204], natural: opts.natural });
      if (opts.uncapped) f.list.setAttribute('data-panel-list', PANEL_LIST_UNCAPPED);
      for (let i = 0; i < (opts.rows ?? 0); i++) {
        const row = document.createElement('div');
        row.setAttribute('role', 'option');
        Object.defineProperty(row, 'offsetHeight', { get: () => opts.row ?? 44 });
        f.list.append(row);
      }
      Object.defineProperty(f.list, 'scrollHeight', { get: () => opts.natural });
      Object.defineProperty(f.surface, 'offsetHeight', { get: () => opts.natural });
      return f;
    }

    it('keeps a calendar whole below its field and makes room for it there', () => {
      const f = short({ natural: 287, uncapped: true });
      f.surface.getBoundingClientRect = () => rect(178, 465);
      const scroll = vi.fn();
      f.clip.scrollBy = scroll;
      const action = placePanel(f.surface);
      expect(hasAll(f.surface.className, PANEL_BELOW)).toBe(true);
      expect(f.list.style.maxHeight).toBe('');
      // The surface's height and the 4px PANEL_BELOW opens above it.
      expect(f.anchor.style.marginBottom).toBe('291px');
      // Taller than the body, so the body scrolls its top into view, and only
      // down: a sideways scroll would undo the slide that kept it in view.
      expect(scroll).toHaveBeenCalledWith(0, 78);
      action.destroy();
      expect(f.anchor.style.marginBottom).toBe('');
    });

    it('keeps a long list at its token cap rather than the room', () => {
      const f = short({ natural: 242, rows: 12 });
      const action = placePanel(f.surface);
      expect(hasAll(f.surface.className, PANEL_BELOW)).toBe(true);
      expect(f.list.style.maxHeight).toBe('');
      expect(f.anchor.style.marginBottom).toBe('246px');
      action.destroy();
    });

    it('keeps a short list whole', () => {
      const f = short({ natural: 98, rows: 2 });
      const action = placePanel(f.surface);
      expect(f.list.style.maxHeight).toBe('');
      expect(f.anchor.style.marginBottom).toBe('102px');
      action.destroy();
    });

    it('holds the room it made when the container scrolls', () => {
      // The room it made lengthens the container, and measuring that as room
      // to spare would give it back and shrink the panel on the next scroll.
      const f = short({ natural: 287, uncapped: true });
      const action = placePanel(f.surface);
      f.clip.getBoundingClientRect = () => rect(100, 600);
      f.clip.dispatchEvent(new Event('scroll'));
      expect(f.anchor.style.marginBottom).toBe('291px');
      expect(f.list.style.maxHeight).toBe('');
      action.destroy();
    });

    it('makes no room for a list that a scroll carries to where neither side holds it', () => {
      // An open menu whose row the reader scrolls to the window's edge. Making
      // room then pushed the rows under it down and moved the reader's scroll.
      const f = mount({ anchor: [300, 340], clip: [280, 700], natural: 118 });
      const action = placePanel(f.surface);
      const cap = f.list.style.maxHeight;
      const scroll = vi.fn();
      f.clip.scrollBy = scroll;
      Object.defineProperty(f.list, 'scrollHeight', { get: () => 118 });
      f.anchor.getBoundingClientRect = () => rect(740, 780);
      f.clip.getBoundingClientRect = () => rect(720, 1140);
      f.clip.dispatchEvent(new Event('scroll'));
      expect(f.anchor.style.marginBottom).toBe('');
      expect(f.list.style.maxHeight).toBe(cap);
      expect(hasAll(f.surface.className, PANEL_BELOW)).toBe(true);
      expect(scroll).not.toHaveBeenCalled();
      // A phone's address bar folds away as the page scrolls, which resizes the window.
      window.dispatchEvent(new Event('resize'));
      expect(f.anchor.style.marginBottom).toBe('');
      expect(scroll).not.toHaveBeenCalled();
      // Back where a side holds it, and then in a window that holds it no longer.
      f.anchor.getBoundingClientRect = () => rect(300, 340);
      f.clip.getBoundingClientRect = () => rect(280, 700);
      f.clip.dispatchEvent(new Event('scroll'));
      f.clip.getBoundingClientRect = () => rect(280, 360);
      window.dispatchEvent(new Event('resize'));
      expect(f.anchor.style.marginBottom).not.toBe('');
      action.destroy();
    });

    it('keeps a panel above its anchor on such a scroll', () => {
      const f = mount({ anchor: [700, 740], natural: 118 });
      Object.defineProperty(f.list, 'scrollHeight', { get: () => 118 });
      const action = placePanel(f.surface);
      expect(hasAll(f.surface.className, PANEL_ABOVE)).toBe(true);
      // A window of 160px holds neither side of an anchor in its middle.
      Object.defineProperty(window, 'innerHeight', { configurable: true, value: 160 });
      f.anchor.getBoundingClientRect = () => rect(60, 100);
      window.dispatchEvent(new Event('scroll'));
      expect(hasAll(f.surface.className, PANEL_ABOVE)).toBe(true);
      expect(f.anchor.style.marginBottom).toBe('');
      action.destroy();
    });

    it('still fits sideways when the window narrows after such a scroll', () => {
      const width = Object.getOwnPropertyDescriptor(window, 'innerWidth');
      Object.defineProperty(window, 'innerWidth', { configurable: true, value: 1280 });
      try {
        const wide = (top: number, bottom: number): DOMRect =>
          ({ ...rect(top, bottom), left: 200, right: 300, width: 100 }) as DOMRect;
        const f = mount({ anchor: [300, 340], clip: [280, 700], natural: 118 });
        f.clip.getBoundingClientRect = () => ({ ...rect(280, 700), right: 1280 }) as DOMRect;
        f.anchor.getBoundingClientRect = () => wide(300, 340);
        Object.defineProperty(f.list, 'scrollHeight', { get: () => 118 });
        Object.defineProperty(f.surface, 'offsetWidth', { value: 144 });
        const action = placePanel(f.surface);
        expect(f.surface.style.translate).toBe('');
        f.anchor.getBoundingClientRect = () => wide(740, 780);
        f.clip.getBoundingClientRect = () => ({ ...rect(720, 1140), right: 1280 }) as DOMRect;
        f.clip.dispatchEvent(new Event('scroll'));
        expect(f.surface.style.translate).toBe('');
        f.clip.getBoundingClientRect = () => ({ ...rect(720, 1140), right: 320 }) as DOMRect;
        Object.defineProperty(window, 'innerWidth', { configurable: true, value: 320 });
        window.dispatchEvent(new Event('resize'));
        // It ends with its anchor at 300, where it ran on to 344.
        expect(f.surface.style.translate).toBe('-44px');
        expect(f.anchor.style.marginBottom).toBe('');
        action.destroy();
      } finally {
        if (width) Object.defineProperty(window, 'innerWidth', width);
      }
    });

    it('scrolls each container around it until the panel is in view', () => {
      const f = short({ natural: 98, rows: 2 });
      const outer = document.createElement('div');
      outer.style.overflowY = 'auto';
      outer.getBoundingClientRect = () => rect(90, 190);
      Object.defineProperty(outer, 'clientHeight', { value: 100 });
      f.clip.replaceWith(outer);
      outer.append(f.clip);
      let top = 178;
      f.surface.getBoundingClientRect = () => rect(top, top + 98);
      const inner = vi.fn((_x: number, by: number) => void (top -= by));
      const around = vi.fn((_x: number, by: number) => void (top -= by));
      f.clip.scrollBy = inner as unknown as typeof f.clip.scrollBy;
      outer.scrollBy = around as unknown as typeof outer.scrollBy;
      const action = placePanel(f.surface);
      // To the top of the first at 100, then on to the top of the second at 90.
      expect(inner).toHaveBeenCalledWith(0, 78);
      expect(around).toHaveBeenCalledWith(0, 10);
      action.destroy();
    });

    it('scrolls the window for a panel in the page and never for one in a fixed overlay', () => {
      for (const position of ['static', 'fixed']) {
        const f = short({ natural: 287, uncapped: true });
        f.surface.getBoundingClientRect = () => rect(778, 1065);
        const overlay = document.createElement('div');
        overlay.style.position = position;
        f.clip.replaceWith(overlay);
        overlay.append(f.clip);
        const page = vi.spyOn(window, 'scrollBy').mockImplementation(() => {});
        const action = placePanel(f.surface);
        // 778 + 287 + 8 - 800
        if (position === 'static') expect(page).toHaveBeenCalledWith(0, 273);
        else expect(page).not.toHaveBeenCalled();
        action.destroy();
        page.mockRestore();
      }
    });

    it('still caps a list to a side that holds a few of its rows', () => {
      // 3 rows of 36px and the list's padding fit above, so it opens there
      // and scrolls, as it always has.
      const f = mount({ anchor: [300, 340], clip: [100, 360], natural: 440 });
      for (let i = 0; i < 12; i++) {
        const row = document.createElement('div');
        row.setAttribute('role', 'option');
        Object.defineProperty(row, 'offsetHeight', { get: () => 36 });
        f.list.append(row);
      }
      Object.defineProperty(f.list, 'scrollHeight', { get: () => 440 });
      const action = placePanel(f.surface);
      expect(hasAll(f.surface.className, PANEL_ABOVE)).toBe(true);
      expect(f.list.style.maxHeight).toBe('min(var(--spacing-panel-max), 192px)');
      expect(f.anchor.style.marginBottom).toBe('');
      action.destroy();
    });

    it('caps a list of tall rows under a heading to a side that holds three of them', () => {
      // A problems menu in a short window: rows of 54px under a 32px heading,
      // 234px below the trigger and little above. Four rows and the heading
      // need 248px, three need 194px, so the list scrolls in the room below
      // instead of lengthening the page around the trigger.
      const f = mount({ anchor: [100, 148], natural: 464, viewport: 390 });
      for (let i = 0; i < 8; i++) {
        const row = document.createElement('div');
        row.setAttribute('role', 'menuitem');
        Object.defineProperty(row, 'offsetHeight', { get: () => 54 });
        f.list.append(row);
      }
      Object.defineProperty(f.list, 'scrollHeight', { get: () => 432 });
      Object.defineProperty(f.list, 'offsetHeight', { get: () => 432 });
      Object.defineProperty(f.surface, 'offsetHeight', { get: () => 464 });
      const action = placePanel(f.surface);
      expect(hasAll(f.surface.className, PANEL_BELOW)).toBe(true);
      // 390 - 148 - 8, less the heading.
      expect(f.list.style.maxHeight).toBe('min(var(--spacing-panel-max), 202px)');
      expect(f.anchor.style.marginBottom).toBe('');
      action.destroy();
    });
  });

  it('removes its listeners on destroy', () => {
    const f = mount({ anchor: [100, 140], clip: [0, 800], natural: 200 });
    const onClip = vi.spyOn(f.clip, 'removeEventListener');
    const onWindow = vi.spyOn(window, 'removeEventListener');
    const action = placePanel(f.surface);
    action.destroy();
    expect(onClip).toHaveBeenCalledWith('scroll', expect.any(Function));
    expect(onWindow).toHaveBeenCalledWith('resize', expect.any(Function));

    // Nothing listens any more, so a scroll leaves the classes as they were.
    f.surface.classList.remove(...PANEL_BELOW.split(' '));
    f.clip.dispatchEvent(new Event('scroll'));
    expect(hasAny(f.surface.className, PANEL_BELOW)).toBe(false);
  });

  it('does nothing without a window', () => {
    const f = mount({ anchor: [700, 740], natural: 200 });
    vi.stubGlobal('window', undefined);
    try {
      const action = placePanel(f.surface);
      expect(f.surface.className).toBe(PANEL_SURFACE);
      expect(f.list.style.maxHeight).toBe('');
      action.destroy();
    } finally {
      vi.unstubAllGlobals();
    }
  });
});
