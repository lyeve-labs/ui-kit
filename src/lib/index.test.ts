import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import type { ComponentProps } from 'svelte';
import { describe, expect, expectTypeOf, it } from 'vitest';
import * as kit from './index.js';
import type { AccentTone, CopyStatus, DocumentTitleFormat, StatusTone } from './index.js';

// Every component the package documents as public. Guards against an accidental
// dropped/renamed re-export in index.ts (the sole entry point consumers use).
const COMPONENTS = [
  // Layout & structure
  'Card',
  'Panel',
  'AppShell',
  'AuthShell',
  'PageShell',
  'PageHeader',
  'SectionHeading',
  'Section',
  'Columns',
  'Prose',
  'Image',
  'Quote',
  'NavBar',
  'Footer',
  'Gallery',
  'Divider',
  'Accordion',
  'AccordionItem',
  'Collapsible',
  'Table',
  'DescriptionList',
  'DiffView',
  'Toolbar',
  'ListToolbar',
  'TreeView',
  'SortableList',
  'Board',
  'Calendar',
  'SplitPane',
  // Forms & inputs
  'Button',
  'ButtonGroup',
  'Input',
  'PasswordInput',
  'Textarea',
  'NumberInput',
  'SearchInput',
  'FileInput',
  'ColorField',
  'Label',
  'Field',
  'FormMessage',
  'FormAssist',
  'SegmentedControl',
  'FilterChips',
  'Select',
  'MultiSelect',
  'Autocomplete',
  'DatePicker',
  'TimePicker',
  'DateTimePicker',
  'Checkbox',
  'CheckboxGroup',
  'Radio',
  'RadioGroup',
  'Toggle',
  'Dictation',
  // Navigation
  'Breadcrumb',
  'Tabs',
  'Pagination',
  'StepIndicator',
  'Dropdown',
  'SidebarNav',
  'AccountMenu',
  'AccountMenuItem',
  // Overlays
  'Modal',
  'Drawer',
  'Tooltip',
  'CommandPalette',
  // Feedback & status
  'Alert',
  'Banner',
  'RefusalNotice',
  'GateNotice',
  'Badge',
  'Tag',
  'Indicator',
  'Progress',
  'RouteProgress',
  'Spinner',
  'Skeleton',
  'EmptyState',
  'CheckoutSteps',
  'PluginCart',
  'Stat',
  'Kbd',
  'CopyButton',
  'CopyField',
  // Media
  'Avatar',
  'AvatarGroup',
  'Logo',
  // Theming & toasts
  'ThemeToggle',
  'Toaster',
  // Dialogs
  'DialogContainer',
  'Dialog',
  'ConfirmDialog',
] as const;

const FUNCTIONS = [
  'cn',
  'getTheme',
  'getThemePreference',
  'nextThemePreference',
  'resolveTheme',
  'setTheme',
  'setThemePreference',
  'systemTheme',
  'toggleTheme',
  'themeBootScript',
  'watchSystemTheme',
  'watchThemePreference',
  'checkPalette',
  'openDialog',
  'closeDialog',
  'dismissDialog',
  'dismissAllDialogs',
  'confirm',
  'setDialogMeta',
  'getDialogStack',
  'billedCount',
  'formatCents',
  'calendarRange',
  'ladderRows',
  'ladderState',
  'copyToClipboard',
  'setDocumentTitleFormat',
  'tabPanel',
  'assistField',
  'activeAssistForm',
  'placePanel',
  'focusRefusal',
] as const;

/**
 * Classes a consumer constructs. A class is a function at run time, so it
 * needs a list of its own to stay out of the component check below.
 */
const CLASSES = ['CopyState'] as const;

/**
 * Public values that are neither a component nor a function. `toast` and
 * `VERSION` predate the list and are named directly in the filter below.
 * `motion` is the namespace of transition presets.
 */
const CONSTANTS = ['THEME_PREFERENCES', 'motion'] as const;

type KitKey = keyof typeof kit;

