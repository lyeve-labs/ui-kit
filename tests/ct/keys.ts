/**
 * Reaches a control the way a reader does. tabTo presses Tab, so a case that
 * passes proves the control is in the tab order as well as that it acts.
 */

import type { Locator, Page } from '@playwright/experimental-ct-svelte';

export async function tabTo(page: Page, target: Locator, limit = 20) {
  for (let i = 0; i < limit; i++) {
    await page.keyboard.press('Tab');
    if (await target.evaluate((el) => el === document.activeElement)) return;
  }
  throw new Error(`Tab did not reach the control in ${limit} presses`);
}

/**
 * Presses the middle of a row with the mouse. A disabled row takes no pointer
 * events, so the press lands on whatever sits behind it, as a real one does.
 * Playwright's own click would wait for the row to take one.
 */
export async function pressBehind(page: Page, row: Locator) {
  const b = await row.boundingBox();
  if (b === null) throw new Error('row not rendered');
  await page.mouse.click(b.x + b.width / 2, b.y + b.height / 2);
}
