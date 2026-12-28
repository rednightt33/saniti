/* Alarms on data that comes as it does in Railway: a candle first, the contract seconds later, its open interest and its accounts a minute later, a hole now and then, and a reader that is away for a while. What rings is what the
   rehearsal counts (a second reading of 2026-12-28 found 27 rings rehearsed and none live, for the late values were judged before they came). */
import { after, test } from 'node:test';
import assert from 'node:assert/strict';
import { rings } from '../src/alarm.ts';
import type { Alarm } from '../src/alarm.ts';
import { STEP } from '../src/bars.ts';
import { itemOf } from '../src/catalog.ts';
import type { Room } from '../src/room.ts';
import { START } from './fakes.ts';
import { A, closers, five, mkt, stand, T } from './stand.ts';
after(async () => { for (const c of closers) await c() });

const c = (indicator: string, output: string | null, compare: string, op: string, level: number | null = null) => ({ indicator, output, compare, op, level });
const al = (id: string, tf: string, ...conditions: any[]) => ({ id, tickers: [A], timeframe: tf, match: 'all', conditions }) as unknown as Alarm;
const past = (room: Room, a: Alarm, from: number) => { const coin = room.coins.get(A)!, f = coin.frames.get(a.timeframe)!, v = (room as any).values(coin, f, a.conditions.filter(x => x.indicator !== 'price').map(x => itemOf(x.indicator))).values; return rings(a, f.bars, v, 8640, 1500, 0).at.filter(t => t > from) };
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
test('a value that never comes is waited for two minutes, and a hole in the candles judges nothing', async () => {
  const s = await stand([mkt(A)], T + 100), read = (now: number) => s.room.check([ALARMS[1]], now)[0].coins; s.set(T + 100, 12, { readingsLate: 9_999 }); await s.look();
  assert.deepEqual([read(T + 100)[0].waits, read(T + 100)[0].closes.at(-1)!.at], [true, T - STEP]); assert.deepEqual([read(T + 121)[0].waits, read(T + 121)[0].closes.at(-1)!.at], [false, T]);
  s.set(T + STEP + 100, 0, { hole: T - 7200 }); await s.look(); assert.equal(s.room.coins.get(A)!.frames.get('5m')!.gap, true); assert.deepEqual(read(T + STEP + 100), []); s.set(T + 2 * STEP + 100); await s.look(); assert.equal(read(T + 2 * STEP + 100)[0].closes.at(-1)!.at, T + 2 * STEP);
  assert.deepEqual(s.room.check([{ ...ALARMS[2], after: T - 2 * STEP }], T + 2 * STEP + 100)[0].coins[0].closes.map(k => (k.at - T) / STEP), [-1, 0, 1, 2]);
});
