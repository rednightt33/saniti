/* The table against the current Screener's own engine and against the formulas run the plain way, on an invented market. */
import assert from 'node:assert/strict';
import fs from 'node:fs'; import os from 'node:os'; import path from 'node:path'; import zlib from 'node:zlib';
import { after, before, test } from 'node:test';
import '@edge-lab';
import { buildSnapshot, type SnapshotDesc } from '../../screener-worker/src/snapshot.ts';
import type { FrameDesc } from '../../screener-worker/src/intraday.ts';
import { brokerRowsOf } from '../../screener-worker/src/broker.ts';
import { materialize } from '../../screener-worker/src/snapshot.ts';
import { setLogSink } from '../../screener-worker/src/log.ts';
import { BASE_DAYS, bindFrames, buildTable, contextOf, newest, readCatalog, readSeries } from '../src/build.ts';
import { bindAll, barOf, brokerBlock, reader, stockBlock, type StockInput } from '../src/calc.ts';
import { loadConfig } from '../src/config.ts';
import { Publication, type Docs } from '../src/publication.ts';
import { fits, unitOf as unitIn } from '../src/keys.ts';
import { pageInds } from '../src/pages.ts';
import { Screener, unsigned } from '../src/screen.ts';
import { Table } from '../src/table.ts';
import { anyCondition, oldScreener, random, slackOf } from './old.ts';
import { BROKERS, market } from './market.ts';
import { shown, sidesOf } from './pnl.ts';
import { M as Pages } from './sector.ts';
import { envFor, startTerminal } from './terminal.ts';

const lines: any[] = []; setLogSink(l => lines.push(JSON.parse(l)));
const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'screener-table-')), M = market(), catalog = readCatalog(), list = readSeries(); let term: Awaited<ReturnType<typeof startTerminal>>, desc: SnapshotDesc, frames: FrameDesc[], S: Screener;
before(async () => {
  term = await startTerminal(M.files); const pub = new Publication(loadConfig(envFor(term.url, dir)), list.series), docs = await pub.read(await pub.state(), null) as Docs;
  ({ desc } = await buildSnapshot({ price: docs.price, actions: docs.actions, mcap: docs.mcap, tradeflow: docs.tradeflow, ref: docs.ref, state: docs.state, fileShas: docs.files, engine: { screener_engine: 'x', registry: 'x', screener_registry: 'x' }, tailLength: 160, capBudgetMs: 1e9, withinMax: 130, presets: [], barsOnly: true, broker: { days: docs.broker, carry: null, missing: 0 } })); desc = newest(desc, BASE_DAYS); frames = await docs.frames(new Set(desc.tickers), desc.data.evaluation_date);
  const b = await buildTable(docs, { dir, threads: 2 }); S = new Screener(new Table(b.file), catalog);
});
after(async () => { S?.table.close(); await term?.close(); fs.rmSync(dir, { recursive: true, force: true }) });

