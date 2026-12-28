/**
 * The kit's stylesheet for a component test page, which otherwise loads none.
 *
 * A consumer imports theme.css into its Tailwind build, and Tailwind emits the
 * tokens, the base layer and a rule for each class it finds. This compiles the
 * same file with the same Tailwind and builds exactly the classes the mounted
 * markup carries, so a contrast check reads the colors a reader would see.
 *
 * The mounted markup carries a class after the script has built it, and a
 * consumer's Tailwind never runs the script: it reads the kit's files as
 * text. So every class on the page that builds a rule must also be a word in
 * those files, or in the test's own, and a page with one that is not fails.
 */

import { readdirSync } from 'node:fs';
import { readFile } from 'node:fs/promises';
import { createRequire } from 'node:module';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import type { Page } from '@playwright/experimental-ct-svelte';
import { __unstable__loadDesignSystem as loadDesignSystem, compile } from 'tailwindcss';

const require = createRequire(import.meta.url);
const theme = fileURLToPath(new URL('../../src/lib/styles/theme.css', import.meta.url));
const SCANNED = [
  fileURLToPath(new URL('../../src/lib', import.meta.url)),
  fileURLToPath(new URL('.', import.meta.url)),
];

async function stylesheet(path: string) {
  return { path, base: dirname(path), content: await readFile(path, 'utf8') };
}

const options = {
  base: dirname(theme),
  loadStylesheet: (id: string, base: string) =>
    stylesheet(id === 'tailwindcss' ? require.resolve('tailwindcss/index.css') : resolve(base, id)),
};

let compiler: ReturnType<typeof compile> | undefined;

function kitCompiler() {
  compiler ??= readFile(theme, 'utf8').then((css) => compile(css, options));
  return compiler;
}

let design: ReturnType<typeof loadDesignSystem> | undefined;

function kitDesign() {
  design ??= readFile(theme, 'utf8').then((css) => loadDesignSystem(css, options));
  return design;
}

/** A file's words, split at white space, quotes and braces. */
function words(text: string): string[] {
  return text.split(/[\s"'`{}]+/).map((word) => word.replace(/^class:(.+)=$/, '$1'));
}

let scanned: Promise<Set<string>> | undefined;

/** Every word in the kit's components and in these tests. */
function scannedWords() {
  scanned ??= Promise.all(
    SCANNED.flatMap((dir) =>
      (readdirSync(dir, { recursive: true }) as string[])
        .filter((name) => /\.(svelte|ts)$/.test(name) && !name.endsWith('.test.ts'))
        .map((name) => readFile(join(dir, name), 'utf8')),
    ),
  ).then((texts) => new Set(texts.flatMap(words)));
  return scanned;
}

/**
 * Refuses a class on the page that builds a rule but is no word in any file a
 * consumer's scan reads, such as a variant joined to its utility from a
 * shared prefix in a template string.
 */
async function refuseBuiltClasses(classes: string[]) {
  const known = await scannedWords();
  const unseen = classes.filter((name) => !known.has(name));
  const rules = (await kitDesign()).candidatesToCss(unseen);
  const lost = unseen.filter((_, i) => rules[i] !== null);
  if (lost.length > 0) {
    throw new Error(
      `No file an app's Tailwind reads holds ${lost.join(', ')}, so no app gets a rule ` +
        'for it. Write each class whole in its component.',
    );
  }
}

/**
 * Adds the kit's styles for every class on the page, in the theme it names.
 *
 * A class the markup gains only after a change, such as the variant that hides
 * a folded pane's body, is not on the page yet, so it would get no rule. Each
 * file in `sources` adds every word and every theme variable it names as a
 * candidate, the way Tailwind scans a consumer's files, and a word that is no
 * class builds nothing. Words
 * split at white space, quotes and braces, never at angle brackets, which a
 * class such as `[&>svg]:size-4` holds.
 */
export async function styleWithKit(
  page: Page,
  theme: 'dark' | 'light' | 'system',
  sources: string[] = [],
) {
  const classes = await page.evaluate(() => [
    ...new Set([...document.querySelectorAll('*')].flatMap((el) => [...el.classList])),
  ]);
  await refuseBuiltClasses(classes);
  for (const source of sources) {
    const text = await readFile(source, 'utf8');
    classes.push(...words(text));
    // A theme variable named inside a value, such as the dialog stack's
    // layer in var(--z-index-modal), is a candidate too, as an app's own
    // scan of the kit finds it, so its token is emitted.
    classes.push(...(text.match(/--[\w-]+/g) ?? []));
  }
  const css = (await kitCompiler()).build(classes);
  await page.addStyleTag({ content: css });
  await page.evaluate((t) => {
    if (t === 'dark') delete document.documentElement.dataset.theme;
    else document.documentElement.dataset.theme = t;
    // The styles arrive after the story, so a part they shut, such as a hint
    // that is not open, fades out from the look it had without them. A case
    // that reads what is visible in that time would find it.
    for (const move of document.getAnimations()) {
      if (move instanceof CSSTransition) move.finish();
    }
  }, theme);
}
