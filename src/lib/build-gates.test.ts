/**
 * @vitest-environment node
 *
 * This suite reads build configuration and shells out to a build script, and
 * jsdom breaks esbuild's TextEncoder invariant when the vitest config is
 * loaded. Nothing here touches the DOM.
 */
import { describe, expect, it } from 'vitest';
import { execFileSync } from 'node:child_process';
import { mkdirSync, mkdtempSync, readFileSync, readdirSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join, resolve } from 'node:path';
import { pathToFileURL } from 'node:url';
import { compile } from 'svelte/compiler';
import vitestConfig from '../../vitest.config.js';
import { checkPalette, type PaletteOverrides } from './utils/palette.js';

/**
 * The build gates are configuration, and configuration fails silently. Each of
 * these had been green for the whole life of the file while measuring, matching
 * or rejecting nothing at all, so the assertions below are about what each gate
 * actually does rather than what it says.
 */

const ROOT = resolve(__dirname, '../..');

interface SvelteWarning {
  code?: string;
  message?: string;
}

interface SvelteConfig {
  onwarn: (warning: SvelteWarning, handler?: (warning: SvelteWarning) => void) => void;
}

/**
 * Loaded through a computed URL rather than a static import.
 *
 * tsconfig checks JS, and a static import would pull the untyped config into
 * the program and fail `svelte-check` on its own parameters.
 */
async function svelteConfig(): Promise<SvelteConfig> {
  const url = pathToFileURL(join(ROOT, 'svelte.config.js')).href;
  const mod = (await import(/* @vite-ignore */ url)) as { default: SvelteConfig };
  return mod.default;
}

describe('the a11y gate in svelte.config.js', () => {
  it('rejects the snake_case codes Svelte 5 emits', async () => {
    // The predicate tested `startsWith('a11y-')`. Svelte 5 renamed every code
    // to snake_case, so the gate matched nothing and had never rejected a
    // single warning.
    const { onwarn } = await svelteConfig();
    expect(() => onwarn({ code: 'a11y_autofocus', message: 'Avoid using autofocus' })).toThrow(
      /a11y violation/,
    );
  });

  it('still rejects the hyphenated codes older tooling emits', async () => {
    const { onwarn } = await svelteConfig();
    expect(() => onwarn({ code: 'a11y-autofocus', message: 'Avoid using autofocus' })).toThrow(
      /a11y violation/,
    );
  });

  it('passes everything else to the default handler', async () => {
    const { onwarn } = await svelteConfig();
    const seen: SvelteWarning[] = [];
    onwarn({ code: 'unused_export_let', message: 'unused' }, (w) => seen.push(w));
    expect(seen.map((w) => w.code)).toEqual(['unused_export_let']);
  });

  it('survives a warning that carries no code', async () => {
    const { onwarn } = await svelteConfig();
    expect(() => onwarn({ message: 'no code' })).not.toThrow();
  });

  it('fires on a warning the compiler really produces', async () => {
    // The codes above are hand-written. This one comes out of the compiler, so
    // the gate is pinned to the spelling Svelte actually uses and not to a
    // string this test invented.
    const { warnings } = compile('<input autofocus />', { filename: 'fixture.svelte' });
    const codes = warnings.map((w) => w.code);
    expect(codes).toContain('a11y_autofocus');

    const { onwarn } = await svelteConfig();
    expect(() => {
      for (const warning of warnings) onwarn(warning);
    }).toThrow(/a11y violation/);
  });

  it('has nothing to reject in any component', () => {
    // Packaging compiles no component, so the gate fires only on one that a
    // test loads. This reads them all.
    const sources = readdirSync(join(ROOT, 'src/lib'), { recursive: true, encoding: 'utf8' });
    const components = sources.filter((f) => f.endsWith('.svelte'));
    expect(components).toContain(join('components', 'Tooltip.svelte'));

    const found = components.flatMap((filename) =>
      compile(readFileSync(join(ROOT, 'src/lib', filename), 'utf8'), {
        filename,
        generate: false,
      })
        .warnings.filter((w) => w.code.startsWith('a11y'))
        .map((w) => `${filename}:${w.start?.line} ${w.code}`),
    );
    expect(found).toEqual([]);
  }, 30_000);
});