test('every indicator, filter and setting of the catalog has its series, and every one gives a figure on this market or is known to need more', () => {
  const T = S.table.file, keys = new Set(Object.keys(T.index).map(k => k.split('@')[0])); assert.deepEqual(T.meta.waiting, {}); assert.deepEqual(T.meta.unreadable, []); assert.equal(T.meta.broker_days, 121);
  const named = new Set([...list.series.map(s => s.key), ...Object.keys(list.same)]); let n = 0;
  for (const i of catalog.indicators) if (!(i as any).from && !['last', 'chg_1d_pct', 'adv20_idr', 'bars', 'cap', 'return_rank'].includes(i.id)) for (const f of i.f) { n++; assert.ok([...named].some(k => k === `${i.id}.${f.k}` || k.startsWith(`${i.id}.${f.k}:`) || k.startsWith(`${i.id}.${f.k}=`)), `${i.id} ${f.k}`) }
  assert.ok(n > 150); const none = list.series.filter(s => !keys.has(s.key)).map(s => s.key); assert.ok(none.length < 20, `${none.length} series without any figure: ${none.slice(0, 40)}`);
});
test('one broker with the others summed, and the shared cuts, give what the formulas give on every row', () => {
  const { bound } = bindAll(list.series, contextOf(desc)), plain = bound.filter(b => b.def.group === 'flow' && !b.def.broker), one = bound.filter(b => b.def.broker), w = desc.data.broker_window!; let same = 0;
  const equal = (a: Float32Array, b: Float32Array, what: string) => { assert.equal(a.length, b.length); for (let k = 0; k < a.length; k++) { const x = a[k], y = b[k]; assert.ok(Object.is(x, y) || Math.abs(x - y) <= 1e-6 * Math.max(1, Math.abs(x), Math.abs(y)), `${what} at ${k}: ${x} and ${y}`); same++ } };
  for (const j of [1, 4]) { const b = materialize(desc, j), R = brokerRowsOf(desc.broker, j, w.first, w.last) as any, s: StockInput = { bars: b, rows: () => R, flow: { first: w.first, last: w.last, classification: desc.brokerClasses ?? {} } as any }, days = new Set<string>(); for (let i = 0; i < R.rows; i++) days.add(R.dates[R.D[i]]); const at = barOf(b.dates, desc.data.evaluation_date, days);
    equal(stockBlock(plain, s, at), stockBlock(plain, s, at, false), desc.tickers[j]); for (const br of ['', 'AK', 'YP']) equal(brokerBlock(one, s, R, br, at), brokerBlock(one, s, R, br, at, true), `${desc.tickers[j]} ${br}`) }
  assert.ok(same > 50_000);
});
/** whether the two sides of a line stood within a hair of each other, and not on it, on a day the condition looks at: the current Screener reads
    the last digit of its arithmetic as above, below or a crossing there, the table reads equal (calc.ts even) */
