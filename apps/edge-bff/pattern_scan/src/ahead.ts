/* EXEC-CHART-PATTERNS CP241 (the user 2026-12-26: "ketika kita klik satu ticker dan kita klik ticker yang lain ... take some time to load
   data ... saya mau prosesnya instan kalau bisa"): the candles of the rows drawn, read before one is clicked, by the rules every page's
   reads made ahead follow (PAGE_PERFORMANCE.md rule 7; the Screener's previews, preview-ahead.ts): no plan counts this read, the
   press takes the answer already asked, an error is never shown (the press asks by itself), and what is held is bounded.
   The scan kept the candles each pattern's first view needs (edge-bff GET /candles); the table says which rows it draws (hooks.seen,
   its margin beyond the view included) and theirs are asked together, whatever their timeframes, once each. The page opens on its
   first row through this read too, so at its next opening it travels with the click (shared/opening-ask.ts). A stock without kept
   candles, or whose kept ones start after the pattern does, takes the chart's own road (its published files, api.ts bundleBars). */
import { openCandles, type CandlePack } from '../../shared/candle-pack.ts';
import type { Bars, KeptCandles, PatternScanApi, Profile, Row, Tf } from './types.ts';

/** the stocks one request names (edge-bff's CANDLE_TICKERS), how long rows coming into view are gathered into one, and the packs held
    (about 12 KB each; the least recently used leave first) */
export const ASK_MOST = 60, GATHER_MS = 60, KEEP = 600;

export function makeAhead(api: Pick<PatternScanApi, 'candles'>) {
  type Held = CandlePack | null | Promise<CandlePack | null>;
  let profile: Profile = 'strict', of: Partial<Record<Tf, string>> = {}, held = new Map<string, Held>(), wait = 0;
  const waiting = new Map<string, Row>();
  const key = (r: Pick<Row, 'ticker' | 'tf'>) => `${r.tf}|${r.ticker}`;
  function ask() {
    clearTimeout(wait); wait = 0;
    const into = held, all = [...waiting].filter(([k]) => !into.has(k)); waiting.clear();
    for (let a = 0; a < all.length; a += ASK_MOST) {
      const some = all.slice(a, a + ASK_MOST), by: Partial<Record<Tf, string[]>> = {};
      for (const [, r] of some) (by[r.tf] ??= []).push(r.ticker);
      // a refused or failed read is forgotten: those stocks take the chart's own road and may be asked again later
      // candles of another scan than the one shown (a newer one stored meanwhile) are not this page's
      const mine = of, got = api.candles(profile, by).then(x => x ?? null, () => null), same = (x: KeptCandles, tf: Tf) => !mine[tf] || !x.versions?.[tf] || x.versions[tf] === mine[tf];
      for (const [k, r] of some) into.set(k, got.then(x => { const p = (x && same(x, r.tf) && x.candles?.[r.tf]?.[r.ticker]) || null; if (x) into.set(k, p); else into.delete(k); return p }));
    }
    for (const k of into.keys()) { if (into.size <= KEEP) break; into.delete(k) }
  }
  /** a pack as the chart's bars, when it reaches the pattern's first bar */
  const barsOf = (p: CandlePack | null, r: Row, from: string | null): Bars | null => {
    if (!p) return null;
    try { const c = openCandles(p); return c.t.length && (from === null || c.t[0] <= from) ? { ticker: r.ticker, tf: r.tf, ...c, v: [] } : null } catch { return null }
  };
  return {
    /** another result on the page (`versions`: the data its scans read): the candles held go (they are the newest stored scan's) */
    reset(p: Profile, versions: Partial<Record<Tf, string>> = {}) { profile = p; of = versions; held = new Map(); waiting.clear(); clearTimeout(wait); wait = 0 },
    /** these rows are drawn */
    want(rows: Row[]) {
      for (const r of rows) { const k = key(r); if (!held.has(k)) waiting.set(k, r) }
      if (waiting.size && !wait) wait = window.setTimeout(ask, GATHER_MS);
    },
    /** the bars of a row's own timeframe from `from` (its first point): at once when held, a promise while they are read, null
        for the chart's own road */
    get(r: Row, from: string | null): Bars | null | Promise<Bars | null> {
      const k = key(r);
      if (!held.has(k)) { waiting.set(k, r); ask() } else { const x = held.get(k) as Held; held.delete(k); held.set(k, x) }
      const x = held.get(k);
      return x instanceof Promise ? x.then(p => barsOf(p, r, from)) : barsOf(x ?? null, r, from);
    },
  };
}