describe('coverage measures the shipped tree', () => {
  const coverage = vitestConfig.test?.coverage;

  it('measures src/lib and nothing else', () => {
    // With no include, the report covered whatever a test happened to load.
    expect(coverage && 'include' in coverage ? coverage.include : undefined).toEqual([
      'src/lib/**',
    ]);
  });

  it('leaves the specs and the build output out of the measured tree', () => {
    // vitest excludes node_modules on its own. The specs, the component suite
    // and the packaged output sit beside src/lib and are this list's to name.
    const exclude = coverage && 'exclude' in coverage ? (coverage.exclude ?? []) : [];
    expect(exclude).toContain('dist/**');
    expect(exclude).toContain('tests/**');
    expect(exclude).toContain('src/**/*.{test,spec}.{js,ts}');
  });
});

describe('the component suite points at its specs', () => {
  const config = readFileSync(join(ROOT, 'playwright-ct.config.ts'), 'utf8');
  const testDir = /testDir:\s*'([^']+)'/.exec(config)?.[1];
  const testMatch = /testMatch:\s*'([^']+)'/.exec(config)?.[1];

  function specsUnder(dir: string): string[] {
    const walk = (d: string): string[] =>
      readdirSync(d, { withFileTypes: true }).flatMap((e) =>
        e.isDirectory() ? walk(join(d, e.name)) : [join(d, e.name)],
      );
    return walk(dir).filter((p) => p.endsWith('.ct.spec.ts'));
  }

  it('names a directory that actually holds ct specs', () => {
    // testDir was './src' while every spec lived in tests/ct, so the runner
    // collected zero tests and reported success on every run.
    expect(testDir).toBeDefined();
    expect(testMatch).toBe('**/*.ct.spec.ts');
    expect(specsUnder(join(ROOT, testDir!)).length).toBeGreaterThan(0);
  });

  it('does not point at the tree the specs were moved out of', () => {
    expect(testDir).not.toBe('./src');
    expect(specsUnder(join(ROOT, 'src'))).toEqual([]);
  });

  it('is reachable through a named script', () => {
    const pkg = JSON.parse(readFileSync(join(ROOT, 'package.json'), 'utf8')) as {
      scripts: Record<string, string>;
    };
    expect(pkg.scripts['test:ct']).toContain('playwright-ct.config.ts');
    expect(pkg.scripts['test:coverage']).toContain('--coverage');
  });
});

describe('the dist check sees a broken relative import', () => {
  const script = join(ROOT, 'scripts', 'check-dist.mjs');

  /** Builds a throwaway package whose dist holds exactly the given files. */
  function fixture(files: Record<string, string>): string {
    const dir = mkdtempSync(join(tmpdir(), 'ui-kit-dist-'));
    writeFileSync(join(dir, 'package.json'), JSON.stringify({ name: '@lyeve-labs/ui-kit' }));
    for (const [name, body] of Object.entries(files)) {
      const path = join(dir, name);
      mkdirSync(dirname(path), { recursive: true });
      writeFileSync(path, body);
    }
    return dir;
  }

  function run(dir: string): { code: number; output: string } {
    try {
      // stderr is piped rather than inherited: the failing fixtures below are
      // meant to fail, and their output is not this suite's output.
      const stdio: ('ignore' | 'pipe')[] = ['ignore', 'pipe', 'pipe'];
      return {
        code: 0,
        output: execFileSync('node', [script], { cwd: dir, encoding: 'utf8', stdio }),
      };
    } catch (e) {
      const err = e as { status?: number; stderr?: string };
      return { code: err.status ?? 1, output: err.stderr ?? '' };
    }
  }

  it('fails when the internal directory is missing from the build output', () => {
    // A published release shipped a dist with no internal/ at all. Every
    // component threw ERR_MODULE_NOT_FOUND on first import and this check,
    // which only matched specifiers starting with '@lyeve', passed.
    const dir = fixture({
      'dist/components/Input.svelte': "import { x } from '../internal/field.js';",
    });
    const { code, output } = run(dir);
    expect(code).toBe(1);
    expect(output).toContain('../internal/field.js');
  });

  it('passes when the file the specifier names is there', () => {
    const dir = fixture({
      'dist/components/Input.svelte': "import { x } from '../internal/field.js';",
      'dist/internal/field.js': 'export const x = 1;',
    });
    expect(run(dir).code).toBe(0);
  });

  it('resolves a .js specifier to the .svelte sibling svelte-package emits', () => {
    // index.js imports './components/Card.svelte'. A component importing a
    // neighbor writes the .js extension TypeScript would emit. Both ship.
    const dir = fixture({
      'dist/index.js': "export { default } from './components/Card.js';",
      'dist/components/Card.svelte': '<div></div>',
    });
    expect(run(dir).code).toBe(0);
  });

  it('resolves an extensionless rune module to its published .svelte.js', () => {
    const dir = fixture({
      'dist/components/Toaster.svelte': "import { toast } from '../stores/toast.svelte';",
      'dist/stores/toast.svelte.js': 'export const toast = 1;',
    });
    expect(run(dir).code).toBe(0);
  });

  it('ignores a specifier quoted inside a colocated test', () => {
    // Tests are excluded from the tarball by the `files` field, and they quote
    // specifiers inside assertions, which reads as an import to any regex.
    const dir = fixture({
      'dist/consistency.test.js': `expect(src).toContain("from '../internal/field.js'");`,
    });
    expect(run(dir).code).toBe(0);
  });
});

