/* EXEC-BREAKOUT-ALERTS (the user 2026-12-31: "Oke, tambah alert juga"; "Jangan sampai ketika alert harusnya trigger tapi tidak trigger, ataupun alert trigger di titik yang salah"): the alerts of a share's
   Exhaustion, Breakout Quality and Absorption, played day by day through the engine with made-up files:
   - each output rings on every day its pane marks, once, and on no other: what the prices tell at the close, what reads the brokers and HAKA/HAKI when both are published for that day, however late one is;
   - never on a candle that is still forming; a week counts as the page's week; the settings are the page's own;
   - what could never ring, a timeframe it is not read on, the other market's indicator: refused, with the reason. */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { brokerColumns } from '../../backtest-worker/tests/lookahead/fixture.ts';
import { flowRows, tradeFlow } from '../../edge-bff/terminal/src/calc/flow.ts';
import '../../edge-bff/terminal/src/calc/edgeIndicators.ts';
import { ALERT_OUTPUTS, SHARE_ROWS, TRADE_IDS } from '../../edge-bff/terminal/src/app/lab/deriv/alertOutputs.ts';
import { shareBreakout } from '../../edge-bff/terminal/src/app/lab/shares/breakout.ts';
import { shareAbsorption } from '../../edge-bff/terminal/src/app/lab/shares/absorption.ts';
import { shareExhaustion } from '../../edge-bff/terminal/src/app/lab/shares/exhaustion.ts';
import { shareNet } from '../../edge-bff/terminal/src/app/lab/shares/net.ts';
import { trappedBuyers } from '../../edge-bff/terminal/src/app/lab/shares/trapped.ts';
import { tradeFigures } from '../../edge-bff/terminal/src/app/lab/shares/tradeFlow.ts';
import { lineCondition, lineOps } from '../../edge-bff/terminal/src/app/alertModel.ts';
import { drawingSeries } from '../../edge-bff/shared/alert-geometry.ts';
import { aggregateRows } from '../../edge-bff/terminal/src/data/timeframe.ts';
import { checkConditions } from '../src/conditions.ts';
import { Evaluator } from '../src/loop.ts';
import { openOfKey } from '../src/live.ts';
import { validateBody } from '../src/server.ts';
import { Sites } from '../src/sites.ts';

const N = 620, ID = (k: number) => `a_${String(k).padStart(20, '0')}`, CLS = { AA: 'Institutional-heavy', BK: 'Retail-heavy', CC: 'Mixed', DD: 'Niche', EE: 'Mixed' };
let seed = 7; const rnd = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
const days: string[] = []; for (let t = Date.UTC(2025, 0, 1); days.length < N; t += 86400_000) if (![0, 6].includes(new Date(t).getUTCDay())) days.push(new Date(t).toISOString().slice(0, 10));
/** a walk with runs and turns, and a flow that mostly follows it, sometimes hard against it */
const C: number[] = [], H: number[] = [], L: number[] = [], V: number[] = [], rows: any[] = [], trade: any[] = [];
for (let i = 0, p = 1000, way = 1; i < N; i++) { if (rnd() < .12) way = -way; const was = p, r = way * .022 * rnd() + (rnd() - .5) * .03; p = Math.max(200, Math.round(p * (1 + r))); C.push(p); H.push(Math.round(Math.max(p, was) * (1 + .008 * rnd()))); L.push(Math.round(Math.min(p, was) * (1 - .008 * rnd()))); V.push(Math.round(1e6 * (1 + 3 * rnd() * rnd())));
  const worth = p * V[i], net = (rnd() < .12 ? -1 : 1) * Math.sign(r || 1) * worth * .5 * rnd() ** 2 * (rnd() < .1 ? 2 : 1); trade.push({ d: days[i], bv: worth / 2 + net / 2, sv: worth / 2 - net / 2, bl: V[i] / 2, sl: V[i] / 2, bf: 10, sf: 10 });
  for (const b of Object.keys(CLS)) for (const inv of ['Foreign', 'Domestic']) { const x = (rnd() - .5 + way * .2) * worth * .2; rows.push({ d: days[i], b, i: inv, m: 'Regular', bv: Math.max(0, x), sv: Math.max(0, -x), bl: Math.max(0, x) / (100 * p), sl: Math.max(0, -x) / (100 * p) }) } }
