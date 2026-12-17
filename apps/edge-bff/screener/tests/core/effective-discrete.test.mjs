/* The effective-window probe's discrete shortcut (build-screener-registry.mjs effectiveProbe; ERRORS M837): an output
   whose values on every shape's and every real fixture's full history are whole numbers is 'discrete' at once, without
   the cuts and the planted breaks (about 1,800 runs of the formula per configuration, which the chart-pattern engine, at
   about 0.26 s a run, cannot pay); one fractional value on any of them takes the whole probe, as before. The results of
   the committed registry are held by the registry check (registry-check.test.mjs); this file holds the rule itself on
   formulas other than the one that showed it: a flag, a count, a fractional value on one real fixture only, and a flag
   beside a recursive average. */
import { describe, expect, it } from 'vitest';
import { PROBE, effectiveProbe } from '../../scripts/build-screener-registry.mjs';
import { loadFixtures } from '../../../terminal/tests/calc/fixtures.mjs';

const SHAPES = PROBE.effective.shapes.length, REAL = loadFixtures().length;
/** `formula` (bars -> outputs) with a count of its runs. */
const counted = formula => { const f = b => { f.runs++; return formula(b) }; f.runs = 0; return f };
const ema = (C, n) => { const a = 2 / (n + 1), out = []; let e = null; for (const c of C) { e = e === null ? c : e + a * (c - e); out.push(e) } return out };
/** 1 on a bar whose close is above the one before, else 0 (whole numbers on every history) */
const upFlag = C => C.map((c, i) => i ? (c > C[i - 1] ? 1 : 0) : null);
/** the up bars so far (a whole-number count that reads the whole history) */
const upCount = C => { let n = 0; return C.map((c, i) => (n += i && c > C[i - 1] ? 1 : 0)) };

describe('effectiveProbe: the discrete shortcut', () => {
  it('a flag and a count: discrete after one run per shape and per real fixture, no cut and no break run', () => {
    const run = counted(b => ({ up: upFlag(b.C), count: upCount(b.C) }));
    const res = effectiveProbe(run, ['up', 'count'], () => ['C']);
    expect(res).toEqual({ up: { bars: null, reason: 'discrete', at: null }, count: { bars: null, reason: 'discrete', at: null } });
    expect(run.runs).toBe(SHAPES + REAL);
  });

  it('whole on every shape but fractional on one real fixture: the whole probe runs', () => {
    let real = 0;
    // the real fixtures' histories are the runs after the shapes'; the first of them gives one fractional value
    const run = counted(b => { const flag = upFlag(b.C); if (run.runs > SHAPES && real++ === 0) flag[flag.length - 1] = 0.5; return { up: flag } });
    effectiveProbe(run, ['up'], () => ['C']);
    expect(run.runs).toBeGreaterThan(10 * (SHAPES + REAL));
  });

  it('a flag beside a recursive average: the whole probe runs, the flag is still discrete and the average gets its window', () => {
    const run = counted(b => ({ up: upFlag(b.C), avg: ema(b.C, 20) }));
    const res = effectiveProbe(run, ['up', 'avg'], () => ['C']);
    expect(run.runs).toBeGreaterThan(10 * (SHAPES + REAL));
    expect(res.up).toEqual({ bars: null, reason: 'discrete', at: null });
    expect(res.avg.reason).toBeNull();
    expect(res.avg.bars).toBeGreaterThan(20);
  });
});
