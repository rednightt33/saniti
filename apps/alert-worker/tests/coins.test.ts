/* EXEC-COIN-ALERTS: the alerts of coins, end to end on made-up candles with the published files and Redis-Assets replaced by fakes:
   - what an alert reads of a futures indicator is what its pane draws (the page's own rows and formulas), for every output of the list and every candle;
   - a candle fires when it has closed and its contract is whole, once, on every timeframe; 120 seconds after its close as it is;
   - a week ends on Sunday; a hole between the live and the published candles, a source that is away and a coin without a contract read what is known and never something else;
   - a stock's alert has no coin's figure and a coin's none of a stock's. */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { F } from '../../edge-bff/terminal/src/calc/indicators.ts';
import { COLUMNS, Rows } from '../../edge-bff/terminal/src/data/derivativeRows.ts';
import { ALERT_OUTPUTS, TRADE_IDS } from '../../edge-bff/terminal/src/app/lab/deriv/alertOutputs.ts';
import REG from '../../edge-bff/terminal/src/app/lab/deriv/registry.json' with { type: 'json' };
import type { Published } from '../../asset-indicator-worker/src/files.ts';
import { ASSET_TIMEFRAMES, BlindError, CoinSource, periodEndUtc } from '../src/coins.ts';
import { Unreachable } from '../../asset-indicator-worker/src/files.ts';
import { checkConditions } from '../src/conditions.ts';
import { checkContract, CONTRACT_IDS, contractEvent, contractNeed } from '../src/contract.ts';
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
  now = 0; midnight = D0; reads = 0; away = false; filesAway = false; /** when the feed went silent (its worker still answers), and coins that are not published */ silent = Infinity; gone = new Set<string>(); hole = false; contract = true; lateUntil = 0;
  files = { read: async (t: string, have: string, bases: readonly string[]) => { if (this.filesAway) throw new Unreachable('away'); if (this.gone.has(t)) throw new Error('answered 404'); if (have === `p${this.midnight}`) return null; this.reads++; return published(this.midnight, bases, this.contract) } };
  redis = { pipeline: async (cmds: (string | number)[][]) => { if (this.away) throw new Error('away'); return cmds.map(([, name]) => {
    if (name === 'asset:worker:heartbeat') return ['last_write_ms', String(Math.min(this.now, this.silent) * 1000)]; const heard = Math.min(this.now, this.silent);
    const [, kind, tf] = String(name).split(':'), out: string[] = [], add = (t: number, v: string) => out.push(String(t), v), from = this.midnight - 2 * DAY, open = (s: number) => Math.floor(heard / s) * s;
    if (kind === 'bars') { const s = S[tf]; for (let t = from; t <= open(s); t += s) if (!(this.hole && t === this.midnight + s)) add(t, JSON.stringify([...fold(tf, t, heard), t + s <= heard ? 1 : 0, 1, t - s])) }
    if (kind === 'derivatives' && this.contract) for (let t = from; t <= open(300); t += 300) add(t, futures(idx(t), t + 300 <= heard, t + 300 > heard || t + 300 > this.lateUntil && t + 300 + 70 > heard));
    if (kind === 'spot_taker') for (let t = from; t <= open(300); t += 300) add(t, spot(idx(t), t + 300 <= heard));
    return out }) } };
  source = new CoinSource(this.files as any, this.redis as any, 300_000, () => this.now * 1000); sites = new Sites();
  ev = new Evaluator(this.sites, null as any, null, { now: () => this.now * 1000, coins: this.source, log: (_l, e, f) => { this.told.push([e, f]) } }); told: any[] = [];
  feed(...alerts: any[]) { this.sites.exchange('beta', `v${++this.n}`, alerts, []); const bad = this.sites.alerts('beta').find(a => a.error); assert.equal(bad?.error, undefined) } private n = 0;
  /** the reading at `t` -> what fired: [alert, candle] */
  async at(t: number) { this.now = t; await this.ev.cycle(); const f = this.sites.exchange('beta', `v${this.n}`, null, []).firings; this.sites.exchange('beta', `v${this.n}`, null, f.map(x => x.firing_id)); this.last = f; return f.map(x => [x.alert_id, (x as any).bar ?? (x as any).values?.time ?? (x as any).reading?.time]) } last: any[] = [];
  why(k: number) { return this.sites.alerts('beta').find(a => a.alert_id === ID(k))?.blind?.why ?? null }
}
const contract = (indicator: string, output: string, params: any = {}) => ({ kind: 'contract', indicator, output, params });
const alert = (k: number, tf: string, test: any, trigger = 'bar_close', ticker = T) => ({ alert_id: ID(k), ticker, timeframe: tf, trigger, state: null, conditions: [{ kind: 'test', test }] });
const over = (lhs: any, value: number) => ({ kind: 'state', lhs, op: 'gt', rhs: { value } });
const reg = REG as any[], defaults = (r: any) => Object.fromEntries(r.params.map((q: any) => [q.k, q.def]));