const F: Record<string, (c: any, p: any) => any> = { FL901: shareExhaustion, FL902: shareBreakout, FL903: shareAbsorption, FL904: trappedBuyers, FL905: shareNet, ...Object.fromEntries(TRADE_IDS.map(id => [id, tradeFigures(id)])) } as any, at = new Map(days.map((d, i) => [d, i]));
const defaults = (id: string) => Object.fromEntries(SHARE_ROWS.find(r => r.id === id)!.params.map(q => [q.k, q.def]));
/** what the page draws of all of it */
const page = (id: string, p: any) => F[id]({ rows: flowRows(rows, N, d => at.get(d) ?? -1), close: C, high: H, low: L, volume: V, trade: tradeFlow(trade, N, d => at.get(d) ?? -1), classification: CLS }, { ...defaults(id), ...(id === 'FL903' ? { show: 'Absorbed' } : {}) /* an alert reads the part that was held, whose view has the reference line (EXEC UD1184) */, ...p });

class World { price = N; broker = N; trades = N; live: any[] = []; now = 0;
  sites = new Sites(); private v = 0;
  hist = { history: (ticker: string, tf: string, flow: boolean, trades?: boolean) => { if (tf !== 'D') return Promise.resolve(null); const n = this.price, cut = <T>(x: T[]) => x.slice(0, n); const has = trade.slice(0, this.trades), col = (k: string) => Float64Array.from(has, x => x[k]);
    return Promise.resolve({ dates: cut(days), bars: { O: cut(C), H: cut(H), L: cut(L), C: cut(C), V: cut(V) } as any, generated: `${n}:${this.broker}:${this.trades}`, broker: flow ? { columns: brokerColumns(rows.filter(r => r.d < (days[this.broker] ?? '9'))) } : null, ...(trades ? { trade: { dates: has.map(x => x.d), bv: col('bv'), sv: col('sv'), bl: col('bl'), sl: col('sl'), bf: col('bf'), sf: col('sf') } } : {}) } as any) }, classification: () => Promise.resolve(CLS) };
  ev = new Evaluator(this.sites, this.hist as any, { read: (tf: string, t: string) => Promise.resolve(tf === 'D' && t === 'AAAA' ? this.live : []) }, { now: () => this.now });
  feed(list: any[]) { this.sites.exchange('beta', `v${++this.v}`, list, []); assert.equal(this.sites.alerts('beta').find(a => a.error)?.error, undefined) }
  async read() { await this.ev.cycle(); const f = this.sites.exchange('beta', `v${this.v}`, null, []).firings; this.sites.exchange('beta', `v${this.v}`, null, f.map(x => x.firing_id)); return f }
}
const ref = (indicator: string, output: string, params: any = {}) => ({ kind: 'contract', indicator, output, params });
const rings = (lhs: any) => ({ kind: 'event', signal: { op: 'crosses_above', lhs, rhs: { value: .5 } }, within: 1 }), above = (lhs: any, value: number) => ({ kind: 'state', lhs, op: 'gt', rhs: { value } });
const alert = (k: number, test: any, trigger: string, timeframe = '1D') => ({ alert_id: ID(k), ticker: 'AAAA', timeframe, trigger, state: null, conditions: [{ kind: 'test', test }] });
const evening = (i: number, clock = 'T17:00:00+07:00') => Date.parse(days[i] + clock), FROM = 200;
/** the days an output says yes, from the pane */
const marked = (id: string, k: string, p: any, raw = page(id, p)) => { const o = ALERT_OUTPUTS[id].find(x => x.k === k)!, v = o.from(raw, { ...defaults(id), ...p }); return days.filter((_, i) => i > FROM && v[i] !== null && (o.kind === 'value' ? v[i]! > 0 : v[i] === 1)) };

