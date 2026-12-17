import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { tick } from 'svelte';
import { afterEach, describe, expect, it } from 'vitest';
import { focusRefusal } from './focus-refusal.js';

function form(html: string): HTMLElement {
  const node = document.createElement('form');
  node.innerHTML = html;
  document.body.append(node);
  return node;
}

afterEach(() => {
  document.body.innerHTML = '';
});

describe('focusRefusal', () => {
  it('moves nothing while there is no refusal', async () => {
    const node = form('<input aria-invalid="true" />');
    focusRefusal(null)(node);
    await tick();
    expect(document.activeElement).toBe(document.body);
  });

  it('focuses the first invalid field before the refusal above it', async () => {
    const node = form(
      '<div role="alert">Check the fields.</div><input id="a" /><input id="b" aria-invalid="true" /><input id="c" aria-invalid="true" />',
    );
    focusRefusal('refused')(node);
    await tick();
    expect(document.activeElement?.id).toBe('b');
  });

  it('focuses the control inside a field that marks its wrapper invalid', async () => {
    const node = form('<div aria-invalid="true"><span>Tags</span><input id="tags" /></div>');
    focusRefusal('refused')(node);
    await tick();
    expect(document.activeElement?.id).toBe('tags');
  });

  it('prefers a message marked data-refusal to any alert', async () => {
    const node = form(
      '<div role="alert">Other</div><div data-refusal tabindex="-1" id="m">Refused</div>',
    );
    focusRefusal('refused')(node);
    await tick();
    expect(document.activeElement?.id).toBe('m');
  });

  it('makes an alert that takes no focus focusable, without a tab stop', async () => {
    const node = form('<div role="alert" id="m">The server is busy.</div><button>Save</button>');
    focusRefusal('refused')(node);
    await tick();
    expect(document.activeElement?.id).toBe('m');
    expect(document.activeElement?.getAttribute('tabindex')).toBe('-1');
  });

  it('moves nothing once it was detached before it looked', async () => {
    const node = form('<input aria-invalid="true" />');
    const detach = focusRefusal('refused')(node);
    if (typeof detach === 'function') detach();
    await tick();
    expect(document.activeElement).toBe(document.body);
  });
});

describe('the documented use of focusRefusal', () => {
  // SvelteKit's form prop holds a success's data too, so passing it whole
  // moved focus after a save, onto any warning standing on the page.
  it.each(['README.md', 'CHANGELOG.md', 'src/lib/utils/focus-refusal.ts'])(
    '%s passes the refusal, never the whole form result',
    (file) => {
      const text = readFileSync(join(__dirname, '../../..', file), 'utf8');
      expect(text).toContain('focusRefusal(');
      expect(text).not.toMatch(/focusRefusal\(form\)/);
    },
  );
});
