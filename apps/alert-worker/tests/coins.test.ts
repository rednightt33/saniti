/* EXEC-COIN-ALERTS: the alerts of coins, end to end on made-up candles with the published files and Redis-Assets replaced by fakes:
   - what an alert reads of a futures indicator is what its pane draws (the page's own rows and formulas), for every output of the list and every candle;
   - a candle fires when it has closed and its contract is whole, once, on every timeframe; 120 seconds after its close as it is;
   - a week ends on Sunday; a hole between the live and the published candles, a source that is away and a coin without a contract read what is known and never something else;
   - a stock's alert has no coin's figure and a coin's none of a stock's. */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { F } from '../../edge-bff/terminal/src/calc/indicators.ts';
import { COLUMNS, Rows } from '../../edge-bff/terminal/src/data/derivativeRows.ts';
import { ALERT_OUTPUTS } from '../../edge-bff/terminal/src/app/lab/deriv/alertOutputs.ts';
import REG from '../../edge-bff/terminal/src/app/lab/deriv/registry.json' with { type: 'json' };
import type { Published } from '../../asset-indicator-worker/src/files.ts';
import { ASSET_TIMEFRAMES, CoinSource, periodEndUtc } from '../src/coins.ts';
import { checkConditions } from '../src/conditions.ts';
import { CONTRACT_IDS } from '../src/contract.ts';
import { Evaluator } from '../src/loop.ts';
import { validateBody } from '../src/server.ts';
import { Sites } from '../src/sites.ts';

