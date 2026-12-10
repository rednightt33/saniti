/* EXEC-MULTI-TIMEFRAME F5: the Screener's daily answers before and after (golden test). Every preset of the
   repository at ROOT (apps/edge-bff/screener/src/core/presets.json) is validated and screened with that repository's
   screener core (validate.ts validateDefinition, screen.ts runScreen, exhaustive and not, with explain) on real daily
   data exported from dev (verification/backtest/lookahead/export.sh: px.json, br.json per ticker, IHSG as the index),
   the ScreenEnv built as the core's own fixture builds it (tests/fixture/engine.ts envOf: the worker's series path
   over a SeriesCache and a Calc per ticker; the broker rows of the last 120 sessions as the loaded window, without the
   brokers' classification), and every stock's cells of each preset (screen.ts previewCells: its values whether or not
   it matches). The answer is printed as JSON without timings; two runs, one from origin/main and one
   from the branch, are compared with diff. Read-only.
     node --experimental-strip-types --no-warnings --import ROOT/apps/backtest-worker/loader/register.mjs \
       golden.ts ROOT DATA_DIR TICKER,TICKER,... > answers.json */
import fs from 'node:fs';

const [ROOT, DATA, LIST] = process.argv.slice(2);
const core = (f: string) => import(`${ROOT}/apps/edge-bff/screener/src/core/${f}`);
const { runScreen, previewCells } = await core('screen.ts');
const { SeriesCache, series, tailLength, tickerCalc } = await core('metrics.ts');
const { METRICS_CATALOG, PRESETS } = await core('catalog.ts');
const { validateDefinition, availabilityMap } = await core('validate.ts');
const { stockListsOf } = await import(`${ROOT}/apps/screener-worker/src/stocklists.ts`);

type Doc = { columns: string[]; rows: unknown[][] };
const read = (f: string): Doc => JSON.parse(fs.readFileSync(f, 'utf8'));
const TICKERS = LIST.split(',');
const SECTOR: Record<string, string> = { BBRI: 'Financials', BBCA: 'Financials', BMRI: 'Financials', GOTO: 'Technology', TLKM: 'Infrastructures',
  ASII: 'Industrials', ANTM: 'Basic Materials', AMMN: 'Basic Materials', ADRO: 'Energy', UNVR: 'Consumer Non-Cyclicals', ICBP: 'Consumer Non-Cyclicals',
  COCO: 'Consumer Non-Cyclicals' };
