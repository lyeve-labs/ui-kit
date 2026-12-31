/**
 * @lyeve-labs/ui-kit: public API.
 *
 * Every component, utility, and store the library exposes is re-exported
 * from this single entry point. Consumers should import from
 * `'@lyeve-labs/ui-kit'` and never reach into deep paths: the directory layout
 * is an implementation detail.
 */

// Layout and structure
export { default as Card } from './components/Card.svelte';
export { default as Panel } from './components/Panel.svelte';
export { default as AppShell } from './components/AppShell.svelte';
export { default as AuthShell } from './components/AuthShell.svelte';
export { default as PageShell } from './components/PageShell.svelte';
export { default as PageHeader } from './components/PageHeader.svelte';
export { default as SectionHeading } from './components/SectionHeading.svelte';
// A page drawn for visitors, rendered on the server with no script
export { default as Section } from './components/Section.svelte';
export { default as Columns } from './components/Columns.svelte';
export { default as Prose } from './components/Prose.svelte';
export { default as Image } from './components/Image.svelte';
export { default as Quote } from './components/Quote.svelte';
export { default as NavBar } from './components/NavBar.svelte';
export { default as Footer } from './components/Footer.svelte';
export { default as Gallery } from './components/Gallery.svelte';
export { default as Divider } from './components/Divider.svelte';
export { default as Accordion } from './components/Accordion.svelte';
export { default as AccordionItem } from './components/AccordionItem.svelte';
export { default as Collapsible } from './components/Collapsible.svelte';
export { default as Table } from './components/Table.svelte';
export { default as DescriptionList } from './components/DescriptionList.svelte';
export { default as DiffView } from './components/DiffView.svelte';
export type { DiffChange } from './components/DiffView.svelte';
export { default as Toolbar } from './components/Toolbar.svelte';
export { default as ListToolbar } from './components/ListToolbar.svelte';
export { default as TreeView } from './components/TreeView.svelte';
export { default as SortableList } from './components/SortableList.svelte';
export type { SortableItem, SortableMove } from './components/SortableList.svelte';
export { default as Board } from './components/Board.svelte';
export type { BoardMove } from './components/Board.svelte';
export type { BoardCard, BoardColumn } from './internal/board.js';
export { default as Calendar } from './components/Calendar.svelte';
export type { CalendarItem } from './components/Calendar.svelte';
// A page that loads a month on the server needs the days its grid will draw.
export { calendarRange, type CalendarRange } from './internal/calendar-locale.js';
export { default as SplitPane } from './components/SplitPane.svelte';
export type { CellFit } from './components/Table.svelte';
export type { ImageRatio } from './components/Image.svelte';
export type { NavLink } from './components/NavBar.svelte';
export type { GalleryImage } from './components/Gallery.svelte';
export type { SocialNetwork } from './components/Footer.svelte';
export type { SidebarState } from './components/AppShell.svelte';
export type { PageWidth, SectionVariant } from './internal/layout.js';
export type { TreeNode, TriState } from './internal/tree.js';
// Stated once in an app's root layout, the format turns every PageShell's
// title into the browser tab's. An app that never states one gets no title
// element from the kit.
export { setDocumentTitleFormat, type DocumentTitleFormat } from './internal/document-title.js';

