import { render } from '@testing-library/svelte';
import { createRawSnippet } from 'svelte';
import { beforeEach, describe, expect, it } from 'vitest';
import DocumentTitleApp from '../../../tests/fixtures/DocumentTitleApp.svelte';
import PageShell from './PageShell.svelte';

const text = (s: string) => createRawSnippet(() => ({ render: () => `<span>${s}</span>` }));

const widths = ['narrow', 'default', 'wide', 'full'] as const;

const frameOf = (container: HTMLElement) => container.firstElementChild as HTMLElement;

const capOf = (el: HTMLElement) => el.className.split(/\s+/).find((c) => c.startsWith('max-w-'));

describe('PageShell', () => {
  it('renders its children', () => {
    const { getByText } = render(PageShell, {
      props: { title: 'Team', children: text('Body') },
    });
    expect(getByText('Body')).toBeTruthy();
  });

  it('renders exactly one h1', () => {
    // The title is the page's only h1. A shell that rendered a second one, or
    // a page that added its own beside it, makes a heading query ambiguous for
    // every reader navigating by headings.
    const { container, getAllByRole } = render(PageShell, {
      props: { title: 'Team', description: 'Who can sign in', children: text('Body') },
    });
    expect(container.querySelectorAll('h1')).toHaveLength(1);
    expect(getAllByRole('heading', { level: 1 })).toHaveLength(1);
    expect(container.querySelector('h1')?.textContent).toBe('Team');
  });

  it('renders no main, aside or section landmark, and no header of its own', () => {
    // An app shell already owns the landmarks. A second main or aside changes
    // what a landmark query matches, so the page frame contributes none.
    const { container } = render(PageShell, {
      props: { title: 'Team', children: text('Body') },
    });
    expect(container.querySelectorAll('main, aside, section')).toHaveLength(0);
    const headers = container.querySelectorAll('header');
    expect(headers).toHaveLength(1);
    expect(headers[0].querySelector('h1'), 'the one header is PageHeader own').toBeTruthy();
  });

  it('caps each width differently and always centers a full-width column', () => {
    // Five raw caps were chosen per page with no rule, and one page rendered
    // against the left edge of the window because it set a cap and forgot
    // mx-auto. Both come with the gutter here.
    const caps = new Set<string>();
    for (const width of widths) {
      const { container, unmount } = render(PageShell, {
        props: { title: 'Team', width, children: text('Body') },
      });
      const frame = frameOf(container);
      expect(frame.className, width).toContain('mx-auto');
      expect(frame.className, width).toContain('w-full');
      const cap = capOf(frame);
      expect(cap, `${width} states no cap`).toBeDefined();
      caps.add(cap!);
      unmount();
    }
    expect(caps.size, 'two widths resolve to the same cap').toBe(widths.length);
  });

  it('defaults to the default width', () => {
    const bare = render(PageShell, { props: { title: 'Team', children: text('Body') } });
    const named = render(PageShell, {
      props: { title: 'Team', width: 'default', children: text('Body') },
    });
    expect(capOf(frameOf(bare.container))).toBe(capOf(frameOf(named.container)));
  });

  it('states the gutter once, from the shared page padding', () => {
    const { container } = render(PageShell, {
      props: { title: 'Team', children: text('Body') },
    });
    const frame = frameOf(container);
    expect(frame.className).toContain('px-page-x');
    expect(frame.className).toContain('py-page-y');
  });

  it('fill drops the cap and the content gutter', () => {
    // The shape a split pane needs. Two pages carry a documented waiver against
    // their app's own layout lint because the shell had no way to express it.
    const { container } = render(PageShell, {
      props: { title: 'Canvas', fill: true, children: text('Body') },
    });
    const frame = frameOf(container);
    expect(frame.className).not.toContain('px-page-x');
    expect(frame.className).not.toContain('py-page-y');
    expect(capOf(frame), 'a fill page states no cap').toBeUndefined();
  });

  it('breaks a title that has no spaces inside the page width', () => {
    // A title taken from a user value, such as a tenant slug, can be one word
    // wider than a phone. Without a break rule it widens the page's scroller
    // and the whole page pans sideways.
    for (const compact of [false, true]) {
      const { container, unmount } = render(PageShell, {
        props: { title: 'admin_telem_mv7s5p7o', compact, children: text('Body') },
      });
      const h1 = container.querySelector('h1') as HTMLElement;
      expect(h1.className, `compact=${compact}`).toContain('[overflow-wrap:anywhere]');
      unmount();
    }
  });

  it('fill keeps the title row in the page gutter, at full size', () => {
    // This case used to assert the opposite, and the opposite is what shipped:
    // the two pages that own the viewport were the only two whose name rendered
    // at body size hard against the window edge, so moving between them and any
    // other page moved where the page began. Owning the viewport is a statement
    // about the content pane and not about the heading.
    const { container, getByText } = render(PageShell, {
      props: {
        title: 'Canvas',
        description: 'Still described',
        fill: true,
        children: text('Body'),
      },
    });
    const h1 = container.querySelector('h1') as HTMLElement;
    expect(h1.className).toContain('text-h2');
    expect(getByText('Still described')).toBeTruthy();

    // The same tokens the frame states on an ordinary page, so the two titles
    // start at the same distance from the edge.
    const band = (h1.closest('header') as HTMLElement).parentElement as HTMLElement;
    expect(band.className).toContain('px-page-x');
    expect(band.className).toContain('pt-page-y');
  });

  it('compact drops the title to body size and hides the description', () => {
    // Available to any page, not implied by fill.
    const { container, queryByText } = render(PageShell, {
      props: {
        title: 'Canvas',
        description: 'Suppressed while compact',
        compact: true,
        children: text('Body'),
      },
    });
    const h1 = container.querySelector('h1') as HTMLElement;
    expect(h1.className).toContain('text-sm');
    expect(h1.className).not.toContain('text-h2');
    expect(queryByText('Suppressed while compact')).toBeNull();
  });

  it('puts the breadcrumb above the title', () => {
    const { container, getByText } = render(PageShell, {
      props: { title: 'Team', breadcrumb: text('Settings'), children: text('Body') },
    });
    const crumb = getByText('Settings');
    const h1 = container.querySelector('h1') as HTMLElement;
    expect(crumb.compareDocumentPosition(h1) & Node.DOCUMENT_POSITION_FOLLOWING).not.toBe(0);
  });

  describe('back', () => {
    const backOf = (container: HTMLElement) =>
      container.querySelector('[data-testid="page-back"]') as HTMLAnchorElement | null;

    it('renders nothing when unset', () => {
      const { container } = render(PageShell, {
        props: { title: 'Team', children: text('Body') },
      });
      expect(backOf(container)).toBeNull();
      expect(container.querySelector('a')).toBeNull();
    });

    it('renders a plain anchor to the parent, carrying its label and an arrow', () => {
      // A nested page had only the sidebar and the browser to get back with.
      // The link is an anchor and nothing more, so it needs no handler and the
      // keyboard reaches it like any other link.
      const { container, getByText } = render(PageShell, {
        props: {
          title: 'Nightly export',
          back: { href: '/flows', label: 'Flows' },
          children: text('Body'),
        },
      });
      const link = backOf(container) as HTMLAnchorElement;
      expect(link.tagName).toBe('A');
      expect(link.getAttribute('href')).toBe('/flows');
      expect(link.textContent?.trim()).toBe('Flows');
      expect(getByText('Flows')).toBe(link);
      const icon = link.querySelector('svg') as SVGElement;
      expect(icon, 'no arrow').toBeTruthy();
      expect(icon.getAttribute('aria-hidden')).toBe('true');
      expect(icon.getAttribute('class')).toContain('rtl:rotate-180');
    });

    it('sits above the title', () => {
      const { container } = render(PageShell, {
        props: {
          title: 'Nightly export',
          back: { href: '/flows', label: 'Flows' },
          children: text('Body'),
        },
      });
      const link = backOf(container) as HTMLAnchorElement;
      const h1 = container.querySelector('h1') as HTMLElement;
      expect(link.compareDocumentPosition(h1) & Node.DOCUMENT_POSITION_FOLLOWING).not.toBe(0);
    });

    it('leads the breadcrumb on the same row', () => {
      const { container, getByText } = render(PageShell, {
        props: {
          title: 'Nightly export',
          back: { href: '/flows', label: 'Flows' },
          breadcrumb: text('Settings'),
          children: text('Body'),
        },
      });
      const link = backOf(container) as HTMLAnchorElement;
      const crumb = getByText('Settings');
      expect(link.compareDocumentPosition(crumb) & Node.DOCUMENT_POSITION_FOLLOWING).not.toBe(0);
      expect(crumb.parentElement, 'the two are not siblings in one row').toBe(link.parentElement);
      expect(link.parentElement?.className).toContain('flex');
    });

    it('reads muted at rest, foreground on hover, and states its own focus ring', () => {
      // Tokens only. The ring replaces the global outline rather than doubling it.
      const { container } = render(PageShell, {
        props: {
          title: 'Nightly export',
          back: { href: '/flows', label: 'Flows' },
          children: text('Body'),
        },
      });
      const cls = (backOf(container) as HTMLAnchorElement).className;
      expect(cls).toContain('text-muted');
      expect(cls).toContain('hover:text-fg');
      expect(cls).toContain('outline-none');
      expect(cls).toContain('focus-visible:ring-2');
      expect(cls).toContain('focus-visible:ring-focus');
      expect(cls).toMatch(/transition-colors(?!\s+duration-)/);
      expect(cls).not.toMatch(/#[0-9a-f]{3,6}/i);
    });

    it('drops an href with a scheme no component emits', () => {
      const { container } = render(PageShell, {
        props: {
          title: 'Nightly export',
          back: { href: 'javascript:alert(1)', label: 'Flows' },
          children: text('Body'),
        },
      });
      expect((backOf(container) as HTMLAnchorElement).hasAttribute('href')).toBe(false);
    });
  });

  describe('titleHidden', () => {
    it('renders no title row and keeps the one h1 for assistive technology', () => {
      const { container, getByTestId } = render(PageShell, {
        props: {
          title: 'Orders',
          description: 'Every order',
          titleHidden: true,
          back: { href: '/orders', label: 'Orders' },
          children: text('Body'),
        },
      });
      const h1s = container.querySelectorAll('h1');
      expect(h1s).toHaveLength(1);
      expect(getByTestId('page-title').className).toContain('sr-only');
      expect(getByTestId('page-title').textContent).toBe('Orders');
      expect(container.querySelector('header')).toBeNull();
      expect(container.querySelector('[data-testid="page-back"]')).toBeNull();
      expect(container.textContent).not.toContain('Every order');
    });

    it('still renders the children in the content stack', () => {
      const { getByText } = render(PageShell, {
        props: { title: 'Orders', titleHidden: true, fill: true, children: text('Body') },
      });
      expect(getByText('Body')).toBeTruthy();
    });
  });

  it('wraps the children in the section stack', () => {
    // Adding a section is appending a child. The gap is the shell's, so a page
    // cannot set its own and no page has to remember to set one at all.
    const { container, getByText } = render(PageShell, {
      props: { title: 'Team', children: text('Body') },
    });
    const stack = getByText('Body').parentElement as HTMLElement;
    expect(stack.className).toContain('flex-col');
    expect(stack.className).toContain('gap-section');
    expect(stack.parentElement).toBe(frameOf(container));
  });

  it('renders the title row with no margin competing against the stack gap', () => {
    const { container } = render(PageShell, {
      props: { title: 'Team', children: text('Body') },
    });
    const header = container.querySelector('header') as HTMLElement;
    expect(header.className).not.toContain('mb-8');
    expect(header.className).not.toMatch(/\bmb-/);
  });

  it('renders a description and an actions snippet', () => {
    const { getByText } = render(PageShell, {
      props: {
        title: 'Team',
        description: 'Who can sign in',
        actions: text('Invite'),
        children: text('Body'),
      },
    });
    expect(getByText('Who can sign in')).toBeTruthy();
    expect(getByText('Invite')).toBeTruthy();
  });

  it('draws a badge right after the title, on its row and outside the heading', () => {
    // A Beta badge had no place by the title, so pages put it in the actions
    // slot, up to 689px away from the words it qualifies.
    const { getByTestId, getByText } = render(PageShell, {
      props: {
        title: 'Flows',
        badge: text('Beta'),
        actions: text('New flow'),
        children: text('Body'),
      },
    });
    const title = getByTestId('page-title');
    const badge = getByTestId('page-badge');
    expect(title.nextElementSibling).toBe(badge);
    expect(badge.contains(getByText('Beta'))).toBe(true);
    expect(title.textContent?.trim()).toBe('Flows');
    expect(getByTestId('page-actions').contains(badge)).toBe(false);
  });

  it('renders no badge box when no badge is given', () => {
    const { queryByTestId } = render(PageShell, {
      props: { title: 'Flows', children: text('Body') },
    });
    expect(queryByTestId('page-badge')).toBeNull();
  });

  it('accepts a consumer class on the frame', () => {
    const { container } = render(PageShell, {
      props: { title: 'Team', class: 'pb-0', children: text('Body') },
    });
    expect(frameOf(container).className).toContain('pb-0');
  });
});

describe('PageShell document title', () => {
  beforeEach(() => {
    document.title = 'Set by the page';
  });

  it('leaves the title alone while the app states no format', () => {
    // An app that never states one keeps the title elements its pages render.
    const titles = document.head.querySelectorAll('title').length;
    render(PageShell, {
      props: { title: 'Team', documentTitle: 'Not used', children: text('Body') },
    });
    expect(document.title).toBe('Set by the page');
    expect(document.head.querySelectorAll('title')).toHaveLength(titles);
  });

  it('titles the tab from the page title, in the format the app stated', () => {
    render(DocumentTitleApp, { props: { title: 'Users' } });
    expect(document.title).toBe('Users | Acme');
  });

  it('puts documentTitle in the tab and leaves the heading alone', () => {
    const { container } = render(DocumentTitleApp, {
      props: { title: 'Edit entry', documentTitle: 'Invoice 8841' },
    });
    expect(document.title).toBe('Invoice 8841 | Acme');
    expect(container.querySelector('h1')?.textContent).toBe('Edit entry');
  });

  it('follows the title when the page changes it', async () => {
    const { rerender } = render(DocumentTitleApp, { props: { title: 'Users' } });
    await rerender({ title: 'Roles' });
    expect(document.title).toBe('Roles | Acme');
  });
});
