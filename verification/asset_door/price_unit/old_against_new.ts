/* ERRORS M1130 (EXEC-CRYPTO-PAGES T0): the formulas after the fix against the formulas before it, value by value, to the bit.
   Not a test of the suite: it needs the older source beside the new one. To run it (README.md):
     git archive <commit before the fix> apps/edge-bff/terminal/src | tar -x -C /tmp/old
     mv /tmp/old/apps/edge-bff/terminal/src apps/edge-bff/terminal/_old_src
     cp verification/asset_door/price_unit/old_against_new.ts apps/edge-bff/terminal/tests/calc/_tmp_diff.test.ts
     cd apps/edge-bff/terminal && OUT=/tmp/diff.json [COINS=<folder of <PAIR>_<tf>.json candle files>] npx vitest run tests/calc/_tmp_diff.test.ts
   and remove both again. It writes, per series, the outputs with a value that differs and how many.
   SERIES=<file> adds series of another source ({name: {T, O, H, L, C}}, named ext:<name>; the bond prices and yields of
   2026-12-25 were read from the database this way). ONLY=zero,ext runs the series of those kinds only. */
import { it } from 'vitest';
// @ts-nocheck
import { existsSync, readFileSync, writeFileSync } from 'node:fs';
import '../../src/lab/index';
import { F as NEW } from '../../src/calc/indicators';
import '../../_old_src/lab/index';
import { F as OLD } from '../../_old_src/calc/indicators';
const registry = JSON.parse(readFileSync(new URL('../../src/data/indRegistry.json', import.meta.url), 'utf8'));
import { loadFixtures } from './fixtures.mjs';
const OUT = process.env.OUT || '/tmp/diff.json', COINS = process.env.COINS || '', SERIES = process.env.SERIES || '', ONLY = (process.env.ONLY || '').split(',').filter(Boolean);
const REG = registry as any[];
type D = { name: string; T: string[]; O: number[]; H: number[]; L: number[]; C: number[]; V: (number | null)[] };
const sets: D[] = [];
for (const d of loadFixtures() as any[]) sets.push({ name: 'idx:' + d.ticker, T: d.T, O: d.O, H: d.H, L: d.L, C: d.C, V: d.V });
const fx = sets.slice();
const day = (i: number) => new Date(Date.UTC(2015, 0, 1) + i * 864e5).toISOString().slice(0, 10);
const mul = (d: D, f: number, name: string): D => ({ name, T: d.T, O: d.O.map(x => x * f), H: d.H.map(x => x * f), L: d.L.map(x => x * f), C: d.C.map(x => x * f), V: d.V });
// adversarial, prices of 1 and more
{ let s = 7; const nx = () => (s = (75 * s + 74) % 65537);
  const mk = (name: string, n: number, base: number, tick: number, walk: (i: number) => boolean): D => { const d: D = { name, T: [], O: [], H: [], L: [], C: [], V: [] }; let pc = base;
    for (let i = 0; i < n; i++) { const w = walk(i), r1 = nx(), r2 = nx(), r3 = nx(); let c = pc, h = pc, l = pc, o = pc;
      if (w) { c = Math.max(tick, pc + ((r1 % 7) - 3) * tick); h = Math.max(c, pc) + (r2 % 3) * tick; l = Math.max(tick, Math.min(c, pc) - (r3 % 3) * tick) }
      d.T.push(day(i)); d.O.push(o); d.H.push(h); d.L.push(l); d.C.push(c); d.V.push(w ? 1000 + (r1 % 500) * 100 : 0); pc = c }
    return d };
  const flatWalk = (i: number) => (i >= 700 && i < 900) || (i >= 1700 && i < 1760) || i >= 2500;
  sets.push(mk('syn:flat50', 2700, 50, 1, flatWalk));
  sets.push(mk('syn:flat1', 2700, 1, 1, flatWalk));
  sets.push(mk('syn:price1to9', 2700, 5, 1, () => true));
  sets.push(mul(mk('syn:adjusted', 2700, 4380, 5, flatWalk), 0.9243717, 'syn:adjusted'));
  sets.push(mul(mk('syn:frac', 2700, 137, 1, i => i % 400 > 250), 1 / 3, 'syn:frac'));
  // below 1: the tolerance is smaller now, so a difference is possible here and is counted, not required to be none
  sets.push(mul(fx.find(d => d.name === 'idx:GOTO')!, 1 / 128, 'sub1:GOTO/128'));
  sets.push(mul(mk('x', 2700, 50, 1, flatWalk), 1 / 128, 'sub1:flat50/128'));
  sets.push(mul(fx.find(d => d.name === 'idx:BBCA')!, 2 ** -30, 'sub1:BBCA/2^30'));
}
// series that touch zero (a yield, a spread, a macro figure): a bar whose price is exactly 0 takes the unit 1. `zero:whole`
// moves in whole ticks, so every price is 0 or at least 1 in size and no value may differ; `zero:milli` moves in
// thousandths, as a yield near 0 does, where the smaller tolerance applies between the zero bars and a difference is counted
{ let s = 11; const rnd = () => (s = (s * 1103515245 + 12345) & 0x7fffffff) / 0x7fffffff;
  const walk = (name: string, n: number, tick: number, close: (i: number, p: number) => number): D => { const d: D = { name, T: [], O: [], H: [], L: [], C: [], V: [] }; let p = close(0, 0);
    for (let i = 0; i < n; i++) { const o = p, c = close(i, p), still = i > 0 && o === 0 && c === 0, up = still ? 0 : Math.floor(rnd() * 4), dn = still ? 0 : Math.floor(rnd() * 4);
      d.T.push(day(i)); d.O.push(o * tick); d.C.push(c * tick); d.H.push((Math.max(o, c) + up) * tick); d.L.push((Math.min(o, c) - dn) * tick); d.V.push(null); p = c }
    return d };
  const step = (p: number) => p + Math.round((rnd() - 0.5) * 24);
  for (const [kind, tick] of [['whole', 1], ['milli', 0.001]] as const) {
    sets.push(walk(`zero:${kind} crosses zero`, 1500, tick, (i, p) => i === 0 ? 40 : step(p)));
    sets.push(walk(`zero:${kind} stands at zero for 60 bars`, 1500, tick, (i, p) => i === 0 ? 25 : (i > 300 && i < 360) || (i > 900 && i < 960) ? 0 : step(p)));
    sets.push(walk(`zero:${kind} zero, then trades`, 1500, tick, (i, p) => i < 120 ? 0 : step(p)));
    sets.push(walk(`zero:${kind} zero, then above zero only`, 1500, tick, (i, p) => i < 120 ? 0 : Math.abs(step(p))));
  }
  sets.push(walk('zero:all zero', 600, 1, () => 0));
}
if (SERIES) for (const [name, d] of Object.entries<any>(JSON.parse(readFileSync(SERIES, 'utf8')))) sets.push({ name: 'ext:' + name, T: d.T, O: d.O, H: d.H, L: d.L, C: d.C, V: d.V || d.C.map(() => null) });
for (const f of ['BTCUSDT_1d', 'PEPEUSDT_1d', 'ZILUSDT_1d', 'PEPEUSDT_4h']) { if (!COINS || !existsSync(`${COINS}/${f}.json`)) continue; const d = JSON.parse(readFileSync(`${COINS}/${f}.json`, 'utf8'));
  sets.push({ name: 'coin:' + f, T: d.t.map((x: number) => new Date(x * (x < 1e11 ? 1000 : 1)).toISOString().slice(0, f.endsWith('1d') ? 10 : 16)), O: d.o, H: d.h, L: d.l, C: d.c, V: d.v }) }
