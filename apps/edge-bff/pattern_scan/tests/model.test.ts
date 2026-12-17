/* EXEC-CHART-PATTERNS F3: the Pattern Scan page's pure part (src/model.ts): the catalogue against the engine's types, the
   filters, the heatmap's counts, the table's order, the chart's default view the user set, its date axis, the labels' places
   and the formats. */
import { describe, expect, it } from 'vitest';
import { PATTERN_TYPES } from '../../chartpatterns/src/types.ts';
import { orderRows } from '../../shared/table-sort.ts';
import {
  ALL_TYPES, anchorLabel, cmpKey, COLS, counts, dateTicks, defaultCmp, defaultFilters, FAMS, famN, fitY, fPct, fPrice, fRp, fTimes, geoOf, GLYPH,
  homeX, homeY, keyLab, limits, lineAt, match, parseKey, patOf, PATTERNS, placeBox, pname, readRows, SHAPES, shapeN, slotsOf, stageWord, timeAt, type Box,
} from '../src/model.ts';
import type { Row } from '../src/types.ts';

const row = (o: Partial<Row> = {}): Row => ({
  ticker: 'BETQ', name: 'Bank Beta Nusa Tbk', sector: 'Financials', tf: '1D', id: 'x1', type: 'bullish_flag', dir: 1, stage: 'awaiting',
  textbook: false, lower_tf: false, box_bars: null, vol_ratio: null, t_start: '2026-11-02', t_seen: '2026-11-20', t_complete: '2026-11-25', t_confirmed: null, t_outcome: null,
  close: 1000, breakout: 1030, target: 1200, invalidation: 950, height: 170, to_breakout: 0.03, to_target: 0.2, progress: null, rr: 4, age_bars: 3,
  anchors: [], lines: [], value20: 5e9, rvol: 1.2, ...o,
});

describe('the catalogue: the engine\'s 36 types as 18 shapes in 7 families', () => {
  it('names every type of the engine once, each shape with its up and its down type', () => {
    expect(PATTERNS.map(p => p.k).sort()).toEqual([...PATTERN_TYPES].sort());
    expect(SHAPES.length).toBe(18); expect(FAMS.length).toBe(7);
    expect(new Set(SHAPES.map(s => s.f))).toEqual(new Set([0, 1, 2, 3, 4, 5, 6]));
    for (const s of SHAPES) expect(GLYPH[s.s], s.s).toBeTruthy();
    expect(PATTERNS.filter(p => p.d === 1).length).toBe(18);
  });
  it('every pattern found is named "Potential …"; a type the catalogue does not know keeps its own words', () => {
    expect(pname({ type: 'rally_base_drop', dir: -1 })).toBe('Potential Rally-Base-Drop');
    expect(pname({ type: 'new_shape_up', dir: 1 })).toBe('Potential New Shape Up');
    expect(patOf('new_shape_up', 1).s).toBe('');
  });
  it('the stage words: Confirmed without an arrow, a failure before any breakout "Failed early"', () => {
    expect(stageWord({ stage: 'confirmed', t_confirmed: '2026-12-01' })).toBe('Confirmed');
    expect(stageWord({ stage: 'failed', t_confirmed: null })).toBe('Failed early');
    expect(stageWord({ stage: 'failed', t_confirmed: '2026-12-01' })).toBe('Failed');
  });
  it('company names through the one display rule (UD71)', () => {
    expect(readRows([row({ name: 'Pt Cipta Sarana Tbk' })])[0].name).toBe('PT Cipta Sarana Tbk');
  });
});

