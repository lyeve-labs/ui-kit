/**
 * A Button in a space too narrow for it, measured in a real layout.
 *
 * A row of icon buttons in a squeezed table cell drew as empty boxes, because
 * each Button shrank to its padding and its icon shrank with it. A Button
 * keeps the width of its content, so the row overflows its box instead. A
 * full-width Button still truncates a long label inside its own width.
 */

import { test, expect } from '@playwright/experimental-ct-svelte';
import ButtonSqueezeStory from './ButtonSqueezeStory.svelte';
import { styleWithKit } from './kit-css.js';

for (const at of ['cell', 'flex']) {
  test(`a row of icon buttons in a narrow ${at} keeps every icon at its size`, async ({
    mount,
    page,
  }) => {
    const story = await mount(ButtonSqueezeStory);
    await styleWithKit(page, 'dark');
    for (const name of ['replay', 'dismiss', 'delete']) {
      const icon = story.getByTestId(`${at}-${name}-icon`);
      const size = Number(await icon.getAttribute('width'));
      const box = (await icon.boundingBox())!;
      expect({ name, width: box.width, height: box.height }).toEqual({
        name,
        width: size,
        height: size,
      });
      const button = (await story.getByTestId(`${at}-${name}`).boundingBox())!;
      expect(button.width, name).toBeGreaterThan(size);
    }
  });
}

for (const [box, label] of [
  ['full-box', 'full-label'],
  ['full-column', 'full-column-label'],
]) {
  test(`a full-width button in ${box} truncates its long label`, async ({ mount, page }) => {
    const story = await mount(ButtonSqueezeStory);
    await styleWithKit(page, 'dark');
    const outer = (await story.getByTestId(box).boundingBox())!;
    expect(outer.width).toBe(192);
    const button = (await story.getByTestId(box).getByRole('button').boundingBox())!;
    expect(button.width).toBe(192);
    const text = story.getByTestId(label);
    const [shown, full] = await text.evaluate((el) => [el.clientWidth, el.scrollWidth]);
    expect(shown).toBeGreaterThan(0);
    expect(shown).toBeLessThan(full);
  });
}