const T = 'CRYPTO:BTC', D0 = Date.UTC(2026, 11, 21) / 1000, DAY = 86400, S: Record<string, number> = { '5m': 300, '15m': 900, '30m': 1800, '1h': 3600, '4h': 14400, '1D': DAY };      // a Monday
const ID = (k: number) => `a_${String(k).padStart(20, '0')}`;
/** a coin's 5 minutes from `from` on: the candle and its contract, [o, h, l, c, v] and the feed's futures_fields and spot_fields */
const price = (i: number) => 100 + 8 * Math.sin(i / 90) + 3 * Math.sin(i / 11), five = (i: number) => { const c = price(i), o = price(i - 1), v = 50 + 30 * Math.sin(i / 7) ** 2; return { bar: [o, Math.max(o, c) + .3, Math.min(o, c) - .3, c, v], buy: v * (.5 + .3 * Math.sin(i / 5)), oi: 5000 + 400 * Math.sin(i / 60) + 90 * Math.sin(i / 4), ls: 1.5 + .4 * Math.sin(i / 200), fr: 1e-4 * Math.sin(i / 300), lo: i % 13 ? 0 : 4 + 3 * Math.sin(i), sh: i % 17 ? 0 : 5 + 4 * Math.cos(i) } };
const futures = (i: number, closed = true, late = false) => { const x = five(i), [o, h, l, c, v] = x.bar; return JSON.stringify([o, h, l, c, v, v * c, 9, x.buy, x.buy * c, late ? null : x.oi, null, late ? null : x.ls, x.fr, x.lo, x.sh, 0, 0, closed ? 1 : 0]) };
const spot = (i: number, closed = true) => { const x = five(i + 40), v = x.bar[4] / 2; return JSON.stringify([v, v * price(i), 5, x.buy / 2, x.buy / 2 * price(i), closed ? 1 : 0]) };
const START = D0 - 30 * DAY, idx = (t: number) => (t - START) / 300;
const fold = (tf: string, t: number, end = Infinity): number[] => { const s = S[tf], v: number[][] = []; for (let x = t; x < Math.min(t + s, end); x += 300) v.push(five(idx(x)).bar); return [v[0][0], Math.max(...v.map(y => y[1])), Math.min(...v.map(y => y[2])), v.at(-1)![3], v.reduce((a, y) => a + y[4], 0)] };
/** the rows of the page's own reader, 5 minutes by 5 minutes, as its live rows are */
const row = (t: number) => { const x = five(idx(t)), c = x.bar[3], v = x.bar[4], y = five(idx(t) + 40), sv = y.bar[4] / 2, sb = y.buy / 2; return [t, c, 2 * x.buy - v, (2 * x.buy - v) * c, 2 * sb - sv, (2 * sb - sv) * c, x.oi, x.ls, x.fr, x.lo, x.sh, null, v * c, sv * c] };
/** what is published up to `end` (a midnight) */
function published(end: number, bases: readonly string[], contract = true): Published {
  const bars: Published['bars'] = {}, docs: Record<string, any[]> = {};
  for (const tf of bases) { const t: number[] = []; for (let x = START; x < end; x += S[tf]) t.push(x); const b = t.map(x => fold(tf, x)); bars[tf] = { t, o: b.map(x => x[0]), h: b.map(x => x[1]), l: b.map(x => x[2]), c: b.map(x => x[3]), v: b.map(x => x[4]) };
    const R = new Rows(S[tf]), live: any[] = []; for (let x = START; x < end; x += 300) live.push(row(x)); R.addLive(live, null); docs[tf] = [{ columns: ['t', ...COLUMNS], t, ...Object.fromEntries(COLUMNS.map((n, k) => [n, t.map(x => R.rows.get(x)?.[k] ?? null)])), paid: { t: [], rate: [] }, every: { futures: true, spot: true } }] }
  return { stamp: `p${end}`, instrument: { pair: 'BINANCE:BTCUSDT' } as any, bars, yearBars: {}, contract: contract ? { name: 'BTCUSDT', docs } : null };
}
class World {
  now = 0; midnight = D0; reads = 0; away = false; filesAway = false; hole = false; contract = true; lateUntil = 0;
  files = { read: async (_t: string, have: string, bases: readonly string[]) => { if (this.filesAway) throw new Error('away'); if (have === `p${this.midnight}`) return null; this.reads++; return published(this.midnight, bases, this.contract) } };
  redis = { pipeline: async (cmds: (string | number)[][]) => { if (this.away) throw new Error('away'); return cmds.map(([, name]) => {
    const [, kind, tf] = String(name).split(':'), out: string[] = [], add = (t: number, v: string) => out.push(String(t), v), from = this.midnight - 2 * DAY, open = (s: number) => Math.floor(this.now / s) * s;
    if (kind === 'bars') { const s = S[tf]; for (let t = from; t <= open(s); t += s) if (!(this.hole && t === this.midnight + s)) add(t, JSON.stringify([...fold(tf, t, this.now), t + s <= this.now ? 1 : 0, 1, t - s])) }
    if (kind === 'derivatives' && this.contract) for (let t = from; t <= open(300); t += 300) add(t, futures(idx(t), t + 300 <= this.now, t + 300 > this.now || t + 300 > this.lateUntil && t + 300 + 70 > this.now));
    if (kind === 'spot_taker') for (let t = from; t <= open(300); t += 300) add(t, spot(idx(t), t + 300 <= this.now));
    return out }) } };
  source = new CoinSource(this.files as any, this.redis as any, 300_000); sites = new Sites();
  ev = new Evaluator(this.sites, null as any, null, { now: () => this.now * 1000, coins: this.source, log: (_l, e, f) => { this.told.push([e, f]) } }); told: any[] = [];
  feed(...alerts: any[]) { this.sites.exchange('beta', `v${++this.n}`, alerts, []); const bad = this.sites.alerts('beta').find(a => a.error); assert.equal(bad?.error, undefined) } private n = 0;
  /** the reading at `t` -> what fired: [alert, candle] */
  async at(t: number) { this.now = t; await this.ev.cycle(); const f = this.sites.exchange('beta', `v${this.n}`, null, []).firings; this.sites.exchange('beta', `v${this.n}`, null, f.map(x => x.firing_id)); return f.map(x => [x.alert_id, (x as any).bar ?? (x as any).values?.time ?? (x as any).reading?.time]) }
}
const contract = (indicator: string, output: string, params: any = {}) => ({ kind: 'contract', indicator, output, params });
const alert = (k: number, tf: string, test: any, trigger = 'bar_close', ticker = T) => ({ alert_id: ID(k), ticker, timeframe: tf, trigger, state: null, conditions: [{ kind: 'test', test }] });
const over = (lhs: any, value: number) => ({ kind: 'state', lhs, op: 'gt', rhs: { value } });
const reg = REG as any[], defaults = (r: any) => Object.fromEntries(r.params.map((q: any) => [q.k, q.def]));