test('every output of every indicator is what its pane draws, on every timeframe and candle', async () => {
  const w = new World(); w.now = D0 + 7 * 3600 + 400; let seen = 0, held = 0;
  for (const tf of ['5m', '1h', '4h', '1D', '1W']) {
    const f = (await w.source.frame(T, tf, 'reading', w.now * 1000, new Map()))!, base = tf === '1W' ? '1D' : tf, keys = f.keys, R = new Rows(S[base]); assert.ok(f.closeMs.every(x => x !== null), `${tf}: closed candles alone`); held++;
    const doc = published(D0, [base]); R.addFile(doc.contract!.docs[base][0]); const live: any[] = []; for (let x = D0 - 2 * DAY; x + 300 <= w.now; x += 300) live.push(row(x)); R.addLive(live, null);
    const t = keys.map(k => Date.parse(k.length > 10 ? `${k}:00Z` : `${k}T00:00:00Z`) / 1000), on = R.on(t, tf === '1W'), C = f.calc.bars.C, D = { ...on, step: tf === '1W' ? 7 * DAY : S[tf], lsBefore: tf === '1W' ? [] : R.ratiosBefore(t[0]), quiet: R.quiet() };
    for (const r of reg) for (const o of ALERT_OUTPUTS[r.key] ?? []) for (const more of [{}, { ref: 'Average', ref_avg: 10 }, { ref: 'Percentile', ref_len: 50, roll: 4 }, { show: r.params.find((q: any) => q.k === 'show')?.opts.at(-1), unit: 'USDT' }, ...(r.params.find((q: any) => q.k === 'ref')?.opts.includes('Bollinger Bands') ? [{ ref: 'Bollinger Bands', ref_avg: 10, ref_sd: 1.5 }] : [])]) {
      const p: any = { ...defaults(r), ...Object.fromEntries(Object.entries(more).filter(([k, v]) => v !== undefined && r.params.some((q: any) => q.k === k && (!q.opts || q.opts.includes(v))))) }; if (o.when && !o.when(p)) continue;
      const raw = (F as any)[r.key]({ C, O: f.calc.bars.O, H: f.calc.bars.H, L: f.calc.bars.L, V: f.calc.bars.V, T: keys, D }, p), want = o.from(raw, p), test = over(contract(r.id, o.k, p), -1e30);
      const got = (await import('../src/conditions.ts')).readCondition(f.calc, checkConditions([{ kind: 'test', test }], undefined, true).conditions[0], 'c', { prev: {} }).value!;
      for (let i = 0; i < want.length; i++) { const a = want[i], b = got[i]; if (a === null) assert.ok(b === null || b === undefined, `${tf} ${r.id}.${o.k} ${i}: ${b}`); else assert.ok(Math.abs(a - (b as number)) <= 1e-9 * Math.max(1, Math.abs(a)), `${tf} ${r.id}.${o.k} ${i}: ${a} ${b}`); if (a !== null) seen++ }
    }
  }
  assert.ok(seen > 200_000 && held === 5, String(seen)); assert.equal(CONTRACT_IDS.length, 22 + TRADE_IDS.length) /* 17 of a coin, 5 of a share and its Trade Flow indicators (shares.test.ts) */;
});

