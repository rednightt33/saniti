/* Stage 0: the calculation job, measured. Reads the published files (a folder outside Git), computes every job of
   jobs.json with the Screener's own series and tests, one stock after another, and writes the figures of the newest 21
   days. node calc.mjs <data> <out> <part>/<parts> <mode> [sessions] [stocks]; mode: plain (all but one broker),
   broker (one broker, the others of the day summed first), check (broker both ways, compared). */
import '@edge-lab';
import fs from 'node:fs'; import path from 'node:path'; import zlib from 'node:zlib';
import { resolveSeries, tickerCalc, type ResolvedSeries, type TickerBars, type TickerCalc } from '../../../../apps/edge-bff/screener/src/core/metrics.ts';
import { bindTest, conditionSignal, type BindContext, type BoundCondition } from '../../../../apps/edge-bff/screener/src/core/condition.ts';
import { brokerFlowRows, type BrokerRowsLike, type FlowBindContext } from '../../../../apps/edge-bff/screener/src/core/flowmetrics.ts';
import { firstCandle, sliceContext, terminalParams } from '../../../../apps/edge-bff/screener/src/core/flowscreener.ts';
import { computeFlow } from '../../../../apps/edge-bff/terminal/src/calc/flow.ts';
const [dir, outDir, share, mode, sessions_ = '60', limit = '0', from_ = ''] = process.argv.slice(2), SESS = Number(sessions_), KEEP = 21, now = () => performance.now(), t0 = now();
const read = (n: string) => JSON.parse(zlib.gunzipSync(fs.readFileSync(path.join(dir, n + '.json.gz'))).toString()), mem = () => Math.round(process.memoryUsage().rss / 1e6); let peak = 0; const tick = () => { peak = Math.max(peak, mem()) };
const { jobs } = JSON.parse(fs.readFileSync(path.join(outDir, 'jobs.json'), 'utf8')) as { jobs: any[] };
/* ---- prices: typed columns, one slice a stock ---- */
const P = read('price'), type = (() => { const r = read('tickers'); return new Map<string, string>(r.ticker.map((t: string, i: number) => [t, r.type[i]])) })(), at = new Map<string, [number, number]>(); { let i = 0; for (const x of P.tickers) { at.set(x.t, [i, i + x.rows]); i += x.rows } }
const slice = (t: string): TickerBars => { const [a, b] = at.get(t)!, c = (k: string) => P[k].slice(a, b), d = c('d'); return { ticker: t, dates: d, bars: { O: c('o'), H: c('h'), L: c('l'), C: c('c'), V: c('v'), T: d } } as any };
const index = slice('IHSG'), stocks = [...at.keys()].filter(t => /stock|saham|equity/i.test(type.get(t) ?? '')), [part, parts] = share.split('/').map(Number); let mine = stocks.filter((_, i) => i % parts === part - 1); if (Number(limit)) mine = mine.filter((_, i) => i % Math.ceil(mine.length / Number(limit)) === 0);
const tPrice = now() - t0; tick();
/* ---- broker days: one store, the rows of a stock found by its slices. More sessions than files: the files again on older dates (only for the time and the size) ---- */
const files = fs.readdirSync(dir).filter(f => /^broker-\d/.test(f)).sort().slice(-60).map(f => f.replace('.json.gz', '')), t1 = now();
const lastFlow = files[files.length - 1].slice(7), cal = index.dates.filter(d => d <= lastFlow).slice(-SESS), days = files.map(read), codes = [...new Set<string>(days.flatMap(d => d.brokers))].sort(), codeAt = new Map(codes.map((c, i) => [c, i])), where = days.map(d => { const m = new Map<string, [number, number]>(); let i = 0; for (const x of d.tickers) { m.set(x.t, [i, i + x.rows]); i += x.rows } return m }), maps = days.map(d => d.brokers.map((b: string) => codeAt.get(b)));
const fileOf = (k: number) => { const j = files.length - (SESS - k); return ((j % files.length) + files.length) % files.length };
function rowsOf(t: string): BrokerRowsLike { let n = 0; for (let k = 0; k < SESS; k++) { const w = where[fileOf(k)].get(t); if (w) n += w[1] - w[0] } const f = () => new Float64Array(n), R: any = { rows: n, dates: cal, brokers: codes, investor_types: days[0].investor_types, boards: days[0].boards, D: new Uint16Array(n), B: new Uint16Array(n), I: new Uint8Array(n), M: new Uint8Array(n), BV: f(), SV: f(), BL: f(), SL: f(), BF: f(), SF: f() }; let j = 0;
  for (let k = 0; k < SESS; k++) { const q = fileOf(k), w = where[q].get(t), d = days[q]; if (w) for (let i = w[0]; i < w[1]; i++, j++) { R.D[j] = k; R.B[j] = maps[q][d.b[i]]; R.I[j] = d.i[i]; R.M[j] = d.m[i]; R.BV[j] = d.bv[i]; R.SV[j] = d.sv[i]; R.BL[j] = d.bl[i]; R.SL[j] = d.sl[i]; R.BF[j] = d.bf[i] ?? NaN; R.SF[j] = d.sf[i] ?? NaN } } return R }
