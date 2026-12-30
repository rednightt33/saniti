import { test } from 'node:test';
import assert from 'node:assert/strict';
import '@edge-lab';
import { measure } from '../../edge-bff/terminal/src/app/lab/deriv/formulas.ts';
import DERIV from '../../edge-bff/terminal/src/app/lab/deriv/registry.json' with { type: 'json' };
import { itemOf, ITEMS, MEASURED } from '../src/catalog.ts';
import { compute, yearBarsOf } from '../src/compute.ts';
import { comparedOf, place, pointAt, pointsOf } from '../src/relative.ts';
import { sideOfLine } from '../src/sheet.ts';
import { frame } from './made.ts';
import { rng } from './fakes.ts';

const r = rng(4), made = Array.from({ length: 700 }, (_, i) => i % 11 === 5 ? null : r() < .3 ? 0 : Math.round((r() - .45) * 1e6) / 7), at = comparedOf('figure', made, made), W = { avg: 20, len: 100 };
test('average, deviations and percentile are those of the chart\'s own reference line, on every candle', () => {
  const all = pointsOf(at, made.length, 0, 400, W), sd = measure(made, { ref: 'Standard deviation', ref_sd: 2, ref_len: 100 }), avg = measure(made, { ref: 'Average', ref_avg: 20 }); let seen = 0;
  for (const q of [80, 95, 97.5, 99]) { const m = measure(made, { ref: 'Percentile', ref_pct: q, ref_len: 100 }); all.forEach((p, i) => { if (m.st[i] === null || !p) return; seen++; assert.equal(p.lo! > q ? 1 : p.hi! < 100 - q ? -1 : 0, m.st[i], `${q} at ${i}`) }) }
  all.forEach((p, i) => { if (made[i] === null) return; if (sd.score[i] !== null) assert.ok(Math.abs(p!.sd! - sd.score[i]!) < 1e-6); if (avg.up[i] !== null) assert.ok(Math.abs(p!.avg! - avg.up[i]!) < 1e-6 * Math.max(1, Math.abs(avg.up[i]!))) }); assert.ok(seen > 2000);
});
test('one candle alone reads as it does among all, and no later candle changes it', () => {
  const all = pointsOf(at, made.length, 0, 400, W); for (const i of [150, 303, 304, 599]) { assert.deepEqual(pointAt(at, i, 400, W), all[i]); const cut = made.slice(0, i + 1); assert.deepEqual(pointAt(comparedOf('figure', cut, cut), i, 400, W), all[i]) }
});
test('the highest is p100, the lowest p0, and what mostly stands at zero is not extreme there', () => {
  const up = Array.from({ length: 100 }, (_, i) => i), p = pointAt(comparedOf('figure', up, up), 99, 200, W)!; assert.deepEqual([p.lo, p.hi, place(p), p.avg], [100, 100, 100, 89.5]); const down = [...up].reverse(); assert.equal(place(pointAt(comparedOf('figure', down, down), 99, 200, W)!), 0);
  const zero = up.map(i => i % 10 ? 0 : i), z = pointAt(comparedOf('figure', zero, zero), 99, 200, W)!; assert.ok(z.lo === 0 && z.hi! > 85 && place(z)! < 50); assert.equal(pointAt(comparedOf('figure', up, up), 50, 200, W)!.sd, null);
});
test('a level is compared by how far the price stands from it, a running sum by its change', () => {
  assert.equal(comparedOf('line', [100], [110])(0)!.toFixed(6), '10.000000'); const a = Array.from({ length: 40 }, (_, i) => i * i); assert.equal(comparedOf('running', a, a)(39), 39 ** 2 - 19 ** 2); assert.equal(comparedOf('running', a, a)(5), null);
});
test('the windows and the line of the contract\'s indicators are the registry\'s, and stand on the output the formula measures', () => {
  const q = frame(3, '1h', 1400), got = compute({ ...q, yearBars: yearBarsOf(3600) }, ITEMS.filter(x => x.source === 'contract')); let held = 0;
  for (const x of (DERIV as any).indicators ?? DERIV as any) {
    const p = Object.fromEntries((x.params ?? []).map((s: any) => [s.k, s.def])), it = itemOf(x.key)!; if (p.ref === undefined || p.ref === 'Off') { assert.equal(it.line, null, x.key); continue }
    assert.ok(x.key in MEASURED, `${x.key} draws a reference line: name the output it stands on in catalog.ts MEASURED`); assert.deepEqual(it.window, { avg: p.ref_avg, len: p.ref_len }); if (!it.line) continue;
    const v = got.values.get(x.key)!, kind = it.outs.find(o => o.k === it.line!.k)!.kind, all = pointsOf(comparedOf(kind, v[it.line.k], q.bars.c), 1400, 0, 720, it.window);
    all.forEach((now, i) => { if (v.st[i] === null || v[it.line!.k][i] === null) return; held++; assert.equal(sideOfLine(it, { k: it.line!.k, kind, r: {} as any, beside: now, last: [now] }), v.st[i], `${x.key} at ${i}`) });
  }
  assert.ok(held > 2500, String(held));
});
