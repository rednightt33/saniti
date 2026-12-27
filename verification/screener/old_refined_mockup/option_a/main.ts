/* Option A: the Screener page itself (apps/edge-bff/screener), on its own test data, with the changes of patches.mjs. */
import '../../../../apps/edge-bff/shared/focus-modality.ts';
import '../../../../apps/edge-bff/shared/table-rove.ts';
import { bootPage } from '../../../../apps/edge-bff/screener/src/app.ts';
import { applyTheme, THEME_KEY } from '../../../../apps/edge-bff/screener/src/storage.ts';
import { fixtureApi } from '../../../../apps/edge-bff/screener/tests/fixture/api.ts';
import { S, ctx } from '../../../../apps/edge-bff/screener/src/state.ts';

// opens on a preset, as the page a person left yesterday
const PRESET = 'bavg';
const api: any = fixtureApi({ mcap: true, timeframes: ['1h', '4h'].map(timeframe => ({ timeframe })) as any, intradayBars: true });
const seg = document.getElementById('thm')!;
const mark = () => { const d = document.documentElement.classList.contains('dark'); seg.querySelectorAll<HTMLElement>('button').forEach(b => { const on = (b.dataset.t === 'dark') === d; b.classList.toggle('on', on); b.setAttribute('aria-pressed', String(on)) }) };
seg.addEventListener('click', ev => { const t = (ev.target as HTMLElement).closest<HTMLElement>('[data-t]')?.dataset.t; if (!t) return; localStorage.setItem(THEME_KEY, t); applyTheme(t as any); dispatchEvent(new StorageEvent('storage', { key: THEME_KEY })); mark() });
applyTheme(); mark();
(async () => {
  if (!localStorage.getItem('scr.last')) { const p = (await api.catalog()).body.presets.find((x: any) => x.id === PRESET); localStorage.setItem('scr.last', JSON.stringify({ name: p.name, definition: p.definition, preset: p.id })) }
  bootPage(api); (window as any).__a = { S, ctx, api };
})();
