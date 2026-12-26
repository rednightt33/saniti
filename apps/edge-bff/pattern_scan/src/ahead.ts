/* EXEC-CHART-PATTERNS CP241 (the user 2026-12-26: "ketika kita klik satu ticker dan kita klik ticker yang lain ... take some time to load
   data ... saya mau prosesnya instan kalau bisa"): the candles of the rows in view, read before one is clicked. The scan kept the
   candles each pattern's first view needs (edge-bff GET /candles); the table says which rows it shows and which come next (hooks.seen),
   and theirs are asked together, once each. A click then draws at once from what is held; a stock without kept candles, or whose kept
   ones start after the pattern does, takes the chart's own road (its published files, api.ts bundleBars). */
import { openCandles, type CandlePack } from '../../shared/candle-pack.ts';
import type { Bars, PatternScanApi, Profile, Row, Tf } from './types.ts';

/** the stocks one request names (edge-bff's CANDLE_TICKERS) and how long rows coming into view are gathered into one */
export const ASK_MOST = 60, GATHER_MS = 60;

export function makeAhead(api: Pick<PatternScanApi, 'candles'>) {
  type Held = CandlePack | null | Promise<CandlePack | null>;
  let profile: Profile = 'strict', held = new Map<string, Held>(), wait = 0;
  const waiting = new Map<string, Row>();
  const key = (ticker: string, tf: Tf) => `${tf}|${ticker}`;
  function ask() {
    clearTimeout(wait); wait = 0;
    const by = new Map<Tf, string[]>(), into = held;
    for (const [k, r] of waiting) if (!into.has(k)) by.set(r.tf, [...(by.get(r.tf) ?? []), r.ticker]);
    waiting.clear();
    for (const [tf, all] of by) for (let a = 0; a < all.length; a += ASK_MOST) {
      const some = all.slice(a, a + ASK_MOST);
      // a refused or failed read is forgotten: those stocks take the chart's own road and may be asked again later
      const got = api.candles(tf, profile, some).then(x => x ?? {}, () => null);
      for (const t of some) {
        const k = key(t, tf), one = got.then(x => { const p = x?.[t] ?? null; if (x) into.set(k, p); else into.delete(k); return p });
        into.set(k, one);
      }
    }
  }
  /** a pack as the chart's bars, when it reaches the pattern's first bar */
  const barsOf = (p: CandlePack | null, r: Row, tf: Tf, from: string | null): Bars | null => {
    if (!p) return null;
    try { const c = openCandles(p); return c.t.length && (from === null || c.t[0] <= from) ? { ticker: r.ticker, tf, ...c, v: [] } : null } catch { return null }
  };
  return {
    /** another result on the page: the candles held go (they are the newest stored scan's) */
    reset(p: Profile) { profile = p; held = new Map(); waiting.clear(); clearTimeout(wait); wait = 0 },
    /** these rows are in view or come next */
    want(rows: Row[]) {
      for (const r of rows) { const k = key(r.ticker, r.tf); if (!held.has(k)) waiting.set(k, r) }
      if (waiting.size && !wait) wait = window.setTimeout(ask, GATHER_MS);
    },
    /** the bars of a row's own timeframe from `from` (its first point): at once when held, a promise while they are read, null
        for the chart's own road */
    get(r: Row, from: string | null): Bars | null | Promise<Bars | null> {
      const k = key(r.ticker, r.tf);
      if (!held.has(k)) { waiting.set(k, r); ask() }
      const x = held.get(k);
      return x instanceof Promise ? x.then(p => barsOf(p, r, r.tf, from)) : barsOf(x ?? null, r, r.tf, from);
    },
  };
}
