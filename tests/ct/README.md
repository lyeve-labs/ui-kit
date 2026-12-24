# Playwright component tests

These exercise real browser behavior that jsdom cannot: focus management,
keyboard navigation, ARIA correctness, and visual rendering.

They run with `pnpm test:ct`, which is part of the kit's local gate. A first
run on a machine needs the browser:

```bash
pnpm exec playwright install chromium
```

The test page loads no stylesheet, so a spec that measures color, such as the
axe checks in `axe.ct.spec.ts`, adds the kit's styles through `kit-css.ts`.
Its first case is a control: a line in the border color on the page
background, which axe has to report as serious. Without the styles that line
reads black on white, so the control fails. Playwright neither orders nor
gates cases, so the clean cases still run and can pass on unstyled markup,
and what fails is the run. The SplitPane focus cases add the styles the same
way, and pass the component's source as well, so a class the markup gains
only after a fold already has its rule.

Axe runs in two places. `axe.ct.spec.ts` covers eight components in both
themes: SplitPane, RefusalNotice, GateNotice, SortableList, Board, Calendar,
ColorField and DiffView. The first three started that file, and each of the others
brought its own case when it was added to the kit. The "clears AA" cases in
`site-page.ct.spec.ts` run axe over the server render of the site components,
in the dark and light themes and under the system theme in both schemes. The
other components have no axe case yet, so a clean axe run says nothing about
them.

They live here rather than beside the components because `src/lib` is what
`svelte-package` publishes. While they sat there, all 15 shipped to npm
consumers as `dist/components/*.ct.spec.js`, each importing a package that is
not a dependency, and they broke both `pnpm check` and `pnpm test`.

A spec here runs when somebody runs the gate and before every publish: the
package's `prepublishOnly` script runs the type check, the unit tests and this
suite before it packages, and a failure stops the publish. No CI job runs it,
so verify each one against the component's current props before trusting it.
`Pagination` had drifted to `current` and `pageSize` and was corrected on
2026-09-09.
