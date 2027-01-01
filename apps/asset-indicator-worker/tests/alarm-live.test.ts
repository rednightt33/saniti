/* Alarms on data that comes as it does in Railway: a candle first, the contract seconds later, its open interest and its accounts a minute later, a hole now and then, and a reader that is away for a while. What rings is what the
   rehearsal counts (a second reading of 2026-12-28 found 27 rings rehearsed and none live, for the late values were judged before they came). */
import { after, test } from 'node:test';
import assert from 'node:assert/strict';
import type { Alarm } from '../src/alarm.ts';
import { STEP } from '../src/bars.ts';
import { itemOf, ITEMS, MARKS } from '../src/catalog.ts';
import type { Room } from '../src/room.ts';
import { contractOf, START, walk } from './fakes.ts';
import { A, B, closers, days, five, mkt, stand, T } from './stand.ts';
after(async () => { for (const c of closers) await c() });

const c = (indicator: string, output: string | null, compare: string, op: string, level: number | null = null) => ({ indicator, output, compare, op, level });
const al = (id: string, tf: string, ...conditions: any[]) => ({ id, tickers: [A], timeframe: tf, match: 'all', conditions }) as unknown as Alarm;
const past = (room: Room, a: Alarm, from: number): number[] => (room as any).ringsOf(a, A, 0, new Map()).at.filter((t: number) => t > from);
/** as the engine reads (apps/ai-gateway app/engine/desk.py ring): every close once, in turn */
function reader(room: Room, alarms: Alarm[]) {
  const judged = new Map<string, number>(), on = new Map<string, boolean>(), rang = new Map<string, number[]>(alarms.map(a => [a.id, []]));
  return { rang, look: (now: number) => { for (const x of room.check(alarms.map(a => ({ ...a, after: judged.get(a.id) ?? null })), now)) for (const coin of x.coins) for (const k of coin.closes) { if (k.at <= (judged.get(x.id) ?? 0)) continue; if (on.get(x.id) === false && k.met) rang.get(x.id)!.push(k.at); on.set(x.id, k.met); judged.set(x.id, k.at) } } };
}
const ALARMS = [al('oi', '5m', c('dv_open_interest', 'change', 'average', 'crosses_above')), al('accounts', '5m', c('dv_long_short', 'ls', 'sd', 'above', 0)), al('flow', '5m', c('dv_cvd_futures', 'delta', 'value', 'crosses_above', 0)), al('mixed', '5m', c('price', null, 'value', 'above', five.c[(T - START) / STEP + 4]), c('dv_oi_flow', 'xl', 'value', 'above', .01))];

