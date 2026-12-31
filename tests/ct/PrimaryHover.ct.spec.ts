/**
 * How far the primary button's fill moves under the pointer.
 *
 * In dark the hover fill moved luminance 1.07:1 from the resting one, where
 * every other button's hover moves 1.13 to 1.18:1, so a reader saw the
 * primary button barely answer. The fill is read from the browser and drawn
 * into a canvas, which turns any color space into sRGB, and the label must
 * keep 4.5:1 on it. Soft Light's hover is held where it was.
 */
import { test, expect, type Locator } from '@playwright/experimental-ct-svelte';
import Button from '../../src/lib/components/Button.svelte';
import { styleWithKit } from './kit-css.js';

type Rgb = [number, number, number];

const channel = (c: number) => {
  const v = c / 255;
  return v <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4;
};
const luminance = ([r, g, b]: Rgb) =>
  0.2126 * channel(r) + 0.7152 * channel(g) + 0.0722 * channel(b);
const ratio = (a: Rgb, b: Rgb) => {
  const [hi, lo] = [luminance(a), luminance(b)].sort((x, y) => y - x);
  return (hi + 0.05) / (lo + 0.05);
};

/** An element's computed property, painted into one canvas pixel. */
function srgb(target: Locator, property: 'background-color' | 'color'): Promise<Rgb> {
  return target.evaluate((el, name) => {
    const ctx = document.createElement('canvas').getContext('2d')!;
    ctx.fillStyle = getComputedStyle(el).getPropertyValue(name);
    ctx.fillRect(0, 0, 1, 1);
    const [r, g, b] = ctx.getImageData(0, 0, 1, 1).data;
    return [r, g, b] as Rgb;
  }, property);
}

for (const theme of ['dark', 'light'] as const) {
  test(`the primary hover in ${theme}`, async ({ mount, page }) => {
    const button = await mount(Button, { slots: { children: 'Publish' } });
    await styleWithKit(page, theme);
    await page.addStyleTag({ content: '* { transition: none !important; }' });
    await page.mouse.move(0, 0);
    const rest = await srgb(button, 'background-color');
    await button.hover();
    const hover = await srgb(button, 'background-color');
    const label = await srgb(button, 'color');
    const move = ratio(rest, hover);
    console.log(
      `${theme}: rest ${rest}, hover ${hover}, move ${move.toFixed(3)}:1, ` +
        `label on hover ${ratio(label, hover).toFixed(2)}:1`,
    );
    expect(ratio(label, hover)).toBeGreaterThanOrEqual(4.5);
    if (theme === 'dark') {
      expect(move).toBeGreaterThanOrEqual(1.13);
      expect(move).toBeLessThanOrEqual(1.18);
    } else {
      // Soft Light's hover is brand-light, #004f69.
      expect(hover).toEqual([0x00, 0x4f, 0x69]);
    }
  });
}
