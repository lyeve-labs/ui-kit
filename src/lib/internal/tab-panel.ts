/**
 * The ids that join a strip of tabs to its panels. The strip draws the tabs
 * and the app draws the panels, so both read the names from here.
 */
export const tabId = (strip: string, tab: string) => `${strip}-tab-${tab}`;
export const panelId = (strip: string, tab: string) => `${strip}-panel-${tab}`;

/**
 * The attributes of the panel a tab opens, to spread on its element. `strip`
 * is the `id` given to `Tabs` and `tab` the id of the item. The panel is then
 * named by its tab, and the tab says which panel it controls. An id with a
 * space in it reads as two ids there, so neither may hold one.
 */
export function tabPanel(strip: string, tab: string) {
  return {
    id: panelId(strip, tab),
    role: 'tabpanel',
    'aria-labelledby': tabId(strip, tab),
  } as const;
}