test('values that follow their candle are waited for, and every close is judged once, also after an absence', async () => {
  const s = await stand([mkt(A)], T + 100); await s.look(); const r = reader(s.room, ALARMS); r.look(T + 100);
  for (let i = 1; i <= 16; i++) {
    const at = T + i * STEP; if (i >= 6 && i <= 8) continue;                 // nobody looks for three candles
    for (const late of [20, 80]) { s.set(at + late, 12, { readingsLate: 70 }); await s.look(); if (late === 20) { const [x] = s.room.check([ALARMS[0]], at + late)[0].coins; assert.deepEqual([x.waits, x.closes.at(-1)!.at], [true, at - STEP], 'the newest close is not judged on the value before it') } r.look(at + late) }
  }
  const got = Object.fromEntries(r.rang), all = Object.fromEntries(ALARMS.map(a => [a.id, past(s.room, a, T)])); assert.deepEqual(got, all); assert.ok(Object.values(all).every(v => v.length) && all.flow.some(t => t > T + 5 * STEP && t <= T + 8 * STEP), `rings also while nobody looked: ${JSON.stringify(Object.fromEntries(Object.entries(all).map(([k, v]) => [k, v.map(t => (t - T) / STEP)])))}`);
});
test('a value that never comes is waited for two and a half minutes, until its feed has asked for it once more, and a hole in the candles judges nothing', async () => {
  const s = await stand([mkt(A)], T + 100), read = (now: number) => s.room.check([ALARMS[1]], now)[0].coins; s.set(T + 100, 12, { readingsLate: 9_999 }); await s.look();
  assert.deepEqual([read(T + 100)[0].waits, read(T + 100)[0].closes.at(-1)!.at], [true, T - STEP]); await s.look(T + 151); assert.deepEqual([read(T + 151)[0].waits, read(T + 151)[0].closes.at(-1)!.at], [false, T]);
  s.set(T + STEP + 100, 0, { hole: T - 7200 }); await s.look(); assert.equal(s.room.coins.get(A)!.frames.get('5m')!.gap, true); assert.deepEqual(read(T + STEP + 100), []); s.set(T + 2 * STEP + 100); await s.look(); assert.equal(read(T + 2 * STEP + 100)[0].closes.at(-1)!.at, T + 2 * STEP);
  assert.deepEqual(s.room.check([{ ...ALARMS[2], after: T - 2 * STEP }], T + 2 * STEP + 100)[0].coins[0].closes.map(k => (k.at - T) / STEP), [-1, 0, 1, 2]);
});
test('a longer timeframe and another coin in one alarm: what rings live is what the rehearsal counts, across the close of an hour', async () => {
  const other = walk(77, days * 288), at = (T - START) / STEP, middle = (v: number[]) => [...v].sort((x, y) => x - y)[v.length >> 1], s = await stand([mkt(A), mkt(B, { five: other, contract: contractOf(other, 78) })], T - 5 * STEP + 100);
  const across = (v: number[]) => c('price', null, 'value', v[at + 11] > v[at - 1] ? 'above' : 'below', (v[at + 11] + v[at - 1]) / 2), H = { timeframe: '1h' }, Y = { ticker: B }, flow = c('dv_cvd_futures', 'delta', 'value', 'crosses_above', 0), all = [
    al('hour', '5m', flow, { ...across(five.c), ...H }), al('hour, contract', '5m', c('price', null, 'value', 'above', middle(five.c.slice(at - 10, at + 16))), { ...c('dv_open_interest', 'change', 'average', 'above'), ...H }),
    al('coin', '5m', flow, { ...c('price', null, 'value', 'above', middle(other.c.slice(at - 10, at + 16))), ...Y }), al('coin, contract', '5m', { ...flow, ...Y }), al('hour of the other', '5m', flow, { ...across(other.c), ...H, ...Y })];
  await s.look(); const r = reader(s.room, all); r.look(T - 5 * STEP + 100); let waited = 0;
  for (let i = -4; i <= 15; i++) for (const late of [20, 80]) { const now = T + i * STEP + late; s.set(now, 12, { readingsLate: 70 }); await s.look(); if (late === 20) waited += s.room.check([all[4]], now)[0].coins.filter(x => x.waits).length; r.look(now) }
  const got = Object.fromEntries(r.rang), want = Object.fromEntries(all.map(a => [a.id, past(s.room, a, T - 5 * STEP)])); assert.deepEqual(got, want); assert.ok(Object.values(want).every(v => v.length), JSON.stringify(Object.fromEntries(Object.entries(want).map(([k, v]) => [k, v.map(t => (t - T) / STEP)])))); assert.ok(waited > 15);
  const [no] = s.room.check([al('x', '5m', { ...c('price', null, 'value', 'above', 1), ticker: 'CRYPTO:NO' })], T); assert.deepEqual([no.coins, no.error], [[], 'CRYPTO:NO is not read any more.']);
  const p = await s.room.rehearse(all[4], 0); assert.ok(p.days >= 20 && p.calls > 10, JSON.stringify(p));
});
test('an entry rule rings live where the past has it: figures over candles, against another, long ago, after a setup, on a longer timeframe', async () => {
  const yours = walk(91, days * 288), s = await stand([mkt(A), mkt(B, { five: yours, contract: contractOf(yours, 92) })], T - 10 * STEP + 100), P = (o: string | null) => ({ indicator: 'price', output: o }), rule = (id: string, x: any) => ({ id, tickers: [A], timeframe: '5m', match: 'all', ...x }) as unknown as Alarm, over = (how: string, n: number) => ({ how, n });
  const all = [
    rule('new high', { conditions: [{ ...c('price', 'close', 'value', 'above'), than: { ...P('high'), over: over('max', 3), before: 1 } }] }),
    rule('contract', { conditions: [{ ...c('dv_open_interest', 'oi', 'value', 'above'), than: { indicator: 'dv_open_interest', output: 'oi', over: over('mean', 6) } }, { ...c('dv_cvd_futures', 'delta', 'value', 'above', 0), over: over('sum', 2), within: 3 }] }),
    rule('long ago', { conditions: [{ ...c('rsi', 'rsi', 'percentile', 'above', 60), within: 40 }, { ...c('price', null, 'value', 'above'), than: P('open') }] }),
    rule('setup', { conditions: [{ ...c('price', null, 'value', 'below'), than: { ...P('low'), setup: true } }], setup: { within: 6, conditions: [{ ...c('price', 'low', 'value', 'above'), than: { ...P('low'), before: 1 } }, c('dv_cvd_futures', 'delta', 'sd', 'above', 0)] } }),
    rule('three steps, long ago', { conditions: [{ ...c('price', null, 'value', 'below'), than: { ...P('low'), setup: true, before: 1 } }], setup: { within: 90, conditions: [{ ...c('dv_cvd_futures', 'delta', 'sd', 'above', 1), or: [c('dv_oi_flow', 'xl', 'value', 'above', 1e9)] }], setup: { within: 100, conditions: [{ ...c('rsi', 'rsi', 'percentile', 'above', 97), within: 90 }], setup: { within: 100, conditions: [{ ...c('price', null, 'value', 'below', 0), over: over('change_pct', 250) }] } } } }),
    rule('weaker than the other', { conditions: [{ ...c('price', null, 'value', 'below'), over: over('change_pct', 6), than: { ...P(null), over: over('change_pct', 6), ticker: B } }] }),
    rule('bought more than the other', { conditions: [{ ...c('dv_cvd_futures', 'delta', 'value', 'above'), than: { indicator: 'dv_cvd_futures', output: 'delta', ticker: B } }] }),
    rule('hour', { conditions: [{ ...c('dv_cvd_futures', 'delta', 'value', 'crosses_above', 0) }, { ...c('price', null, 'value', 'above'), than: { ...P('low'), over: over('min', 12), before: 1 }, timeframe: '1h' }, { ...c('price', null, 'value', 'below', 1e9), ticker: B, over: over('mean', 24) }] })];
  await s.look(); const r = reader(s.room, all); r.look(T - 10 * STEP + 100);
  for (let i = -9; i <= 28; i++) for (const late of [20, 80]) { s.set(T + i * STEP + late, 12, { readingsLate: 70 }); await s.look(); r.look(T + i * STEP + late) }
  const want = Object.fromEntries(all.map(a => [a.id, past(s.room, a, T - 10 * STEP)])); assert.deepEqual(Object.fromEntries(r.rang), want); assert.ok(Object.values(want).every(v => v.length), JSON.stringify(Object.fromEntries(Object.entries(want).map(([k, v]) => [k, v.map(t => (t - T) / STEP)]))));
  // the figures it was judged on come with it, and what stood beside them
  const [k] = s.room.check([all[0]], T + 28 * STEP + 80)[0].coins[0].closes.slice(-1), b = s.room.coins.get(A)!.frames.get('5m')!.bars, n = b.c.length - 1; assert.deepEqual([k.now[0], k.beside[0]].map(v => v!.toPrecision(6)), [b.c[n], Math.max(b.h[n - 1], b.h[n - 2], b.h[n - 3])].map(v => v.toPrecision(6)));
});
test('what became very unusual at a close: 3 deviations, past percentile 99 or 1, or a flag of its own, and not at the close before', async () => {
  const s = await stand([mkt(A), mkt(B)], T + 100); await s.look(); let seen = 0;
  for (const [tf, coins] of [['15m', [A, 'CRYPTO:NOPE', B]], ['1h', [A]]] as const) for (const x of s.room.became(coins, tf)) {
    assert.equal(x.waits, false); const own = [...new Set([...ITEMS.map(i => i.key)])], cols: Record<string, (number | null)[]> = {}; for (let i = 0; i < own.length; i += 12) Object.assign(cols, s.room.history(x.ticker, tf, own.slice(i, i + 12), 400)!.columns);
    const very = (key: string, o: any, k: number): boolean | null => {
      const all = cols[`${key}.${o.k}`], v = all?.slice(0, all.length - k); if (!v || v.at(-1) === null) return null; if (o.kind === 'flag') return v.at(-1) === 1;
      const w = v.filter((y): y is number => y !== null).slice(-itemOf(key)!.window.len), y = w.at(-1)!, m = w.reduce((a, b) => a + b, 0) / w.length, sd = Math.sqrt(w.reduce((a, b) => a + (b - m) ** 2, 0) / w.length); if (w.length < itemOf(key)!.window.len) return null;
      return Math.abs(y - m) >= 3 * sd && sd > 1e-9 * Math.abs(m) || 100 * w.filter(q => q < y).length / (w.length - 1) > 99 || 100 * (w.filter(q => q <= y).length - 1) / (w.length - 1) < 1;
    }, raised = new Set(MARKS.filter(m => m.compare === 'value' && m.level === .5).map(m => `${m.indicator}.${m.output}`));
    const want = ITEMS.filter(i => i.outs.some(o => !o.late && !o.aside && (o.kind === 'figure' || raised.has(`${i.key}.${o.k}`)) && very(i.key, o, 0) === true && very(i.key, o, 1) === false)).map(i => i.key).sort();
    assert.deepEqual(x.became.map(q => q.indicator).sort(), want, `${x.ticker} ${tf}`); seen += want.length; for (const q of x.became) assert.equal(q.source, itemOf(q.indicator)!.source);
  }
  assert.ok(seen > 0, 'some did'); assert.deepEqual(s.room.became(['CRYPTO:NOPE'], '15m'), []);
});
test('what is unusual now is what an alarm of that condition says, and how often it begins what a rehearsal counts', async () => {
  const s = await stand([mkt(A), mkt(B)], T + 100); s.room.recount(); await s.look(); assert.equal(s.room.unusual('5m').days, null, 'not counted yet'); s.room.recount(); let u = s.room.unusual('5m');
  for (let i = 0; i < 400 && u.days === null; i++) { await new Promise(ok => setTimeout(ok, 25)); u = s.room.unusual('5m') } assert.ok(u.days! >= 10, String(u.days));
  const on = u.marks.filter(m => m.now.length); assert.ok(on.length > 3 && u.marks.some(m => m.per_day! > 0));
  for (const m of u.marks.filter((_, i) => i % 9 === 0)) {
    const a = { id: 'm', tickers: null, timeframe: '5m', match: 'all', conditions: [{ indicator: m.indicator, output: m.output, compare: m.compare, op: m.op, level: m.level }] } as unknown as Alarm;
    assert.deepEqual(m.now, s.room.check([a])[0].coins.filter(x => x.closes.at(-1)!.met).map(x => x.ticker)); const p = await s.room.rehearse(a, 0), n = p.coins.reduce((q, x) => q + x.rings, 0) / p.days; assert.ok(Math.abs(m.per_day! - n) <= .1 * n + .3, `${m.indicator}.${m.output}: ${m.per_day} and ${n}`);
  }
});
test('a coin nobody trades is told from one whose feed stands still', async () => {
  const s = await stand([mkt(A)], T + 100); await s.look(); const [now] = s.room.map((T + 100) * 1000) as any[]; assert.equal(now.heard_at, s.room.coins.get(A)!.live!.through);
  s.room.coins.get(A)!.live!.through = T + 5 * STEP; assert.equal((s.room.map((T + 5 * STEP) * 1000) as any[])[0].heard_at, T + 5 * STEP); assert.ok((s.room.map((T + 5 * STEP) * 1000) as any[])[0].frames[0].closed_at <= T);
});
