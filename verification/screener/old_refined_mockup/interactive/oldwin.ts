/* The page's own two windows in the mockup (the user 2026-12-24: "more filters … pakai modelan old screener saja", the
   indicators 1:1 with the old screener): Add a condition (add-condition.ts) and More filters (universe-ui.ts) are the
   page's modules, on the same screen state as the mockup; only their events are bound here, as app.ts of the page does. */
import { openAddCondition } from '../../../../apps/edge-bff/screener/src/add-condition.ts';
import { bindUniverseLayout, onUniverseClick, onUniverseField, openDrawer, openDrawerAt, renderDrawer, updateUniverseLight } from '../../../../apps/edge-bff/screener/src/universe-ui.ts';
import { closeDialog, dialogOpen } from '../../../../apps/edge-bff/screener/src/dialogs.ts';
import { onBuilderClick, onBuilderField } from '../../../../apps/edge-bff/screener/src/builder.ts';
import { S } from '../../../../apps/edge-bff/screener/src/state.ts';

export { openAddCondition };
const $ = (id: string) => document.getElementById(id)!;
export const filtersOpen = () => !!S.drawer;
/** More filters, at the top or at one of its groups */
export const openFilters = (group?: string) => group ? openDrawerAt(group) : openDrawer(true);
/** the screen changed while More filters stands open: draw it again (a typed field: its counts only) */
export const filtersChanged = (level?: string) => { if (S.drawer) level === 'universe-light' ? updateUniverseLight() : renderDrawer() };
/** Escape, as the page has it: a window first, then More filters */
export function escapeOld() { if (dialogOpen()) { closeDialog(); return true } if (S.drawer) { openDrawer(false); return true } return false }
export const oldOpen = () => dialogOpen() || !!S.drawer;
export function bindOld() {
  bindUniverseLayout();
  const host = $('drawerHost');
  let typing: ReturnType<typeof setTimeout> | undefined;
  const field = (t: HTMLInputElement) => onUniverseField(t) || onBuilderField(t);
  host.addEventListener('click', e => { const b = (e.target as HTMLElement).closest('button,[data-tgl]') as HTMLElement | null; if (b) onUniverseClick(b) || onBuilderClick(b) });
  host.addEventListener('change', e => { clearTimeout(typing); field(e.target as HTMLInputElement) });
  host.addEventListener('input', e => { const t = e.target as HTMLInputElement; if (t.type !== 'number') return; clearTimeout(typing); typing = setTimeout(() => field(t), 350) });
  host.addEventListener('mousedown', e => { if ((e.target as HTMLElement).matches('[data-dwrap]')) openDrawer(false) });
}