test('what the prices of a share tell: each output rings at the close of every day its pane marks, once, and on no other', async () => {
  const w = new World(), sets = [{}, { level_by: 'V2 Structure' }, { len: 8, hold: 2, retest_away: .2, retest_atr: .5 }], list: [string, any, string[]][] = [];
  for (const p of sets) for (const o of ALERT_OUTPUTS.FL902) if (!o.day) list.push([o.k, p, marked('FL902', o.k, p)]);
  w.price = FROM + 1; w.now = evening(FROM); w.feed(list.map(([k, p], i) => alert(i, rings(ref('FL902', k, p)), i % 2 ? 'bar_close' : 'bar'))); await w.read(); const got = list.map(() => [] as string[]);
  for (let i = FROM + 1; i < N; i++) {
    /* the day runs: its price stands above everything, then below everything: no alert of these is judged on it */
    for (const c of [C[i] * 2, C[i] * .4]) { w.live = [{ b: openOfKey(days[i]) + 32400, key: days[i], o: c, h: c, l: c, c, v: 1, closedMs: null, p: openOfKey(days[i - 1]) + 32400, seq: c }]; w.now = evening(i, 'T14:00:00+07:00'); assert.equal((await w.read()).length, 0, `${days[i]}: a day that still runs`) }
    w.live = [{ b: openOfKey(days[i]) + 32400, key: days[i], o: C[i], h: H[i], l: L[i], c: C[i], v: V[i], closedMs: evening(i, 'T16:30:00+07:00'), p: openOfKey(days[i - 1]) + 32400, seq: 9 }]; w.now = evening(i, 'T16:30:20+07:00');
    for (const f of await w.read()) { assert.ok(!f.log_only && !f.late); got[+f.alert_id.slice(2)].push(f.bar_time) }
    w.live = []; w.price = i + 1; w.now = evening(i, 'T21:00:00+07:00'); assert.equal((await w.read()).length, 0, 'the published file of the evening rings nothing again');
  }
  list.forEach(([k, p, want], i) => assert.deepEqual(got[i], want, `${k} ${JSON.stringify(p)}`)); assert.ok(list.filter(x => x[2].length > 1).length > 15, list.map(x => x[2].length).join());
});