const variants = (r: any): Record<string, unknown>[] => { const base = Object.fromEntries(r.params.map((q: any) => [q.k, q.def])), out = [base];
  for (const q of r.params) { if (q.opts) for (const o of q.opts) { if (o !== q.def) out.push({ ...base, [q.k]: o }) }
    else if (q.type === 'boolean') out.push({ ...base, [q.k]: !q.def });
    else if ((q.type === 'integer' || q.type === 'number') && typeof q.def === 'number') { const lo = q.type === 'integer' ? Math.max(q.min ?? 1, Math.floor(q.def / 3) || 1) : q.def / 2; if (lo !== q.def) out.push({ ...base, [q.k]: lo }) } }
  return out };
it('old against new', () => {
  const res: any = {}; let runs = 0, values = 0;
  for (const d of sets) { if (ONLY.length && !ONLY.includes(d.name.split(':')[0])) continue; const B = { T: d.T, O: d.O, H: d.H, L: d.L, C: d.C, V: d.V }, row: any = {};
    for (const r of REG) { if (r.key === 'alpha_smi_mtf') continue;
      for (const p of variants(r)) { let a: any, b: any; try { a = OLD[r.key](B as never, p) } catch (e) { a = { _e: String(e) } } try { b = NEW[r.key](B as never, p) } catch (e) { b = { _e: String(e) } }
        runs++;
        for (const k of new Set([...Object.keys(a), ...Object.keys(b)])) { const x = a[k], y = b[k];
          if (!Array.isArray(x) || !Array.isArray(y)) { if (JSON.stringify(x) !== JSON.stringify(y)) (row[r.id] ||= {})[k + ' ' + JSON.stringify(p)] = 'shape'; continue }
          let n = 0, first = -1; for (let i = 0; i < Math.max(x.length, y.length); i++) { values++; if (!Object.is(x[i], y[i]) && !(x[i] === 0 && y[i] === 0)) { n++; if (first < 0) first = i } }
          if (n) { const key = r.id + ' ' + r.key + '.' + k; row[key] = Math.max(row[key] || 0, n); (row._first ||= {})[key] ??= [first, x[first], y[first], d.T[first], JSON.stringify(p).slice(0, 80)] } } } }
    res[d.name] = row; }
  writeFileSync(OUT, JSON.stringify({ runs, values, res }, null, 1));
}, 600000);
