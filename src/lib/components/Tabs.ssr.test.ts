// @vitest-environment node

import { render } from 'svelte/server';
import { describe, expect, it } from 'vitest';
import Tabs from './Tabs.svelte';

describe('Tabs, rendered on the server', () => {
  it('draws the underline under the chosen tab, where no script will measure it', () => {
    const { body } = render(Tabs, {
      props: {
        items: [
          { id: 'one', label: 'One' },
          { id: 'two', label: 'Two' },
        ],
        active: 'two',
        onchange: () => {},
      },
    });
    const tabs = body.match(/<button[^>]*role="tab"[^>]*>/g) ?? [];
    expect(tabs).toHaveLength(2);
    expect(tabs[0]).not.toContain('after:bg-accent');
    expect(tabs[1]).toContain('after:bg-accent');
    expect(body).not.toContain('style="transform');
  });
});

/**
 * The server render is the whole strip for a reader whose page has not
 * hydrated yet, and the only render where no script runs at all. A strip of
 * pages only works there if this markup already navigates.
 */
describe('Tabs as links, rendered on the server', () => {
  const pages = [
    { id: 'overview', label: 'Overview', href: '/cache' },
    { id: 'keys', label: 'Keys', href: '/cache/keys' },
  ];

  it('renders link tabs as anchors that already carry their hrefs', () => {
    const { body } = render(Tabs, { props: { items: pages, active: 'keys', label: 'Cache' } });
    expect(body).toMatch(/<nav\b[^>]*aria-label="Cache"/);
    expect(body).toContain('href="/cache"');
    expect(body).toContain('href="/cache/keys"');
    expect(body).not.toContain('<button');
    expect(body).not.toContain('role="tab');
  });

  it('marks the open page before any script runs', () => {
    const { body } = render(Tabs, { props: { items: pages, active: 'keys', label: 'Cache' } });
    const current = (body.match(/<a\b[^>]*>/g) ?? []).filter((tag) =>
      tag.includes('aria-current="page"'),
    );
    expect(current).toHaveLength(1);
    expect(current[0]).toContain('href="/cache/keys"');
  });
});