test('EDGE Price Structure V3: each break, and what became of it, rings on the candle the chart says it, on every timeframe (UD1160)', async () => {
  const w = new World(); w.now = D0 + 7 * 3600 + 400; const E = ['break_high', 'break_low', 'held_high', 'held_low', 'failed_high', 'failed_low', 'retest_high', 'retest_low'], rang = new Set<string>(), { readCondition } = await import('../src/conditions.ts');
  for (const tf of ['5m', '15m', '1h', '4h', '1D']) {
    const f = (await w.source.frame(T, tf, null, w.now * 1000, new Map()))!, B = f.calc.bars, raw = (F as any).alpha_price_structure_v3({ C: B.C, O: B.O, H: B.H, L: B.L, V: B.V, T: f.keys }, {});
    for (const k of E) { const cond = checkConditions([{ kind: 'test', test: { kind: 'event', within: 1, signal: { lhs: { kind: 'indicator', indicator: 'I69', output: k, params: {} }, op: 'crosses_above', rhs: { value: .5 } } } }]).conditions[0], got = Array.from(readCondition(f.calc, cond, 'c', { prev: {} }).signal), want = raw[k].map((v: number | null) => +(v === 1)); assert.deepEqual(got, want, `${tf} ${k}`); if (want.some(Boolean)) rang.add(k) }
    /* the structure, and the price against the support of its chart */
    for (const [lhs, op, value, on] of [[{ kind: 'indicator', indicator: 'I69', output: 'structure', params: {} }, 'gt', 1.5, (i: number) => raw.structure[i] === 2], [{ kind: 'price', field: 'close' }, 'lt', null, (i: number) => raw.swing_low[i] !== null && (B.C[i] as number) < raw.swing_low[i]]] as const) { const [c] = checkConditions([{ kind: 'test', test: { kind: 'state', lhs, op, rhs: value === null ? { kind: 'indicator', indicator: 'I69', output: 'swing_low', params: {} } : { value } } }]).conditions; assert.deepEqual(Array.from(readCondition(f.calc, c, 'c', { prev: {} }).signal), B.C.map((_: unknown, i: number) => +on(i)), `${tf} ${op}`) }
  }
  assert.equal(rang.size, E.length, [...rang].join());
});

test('a line in standard deviations that no candle can pass is refused, with what to change (UD1146)', () => {
  const ask = (indicator: string, output: string, params: any) => { try { checkContract({ kind: 'contract', indicator, output, params }, 'c'); return 'ok' } catch (e) { return (e as Error).message } }, BB = { ref: 'Bollinger Bands' }, SD = { ref: 'Standard deviation', ref_sd: 2 };
  assert.deepEqual([ask('DV16', 'large_l', BB), ask('DV17', 'large_s', { ...BB, ref_avg: 6 }), ask('DV05', 'long_beyond', { ...SD, ref_len: 6 }), ask('DV16', 'large_l', { ref: 'Percentile', ref_len: 5 })], ['ok', 'ok', 'ok', 'ok']);
  for (const [i, o, p] of [['DV16', 'large_l', { ...BB, ref_avg: 5 }], ['DV17', 'large_s', { ...BB, ref_avg: 10, ref_sd: 3 }], ['DV05', 'long_beyond', { ...SD, ref_len: 5 }], ['DV01', 'above', { ...SD, show: 'Per candle', ref_len: 5 }]] as const) assert.match(ask(i, o, p), /which no candle can pass, so this could never ring: take more candles, or fewer standard deviations/, `${i}.${o}`);
});