describe('the package declares what it cannot run without', () => {
  const pkg = JSON.parse(readFileSync(join(ROOT, 'package.json'), 'utf8')) as {
    dependencies?: Record<string, string>;
    devDependencies?: Record<string, string>;
    peerDependencies?: Record<string, string>;
    peerDependenciesMeta?: Record<string, { optional?: boolean }>;
  };

  it('names the Tailwind major its stylesheet is written against', () => {
    // styles.css opens with `@import 'tailwindcss'` and every component is
    // built from v4 utilities and v4 @theme tokens. A consumer on v3 got the
    // tokens and none of the utilities, with no error anywhere: the components
    // rendered as unstyled markup and the palette looked like a theming bug.
    expect(pkg.peerDependencies?.tailwindcss).toBe('^4');
  });

  it('marks no peer optional', () => {
    // All three are hard requirements. svelte compiles the components,
    // tailwind emits the classes they are made of, and eight components import
    // an icon at module scope, so a build missing any one of them produces
    // something that either fails to resolve or mounts and cannot be read.
    expect(Object.keys(pkg.peerDependencies ?? {}).sort()).toEqual([
      '@lucide/svelte',
      'svelte',
      'tailwindcss',
    ]);
    expect(pkg.peerDependenciesMeta).toBeUndefined();
  });

  it('owns no runtime dependency of its own', () => {
    // The icon set was the only one, and every consumer of the kit depends
    // on it directly as well, so each resolved two copies of it: 42MB on disk
    // in one application, and eleven of the icons it imports shipped twice in
    // that application's built bundle. A component library that installs a
    // second copy of what its host already has is choosing the host's version
    // for it.
    expect(Object.keys(pkg.dependencies ?? {})).toEqual([]);
  });

  it('keeps the icon set installed for its own build and tests', () => {
    // A peer is not installed for the package that declares it. Without the
    // dev entry, svelte-package, svelte-check and vitest all resolve nothing
    // for the eight components that import an icon.
    expect(pkg.devDependencies?.['@lucide/svelte']).toBeDefined();
  });

  /**
   * Whether a version falls inside a `>=lower <upper` range, comparing the
   * numbers rather than the strings.
   *
   * Hand-rolled because semver is not a dependency here and adding one to
   * assert a range would be the second copy of the problem this suite is
   * about.
   */
  const admits = (range: string, version: string): boolean => {
    const parts = (v: string) => v.split('.').map(Number);
    const cmp = (a: number[], b: number[]) =>
      a[0] - b[0] || (a[1] ?? 0) - (b[1] ?? 0) || (a[2] ?? 0) - (b[2] ?? 0);
    const bounds = /^>=([0-9.]+) <([0-9.]+)$/.exec(range);
    if (!bounds) return false;
    const v = parts(version);
    return cmp(v, parts(bounds[1])) >= 0 && cmp(v, parts(bounds[2])) < 0;
  };

  it('admits every icon-set version a consumer of the kit declares', () => {
    // The three consoles span 0.511, 0.577 and 1.x. A caret range on any one
    // of them excludes the other two, and an excluded peer is a warning at
    // install time and a second copy on disk immediately after.
    const range = pkg.peerDependencies?.['@lucide/svelte'] ?? '';
    for (const version of ['0.511.0', '0.577.0', '1.0.0', '1.9.4']) {
      expect(admits(range, version), `${range} excludes ${version}`).toBe(true);
    }
  });

  it('holds the icon range to versions the icon names in the kit exist in', () => {
    // Open-ended is the other failure. The next major can rename an icon, and
    // TriangleAlert is already the second name of the one ConfirmDialog draws.
    const range = pkg.peerDependencies?.['@lucide/svelte'] ?? '';
    expect(admits(range, '2.0.0')).toBe(false);
    expect(admits(range, '0.510.0')).toBe(false);
  });
});