describe('the filters only hide what the screen found', () => {
  const F = defaultFilters();
  it('the default shows the active stages of every timeframe, pattern and direction', () => {
    expect(['forming', 'awaiting', 'confirmed'].every(s => match(row({ stage: s as Row['stage'] }), F))).toBe(true);
    expect(['reached', 'failed', 'expired'].some(s => match(row({ stage: s as Row['stage'] }), F))).toBe(false);
    expect(match(row({ stage: 'reached' }), { ...F, st: 'closed' })).toBe(true);
  });
  it('quality, liquidity, volume, sector, distance, target and search', () => {
    expect(match(row(), { ...F, q_: 'tb' })).toBe(false); expect(match(row({ textbook: true }), { ...F, q_: 'tb' })).toBe(true);
    expect(match(row({ value20: 5e9 }), { ...F, liq: '10b' })).toBe(false); expect(match(row({ value20: null }), { ...F, liq: '1b' })).toBe(false);
    expect(match(row({ rvol: 2.1 }), { ...F, vol: '2' })).toBe(true); expect(match(row({ rvol: 1.4 }), { ...F, vol: '15' })).toBe(false);
    expect(match(row(), { ...F, sec: 'Energy' })).toBe(false);
    expect(match(row({ to_breakout: 0.04 }), { ...F, near: '3' })).toBe(false); expect(match(row({ to_breakout: -0.02 }), { ...F, near: '3' })).toBe(true);
    expect(match(row({ stage: 'confirmed', to_breakout: null }), { ...F, near: '5' })).toBe(false);
    expect(match(row({ dir: -1, to_target: -0.12 }), { ...F, tgt: '10' })).toBe(true); expect(match(row({ to_target: 0.04 }), { ...F, tgt: '5' })).toBe(false);
    expect(match(row(), { ...F, q: 'bet' })).toBe(true); expect(match(row(), { ...F, q: 'nusa' })).toBe(true); expect(match(row(), { ...F, q: 'zz' })).toBe(false);
  });
  it('the heatmap leaves out the timeframe, the pattern and the direction', () => {
    const G = { ...F, tf: '4h' as const, pats: new Set(['double_top']), dir: 'bear' };
    expect(match(row(), G)).toBe(false); expect(match(row(), G, { noTf: true, noPat: true, noDir: true })).toBe(true);
  });
  it('the heatmap counts by type and timeframe, a family as the sum of its shapes', () => {
    const c = counts([row(), row({ id: 'b' }), row({ type: 'bearish_pennant', dir: -1 }), row({ tf: '4h' })]);
    const flag = SHAPES.find(s => s.s === 'flag')!;
    expect(shapeN(c, flag, '1D', 1)).toBe(2); expect(famN(c, 0, '1D', -1)).toBe(1); expect(famN(c, 0, '4h', 1)).toBe(1);
    expect(ALL_TYPES().size).toBe(36);
  });
});

describe('the table\'s order (T9 through shared/table-sort.ts)', () => {
  it('a missing value goes last whatever the direction; text A to Z', () => {
    const a = row({ ticker: 'AAAQ', progress: null }), b = row({ ticker: 'BBBQ', progress: 0.5 }), c = row({ ticker: 'CCCQ', progress: 0.2 });
    expect(orderRows([a, b, c], [{ k: 'prog', dir: -1 }], cmpKey).map(r => r.ticker)).toEqual(['BBBQ', 'CCCQ', 'AAAQ']);
    expect(orderRows([a, b, c], [{ k: 'prog', dir: 1 }], cmpKey).map(r => r.ticker)).toEqual(['CCCQ', 'BBBQ', 'AAAQ']);
    expect(orderRows([c, a, b], [{ k: 'tk', dir: 1 }], cmpKey).map(r => r.ticker)).toEqual(['AAAQ', 'BBBQ', 'CCCQ']);
  });
  it('the default order: new breakouts first, then closest to the breakout', () => {
    const rs = [row({ ticker: 'A', stage: 'forming', to_breakout: 0.01 }), row({ ticker: 'B', stage: 'awaiting', to_breakout: 0.05 }), row({ ticker: 'C', stage: 'awaiting', to_breakout: -0.01 }),
      row({ ticker: 'D', stage: 'confirmed', age_bars: 9 }), row({ ticker: 'E', stage: 'confirmed', age_bars: 2 })];
    expect(rs.sort(defaultCmp).map(r => r.ticker)).toEqual(['E', 'D', 'C', 'B', 'A']);
  });
  it('the columns of the design, no score', () => {
    expect(COLS.map(c => c.k)).toEqual(['tk', 'tf', 'pat', 'stage', 'c', 'b', 'tob', 't', 'tot', 'i', 'prog', 'age', 'val', 'rvol']);
    expect(COLS.some(c => /score|conviction/i.test(c.h))).toBe(false);
  });
});

describe('bar keys and the date axis through the empty future', () => {
  const days = ['2026-12-09', '2026-12-10', '2026-12-11', '2026-12-14'];
  it('a key reads as its day and its time', () => {
    expect(parseKey('2026-12-14 13:00').h).toBe('13:00'); expect(keyLab('2026-12-14')).toBe('Mon 14 Dec'); expect(keyLab('2026-12-14 09:00')).toBe('Mon 14 Dec 09:00');
  });
  it('after the newest bar the sessions go on, weekends skipped', () => {
    expect(keyLab(timeAt(days, [], 4).d.toISOString().slice(0, 10))).toBe('Tue 15 Dec');
    expect(timeAt(days, [], 8).d.toISOString().slice(0, 10)).toBe('2026-12-21');
    const h4 = ['2026-12-11 09:00', '2026-12-11 13:00', '2026-12-14 09:00', '2026-12-14 13:00'], sl = slotsOf(h4);
    expect(sl).toEqual(['09:00', '13:00']);
    const t = timeAt(h4, sl, 5); expect(t.d.toISOString().slice(0, 10)).toBe('2026-12-15'); expect(t.h).toBe('13:00');
  });
  it('the ticks stay apart and inside the plot', () => {
    const keys = Array.from({ length: 250 }, (_, i) => new Date(Date.UTC(2026, 0, 1) + i * 864e5).toISOString().slice(0, 10)).filter(k => { const d = new Date(k).getUTCDay(); return d && d < 6 });
    const X = (i: number) => 56 + i * 3, ticks = dateTicks(keys, [], 0, keys.length + 60, X, 56, 56 + (keys.length + 60) * 3);
    expect(ticks.length).toBeGreaterThan(3);
    ticks.slice(1).forEach((t, i) => expect(t.x - ticks[i].x).toBeGreaterThanOrEqual(56));
    expect(ticks.some(t => t.i > keys.length - 1)).toBe(true);                               // the empty future has dates too
  });
});

