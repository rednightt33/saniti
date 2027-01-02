/* From the files of a publication to a new table (table.ts): the stocks' figures computed by threads that share the prices
   and the broker rows, each stock written on its own, then turned into series, checked, and put in place of the old one. */
import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import { Worker } from 'node:worker_threads';
import '@edge-lab';
import type { BindContext } from '../../edge-bff/screener/src/core/condition.ts';
import { evaluationBar } from '../../edge-bff/screener/src/core/evaluate.ts';
import { REGISTRY_VERSION } from '../../edge-bff/backtest/src/core/registry.ts';
import { SCREENER_REGISTRY_VERSION } from '../../edge-bff/screener/src/core/registry.ts';
import { returnRankAll } from '../../edge-bff/screener/src/core/xsection.ts';
import { errorFields, log } from '../../screener-worker/src/log.ts';
import { buildSnapshot, flowContextOf, materialize, tradeDaysOf, type SnapshotDesc } from '../../screener-worker/src/snapshot.ts';
import { bare, codeOf, loadedBy, meaning } from './engine.ts';
import { REPO_ROOT } from '../../screener-worker/src/version.ts';
import { FrameView, type FrameDesc } from '../../screener-worker/src/intraday.ts';
import { KEEP, bindAll, onFrame, type Bound, type SeriesDef } from './calc.ts';
import type { StockDone } from './calc-thread.ts';
import { bindOwn } from '../../edge-bff/shared/own-bar.ts';
import { ownDefs } from './own.ts';
import { DAY, seriesKey, type Catalog, type FrameInfo } from './keys.ts';
import { lotSteps, openActions, settled } from './page-pnl.ts';
import { DAY_ONLY, PAGES, pageBeside, pageInds, pageSeries } from './pages.ts';
import { pastSeries } from './past.ts';
import { withPast } from './with-past.ts';
import { brokerDaysOf } from './flows.ts';
import { olderDays } from './older.ts';
import type { Docs, RadarDocs } from './publication.ts';
import { LINE_DAYS, lineOf } from '../../edge-bff/screener2/src/line.ts';
import { FORMAT, GROUPS, TableWriter, openStock, readCurrent, stockPath, writeCurrent, type GroupName, type TableFile } from './table.ts';

const HERE = import.meta.dirname, sha = (x: string | Buffer) => crypto.createHash('sha256').update(x).digest('hex');
/** `day`: the indicators that read the day's candles only, with the reason */
/** what the place of each setting's choice means, by indicator: a table is read with the catalog it was made from only where the two agree */
export const settingsOf = (c: Pick<Catalog, 'indicators'>): Record<string, Record<string, string[]>> => Object.fromEntries(c.indicators.map(i => [i.id, Object.fromEntries(i.p.map(p => [p.k, p.o.map(o => JSON.stringify(o.s))]))]));
import { readSeries } from './series-at.ts';
export { readSeries };
export const readCatalog = (): Catalog & { radar: { id: string; lv: [string, string][] }[]; presets: unknown[] } => withPast(JSON.parse(fs.readFileSync(path.join(HERE, '../catalog.json'), 'utf8')));
/** the figures against a stock's own past (past.ts), made from the list of series and the Terminal's registry */
export const readPast = (): SeriesDef[] => { const { series, same } = readSeries(); return pastSeries(readCatalog(), series, same) };
/** the broker days every figure but those reads: the longest asks for the percentile of the current day among the 120 before it (FL57) */
export const BASE_DAYS = 121;
/** a publication as it is with its newest `n` broker days alone */
export function newest(desc: SnapshotDesc, n: number): SnapshotDesc { const w = desc.data.broker_window, D = desc.broker?.dates ?? []; return !w || D.length <= n ? desc : { ...desc, data: { ...desc.data, broker_window: { ...w, first: D[D.length - n], sessions: n } } } }
/** what a kept figure was computed with: the formulas, the list of series and how they are read (engine.ts), and what this file hands them */
export const engineOf = (code = codeOf()): string => sha([code, String(FORMAT), String(BASE_DAYS), ...[newest, contextOf, bindFrames].map(f => bare(String(f)) ?? String(f)), JSON.stringify(readPast().map(d => [d.key, d.past]))].join()).slice(0, 16);
/** what the series are bound against, the same in the job and in every thread */
export const contextOf = (desc: SnapshotDesc): BindContext => ({ capBudgetMs: 1e9, index: materialize(desc, desc.index), withinMax: 130, flow: flowContextOf(desc), brokerClasses: desc.brokerClasses }) as any;

