/* setups.json is data: what is wrong with it stops the start and is named. */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { KIND_SPECS, KINDS } from '../src/kinds.ts';
import fs from 'node:fs';
import { PAPER, readBook } from '../src/setups.ts';
import { book } from './made-up.ts';

const copy = () => JSON.parse(JSON.stringify(book)), no = (f: (b: any) => void, why: RegExp) => { const b = copy(); f(b); assert.throws(() => readBook(b, KIND_SPECS), why) };
test('the shipped file reads: four setups on one ticker', () => { assert.deepEqual(book.watch, [{ ticker: 'CRYPTO:HYPE', setups: ['merah_a', 'merah_c', 'merah_d', 'merah_e'] }]); assert.equal(book.setups.length, 4) });
test('a wrong entry is refused by name', () => {
  no(b => { b.setups[1].id = 'merah_a' }, /merah_a.*twice/); no(b => { b.setups[0].conditions[1].kind = 'moon' }, /merah_a.*condition 2.*"moon" does not exist/); no(b => { b.setups[0].conditions[0].tf = '2h' }, /condition 1.*tf must be one of/);
  no(b => { delete b.setups[0].conditions[0].at_least }, /opens the standby/); no(b => { b.setups[0].stop.emergency_r = .5 }, /beyond the stop/); no(b => { const s = b.setups[0]; s.order = 'together'; delete s.conditions[0].at_least; delete s.conditions[0].gap; delete s.conditions[3].same_candle }, /since_first needs a sequence/);
  no(b => { b.setups[0].paper = null }, /paper.*risk_pct/); no(b => { b.watch[0].setups.push('merah_z') }, /"merah_z" does not exist/); no(b => { b.setups[2].target = { r: 0 } }, /target.*over 0/);
});
test('a typing error in a condition stops the start: it must not run as another setup', () => {
  const c = (k: number, f: (q: any) => void, why: RegExp) => no(b => f(b.setups[0].conditions[k]), why);
  c(0, q => { q.side = 'belwo' }, /condition 1: side of outside_band is one of above, below, not "belwo"/); c(1, q => { q.side = 'Above' }, /condition 2: side of cross_swing/); c(2, q => { delete q.level }, /condition 3: level of oscillator_level .*missing/);
  c(2, q => { q.tuner = '3' }, /tuner .*whole number/); c(3, q => { q.pattern = 'bullish_engulfing' }, /condition 4: pattern of candle_pattern/); c(1, q => { q.sied = 'above' }, /cross_swing has no field "sied"/); c(1, q => { q.at_least = 2 }, /cross_swing has no field "at_least"/);
  c(0, q => { q.kind = 'ema_side'; for (const k of ['ma', 'lookback', 'z']) delete q[k]; q.length = 100 }, /a ema_side cannot open a standby \(outside_band, cross_swing/); c(0, q => { q.early = true }, /early is true or false, on a trigger after the first/);
  no(b => { b.setups[0].stop = { ...b.setups[0].stop, from: 'hours', hours: 2 } }, /a sequence takes its stop since its first event/); no(b => { b.setups[0].stop.hours = 2 }, /hours belongs to from hours/); no(b => { b.setups[0].stop.max_pct = .5 }, /max_pct is at least min_pct/);
});
test('every kind the engine has says which fields it takes', () => assert.deepEqual(Object.keys(KIND_SPECS).sort(), Object.keys(KINDS).sort()));
test('an IDX stock is refused with the reason, not read wrongly', () => no(b => { b.watch.push({ ticker: 'BBCA', setups: ['merah_a'] }) }, /BBCA.*closes at night/));
test('UD991: an active condition is refused where it means nothing', () => {
  const act = (f: (s: any) => void, why: RegExp) => no(b => { const s = b.setups[0]; s.conditions[1].active = true; s.wait_hours = 6; f(s) }, why);
  no(b => { b.setups[0].conditions[1].active = true }, /merah_a.*wait_hours/); no(b => { b.setups[0].wait_hours = 6 }, /wait_hours belongs to a sequence with an active condition/); act(s => { s.conditions[1].active = 'yes' }, /active is true/);
  act(s => { s.conditions[1].same_candle = true }, /same_candle is true or false, on a trigger after the first/); act(s => { for (const q of s.conditions) { q.active = true; delete q.at_least; delete q.gap; delete q.same_candle } }, /at least one trigger/);
  no(b => { b.setups[2].conditions[1].active = true }, /merah_d.*condition 2: a condition with any takes nothing beside it, not active/); act(s => { s.conditions[0].active = true; delete s.conditions[0].at_least; delete s.conditions[0].gap }, /condition 3: the first trigger of a sequence opens the standby/);
});
test('what is missing, unknown or out of its range is refused by the setup\'s name (B5)', () => {
  const s0 = (f: (s: any) => void, why: RegExp) => no(b => f(b.setups[0]), why);
  s0(s => { delete s.target }, /merah_a", target: it is/); s0(s => { s.target = 6 }, /merah_a", target/); s0(s => { s.target = { r: 2, atr: 4 } }, /merah_a", target: it has no field "atr"/); s0(s => { s.conditions[1] = null }, /merah_a", condition 2: a condition is/); s0(s => { s.conditions[1] = 'x' }, /condition 2: a condition is/);
  s0(s => { s.conditions[1].tf = 'toString' }, /condition 2: tf must be one of/); s0(s => { s.paper.risk_pct = 90 }, /paper: risk_pct is a number from 0.1 to 10/); s0(s => { s.paper = 3 }, /paper: it is/); s0(s => { s.backtest = {} }, /backtest: trades is a number/); s0(s => { s.standby = 3 }, /merah_a": it has no field "standby"/); s0(s => { s.stop.minpct = 1 }, /stop: it has no field "minpct"/); s0(s => { delete s.stop }, /stop: it is missing/);
  s0(s => { s.conditions[2].early = true }, /condition 3: early belongs to the second trigger/);
});
test('a setup that needs more candles than a month\'s start holds is refused, not silent (B4)', () => {
  no(b => { const s = b.setups[0]; s.conditions[1] = { kind: 'ema_side', tf: '4h', length: 200, side: 'above', active: true }; s.wait_hours = 6 }, /merah_a.*needs \d+ days of candles \(condition 2, ema_side 4h, and its hours of waiting\); the engine holds 28/);
  no(b => { b.setups[0].standby_hours = 900 }, /needs \d+ days of candles/);
});
test('the first paper settings lie inside what the page takes', () => {
  const py = fs.readFileSync(new URL('../../edge-bff/app/strategy.py', import.meta.url), 'utf8'); for (const [k, [a, z]] of Object.entries(PAPER)) { const m = new RegExp(`'${k}': \\(([\\d.]+), ([\\d.]+),`).exec(py)!; assert.deepEqual([+m[1], +m[2]], [a, z], k) }
});