test('Taker Buy/Sell in four views: each rings on its own figure, the net against its normal range; an alert saved as "Buyers %" reads the Flow share as before (EXEC UD1172)', () => {
  const at = (output: string, params: any) => checkContract({ kind: 'contract', indicator: 'DV13', output, params }, 'c').ref, old = at('above', { show: 'Buyers %', ref: 'Percentile', ref_pct: 90 }); assert.equal(old.params.show, 'Flow share'); assert.deepEqual(old, at('above', { show: 'Flow share', ref: 'Percentile', ref_pct: 90 })); assert.ok(!('money_pct' in old.params), 'how strong a colour is, is no part of an alert');
  const offered = (p: any) => ALERT_OUTPUTS.dv_taker_futures.filter(o => !o.when || o.when(p)).map(o => `${o.k}: ${o.named?.(p) ?? o.label}`), all = ['imb: Imbalance', 'pct: Flow share', 'net: Net, bought minus sold', 'buy: Taker buy', 'sell: Taker sell'], SD = { ref: 'Standard deviation', ref_sd: 2, ref_len: 100 };
  const ofNet = [...all, 'above: Net above its normal range', 'below: Net below its normal range', 'outside: Net outside its normal range']; assert.deepEqual(offered({ show: 'Imbalance', ...SD }), ofNet); assert.deepEqual(offered({ show: 'Net (USDT)', ...SD }), ofNet); assert.deepEqual(offered({ show: 'Net (USDT)', ref: 'Off' }), all); assert.deepEqual(offered({ show: 'Net (USDT)', ref: 'Average' }).slice(5), ['above: Net above its reference line', 'below: Net below its reference line']);
  assert.deepEqual(offered({ show: 'Flow share', ...SD }), [...all, 'above: Above its reference line', 'below: Below its reference line']); assert.deepEqual(offered({ show: 'Value (USDT)', ...SD }), [...all, 'buy_beyond: Taker buy beyond its reference line', 'sell_beyond: Taker sell beyond its reference line']);
});
test('Exhaustion: its switches are true or false, what only draws is no part of an alert, and it waits for the readings its signs are counted from', () => {
  const ref = (params: any = {}, output = 'mark_b') => ({ kind: 'contract', indicator: 'DV20', output, params }), read = (params?: any, output?: string) => checkContract(ref(params, output), 'c').ref;
  const own = read({ on_liq: false, marks: false, show: 'Signs', mark: 2 }); assert.equal(own.params.on_liq, false); assert.equal(own.params.mark, 2); assert.ok(!('marks' in own.params) && !('show' in own.params) && !('legend' in own.params));
  assert.deepEqual(read({ marks: false, show: 'Signs' }), read()); for (const [bad, says] of [[{ on_liq: 0 }, /on_liq is true or false/], [{ mark: 6 }, /mark is a whole number from 1 to 5/], [{ liq_pct: 100 }, /from 50 to 99.9/], [{ mark: true }, /whole number/]] as const) assert.throws(() => read(bad), says);
  const need = (params: any) => contractNeed([{ kind: 'test', test: { lhs: ref(params) } }]); assert.equal(need({}), 'reading'); assert.equal(need({ on_close: false, on_crowd: false }), 'flow');
  assert.ok(contractEvent(ref({}, 'mark_s')) && !contractEvent(ref({}, 'is_sell')));
});

test('Exhaustion: a mark that its switches cannot reach is refused for that reason; a reading missing just now is not "too few candles" (the check of 2026-12-31, B-F4, ERRORS M1827)', async () => {
  const off = { on_held: false, on_close: false, on_liq: false }, ask = (output: string, params: any = {}) => checkContract({ kind: 'contract', indicator: 'DV20', output, params }, 'c'); for (const k of ['mark_b', 'mark_s', 'is_buy', 'is_sell']) { assert.throws(() => ask(k, off), /2 of its signs switched on and its mark is 3, so this could never ring/); ask(k, { ...off, mark: 2 }) } ask('buy', off);
  const { readCondition, checkConditions } = await import('../src/conditions.ts'), { holdContract } = await import('../src/contract.ts'), { Calc } = await import('../../edge-bff/backtest/src/core/conditions.ts'), n = 400, up = Float64Array.from({ length: n }, (_, i) => 100 + i % 7);
  const look = (oi: (i: number) => number | null) => { const c = new Calc({ O: up, H: up, L: up, C: up, V: up }, undefined, { ticker: T, dates: Array.from({ length: n }, (_, i) => new Date(Date.UTC(2026, 0, 1) + i * 3600_000).toISOString().slice(0, 16)) } as any); holdContract(c, { c: [...up], oi: [...up].map((_, i) => oi(i)) } as any); const r = readCondition(c, checkConditions([{ kind: 'test', test: over(contract('DV03', 'oi'), 0) }] as any, undefined, true).conditions[0], 'c', { prev: {} } as any); return [r.dark, r.never] };
  assert.deepEqual([look(() => 5), look(i => i > n - 5 ? null : 5), look(() => null)], [[false, false], [true, false], [true, true]]);
});