/** the rows of one broker, and the others of each day, investor type and board summed into one: what a figure of one broker reads is the same */
function onlyBroker(R: any, b: number): BrokerRowsLike { const own: number[] = [], S = 6 * SESS, sum = [0, 1, 2, 3, 4, 5].map(() => new Float64Array(S)), has = new Uint8Array(S); for (let i = 0; i < R.rows; i++) { if (R.B[i] === b) { own.push(i); continue } const q = R.D[i] * 6 + R.I[i] * 3 + R.M[i]; has[q] = 1; sum[0][q] += R.BV[i]; sum[1][q] += R.SV[i]; sum[2][q] += R.BL[i]; sum[3][q] += R.SL[i]; sum[4][q] += R.BF[i]; sum[5][q] += R.SF[i] }
  const o: number[] = []; for (let q = 0; q < S; q++) if (has[q]) o.push(q); const n = own.length + o.length, f = () => new Float64Array(n), X: any = { ...R, rows: n, brokers: ['YP', '~~'], D: new Uint16Array(n), B: new Uint16Array(n), I: new Uint8Array(n), M: new Uint8Array(n), BV: f(), SV: f(), BL: f(), SL: f(), BF: f(), SF: f() }, V = ['BV', 'SV', 'BL', 'SL', 'BF', 'SF']; let j = 0;
  for (const i of own) { X.D[j] = R.D[i]; X.I[j] = R.I[i]; X.M[j] = R.M[i]; for (const v of V) X[v][j] = R[v][i]; j++ } for (const q of o) { X.D[j] = Math.floor(q / 6); X.B[j] = 1; X.I[j] = Math.floor(q % 6 / 3); X.M[j] = q % 3; V.forEach((v, k) => { X[v][j] = sum[k][q] }); j++ } return X }