export const infoOf = (f: FrameDesc): FrameInfo => ({ through: f.dates[f.dates.length - 1]?.slice(0, 10) ?? '', per_year: f.bars_per_year ?? NaN, window: f.window_bars });
/** what the Terminal's own indicators of a share (own.ts) were worked out with: a name of theirs alone, so one more of them has nothing else worked out again (engine.ts) */
export function ownEngine(): string { return sha([...[...loadedBy('apps/screener-table/src/own-thread.ts')].sort().map(f => sha(meaning(f, fs.readFileSync(path.join(REPO_ROOT, f), 'utf8')))), JSON.stringify(ownDefs(readCatalog()))].join()).slice(0, 8) }
/** What a stock's own row holds beside the figures, and how other pages' figures are taken from their files: another name makes the table again from the kept figures, without calculating them. It is of every module those are read with and of
    what this file does itself; of eight files named by hand, a change of the others left the old rows in use until the next publication (ERRORS M1675) */
export const ROWS = `7.${sha([...[...new Set(['apps/screener-table/src/pages.ts', 'apps/edge-bff/screener2/src/line.ts'].flatMap(f => [...loadedBy(f)]))].sort().map(f => sha(meaning(f, fs.readFileSync(path.join(REPO_ROOT, f), 'utf8')))), ...[calendarOf, ownFigures, infoOf].map(f => bare(String(f)) ?? String(f)), JSON.stringify(pageInds(readCatalog()))].join()).slice(0, 8)}.${ownEngine()}`;
/** the price series of each shorter timeframe of the catalog that is published, bound to its candles (IHSG's too), the same in the job and in every thread */
export function bindFrames(desc: SnapshotDesc, frames: readonly FrameDesc[], base: string): { tf: string; view: FrameView; bound: Bound[]; refused: Record<string, string> }[] {
  const { series, day } = readSeries(); return readCatalog().timeframes.filter(tf => tf !== DAY).flatMap(tf => { const f = frames.find(x => x.timeframe === tf); if (!f) return []; const view = new FrameView(f, base); return [{ tf, view, ...bindAll(onFrame(series, day, tf, infoOf(f)), { ...contextOf(desc), index: view.index } as BindContext) }] });
}
export interface BuildOptions { dir: string; threads: number; engine?: string; thread?: { url: URL; execArgv: string[] } }
export interface Built { id: string; file: string; /** files that could not be had this time */ left_out: number; seconds: Record<string, number>; series: number; figures: number; bytes: number }
export async function buildTable(docs: Docs, o: BuildOptions): Promise<Built> {
  const engine = o.engine ?? engineOf(), seconds: Record<string, number> = {}; let t0 = performance.now(); const lap = (k: string) => { seconds[k] = Math.round((performance.now() - t0) / 100) / 10; t0 = performance.now() };
  const { series, same, day } = readSeries(), { ref, state } = docs;
  const { desc, stats } = await buildSnapshot({ price: docs.price, actions: docs.actions, mcap: docs.mcap, tradeflow: docs.tradeflow, ref, state, unreadable: docs.unreadable, fileShas: docs.files, engine: { screener_engine: engine, registry: REGISTRY_VERSION, screener_registry: SCREENER_REGISTRY_VERSION }, tailLength: 1, capBudgetMs: 1e9, withinMax: 130, presets: [], barsOnly: true, broker: { days: docs.broker, carry: null, missing: 0 } });
  // the documents are let go before the threads start: they are several times the size of the arrays made from them. None of them has a name of its own here: that kept them, 150 MB, until the round's end (measured 2026-12-28, ERRORS M1580)
  Object.assign(docs, { price: null, actions: null, mcap: null, tradeflow: null, broker: [] });
  const E = desc.data.evaluation_date, frames = await docs.frames(new Set(desc.tickers), E), rows = desc.rows, tickers = rows.map(r => r.ticker), at = new Map(desc.tickers.map((t, j) => [t, j])); if (!rows.length) throw new Error('the publication lists no stock');
  const before = readCurrent(o.dir)?.stocks ?? 0; if (rows.length < .9 * before) throw new Error(`the publication lists ${rows.length} stocks, the table in use ${before}: a part of the market is not taken for all of it`);
  const base = newest(desc, BASE_DAYS), past = readPast(), { bound, refused } = bindAll(series, contextOf(base)), needsPrices = new Set(series.filter(s => s.group === 'tech' || s.group === 'mtf').map(s => s.key)), broken = Object.entries(refused).filter(([k]) => needsPrices.has(k)); if (broken.length) throw new Error(`${broken.length} price series do not bind: ${broken.slice(0, 3).map(x => x.join(': ')).join('; ')}`);
  { const x = bindAll(past, contextOf(desc)); bound.push(...x.bound); Object.assign(refused, x.refused) }
  const own1s = ownDefs(readCatalog()), its = own1s.series.map(bindOwn), of = (g: GroupName) => g === 'own' ? its : bound.filter(b => b.def.group === g), short = bindFrames(desc, frames, engine), groups: GroupName[] = [...GROUPS, ...short.map(x => `tech-${x.tf}` as GroupName)]; for (const x of short) { bound.push(...x.bound); Object.assign(refused, x.refused) }
  lap('read');

  for (const g of [...groups, 'own']) fs.mkdirSync(path.join(o.dir, 'stocks', g), { recursive: true });
  const next = new Int32Array(new SharedArrayBuffer(4)), stocks = tickers.map(t => at.get(t)!), done = new Map<string, StockDone>(); let rss = 0;
  const run = (url: URL, more: object) => Promise.all(Array.from({ length: Math.min(o.threads, stocks.length) }, () => new Promise<void>((ok, no) => {
    const w = new Worker(url, { workerData: { desc, stocks, next, dir: o.dir, ...more }, ...(o.thread ? { execArgv: o.thread.execArgv } : {}) }); let ended = false;
    w.on('message', (m: any) => { if (m.type === 'end') { ended = true; rss = Math.max(rss, m.rss) } else for (const d of m.done as StockDone[]) done.set(`${d.group} ${d.ticker}`, d) }); w.on('error', e => { Atomics.store(next, 0, stocks.length); no(e) }); w.on('exit', c => ended ? ok() : no(new Error(`a calculation thread ended early (code ${c})`)));
  })));
  // the days before the broker rows, for what reads groups of brokers further back (older.ts)
  const first = desc.data.broker_window?.first, earlier = first ? brokerDaysOf(state as never).filter(d => d.date < first) : [], older = earlier.length ? await olderDays(path.join(o.dir, 'flows'), earlier, ref.brokerClasses ?? {}, tickers).catch(e => { log('error', 'OLDER_DAYS_FAILED', errorFields(e, true)); return null }) ?? undefined : null; if (older === undefined) log('warn', 'older_days_not_here', { days: earlier.length }); lap('older');
  const steps = lotSteps(docs.pages as never), waits = undecided(desc.flowBasis, settled(docs.pages as never), openActions(docs.pages as never)); await run(o.thread?.url ?? new URL('./calc-thread.ts', import.meta.url), { series, past, base: engine, frames, steps }); Atomics.store(next, 0, 0); await run(new URL('./own-thread.ts', import.meta.url), { series: own1s.series, base: ownEngine(), steps, older }); groups.push('own');
  const all = [...done.values()], sum = (f: (d: StockDone) => number) => all.reduce((a, d) => a + f(d), 0), per = Object.fromEntries(groups.map(g => { const x = all.filter(d => d.group === g), n = x.filter(d => !d.reused); return [g, { computed: n.length, kept: x.length - n.length, ms_a_stock: n.length ? Math.round(n.reduce((a, d) => a + d.ms, 0) / n.length) : 0 }] })); lap('calculate');

  // a file that could not be had is not held: the next round asks for it again
  const files = { ...docs.files }; for (const u of docs.unreadable) if (u.later) files[u.file] = 'not read'; const id = `${E}-${sha(JSON.stringify([files, engine, ROWS])).slice(0, 12)}`, dir = path.join(o.dir, 'tables', `${id}.tmp`), file = path.join(o.dir, 'tables', id); fs.rmSync(dir, { recursive: true, force: true }); fs.mkdirSync(dir, { recursive: true });
  const T = new TableWriter(path.join(dir, 'table.bin')), widths = (g: GroupName, broker: boolean) => of(g).filter(b => !!b.def.broker === broker).map(b => ({ key: b.def.key, width: b.width })), used: string[] = [];
  const { own, lines } = ownFigures(desc); for (const [k, v] of own) T.put(k, 1, Uint16Array.from(v.keys()), Float32Array.from(v));
  const page = pageSeries(readCatalog(), docs.pages, tickers), beside = pageBeside(readCatalog(), docs.pages, tickers); docs.pages = {}; for (const [k, w, v] of [...page, ...beside.series]) T.put(k, w, Uint16Array.from(v.keys()), Float32Array.from([...v.values()].flat()));
  const covered: Record<string, number> = {};
  for (const g of groups) { const xs = tickers.map(t => done.get(`${g} ${t}`)); covered[g] = xs.filter(Boolean).length; if (!covered[g]) continue; const plain = widths(g, false), broker = widths(g, true), P = plain.reduce((a, b) => a + b.width, 0), B = broker.reduce((a, b) => a + b.width, 0), before = T.figures;
    // two and a half thousand open files at most: one group at a time
    // a stock without a file of this group (a new listing has no intraday candle before its first loader run, ERRORS M1483) is left out of its series
    const files = xs.flatMap((d, i) => { if (!d) return []; const f = stockPath(o.dir, g, d.ticker, d.sig); used.push(f); return [openStock(f, i, P, B)] }); try { T.turn(files, plain, broker) } finally { for (const f of files) fs.closeSync(f.fd) } if (T.figures === before) throw new Error(`the ${g} series hold no figure at all`) }
  const bytes = T.close(), held = readCurrent(o.dir), empty = [...own.map(([k]) => k), ...page.map(([k]) => k).filter(k => !k.includes('@')), ...bound.filter(b => !b.def.broker && covered[b.def.group]).map(b => b.def.key), ...(covered.own ? its.map(b => b.def.key) : [])].filter(k => !T.index[k]);
  // prices: a stock with a bar has a last close; the table is refused when a tenth of the stocks lost their figures
  const full = Math.max(0, ...bound.filter(b => b.def.group === 'tech').map(b => T.index[b.def.key]?.[1] ?? 0)); if (full < .9 * rows.length) throw new Error(`the fullest price series holds ${full} of ${rows.length} stocks`);
  // a stock whose broker data or shorter candles end before the others' (it did not trade, or its file is late): told on its row
  const ends = new Map(short.map(x => [`tech-${x.tf}`, [x.tf, infoOf(x.view.desc).through] as const])), own1 = (t: string) => { const late: Record<string, string> = {}, f = done.get(`flow ${t}`)?.last; if (f && desc.data.flow_through && f < desc.data.flow_through) late.broker = f; for (const [g, [tf, to]] of ends) { const l = done.get(`${g} ${t}`)?.last; if (l && l < to) late[tf] = l } return Object.keys(late).length ? { late } : {} };
  const calendar = calendarOf(desc, rows.map(r => at.get(r.ticker)!), series, t => done.get(`flow ${t}`)?.last ?? null, t => done.get(`own ${t}`)?.last ?? null, own1s.series);
  const table: TableFile = { id, made_at: new Date().toISOString(), tickers, index: T.index, meta: {
    engine, same: { ...same, ...own1s.same }, day: { ...day, ...own1s.day, ...Object.fromEntries(pageInds(readCatalog()).map(i => [i.id, DAY_ONLY])) }, frames: Object.fromEntries(short.map(x => [x.tf, infoOf(x.view.desc)])), published_at: state.finished_at, price: desc.data.price_through, broker: desc.data.flow_through, broker_first: base.data.broker_window?.first ?? null, broker_days: base.data.broker_window?.sessions ?? 0, past_days: desc.data.broker_window?.sessions ?? 0, trade: desc.data.trade_flow_through ?? null, evaluation_date: E,
    ...calendar.meta, ...beside.meta, rows: rows.map((r, k) => ({ ...r, ...lines[k], ...own1(r.ticker), /* a key of its own: its `last` is a day, the row's is the price (ERRORS M1486) */ cal: calendar.rows[k] })), settings: settingsOf(readCatalog()), lot_steps: steps, lots_open: waits, basis: basisSince(waits, base.data.broker_window?.first), lists: desc.stockLists.lists.map(l => ({ kind: l.kind, code: l.code, name: l.name })), brokers: (ref.brokerList ?? []).map(b => ({ code: b.code, name: b.name ?? '', cls: (b as any).cls ?? null })), radar: radarOf(docs.radar, tickers), waiting: refused, unreadable: stats.unusable, empty } };
  fs.writeFileSync(path.join(dir, 'table.json'), JSON.stringify(table)); fs.rmSync(file, { recursive: true, force: true }); fs.renameSync(dir, file);
  writeCurrent(o.dir, { id, files: { ...files, engine, rows: ROWS }, published_at: state.finished_at, bytes, stocks: rows.length });
  // the table before this one: the server that has it open reads on until it opens the new one (the space is given back then)
  for (const d of fs.readdirSync(path.join(o.dir, 'tables'))) if (d !== id) fs.rmSync(path.join(o.dir, 'tables', d), { recursive: true, force: true });
  // the files of figures no table is made from any more
  const keep = new Set(used); for (const g of fs.readdirSync(path.join(o.dir, 'stocks'))) for (const f of fs.readdirSync(path.join(o.dir, 'stocks', g))) { const p = path.join(o.dir, 'stocks', g, f); if (!keep.has(p)) fs.rmSync(p, { force: true }) }
  lap('write');
  log('info', 'table', { id, engine, previous: held?.id ?? null, stocks: rows.length, series: Object.keys(T.index).length, figures: T.figures, mb: Math.round(bytes / 1e6), seconds, groups: per, thread_seconds: Math.round(sum(d => d.ms) / 1000), rss_mb: Math.round(Math.max(rss, process.memoryUsage().rss) / 1e6), waiting: Object.keys(refused).length, empty: empty.length, unreadable: stats.unusable, broker_days: table.meta.broker_days });
  return { id, file, left_out: docs.unreadable.filter(u => u.later).length, seconds, series: Object.keys(T.index).length, figures: T.figures, bytes };
}
/** The corporate actions whose lots are not decided yet, and those the publisher decided nothing of: across them a lot is not one thing. Across a decided one they are counted in the shares of now (lots.ts). A stock's lots may change a few sessions beside its ex date (`basis_step`), so a decision holds for the days around it */
const undecided = (all: Record<string, string[]> | undefined, decided: Record<string, string[]>, open: Record<string, { ex: string }[]> | undefined): Record<string, string[]> => { const near = (x: string, y: string) => Math.abs(Date.parse(x) - Date.parse(y)) <= 10 * 864e5, out: Record<string, string[]> = {}; for (const t of new Set([...Object.keys(all ?? {}), ...Object.keys(open ?? {})])) { const xs = [...new Set([...(all?.[t] ?? []).filter(d => !decided[t]?.some(e => near(d, e))), ...(open?.[t] ?? []).map(x => x.ex)])].sort(); if (xs.length) out[t] = xs } return out };
/** the days a stock's broker lots change their basis, those inside the window every figure reads */
const basisSince = (all: Record<string, string[]> | undefined, first: string | null | undefined): Record<string, string[]> => Object.fromEntries(Object.entries(all ?? {}).flatMap(([t, ds]) => { const x = ds.filter(d => !first || d > first); return x.length ? [[t, x]] : [] }));
/** The days the kept figures are of (screen.ts `dayOf`): the market's, the newest first, and of a stock whose own bars are other days their places among them. A figure of broker or trade data is
    counted back from the stock's last day with such data: `last` says where that is, of the market and of a stock that ends elsewhere. `kinds`: the indicators of the two */