describe('public API surface (@lyeve-labs/ui-kit)', () => {
  it.each(COMPONENTS)('exports the %s component as a Svelte component', (name) => {
    expect(kit).toHaveProperty(name);
    // Svelte 5 components compile to functions.
    expect(typeof kit[name as KitKey]).toBe('function');
  });

  it.each(FUNCTIONS)('exports %s as a function', (name) => {
    expect(typeof kit[name as KitKey]).toBe('function');
  });

  it('exports the toast store singleton with its tone helpers', () => {
    expect(kit.toast).toBeTypeOf('object');
    for (const method of ['push', 'dismiss', 'info', 'success', 'warn', 'error'] as const) {
      expect(typeof kit.toast[method]).toBe('function');
    }
  });

  it.each([
    'dialog',
    'scrim',
    'drawer',
    'popover',
    'toast',
    'fade',
    'collapse',
    'reorder',
    'swapPage',
    'glide',
  ])('exports motion.%s from the package entry', (name) => {
    expect(typeof (kit.motion as Record<string, unknown>)[name]).toBe('function');
  });

  it('exports the VERSION that package.json declares', () => {
    // Resolved from the runner's cwd, the package root, because the jsdom
    // environment hands modules an http import.meta.url that readFileSync rejects.
    const pkg = JSON.parse(readFileSync(resolve(process.cwd(), 'package.json'), 'utf8'));
    expect(kit.VERSION).toBe(pkg.version);
  });

  it('exports every component the list names', () => {
    for (const name of COMPONENTS) {
      expect(kit, `missing export: ${name}`).toHaveProperty(name);
    }
  });

  it('names every component it exports', () => {
    // The list used to be checked in one direction only, against a hardcoded
    // count. A component added to index.ts and not to the list was exported,
    // untested and invisible, and the count had to be hand-edited on every
    // change, which is a step that gets skipped. Comparing the two sets makes
    // the list complete by construction and retires the magic number.
    const exported = Object.keys(kit)
      .filter((name) => !FUNCTIONS.includes(name as (typeof FUNCTIONS)[number]))
      .filter((name) => !CONSTANTS.includes(name as (typeof CONSTANTS)[number]))
      .filter((name) => !CLASSES.includes(name as (typeof CLASSES)[number]))
      .filter((name) => name !== 'VERSION' && name !== 'toast')
      .sort();
    expect(exported).toEqual([...COMPONENTS].sort());
  });

  it('exports the preference order a three-state theme control cycles through', () => {
    // The control could offer dark and light and nothing else, which is why a
    // console forked it rather than adopt it. The order is exported so a
    // surface offering a subset states which subset rather than inventing one.
    expect(kit.THEME_PREFERENCES).toEqual(['light', 'dark', 'system']);
  });

  it('exports the copy state a consumer builds its own copy control on', () => {
    const state = new kit.CopyState();
    expect(state.status).toBe('idle');
    expectTypeOf(state.status).toEqualTypeOf<CopyStatus>();
    expectTypeOf(kit.copyToClipboard).toEqualTypeOf<(value: string) => Promise<boolean>>();
    state.dispose();
  });

  it('exports the panel placement as a Svelte action', () => {
    expectTypeOf(kit.placePanel).toEqualTypeOf<(node: HTMLElement) => { destroy(): void }>();
  });

  it('exports the shape of a document title format', () => {
    expectTypeOf<DocumentTitleFormat>().toEqualTypeOf<(title: string) => string>();
    expectTypeOf(kit.setDocumentTitleFormat).parameter(0).toEqualTypeOf<DocumentTitleFormat>();
  });

  it('exports the tone names an app maps its own states onto', () => {
    expectTypeOf<StatusTone>().toEqualTypeOf<'neutral' | 'brand' | 'success' | 'warn' | 'danger'>();
    expectTypeOf<AccentTone>().toEqualTypeOf<StatusTone | 'violet'>();
    // Each fits the components that take it, so a typed map passes straight in.
    expectTypeOf<StatusTone>().toMatchTypeOf<ComponentProps<typeof kit.Alert>['tone']>();
    expectTypeOf<StatusTone>().toMatchTypeOf<ComponentProps<typeof kit.Stat>['tone']>();
    expectTypeOf<AccentTone>().toMatchTypeOf<ComponentProps<typeof kit.Badge>['tone']>();
  });

  it('keeps the two-state helpers a consumer already calls', () => {
    // The three-state work is additive. Anything importing these keeps working.
    for (const name of ['getTheme', 'setTheme', 'toggleTheme', 'themeBootScript'] as const) {
      expect(typeof kit[name]).toBe('function');
    }
  });
});
