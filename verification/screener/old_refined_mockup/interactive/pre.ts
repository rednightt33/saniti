/* Runs in Node at build time: the page's catalog, its presets counted on the dummy market, and the universe rows. */
import { fixtureApi } from '../../../../apps/edge-bff/screener/tests/fixture/api.ts';
import { engine, INTRADAY } from './dummy.ts';
import { universeRows } from '../../../../apps/edge-bff/screener/tests/fixture/engine.ts';
export async function boot() {
  const api: any = fixtureApi({ mcap: true, timeframes: INTRADAY.map(timeframe => ({ timeframe })) as any, intradayBars: true });
  const catalog: any = (await api.catalog()).body, universe: any = (await api.universe()).body;
  const data = { ...catalog.data, broker_behind_sessions: 6, published_at: '2026-12-24T00:42:21Z' }, e = engine(catalog.versions, data);
  for (const p of catalog.presets) if (p.availability === 'AVAILABLE') { const t = performance.now(), r = e.run(p.definition); p.match_count = r.match_count; p.near_count = r.near_count; p.ms = Math.round(performance.now() - t) }
  return { catalog: { ...catalog, data }, universe: { ...universe, data, rows: universeRows(e.market, e.fx).rows } };
}
