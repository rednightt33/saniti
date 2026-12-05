/* EXEC-BROKER-PNL BP-SVC (job.py): the broker-pnl-worker's own modules over the rows job.py read, against terminal-api's
   answers job.py computed with the database's functions. Builds the snapshot exactly as the worker's refresh does
   (data.ts parseMeta, closesOf, dayRecord; book.ts baseSnapshot; figures.ts buildPreset), answers every aggregate
   and Custom range of params.json with the worker's code (figures.ts aggregate, customStock; answers.ts writers and
   rounding) and compares value by value: "equal" is every value the page would read identical after each route's
   rounding. Prints OUT lines (timings, memory, the first differences) and VERDICT EQUAL or DIFFERS. */
import { createReadStream, readFileSync, readdirSync } from 'node:fs';
import readline from 'node:readline';
import { BOARDS, INVESTOR_TYPES } from '../../../apps/screener-worker/src/broker.ts';
import type { BrokerDay } from '../../../apps/screener-worker/src/broker.ts';
import { aggregateAnswer, customSideRow, customStockRow } from '../../../apps/broker-pnl-worker/src/answers.ts';
import { BrokerRegistry, closesOf, dayRecord, parseMeta } from '../../../apps/broker-pnl-worker/src/data.ts';
import type { DayRecord } from '../../../apps/broker-pnl-worker/src/data.ts';
import { Scratch, aggregate, buildPreset, customStock } from '../../../apps/broker-pnl-worker/src/figures.ts';
import type { AggregateAsk } from '../../../apps/broker-pnl-worker/src/figures.ts';
import { baseSnapshot, viewOf } from '../../../apps/broker-pnl-worker/src/book.ts';
import type { DayView } from '../../../apps/broker-pnl-worker/src/book.ts';

const dir = process.argv[2];
const out = (name: string, v: unknown) => console.log(`OUT ${name} ${JSON.stringify(v)}`);
const mb = () => Math.round(process.memoryUsage().rss / 1e6);
const t = () => performance.now();

// ---- the inputs, as the worker keeps them ----
const meta = parseMeta(JSON.parse(readFileSync(`${dir}/meta.json`, 'utf8')));
const closes = closesOf(JSON.parse(readFileSync(`${dir}/closes.json`, 'utf8')));
const expected = JSON.parse(readFileSync(`${dir}/expected.json`, 'utf8'));
const t0 = t();
type Row = [string, string, number, number, number, number, number, number];   // ticker, broker, investor, board, bv, sv, bl, sl
const reg = new BrokerRegistry(), days = new Map<string, DayRecord>();
const cp = (a: string, b: string) => (a < b ? -1 : a > b ? 1 : 0);
const text = (k: number, table: readonly string[]) => [...table].sort().indexOf(table[k]);   // the primary key's text order
for (const file of readdirSync(`${dir}/broker`).sort()) {
  const d = file.slice(0, 10), rows: Row[] = [];
  const lines = readline.createInterface({ input: createReadStream(`${dir}/broker/${file}`), crlfDelay: Infinity });
  for await (const line of lines) {
    if (!line) continue;
    const [tk, b, inv, board, bv, sv, bl, sl] = line.split('\t');
    rows.push([tk, b, INVESTOR_TYPES.indexOf(inv as 'Domestic'), BOARDS.indexOf(board as 'Regular'), +bv, +sv, +bl, +sl]);
  }
  // the broker day file's order: ticker, broker, investor type, board (publisher.py broker_day_doc)
  rows.sort((x, y) => cp(x[0], y[0]) || cp(x[1], y[1]) || text(x[2], INVESTOR_TYPES) - text(y[2], INVESTOR_TYPES) || text(x[3], BOARDS) - text(y[3], BOARDS));
  const brokers = [...new Set(rows.map(r => r[1]))].sort(cp), at = new Map(brokers.map((x, k) => [x, k]));
  const tickers: string[] = [], starts: number[] = [];
  rows.forEach((r, k) => { if (!tickers.length || tickers[tickers.length - 1] !== r[0]) { tickers.push(r[0]); starts.push(k) } });
  starts.push(rows.length);
  const col = (k: number) => Float64Array.from(rows, r => r[k] as number);
  const day = { name: `broker-${d}`, date: d, sha256: d, rows: rows.length, brokers, gap: [], tickers, starts: Int32Array.from(starts),
    b: Uint16Array.from(rows, r => at.get(r[1]) as number), i: Uint8Array.from(rows, r => r[2]), m: Uint8Array.from(rows, r => r[3]),
    bv: col(4), sv: col(5), bl: col(6), sl: col(7), bf: new Float64Array(rows.length), sf: new Float64Array(rows.length) } as BrokerDay;
  days.set(d, dayRecord(day, reg));
}

