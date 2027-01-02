/* Where a figure stands among the ones before it, as a condition by percentile or sd is judged (src/relative.ts) and as the calculator of the AI traders says it (apps/ai-gateway app/edge_stat.py standing): both are held to the cases of
   ../../ai-gateway/tests/standing.json, this test for the worker, tests/test_stat.py there for the calculator. A change here on purpose: STANDING_WRITE=1 writes them anew, and the calculator follows. */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { existsSync, readFileSync, writeFileSync } from 'node:fs';
import { ownPointAt } from '../src/relative.ts';

const FILE = new URL('../../ai-gateway/tests/standing.json', import.meta.url), six = (v: number) => Math.round(v * 1e6) / 1e6;
const dice = (a: number) => () => { a |= 0; a = a + 0x6D2B79F5 | 0; let t = Math.imul(a ^ a >>> 15, 1 | a); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296 };
interface Case { name: string; window: number; values: (number | null)[]; want: (number[] | null)[] }
const count = (c: Case) => c.values.map((_, i) => { const p = ownPointAt(k => c.values[k] ?? null, i, { avg: 20, len: c.window }); return p === null || p.lo === null ? null : [p.lo, p.hi!, p.sd!].map(six) });
function made(): Case[] {
  const r = dice(7), n = 130, of = (name: string, window: number, f: (i: number) => number | null): Case => ({ name, window, values: [...Array(n).keys()].map(f), want: [] }); let sum = 5e9;
  return [of('any figure', 20, () => six(r() - .5)), of('many that are equal, as funding at its usual rate', 20, () => r() < .6 ? 10.95 : six(r() * 20)), of('mostly nothing, as liquidations', 50, () => r() < .7 ? 0 : six(-r() * 1e6)),
    of('candles without a value', 20, () => r() < .2 ? null : six(r())), of('sums in billions', 30, () => sum += Math.round((r() - .5) * 1e5)), of('always the same', 10, () => 3), of('fewer than the window', 200, () => six(r())), of('the most of a year', 100, () => six(r() ** 4))];
}
if (process.env.STANDING_WRITE || !existsSync(FILE)) writeFileSync(FILE, `[\n${made().map(c => JSON.stringify({ ...c, want: count(c) })).join(',\n')}\n]\n`);
test('where a figure stands is the same for a condition and for the calculator of the AI traders', () => {
  const cases = JSON.parse(readFileSync(FILE, 'utf8')) as Case[]; assert.equal(cases.length, 8); for (const c of cases) assert.deepEqual(count(c), c.want, c.name); assert.ok(cases.some(c => c.want.some(w => w && w[0] !== w[1])));
});