const classes = (() => { const r = read('brokers'); return Object.fromEntries(r.code.map((c: string, i: number) => [c, r.classification[i]]).filter((x: any) => x[1])) })();
const flowCtx: FlowBindContext = { first: cal[0], last: lastFlow, sessions: SESS, complete: true, classification: true, trade: { first: cal[0], last: lastFlow, sessions: SESS } } as any, bctx: BindContext = { capBudgetMs: 1e9, index, withinMax: 130, flow: flowCtx, flowReach: KEEP } as any;   // flowReach: an anchored figure is computed on the days that are kept, not on the whole window
const flowOf = (rows: () => BrokerRowsLike, memo = true) => { const m = new Map(); return { first: cal[0], last: lastFlow, rows, trade: () => undefined, classification: classes, ...(memo ? { memo: m } : {}) } as any };
const tBroker = now() - t1; tick();
/* ---- a job bound once, for every stock ---- */
type Side = { v: number } | { r: ResolvedSeries }; type J = { i: number; k: string; id: string; num?: ResolvedSeries; a?: Side; b?: Side; now?: BoundCondition; ev?: BoundCondition };
const skip: Record<string, number> = {}, side = (s: any): Side => 'value' in s ? { v: s.value } : { r: resolveSeries(s, 'x', bctx, { as: 'side', test: 'state' }) };
function bind(j: any, i: number): J | null { try { return j.k === 'num' ? { i, k: j.k, id: j.id, num: resolveSeries(j.ref, 'x', bctx) } : j.k === 'line' ? { i, k: j.k, id: j.id, a: side(j.lhs), b: side(j.rhs) } : { i, k: j.k, id: j.id, now: j.now ? bindTest('a', j.now, 'x', bctx) : undefined, ev: j.ev ? bindTest('a', j.ev, 'x', bctx) : undefined } } catch (e) { const m = `${j.id}: ${String((e as Error).message).slice(0, 110)}`; skip[m] = (skip[m] ?? 0) + 1; return null } }
/** a job on a stock: its newest values, or how many days ago its line was last crossed or its signal last seen */
function compute(j: J, t: TickerCalc, full: (r: ResolvedSeries) => any, end: number, out: Float32Array, o: number) {
  if (j.k === 'num') { const s = full(j.num!); for (let d = 0; d < KEEP; d++) out[o + d] = s[end - d] ?? NaN; return }
  if (j.k === 'line') { const a = j.a!, b = j.b!, A = 'v' in a ? null : full(a.r), B = 'v' in b ? null : full(b.r), g = (i: number) => { const x = A ? A[i] : (a as any).v, y = B ? B[i] : (b as any).v; return x == null || y == null ? NaN : x - y }; out[o] = g(end); out[o + 1] = NaN; out[o + 2] = NaN; for (let d = 0; d < 20; d++) { const x = g(end - d), y = g(end - d - 1); if (x > 0 && y <= 0 && Number.isNaN(out[o + 1])) out[o + 1] = d; if (x < 0 && y >= 0 && Number.isNaN(out[o + 2])) out[o + 2] = d } return }
  const n = t.dates.length; for (const [q, b] of [[0, j.now], [1, j.ev]] as const) { out[o + q] = NaN; if (!b) continue; const s = conditionSignal(b, full, n); if (s) for (let d = 0; d < 20; d++) if (s[end - d]) { out[o + q] = d; break } }
}
const idx: any[] = []; /** the series of a stock, each computed once. An anchored figure (a broker's cost since N days ago) cuts the days N back out of the rows for every
    day it is given on: the five that do it share those cuts here (flowscreener.ts anchoredAt with the slice kept), the formula is the same call */