// Forms and inputs
export { default as Button } from './components/Button.svelte';
export { default as ButtonGroup } from './components/ButtonGroup.svelte';
export { default as Input } from './components/Input.svelte';
export { default as PasswordInput } from './components/PasswordInput.svelte';
export { default as Textarea } from './components/Textarea.svelte';
export { default as NumberInput } from './components/NumberInput.svelte';
export { default as SearchInput } from './components/SearchInput.svelte';
export { default as FileInput } from './components/FileInput.svelte';
export { default as ColorField } from './components/ColorField.svelte';
export type { ColorSwatch } from './components/ColorField.svelte';
export { default as Label } from './components/Label.svelte';
// The field furniture as a component, for a consumer composing a control the
// kit does not ship. internal/field.ts stays private, and a page that could
// not reach it hand-copied the class strings instead.
export { default as Field } from './components/Field.svelte';
export { default as FormMessage } from './components/FormMessage.svelte';
// An assistant reads and fills a form through the kit's controls inside a
// FormAssist. A control the kit does not ship registers through assistField,
// the function the kit's own controls call.
export { default as FormAssist } from './components/FormAssist.svelte';
export {
  activeAssistForm,
  assistField,
  type AssistField,
  type AssistFieldDescription,
  type AssistFieldSpec,
  type AssistKind,
  type AssistOption,
  type AssistPending,
  type AssistSkipReason,
  type AssistSuggestResult,
  type AssistValue,
  type FormAssistController,
} from './internal/assist.svelte.js';
export { default as SegmentedControl } from './components/SegmentedControl.svelte';
export { default as FilterChips } from './components/FilterChips.svelte';
export type { FilterChip } from './components/FilterChips.svelte';
export { default as Select } from './components/Select.svelte';
export { default as MultiSelect } from './components/MultiSelect.svelte';
export { default as Autocomplete } from './components/Autocomplete.svelte';
export { default as DatePicker } from './components/DatePicker.svelte';
export { default as TimePicker } from './components/TimePicker.svelte';
export { default as DateTimePicker } from './components/DateTimePicker.svelte';
export { default as Checkbox } from './components/Checkbox.svelte';
export { default as CheckboxGroup } from './components/CheckboxGroup.svelte';
export { default as Radio } from './components/Radio.svelte';
export { default as RadioGroup } from './components/RadioGroup.svelte';
export { default as Toggle } from './components/Toggle.svelte';
export { default as Dictation } from './components/Dictation.svelte';
export type { ChoiceSize, ChoiceVariant, ChoiceOrientation } from './internal/choice.js';
export type { ChoiceOption } from './components/CheckboxGroup.svelte';
export type { SelectOption } from './components/Select.svelte';
// One shape for both filtered lists: MultiSelect takes the same option array
// Autocomplete does, so a consumer types it once.
export type { ListOption } from './internal/listbox.svelte.js';
// A caller supplying its own matcher needs the shape the kit hands it. The
// module stays internal. Only the types a consumer must spell are public.
export type { FilterFn, FilterInput, FilterContext } from './internal/filter.js';

// Navigation
export { default as Breadcrumb } from './components/Breadcrumb.svelte';
export { default as Tabs } from './components/Tabs.svelte';
// The attributes that join an app's own panel to its tab in a Tabs strip.
export { tabPanel } from './internal/tab-panel.js';
export { default as Pagination } from './components/Pagination.svelte';
export { default as StepIndicator } from './components/StepIndicator.svelte';
export { default as Dropdown } from './components/Dropdown.svelte';
export { default as SidebarNav } from './components/SidebarNav.svelte';
export { default as AccountMenu } from './components/AccountMenu.svelte';
export { default as AccountMenuItem } from './components/AccountMenuItem.svelte';
export type { NavNode, NavTree } from './internal/nav-tree.js';

// Overlays
export { default as Modal } from './components/Modal.svelte';
export { default as Drawer } from './components/Drawer.svelte';
export { default as Tooltip } from './components/Tooltip.svelte';
export { default as CommandPalette } from './components/CommandPalette.svelte';
export type { PaletteCommand } from './components/CommandPalette.svelte';