const DAYS = 260, OWN = KEEP + 25;
export function calendarOf(desc: SnapshotDesc, stocks: readonly number[], series: readonly SeriesDef[], flowLast: (ticker: string) => string | null, /** the last day a stock has both the brokers' trades and HAKA/HAKI of */ ownLast: (ticker: string) => string | null = () => null, own1: readonly SeriesDef[] = []): { meta: { days: string[]; last: Record<string, number>; kinds: Record<string, string[]> }; rows: { pos?: number[]; last?: Record<string, number> }[] } {
  const E = desc.data.evaluation_date, m = materialize(desc, desc.index).dates, days = m.slice(0, evaluationBar(m, E) + 1).slice(-DAYS).reverse(), place = new Map(days.map((d, k) => [d, k])), of = (d: string | null | undefined) => d ? days.findIndex(x => x <= d) : -1, trade = desc.trade?.dates.length ? desc.trade : null;
  const last = { flow: of(desc.data.flow_through), trade: of(desc.data.trade_flow_through), own: Math.max(of(desc.data.flow_through), of(desc.data.trade_flow_through)) }, ids = (g: string) => [...new Set(series.filter(s => s.group === g).map(s => s.key.split('.')[0]))], counted = (k: string) => pageInds(readCatalog()).filter(i => PAGES[i.from!].kind === k).map(i => i.id);
  return { meta: { days, last, kinds: { flow: [...ids('flow'), ...counted('flow'), ...new Set(own1.filter(d => d.group === 'flow').map(d => d.key.split('.')[0]))], trade: ids('trade'), market: counted('market'), broker: counted('broker'), /* filters, not indicators: a breakout that held is known by the close, how strong it was by the brokers' day */ own: [...new Set(own1.filter(d => d.group === 'trade').map(d => d.key.split(/[:=]/)[0]))] } }, rows: stocks.map(j => {
    const t = desc.tickers[j], b = materialize(desc, j).dates, own = b.slice(0, evaluationBar(b, E) + 1).slice(-OWN).reverse().map(d => place.get(d) ?? -1), f = of(flowLast(t)), x = of(trade ? tradeDaysOf(trade, j)?.dates.at(-1) : null), z = of(ownLast(t)), mine = { ...(z >= 0 && z !== last.own ? { own: z } : {}), ...(f >= 0 && f !== last.flow ? { flow: f } : {}), ...(x >= 0 && x !== last.trade ? { trade: x } : {}) };
    return { ...(own.length === OWN && own.every((p, k) => p === k) ? {} : { pos: own }), ...(Object.keys(mine).length ? { last: mine } : {}) } }) };
}
/** The figures of a stock's own row (the Screener's: snapshot.ts) and its rank by return, as series of one day; `lines`: the newest closes as a line, and their change in % */
function ownFigures(desc: SnapshotDesc): { own: [string, number[]][]; lines: { line: string; d30: number | null }[] } {
  const E = desc.data.evaluation_date, num = (x: unknown) => typeof x === 'number' && Number.isFinite(x) ? x : NaN, out: [string, number[]][] = ['last', 'chg_1d_pct', 'adv20_idr', 'bars', 'cap'].map(k => [`${k}.n1`, desc.rows.map(r => num((r as any)[k]))]);
  const at = new Map(desc.tickers.map((t, j) => [t, j])), closes = new Map(desc.rows.map(r => { const b = materialize(desc, at.get(r.ticker)!); return [r.ticker, { at: evaluationBar(b.dates, E), close: b.bars.C as ArrayLike<number | null> }] }));
  const lines = desc.rows.map(r => { const { at: k, close } = closes.get(r.ticker)!, xs = Array.from(close).slice(Math.max(0, k - LINE_DAYS), k + 1).filter((x): x is number => typeof x === 'number' && Number.isFinite(x)); return { line: lineOf(xs), d30: xs.length > LINE_DAYS && xs[0] > 0 ? Number(((xs[xs.length - 1] / xs[0] - 1) * 100).toPrecision(6)) : null } });
  const rank = readCatalog().indicators.find(i => i.id === 'return_rank'); rank?.p[0].o.forEach((o, n) => { const { ranks } = returnRankAll(desc.rows, closes, o.s.window as number, E); out.push([seriesKey(rank, { f: 'n1', p: { [rank.p[0].k]: n } }), desc.rows.map(r => num(ranks.get(r.ticker)))]) }); return { own: out, lines };
}
/** One result day of the Radar: a list, a level, a gate → the stocks found (their place in the table) with the result days in a row each has been found, and the near misses, one condition short */
export interface RadarDay { date: string; at: Record<string, Record<string, Record<string, { hit: number[]; run: number[]; near: number[] }>>> }
export function radarOf(r: RadarDocs | null, tickers: readonly string[]): { date: string; days: RadarDay[] } | null {
  if (!r?.boards.length) return null; const at = new Map(tickers.map((t, i) => [t, i])), name = new Map<string, string>(r.meta.filters.filter((f: any) => f.default_variant).map((f: any) => [f.id, f.column]));
  const days = r.boards.map((b): RadarDay => { const out: RadarDay['at'] = {}, R = b.rows, T = b.stocks.ticker, none = () => ({ hit: [], run: [], near: [] }); for (const c of name.values()) out[c] = Object.fromEntries(['loose', 'standard', 'strict'].map(l => [l, { broad: none(), liquid: none() }]));
    for (let i = 0; i < R.filter.length; i++) { const c = name.get(R.filter[i]), j = at.get(T[R.stock[i]]); if (!c || j === undefined) continue; const x = out[c][R.level[i]][R.gate[i]]; if (R.status[i] === 'hit') { x.hit.push(j); x.run.push(R.run_day?.[i] ?? 1) } else if (R.status[i] === 'near') x.near.push(j) }
    return { date: b.date, at: out } });
  return { date: days[0].date, days };
}