test('every output of every indicator is what its pane draws, on every timeframe and candle', async () => {
  const w = new World(); w.now = D0 + 7 * 3600 + 400; let seen = 0, held = 0;
  for (const tf of ['5m', '1h', '4h', '1D', '1W']) {
    const f = (await w.source.frame(T, tf, true, w.now * 1000, new Map()))!, base = tf === '1W' ? '1D' : tf, keys = f.keys, R = new Rows(S[base]); assert.ok(f.closeMs.every(x => x !== null), `${tf}: closed candles alone`); held++;
    const doc = published(D0, [base]); R.addFile(doc.contract!.docs[base][0]); const live: any[] = []; for (let x = D0 - 2 * DAY; x + 300 <= w.now; x += 300) live.push(row(x)); R.addLive(live, null);
    const t = keys.map(k => Date.parse(k.length > 10 ? `${k}:00Z` : `${k}T00:00:00Z`) / 1000), on = R.on(t, tf === '1W'), C = f.calc.bars.C, D = { ...on, step: tf === '1W' ? 7 * DAY : S[tf], lsBefore: tf === '1W' ? [] : R.ratiosBefore(t[0]), quiet: R.quiet() };
    for (const r of reg) for (const o of ALERT_OUTPUTS[r.key] ?? []) for (const more of [{}, { ref: 'Average', ref_avg: 10 }, { ref: 'Percentile', ref_len: 50, roll: 4 }, { show: r.params.find((q: any) => q.k === 'show')?.opts.at(-1), unit: 'USDT' }]) {
      const p: any = { ...defaults(r), ...Object.fromEntries(Object.entries(more).filter(([k, v]) => v !== undefined && r.params.some((q: any) => q.k === k && (!q.opts || q.opts.includes(v))))) }; if (o.when && !o.when(p)) continue;
      const raw = (F as any)[r.key]({ C, O: f.calc.bars.O, H: f.calc.bars.H, L: f.calc.bars.L, V: f.calc.bars.V, T: keys, D }, p), want = o.from(raw, p), test = over(contract(r.id, o.k, p), -1e30);
      const got = (await import('../src/conditions.ts')).readCondition(f.calc, checkConditions([{ kind: 'test', test }], undefined, true).conditions[0], 'c', { prev: {} }).value!;
      for (let i = 0; i < want.length; i++) { const a = want[i], b = got[i]; if (a === null) assert.ok(b === null || b === undefined, `${tf} ${r.id}.${o.k} ${i}: ${b}`); else assert.ok(Math.abs(a - (b as number)) <= 1e-9 * Math.max(1, Math.abs(a)), `${tf} ${r.id}.${o.k} ${i}: ${a} ${b}`); if (a !== null) seen++ }
    }
  }
  assert.ok(seen > 200_000 && held === 5, String(seen)); assert.equal(CONTRACT_IDS.length, 15);
});

test('a futures alert waits until the candle and its contract are whole, then fires once; a price alert at the close', async () => {
  const w = new World(), always = over(contract('DV03', 'oi'), 0), t = D0 + 5 * 3600;
  w.feed(alert(1, '1h', always), alert(2, '1h', over({ kind: 'price', field: 'close' }, 0)), alert(3, '5m', always), alert(4, '30m', always));
  assert.deepEqual(await w.at(t - 100), [[ID(1), '2026-12-21T03:00'], [ID(3), '2026-12-21T04:50'], [ID(4), '2026-12-21T04:00']]);      // met when it is made: it rings at once, for the newest whole candle (UD470 B, as a Flow alert does)
  assert.deepEqual(await w.at(t - 80), []); assert.equal((await w.source.frame(T, '1h', false, w.now * 1000, new Map()))!.pair, 'BTCUSDT');      // a message calls it as its chart does
  assert.deepEqual((await w.at(t + 5)).map(x => x[0]), [ID(2)]);                        // the price's candle has closed; open interest of its last 5 minutes is on its way
  assert.deepEqual((await w.at(t + 75)).map(x => x[0]).sort(), [ID(1), ID(3), ID(4)]);
  assert.deepEqual(await w.at(t + 90), []);
  assert.deepEqual((await w.at(t + 300 + 75)).map(x => x[0]), [ID(3)]);
});

test('a reading that never comes holds a candle for 120 seconds and no longer, and is not made up', async () => {
  const w = new World(), t = D0 + 3600, pipe = w.redis.pipeline; w.redis.pipeline = async cmds => (await pipe(cmds)).map((r: any, k: number) => /derivatives/.test(String(cmds[k][1])) ? r.map((x: string, i: number) => i % 2 && Number(r[i - 1]) >= t - 300 ? JSON.stringify(Object.assign(JSON.parse(x), { 9: null, 11: null })) : x) : r) as any;
  w.feed(alert(1, '5m', over(contract('DV01', 'delta'), -1e12)), alert(2, '5m', over(contract('DV03', 'oi'), 0)));
  assert.equal((await w.at(t - 100)).length, 2); assert.deepEqual(await w.at(t + 60), []); assert.deepEqual((await w.at(t + 125)).map(x => x[0]), [ID(1)]);     // what was traded is known, what is open is not
});

