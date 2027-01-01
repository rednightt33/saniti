/* The Terminal's own indicators of a share in the Screener (src/own.ts, apps/edge-bff/shared/own-bar.ts; EXEC UD1105): what the catalog says of them is what the Terminal's list and its alerts have, a figure of the table is the Terminal's function on that
   stock's days, and one that cannot be known yet is none. */
import { brokerPnl, lotSteps } from '../src/page-pnl.ts';
import assert from 'node:assert/strict'; import fs from 'node:fs'; import os from 'node:os'; import path from 'node:path'; import { after, before, test } from 'node:test';
import '@edge-lab';
import { overChart, type ChartData, type DaysRead } from '../../edge-bff/ai_screener/src/over-days.ts';
import { OF, knownFrom, ownNeed, ownRef, ownValues, type OwnRef } from '../../edge-bff/shared/own-bar.ts';
import { brokerColumns } from '../../edge-bff/backtest/src/core/datafile.ts';
import { tickerCalc, type TickerBars } from '../../edge-bff/screener/src/core/metrics.ts';
import { ALERT_OUTPUTS } from '../../edge-bff/terminal/src/app/lab/deriv/alertOutputs.ts';
import { flowRows } from '../../edge-bff/terminal/src/calc/flow.ts';
import { setLogSink } from '../../screener-worker/src/log.ts';
import { buildTable, readCatalog, readSeries } from '../src/build.ts';
import { bindAll } from '../../edge-bff/shared/own-bar.ts';
import { loadConfig } from '../src/config.ts';
import { WITHIN, seriesKey } from '../src/keys.ts';
import { nameOf } from '../src/marks.ts';
import { heardIn } from '../src/heard.ts';
import { readOf } from '../src/on-chart.ts';
import { FROM, listed, ownDefs, ownInds, startOf } from '../src/own.ts';
import { Publication, type Docs } from '../src/publication.ts';
import { Screener } from '../src/screen.ts';
import { tellWords } from '../src/words.ts';
import { allSeries } from '../src/series-at.ts';
import { Table } from '../src/table.ts';
import { withPatterns } from '../src/patterns.ts';
import { BROKERS, market } from './market.ts';
import { envFor, startTerminal } from './terminal.ts';

setLogSink(() => undefined); const cat = readCatalog(), D = ownDefs(cat as never), M = market({ stocks: 6, bars: 400, brokerDays: 160, tradeDays: 160, fresh: 90 }), dir = fs.mkdtempSync(path.join(os.tmpdir(), 'screener-own-')), thin = M.stocks.at(-1)!; let term: Awaited<ReturnType<typeof startTerminal>>, S: Screener;
before(async () => { term = await startTerminal(M.files); const pub = new Publication(loadConfig(envFor(term.url, dir)), readSeries().series), b = await buildTable(await pub.read(await pub.state(), null) as Docs, { dir, threads: 2 }); S = new Screener(new Table(b.file), withPatterns(cat as never) as never) });
after(async () => { S?.table.close(); await term?.close(); fs.rmSync(dir, { recursive: true, force: true }) });

/** a stock's days as the Terminal's page has them, up to one of them; the figures are read by the Terminal's functions here, not off the table */
const COLS = ['d', 'b', 'i', 'm', 'bv', 'sv', 'bl', 'sl', 'bf', 'sf'], CLASS = Object.fromEntries(BROKERS.map(b => [b[0], b[3]])) as Record<string, string>;
function days(t: string, end = Infinity, /** the lots before a day, times so much; and without HAKA/HAKI */ other?: { ex: string; factor: number }) {
  const P = M.prices[t].slice(0, end), last = P.at(-1)![0] as string, own = M.own(t), rows = own.rows.filter(r => r.d <= last && r.d >= P[0][0]).map(r => other && r.d < other.ex ? { ...r, bl: r.bl * other.factor, sl: r.sl * other.factor } : r), trade = own.trade.filter(r => r.d <= last), f = brokerColumns([{ schema_version: 1, dataset: 'broker', ticker: t, columns: COLS, ...Object.fromEntries(COLS.map(k => [k, rows.map(r => r[k])])) }] as never), T = P.map(r => r[0] as string), col = (k: number) => Float64Array.from(P, r => r[k] as number);
  return tickerCalc({ ticker: t, dates: T, bars: { T, O: col(1), H: col(2), L: col(3), C: col(4), V: col(5) }, flow: { first: rows[0]?.d ?? null, last: rows.at(-1)?.d ?? null, rows: () => f, classification: CLASS, ...(other ? {} : { trade: () => ({ dates: trade.map(r => r.d), ...Object.fromEntries(['bv', 'sv', 'bl', 'sl', 'bf', 'sf'].map(k => [k, trade.map(r => r[k])])) }) }) } } as unknown as TickerBars);
}
const value = (key: string, t: string): number[] | null => { const at = S.table.file.tickers.indexOf(t), w = S.table.width(key); if (!w) return null; const c = S.table.read(key, w)! as any, m = Array.from(c.t as Uint16Array).indexOf(at); return m < 0 ? null : Array.from({ length: w }, (_, k) => c.v[k * c.n + m]) };