test('an alert made while a candle runs: what holds since the last close rings at once, what happened on that candle does not; the next one does (ERRORS M1838)', async () => {
  const { momentary } = await import('../src/conditions.ts'), { default: _ } = { default: 0 }, said = (test: any) => momentary({ kind: 'test', test } as any); void _;
  const happens = { kind: 'event', within: 1, signal: { op: 'crosses_above', lhs: contract('DV03', 'oi'), rhs: { value: 1 } } }; assert.deepEqual([said(happens), said({ ...happens, within: 5 }), said(over(contract('DV20', 'mark_b'), .5)), said(over(contract('DV21', 'new_up'), .5)), said(over(contract('DV20', 'is_buy'), .5)), said(over(contract('DV03', 'oi'), 1))], [true, false, true, true, false, false]);
  assert.deepEqual(['crosses', 'crosses_above', 'gt', 'inside', 'enters', 'target_hit'].map(op => momentary({ kind: 'drawing', op } as any)), [true, true, false, false, true, true]);
  const w = new World(), t = D0 + 5 * 3600, holds = over(contract('DV03', 'oi'), 0), once = { kind: 'event', within: 1, signal: { op: 'crosses_above', lhs: contract('DV03', 'oi'), rhs: { kind: 'transform', fn: 'shift', of: contract('DV03', 'oi'), args: { n: 1 } } } };
  w.feed(alert(1, '1h', holds), alert(2, '1h', { kind: 'state', lhs: contract('DV03', 'oi'), op: 'gt', rhs: { value: 0 } })); assert.equal((await w.at(t + 1800)).length, 2, 'it holds since the last close: at once'); void once;
  const { step } = await import('../src/engine.ts'), e = (past: boolean) => ({ keys: ['a', 'b'], closeMs: [1, 2], signal: [0, 1], values: (i: number) => ({ close: 1, value: null, target: null, time: 'ab'[i] }), ...(past ? { past } : {}) }); assert.deepEqual([step('x', 'bar_close', e(true), null, 5).firings.length, step('x', 'bar_close', e(false), null, 5).firings.length, step('x', 'bar_close', e(true), { v: 1, seen: 'a' }, 5).firings.length], [0, 1, 1]);
});

test('Breakout Quality: only a strong one waits for open interest, and only while that support is on; what its switches cannot reach is refused (EXEC-BREAKOUT-ALERTS)', () => {
  const ask = (output: string, params: any = {}) => ({ kind: 'contract', indicator: 'DV21', output, params }), need = (output: string, params?: any) => contractNeed([{ kind: 'test', test: { lhs: ask(output, params) } }]);
  for (const k of ['new_up', 'held_dn', 'failed_up', 'retest_dn']) assert.equal(need(k), 'flow', k); assert.equal(need('strong_up'), 'reading'); assert.equal(need('strong_up', { on_oi: false }), 'flow');
  assert.throws(() => checkContract(ask('strong_dn', { on_flow: false, on_vol: false, on_spot: false }), 'c'), /can count 2 of its supports.*strong from 3/); assert.throws(() => checkContract(ask('retest_up', { retest: false }), 'c'), /no "retest_up"/); assert.ok(contractEvent(ask('failed_dn')));
});

test('what reads open interest waits for the candle\'s own figures as well (A-F7)', async () => {
  const { settledRows } = await import('../src/coins.ts'), row = (t: number, x: Record<number, null> = {}) => Array.from({ length: 14 }, (_, k) => k === 0 ? t : k in x ? null : 1), t = D0, at = (last: any, need: any, late: number) => settledRows({ rows: [row(t - 300), last], paid: { t: [], rate: [] }, through: t + 300 } as any, need, (t + 300 + late) * 1000).rows.length;
  assert.deepEqual([at(row(t), 'reading', 60), at(row(t, { 9: null }), 'reading', 60), at(row(t, { 9: null }), 'reading', 200), at(row(t, { 6: null }), 'reading', 200), at(row(t, { 6: null }), 'reading', 901), at(row(t, { 6: null }), 'flow', 60)], [2, 1, 2, 1, 2, 2]);
});

test('a futures alert waits until the candle and its contract are whole, then fires once; a price alert at the close', async () => {
  const w = new World(), always = over(contract('DV03', 'oi'), 0), t = D0 + 5 * 3600;
  w.feed(alert(1, '1h', always), alert(2, '1h', over({ kind: 'price', field: 'close' }, 0)), alert(3, '5m', always), alert(4, '30m', always));
  assert.deepEqual(await w.at(t - 100), [[ID(1), '2026-12-21T03:00'], [ID(3), '2026-12-21T04:50'], [ID(4), '2026-12-21T04:00']]);      // met when it is made: it rings at once, for the newest whole candle (UD470 B, as a Flow alert does)
  assert.deepEqual(await w.at(t - 80), []); assert.equal((await w.source.frame(T, '1h', null, w.now * 1000, new Map()))!.pair, 'BTCUSDT');      // a message calls it as its chart does
  assert.deepEqual((await w.at(t + 5)).map(x => x[0]), [ID(2)]);                        // the price's candle has closed; open interest of its last 5 minutes is on its way
  assert.deepEqual((await w.at(t + 75)).map(x => x[0]).sort(), [ID(1), ID(3), ID(4)]);
  assert.deepEqual(await w.at(t + 90), []);
  assert.deepEqual((await w.at(t + 300 + 75)).map(x => x[0]), [ID(3)]);
});