test('what reads the brokers and HAKA/HAKI rings for its own day once both files are there (the brokers alone: once theirs is), however late the second is; no day is lost and none rings twice', async () => {
  const w = new World(), ways: [string, any][] = [...TRADE_IDS.flatMap(id => [{}, { ref: 'sd', ref_sd_len: 20 }, { window: 3, ref: 'pctl', ref_pct: 80 }].map(p => [id, p] as [string, any])), ['FL58', { show: 'net', window: 1, ref: 'sd', ref_sd: 2, ref_sd_len: 100 }], ['FL58', { show: 'share', ref: 'avg' }], ['FL61', { level: 1, window: 2 }], ['FL905', { window: 1, usual_len: 20 }], ['FL901', {}], ['FL901', { mark: 2, scope: 'all', investors: ['Domestic'] }], ['FL901', { mark: 2, scope: 'selected', brokers: ['BK:F', 'AA:D'] }], ['FL902', {}], ['FL902', { mark: 2, len: 8, window: 3 }], ['FL903', {}], ['FL903', { roll: 3, big_pct: 70, scope: 'selected', brokers: ['@retail:FD'] }], ['FL903', { band: 'Bollinger Bands' }], ['FL903', { band: 'Bollinger Bands', band_len: 10, band_sd: 1.5, scope: 'selected', brokers: ['@retail:FD'] }], ['FL904', {}], ['FL904', { days: 20, limit: 70, investors: ['Foreign'] }], ['FL904', { days: 30, limit: 75, scope: 'selected', brokers: ['CC', 'AA'] }]], list: [string, string, any, string[]][] = [];
  for (const [id, p] of ways) { const raw = page(id, p); for (const o of ALERT_OUTPUTS[id]) if (o.day && (!o.when || o.when({ ...defaults(id), ...p }))) list.push([id, o.k, p, marked(id, o.k, p, raw)]) }
  w.price = w.broker = w.trades = FROM + 1; w.now = evening(FROM); const tests = list.map(([id, k, p]) => { const kind = ALERT_OUTPUTS[id].find(o => o.k === k)!.kind; return kind === 'event' ? rings(ref(id, k, p)) : above(ref(id, k, p), kind === 'value' ? 0 : .5) });
  w.feed(tests.map((t, i) => alert(i, t, 'bar'))); await w.read(); const got = list.map(() => [] as string[]); let early = 0;
  /* the two files of a day come apart, in either order, and now and then several days at once */
  for (let i = FROM + 1; i < N; i++) { w.price = i + 1; if (i % 7 !== 3 && i % 7 !== 4) { if (i % 2) w.broker = i + 1; else w.trades = i + 1 } w.now = evening(i, 'T21:00:00+07:00'); const read = async () => { for (const f of await w.read()) { assert.equal(f.data_date, f.bar_time); const both = list[+f.alert_id.slice(2)][0] !== 'FL904', day = at.get(f.bar_time)!; assert.ok(day < (both ? Math.min(w.broker, w.trades) : w.broker)); early += +(!both && day >= w.trades); got[+f.alert_id.slice(2)].push(f.bar_time) } }; await read(); if (i % 7 !== 3 && i % 7 !== 4) { w.broker = w.trades = i + 1; w.now += 3600_000; await read() } }
  w.broker = w.trades = N; w.now += 60_000; for (const f of await w.read()) got[+f.alert_id.slice(2)].push(f.bar_time);
  list.forEach(([id, k, p, want], i) => assert.deepEqual(got[i], want, `${id}.${k} ${JSON.stringify(p)}`)); for (const id of Object.keys(F)) assert.ok(list.some(x => x[0] === id && x[3].length > 2), id); assert.ok(early > 20, 'Trapped Buyers waits for no HAKA/HAKI (ERRORS M1968)');
});

test('a week: read as the page folds it, when the week has closed', async () => {
  const w = new World(), W = aggregateRows(days.map((d, i) => ({ d, o: C[i], h: H[i], l: L[i], c: C[i], v: V[i] })) as any, 'W') as any[], raw = shareBreakout({ rows: flowRows([], W.length, () => -1), close: W.map(x => x.c), high: W.map(x => x.h), low: W.map(x => x.l), volume: W.map(x => x.v) } as any, { ...defaults('FL902'), len: 5 });
  const want = ['new_up', 'new_dn', 'failed_up', 'failed_dn'].map(k => { const v = ALERT_OUTPUTS.FL902.find(o => o.k === k)!.from(raw, {}); return W.flatMap((x, i) => v[i] === 1 && x.d > days[FROM] ? [String(x.d)] : []) }), got = want.map(() => [] as string[]);
  w.price = FROM + 1; w.now = evening(FROM); w.feed(['new_up', 'new_dn', 'failed_up', 'failed_dn'].map((k, i) => alert(i, rings(ref('FL902', k, { len: 5 })), 'bar_close', '1W'))); for (let i = FROM; i < N; i++) { w.price = i + 1; w.now = evening(i); for (const f of await w.read()) if (f.bar_time > days[FROM]) got[+f.alert_id.slice(2)].push(f.bar_time) }
  assert.ok(want.flat().length > 5, String(want.flat().length)); const last = String(W.at(-1).d); got.forEach((g, i) => assert.deepEqual(g.filter(x => x < last), want[i].filter(x => x < last)));
});

