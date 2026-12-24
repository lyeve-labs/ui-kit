/**
 * A switch shows its state by where its knob sits, so the knob has to stand
 * out from the track it sits on by 3:1. On, the knob kept the text color,
 * which read 2.31:1 on the light theme's brand track and 1.45:1 on the dark
 * one. It takes the ink a primary button's label takes on the same fill.
 */
import { test, expect } from '@playwright/experimental-ct-svelte';
import Toggle from '../../src/lib/components/Toggle.svelte';
import { styleWithKit } from './kit-css.js';

const SOURCE = 'src/lib/components/Toggle.svelte';

for (const theme of ['light', 'dark'] as const) {
  for (const checked of [true, false]) {
    test(`a knob ${checked ? 'on' : 'off'} stands out from its track in the ${theme} theme`, async ({
      mount,
      page,
    }) => {
      const c = await mount(Toggle, { props: { checked, label: 'Publish on approval' } });
      await styleWithKit(page, theme, [SOURCE]);
      await page.evaluate(() => Promise.all(document.getAnimations().map((a) => a.finished)));
      const ratio = await c.locator('[role="switch"]').evaluate((track) => {
        const rgb = (el: Element) =>
          getComputedStyle(el)
            .backgroundColor.match(/[\d.]+/g)!
            .slice(0, 3)
            .map(Number);
        const lum = ([r, g, b]: number[]) => {
          const [R, G, B] = [r, g, b].map((v) => {
            const s = v / 255;
            return s <= 0.03928 ? s / 12.92 : ((s + 0.055) / 1.055) ** 2.4;
          });
          return 0.2126 * R + 0.7152 * G + 0.0722 * B;
        };
        const a = lum(rgb(track));
        const b = lum(rgb(track.querySelector('span')!));
        return (Math.max(a, b) + 0.05) / (Math.min(a, b) + 0.05);
      });
      expect(ratio).toBeGreaterThanOrEqual(3);
    });
  }
}