// Feedback and status
export { default as Alert } from './components/Alert.svelte';
export { default as Banner } from './components/Banner.svelte';
export { default as Badge } from './components/Badge.svelte';
export { default as Tag } from './components/Tag.svelte';
export { default as Indicator } from './components/Indicator.svelte';
export { default as Progress } from './components/Progress.svelte';
export { default as RouteProgress } from './components/RouteProgress.svelte';
export { default as Spinner } from './components/Spinner.svelte';
export { default as Skeleton } from './components/Skeleton.svelte';
export { default as EmptyState } from './components/EmptyState.svelte';
export { default as CheckoutSteps } from './components/CheckoutSteps.svelte';
export { default as RefusalNotice } from './components/RefusalNotice.svelte';
export { default as GateNotice } from './components/GateNotice.svelte';
export type { Gate, GateText, GateWords } from './internal/gate.js';
export { default as PluginCart } from './components/PluginCart.svelte';
export type { QuickPick } from './components/PluginCart.svelte';
export {
  billedCount,
  formatCents,
  ladderRows,
  ladderState,
  type BillingPeriod,
  type CartCatalog,
  type CartPlugin,
  type CartQuote,
  type CartQuoteItem,
  type DiscountBracket,
  type LadderState,
} from './internal/pricing.js';
// The tone names the status and accent components take, for an app that maps
// its own states onto them and would otherwise restate the union.
export type { AccentTone, StatusTone } from './internal/tone.js';
export { default as Stat } from './components/Stat.svelte';
export { default as Kbd } from './components/Kbd.svelte';
export { default as CopyButton } from './components/CopyButton.svelte';
export { default as CopyField } from './components/CopyField.svelte';
// The clipboard write and the confirmation both copy controls run on, for a
// control the kit does not ship. A menu item that copies then falls back the
// same way on an insecure origin and confirms on the same clock.
export { CopyState, copyToClipboard, type CopyStatus } from './internal/copy.svelte.js';

// Media
export { default as Avatar } from './components/Avatar.svelte';
export { default as AvatarGroup } from './components/AvatarGroup.svelte';
// The product mark. Two applications carried their own copy of the same lockup
// and the two had drifted apart in size, in weight and in how they answered the
// theme. The kit owns it now.
export { default as Logo } from './components/Logo.svelte';

// Theming and toasts
export { default as ThemeToggle } from './components/ThemeToggle.svelte';
export { default as Toaster } from './components/Toaster.svelte';

// The toast queue
export { toast } from './stores/toast.svelte.js';
export type { Toast, ToastAction, ToastOptions, ToastTone } from './stores/toast.svelte.js';

// Dialogs, opened with openDialog or confirm
export { default as DialogContainer } from './components/dialog/DialogContainer.svelte';
export { default as Dialog } from './components/dialog/Dialog.svelte';
export { default as ConfirmDialog } from './components/dialog/ConfirmDialog.svelte';
export {
  openDialog,
  closeDialog,
  dismissDialog,
  dismissAllDialogs,
  confirm,
  setDialogMeta,
  getDialogStack,
} from './components/dialog/dialog-manager.svelte.js';
export type { ConfirmOptions } from './components/dialog/dialog-manager.svelte.js';
export type { DialogOptions, DialogEntry, DialogSize } from './components/dialog/types.js';

// Utilities
export { cn, type ClassValue } from './utils/cn.js';
// Moves focus to the first field a refused submit names, or else to the
// refusal itself, attached to the form with the refusal as its argument.
export { focusRefusal } from './utils/focus-refusal.js';
// The placement the kit's own menus open through, for a popover an app draws
// itself. It fits the panel to the column that clips it and refits on resize.
export { placePanel } from './internal/panel.js';
export {
  getTheme,
  getThemePreference,
  nextThemePreference,
  resolveTheme,
  setTheme,
  setThemePreference,
  systemTheme,
  themeBootScript,
  watchThemePreference,
  toggleTheme,
  watchSystemTheme,
  THEME_PREFERENCES,
  type Theme,
  type ThemePreference,
} from './utils/theme.js';
// The contrast rules the kit's own palettes pass, for an app that sets its
// own colors. An empty list means the palette passes.
export {
  checkPalette,
  type Palette,
  type PaletteOverrides,
  type PaletteProblem,
  type PaletteToken,
  type PaletteUse,
} from './utils/palette.js';

// Motion
// The entrances and exits as Svelte transitions, for a surface a consumer
// builds that the kit does not ship: `transition:motion.popover`,
// `animate:motion.reorder`. They read the duration and easing tokens, so a
// page that uses them cannot drift from the components beside it.
export * as motion from './motion.js';
export type { Rung as MotionRung, Curve as MotionCurve } from './motion.js';

// Version
// Generated from package.json by `pnpm version:sync`. Bump package.json, never
// this line. The build and the test suite fail when the two disagree.
export const VERSION = '0.76.0';