test('an entry of the catalog says of the Terminal\'s indicator what its list and its alerts have: the id, the settings and their choices, the readings', () => {
  const its = ownInds(cat as never), bad: string[] = []; assert.deepEqual(new Set(its.map(i => i.id)), new Set(listed.keys()), 'every indicator of the list, and no other'); assert.deepEqual(new Set(Object.keys(OF)), new Set(listed.keys()), 'shared/own-bar.ts OF');
  for (const i of its) { const L = listed.get(i.id)!, P = new Map((L.params as any[]).map(q => [q.key, q])), start = startOf(i.id); if (i.n !== String(L.name).replace(/^.* · /, '')) bad.push(`${i.id} is ${L.name} there, not ${i.n}`);
    for (const q of i.p) { const usual = q.o[q.d].s as Record<string, unknown>; for (const [k, v] of Object.entries(usual)) if (JSON.stringify(start[k]) !== JSON.stringify(v)) bad.push(`${i.id}.${q.k} starts with ${k} ${v}, the Terminal with ${start[k]}`);
      for (const o of q.o) for (const [k, v] of Object.entries(o.s as Record<string, unknown>)) { const p = P.get(k); if (!p) bad.push(`${i.id}.${q.k}: no setting ${k}`); else if (p.drawn) bad.push(`${i.id}.${q.k}: ${k} is how it is drawn`); else if (p.options && ![v].flat().every(one => p.options.some((x: any) => (Array.isArray(x) ? x[0] : x) === one)) || typeof v === 'number' && (v < (p.min ?? -Infinity) || v > (p.max ?? Infinity))) bad.push(`${i.id}.${q.k}: ${k} cannot be ${v}`) } }
    for (const f of i.f as any[]) for (const r of [f.o.read, f.o.now, f.o.on].filter(Boolean)) for (const p of f.pick ? f.pick.map((x: any) => x.v) : ['']) { const name = r.replace('*', p), x = ALERT_OUTPUTS[i.id]?.find(o => o.k === name), kind = f.o.read ? undefined : f.o.now === r ? 'state' : 'event'; if (!x && !f.o.read) bad.push(`${i.id}.${f.k}: the alerts have no reading ${name}`); if (x && kind && x.kind !== kind) bad.push(`${i.id}.${f.k}: ${name} is a ${x.kind}`); if (!!f.o.price !== !!(x && !(x as any).day)) bad.push(`${i.id}.${f.k}: the alerts read ${name} ${x && !(x as any).day ? 'at the close, from the prices alone' : 'with the day\'s files'}`) } }
  assert.deepEqual(bad, []); assert.equal(D.series.length, 77); assert.deepEqual(D.same, {}, 'two choices that are one figure'); assert.ok(D.series.every(d => (cat.indicators as any[]).find(i => i.id === ownRef(d)!.metric)?.from === FROM));
});
test('every filter of the catalog reads every setting its indicator has there: a choice that changes nothing would be told beside a figure it has no part in', () => {
  const A = allSeries(), known = new Set(A.series.map(s => s.key)), bad: string[] = []; for (const i of cat.indicators as any[]) for (const f of i.f) for (const q of i.p) { if (q.o.length < 2) continue; const all = i.p.reduce((xs: any[], r: any) => xs.flatMap(x => r.o.map((_: unknown, n: number) => ({ ...x, [r.k]: n }))), [{}]).slice(0, 4000), by = new Map<string, Set<string>>(); let there = true;
    for (const p of all) { const k = seriesKey(i, { f: f.k, p, ...(f.pick ? { pick: f.pick[0].v } : {}) } as never), own = A.same[k] ?? k; there &&= known.has(own); const rest = JSON.stringify({ ...p, [q.k]: 0 }); (by.get(rest) ?? by.set(rest, new Set()).get(rest)!).add(own) } if (there && [...by.values()].every(s => s.size === 1)) bad.push(`${i.id}.${f.k} has no use for ${q.k}`) }
  assert.deepEqual(bad, []);
});
test('a figure of the table is the Terminal\'s on that stock\'s newest day, for every filter and choice; one of a stock with too few days is none, and its price readings are there; an event found on the days that are known is told, "none" only where all of them are (UD1146)', () => {
  let seen = 0, hits = 0, held = 0, told = 0; const none = new Set<string>(); for (const t of M.stocks) { const T = days(t), both = new Set(M.own(t).trade.map(r => r.d)), full = (T.dates as string[]).findLastIndex(d => both.has(d) && M.days.includes(d)), last = T.dates.length - 1;
    for (const d of D.series) { const r = ownRef(d)!, at = r.price ? last : full, v = ownValues(r, T), got = value(d.key, t); const from = knownFrom(r, T), some = !r.price && d.kind !== 'num' && from > at - WITHIN + 1; if (!r.price && from > at) { assert.equal(got?.every(Number.isNaN) ?? true, true, `${d.key} of ${t} is told of ${at + 1} days`); if (!r.fixed) none.add(t); continue } if (d.kind === 'num') { const x = v[at]; if (x === null) { assert.ok(!got || Number.isNaN(got[0]), `${d.key} ${t}`); continue } assert.ok(Math.abs(got![0] - x) <= 1e-6 * Math.max(1, Math.abs(x)), `${d.key} ${t}: ${got![0]}, not ${x}`); seen++; hits += +(x !== 0); continue }
      let ago = -1; for (let k = 0; k < WITHIN && ago < 0; k++) if (v[at - k] === 1) ago = k; if (some) ago < 0 ? held++ : told++; assert.equal(got ? got[1] : NaN, some && ago < 0 ? NaN : ago, `${d.key} ${t}`); if (d.now) { const now = ownValues(d.now as unknown as OwnRef, T); let a = -1; for (let k = 0; k < WITHIN && a < 0; k++) if (now[at - k] === 1) a = k; assert.equal(got ? got[0] : NaN, some && a < 0 ? NaN : a, `${d.key} ${t} now`) } seen++; hits += +(ago >= 0) } }
  assert.deepEqual([...none], [thin]); assert.ok(held > 0 && told > 0, `${held} held back, ${told} told`); assert.ok(seen > 250, String(seen)); assert.ok(hits > 30, `${hits} of ${seen} say something`); assert.ok(value(D.series.find(d => ownRef(d)!.reading === 'held_up')!.key, thin), 'a breakout that held is of its prices');
});
test('nothing is known before its day: every reading of the last days is the same with the days after it cut off, and with the days before what it looks back over', () => {
  const t = M.stocks[0], T = days(t), N = T.dates.length; for (const back of [3, 11]) { const cut = days(t, N - back); for (const d of D.series) { const r = ownRef(d)!, a = ownValues(r, T), b = ownValues(r, cut); assert.deepEqual(b.slice(-5), a.slice(N - back - 5, N - back), `${d.key}, ${back} days before`) } }
  for (const d of D.series) { const r = ownRef(d)!, from = knownFrom(r, T); if (r.price) { assert.equal(from, 0); continue } assert.ok(ownNeed(r) >= Number(r.params.days ?? r.params.usual_len) && (from < N - 20 || !!r.fixed) && ownValues(r, T).slice(0, from).every(x => x === null), d.key) }
  /* the band of an absorption stands from its own first day, later than the absorptions it is made of; a stock without twenty of them has no band and no figure */
  let stood = 0, never = 0; for (const u of M.stocks) for (const d of D.series.filter(x => ownRef(x)!.fixed)) { const r = ownRef(d)!, X = days(u), raw = (k: string) => ownValues({ ...r, reading: k, price: 1 /* the function has none of prices alone: every day as it comes, nothing held back */ }, X), up = raw('up').findIndex(x => x !== null), from = knownFrom(r, X); assert.equal(from, up < 0 ? Infinity : up, `${d.key} of ${u}`); if (up < 0) { never++; continue } stood++; assert.equal(raw('took').slice(0, up + 1).filter(x => x !== null).length, 20) } assert.ok(stood && never, `${stood} ${never}`)
});
test('the lots stand in the shares of the published prices, as on the chart; and what reads no HAKA/HAKI has its figure without that file (ERRORS M1964, M1968)', async () => {
  const pub = new Publication(loadConfig(envFor(term.url, dir)), readSeries().series), docs = await pub.read(await pub.state(), null) as any, at = fs.mkdtempSync(path.join(os.tmpdir(), 'own-basis-')), ex = M.days.at(-9)!, factor = .95, basis = { columns: ['t', 'ex', 'type', 'factor', 'status', 'decided'], rows: [...M.stocks.map(t => [t, ex, 'RIGHTS_ISSUE', factor, 'terms', null]), [M.stocks[0], ex, 'BONUS_SHARE', .5, 'pending', null], [M.stocks[0], ex, 'STOCK_SPLIT', 1, 'same', null]] };
  docs.pages = { ...docs.pages, broker_pnl: { ...docs.pages?.broker_pnl, 'broker_pnl-meta': brokerPnl.read('broker_pnl-meta', { basis } as never) } }; assert.deepEqual(lotSteps(docs.pages)[M.stocks[0]], [{ ex, factor }], 'what is decided, and no more'); delete docs.tradeflow; const b = await buildTable(docs, { dir: at, threads: 2 }), X = new Table(b.file); let same = 0, moved = 0;
  try { for (const t of M.stocks) { const T = days(t, Infinity, { ex, factor }), k = X.file.tickers.indexOf(t), got = (key: string) => { const w = X.width(key), c = w ? X.read(key, w) as any : null, m = c ? Array.from(c.t as Uint16Array).indexOf(k) : -1; return m < 0 ? NaN : c.v[m] as number }, traded = new Set(M.own(t).rows.map(r => r.d)), day = (T.dates as string[]).findLastIndex(d => traded.has(d) && M.days.includes(d));
      for (const d of D.series) { const r = ownRef(d)!, v = got(d.key); if (r.metric !== 'FL904') { if (!r.price) assert.ok(Number.isNaN(v), `${d.key} of ${t} is told without HAKA/HAKI`); continue } const x = ownValues(r, T)[day]; if (x === null) { assert.ok(Number.isNaN(v)); continue } assert.equal(v, Math.fround(x), `${d.key} ${t}`); same++; moved += +(Math.fround(value(d.key, t)![0]) !== v) } } }
  finally { X.close(); fs.rmSync(at, { recursive: true, force: true }) } assert.ok(same > 20 && moved > 5, `${same} the same, ${moved} another than with the lots as traded`);
});
test('the chart\'s own reading of the days, in the browser, is this one; and a day of the chat, of a table and of the calculator goes through the same door', () => {
  let days2 = 0; for (const t of M.stocks.slice(0, 4)) { const T = days(t), P = M.prices[t], own = M.own(t), col = (k: number) => Float64Array.from(P, r => r[k] as number), chart: ChartData = { dates: P.map(r => r[0] as string), o: col(1), h: col(2), l: col(3), c: col(4), v: col(5), rows: flowRows(own.rows as never, P.length, d => P.findIndex(r => r[0] === d)) as never, trade: own.trade as never };
  for (const [i, f, p, pick] of [['FL902', 's2', { level: 0 }, 'up'], ['FL902', 's1', { level: 0 }, 'dn'], ['FL903', 's1', { window: 0 }, ''], ['FL901', 's1', {}, '']] as const) { const a = S.ask({ conds: [{ id: 'a', i, f, op: 'in', v: null, v2: null, n: 1, p, sh: 0, br: '', two: 0, pick, tf: 'daily' }], uni: { only: [t] }, lone: 1 } as never), read = readOf(S, a, 'daily')!, x = overChart(read as DaysRead, chart)!, d = D.series.find(y => y.key === (D.same[S.keyOf(a.conds[0])] ?? S.keyOf(a.conds[0])))!, v = ownValues(ownRef(d)!, T); assert.deepEqual(x.on.map(y => y.k), v.flatMap((y, k) => y === 1 && k >= x.from ? [k] : []), `${i}.${f} ${t}`); days2 += x.on.length } }
  assert.ok(days2 > 5, String(days2)); const mixed = [readSeries().series.find(d => d.group === 'tech')!, D.series[0]], b = bindAll(mixed, { classification: CLASS, index: () => null } as never); assert.deepEqual(b.bound.map(y => y.def.key), mixed.map(d => d.key));
});
test('with the settings of a chart it is read with them, and told by the names the Terminal has for them; for every stock the settings of the prices alone can be', () => {
  const as = (id: string, x: object) => ({ ...startOf(id), ...x }), cond = (i: string, f: string, p: object, x: object) => ({ id: 'a', i, f, op: 'in', v: null, v2: null, n: 1, p, sh: 0, br: '', two: 0, pick: '', tf: 'daily', ...x }), over = (c: object) => S.ask({ conds: [c], uni: { only: [M.stocks[0]] }, lone: 1 } as never);
  const a = over(cond('FL902', 's1', { level: 0 }, { pick: 'up', as: as('FL902', { mark: 4, len: 60 }) })), ref = (readOf(S, a, 'daily') as any).conds[0].def.ref; assert.deepEqual([ref.reading, ref.params.mark, ref.params.len, ref.params.hold], ['strong_up', 4, 60, 5]);
  const i = (id: string) => (cat.indicators as any[]).find(y => y.id === id), name = (id: string, x: object) => nameOf(i(id), as(id, x)); assert.deepEqual([name('FL902', { mark: 4, len: 60 }), name('FL903', { roll: 3, big_pct: 95 }), name('FL901', { mark: 2 }), name('FL901', {})], ['Breakout Quality (strong from 4 supports, high or low of the last 60 days)', 'Absorption (rolling days 3, large flow: above percentile 95)', 'Exhaustion (mark from 2 signs)', 'Exhaustion']);
  const held = S.ask({ conds: [cond('FL902', 's2', { level: 0 }, { pick: 'up', n: 5, as: as('FL902', { len: 40 }) })], uni: {} } as never); assert.equal(tellWords(held, new Map((cat.indicators as any[]).map(x => [x.id, x])), [], [], {}, {}).conds[0].text, 'Breakout quality: Breakout held Up (high or low of the last 40 days), in the last 5 days');
  assert.throws(() => S.screen(S.ask({ conds: [cond('FL902', 's1', { level: 0 }, { pick: 'up', as: as('FL902', { mark: 4 }) })], uni: {} } as never)), /is read over that chart: for a list of stocks it has the choices of the catalog/);
});
test('the day told is that of the figure: the newest with both files for what reads the brokers, the close for what reads prices alone', () => {
  const cond = (f: string) => ({ id: 'a', i: 'FL902', f, op: 'in', v: null, v2: null, n: 5, p: { level: 0 }, sh: 0, br: '', two: 0, pick: 'up', tf: 'daily' }), own = S.table.file.meta as any; assert.equal(own.days[own.last.own], M.days.at(-1), 'two days after the newest close, as the broker files are'); assert.deepEqual([S.ofBoth(cond('s1')), S.ofBoth(cond('s2')), S.ofBrokers(cond('s1')), S.ofBrokers(cond('s2'))], [true, false, true, false]);
  assert.throws(() => S.ask({ conds: [{ ...cond('s2'), tf: '4h' }], uni: {} } as never), /Breakout Quality is worked out from the day’s prices, brokers and trades: it is read on the day's candles only/); assert.equal(S.meta(false).day_only.FL903, 'worked out from the day’s prices, brokers and trades');
});
test('a trader who says that absorption left its band gets the filter of that side (UD1146)', () => {
  const of = (q: string) => heardIn(q, '', S as never, cat as never, () => true).filter(x => /band|bollinger|spike|melonjak/.test(x.said)).map(x => `${x.xs[0].i}.${x.xs[0].c.f}`).join();
  for (const [q, f] of [['saham dengan absorption tembus bollinger', 's3'], ['saham yang absorptionnya tembus bollinger hari ini', 's3'], ['absorption yang menembus bollinger band', 's3'], ['cari absorption spike 5 hari terakhir', 's3'], ['absorption menembus band bawah bollinger', 's4'], ['saham yang beli diserap melonjak minggu ini', 's4'], ['absorption di bawah bollinger', 's4']]) assert.equal(of(q), `FL903.${f}`, q);
  assert.equal(of('saham yang harganya menembus bollinger atas'), '');
  /* the buyers who are at a loss: a side of its own, and retail apart */
  const c = (q: string) => heardIn(q, '', S as never, cat as never, () => true).map(x => x.xs[0].c)[0]; for (const q of ['saham yang pembelinya banyak yang nyangkut', 'cari saham yang pembeli barunya nyangkut', 'hampir semua pembeli rugi']) assert.deepEqual([c(q).i, c(q).f], ['FL904', 'n1'], q); assert.deepEqual([c('saham yang ritelnya nyangkut').i, c('saham yang ritelnya nyangkut').set], ['FL904', ['who=Retail']]);
  /* and one who knows none of these words says what is seen */
  const plain = (q: string) => heardIn(q, '', S as never, cat as never, () => true).map(x => `${x.xs[0].i}.${x.xs[0].c.f}`)[0];
  for (const [q, f] of [['saham apa yang banyak dijual tapi harganya ga turun?', 's1'], ['cari yang dijual terus tapi harga tidak turun', 's1'], ['saham yang jualannya ditampung hari ini', 's1'], ['banyak yang beli tapi harga nggak naik', 's2'], ['saham yang jualan ditampung besar-besaran', 's3'], ['beli ditampung lebih dari biasanya', 's4']]) assert.equal(plain(q), `FL903.${f}`, q);
});