test('refused, each with its reason: another timeframe, the other market, a setting that is none, and what could never ring', async () => {
  const ask = (test: any, timeframe = '1D', ticker = 'AAAA') => validateBody({ ticker, timeframe, conditions: [{ kind: 'test', test }] }) as any, says = (x: any) => x.ok ? 'ok' : x.error.message;
  const price = ask(rings(ref('FL902', 'new_up'))); assert.deepEqual([price.ok, price.reads_flow, price.reads_bars, price.reads_contract], [true, false, true, true]); assert.ok(!('legend' in price.conditions[0].test.lhs.params) && !('mark_style' in price.conditions[0].test.lhs.params));
  const day = ask(rings(ref('FL902', 'strong_up'))); assert.deepEqual([day.ok, day.reads_flow, day.reads_bars], [true, true, false]); for (const id of ['FL901', 'FL903', 'FL904']) assert.ok(ask(above(ref(id, ALERT_OUTPUTS[id][0].k), .5)).reads_flow);
  assert.equal(says(ask(rings(ref('FL902', 'new_up')), '1W')), 'ok'); assert.match(says(ask(rings(ref('FL902', 'new_up')), '15m')), /timeframe is one of 1D, 1W, 1M/); assert.match(says(ask(rings(ref('FL902', 'new_up')), '1D', 'CRYPTO:BTC')), /DV21/); assert.match(says(ask(rings(ref('DV21', 'new_up')))), /belongs to a coin/);
  for (const [p, why] of [[{ hold: 0 }, /hold is a whole number from 1/], [{ level_by: 'V3' }, /level_by is one of/], [{ boards: ['Moon'] }, /boards is a list/], [{ brokers: ['a!'] }, /brokers holds/], [{ what: 1 }, /no setting/]] as const) assert.match(says(ask(rings(ref('FL902', 'new_up', p)))), why);
  assert.match(says(ask(rings(ref('FL902', 'strong_up', { on_flow: false, on_vol: false, on_foreign: false })))), /can count 2 of its supports/); assert.match(says(ask(rings(ref('FL901', 'mark_b', { scope: 'all', mark: 5 })))), /4 of its signs/); assert.match(says(ask(rings(ref('FL903', 'large_l', { scope: 'selected' })))), /none is chosen/); assert.match(says(ask(rings(ref('FL903', 'large_l', { band: 'Bollinger Bands', band_len: 5 })))), /2 standard deviations of only 5 days, which no day can pass/); assert.equal(ask(rings(ref('FL903', 'large_s', { band: 'Bollinger Bands', band_len: 6 }))).ok, true); assert.match(says(ask(rings(ref('FL902', 'retest_up', { retest: false })))), /no "retest_up"/);
  const w = new World(); w.now = evening(N - 1); w.trades = 0; const c = checkConditions([{ kind: 'test', test: rings(ref('FL903', 'large_l')) }]).conditions; assert.match((await w.ev.lacking('AAAA', '1D', c))!, /no day with both/); const c4 = checkConditions([{ kind: 'test', test: above(ref('FL904', 'lost_pct'), 50) }]).conditions; assert.equal(await w.ev.lacking('AAAA', '1D', c4), null, 'it reads no HAKA/HAKI'); w.trades = N; assert.equal(await w.ev.lacking('AAAA', '1D', c), null);
  /* Trapped Buyers: nobody chosen is refused on each of its outputs; the kinds read are those of the chosen brokers, where they bring them (ERRORS M1966, M1967) */
  for (const o of ALERT_OUTPUTS.FL904) assert.match(says(ask(above(ref('FL904', o.k, { scope: 'selected' }), .5))), /none is chosen/, o.k); const sel = (k: string, brokers: string[], more = {}) => says(ask(above(ref('FL904', k, { scope: 'selected', brokers, ...more }), 50)));
  for (const k of ['lost_f', 'lost_d']) { assert.match(sel(k, ['AK:F']), new RegExp(`no "${k}"`)); assert.equal(sel(k, ['AK:F', 'BK:D'], { investors: ['Domestic'] }), 'ok'); assert.equal(sel(k, ['AK']), 'ok') } assert.equal(sel('lost_pct', ['AK:F'], { investors: ['Domestic'] }), 'ok'); assert.ok(!('show' in ask(above(ref('FL904', 'lost_pct', { show: 'split' }), 50)).conditions[0].test.lhs.params), 'how it is drawn is no part of it (ERRORS M1969)');
});