/*
 * The README is part of the published tarball, so a count in it is a claim the
 * package makes about itself. This one said 48 in three places while the
 * library shipped 67, and the organization's own rules had to carry a note telling
 * readers not to trust it. A number nobody re-derives goes stale silently, so
 * derive it here instead.
 */
describe('README against the library', () => {
  const readme = readFileSync(join(ROOT, 'README.md'), 'utf8');

  const exported = (
    readFileSync(join(ROOT, 'src/lib/index.ts'), 'utf8').match(/^export \{ default as \w+ \}/gm) ??
    []
  ).length;

  it('ships one component per default export', () => {
    const files = [
      ...readdirSync(join(ROOT, 'src/lib/components')),
      ...readdirSync(join(ROOT, 'src/lib/components/dialog')),
    ].filter((f) => f.endsWith('.svelte'));
    expect(files.length).toBe(exported);
  });

  // The README lists the components rather than counting them. A count it
  // states again has to be the real one.
  it('states no component count but the real one', () => {
    const claims = [...readme.matchAll(/(\d+) (?:components|\.svelte files)/g)].map((m) =>
      Number(m[1]),
    );
    for (const claim of claims) expect(claim).toBe(exported);
  });

  it('names every exported component in its list', () => {
    const names = (
      readFileSync(join(ROOT, 'src/lib/index.ts'), 'utf8').match(
        /^export \{ default as (\w+) \}/gm,
      ) ?? []
    ).map((line) => line.replace(/^export \{ default as /, '').replace(/ \}$/, ''));
    const missing = names.filter((n) => !new RegExp(`\\b${n}\\b`).test(readme));
    expect(missing).toEqual([]);
  });

  /*
   * The Theming section gives an app rules to copy and says they pass the
   * check, so the rules and the snippet that checks them are read back here.
   */
  it('shows a custom palette that passes the check it documents', () => {
    const theming = readme.slice(readme.indexOf('## Theming'), readme.indexOf('## Motion'));
    const colors = (from: string, pair: RegExp) => {
      const start = theming.indexOf(from);
      expect(start, from).toBeGreaterThan(-1);
      const body = theming.slice(start, theming.indexOf('}', start));
      return Object.fromEntries([...body.matchAll(pair)].map(([, token, hex]) => [token, hex]));
    };
    const css = /--color-([a-z-]+): (#[0-9a-f]+);/gi;
    const ts = /'?([a-z-]+)'?: '(#[0-9a-f]+)'/gi;
    const rules: PaletteOverrides = {
      dark: colors('@theme {', css),
      light: colors("html[data-theme='light'] {", css),
    };
    expect(Object.keys(rules.dark ?? {}).length).toBeGreaterThan(0);
    expect(Object.keys(rules.light ?? {}).length).toBeGreaterThan(0);
    expect({ dark: colors('dark: {', ts), light: colors('light: {', ts) }).toEqual(rules);
    expect(checkPalette(rules)).toEqual([]);
  });

  /*
   * Unicode separators in published prose are forbidden by the organization's standard,
   * and this file had 48 of them in the component list alone.
   */
  it('uses ascii punctuation', () => {
    expect(readme).not.toMatch(/[\u2013\u2014\u2018\u2019\u201c\u201d\u2022\u00b7\u2026]/);
  });
});

/**
 * The kit mirrors.
 *
 * A component library that writes `ml-`, `pl-`, `left-` or `text-left` renders
 * the same way whichever direction the page reads, which is to say wrongly in
 * half of them. The count when this gate was written was 69 physical
 * directional properties against 16 logical ones, and the visible end of it was
 * a sidebar that stayed on the left under `dir="rtl"`.
 *
 * A gate rather than a one-off sweep, because the sweep is the easy half: every
 * component added after it would have started physical again, and nothing in
 * the build says which axis a utility belongs to.
 */
describe('the components read in both directions', () => {
  /**
   * Prose is not markup. Every one of these files explains itself, and the
   * explanations say "right-to-left" and "border-r" while the code says
   * neither.
   */
  const strip = (src: string) =>
    src
      .replace(/<!--[\s\S]*?-->/g, '')
      .replace(/\/\*[\s\S]*?\*\//g, '')
      .replace(/\/\/[^\n]*/g, '');

  /*
   * Nothing is physical by design any more. Tooltip was the one exception:
   * its `position` prop is a contract with the caller, who asks for the label
   * on a named side, and it placed the box with `left-1/2` and friends. It
   * now computes a fixed position from the trigger's bounding box, so the
   * physical geometry lives in a style value the gate does not read and the
   * component writes no physical utility. The set stays so the next
   * exception has to be named here and argued for.
   */
  const PHYSICAL_BY_DESIGN = new Set<string>([]);

  const PHYSICAL =
    /(?:^|[\s"'`{(])(-?(?:ml|mr|pl|pr)-[\w./[\]]+|text-(?:left|right)|(?:left|right)-[\w./[\]]+|border-[lr](?:-\d+)?|rounded-[lr]-[\w]+)(?=[\s"'`})]|$)/g;

  const sources = () => {
    const dirs = [
      join(ROOT, 'src/lib/components'),
      join(ROOT, 'src/lib/components/dialog'),
      join(ROOT, 'src/lib/internal'),
    ];
    const out: { name: string; code: string }[] = [];
    for (const dir of dirs) {
      for (const file of readdirSync(dir)) {
        if (!file.endsWith('.svelte') && !file.endsWith('.ts')) continue;
        if (file.includes('.test.')) continue;
        out.push({ name: file, code: strip(readFileSync(join(dir, file), 'utf8')) });
      }
    }
    return out;
  };

  it('reads every component and internal module', () => {
    expect(sources().length).toBeGreaterThan(60);
  });

  it('writes no physical inline-axis utility outside the one that means one', () => {
    const offenders: string[] = [];
    for (const { name, code } of sources()) {
      if (PHYSICAL_BY_DESIGN.has(name)) continue;
      for (const m of code.matchAll(PHYSICAL)) offenders.push(`${name}: ${m[1]}`);
    }
    expect(offenders).toEqual([]);
  });

  /*
   * The allow-list has to keep earning its place. A name left in it after the
   * component stopped needing it is how an exception becomes the rule.
   */
  it('keeps the deliberate exception honest', () => {
    for (const name of PHYSICAL_BY_DESIGN) {
      const entry = sources().find((s) => s.name === name);
      expect(entry).toBeTruthy();
      expect([...(entry?.code.matchAll(PHYSICAL) ?? [])].length).toBeGreaterThan(0);
    }
  });

  /*
   * The gate above is satisfiable by deleting every directional utility in the
   * kit as well as by converting them, and the two look identical from there.
   * This is the half that says the spacing is still being asked for, just on
   * the axis that mirrors.
   */
  it('asks for the same spacing on the logical axis', () => {
    const LOGICAL =
      /(?:^|[\s"'`{(])(-?(?:ms|me|ps|pe)-[\w./[\]]+|text-(?:start|end)|(?:start|end)-[\w./[\]]+|border-[se](?:-\d+)?|rounded-[se]-[\w]+)(?=[\s"'`})]|$)/g;
    const total = sources().reduce((n, { code }) => n + [...code.matchAll(LOGICAL)].length, 0);
    expect(total).toBeGreaterThan(60);
  });
});
