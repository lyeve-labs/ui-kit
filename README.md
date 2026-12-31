# @lyeve-labs/ui-kit

A component library for Svelte 5 and Tailwind CSS 4, with a dark and a light
theme drawn from one stylesheet of design tokens. It is the design system the
[LyEve](https://lyeve.com) applications are built from.

[![License: MIT](https://img.shields.io/badge/license-MIT-blue.svg)](LICENSE)
[![Svelte 5](https://img.shields.io/badge/svelte-5-ff3e00.svg)](https://svelte.dev)
[![Tailwind CSS 4](https://img.shields.io/badge/tailwind-v4-38bdf8.svg)](https://tailwindcss.com)

```bash
pnpm add @lyeve-labs/ui-kit @lucide/svelte
```

```svelte
<script lang="ts">
  import { Button, Card, Toaster, toast } from '@lyeve-labs/ui-kit';
  import '@lyeve-labs/ui-kit/styles.css';
</script>

<Card title="Welcome">
  <p>Your account is ready.</p>
  <Button onclick={() => toast.success('Invitation sent.')}>Invite teammate</Button>
</Card>

<Toaster />
```

With Tailwind's Vite plugin in place (see [Install](#install)), importing the
stylesheet is the only setup. There is no config file and no theme provider.
The toast shows only where a `<Toaster />` is mounted.

## What the package holds

- **Components** for layout, forms, navigation, overlays and feedback, listed below.
- **Two themes:** Soft Dark, the default, and Soft Light, switched by the `data-theme` attribute on `<html>`.
- **One stylesheet:** `@lyeve-labs/ui-kit/styles.css` declares every token, and the components style themselves with Tailwind utilities that read them.
- **Svelte 5 runes and snippets**, with every prop typed.
- **Native elements:** a `<Button />` renders a `<button>` and an `<Input />` an `<input>`.

## Component list

<details>
<summary>Components, organized by purpose</summary>

**Layout and structure**
Card, Panel, AppShell, AuthShell, PageShell, PageHeader, SectionHeading, Divider, Accordion, AccordionItem, Collapsible, Table, DescriptionList, DiffView, Toolbar, ListToolbar, TreeView, SortableList, Board, Calendar, SplitPane

**Forms and inputs**
Button, ButtonGroup, Input, PasswordInput, CopyField, Textarea, NumberInput, SearchInput, FileInput, ColorField, Label, Field, FormMessage, FormAssist, SegmentedControl, FilterChips, Select, MultiSelect, Autocomplete, DatePicker, TimePicker, DateTimePicker, Checkbox, CheckboxGroup, Radio, RadioGroup, Toggle, Dictation

**Navigation**
Breadcrumb, Tabs, Pagination, StepIndicator, Dropdown, SidebarNav, AccountMenu, AccountMenuItem

**Overlays**
Modal, Drawer, Tooltip, CommandPalette

**Dialogs**
Dialog, DialogContainer, ConfirmDialog (plus the `openDialog` and `confirm` services)

**Feedback and status**
Alert, Banner, RefusalNotice, GateNotice, Badge, Tag, Indicator, Progress, RouteProgress, Spinner, Skeleton, CheckoutSteps, EmptyState, PluginCart, Stat, Kbd, CopyButton

**Media**
Avatar, AvatarGroup, Logo, Image, Gallery

**Pages for visitors**
Section, Columns, Prose, Quote, NavBar, Footer

**Theming**
ThemeToggle, Toaster (plus the `toast` service)

</details>

## Requirements

- **Svelte 5.0** or newer
- **Tailwind CSS v4** with the `@tailwindcss/vite` plugin
- **`@lucide/svelte`** 0.511 or newer, below 2.0
- **Node 24** or newer

## Install

```bash
pnpm add @lyeve-labs/ui-kit @lucide/svelte
# or npm install @lyeve-labs/ui-kit @lucide/svelte
# or yarn add @lyeve-labs/ui-kit @lucide/svelte
```

The icon set is a peer dependency, so it installs once, the application picks
the version, and the bundle carries one copy of each icon. pnpm and npm install
a missing peer for you. yarn does not, so name it in the command as above.

If you don't have Tailwind v4 yet:

```bash
pnpm add -D tailwindcss @tailwindcss/vite
```

```ts
// vite.config.ts
import { sveltekit } from '@sveltejs/kit/vite';
import tailwindcss from '@tailwindcss/vite';
import { defineConfig } from 'vite';

export default defineConfig({
  plugins: [tailwindcss(), sveltekit()],
});
```

## Use

Import the stylesheet once at the top of your app's CSS entry:

```css
/* src/app.css */
@import '@lyeve-labs/ui-kit/styles.css';
```

Then use the components in your routes:

```svelte
<script lang="ts">
  import { Button, Card, Toaster, toast } from '@lyeve-labs/ui-kit';
</script>

<Card title="Profile" description="Update your details.">
  <Button onclick={() => toast.success('Saved.')}>Save</Button>
</Card>

<Toaster />
```

Mount one `<Toaster />` in your root layout. It takes no props and draws the
toasts the `toast` service queues:

| Call                               | Does                                      |
| ---------------------------------- | ----------------------------------------- |
| `toast.success(message, options?)` | queues a success toast and returns its id |
| `toast.info(message, options?)`    | the same in the brand tone                |
| `toast.warn(message, options?)`    | the same in the warning tone              |
| `toast.error(message, options?)`   | the same in the danger tone               |
| `toast.dismiss(id)`                | removes a toast before its timeout        |

`options` is `{ timeout, action }`, or a number that is the timeout alone.
`timeout` is in milliseconds and defaults to 4000. A timeout of 0 keeps the
toast until it is dismissed. A warning or a failure always stays until it is
dismissed, whatever the timeout.

A timed toast stops counting while the pointer rests on it or focus is inside
it, and counts on once both have left. A screen reader announces a warning or a failure at once,
and every other toast when it pauses.

`action` is `{ label, run }`, one button on the toast, such as Undo. Pressing
it calls `run` and closes the toast. A toast with an action stays at least 10
seconds, so the reader has time to reach it:

```ts
toast.success('Entry deleted.', { action: { label: 'Undo', run: restore } });
```

## Theming

The kit ships two themes, and one attribute switches between them:

```html
<html data-theme="light">
  <!-- light mode -->
</html>
<html>
  <!-- dark mode (default) -->
</html>
<html data-theme="system">
  <!-- light or dark, as the operating system asks, with no script -->
</html>
```

Or use the helpers, which also store the reader's choice:

```ts
import { setThemePreference, getTheme } from '@lyeve-labs/ui-kit';

setThemePreference('light'); // 'dark', 'light' or 'system', returns the theme applied
getTheme(); // 'dark' | 'light'
```

The helpers write `light` or `dark` to the attribute and resolve the `system`
preference when they run. Only markup names `system`, for a page that runs no
script.

To keep the first paint in the reader's theme, run the script that
`themeBootScript()` returns before the page draws. In SvelteKit:

1. In `src/app.html`, put a theme color and a placeholder in the `<head>`,
   before `%sveltekit.head%`:

   ```html
   <meta name="theme-color" content="#0b1422" />
   <script>
     %theme-boot%
   </script>
   ```

2. In `src/hooks.server.ts`, write the script into the placeholder:

   ```ts
   import type { Handle } from '@sveltejs/kit';
   import { themeBootScript } from '@lyeve-labs/ui-kit';

   const boot = themeBootScript();

   export const handle: Handle = ({ event, resolve }) =>
     resolve(event, { transformPageChunk: ({ html }) => html.replace('%theme-boot%', boot) });
   ```

The page source then shows the script inside the tag. It sets `data-theme`
from the stored choice or the operating system, paints the theme color with
the theme's ink, and repaints it whenever the theme changes, so the browser
chrome matches the page. Under a content security policy, give the tag
`nonce="%sveltekit.nonce%"` or allow the script by its hash, which stays the
same for a given kit version.

To match your own brand, override individual tokens after the import, once
for each theme. The `@theme` block sets the dark palette. The
light palette is its own rule, and yours outranks the kit's because it comes
after the import. A token you leave out keeps the kit's value, and a page
printed under these rules stays black on white.

```css
@import '@lyeve-labs/ui-kit/styles.css';

@theme {
  --color-brand: #ff5e9c;
  --color-brand-light: #ff85b3;
  --color-brand-deep: #f0508f;
}

html[data-theme='light'] {
  --color-brand: #b51758;
  --color-brand-light: #9f144d;
  --color-brand-deep: #8b1244;
}
```

Focus rings, the focus outline and a focused field's border draw in
`brand-deep`, through the `focus` color (`ring-focus`, `outline-focus`,
`border-focus`). Set all three brand tokens, or the rings keep the kit's
color beside your brand. The color is read where each control sits, so a
wrapper that sets its own brand tokens recolors the rings inside it too.

A page that names `system` takes its light palette from a copy of that rule
inside `@media (prefers-color-scheme: light)`, so its light overrides go there
too:

```css
@media (prefers-color-scheme: light) {
  html[data-theme='system'] {
    --color-brand: #b51758;
    --color-brand-light: #9f144d;
    --color-brand-deep: #8b1244;
  }
}
```

Colors interact. In the light theme a filled button's label is near white,
and the primary button lays a faint white lift over its fill. A bright hover
color fails there: `#e91e63` as the light `brand-light` leaves the label at
3.77:1. `checkPalette` finds pairs like that. It runs the contrast rules the
kit's own palettes pass over your colors. It returns each pair below its WCAG
2.2 floor with the theme, where it is painted, the two tokens, the ratio and
the floor. An empty list means the palette passes:

```ts
import { checkPalette } from '@lyeve-labs/ui-kit';

expect(
  checkPalette({
    dark: { brand: '#ff5e9c', 'brand-light': '#ff85b3', 'brand-deep': '#f0508f' },
    light: { brand: '#b51758', 'brand-light': '#9f144d', 'brand-deep': '#8b1244' },
  }),
).toEqual([]);
```

It reads `#rgb` and `#rrggbb`, and it throws on any other format, on a token
it does not check and on a theme other than `dark` and `light`, so a typo
cannot pass.

Every color above follows the theme, which is right for anything the app
paints itself. Some outlines sit over content the app does not own, such as a
hover or a selection ring over a customer's page. Such an outline cannot know
the colors under it, and no theme color reads on all of them. The brand ring
measures 1.77:1 on a white page in the dark theme and 2.40:1 on a near-black
page in the light theme, where an outline needs 3:1. For that outline the kit
declares a pair that stays the same in every theme and scheme:

| Token                     | Value     |
| ------------------------- | --------- |
| `--color-selection-dark`  | `#0b1422` |
| `--color-selection-light` | `#ffffff` |

Each is a Tailwind color like the others, so `outline-selection-dark`,
`ring-selection-light` and `stroke-selection-dark` work as `outline-brand`
does. Draw the ring in the brand with a 1px line of each inside it, side by
side, so one of the two always reads:

```svelte
<div
  class="pointer-events-none absolute rounded-sm outline-2 outline-brand ring-1 ring-selection-light ring-inset"
>
  <div class="absolute inset-px rounded-sm ring-1 ring-selection-dark ring-inset"></div>
</div>
```

The two read 18.46:1 against each other. On a background as dark as `#0b1422`
or darker the light line reads 18.46:1 or more. On any lighter background the
two ratios multiply to exactly 18.46, so the larger is at least its square
root:

| Background | Dark line | Light line | Better of the two |
| ---------- | --------- | ---------- | ----------------- |
| `#ffffff`  | 18.46:1   | 1.00:1     | 18.46:1           |
| `#00d4ff`  | 10.43:1   | 1.77:1     | 10.43:1           |
| `#0a8791`  | 4.29:1    | 4.29:1     | 4.29:1            |
| `#005a77`  | 2.40:1    | 7.70:1     | 7.70:1            |
| `#0b1422`  | 1.00:1    | 18.46:1    | 18.46:1           |

A mid tone such as `#0a8791` is the worst case: it reads 4.297:1 against both
lines, so on any background one line reads 4.29:1 or more and clears 3:1. Both variables are emitted whether or not a class names
them, so an SVG stroke or a canvas can read `var(--color-selection-dark)`
directly.

## A page without a Tailwind build

`styles.css` is Tailwind source, so a page with no Tailwind build of its own
gets no class rules from it. `site.css` is the same stylesheet compiled for
the components a site's blocks draw with: Accordion, AccordionItem, Badge,
Button, Card, Checkbox, Columns, Field, Footer, FormMessage, Gallery, Image,
Input, Label, NavBar, Prose, Quote, Section, SectionHeading and Textarea. It carries the dark
default, the light palette and `system`, so the page names its scheme on
`<html>` as above.

```ts
import '@lyeve-labs/ui-kit/site.css';
```

A static page can link the file from `dist/site.css` instead. Any other
component needs the Tailwind build.

A site sets its own look on the root, after the stylesheet, and the
components follow. Each value has a default, so a site sets only what it
changes:

```css
:root {
  --radius-md: 4px; /* every kit rung is a multiple of it: 0 squares the page */
  --font-heading: 'Source Serif 4', serif;
  --spacing-site-md: 1.5rem; /* xs, sm, lg and xl follow at 1/4, 1/2, 2 and 4 times */
  --spacing-column-min: 280px; /* columns stack below this width */
  --spacing-gutter: 24px; /* the gap between columns */
  --color-brand-2: #b45309; /* a second color, once for each scheme the page draws */
}
```

Set `--radius-md` and `--spacing-site-md` on `:root` itself. The other rungs
are worked out there, so a value set on an element inside the page reaches
only the components that read md directly.

A part of a page can draw in its own scheme, whatever the page's. A
`Section` with an overlay over its image does this, and any element can:

```html
<div data-scheme="dark">
  <!-- the dark palette inside, on a light or a dark page -->
</div>
```

A site with its own palette writes its dark colors into a
`[data-scheme='dark']` rule as well, the same way a light palette is written
twice for `system`, and its light colors into `[data-scheme='light']`. That
includes `--color-brand-2`: a part works out its second color from its own
palette, so a value set on `:root` alone stops at the part.

A page put together from several server renders, such as one for each block,
passes each render its own `idPrefix`. Ids the components make count from
the start of each render, so without it two renders repeat them. A label then
points at another block's field, and two accordions share a name, so opening
an item in one closes an item in the other.

## Motion

Every component moves on the same four durations and three curves, declared
in `styles.css` beside the palette:

| Token                 | Value                            | For                                                                                                            |
| --------------------- | -------------------------------- | -------------------------------------------------------------------------------------------------------------- |
| `--duration-fast`     | 120ms                            | a state change in place: color, opacity, border, shadow, focus                                                 |
| `--duration-base`     | 200ms                            | movement in place (a knob, a chevron, a collapse) and a small surface arriving (menu, popover, tooltip, toast) |
| `--duration-slow`     | 320ms                            | a large surface arriving (dialog, drawer)                                                                      |
| `--duration-progress` | 500ms                            | a value moving (a progress bar's width)                                                                        |
| `--ease-enter`        | `cubic-bezier(0.22, 1, 0.36, 1)` | arriving: starts fast and settles                                                                              |
| `--ease-exit`         | `cubic-bezier(0.32, 0, 0.67, 0)` | leaving: starts slow and accelerates away                                                                      |
| `--ease-move`         | `cubic-bezier(0.65, 0, 0.35, 1)` | changing in place                                                                                              |

An exit runs one rung faster than its entrance, on the exit curve. The
`transition-*` utilities default to the fast rung and the move curve, so
`transition-colors` on its own is complete. `duration-base`, `duration-slow`,
`duration-progress`, `ease-enter`, `ease-exit` and `ease-move` are utilities
for the rest. A surface of your own that mounts and unmounts enters and
leaves through the same presets the kit's overlays use:

```svelte
<script>
  import { motion } from '@lyeve-labs/ui-kit';
</script>

{#if open}
  <div transition:motion.popover|global>...</div>
{/if}

{#each items as item (item.id)}
  <li transition:motion.toast|global animate:motion.reorder>...</li>
{/each}

{#if saved}
  <div class="grid" transition:motion.collapse|global>
    <div class="min-h-0">...</div>
  </div>
{/if}
```

`dialog`, `scrim`, `drawer`, `popover`, `toast`, `fade` and `collapse` read
the tokens once the page is idle, and again when the root element's attributes
change, such as on a theme switch. A retuned token reaches them that way. Each
plays nothing for a reader who has asked for reduced motion. `fade` moves
opacity alone, for an item that appears or leaves in place, such as a list row
beside `animate:motion.reorder`: the row fades out where it stood while the
rows below close the gap. `collapse` opens and closes the row a section holds
in the flow of a page, so the content below moves with it. Its node is a
`grid` whose one child takes `min-h-0`, and it clips only while it moves.
`Alert` and `Banner` sit in one. The `|global` modifier is what
lets the exit play when a parent block removes the surface, so keep it. Do not
write `duration-150`, `ease-out` or `transition-all` beside a kit class: they
are a fifth speed and a fourth curve, and the kit's own test suite refuses
them.

A page is a parent block too. When the router replaces it, every exit on it
plays, and the page stays on screen with the new page below it until the last
one ends. Call `motion.swapPage()` just before the router swaps the page, and
the presets play in no time until the next frame, so the new page takes the
old one's place at once:

```svelte
<script>
  import { onNavigate } from '$app/navigation';
  import { motion } from '@lyeve-labs/ui-kit';

  onNavigate((navigation) => {
    if (navigation.from?.url.pathname !== navigation.to?.url.pathname) motion.swapPage();
  });
</script>
```

Some values move where no stylesheet reaches: the transform of a view that
pans and zooms, or the place of a node that an SVG edge is drawn from. A CSS
transition on the node alone would leave every edge at the end of the move
while the node was still on its way. `motion.glide` moves such a value in
script, on the `base` or `slow` rung and the move curve, read from the tokens
when it starts. It calls `step` once a frame with the share of the move done,
from 0 to 1, then calls `done`. A reader who asked for reduced motion, and a
document that plays no animations, get the last step and `done` at once. It
returns a stop, which leaves the value where the last frame put it and never
calls `done`, so a second move can start from there:

```svelte
<script>
  import { motion } from '@lyeve-labs/ui-kit';

  let view = $state({ x: 0, y: 0 });
  let canvas;
  let stop = () => {};

  function panTo(target) {
    stop();
    const from = { ...view };
    stop = motion.glide(canvas, 'slow', (p) => {
      view = { x: from.x + (target.x - from.x) * p, y: from.y + (target.y - from.y) * p };
    });
  }
</script>

<svg bind:this={canvas}>
  <g transform="translate({view.x} {view.y})">...</g>
</svg>
```

## Sizing

Two ladders, both declared as tokens and both read by name.

A page picks a role and `PageShell` picks the cap:

| `width`   | Cap    | For                                        |
| --------- | ------ | ------------------------------------------ |
| `narrow`  | 896px  | one column: a form, a settings pane        |
| `default` | 1152px | a page with nothing dense on it            |
| `wide`    | 1536px | a page holding a table or other dense data |
| `full`    | none   | a canvas or a split pane                   |

A surface lifted off the page (`Modal`, `Drawer`, a dialog) takes a rung of
one shared ladder, so a form is the same size in any of the three. The rungs
are `sm` 448px, `md` 576px, `lg` 704px, `xl` 896px, and `full` 1088px for a
dialog holding a table.

`Modal` and `Drawer` default to `size="auto"` and take the rung their body
earns: `md` up to four fields, `lg` past four, `xl` past eight. The count is
the fields the panel actually rendered, re-read when the form reveals more, and
a radio or checkbox group counts as the one question it asks. Name a rung and
it is kept.

## Component notes

What a component does beyond its props table.

### A filter kept in the URL

`SegmentedControl` and `FilterChips` take an `href` on each option. When every
option carries one, the options render as plain links: the current one carries
`aria-current="page"`, no change is reported, and the row works before the page
hydrates. Every option carries an `href` or none does, and a row that mixes the
two throws.

```svelte
<FilterChips
  label="Status"
  value={status}
  options={[
    { value: 'all', label: 'All', href: '?status=all' },
    { value: 'open', label: 'Open', count: 7, href: '?status=open' },
  ]}
/>
```

### Hints and errors on a choice row

`SegmentedControl` and `FilterChips` take `id`, `hint`, `error` and
`describedBy`, the field props `Input`, `Select` and `RadioGroup` take. The
hint shows under the row, and an error replaces it. The group points
`aria-describedby` at whichever is on screen, then at the ids in
`describedBy`, so a row inside a `Field` reads that field's message too. A
segmented row of radios carries `aria-invalid` while it shows an error. ARIA
does not allow that attribute on a group, so a row of chips or links reports
its error through the description alone. Both link modes take the same props.

`SegmentedControl` draws its own caption from `label`. Inside a `Field`, which
draws the label already, pass `labelHidden` so the name shows once and the
group keeps it for a screen reader. `FilterChips` draws no caption, and its
`label` only names the group.

```svelte
<SegmentedControl
  label="Billing period"
  options={periods}
  bind:value={period}
  hint="Charged at the start of each period."
  error={form?.errors?.period}
/>
```

### Locking a value a person may read

`Textarea`, `PasswordInput`, `Select`, `ColorField`, `SegmentedControl` and
`Checkbox` take `readonly`. Use it in place of `disabled` when a role or a plan
stops a person from changing a value they may still read. A disabled control
leaves the Tab order, so a keyboard or screen reader user never reaches the
value. A read-only one keeps its place, is announced as read-only, refuses
every change and still posts its value with the form.

The lock is only what the browser shows. The server still has to refuse the
change.

### A choice row in a toolbar

`SegmentedControl` takes `iconOnly` where a row of words does not fit, such as
an editor's top bar. Each segment that carries an icon draws the icon alone,
and its label stays the segment's name for a screen reader and shows as a hint
on hover and focus. An option's `marked` draws a dot in its corner. The dot
names nothing, so pass the sentence that says what it means through
`describedBy`.

```svelte
<SegmentedControl
  label="Width"
  labelHidden
  size="sm"
  iconOnly
  bind:value={width}
  options={[
    { value: 'desktop', label: 'Desktop', icon: Monitor },
    { value: 'tablet', label: 'Tablet', icon: Tablet, marked: own.includes('tablet') },
    { value: 'mobile', label: 'Mobile', icon: Smartphone, marked: own.includes('mobile') },
  ]}
  describedBy={own.length > 0 ? 'width-note' : undefined}
/>
```

### Empty states

`EmptyState` renders its title as an h3, for a list inside a section. On a
page whose only other heading is its h1, pass `level={2}` so the outline does
not skip a level. The title looks the same at either level.

### Copying

`CopyButton` takes `text` for words beside its icon, such as "Copy all codes",
and the words then name the button. `title` adds a tooltip, shown on hover and
on keyboard focus. It never renames the button, and when it says more than the
name it becomes the button's description. `CopyField` shows its value on one
truncated line, and `wrap` shows the whole value across as many lines as it
takes, for a key the reader has to check end to end. It breaks after a hyphen
where it can, and inside a token only when the token is wider than the line.

A control the kit does not ship copies through the same write and confirms on
the same clock with `CopyState`. Create one while the component initializes,
read `status` in markup, and dispose of it when the component unmounts.

```svelte
<script lang="ts">
  import { Button, CopyState } from '@lyeve-labs/ui-kit';

  let { id }: { id: string } = $props();
  const copy = new CopyState();
  $effect(() => () => copy.dispose());
</script>

<Button variant="ghost" size="sm" onclick={() => copy.copy(id)}>
  {copy.status === 'copied' ? 'Copied' : 'Copy ID'}
</Button>
```

`copyToClipboard(text)` is the write alone. It resolves to whether the copy
worked and never throws. Where the async clipboard is missing, as it is on an
origin without TLS, it falls back to the legacy copy command.

### Dictation

`Dictation` turns speech into text for a field beside it. Pass `transcribe` to
send the recording to your own server, and append what `ontext` receives. It
never submits anything, so the reader edits the text first.

```svelte
<script lang="ts">
  import { Dictation, Textarea } from '@lyeve-labs/ui-kit';

  let message = $state('');

  async function transcribe(audio: Blob, mediaType: string, signal: AbortSignal) {
    const res = await fetch('/transcribe', {
      method: 'POST',
      headers: { 'Content-Type': mediaType },
      body: audio,
      signal,
    });
    if (!res.ok) throw new Error('Refused');
    return res.text();
  }
</script>

<Textarea label="Message" bind:value={message} />
<Dictation {transcribe} ontext={(text) => (message = message ? `${message} ${text}` : text)} />
```

A click starts and stops a take, holding Ctrl+Shift+Space records for as long
as the keys are down, and Escape cancels. Where `transcribe` is left out or
rejects, the control uses the browser's own recognition, only when it runs on
the reader's device and the language is already installed. Until `transcribe`
has worked once, the device listens along with the recording, so a refusal
loses no words.

A browser reports an installed language only to a site that has called
`SpeechRecognition.install()` for it. When the device is the only way left to
dictate and the browser can download the language, the control shows a button
for that download. Nothing downloads until the reader presses it, and
`transcribe` still answers takes while it runs. A browser that cannot download
a language never shows the button, and `offerDownload={false}` turns it off.

The page has to be served over HTTPS, and its `Permissions-Policy` header has
to allow `microphone=(self)`.

### A popover of your own

A menu or panel the kit does not ship opens through `placePanel`, the action
the kit's own menus and pickers use. Put the panel inside a relatively
positioned wrapper around its trigger, position it absolutely with its width
and its inline start, and leave its top and margin to the action. Mark the
region that scrolls with `data-panel-list`, or with
`data-panel-list="uncapped"` for one that must never scroll, such as a
calendar.

```svelte
<script lang="ts">
  import { placePanel } from '@lyeve-labs/ui-kit';

  let open = $state(false);
</script>

<div class="relative inline-flex">
  <button type="button" aria-expanded={open} onclick={() => (open = !open)}>Problems</button>
  {#if open}
    <div
      use:placePanel
      class="absolute start-0 z-dropdown w-96 rounded-xl border border-line bg-surface"
    >
      <ul data-panel-list class="max-h-panel-max overflow-y-auto">
        <!-- rows -->
      </ul>
    </div>
  {/if}
</div>
```

The panel opens below its trigger, and above it when only the space above
holds it. It stays inside the nearest ancestor that clips or scrolls, such as
a modal body or a column beside a docked panel, as well as inside the window.
It first aligns with the trigger's other edge, then slides back inside, and
narrows to the room when it is wider. It fits again when the window is
resized or that ancestor scrolls. Closing the panel, such as on a press
outside it or on Escape, stays with your component.

### A row of toggles

A formatting row is a `Toolbar` with `roving` and `tight`. `roving` makes its
buttons one Tab stop: Left and Right move across the enabled buttons and wrap
at the ends, Home and End jump to them, and a disabled button is skipped. The
stop stays on the last button used while it is enabled, and when the focused
button turns disabled or goes, the focus moves to the new stop. Only buttons
rove, so a text field in the row stays its own Tab stop, and the buttons of a
menu, listbox, dialog or radio group in the row are left to it. With Alt, Ctrl
or Meta held, the keys are left to the browser. `tight` packs the
controls 2px apart on one line. Pass `class="flex-wrap"` to let a tight row
fold. A shortcut that reaches the row from elsewhere, such as Alt+F10 in an
editor, calls the toolbar's `focus()` through `bind:this`.

A ghost `Button` with `aria-pressed="true"` draws its pressed look: the hover
fill with a `line-strong` border, at 3:1 or better against the surface in both
palettes. A `Dropdown` item with `checked` is a `menuitemcheckbox` with
`aria-checked` and a check mark.

```svelte
<Toolbar label="Text formatting" roving tight bind:this={bar}>
  <Button
    variant="ghost"
    size="icon"
    aria-label="Bold"
    aria-pressed={bold ? 'true' : 'false'}
    onclick={toggleBold}
  >
    <Bold size={14} />
  </Button>
  <Dropdown items={[{ label: 'Wrap lines', checked: wrap, onclick: toggleWrap }]}>
    {#snippet trigger({ toggle, attrs })}
      <Button variant="ghost" size="sm" {...attrs} onclick={toggle}>More</Button>
    {/snippet}
  </Dropdown>
</Toolbar>
```

### A list's filter row

`ListToolbar` is the row above a list. It takes three snippets and draws them
in one order: `search` at the leading edge, then `filters`, then `actions` at
the trailing edge. Below `md` each one takes a whole row. From `md` they share
one row and sit on its bottom edge, so a field with a label above it lines up
with a control that has none. When the search would narrow below 20rem, the
filters and the actions wrap to a row of their own. The actions stay at the trailing edge at every
width. A `SegmentedControl` of options in `filters` scrolls sideways inside
itself when its options are wider than the screen, so the page never scrolls
sideways. A `SegmentedControl` of links stacks into a column instead, as it
does anywhere. `label` is required and names the toolbar for a screen reader.

The toolbar submits nothing. To apply the filters with a button, wrap it in
your form and put the buttons in `actions`:

```svelte
<form method="GET">
  <ListToolbar label="Filter orders">
    {#snippet search()}<SearchInput name="q" label="Search orders" />{/snippet}
    {#snippet filters()}
      <Select name="status" label="Status" options={statuses} bind:value={status} />
    {/snippet}
    {#snippet actions()}
      <Button href="?" variant="ghost">Reset</Button>
      <Button type="submit" variant="primary">Apply</Button>
    {/snippet}
  </ListToolbar>
</form>
```

### Page titles

`PageShell` renders the document title once an app states its format, in its
root layout. A page then drops its own title element, which would otherwise
race the shell's. `documentTitle` gives the tab other words than the heading.
A format that reads reactive state, such as a tenant's name, follows it. An app
that states no format gets no title element from the kit.

```svelte
<!-- src/routes/+layout.svelte -->
<script lang="ts">
  import { setDocumentTitleFormat } from '@lyeve-labs/ui-kit';

  let { children } = $props();
  setDocumentTitleFormat((title) => `${title} | Acme`);
</script>

{@render children()}
```

```svelte
<PageShell title="Edit entry" documentTitle={entry.name}>...</PageShell>
```

### A bar for a page load

`RouteProgress` draws a thin bar across the top of the window while a
navigation runs. It shows only once a navigation has lasted 180ms, so a fast
one draws nothing, and it fades out when the navigation ends. The kit loads no
router, so pass `active` from yours. Render it once, in the root layout:

```svelte
<script lang="ts">
  import { navigating } from '$app/state';
  import { RouteProgress } from '@lyeve-labs/ui-kit';

  let { children } = $props();
</script>

<RouteProgress active={!!navigating.to} />
{@render children()}
```

The fade is CSS on a frame that stays mounted, not a motion preset. A page
swap plays every preset exit in no time, and the bar leaves on that same
frame, so a preset would snap it shut. The bar is named `Loading the page`
for a screen reader, which `label` changes, and it is not a live region.

### A sign-in page in a tenant's colors

`AuthShell` takes a `lockup` snippet that replaces the product mark above the
heading, and passes `class` and `style` to its outer element. Custom properties
set there scope to the page, so a tenant's accent repaints the brand tokens for
everything on it. Inside the `href` link the lockup names the link, so give it
words or an image with alt text.

```svelte
<AuthShell title="Sign in" href="/" style="--color-brand: {tenant.accent}">
  {#snippet lockup()}
    <span class="inline-flex items-center gap-2 text-xl font-semibold text-fg">
      <img src={tenant.logo} alt="" class="size-9" />
      {tenant.name}
    </span>
  {/snippet}
  <form method="POST">...</form>
</AuthShell>
```

### Tone names

`StatusTone` is the tone `Alert`, `Banner` and `Stat` take. `AccentTone` adds
`violet` and is the tone `Badge`, `Tag`, `Indicator` and `Progress` take. An app
that maps its own states onto tones types the map with them.

```ts
import type { StatusTone } from '@lyeve-labs/ui-kit';

const JOB_TONE: Record<JobState, StatusTone> = {
  queued: 'neutral',
  running: 'brand',
  failed: 'danger',
  done: 'success',
};
```

### A form in a drawer or a modal

`Drawer` and `Modal` take `dirty` for a body that holds edits nobody saved.
While it is set, Escape, the scrim and the close cross ask "Discard your
unsaved changes?" before the panel closes, so a press that missed a button
never drops the form. Cancel keeps the panel open with focus where it was.
Closing the panel by setting `open`, as a submit does once it saved, never
asks. The question opens in the dialog stack, so the page mounts a
`DialogContainer`. Without one nobody could answer it, so the panel closes
without asking, and a development build warns in the console. A question
still open when the panel closes from code or unmounts goes with it. The guard
covers the panel's own close paths only: browser Back and a route change
belong to the app's own `beforeNavigate` guard.

```svelte
<Drawer bind:open title="Edit key" dirty={name !== saved.name}>
  <Input label="Name" bind:value={name} />
</Drawer>
```

### Where focus goes when an overlay closes

A `Modal`, `Drawer` or dialog hands focus back to the control that opened it.
When that control is gone, such as a row deleted from its own dialog, focus
moves into the overlay still open under it, or else to the page's `<main>`.
`AppShell` gives its main region `tabindex="-1"`, and a page that draws its
own `<main>` does the same so the region can take focus.

### A notice that clears itself

`Alert` and `Banner` take `autoDismiss` for a confirmation, which closes itself
after five seconds or the milliseconds passed, and pauses while the pointer or
focus is on it. A `danger` or `warn` notice never clears itself: the reader has
to act on it, so it stays an alert until it is dismissed, and `autoDismiss`
only draws its close button.

### A status dot

`Indicator` draws a status as a colored dot, and color alone tells nobody who
cannot see it. Give it `label` to say the status in words: a screen reader
reads it, and `showLabel` shows it beside the dot too. A dot without a label
is decoration, hidden from assistive technology, so the text next to it has to
say the status.

```svelte
<Indicator tone="danger" label="Offline" showLabel />
```

### Focus after a refused submit

A refused submit leaves focus on the button, below an answer a keyboard or
screen reader user never reaches. Attach `focusRefusal` to the form with the
refusal as its argument, such as `form?.error`. Never pass SvelteKit's whole
`form`, which holds a success's data too, so a save would move focus. Written
inline, the argument reads `form`, so each new result moves focus again even
when the words repeat. Focus moves to the first field marked invalid, whose
error a screen reader reads as the field's description, opening a closed
`details` around it first. That field can still be unable to take focus, such
as one in a hidden tab panel. When no field is marked invalid, or the first one
cannot take focus, focus goes to the message: the first element marked
`data-refusal`, or the first `role="alert"`, such as a danger `Alert` or
`FormMessage`. A message that takes no focus gets `tabindex="-1"`. An empty
refusal moves nothing.

```svelte
<form method="POST" use:enhance {@attach focusRefusal(form?.error)}>
  {#if form?.error}
    <Alert tone="danger">{form.error}</Alert>
  {/if}
  <Input label="Email" name="email" error={form?.emailError} />
  <Button type="submit">Save</Button>
</form>
```

### A field named by a label outside it

A form that draws its field labels itself passes the label's id to
`MultiSelect` as `labelledby`. The trigger takes its name from that label and
the search box reads "Search" followed by it. Without a name the trigger is a
combobox a screen reader announces with no name. With `labelledby` set the
field draws no `label` of its own, so the label on screen is the name a screen
reader reads.

```svelte
<span id="tags-label">Tags</span>
<MultiSelect labelledby="tags-label" {options} bind:value={tags} />
```

### A command palette

Hand `AppShell` the pages and actions a reader can reach, and the header
gains a Search button that opens a `CommandPalette`, also named Search,
over them. Ctrl+K, or
Cmd+K on an Apple platform, opens it from anywhere. A row with an `href` is a
real link, so a SvelteKit app routes it on the client, and focus stays where
the new page puts it. A row with `run` calls it once the palette has closed.
Each group shows once under its heading, and as the reader types the groups
follow their best match.

```svelte
<script lang="ts">
  import type { PaletteCommand } from '@lyeve-labs/ui-kit';
  const commands: PaletteCommand[] = [
    { id: 'users', label: 'Users', group: 'Pages', href: '/admin/users' },
    { id: 'theme', label: 'Switch theme', group: 'Actions', run: toggleTheme },
  ];
</script>

<AppShell {commands}>...</AppShell>
```

The shortcut leaves the keys alone inside an editable region. It also leaves
them inside an element that lists Ctrl+K or Cmd+K in `aria-keyshortcuts`, so a
rich text editor's link dialog and a widget that binds the keys keep them. A handler
that calls `preventDefault` on the key keeps it too. `CommandPalette` also
mounts on its own, with `open` bound to a control of your own.

### The dialog stack

`openDialog` and `confirm` push onto one stack, and a `DialogContainer` draws
it. Mount one near the app root. A second one, such as one in a nested
layout, draws nothing while the first is mounted and takes over when it
unmounts, so no dialog shows twice.

## Local development

The kit is developed on Node 26 and installs with pnpm only. Applications that
consume it need Node 24 or newer and may use any package manager.

```bash
pnpm install            # install dependencies
pnpm test               # run unit tests
pnpm check              # svelte-check, which type-checks the TypeScript too
pnpm build              # svelte-package into dist/, then publint
```

## Project layout

```
src/
└── lib/                 # published as @lyeve-labs/ui-kit
    ├── components/      # the components
    ├── internal/        # shared pieces the package does not export
    ├── stores/          # the toast queue
    ├── styles/          # theme.css, the one stylesheet
    ├── utils/           # theme, palette and class helpers
    └── index.ts         # the public API
```

## Versioning

`@lyeve-labs/ui-kit` follows [SemVer](https://semver.org). While under `1.0`,
breaking changes bump the **minor** version. Additive changes bump the **patch**.
Every release is logged in [`CHANGELOG.md`](CHANGELOG.md).

Maintainers: the release workflow is [`CONTRIBUTING.md`](CONTRIBUTING.md#releases).

## Contributing

Bug reports, prop suggestions and component proposals are welcome. Branch off
`dev` and open your pull request against `dev`. `main` carries only releases.
See [`CONTRIBUTING.md`](CONTRIBUTING.md) for the development setup and the
coding conventions.

## License

MIT. See [`LICENSE`](LICENSE).