test('open interest that is late is waited for, by the alerts that read it alone; one that never comes holds a candle for 15 minutes and is not made up', async () => {
  assert.deepEqual([contractNeed([{ kind: 'test', test: over(contract('DV01', 'delta', defaults(reg.find(r => r.id === 'DV01'))), 0) }]), contractNeed([{ kind: 'test', test: over(contract('DV10', 'xl', defaults(reg.find(r => r.id === 'DV10'))), 0) }]), contractNeed([{ kind: 'price' }])], ['flow', 'reading', null]);
  const w = new World(), t = D0 + 3600, pipe = w.redis.pipeline; let until = Infinity; w.redis.pipeline = async cmds => (await pipe(cmds)).map((r: any, k: number) => /derivatives/.test(String(cmds[k][1])) ? r.map((x: string, i: number) => i % 2 && Number(r[i - 1]) === t - 300 && w.now < until ? JSON.stringify(Object.assign(JSON.parse(x), { 9: null, 11: null })) : x) : r) as any;
  const change = over(contract('DV03', 'change', { show: 'Change %', change_len: 1 }), -1e9); w.feed(alert(1, '5m', over(contract('DV01', 'delta'), -1e12)), alert(2, '5m', over(contract('DV03', 'oi'), 0)), alert(3, '15m', change));
  assert.equal((await w.at(t - 100)).length, 3); assert.deepEqual((await w.at(t + 5)).map(x => x[0]), [ID(1)]); assert.deepEqual(await w.at(t + 130), []);                                       // what was traded is known at once
  until = t + 310; const got = await w.at(t + 375); assert.deepEqual(got, [[ID(1), '2026-12-21T01:00'], [ID(2), '2026-12-21T00:55'], [ID(2), '2026-12-21T01:00'], [ID(3), '2026-12-21T00:45']]);        // both candles, in order, once it is there
  const R = new Rows(900), live: any[] = []; for (let x = D0 - 2 * DAY; x + 300 <= t + 300; x += 300) live.push(row(x)); R.addFile(published(D0, ['15m']).contract!.docs['15m'][0]); R.addLive(live, null); const oi = R.on([t - 1800, t - 900], false).oi as number[];
  assert.ok(Math.abs(w.last.find(f => f.alert_id === ID(3)).values.value - (oi[1] / oi[0] - 1) * 100) < 1e-9);                                                                              // with its own last reading, not the one 5 minutes older (A5-2-F5: 0.065 % for 0.283 %)
  const z = new World(), p2 = z.redis.pipeline; z.redis.pipeline = async cmds => (await p2(cmds)).map((r: any, k: number) => /derivatives/.test(String(cmds[k][1])) ? r.map((x: string, i: number) => i % 2 && Number(r[i - 1]) === t - 300 ? JSON.stringify(Object.assign(JSON.parse(x), { 9: null, 11: null })) : x) : r) as any;
  z.feed(alert(2, '5m', over(contract('DV03', 'oi'), 0))); await z.at(t - 100); assert.deepEqual(await z.at(t + 800), []); assert.deepEqual((await z.at(t + 905)).map(x => x[1]), ['2026-12-21T01:00', '2026-12-21T01:05']);      // after 15 minutes the later ones go on without it
});

