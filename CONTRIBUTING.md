# Contributing to `@lyeve-labs/ui-kit`

Several applications consume the kit, and not all of them are public, so a
component or a prop joins it only when more than one of them needs it. This
document covers the setup, the conventions and the checks a change passes.

## Quick start

Fork the repository on GitHub, then clone your fork and check out `dev`:

```bash
git clone https://github.com/<your-account>/ui-kit.git
cd ui-kit
git checkout dev
pnpm install
pnpm test
```

You need:

- **Node 26.15.1**, the version `mise.toml` and CI pin
- **pnpm 11.25.0**, pinned by the `packageManager` field. The repository
  installs with pnpm only, and its lockfile is the only one it keeps.

## Repository layout

```
src/
└── lib/             # the published package
    ├── components/  # one component per file
    ├── internal/    # shared pieces the package does not export
    ├── stores/      # the toast queue
    ├── styles/      # theme.css
    ├── utils/       # theme, palette and class helpers
    └── index.ts     # the only public API
tests/
├── ct/              # component specs in a real browser
└── fixtures/        # server renders the hydration tests compare against
```

## Coding conventions

### Components

- One component per file, named as it is exported (`Button.svelte` exports
  `Button`).
- **Svelte 5 only.** Use runes (`$state`, `$derived`, `$effect`) and snippets.
  No `writable()`, no `$:` reactive statements, no `<slot />`.
- **Type the props.** Declare an `interface Props { ... }` and destructure
  with `let { ... }: Props = $props();`, or type the destructure inline.
- **Forward the element's attributes** when the component wraps one native
  element, as `Input` and `Button` do. Type the props as the element's
  attributes from `svelte/elements`, minus the ones the component owns, and
  spread the rest onto the element. Consumers then pass `autocomplete`, `min`
  and `data-*` attributes through.
- **Read tokens, not hex.** Use `bg-surface`, `text-fg` and `border-line`,
  never `#151D30` or `gray-700`, so a palette change reaches every component.
- **Take a `class` prop.** A consumer appends classes through `class={cls}`
  and adjusts a component without copying it.

### Accessibility

- The Svelte compiler is configured to **throw on any a11y warning** (see
  `svelte.config.js`). Fix the markup rather than turning the check off.
- Every interactive element must be keyboard-reachable and have a visible
  focus style. Reuse the global `:focus-visible` style from `theme.css`.
- Form inputs always have an associated label, either via the `label` prop or
  a wrapping `<Label />` and matching `id`/`for`.

### Naming

- Component files: `PascalCase.svelte`.
- Variants live on a `variant` (visual style) or `tone` (color role) prop.
  A component takes one of the two.
- Sizes are `sm | md | lg`, extended to `xs` or `xl` only where a consumer
  needs the rung.
- Boolean props read positively: `disabled`, not `enabled`. `dismissible`,
  not `notDismissible`.

## Adding a component

1. Create `src/lib/components/<Name>.svelte`.
2. Add an export to `src/lib/index.ts`, in the right section.
3. Write a sentence of JSDoc on every prop, which is what a consumer reads in
   the editor.
4. Add a colocated `<Name>.test.ts`.
5. Add an entry to [`CHANGELOG.md`](CHANGELOG.md) under an `[Unreleased]`
   heading at the top. Add the heading when the file has none.

## Verifying changes

Before pushing:

```bash
pnpm check          # svelte-check, which type-checks the TypeScript too
pnpm test           # vitest
pnpm format:check   # prettier
pnpm build          # svelte-package and publint
```

The workflow in `.github/workflows/ci.yml` runs the same four, but GitHub
Actions is turned off for this repository, so no check runs on a pull
request. Run all four yourself before you open one.

`pnpm test:ct` runs the component specs in `tests/ct` in a real Chromium,
which sees focus, pointer and keyboard behavior that the vitest DOM does
not. Run it when you change how a component handles focus, the keyboard, the
pointer or an overlay. It needs the browser once, outside the repository:
`pnpm exec playwright install chromium`. The workflow does not run it.

## Commits

We use Conventional Commits:

- `feat: add Banner component`
- `fix(button): apply loading state to disabled buttons`
- `docs(modal): show footer snippet usage`
- `chore: bump tailwindcss to 4.1`
- `refactor(toast): collapse store into a single class`

One logical change per commit. A pull request merges with a merge commit,
never a squash or a rebase, so each commit reaches `dev` as it was written.

## Branches

Two permanent branches, both merge-only:

- **`dev`** is integration and always deployable to staging. Every change starts
  here: branch off `dev`, open a PR back into `dev`.
- **`main`** is production and carries the release tags.

Branch names are `<type>/<slug>`, where type is one of `feat` `fix` `hotfix`
`chore` `docs` `refactor` `perf` `test` `ci`. Rebase onto `dev` rather than
merging `dev` into your branch. Only a hotfix branches off `main`, and it must
be merged back into `dev` afterwards.

One logical change per branch.

## Releases

A release goes from `dev` to `main` in a pull request merged with a merge
commit. Before it, a maintainer lands one change on `dev` that:

1. Sets the new version in `package.json`.
2. Carries the output of `pnpm version:sync`, which writes that version into
   the `VERSION` that `src/lib/index.ts` exports.
3. Renames `[Unreleased]` in the changelog to that version and the date.

`pnpm build` fails while the three disagree. Once the pull request is merged,
the maintainer tags the merge commit on `main` as `v<version>`, pushes the tag
and publishes the package to npm from it.

Publishing runs the type check, the unit tests and the component tests first,
through the package's `prepublishOnly` script, and any failure stops the
publish. The component tests need the browser that `tests/ct/README.md` names.
Two failures come from the machine rather than the code:

- Another component test run on the same machine holds port 3100 and its
  lock, and the publish stops with "Another component test run". Wait for it
  to finish, then publish again.
- On a host Playwright does not support yet, such as Ubuntu 26.04, the
  browser install fails. Install the Ubuntu 24.04 build with
  `PLAYWRIGHT_HOST_PLATFORM_OVERRIDE=ubuntu24.04-x64 pnpm exec playwright install --only-shell chromium`.

## Questions

Open an issue with the bug report or feature request form, whichever is
closer to your question. A maintainer labels it `question`.