const memFrom = Math.min(...meta.periods.map(p => meta.sessions.indexOf(p.from)));
const memory = new Map([...days].filter(([d]) => d >= meta.sessions[memFrom]));
out('loaded', { days: days.size, memory_days: memory.size, rows: [...days.values()].reduce((s, r) => s + r.rows, 0), ms: Math.round(t() - t0), rss_mb: mb() });

// ---- the snapshot, as the refresh builds it ----
const tb = t();
const snap = baseSnapshot({ sid: 'check', finished_at: 'check', meta, metaSha: 'm', priceSha: 'p', closes, days: memory, dayEntries: new Map(), reg });
const presets: Record<string, unknown> = {};
const scr = new Scratch();
for (const p of meta.periods) {
  const pre = buildPreset(snap, p.key, p.from, scr);
  snap.presets.set(p.key, pre);
  presets[p.key] = { sessions: pre.W, sides: pre.sides, stocks: pre.stocks, holding: pre.holding, ms: pre.ms };
}
out('snapshot', { build_ms: Math.round(t() - tb), presets, anomalies: snap.anomalies, memory_bytes: [...memory.values()].reduce((s, r) => s + r.bytes, 0), rss_mb: mb() });

// ---- the comparisons ----
let differ = 0, values = 0;
const bad: unknown[] = [];
function compare(where: string, columns: string[], mine: unknown[][], want: unknown[][]) {
  if (mine.length !== want.length) { differ++; bad.push({ where, rows: [mine.length, want.length], only_mine: mine.map(r => r.slice(0, 4).join(' ')).filter(k => !want.some(w => w.slice(0, 4).join(' ') === k)).slice(0, 5) }); return }
  mine.forEach((r, k) => r.forEach((v, c) => {
    values++;
    if (JSON.stringify(v) !== JSON.stringify(want[k][c])) {
      differ++;
      if (bad.length < 25) bad.push({ where, row: want[k].slice(0, 4), column: columns[c], worker: Array.isArray(v) ? (v as unknown[]).slice(0, 8) : v, sql: Array.isArray(want[k][c]) ? (want[k][c] as unknown[]).slice(0, 8) : want[k][c] });
    }
  }));
}
for (const e of expected.aggregate) {
  const ask = e.ask as AggregateAsk, ta = t(), p = snap.presets.get(ask.period);
  const a = aggregateAnswer({ as_of: meta.as_of, calculated_at: meta.calculated_at, period_start: p ? snap.S[p.a] : '' }, ask, p ? aggregate(snap, p, ask, scr) : []);
  const ms = Math.round(t() - ta);
  compare(`aggregate ${JSON.stringify(ask)}`, a.columns as string[], a.rows as unknown[][], e.rows);
  if (a.period_start !== e.period_start) { differ++; bad.push({ where: 'period_start', worker: a.period_start, sql: e.period_start }) }
  out('aggregate', { ask, rows: (a.rows as unknown[]).length, worker_ms: ms, sql_ms: e.sql_ms });
}
const views = new Map<number, DayView>();
for (const e of expected.custom) {
  const tc = t(), a = meta.sessions.indexOf(e.sessions[0]), b = meta.sessions.indexOf(e.sessions[e.sessions.length - 1]);
  const dayAt = (k: number) => views.get(k) ?? (views.set(k, viewOf(days.get(meta.sessions[k]) as DayRecord, snap.stocks)), views.get(k) as DayView);
  const sides: unknown[][] = [], stocks: unknown[][] = [];
  let bytes = 0;
  for (let j = 0; j < snap.stocks.length; j++) {
    const r = customStock(snap, j, a, b, dayAt, scr);
    for (const p of r.positions) { const row = customSideRow(snap.S[a], snap.stocks[j], (r.A as Float64Array)[b - a + 1], p); bytes += row.length + 1; sides.push(JSON.parse(row)) }
    if (r.stock) { const row = customStockRow(r.stock); bytes += row.length + 1; stocks.push(JSON.parse(row)) }
  }
  const ms = Math.round(t() - tc);
  compare(`custom ${e.from}..${e.to} sides`, ['period_start', 'ticker', 'broker', 'investor_type', 'inv_lots', 'avg_cost', 'buy_lots', 'buy_value', 'sell_lots', 'sell_value', 'realized_value', 'dip_buy', 'dip_sell', 'rally_buy', 'rally_sell', 'net_value', 'last_close', 'status', 'behaviour', 'unrealized_value', 'daily_net_value'], sides, e.rows);
  compare(`custom ${e.from}..${e.to} stocks`, ['ticker', 'prev_close', 'last_close', 'close', 'traded_value'], stocks, e.stocks);
  out('custom', { from: e.from, to: e.to, sessions: e.sessions.length, sides: sides.length, stocks: stocks.length, json_bytes: bytes, worker_ms: ms, sql_ms: e.sql_ms, in_memory: a >= memFrom });
}
// a stock's up share is the share of sessions with the group buying on net (gd > 0); where the sides' day values of a
// session cancel, the sum is 0 up to the last bits and its sign is the order of the sums (PostgreSQL's hash aggregate).
// For each debug stock (YTD, every side): the sides' day values against Feature_09_Broker_Position's, and the sessions
// whose sum is within 1e-9 of the sum of the values' sizes (cancelling)
for (const [ticker, sides] of Object.entries(expected.debug ?? {}) as [string, [string, string, number[], number[]][]][]) {
  const j = snap.stockAt.get(ticker), p = snap.presets.get('YTD');
  if (j === undefined || !p) continue;
  const W = p.W, mine = new Map<string, Float64Array>(), f = snap.F[j];
  for (let k = p.a; k <= p.b; k++) {
    const v = snap.memory[k] as DayView, fi = v.map[j];
    if (fi < 0) continue;
    const { off, side, n0, p0 } = v.rec, fk = f ? f[k] : 1;
    for (let r = off[fi]; r < off[fi + 1]; r++) {
      const key = reg.key(side[r]);
      if (!mine.has(key)) mine.set(key, new Float64Array(W));
      (mine.get(key) as Float64Array)[k - p.a] = (n0[r] * fk) * (p0[r] / fk) * 100;
    }
  }
  let same = 0, other = 0, gdMine = new Float64Array(W), gdSql = new Float64Array(W), size = new Float64Array(W);
  for (const [b, inv, di, dv] of sides) {
    const m = mine.get(`${b}-${inv}`) ?? new Float64Array(W);
    di.forEach((i, x) => { if (m[i] === dv[x]) same++; else other++; gdSql[i] += dv[x]; size[i] += Math.abs(dv[x]) });
    for (let i = 0; i < W; i++) gdMine[i] += m[i];
  }
  const cancelling = [...size.keys()].filter(i => Math.abs(gdMine[i]) <= 1e-9 * size[i] && size[i] > 0);
  const up = (g: Float64Array) => g.reduce((n, v) => n + (v > 0 ? 1 : 0), 0);
  out(`debug_${ticker}`, { basis_terms: !!snap.F[j], day_values_equal: same, day_values_differ: other, up_worker: up(gdMine), up_sql_in_broker_order: up(gdSql),
    cancelling_sessions: cancelling.length, cancelling: cancelling.slice(0, 6).map(i => ({ session: snap.S[p.a + i], worker: gdMine[i], sql_in_broker_order: gdSql[i], size: size[i] })) });
}
out('differences', bad);
out('rss_mb', mb());
console.log(`VERDICT ${differ ? 'DIFFERS' : 'EQUAL'} values=${values} differing=${differ}`);