/* the audit of 2026-12-31 (three agents), each finding as it was shown */
test('a day whose second file comes after the next day\'s is read when it comes, for that day, once (ERRORS M1836)', async () => {
  const raw = page('FL903', {}), v = ALERT_OUTPUTS.FL903.find(o => o.k === 'large_l')!.from(raw, {}), hit = v.findIndex((x, i) => i > FROM && x === 1 && v[i + 1] !== 1), w = new World(), lost = [trade[hit]]; assert.ok(hit > 0);
  w.price = w.broker = w.trades = hit; w.now = evening(hit); w.feed([alert(1, rings(ref('FL903', 'large_l')), 'bar')]); await w.read(); trade.splice(hit, 1);
  try { w.price = w.broker = hit + 2; w.trades = hit + 1; w.now = evening(hit + 1); assert.deepEqual(await w.read(), [], 'the next day is whole, this one is not'); assert.deepEqual((w.sites.alerts('beta')[0].state as any).open, [days[hit]]) } finally { trade.splice(hit, 0, ...lost) }
  w.trades = hit + 2; w.now += 3600_000; const f = await w.read(); assert.deepEqual(f.map(x => [x.bar_time, x.data_date]), [[days[hit], days[hit]]]); assert.equal((w.sites.alerts('beta')[0].state as any).open, undefined); w.price = w.broker = w.trades = hit + 3; w.now = evening(hit + 2); assert.ok((await w.read()).every(x => x.bar_time !== days[hit]));
  /* a state handed back by edge-bff keeps what is waited for, the newest ten */
  const { stateOf } = await import('../src/engine.ts'); assert.deepEqual(stateOf({ v: 1, day: 'd', open: ['a', 'b'] }), { v: 1, day: 'd', open: ['a', 'b'] }); assert.equal(stateOf({ v: 1, open: Array.from({ length: 30 }, (_, i) => String(i)) })!.open!.length, 10); assert.equal(stateOf({ v: 1, open: [1] })!.open, undefined);
});

test('with a second condition: read with the day\'s files, all of it on that day; told also when the engine was away over the close (ERRORS M1837, M1839)', async () => {
  const v = ALERT_OUTPUTS.FL902.find(o => o.k === 'strong_up')!.from(page('FL902', {}), {}), hit = v.findIndex((x, i) => i > FROM && x === 1), two = (k: number, a: any, trigger: string) => ({ ...alert(k, a, trigger), conditions: [{ kind: 'test', test: a }, { kind: 'test', test: rings(ref('FL902', 'strong_up')) }] });
  const both = [two(1, above({ kind: 'price', field: 'close' }, 1), 'bar'), two(2, above({ kind: 'price', field: 'close' }, 1), 'once'), two(3, rings(ref('FL902', 'new_up')), 'bar'), two(4, above({ kind: 'price', field: 'close' }, 1e9), 'bar')]; for (const a of both) { const r = validateBody({ ticker: 'AAAA', timeframe: '1D', conditions: a.conditions }) as any; assert.deepEqual([r.ok, r.reads_flow, r.reads_bars, r.line_gap], [true, true, false, false]) }
  for (const back of ['T17:00:00+07:00', 'T21:00:00+07:00']) { const w = new World(); w.price = w.broker = w.trades = hit; w.now = evening(hit - 1); w.feed(both); await w.read(); w.price = w.broker = w.trades = hit + 1; w.now = evening(hit, back); const f = await w.read(); assert.deepEqual(f.map(x => [+x.alert_id.slice(2), x.data_date, !!x.log_only]).sort(), [[1, days[hit], false], [2, days[hit], false], [3, days[hit], false]], back) }
  /* what holds or happens tells no figure */
  const w = new World(); w.price = w.broker = w.trades = hit; w.now = evening(hit - 1); w.feed([both[2], alert(5, above(ref('FL903', 'took_l'), 0), 'bar')]); await w.read(); for (let i = hit; i < hit + 6; i++) { w.price = w.broker = w.trades = i + 1; w.now = evening(i); for (const x of await w.read()) if (+x.alert_id.slice(2) === 3) assert.deepEqual([x.values.value, x.values.target], [null, null]); else assert.ok(x.values.value! > 0) }
});