const SHARE = process.env.SHARE !== '0';
function reader(t: TickerCalc, rows: () => BrokerRowsLike) {
  const memo = new Map<string, any>(), cuts = new Map<string, any>(); let ctx: any, lo = 0;
  const context = () => { if (ctx) return ctx; const D = t.dates as string[]; lo = D.findIndex(d => d >= cal[0]); if (lo < 0) lo = D.length; let hi = D.length; while (hi > lo && D[hi - 1] > lastFlow) hi--; const dates = D.slice(lo, hi), num = (x: any) => typeof x === 'number' && Number.isFinite(x) ? x : null, C = (t.bars as any).C, V = (t.bars as any).V; return ctx = { rows: brokerFlowRows(rows(), dates), dates, close: dates.map((_, i) => num(C[lo + i])), before: lo > 0 ? num(C[lo - 1]) : null, volume: dates.map((_, i) => num(V[lo + i])), insider: [], classification: { ...classes } } };
  function anchored(r: any) { const c = context(), p = r.ref.params, n = p.anchor_sessions as number, q = terminalParams(r.flowEntry, p), R = c.rows, out = new Array(t.dates.length).fill(null); let last = R.N - 1; while (last >= 0 && !R.has[last]) last--;
    for (let s = Math.max(n, last - KEEP); s <= last; s++) { if (!R.has[s] || s - n < firstCandle(R)) continue; const k = `${n}:${s}`; let cut = cuts.get(k); if (!cut) cuts.set(k, cut = sliceContext(c, s - n, s)); const v = (computeFlow(r.flowEntry.id, cut, { ...q, anchor: c.dates[s - n] }) as any)[r.ref.output]; out[lo + s] = v && typeof v[n] === 'number' ? v[n] : null } return out }
  return (r: ResolvedSeries) => { let x = memo.get(r.key); if (!x) memo.set(r.key, x = SHARE && (r as any).flowEntry?.compute === 'anchored' ? anchored(r) : r.full(t)); return x };
}
const spent: Record<string, number> = {}, fd = fs.openSync(path.join(outDir, `${mode}-${part}.bin`), 'w'), t2 = now(); let used: number[] = [], nOut = 0, nPairs = 0, worst = 0, diff = 0, compared = 0; const bad: Record<string, number> = {};
const plain = jobs.map((j, i) => [j, i] as const).filter(([j]) => !j.broker), per = jobs.map((j, i) => [j, i] as const).filter(([j]) => j.broker);
if (mode === 'plain') {
  const J = plain.map(([j, i]) => bind(j, i)).filter(Boolean) as J[], tb = now() - t2, only = from_ ? new Set(from_.split(',')) : null, use = only ? J.filter(j => only.has(j.id)) : J; used = use.map(j => j.i);
  for (const s of mine) { const t = tickerCalc({ ...slice(s), flow: flowOf(() => rowsOf(s)) } as any), full = reader(t, () => rowsOf(s)), last = t.dates.length - 1; let lf = last; while (lf >= 0 && t.dates[lf] > lastFlow) lf--;
    const out = new Float32Array(use.length * KEEP), ts = now(); use.forEach((j, q) => { const a = now(); compute(j, t, full, jobs[j.i].flow ? lf : last, out, q * KEEP); spent[j.id] = (spent[j.id] ?? 0) + now() - a }); worst = Math.max(worst, now() - ts); fs.writeSync(fd, out); idx.push(s); nOut += use.length; tick() }
  console.log(JSON.stringify({ mode, part, stocks: mine.length, jobs: use.length, bind_s: +(tb / 1000).toFixed(1) }));
} else {
  // bound once: the broker being computed carries the jobs' name (YP), whichever it is
  const J = per.map(([j, i]) => bind(j, i)).filter(Boolean) as J[]; used = J.map(j => j.i); console.log(`bound ${J.length} of ${per.length} in ${((now() - t2) / 1000).toFixed(1)} s`);
  const named = (R: any, b: number) => ({ ...R, brokers: codes.map((c, k) => k === b ? 'YP' : c === 'YP' ? '~YP' : c) });
  for (const s of mine) { const base = slice(s), R: any = rowsOf(s), act = [...new Set<number>(R.B)].sort((a, b) => a - b); let lf = base.dates.length - 1; while (lf >= 0 && base.dates[lf] > lastFlow) lf--; const ts = now();
    for (const b of act) { const run = (rows: () => BrokerRowsLike) => { const t = tickerCalc({ ...base, flow: flowOf(rows) } as any), full = reader(t, rows), out = new Float32Array(J.length * KEEP); J.forEach((j, q) => { const a = now(); compute(j, t, full, lf, out, q * KEEP); spent[j.id] = (spent[j.id] ?? 0) + now() - a }); return out };
      const out = run(() => onlyBroker(R, b)); nPairs++; nOut += J.length;
      if (mode === 'check') { const w = run(() => named(R, b)); J.forEach((j, q) => { for (let d = 0; d < KEEP; d++) { const x = out[q * KEEP + d], y = w[q * KEEP + d]; compared++; if (!(Object.is(x, y) || Math.abs(x - y) <= 2e-6 * Math.max(1, Math.abs(y)))) { diff++; bad[j.id] = (bad[j.id] ?? 0) + 1 } } }) } else { fs.writeSync(fd, out); idx.push([s, codes[b]]) } }
    worst = Math.max(worst, now() - ts); tick() }
  console.log(JSON.stringify({ mode, part, stocks: mine.length, pairs: nPairs, jobs_per_broker: per.length, ...(mode === 'check' ? { compared, different: diff, by: bad } : {}) }));
}
const run_s = (now() - t2) / 1000; if (mode !== 'check') fs.writeFileSync(path.join(outDir, `${mode}-${part}.json`), JSON.stringify({ keep: KEEP, last_flow: lastFlow, last_price: index.dates[index.dates.length - 1], jobs: used, blocks: idx })); fs.closeSync(fd);
console.log(JSON.stringify({ read_price_s: +(tPrice / 1000).toFixed(1), read_broker_s: +(tBroker / 1000).toFixed(1), run_s: +run_s.toFixed(1), figures: nOut, per_stock_ms: Math.round(run_s * 1000 / mine.length), worst_stock_ms: Math.round(worst), peak_mb: peak, out_mb: Math.round(fs.statSync(path.join(outDir, `${mode}-${part}.bin`)).size / 1e6) }));
console.log('slowest: ' + Object.entries(spent).sort((a, b) => b[1] - a[1]).slice(0, 14).map(([k, v]) => `${k} ${(v / mine.length).toFixed(0)}`).join(', ') + ' (ms a stock)'); const sk = Object.entries(skip); if (sk.length) console.log(`not bound ${sk.reduce((a, x) => a + x[1], 0)}: ` + sk.slice(0, 40).map(([k, v]) => `${v}x ${k}`).join('\n  '));