test('a week of a coin ends with its Sunday, a month with its last day', async () => {
  assert.equal(periodEndUtc('2026-12-21', '1W'), D0 + 7 * DAY); assert.equal(periodEndUtc('2026-12-01', '1M'), Date.UTC(2027, 0, 1) / 1000);
  const w = new World(); w.midnight = D0 + 5 * DAY; w.feed(alert(1, '1W', over({ kind: 'price', field: 'close' }, 0)), alert(2, '1W', over(contract('DV03', 'oi'), 0)));
  assert.deepEqual((await w.at(D0 + 5 * DAY + 3600)).map(x => x[0]), [ID(2)]); assert.deepEqual(await w.at(D0 + 6 * DAY + 100), []);                       // Friday and Saturday have passed: a share's week would be over
  w.midnight = D0 + 6 * DAY; assert.deepEqual((await w.at(D0 + 7 * DAY + 90)).map(x => x[0]).sort(), [ID(1), ID(2)]); assert.deepEqual(await w.at(D0 + 7 * DAY + 400), []);
});

test('a hole, a source that is away and a coin without a contract', async () => {
  const w = new World(); w.hole = true; const t = D0 + 5 * 3600 + 100, f = async (c = false) => (await w.source.frame(T, '1h', c, t * 1000, new Map())); w.now = t;
  assert.equal((await f())!.keys.at(-1), '2026-12-21T00:00'); assert.deepEqual([...w.source.gaps], [`${T}|1h`]);        // up to the hole, never over it
  w.hole = false; assert.equal((await f())!.keys.at(-1), '2026-12-21T05:00'); assert.equal((await f(true))!.keys.at(-1), '2026-12-21T04:00'); assert.equal(w.source.gaps.size, 0);
  w.away = true; assert.equal((await f())!.keys.at(-1), '2026-12-20T23:00'); assert.equal((await f(true))!.keys.at(-1), '2026-12-21T04:00');      // the contract's is kept until the next 5 minutes close
  assert.equal((await w.source.frame(T, '1h', true, (t + 400) * 1000, new Map()))!.keys.at(-1), '2026-12-20T23:00');
  const q = new World(); q.contract = false; q.now = t; assert.equal(await q.source.frame(T, '1h', true, t * 1000, new Map()), null); assert.ok(await q.source.frame(T, '1h', false, t * 1000, new Map()));
  const z = new World(); z.filesAway = true; z.feed(alert(1, '1h', over({ kind: 'price', field: 'close' }, 0))); await z.at(t); assert.equal(z.told[0][0], 'alert_frame_failed'); assert.equal(z.reads, 0);
});

test('each market has its own: a coin no brokers and no IHSG, a stock no contract; the refusals say what is right', () => {
  const v = (ticker: string, timeframe: string, test: any) => validateBody({ ticker, timeframe, conditions: [{ kind: 'test', test }] }) as any, dv = over(contract('DV05', 'long'), 1e6);
  const ok = v(T, '30m', dv); assert.equal(ok.ok, true); assert.deepEqual(Object.keys(ok.conditions[0].test.lhs.params).sort(), reg.find(r => r.id === 'DV05').params.map((q: any) => q.k).filter((k: string) => !['plot', 'legend'].includes(k)).concat(['big_len', 'big_pct'].filter(k => k in ok.conditions[0].test.lhs.params)).sort());
  assert.deepEqual([v('BBRI', '1h', dv).error.code, v('BBRI', '30m', over({ kind: 'price', field: 'close' }, 1)).error.field, v(T, '2h', dv).error.field, v('crypto:btc', '1h', dv).error.field], ['INVALID_CONDITION', 'timeframe', 'timeframe', 'ticker']);
  assert.match(v(T, '1h', over({ kind: 'flow', metric: 'FL24', output: 'value', params: {} }, 1)).error.message, /a coin has none/);
  assert.match(v(T, '1h', over(contract('DV09', 'top'), 1)).error.message, /not a futures indicator|figure per candle/); assert.match(v(T, '1h', over(contract('DV05', 'long', { roll: 0 }), 1)).error.message, /roll is a whole number from 1/);
  assert.match(v(T, '1h', over(contract('DV05', 'long_beyond', { ref: 'Off' }), .5)).error.message, /with these settings has no "long_beyond"/); assert.match(v(T, '1h', over(contract('DV11', 'trap_l', { days: 5 }), 1)).error.message, /3 rolling days/);
  assert.equal(v(T, '1h', over({ kind: 'indicator', indicator: 'I13', output: 'rsi', params: {} }, 70)).ok, true); assert.deepEqual([...ASSET_TIMEFRAMES], ['5m', '15m', '30m', '1h', '4h', '1D', '1W', '1M']);
});
