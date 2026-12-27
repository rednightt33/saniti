/* The mockup's data: the Screener page's own synthetic market (apps/edge-bff/screener/tests/fixture: 94 listed names,
   every price, volume, broker figure and market cap made up by a seeded generator; build.mjs moves its last session to
   the mockup's date) behind the page's API. A run is the screener core's own validation and screen (fixture engine.ts,
   which calls core/validate.ts and core/screen.ts as the worker does), so a click gives a real calculation on invented
   figures. No market data. */
import { DAYS, IHSG, LISTINGS, T as TK } from '../../../../apps/edge-bff/screener/tests/fixture/data.ts';
import { BROKER_WINDOW, FLOW_CTX } from '../../../../apps/edge-bff/screener/tests/fixture/broker.ts';
import { groupingsOf, normalize, preview, run, type FixtureData, type Market, type Tk } from '../../../../apps/edge-bff/screener/tests/fixture/engine.ts';
import { FIXTURE_STOCK_LISTS } from '../../../../apps/edge-bff/screener/tests/fixture/stock-lists.ts';
import { ApiFailure } from '../../../../apps/edge-bff/screener/src/api/types.ts';
import { isScreenerError } from '../../../../apps/edge-bff/screener/src/core/errors.ts';
import { errorText } from '../../../../apps/edge-bff/screener/src/texts.ts';
import { METRICS_CATALOG } from '../../../../apps/edge-bff/screener/src/core/catalog.ts';

const STALE = new Set(['LPPF', 'ELSA']), BREAK: Record<string, string> = { GOTO: 'STOCK_SPLIT', BUKA: 'REVERSE_SPLIT' };
export function market(): Market {
  const evalDate = DAYS[DAYS.length - 1];
  const tickers: Tk[] = LISTINGS.map((L: any) => {
    const t = TK[L.tk], cut = STALE.has(L.tk) ? 3 : 0, n = DAYS.length - cut;
    const tk: Tk = { ticker: L.tk, name: L.name, sector: L.sector, industry: L.industry, d: DAYS.slice(0, n), o: t.o.slice(0, n), h: t.h.slice(0, n), l: t.l.slice(0, n), c: t.c.slice(0, n), v: t.v.slice(0, n), remarks: [], breakAt: null };
    if (cut) tk.remarks.push({ code: 'STALE', last_bar_date: tk.d[n - 1] });
    if (BREAK[L.tk]) { const at = n - 40, split = BREAK[L.tk] === 'STOCK_SPLIT'; tk.breakAt = at;
      tk.remarks.push({ code: 'PRICE_BREAK', action: BREAK[L.tk], ex_date: tk.d[at], ratio_old: split ? 1 : 10, ratio_new: split ? 5 : 1, close_ratio: tk.c[at] / tk.c[at - 1], kind: 'unadjusted' } as any) }
    return tk;
  });
  return { tickers, byTicker: new Map(tickers.map(t => [t.ticker, t])), days: DAYS, ihsg: IHSG, evalDate };
}
export const INTRADAY = ['1h', '4h'];
export function engine(versions: any, data: any) {
  const m = market(), fx: FixtureData = { flow: { ...FLOW_CTX, ...BROKER_WINDOW }, groupings: groupingsOf(m), lists: FIXTURE_STOCK_LISTS, intraday: INTRADAY, mcap: true };
  const wrap = <X>(f: () => X): X => { try { return f() } catch (e) {
    if (!isScreenerError(e)) throw e;
    throw new ApiFailure(errorText(e.code as any, { field: e.field, details: e.details as any, server: e.message }) || e.message, e.code as any, e.status, e.field, null, (e.details as any) ?? null, e.toApi().error);
  } };
  return {
    market: m, fx,
    run: (def: unknown, opts = {}) => wrap(() => run(m, fx, normalize(m, fx, def), versions, data, opts)),
    preview: (def: unknown, ticker: string) => wrap(() => preview(m, fx, normalize(m, fx, def), ticker, versions, data, METRICS_CATALOG.periods as any)),
  };
}