describe('the chart\'s default view (the user 2026-12-17)', () => {
  const keys = Array.from({ length: 200 }, (_, i) => `k${String(i).padStart(3, '0')}`);
  const r = row({
    t_start: 'k120', anchors: [{ role: 'pole_start', t: 'k120', price: 800, kind: 'L', provisional: false }, { role: 'pole_end', t: 'k140', price: 1000, kind: 'H', provisional: false },
      { role: 'channel_low_1', t: 'k150', price: 950, kind: 'L', provisional: false }, { role: 'channel_high_2', t: 'k160', price: 990, kind: 'H', provisional: false }],
    lines: [{ role: 'pole', a: { t: 'k120', price: 800 }, b: { t: 'k140', price: 1000 } }, { role: 'upper', a: { t: 'k140', price: 1000 }, b: { t: 'k180', price: 980 } }, { role: 'lower', a: { t: 'k150', price: 950 }, b: { t: 'k180', price: 930 } }],
  });
  const g = geoOf(r, keys);
  it('places the pattern on its bars', () => {
    expect(g.an.map(a => a.x)).toEqual([120, 140, 150, 160]); expect(g.xForm).toBe(140); expect(g.brk).toEqual({ xa: 140, pa: 1000, xb: 180, pb: 980 });
    expect(lineAt(g.brk!, 160)).toBeCloseTo(990, 9);
    expect(anchorLabel('pole_end', 'H')).toBe('P1'); expect(anchorLabel('extreme_2', 'L')).toBe('B2'); expect(anchorLabel('extreme_2', 'H')).toBe('T2'); expect(anchorLabel('neckline_1', 'H')).toBe('');
  });
  it('the dates: from the first point, 0.8 of its length before and 0.5 of empty future after the newest bar', () => {
    const [a, b] = homeX(g), len = 199 - 120;
    expect(a).toBeCloseTo(120 - 0.8 * len, 9); expect(b).toBeCloseTo(199.5 + 0.5 * len, 9);
  });
  it('the prices on the formation; the target only when it widens the axis by at most 1.3 times', () => {
    const lo = keys.map((_, i) => (i < 130 ? 500 : 900)), hi = keys.map((_, i) => (i < 130 ? 600 : 1000));
    // the formation spans 900 to 1000 (its bars from the pole's second half on, its lines, the breakout, the invalidation)
    const lv = { breakout: 1000, target: 1020, invalidation: 920 };
    const [y0, y1] = homeY(g, lo, hi, lv), pad = (1020 - 900) * 0.08;
    expect(y0).toBeCloseTo(900 - pad, 6); expect(y1).toBeCloseTo(1020 + pad, 6);          // 120 of 100: at most 1.3 times, kept
    const far = homeY(g, lo, hi, { ...lv, target: 1060 });
    expect(far).toEqual([900 - 8, 1000 + 8]);                                               // 160 of 100: the target waits at the edge
    expect(fitY(lo, hi, 0, 10)).toEqual([500 - 6, 600 + 6]);
    const L = limits(lo, hi); expect(L.x1 - L.x0).toBeCloseTo(280, 6); expect(L.y0).toBeLessThan(0);
  });
});

describe('labels on the plot (C10) and the formats', () => {
  it('a box goes to the first place that covers nothing and stays inside the plot', () => {
    const plot: Box = [0, 0, 200, 100], occ: Box[] = [[10, 0, 60, 30]];
    expect(placeBox([[10, 15], [10, 50]], 40, 18, occ, plot)).toEqual([10, 50]);
    expect(placeBox([[180, 50]], 40, 18, occ, plot)).toBeNull();
  });
  it('numbers through shared/fmt.ts', () => {
    expect(fPrice(12550)).toBe('12,550'); expect(fPct(0.052)).toBe('+5.2%'); expect(fPct(-0.078)).toBe('−7.8%'); expect(fPct(null)).toBe('—');
    expect(fRp(1.59e10)).toBe('Rp 15.9B'); expect(fTimes(2.1)).toBe('2.1×');
  });
});
