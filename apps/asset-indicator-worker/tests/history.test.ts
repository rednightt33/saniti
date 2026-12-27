/* A sheet must not depend on where its history begins: the published files start on another day every month. Also in another price unit: a coin at 0.000004 reads as one at 40. */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { Rows } from '../../edge-bff/terminal/src/data/derivativeRows.ts';
import { slice, TF_S } from '../src/bars.ts';
import { ITEMS } from '../src/catalog.ts';
import { compute, yearBarsOf } from '../src/compute.ts';
import { keepOf, PATTERN_BARS } from '../src/room.ts';
import { readAll } from '../src/sheet.ts';
import { contractOf, fold, walk } from './fakes.ts';

const SKIP = 'chart_patterns', tf = '1h', five = walk(21, 220 * 288);
function readings(b: typeof five, from: number, unit = 1, items = ITEMS.filter(x => x.key !== SKIP)) {
  const bars = slice(fold(b, tf), from), rows = new Rows(TF_S[tf]); rows.addLive(contractOf(b, 5, unit), { t: [b.t[0]], rate: [.0001] });
  const c = compute({ tf, bars, contract: { ...rows.on(bars.t, false), step: 3600, lsBefore: rows.ratiosBefore(bars.t[0]) } as any, frames: { '4h': fold(b, '4h'), '1D': fold(b, '1D') }, yearBars: yearBarsOf(3600) }, items);
  assert.deepEqual(c.failed, []); return readAll(items, c, bars, tf);
}
const near = (a: any, b: any, at: string, out: string[]) => { for (const k of new Set([...Object.keys(a ?? {}), ...Object.keys(b ?? {})])) { const x = a?.[k], y = b?.[k]; if (x && typeof x === 'object') near(x, y, `${at}.${k}`, out); else if (typeof x === 'number' && typeof y === 'number' ? Math.abs(x - y) > (k === 'pct' ? .15 : 1e-4 * Math.max(1e-9, Math.abs(x))) : x !== y) out.push(`${at}.${k}: ${x} and ${y}`) } };
const compare = (a: ReturnType<typeof readings>, b: ReturnType<typeof readings>, skip: (kind: string, field: string) => boolean = () => false) => { const out: string[] = []; for (const [key, list] of a) { const other = b.get(key) ?? []; for (const x of list) { const y = other.find(o => o.k === x.k), d: string[] = []; near({ r: x.r, cross: x.cross }, { r: y?.r, cross: y?.cross }, `${key}.${x.k}`, d); out.push(...d.filter(s => !skip(x.kind, s.split(':')[0].split('.').pop()!))) } } return out };
const n = fold(five, tf).t.length, all = readings(five, 0);
test('the reading of the candles a sheet keeps is the reading of the whole history', () => { assert.ok(n > keepOf(tf) + 500, `${n} candles`); assert.deepEqual(compare(all, readings(five, n - keepOf(tf))), []) });
test('the chart patterns of the last days are those of the whole history', () => {
  const x = ITEMS.filter(i => i.key === SKIP), bars = fold(five, tf), q = { tf, contract: null, frames: {}, yearBars: 8760 }, a = compute({ ...q, bars }, x).values.get(SKIP)!, b = compute({ ...q, bars: slice(bars, n - PATTERN_BARS) }, x).values.get(SKIP)!;
  for (const k of ['breakout_up', 'breakout_down']) assert.deepEqual(b[k].slice(-500), a[k].slice(-500), k); assert.ok([...a.breakout_up, ...a.breakout_down].some(v => v === 1));
});
test('a price a million times smaller gives the same ranks, runs, states and flags', () => {
  const small = readings(walk(21, 220 * 288, 1e-6), n - keepOf(tf), 1e-6), out = compare(readings(five, n - keepOf(tf)), small, (kind, field) => ['v', 'prev', 'change'].includes(field) && kind !== 'state');
  assert.deepEqual(out, []);
});