test('an old price is never the price now: Redis away, its writer silent, a hole, a coin whose candle nobody closes', async () => {
  const t = D0 + 14 * 3600, high = over({ kind: 'price', field: 'close' }, 0);
  for (const [why, set] of [['live_down', (w: World) => { w.away = true }], ['live_stopped', (w: World) => { w.silent = t - 3500 }], ['live_gap', (w: World) => { w.hole = true }]] as [string, (w: World) => void][]) {
    const w = new World(); set(w); w.feed(alert(1, '1h', high, 'once'), alert(2, '1D', high, 'bar'), alert(3, '5m', high, 'minute'), alert(4, '1h', over(contract('DV03', 'oi'), 0)));
    assert.deepEqual(await w.at(t + 30), why === 'live_gap' ? [[ID(2), '2026-12-21']] : [], why);                                    // the hole is in the hours: the day has none assert.deepEqual([1, 2, 3].map(k => w.why(k)), why === 'live_gap' ? ['live_gap', null, 'live_gap'] : [why, why, why]);                               // A5-1-F1: it rang on yesterday's close, or on one 40 days old
    w.away = false; w.hole = false; w.silent = Infinity; assert.deepEqual((await w.at(t + 200)).filter(x => x[0] !== ID(4)).map(x => x[0]).sort(), [ID(1), ID(2), ID(3)].filter(k => why !== 'live_gap' || k !== ID(2)));       // the price is there again: the ones that hold ring, for the candle of now
    assert.ok([1, 2, 3].every(k => w.why(k) === null)); assert.ok(w.last.every(f => /2026-12-21/.test(f.bar_time)));
  }
  const w = new World(); w.feed(alert(1, '1h', high, 'minute')); assert.equal((await w.at(t + 30)).length, 1); w.silent = t + 40; let rang = 0; for (let x = t + 60; x < t + 6 * 3600; x += 60) rang += (await w.at(x)).length; assert.ok(rang <= 3, `rang ${rang} times on a price that had stopped (360 in six hours, A5-1-F5)`); assert.equal(w.why(1), 'live_stopped');
});

test('a coin that is not there is its own trouble: the others are read, and it is told', async () => {
  const w = new World(), bad = 'CRYPTO:AAA', high = over({ kind: 'price', field: 'close' }, 0), t = D0 + 5 * 3600; w.gone.add(bad);
  w.feed(alert(1, '1h', high, 'bar', bad), ...['BTC', 'ETH', 'SOL', 'XRP'].map((c, k) => alert(2 + k, '1h', high, 'bar', `CRYPTO:${c}`)));
  assert.equal((await w.at(t + 30)).length, 4); assert.deepEqual([w.why(1), w.why(2)], ['no_data', null]); assert.ok(w.source.filesGate.open(w.now * 1000)); const reads = w.reads; for (let k = 1; k < 10; k++) await w.at(t + 30 + 15 * k); assert.equal(w.reads, reads);      // A5-5-F1: five of eight coins never rang
  const z = new World(); z.filesAway = true; z.feed(alert(1, '1h', high)); await z.at(t); assert.equal(z.why(1), 'files_down'); assert.ok(!z.source.filesGate.open(z.now * 1000));
  assert.equal(await w.ev.lacking(bad, '1h', [{ kind: 'test', test: high }] as any), 'There are no 1h candles of AAA to read.'); assert.equal(await w.ev.lacking(T, '1h', [{ kind: 'test', test: high }] as any), null);
  const many = over(contract('DV05', 'long_beyond', { ref: 'Percentile', ref_len: 300 }), .5); assert.match((await w.ev.lacking(T, '1D', [{ kind: 'test', test: many }] as any))!, /BTC has 30 candles on 1D, too few/); assert.equal(await w.ev.lacking(T, '5m', [{ kind: 'test', test: many }] as any), null);
  const q = new World(); q.contract = false; assert.match((await q.ev.lacking(T, '1h', [{ kind: 'test', test: over(contract('DV05', 'long'), 0) }] as any))!, /has no futures contract/);
  const held = w.source.size; w.source.sweep(w.now * 1000 + 601_000); assert.ok(held > 3 && w.source.size === 0);                                                                              // what nobody reads is let go (A5-5-F2)
});