/* EXEC-TRADE-FLOW-IND UD641: every basic condition on every figure of a Trade Flow indicator, and a horizontal line in its pane, is taken and read; the limits a setting has are refused by name */
test('every basic condition on a Trade Flow figure, a line drawn in its pane included, is taken and read (UD641)', async () => {
  const conds: any[] = [], line = { type: 'horizontal-line', points: [{ time: days[300], price: 1 }], style: {} };
  for (const id of TRADE_IDS) for (const o of ALERT_OUTPUTS[id]) if (o.kind === 'value' && (!o.when || o.when({ ...defaults(id), show: 'imb' }))) { const source: any = ref(id, o.k);
    for (const x of lineOps(source, o.unit)) if (!x.off || /percent move/.test(x.off)) conds.push(lineCondition({ source, op: x.op, target: { value: 1 }, upper: { value: 2 }, lower: { value: -2 }, amount: 1, bars: 3 }));
    conds.push(lineCondition({ source, op: 'crosses', target: ref(id, o.k, { window: 9 }) as any }), { kind: 'drawing', subject: source, op: 'crosses', drawing: { set_id: 'pane_0123456789abcdef', drawing_id: 'h' }, geometry: line }) }
  const w = new World(); w.now = evening(N - 1); w.feed(conds.map((c, i) => ({ alert_id: ID(i), ticker: 'AAAA', timeframe: '1D', trigger: 'bar', state: null, conditions: [c] }))); const r = await w.ev.cycle(); assert.deepEqual([r!.alerts, r!.read, r!.failed], [conds.length, conds.length, 0]); assert.ok(conds.length > 100, String(conds.length));
  assert.deepEqual(w.sites.alerts('beta').filter(a => a.blind).map(a => a.alert_id), [], 'each has a figure on the newest day');
  const says = (x: any) => x.ok ? 'ok' : x.error.message, ask = (test: any, timeframe = '1D') => validateBody({ ticker: 'AAAA', timeframe, conditions: [{ kind: 'test', test }] }) as any;
  const a = ask(above(ref('FL58', 'net'), 0)); assert.deepEqual([a.ok, a.reads_flow, a.reads_bars], [true, true, false]); assert.match(says(ask(above(ref('FL58', 'value_out'), .5))), /no "value_out"/); assert.equal(says(ask(above(ref('FL58', 'value_out', { ref: 'sd' }), .5))), 'ok'); assert.match(says(ask(above(ref('FL58', 'value_above', { ref: 'sd', show: 'value' }), .5))), /no "value_above"/);
  for (const [p, why] of [[{ show: 'moon' }, /show is one of imb, share, value, net/], [{ window: 251 }, /window is a whole number from 1 to 250/], [{ plot: 'line' }, null], [{ boards: ['Regular'] }, /no setting "boards"/]] as [any, RegExp | null][]) why ? assert.match(says(ask(above(ref('FL58', 'net', p), 0))), why) : assert.equal(says(ask(above(ref('FL58', 'net', p), 0))), 'ok');
});

