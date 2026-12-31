/**
 * Where a list toolbar's filters start once they wrap below the search.
 *
 * From md the filters wrap to a row of their own when the search cannot keep
 * its width beside them. A toolbar with actions holds the filters at the
 * trailing edge, beside the actions that act on them. A toolbar without
 * actions held them there too, so they started mid-row under nothing, and
 * now they start at the leading edge under the search.
 */
import { test, expect } from '@playwright/experimental-ct-svelte';
import { fileURLToPath } from 'node:url';
import ListToolbarFiltersStory from './ListToolbarFiltersStory.svelte';
import { styleWithKit } from './kit-css.js';

const SOURCES = ['ListToolbar', 'Toolbar', 'Button'].map((name) =>
  fileURLToPath(new URL(`../../src/lib/components/${name}.svelte`, import.meta.url)),
);

for (const width of [768, 1280, 1440]) {
  test.describe(`ListToolbar filters at ${width}`, () => {
    test.use({ viewport: { width, height: 900 } });

    test('without actions the filters follow the search', async ({ mount, page }) => {
      const story = await mount(ListToolbarFiltersStory);
      await styleWithKit(page, 'dark', SOURCES);
      const box = story.getByTestId('bare');
      const toolbar = (await box.getByRole('toolbar').boundingBox())!;
      const search = (await box.locator('[data-slot=search]').boundingBox())!;
      const filter = (await box.getByTestId('first-filter').boundingBox())!;
      console.log(`${width} bare: search x ${search.x}, first filter x ${filter.x} y ${filter.y}`);
      if (filter.y >= search.y + search.height) {
        expect(filter.x).toBe(toolbar.x);
      } else {
        expect(filter.x).toBeGreaterThan(search.x + search.width);
      }
    });

    test('with actions the filters keep to the trailing edge', async ({ mount, page }) => {
      const story = await mount(ListToolbarFiltersStory);
      await styleWithKit(page, 'dark', SOURCES);
      const box = story.getByTestId('acting');
      const toolbar = (await box.getByRole('toolbar').boundingBox())!;
      const filters = (await box.locator('[data-slot=filters]').boundingBox())!;
      const actions = (await box.locator('[data-slot=actions]').boundingBox())!;
      const filter = (await box.getByTestId('first-filter').boundingBox())!;
      console.log(
        `${width} acting: first filter x ${filter.x} y ${filter.y}, actions x ${actions.x} y ${actions.y}`,
      );
      const end = toolbar.x + toolbar.width;
      expect(actions.x + actions.width).toBeCloseTo(end, 0);
      // The slots sit on the row's bottom edge, so two on one row overlap
      // without sharing a top.
      if (actions.y < filters.y + filters.height) {
        expect(filters.x + filters.width).toBeLessThan(actions.x);
      } else {
        expect(filters.x + filters.width).toBeCloseTo(end, 0);
      }
    });
  });
}