const px = (t: string) => {
  const d = read(`${DATA}/${t}/px.json`), dates = d.rows.map(r => String(r[0])), col = (k: number) => d.rows.map(r => r[k] === null ? null : Number(r[k]));
  return { dates, O: col(1), H: col(2), L: col(3), C: col(4), V: col(5) };
};
const ihsg = px('IHSG'), evalDate = ihsg.dates[ihsg.dates.length - 1];
const WINDOW = ihsg.dates.slice(-121, -1);
const FLOW = { first: WINDOW[0], last: WINDOW[WINDOW.length - 1], sessions: WINDOW.length, complete: true, classification: false };
const INV = ['Domestic', 'Foreign'], BRD = ['Regular', 'Nego', 'Tunai'];
function brokerRows(t: string) {
  const at = new Map(WINDOW.map((d, i) => [d, i])), rows = read(`${DATA}/${t}/br.json`).rows.filter(r => at.has(String(r[0])));
  // a stock without rows in the window: an empty store, as the worker's view of a stock without broker data
  const brokers = [...new Set(rows.map(r => String(r[1])))].sort();
  const f = (k: number) => Float64Array.from(rows.map(r => r[k] === null ? NaN : Number(r[k])));
  return { rows: rows.length, dates: WINDOW, brokers, investor_types: INV, boards: BRD,
    D: Uint16Array.from(rows.map(r => at.get(String(r[0]))!)), B: Uint16Array.from(rows.map(r => brokers.indexOf(String(r[1])))),
    I: Uint8Array.from(rows.map(r => INV.indexOf(String(r[2])))), M: Uint8Array.from(rows.map(r => BRD.indexOf(String(r[3]) === 'Cash' ? 'Tunai' : String(r[3])))),
    BV: f(4), SV: f(5), BL: f(6), SL: f(7), BF: f(8), SF: f(9) };
}
const stocks = TICKERS.map(t => {
  const p = px(t), br = brokerRows(t);
  return { ticker: t, p, bars: { ticker: t, dates: p.dates, bars: { O: p.O, H: p.H, L: p.L, C: p.C, V: p.V, T: p.dates },
    flow: { first: FLOW.first, last: FLOW.last, rows: () => br, classification: {}, memo: new Map() } } };
});
const sma20 = (a: number[], i: number) => i < 19 ? null : a.slice(i - 19, i + 1).reduce((x, y) => x + y, 0) / 20;
const rows = stocks.map(s => {
  const i = s.p.C.length - 1, c = s.p.C as number[], v = s.p.V as number[];
  return { ticker: s.ticker, name: s.ticker, sector: SECTOR[s.ticker] ?? null, industry: SECTOR[s.ticker] ?? null, last: c[i], chg_1d_pct: (c[i] / c[i - 1] - 1) * 100,
    adv20_idr: sma20(c.map((x, j) => x * v[j]), i), first_bar: s.p.dates[0], last_bar: s.p.dates[i], bars: c.length, stale: s.p.dates[i] < evalDate, remarks: [] };
});
const groupings = (['sector', 'industry'] as const).map(key => {
  const n = new Map<string, number>();
  for (const r of rows) if (r[key] !== null) n.set(r[key]!, (n.get(r[key]!) ?? 0) + 1);
  return { key, values: [...n].sort((a, b) => a[0].localeCompare(b[0])).map(([value, tickers]) => ({ value, tickers })), unclassified: 0 };
});
const LIMITS = { max_conditions: 20, max_metric_filters: 8, within_max: 130 }, CAP = 2000;
const SCTX = { versions: { price_data: 'f'.repeat(64), screener_engine: 'e'.repeat(16) }, tailLength: tailLength(LIMITS.within_max), cache: new SeriesCache(1 << 30) };
const CALCS = new Map<string, unknown>(), byTicker = new Map(stocks.map(s => [s.ticker, s.bars]));
const index = { ticker: 'IHSG', dates: ihsg.dates, bars: { O: ihsg.O, H: ihsg.H, L: ihsg.L, C: ihsg.C, V: ihsg.V.map(() => null), T: ihsg.dates } };
const block = stockListsOf(undefined, rows);
const vctx = { limits: LIMITS, capBudgetMs: CAP, tickers: new Set(TICKERS), groupings, metrics: METRICS_CATALOG,
  availability: availabilityMap({}, METRICS_CATALOG, undefined, FLOW), flow: FLOW, stockLists: block };
const env = { capBudgetMs: CAP, withinMax: LIMITS.within_max, index, catalog: METRICS_CATALOG, flow: FLOW, evaluationDate: evalDate, rows, ihsgCalendar: ihsg.dates,
  bars: (t: string) => byTicker.get(t),
  series: (r: unknown, t: { ticker: string }) => { let c = CALCS.get(t.ticker); if (!c) { c = tickerCalc(t); CALCS.set(t.ticker, c) } return series(SCTX, c, r) },
  isPrewarmed: () => false };

const strip = (x: unknown) => JSON.parse(JSON.stringify(x, (k, v) => (k === 'timings' || k === 'timings_ms' || k === 'ms' || k === 'cpu_ms' || k === 'cost_ms') ? undefined : v));
const out: Record<string, unknown> = { eval_date: evalDate, tickers: TICKERS, broker_window: [FLOW.first, FLOW.last], presets: {} };
for (const p of PRESETS.presets) {
  const one: Record<string, unknown> = {};
  for (const [name, u] of [['as published', {}], ['open universe', { price_min: null, adv20_min_idr: null }]] as const) {
    let def;
    try { def = validateDefinition({ ...p.definition, universe: { ...p.definition.universe, ...u } }, vctx) }
    catch (e) { one[name] = { refused: (e as { code?: string }).code ?? String(e) }; continue }
    // every stock's cells too (a row's values, whether or not it matches: the preview's answer)
    const cells = Object.fromEntries(TICKERS.map(t => { const c = previewCells(def, env, t); return [t, { status: c.status, met: c.met, need: c.need, remarks: c.remarks, cells: c.cells }] }));
    const r = { quick: runScreen(def, env, { explain: true }), exhaustive: runScreen(def, env, { exhaustive: true, explain: true }), cells };
    one[name] = strip({ definition: def, ...r });
  }
  (out.presets as Record<string, unknown>)[p.id] = one;
}
console.log(JSON.stringify(out, null, 1));