function hair(c: any, ticker: string): boolean {
  const q = S.ask({ conds: [c] }).conds[0], i = catalog.indicators.find(x => x.id === c.i)!, f = i.f.find(x => x.k === c.f)!; if (f.kind !== 'line') return false;
  const key = (S as any).key(q, i, f) as string, j = desc.tickers.indexOf(ticker), short = bindFrames(desc, frames, 'x').find(x => x.tf === q.tf), b = (short?.bound ?? bindAll(list.series, contextOf(desc)).bound).find(x => x.def.key === key)!, bars = short ? short.view.view(ticker)! : materialize(desc, j);
  const { full } = reader({ bars, rows: () => undefined, flow: { first: null, last: null, classification: {} } } as any, () => undefined), at = barOf(bars.dates, desc.data.evaluation_date), v = (s: any, k: number) => 'v' in s ? s.v : full(s.r)[k] as number;
  return [b.above!, b.below!].some(([x, y]) => Array.from({ length: q.n + 1 }, (_, d) => at - d).some(k => { const a = v(x, k), z = v(y, k); return a !== z && Math.abs(a - z) <= 1e-9 * Math.max(Math.abs(a), Math.abs(z)) }));
}
test('600 conditions drawn from the whole catalog pass the same stocks as the current Screener', () => {
  const old = oldScreener(desc, frames, list, catalog), rnd = random(Number(process.env.SEED ?? 20261225)), codes = BROKERS.map(b => b[0]), figures = (c: any) => catalog.indicators.find(i => i.id === c.i)!.f.find(f => f.k === c.f)!.kind === 'number' && c.op[0] !== 'x', unitOf = (c: any) => { const i = catalog.indicators.find(x => x.id === c.i)!, u = unitIn(i, i.f.find(f => f.k === c.f)!, c.p); return u === 'Rp T' ? 1e12 : u === 'Rp B' ? 1e9 : u === 'Rp M' ? 1e6 : 1 }, figure = (c: any) => [...S.column(c).v].filter(Number.isFinite); let hits = 0, deep = 0, short = 0; const wrong: string[] = [];
  for (let k = 0; k < Number(process.env.DRAWS ?? 600); k++) { const c = anyCondition(rnd, catalog, codes, figure, id => !(catalog.indicators.find(i => i.id === id) as any).from, S.table.file.meta), col = S.column(c), got = M.stocks.filter((_, i) => col.ok[i]); hits += got.length; short += +(c.tf !== 'daily'); let want: ReturnType<typeof old>;
    // the current Screener refuses a window its operator makes longer than the data it holds; the table has the figure of each day that has one
    try { want = old(c) } catch (e) { if ((e as any).code !== 'LIMIT_EXCEEDED') throw e; deep++; continue }
    // a figure on the limit itself, equal to six digits: which side it falls is the last digit of the arithmetic
    const slack = slackOf(x => S.column(x), c, col.v), edge = (t: string) => { const q = S.table.at.get(t)!; return c.v !== null && [c.v, c.v2 ?? c.v].some(a => Math.abs(col.v[q] - a) <= slack(q)) }, other = M.stocks.filter(t => got.includes(t) !== want.has(t) && !edge(t) && !hair(c, t));
    if (other.length) wrong.push(`${JSON.stringify(c)}: ${got} against ${[...want.keys()]}`); else for (const t of got) if (want.get(t) && want.get(t)!.ago !== null && col.ago[S.table.at.get(t)!] !== want.get(t)!.ago && !hair(c, t)) wrong.push(`${JSON.stringify(c)} ${t}: ${col.ago[S.table.at.get(t)!]} days ago against ${want.get(t)!.ago}`); else { const w = want.get(t)?.v, q = S.table.at.get(t)!, x = col.v[q]; if (w !== undefined && w !== null && figures(c) && Math.abs(x - w / unitOf(c)) > slack(q)) wrong.push(`${JSON.stringify(c)} ${t}: ${x} against ${w}`) } }
  assert.deepEqual(wrong, []); assert.ok(hits > 500 && deep < 30 && short > 150, `${hits} hits, ${deep} refused by the current Screener, ${short} on a shorter timeframe`);
});
test('the Broker P&L page\'s figures are in the table by its files, of their one day; files of another day than the broker data, or not to be read, leave them waiting and nothing else', async () => {
  const mine = pageInds(catalog, 'broker_pnl'), ask = (c: any, X = S) => X.ask({ conds: [{ id: 'a', f: 'n1', op: 'gt', v: 0, ...c }] }), one = { i: 'pnl_held', p: { who: 3 }, br: 'YP' }, sides = sidesOf(JSON.parse(zlib.gunzipSync(M.files.shown!.broker_pnl.files['broker_pnl-sides-3m']).toString())), v = S.column(ask(one).conds[0]).v;
  M.stocks.forEach((t, k) => { const x = shown(sides.get(t) ?? [], { t, last: 200 + 50 * k, tv: 1, corr: NaN }, { broker: 'YP' }); assert.ok(x.hInv ? Math.abs(v[k] - Math.fround(x.gDist * 100)) < 1e-4 : Number.isNaN(v[k]), `${t}: ${v[k]} against ${x.gDist * 100}`) });
  // of the four things a broker can do most in a stock one is on, where it traded there
  const styles = ['dipadd', 'dipsell', 'rallyadd', 'rallysell'].map(pick => S.column(S.ask({ conds: [{ id: 'a', i: 'pnl_style', f: 's1', op: 'in', n: 1, pick, br: 'YP' }] }).conds[0]).ok); M.stocks.forEach((t, k) => assert.equal(styles.reduce((a, x) => a + x[k], 0), +(sides.get(t) ?? []).some(x => x.key.startsWith('YP') && x.buyL + x.sellL > 0), t));
  const says = (c: any, re: RegExp) => assert.throws(() => ask({ ...one, ...c }), (x: any) => re.test(x.message)); says({ tf: '1h' }, /day's candles only/); says({ sh: 5 }, /read as a value only/); says({ op: 'xu' }, /greater than/); says({ ref: { t: 'T000', d: 2 } }, /kept for the newest day only/); says({ br: '' }, /reads one broker/);
  assert.throws(() => S.days('T000', ask(one)), /kept for the newest day only/); assert.equal(S.dayOf(0, { i: 'pnl_held', tf: 'daily' }, 0), M.days.at(-1)); assert.ok(S.has('pnl_held') && S.has('I13'));
  const early = await startTerminal({ ...M.files, shown: { broker_pnl: { ...M.files.shown!.broker_pnl, day: M.days.at(-2)! }, sector: M.files.shown!.sector, leaderboard: M.files.shown!.leaderboard } }), tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'screener-pnl-')); try { const pub = new Publication(loadConfig(envFor(early.url, tmp)), list.series), names = Object.keys((await pub.read(await pub.state(), null))!.files); assert.ok(names.includes('radar-meta') && names.includes('sector-series') && !names.some(n => n.startsWith('broker_pnl'))) } finally { await early.close(); fs.rmSync(tmp, { recursive: true, force: true }) }
  { const files = { ...M.files, shown: undefined }, what = 'not there', at = fs.mkdtempSync(path.join(os.tmpdir(), 'screener-pnl-')), from = await startTerminal(files); for (const f of fs.readdirSync(path.join(dir, 'stocks'))) fs.cpSync(path.join(dir, 'stocks', f), path.join(at, 'stocks', f), { recursive: true });
    try { const pub = new Publication(loadConfig(envFor(from.url, at)), list.series), docs = await pub.read(await pub.state(), null) as Docs, b = await buildTable(docs, { dir: at, threads: 2 }), X = new Screener(new Table(b.file), catalog);
      try { assert.ok(!Object.keys(docs.files).some(n => /^(broker_pnl|sector|leaderboard)/.test(n)), what); for (const i of pageInds(catalog)) assert.ok(!X.has(i.id), `${what}: ${i.id}`); assert.ok(X.has('I13') && X.has('FL11')); assert.ok(X.column(ask(one, X).conds[0]).v.every(Number.isNaN)); assert.ok((X.meta(false).waiting as string[]).includes('pnl_sides.n1:0:1')) } finally { X.table.close() }
    } finally { await from.close(); fs.rmSync(at, { recursive: true, force: true }) }
  }
});
test('a sector\'s figure is that of each of its stocks, with its last days: it changes, crosses and is found on a day, as a price is; the day is the market\'s', () => {
  const D = Pages.makeData(...(['sector-meta', 'sector-series', Object.keys(M.files.shown!.sector.files).find(n => n.includes('-day-'))!].map(n => JSON.parse(zlib.gunzipSync(M.files.shown!.sector.files[n]).toString())) as [any, any, any])), one = (c: any) => S.column(S.ask({ conds: [{ id: 'a', f: 'n1', op: 'gt', v: 0, ...c }] }).conds[0]), of = new Map(D.rows.map(r => [r.t, r])), vs = (n: string, i: number) => Pages.ret(D.sec(n), i, 5)! - Pages.ret(D.IH, i, 5)!, week = { group: 0, period: 0 }, near = (a: number, b: number) => Math.abs(a - b) < 1e-4;
  M.stocks.forEach((t, k) => { const n = of.get(t)!.sec, x = one({ i: 'sec_gain', p: week }).v[k], ch = one({ i: 'sec_gain', p: week, sh: 5 }).v[k]; if (!D.names.includes(n)) return assert.ok(Number.isNaN(x) && Number.isNaN(ch), t); assert.ok(near(x, vs(n, D.E)) && near(ch, vs(n, D.E) - vs(n, D.E - 5)), t);
    const xu = one({ i: 'sec_gain', p: week, op: 'xu', n: 20 }), d = Array.from({ length: 20 }, (_, d) => d).find(d => vs(n, D.E - d) > 0 && vs(n, D.E - d - 1) <= 0); assert.equal(xu.ago[k], d ?? -1, t) });
  const got = S.days('T000', S.ask({ conds: [{ id: 'a', i: 'sec_gain', f: 'n1', op: 'gt', v: 0, p: week }] })), want = Array.from({ length: 21 }, (_, d) => d).filter(d => vs(of.get('T000')!.sec, D.E - d) > 0).map(d => D.dates[D.E - d]); assert.deepEqual(got.days.map(x => x.day), want); assert.equal(S.dayOf(0, { i: 'sec_gain', tf: 'daily' }, 3), D.dates[D.E - 3]);
  // of the four quadrants a sector stands in one
  M.stocks.forEach((t, k) => assert.equal(Pages.QUADS.filter(pick => S.column(S.ask({ conds: [{ id: 'a', i: 'sec_map', f: 's1', op: 'in', n: 1, pick }] }).conds[0]).ok[k]).length, +D.names.includes(of.get(t)!.sec), t));
  assert.throws(() => S.ask({ conds: [{ id: 'a', i: 'vs_sector', f: 'n1', op: 'gt', v: 0, sh: 5 }] }), /read as a value only/); assert.equal((S.table.file.meta as any).kinds.market.length, pageInds(catalog, 'sector').length);
});
test('a condition reads the timeframe it names: the figures of its own candles, and only where they exist', () => {
  const M = S.table.file.meta, ema = (tf?: string, over: any = {}) => S.ask({ conds: [{ id: 'a', i: 'I02', f: 'n1', op: 'gt', v: 0, p: { period: 6 }, ...(tf ? { tf } : {}), ...over }] }).conds[0], v = (tf?: string) => S.column(ema(tf)).v; assert.deepEqual(Object.keys(M.frames), ['4h', '1h', '15m']); assert.equal(ema().tf, 'daily');
  const by = new Map(['daily', '4h', '1h', '15m'].map(tf => [tf, v(tf)])); for (const [tf, x] of by) { assert.ok(x.some(Number.isFinite), tf); for (const [other, y] of by) if (tf !== other) assert.notDeepEqual([...x], [...y], `${tf} ${other}`) }
  // the last candle of the day closes at the day's close, so the exact average is worked out here from the published candles
  const f = frames.find(x => x.timeframe === '15m')!, q = f.tickers.indexOf(S.table.file.tickers[0]), C = [...f.C.subarray(f.offsets[q], f.offsets[q + 1])]; let e = C.slice(0, 50).reduce((a, b) => a + b, 0) / 50; for (const c of C.slice(50)) e += (c - e) * 2 / 51; assert.ok(Math.abs(by.get('15m')![0] - (C.at(-1)! / e - 1) * 100) < 1e-3, `${by.get('15m')![0]} against ${(C.at(-1)! / e - 1) * 100}`);
  const says = (c: any, re: RegExp) => assert.throws(() => S.ask({ conds: [{ id: 'a', ...c }] }), (x: any) => re.test(x.message)); says({ i: 'FL11', f: 'n1', op: 'gt', v: 0, tf: '1h' }, /day's candles only/); says({ i: 'last', f: 'n1', op: 'gt', v: 0, tf: '15m' }, /day's candles only/); says({ i: 'I02', f: 'n1', op: 'gt', v: 0, tf: '5m' }, /Send one of "daily", "4h", "1h", "15m"/);
  for (const [tf, x] of Object.entries(M.frames) as [string, any][]) for (const [k, o] of catalog.indicators.find(i => i.id === 'I43')!.p[0].o.entries()) { const key = `I43.n1:${k}^${tf}`; assert.equal(key in S.table.file.index, fits(o.s, x), key); if (!fits(o.s, x)) says({ i: 'I43', f: 'n1', op: 'gt', v: 0, p: { [catalog.indicators.find(i => i.id === 'I43')!.p[0].k]: k }, tf }, /longer than the .* candles/) }
});
test('a new listing, traded for three days and without an intraday candle yet, is in the table by its day; the others keep their figures of every timeframe', async () => {
  const at = fs.mkdtempSync(path.join(os.tmpdir(), 'screener-fresh-')), N = market({ stocks: 3, brokerDays: 40, fresh: 3 }), from = await startTerminal(N.files);
  try {
    const pub = new Publication(loadConfig(envFor(from.url, at)), list.series), b = await buildTable(await pub.read(await pub.state(), null) as Docs, { dir: at, threads: 2 }), X = new Screener(new Table(b.file), catalog), T = X.table.file.tickers, k = T.indexOf(N.stocks.at(-1)!);
    try {
      assert.equal(T.length, 3); const v = (i: string, tf?: string) => X.column(X.ask({ conds: [{ id: 'a', i, f: 'n1', op: 'gt', v: 0, p: { period: 0 }, ...(tf ? { tf } : {}) }] }).conds[0]).v;
      for (const tf of ['15m', '1h', '4h']) { const x = v('I02', tf); assert.ok(Number.isNaN(x[k]), tf); assert.ok(T.every((_, j) => j === k || Number.isFinite(x[j])), tf) }
      const last = X.column(X.ask({ conds: [{ id: 'a', i: 'last', f: 'n1', op: 'gt', v: 0 }] }).conds[0]).v; assert.ok(k >= 0 && Number.isFinite(last[k]), 'its day is there');
    } finally { X.table.close() }
  } finally { await from.close(); fs.rmSync(at, { recursive: true, force: true }) }
});
test('the Radar, the lists and the notes come from their files', () => {
  /* a share of a whole is told as one, a percent that can be below nothing is not (ERRORS M1962): from the figures of all stocks, and of six nobody can tell */
  const some = (n: number, x: number) => Float64Array.from({ length: n }, (_, k) => k ? k : x); assert.deepEqual([unsigned(some(30, 0)), unsigned(some(30, -.1)), unsigned(some(30, NaN)), unsigned(some(20, NaN)), unsigned(some(6, 0))], [true, false, true, false, false]);
  const m = S.meta(false) as any; assert.equal(m.radar.S1.Standard, 3); assert.equal((S.meta(true) as any).radar.S1.Standard, 1); assert.equal(m.radar.S6D.Standard, 3); assert.equal(m.radar.S2.Loose, 0); assert.deepEqual(m.idx, [['LQ45', 3]]); assert.equal(m.brokers.length, BROKERS.length); assert.equal(m.broker, M.days.at(-1)); assert.equal(m.broker_from, M.days.at(-121));
  const a = S.ask({ conds: [], uni: { radar: { S1: 'Standard' }, idx: ['LQ45'] } }), r = S.screen(a); assert.deepEqual(r.rows.map(x => x.t), ['T000', 'T002']); assert.match(S.why('T001', S.ask({ conds: [] }))!.note, /Price break|Broker lots before/);
});

test('every choice of a setting asks something of its own, and a unit chosen is the main figure\'s only', () => {
  const same: string[] = []; for (const i of catalog.indicators) for (const p of i.p) if (new Set(p.o.map(o => JSON.stringify([o.s, o.b ?? 0]))).size < p.o.length) same.push(`${i.id} ${p.l}`); assert.deepEqual(same, []);
  const i = catalog.indicators.find(x => x.id === 'FL23')!, [position, adding] = i.f; assert.deepEqual([0, 1, 2].map(who => [unitIn(i, position, { who, window: 0 }), unitIn(i, adding, { who, window: 0 })]), [['%', 'brokers'], ['Rp B', 'brokers'], ['Rp B', 'brokers']]);
});
