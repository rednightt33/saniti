/* The calculator the AI traders test their rules with (apps/ai-gateway app/edge_stat.py) goes in and out as the count a launch is judged by (src/replay.ts). Both are held to the cases of ../../ai-gateway/tests/walked.json: this test for the
   count, tests/test_stat.py there for the calculator. A change here on purpose: WALKED_WRITE=1 writes the cases anew, and the calculator follows. */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { existsSync, readFileSync, writeFileSync } from 'node:fs';
import { empty } from '../src/bars.ts';
import { ruleOf, walked } from '../src/replay.ts';
import type { Rule } from '../src/replay.ts';

const FILE = new URL('../../ai-gateway/tests/walked.json', import.meta.url), TERMS = { cost_pct: .1, least_reward: 1.2 }, H = 3600, two = (v: number) => Math.round(v * 1e4) / 1e4;
/** the same numbers every time (mulberry32) */
const dice = (a: number) => () => { a |= 0; a = a + 0x6D2B79F5 | 0; let t = Math.imul(a ^ a >>> 15, 1 | a); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296 };
type Rows = number[][];                                                              // t, open, high, low, close
/** candles that wander, leap now and then, and miss some */
function wander(r: () => number, n: number, step: number, t0: number, miss: number): Rows {
  const out: Rows = []; let p = 100; for (let i = 0; i < n; i++) { const o = p * (1 + (r() < .06 ? (r() - .5) * .08 : 0)), c = o * (1 + (r() - .5) * .03), h = Math.max(o, c) * (1 + r() * .012), l = Math.min(o, c) * (1 - r() * .012); p = c; if (i && r() < miss) continue; out.push([t0 + i * step, two(o), two(h), two(l), two(c)]) } return out;
}
const barsOf = (rows: Rows) => { const b = empty(); for (const [t, o, h, l, c] of rows) { b.t.push(t); b.o.push(o); b.h.push(h); b.l.push(l); b.c.push(c); b.v.push(1) } return b };
interface Case { name: string; rows: Rows; fine: Rows | null; atr: (number | null)[]; at: number[]; side: 'long' | 'short'; stop_atr: number; target_atr: number; hours: number; one_at_a_time: boolean; stop_line: (number | null)[] | null; target_line: (number | null)[] | null; stop_gap_atr: number; target_gap_atr: number; order: (number | null)[] | null; within: number; want: number[][] }
function count(c: Case): number[][] {
  const line = { indicator: 'vwap', output: 'vwap' }, r = ruleOf({ id: 'r', hours: c.hours, entry: { side: c.side, coins: null, timeframe: '1h', match: 'all', conditions: [{ indicator: 'rsi', output: 'rsi', compare: 'value', op: 'crosses_above', level: 40 }], stop_atr: c.stop_atr, target_atr: c.target_atr,
    ...(c.one_at_a_time ? { one_at_a_time: 'strategy' } : {}), ...(c.stop_line ? { stop_at: { ...line, gap_atr: c.stop_gap_atr } } : {}), ...(c.target_line ? { target_at: { ...line, gap_atr: c.target_gap_atr } } : {}), ...(c.order ? { enter: { line, within: c.within } } : {}) } }) as Rule; assert.notEqual(typeof r, 'string', String(r));
  const from = { stop: c.stop_line, target: c.target_line, enter: c.order }, got = walked(r, barsOf(c.rows), c.at.map(i => c.rows[i][0] + H), c.atr, (k, i) => from[k]![i], TERMS, c.fine && barsOf(c.fine), { stops: [1], times: [2] });
  return got.trades.map(([at, pct], i) => [at, Math.round(pct * 1e6) / 1e6, got.grid[i][1]!]);
}
function made(): Case[] {
  const out: Case[] = []; let seed = 1;
  for (const side of ['long', 'short'] as const) for (const one_at_a_time of [false, true]) for (const lines of [false, true]) for (const order of [false, true]) for (const fine of [false, true]) {
    const r = dice(seed++), rows = wander(r, fine ? 90 : 170, H, 1700000000 - 1700000000 % H, .01), atr = rows.map((_, i) => i < 5 ? null : two(.6 + r())), at = rows.map((_, i) => i).filter(i => i < rows.length && r() < .2), near = (way: number) => rows.map(x => r() < .1 ? null : two(x[4] * (1 + way * (r() * .05 - .008)))), up = side === 'long' ? 1 : -1;
    const tail = fine ? rows.slice(-36).flatMap(([t, o, , , c]) => { let p = o; return [...Array(12).keys()].flatMap(k => { const q = k === 11 ? c : p * (1 + (r() - .5) * .01), row = [t + k * 300, two(p), two(Math.max(p, q) * (1 + r() * .004)), two(Math.min(p, q) * (1 - r() * .004)), two(q)]; p = q; return r() < .02 ? [] : [row] }) }) : null;
    out.push({ name: [side, one_at_a_time ? 'one at a time' : 'stacked', lines ? 'lines' : 'ATR', order ? 'order' : 'next open', fine ? 'five minutes' : 'hours'].join(', '), rows, fine: tail, atr, at, side, stop_atr: two(.3 + 2 * r()), target_atr: two(1.2 + 4 * r()), hours: fine ? 6 : [6, 24, 48][Math.floor(3 * r())], one_at_a_time,
      stop_line: lines ? near(-up) : null, target_line: lines ? near(up) : null, stop_gap_atr: lines ? .25 : 0, target_gap_atr: lines ? .1 : 0, order: order ? near(-up) : null, within: 6, want: [] });
  }
  // both touched in one candle, a stop nearer than the costs, and a time that runs out
  const flat = (n: number): Rows => [...Array(n).keys()].map(i => [i * H, 100, 100.5, 99.5, 100]), plain = { fine: null, stop_line: null, target_line: null, stop_gap_atr: 0, target_gap_atr: 0, order: null, within: 1, one_at_a_time: false, want: [] }, both = flat(8); both[3] = [3 * H, 100, 110, 90, 100];
  for (const side of ['long', 'short'] as const) out.push({ ...plain, name: `${side}, both in one candle`, rows: both, atr: both.map(() => 1), at: [1], side, stop_atr: 2, target_atr: 3, hours: 48 }, { ...plain, name: `${side}, a stop nearer than the costs`, rows: flat(8), atr: both.map(() => .02), at: [1], side, stop_atr: 1, target_atr: 2, hours: 48 }, { ...plain, name: `${side}, its time is over`, rows: flat(8), atr: both.map(() => 1), at: [1, 2], side, stop_atr: 2, target_atr: 3, hours: 3 });
  return out;
}

if (process.env.WALKED_WRITE || !existsSync(FILE)) writeFileSync(FILE, `[\n${made().map(c => JSON.stringify({ ...c, want: count(c) })).join(',\n')}\n]\n`);
test('the count a launch is judged by is the one the calculator of the AI traders is held to', () => {
  const cases = JSON.parse(readFileSync(FILE, 'utf8')) as Case[]; assert.equal(cases.length, 38); for (const c of cases) assert.deepEqual(count(c), c.want, c.name); assert.ok(cases.reduce((n, c) => n + c.want.length, 0) > 400);
});