/* ERRORS M2073 (the user 2027-01-02, of a line drawn in the Trade Flow pane: "crossing alert = alert akan trigger?"): a line is judged at the height the figure is drawn at, and told as the figure it is */
test('a line drawn in a pane rings when the drawn figure crosses it, in every view; what was sold below zero, a part of a hundred around its middle', async () => {
  const views: [string, string, any, [number, number]][] = [['FL58', 'net', { show: 'net' }, [1, 0]], ['FL58', 'imb', { show: 'imb' }, [1, 0]], ['FL58', 'share', { show: 'share' }, [1, 0]], ['FL58', 'sell', { show: 'value' }, [-1, 0]], ['FL59', 'down', {}, [1, 0]], ['FL903', 'took_s', { show: 'Absorbed' }, [1, 0]], ['FL903', 'took_l', { show: 'Absorbed' }, [-1, 0]] /* bought above zero (EXEC UD1184) */, ['FL904', 'lost_pct', {}, [1, -50]]], asked: any[] = [], wants: { days: string[]; v: (number | null)[]; line: (number | null)[]; height: number[]; name: string }[] = [];
  for (const [id, k, p, height] of views) { const o = ALERT_OUTPUTS[id].find(x => x.k === k)!, all = { ...defaults(id), ...p }, v = o.from(page(id, p), all), at = v.map(x => x === null ? null : height[0] * x + height[1]); assert.deepEqual(o.pane ? o.pane(all) : [1, 0], height, `${id} ${k}`);
    const some = at.slice(FROM).filter((x): x is number => x !== null).sort((a, b) => a - b); for (const y of [some[some.length >> 1], some[some.length >> 2]]) for (const geometry of [{ type: 'horizontal-line', points: [{ time: days[FROM], price: y }], style: {} }, { type: 'trend-line', points: [{ time: days[FROM - 60], price: y }, { time: days[FROM], price: y + (some[Math.floor(some.length * .6)] - y) / 7 }], style: {} }]) { const line = drawingSeries(geometry as any, days)!.value as (number | null)[];
      for (const op of ['crosses_above', 'crosses_below']) { const want = days.filter((_, i) => { if (i <= FROM + 1) return false; const [a, b, L, M] = [at[i - 1], at[i], line[i - 1], line[i]]; return a !== null && b !== null && Number.isFinite(L) && Number.isFinite(M) && (op === 'crosses_above' ? a <= L! && b > M! : a >= L! && b < M!) });
        wants.push({ days: want, v, line, height, name: `${id} ${k} ${geometry.type} ${op}` }); asked.push({ ...alert(asked.length, {}, 'bar'), conditions: [{ kind: 'drawing', subject: ref(id, k, p), op, drawing: { set_id: 'pane_0123456789abcdef', drawing_id: 'h', ...(height[0] === 1 && !height[1] ? {} : { height }) }, geometry }] }) } } }
  const w = new World(), got = asked.map(() => [] as string[]); w.price = w.broker = w.trades = FROM + 2; w.now = evening(FROM + 1); w.feed(asked); await w.read();
  for (let i = FROM + 2; i < N; i++) { w.price = w.broker = w.trades = i + 1; w.now = evening(i); for (const f of await w.read()) { const n = +f.alert_id.slice(2), { v, line, height } = wants[n], j = days.indexOf(f.bar_time), near = (a: number, b: number) => Math.abs(a - b) <= 1e-9 * (1 + Math.abs(b)); got[n].push(f.bar_time);
    assert.ok(near(f.values.value as number, v[j]!), 'told as the figure it is'); assert.ok(near(height[0] * (f.values.target as number) + height[1], line[j]!), 'and the line in the same unit') } }
  wants.forEach((x, n) => assert.deepEqual(got[n], x.days, x.name)); assert.ok(wants.flatMap(x => x.days).length > 1000 && wants.filter(x => !x.days.length).length < 9 /* nothing of a flow is held on half of the days: a line at its middle is passed one way alone */, String(wants.map(x => x.days.length)));
  const bad = validateBody({ ticker: 'AAAA', timeframe: '1D', conditions: [{ kind: 'drawing', subject: ref('FL58', 'net'), op: 'crosses', drawing: { set_id: 'pane_0123456789abcdef', drawing_id: 'h', height: [0, 50] }, geometry: { type: 'horizontal-line', points: [{ time: days[9], price: 1 }] } }] }) as any; assert.match(bad.error.message, /height is where the figure stands/);
});