test('a running week or month is no part of the last one that closed', async () => {
  const w = new World(); w.midnight = D0 + 3 * DAY; w.now = D0 + 3 * DAY + 9 * 3600; const f = await w.source.frame(T, '1W', 'reading', w.now * 1000, new Map()), c = await import('../src/conditions.ts');
  assert.equal(f.keys.at(-1), '2026-12-14'); const R = new Rows(DAY), live: any[] = []; for (let x = D0 - 7 * DAY; x < D0; x += 300) live.push(row(x)); R.addLive(live, null); const want = R.on([D0 - 7 * DAY], true);
  for (const [id, o, col, p] of [['DV05', 'long', 'lo', { unit: 'Coins' }], ['DV01', 'delta', 'f', { show: 'Per candle', unit: 'Coins' }], ['DV03', 'oi', 'oi', { unit: 'Coins' }], ['DV06', 'ls', 'ls', { show: 'Ratio' }]] as [string, string, string, any][]) {
    const got = c.readCondition(f.calc, checkConditions([{ kind: 'test', test: over(contract(id, o, p), -1e30) }], undefined, true).conditions[0], 'c', { prev: {} }).value!; assert.ok(Math.abs((got[got.length - 1] as number) - Math.abs((want as any)[col][0]) * (o === 'delta' ? Math.sign((want as any)[col][0]) : 1)) < 1e-6 * Math.abs((want as any)[col][0]), `${id}: ${got[got.length - 1]} ${(want as any)[col][0]}`);      // A5-2-F1: 318M for a week the chart drew at 187M
  }
});

test('a sum whose first candle moves on has no fixed level; its own line and how far it moves have', () => {
  const v = (tf: string, test: any) => validateBody({ ticker: T, timeframe: tf, conditions: [{ kind: 'test', test }] }) as any, cvd = contract('DV01', 'cvd', { show: 'Cumulative' }), obv = { kind: 'indicator', indicator: 'I40', output: 'obv', params: {} };
  for (const x of [cvd, obv]) { assert.match(v('1h', over(x, 500)).error.message, /its height changes when an old month goes/); assert.equal(v('1D', over(x, 500)).ok, true); assert.equal(v('1h', { kind: 'value', metric: { kind: 'transform', fn: 'change', of: x, args: { bars: 3 } }, op: 'ge', value: 100 }).ok, true) }
  assert.equal(v('1h', over(contract('DV01', 'above', { show: 'Cumulative' }), .5)).ok, true); assert.match(v('5m', { kind: 'event', within: 1, signal: { lhs: cvd, op: 'crosses_above', rhs: { value: 1 } } }).error.message, /its height changes/);
});

test('a week of a coin ends with its Sunday, a month with its last day', async () => {
  assert.equal(periodEndUtc('2026-12-21', '1W'), D0 + 7 * DAY); assert.equal(periodEndUtc('2026-12-01', '1M'), Date.UTC(2027, 0, 1) / 1000);
  const w = new World(); w.midnight = D0 + 5 * DAY; w.feed(alert(1, '1W', over({ kind: 'price', field: 'close' }, 0)), alert(2, '1W', over(contract('DV03', 'oi'), 0)));
  assert.deepEqual((await w.at(D0 + 5 * DAY + 3600)).map(x => x[0]), [ID(2)]); assert.deepEqual(await w.at(D0 + 6 * DAY + 100), []);                       // Friday and Saturday have passed: a share's week would be over
  w.midnight = D0 + 6 * DAY; assert.deepEqual((await w.at(D0 + 7 * DAY + 90)).map(x => x[0]).sort(), [ID(1), ID(2)]); assert.deepEqual(await w.at(D0 + 7 * DAY + 400), []);
});

test('a hole, a source that is away and a coin without a contract', async () => {
  const w = new World(); w.hole = true; const t = D0 + 5 * 3600 + 100, f = async (c = false) => (await w.source.frame(T, '1h', c ? 'reading' : null, t * 1000, new Map())); w.now = t;
  assert.equal((await f())!.keys.at(-1), '2026-12-21T00:00'); assert.deepEqual([...w.source.gaps], [`${T}|1h`]);        // up to the hole, never over it
  w.hole = false; assert.equal((await f())!.keys.at(-1), '2026-12-21T05:00'); assert.equal((await f(true))!.keys.at(-1), '2026-12-21T04:00'); assert.equal(w.source.gaps.size, 0);
  w.away = true; assert.equal((await f())!.keys.at(-1), '2026-12-20T23:00'); assert.equal((await f(true))!.keys.at(-1), '2026-12-21T04:00');      // the contract's is kept until the next 5 minutes close
  assert.equal((await w.source.frame(T, '1h', 'reading', (t + 400) * 1000, new Map()))!.keys.at(-1), '2026-12-20T23:00');
  const q = new World(); q.contract = false; q.now = t; await assert.rejects(q.source.frame(T, '1h', 'flow', t * 1000, new Map()), (e: any) => e instanceof BlindError && e.why === 'no_contract'); assert.ok(await q.source.frame(T, '1h', null, t * 1000, new Map()));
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
