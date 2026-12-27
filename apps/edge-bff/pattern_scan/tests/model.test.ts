/* EXEC-CHART-PATTERNS F3: the Pattern Scan page's pure part (src/model.ts): the catalogue against the engine's types, the
   filters, the heatmap's counts, the table's order, the chart's default view the user set, its date axis, the labels' places
   and the formats. */
import { describe, expect, it } from 'vitest';
import { PATTERN_TYPES } from '../../chartpatterns/src/types.ts';
import { orderRows } from '../../shared/table-sort.ts';
import { wibTime, clearOf,
  ALL_TYPES, anchorLabel, cmpKey, COLS, counts, dateTicks, defaultCmp, defaultFilters, FAMS, famN, fitY, fPct, fPrice, fRp, fTimes, geoOf, GLYPH,
  historyBars, homeX, homeY, joined, joinStep, keyLab, keyMin, limits, lineAt, match, ownTarget, parseKey, patOf, PATTERNS, periodOf, placeBox, pname, POLE_BYTES, POLE_CAP, POLE_TARGET_FACTOR,
  poleNear, poleOf, poleOk, poleStep, putPole, readPoles, readRows, shapeAnchors, SHAPES, shapeN, scanLeft, leftWords, waiting, slotsOf, STG, STG_G, stageRank, stageTag, stageWord, endOf, TFS, tfPlace, timeAt, type Box, type Poles,
} from '../src/model.ts';
import type { Row } from '../src/types.ts';

const row = (o: Partial<Row> = {}): Row => ({
  ticker: 'BETQ', name: 'Bank Beta Nusa Tbk', sector: 'Financials', tf: '1D', id: 'x1', type: 'bullish_flag', dir: 1, stage: 'awaiting',
  textbook: false, lower_tf: false, box_bars: null, vol_ratio: null, t_start: '2026-11-02', t_seen: '2026-11-20', t_complete: '2026-11-25', t_confirmed: null, t_outcome: null,
  close: 1000, breakout: 1030, target: 1200, invalidation: 950, height: 170, to_breakout: 0.03, to_target: 0.2, progress: null, rr: 4, age_bars: 3,
  anchors: [], lines: [], value20: 5e9, rvol: 1.2, ...o,
});

describe('the catalogue: the engine\'s 32 types as 16 shapes in 6 families', () => {
  it('names every type of the engine once, each shape with its up and its down type', () => {
    expect(PATTERNS.map(p => p.k).sort()).toEqual([...PATTERN_TYPES].sort());
    expect(SHAPES.length).toBe(16); expect(FAMS.length).toBe(6);
    expect(new Set(SHAPES.map(s => s.f))).toEqual(new Set([0, 1, 2, 3, 4, 5]));
    for (const s of SHAPES) expect(GLYPH[s.s], s.s).toBeTruthy();
    expect(PATTERNS.filter(p => p.d === 1).length).toBe(16);
  });
  it('the Base kinds are gone from the catalogue (the user 2026-12-25, "hapus base", CP217); a row of one stored by an older engine is not shown', () => {
    expect([...SHAPES.map(s => s.n), ...FAMS].filter(n => /base/i.test(n))).toEqual([]);
    expect(match(row({ type: 'rally_base_rally' }), defaultFilters())).toBe(false); expect(match(row(), defaultFilters())).toBe(true);
  });
  it('every pattern found is named "Potential …"; a type the catalogue does not know keeps its own words', () => {
    expect(pname({ type: 'support_breakdown', dir: -1 })).toBe('Potential Support Breakdown');
    expect(pname({ type: 'new_shape_up', dir: 1 })).toBe('Potential New Shape Up');
    expect(patOf('new_shape_up', 1).s).toBe('');
  });
  it('the stage words: "In play" for the engine\'s confirmed (PS-R10, CP67), without an arrow; a closed one by how it ended (CP83)', () => {
    expect(stageWord({ stage: 'confirmed', t_confirmed: '2026-12-01' })).toBe('In play');
    expect(STG.map(x => x[1])).toEqual(['All', 'Active', 'Forming', 'Awaiting', 'In play', 'Closed', 'Reached', 'Failed', 'Expired', 'Not broken out']);
    expect(STG.find(x => x[1] === 'In play')![0]).toBe('confirmed');
    /* a failure or an expiry before any breakout is not a failed or an expired breakout, with or without the worker's kind */
    expect(stageWord({ stage: 'failed', t_confirmed: null })).toBe('Not broken out');
    expect(stageWord({ stage: 'expired', t_confirmed: null })).toBe('Not broken out');
    expect(stageWord({ stage: 'failed', t_confirmed: '2026-12-01' })).toBe('Failed');
    expect(stageWord({ stage: 'expired', t_confirmed: '2026-12-01' })).toBe('Expired');
    expect(stageWord({ stage: 'reached', t_confirmed: '2026-12-01' })).toBe('Reached');
    expect(stageWord({ stage: 'failed', t_confirmed: null, end_kind: 'no_breakout' })).toBe('Not broken out');
    expect(stageWord({ stage: 'awaiting', t_confirmed: null, end_kind: null })).toBe('Awaiting');
    const tag = stageTag({ stage: 'failed', t_confirmed: null, end_kind: 'no_breakout', end_reason: 'broke the other way: closed below the lower line' });
    expect(tag).toContain('title="Not broken out: broke the other way: closed below the lower line"'); expect(tag).toContain('q-nob');
    /* the Stage column orders the active stages, then reached, failed, expired, not broken out */
    const order = [row({ stage: 'failed', t_confirmed: null }), row({ stage: 'reached', t_confirmed: 'x' }), row({ stage: 'expired', t_confirmed: 'x' }), row({ stage: 'forming' }), row({ stage: 'failed', t_confirmed: 'x' })]
      .map(r => [stageRank(r), stageWord(r)] as const).sort((a, b) => a[0] - b[0]).map(x => x[1]);
    expect(order).toEqual(['Forming', 'Reached', 'Failed', 'Expired', 'Not broken out']);
    /* "To breakout" reads "passed" only after a breakout */
    const tob = COLS.find(c => c.k === 'tob')!;
    expect(tob.show(row({ stage: 'failed', t_confirmed: null }))).toBe('—'); expect(tob.show(row({ stage: 'failed', t_confirmed: 'x' }))).toBe('passed');
  });
  it('company names through the one display rule (UD71)', () => {
    expect(readRows([row({ name: 'Pt Cipta Sarana Tbk' })])[0].name).toBe('PT Cipta Sarana Tbk');
  });
});

describe('the time of the last screen (ERRORS M1476)', () => {
  it('is the exchange\'s, whatever the reader\'s clock, past midnight too', () => {
    expect(wibTime(new Date('2026-12-27T08:00:00Z'))).toBe('Sun 27 Dec 15:00 WIB');
    expect(wibTime(new Date('2026-12-27T17:05:00Z'))).toBe('Mon 28 Dec 00:05 WIB');
    expect(wibTime(new Date('x'))).toBe('—');
  });
});
describe('the filters only hide what the screen found', () => {
  const F = defaultFilters();
  it('the default shows the active stages of every timeframe, pattern and direction', () => {
    expect(['forming', 'awaiting', 'confirmed'].every(s => match(row({ stage: s as Row['stage'] }), F))).toBe(true);
    expect(['reached', 'failed', 'expired'].some(s => match(row({ stage: s as Row['stage'] }), F))).toBe(false);
    expect(match(row({ stage: 'reached' }), { ...F, st: 'closed' })).toBe(true);
  });
  it('CP83: each way of closing is a choice of its own; a pattern that never broke out is not a failed or an expired one', () => {
    const early = row({ stage: 'failed', t_confirmed: null }), late = row({ stage: 'expired', t_confirmed: null });
    const fail = row({ stage: 'failed', t_confirmed: '2026-12-01' }), exp = row({ stage: 'expired', t_confirmed: '2026-12-01' }), hit = row({ stage: 'reached', t_confirmed: '2026-12-01' });
    const pick = (st: string) => [early, late, fail, exp, hit].filter(r => match(r, { ...F, st })).map(stageWord);
    expect(pick('no_breakout')).toEqual(['Not broken out', 'Not broken out']);
    expect(pick('failed')).toEqual(['Failed']); expect(pick('expired')).toEqual(['Expired']); expect(pick('reached')).toEqual(['Reached']);
    expect(pick('closed')).toHaveLength(5); expect(pick('act')).toHaveLength(0);
    expect(endOf(row({ stage: 'failed', t_confirmed: '2026-12-01', end_kind: 'no_breakout' }))).toBe('no_breakout');   // the worker's kind wins
  });
  it('the page opens on patterns of 1B a day or more, a stock without a figure left out (CP245)', () => {
    expect(F.liq).toBe('1b'); expect(match(row({ value20: 1e9 }), F)).toBe(true); expect(match(row({ value20: 9.9e8 }), F)).toBe(false); expect(match(row({ value20: null }), F)).toBe(false);
  });
  it('how long a running screen still takes, from the pace of the timeframes not finished (CP246)', () => {
    expect(scanLeft([])).toBe(null); expect(scanLeft([{ t: 0, by: { '1D': 0 } }, { t: 20000, by: { '1D': 0 } }])).toBe(null);
    // one timeframe at 1% a second, half done: 50 s; two sharing the worker's time: what each would need, halved over the two
    expect(scanLeft([{ t: 0, by: { '1D': 0.3 } }, { t: 20000, by: { '1D': 0.5 } }])).toBeCloseTo(50000, 0);
    expect(scanLeft([{ t: 0, by: { '1D': 1, '4h': 0, '1h': 0 } }, { t: 10000, by: { '1D': 1, '4h': 0.1, '1h': 0.05 } }])).toBeCloseTo((90000 + 190000) / 2, 0);
    expect([null, 20000, 61000].map(x => leftWords(x))).toEqual(['Reading prices…', 'Under 1 min left', 'About 2 min left']);
    // 1h and 15m have not begun while 4h goes on: the time of 4h, and what comes after it (B8-F1); nothing begun, or one that stands still: not known
    const by = { '1D': 1, '4h': 0.6, '1h': 0, '15m': 0 } as const;
    expect(scanLeft([{ t: 0, by: { '1D': 1, '4h': 0.4, '1h': 0, '15m': 0 } }, { t: 20000, by }])).toBeCloseTo(40000, 0); expect(waiting(by)).toEqual(['1h', '15m']);
    expect(leftWords(40000, waiting(by), ['4h'])).toBe('4h: under 1 min, then 1h and 15m'); expect(waiting({ '1D': 0, '4h': 0 })).toEqual([]);
    expect(scanLeft([{ t: 0, by }, { t: 20000, by }])).toBe(null);
  });
  it('a stage alone, its group, or all: every pattern is in exactly one stage, one group and in All (CP245)', () => {
    const ends = [row({ stage: 'forming' }), row({ stage: 'awaiting' }), row({ stage: 'confirmed', t_confirmed: '2026-12-01' }), row({ stage: 'reached', t_confirmed: '2026-12-01' }), row({ stage: 'failed', t_confirmed: '2026-12-01' }), row({ stage: 'expired', t_confirmed: '2026-12-01' }), row({ stage: 'failed', t_confirmed: null })];
    const n = (st: string) => ends.filter(r => match(r, { ...F, st })).length;
    expect(n('all')).toBe(7); expect(STG_G.map(g => [n(g.k), g.in.reduce((a, [k]) => a + n(k), 0)])).toEqual([[3, 3], [4, 4]]); expect(STG_G.every(g => g.in.every(([k]) => n(k) === 1))).toBe(true);
  });
  it('quality, liquidity, volume, sector, distance, target and search', () => {
    expect(match(row({ textbook: true }), F)).toBe(true); expect(match(row(), F)).toBe(true);   // CP95: Textbook is a mark, no filter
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
  it('CP253 (1): a family counts the types chosen of it, all of them while none is; so a lit count is the rows the list shows', () => {
    const c = new Map([['cup_and_handle|4h', 9], ['cup_breakout|4h', 14], ['cup_short_handle|4h', 8], ['inverted_cup_short_handle|4h', 3]]), f = FAMS.indexOf('Cup');
    expect(f).toBeGreaterThan(-1); expect(famN(c, f, '4h', 1)).toBe(31);
    expect(famN(c, f, '4h', 1, new Set(['cup_short_handle']))).toBe(8); expect(famN(c, f, '4h', 1, new Set(['cup_short_handle', 'cup_breakout']))).toBe(22);
    expect(famN(c, f, '4h', -1, new Set(['cup_short_handle']))).toBe(3);            // none of this way chosen: what the filter leaves out
    expect(famN(c, f, '4h', 1, new Set(['double_top']))).toBe(31);
  });
  it('the heatmap counts by type and timeframe, a family as the sum of its shapes', () => {
    const c = counts([row(), row({ id: 'b' }), row({ type: 'bearish_pennant', dir: -1 }), row({ tf: '4h' })]);
    const flag = SHAPES.find(s => s.s === 'flag')!;
    expect(shapeN(c, flag, '1D', 1)).toBe(2); expect(famN(c, 0, '1D', -1)).toBe(1); expect(famN(c, 0, '4h', 1)).toBe(1);
    expect(ALL_TYPES().size).toBe(32);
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
  it('the future\'s sessions stepped one from the other give the labels timeAt gives (PS-B2: no square of the future per frame)', () => {
    const naive = (keys: string[], slots: string[], i0: number, i1: number, X: (i: number) => number, L: number, R: number) => {
      // the former dateTicks: timeAt from the last bar for every session
      const bpd = Math.max(1, slots.length), days = (i1 - i0) / bpd, unit = days > 400 ? 'm3' : days > 160 ? 'm' : days > 50 ? 'w2' : days > 20 ? 'w' : 'd';
      const out: { i: number; lab: string }[] = []; let lastK = '', px: number[] = [], yrs: boolean[] = [];
      for (let i = Math.max(0, Math.ceil(i0)); i <= Math.floor(i1); i++) {
        const tm = timeAt(keys, slots, i), d = tm.d; if (slots.length && tm.h !== slots[0]) continue;
        const key = unit === 'm3' ? `${d.getUTCFullYear()}-${Math.floor(d.getUTCMonth() / 3)}` : unit === 'm' ? `${d.getUTCFullYear()}-${d.getUTCMonth()}` : unit === 'w2' ? String(Math.floor(+d / 864e5 / 14)) : unit === 'w' ? String(Math.floor((+d / 864e5 + 3) / 7)) : d.toISOString().slice(0, 10);
        if (key === lastK) continue; lastK = key; const x = X(i); if (x < L + 18 || x > R - 18) continue;
        const yr = (unit === 'm3' || unit === 'm') && d.getUTCMonth() === 0;
        if (out.length && x - px[px.length - 1] < 56) { if (yr && !yrs[yrs.length - 1]) { out.pop(); px.pop(); yrs.pop() } else continue }
        out.push({ i, lab: d.toISOString().slice(0, 10) + (tm.h || '') }); px.push(x); yrs.push(yr);
      }
      return out.map(o => o.i);
    };
    const days = Array.from({ length: 40 }, (_, k) => new Date(Date.UTC(2026, 9, 1 + Math.floor(k * 7 / 5))).toISOString().slice(0, 10));
    const sl = ['09:00', '13:00'], h4 = days.flatMap(d => sl.map(h => `${d} ${h}`));
    for (const [keys, slots] of [[days, []], [h4, sl]] as [string[], string[]][]) for (const [i0, i1, k] of [[0, keys.length + 300, 2], [keys.length - 5, keys.length + 40, 9], [keys.length + 3, keys.length + 90, 6], [10.4, keys.length + 25.6, 12]]) {
      const X = (i: number) => 56 + (i - i0) * k, R = 56 + (i1 - i0) * k;
      expect(dateTicks(keys, slots, i0, i1, X, 56, R).map(t => t.i)).toEqual(naive(keys, slots, i0, i1, X, 56, R));
    }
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
  it('draws only the kinds of line the agreed mockup shows: a continuation box\'s low, or any kind the engine adds, is left out and does not stretch the view (CP204 (3), ERRORS M1333)', () => {
    const plain = geoOf(r, keys), more = geoOf({ ...r, lines: [...r.lines, { role: 'box_low', a: { t: 'k140', price: 300 }, b: { t: 'k180', price: 300 } }, { role: 'a_new_kind', a: { t: 'k140', price: 5000 }, b: { t: 'k180', price: 5000 } }] }, keys);
    expect(more).toEqual(plain); expect(more.lines.map(l => l.role)).toEqual(['pole', 'upper', 'lower']);
  });
  it('CP209 (1): the area of a continuation runs over its whole pause, to the breakout or the newest bar; every other pattern\'s ends at its last point', () => {
    const an = [{ role: 'pole_start', t: 'k120', price: 800, kind: 'L' as const, provisional: false }, { role: 'pole_end', t: 'k140', price: 1000, kind: 'H' as const, provisional: false }, { role: 'correction_low', t: 'k150', price: 950, kind: 'L' as const, provisional: false }];
    const c = row({ type: 'continuation_up', t_start: 'k120', anchors: an, t_confirmed: null, t_outcome: null, lines: [{ role: 'pole', a: { t: 'k120', price: 800 }, b: { t: 'k140', price: 1000 } }, { role: 'neckline', a: { t: 'k140', price: 1010 }, b: { t: 'k150', price: 1010 } }] });
    const at = (x: Partial<Row>) => { const q = geoOf({ ...c, ...x }, keys); return [q.xForm, q.xEnd, q.xArea, q.pause] };
    expect(at({})).toEqual([140, 150, 199, 950]);                                        // waiting: the newest bar
    expect(at({ t_confirmed: 'k170', t_outcome: 'k190' })).toEqual([140, 150, 170, 950]);   // broken out: the breakout
    expect(at({ t_outcome: 'k180', stage: 'expired' })).toEqual([140, 150, 180, 950]);      // ended without one: that bar
    expect([g.xArea, g.pause]).toEqual([g.xEnd, null]);
  });
  it('a point\'s label stands clear of the lines that would cross it, on the side it stands (ERRORS M1336)', () => {
    const near: [number, number, number, number][] = [[100, 88, 200, 88]];                // a line 12 px above a point at (100, 100)
    expect(clearOf(near, 92, 108, 92, false)).toBe(83);                                  // P1 above its point: over the line
    expect(clearOf([[100, 108, 200, 108]], 92, 108, 114, true)).toBe(120);               // the mirror, under it
    expect(clearOf([[100, 100, 200, 100]], 92, 108, 92, false)).toBe(92);                // the line through the point itself: no change
    expect(clearOf([[120, 88, 200, 88]], 92, 108, 92, false)).toBe(92);                  // a line beside the text
    expect(clearOf([[100, 88, 200, 88], [90, 78, 200, 78]], 92, 108, 92, false)).toBe(73);  // two lines, one after the other
    expect(clearOf([[92, 40, 108, 200]], 92, 108, 92, false)).toBe(92);                  // too steep to clear within 30 px: it stays
  });
  it('places the pattern on its bars', () => {
    expect(g.an.map(a => a.x)).toEqual([120, 140, 150, 160]); expect(g.xForm).toBe(140); expect(g.brk).toEqual({ xa: 140, pa: 1000, xb: 180, pb: 980 });
    expect(lineAt(g.brk!, 160)).toBeCloseTo(990, 9);
    expect(anchorLabel('pole_end', 'H')).toBe('P1'); expect(anchorLabel('extreme_2', 'L')).toBe('B2'); expect(anchorLabel('extreme_2', 'H')).toBe('T2'); expect(anchorLabel('neckline_1', 'H')).toBe('');
  });
  it('CP82: a reversal\'s lead-in (the engine\'s `lead_in`, drawn by the Terminal\'s I68) changes nothing the page draws or dates', () => {
    const rev = row({ type: 'double_bottom', t_start: 'k130', anchors: [{ role: 'extreme_1', t: 'k130', price: 900, kind: 'L', provisional: false },
      { role: 'neckline', t: 'k140', price: 1000, kind: 'H', provisional: false }, { role: 'extreme_2', t: 'k150', price: 905, kind: 'L', provisional: false }],
      lines: [{ role: 'neckline', a: { t: 'k140', price: 1000 }, b: { t: 'k150', price: 1000 } }] });
    const lead = { ...rev, anchors: [{ role: 'lead_in', t: 'k100', price: 1080, kind: 'H' as const, provisional: false }, ...rev.anchors] };
    const a = geoOf(rev, keys), b = geoOf(lead, keys);
    expect(b).toEqual(a);
    expect(shapeAnchors(lead)).toEqual(rev.anchors);
    expect(b.an.map(p => p.role)).toEqual(['extreme_1', 'neckline', 'extreme_2']); expect(b.xStart).toBe(130);
    expect(homeX(b)).toEqual(homeX(a));
  });
  /* D5 (EXEC-REFINE-23DEC, UD516, the user 2026-12-23: "B: Pola mengisi sekitar seperempat lebar chart, minimal 60 candle
     sejarah") */
  it('the dates: three times the pattern\'s length of history before its first point, 0.5 of empty future after the newest bar', () => {
    const [a, b] = homeX({ xStart: 500, xEnd: 540, last: 549 });
    expect(a).toBeCloseTo(500 - 3 * 40 - 0.5, 9); expect(b).toBeCloseTo(549.5 + 0.5 * 49, 9);
    expect(historyBars(40)).toBe(120);
  });
  it('a pattern of 20 bars or more fills about a quarter of the width: 22 % as its last point is made, 19 % when the candles since are half its length', () => {
    for (const len of [20, 40, 130, 250]) for (const [since, least] of [[0, 0.215], [Math.floor(len / 2), 0.185]]) {
      const [a, b] = homeX({ xStart: 1000, xEnd: 1000 + len, last: 1000 + len + since }), share = len / (b - a);
      expect(share).toBeGreaterThan(least); expect(share).toBeLessThan(0.25);
    }
  });
  it('a short pattern (4 bars) shows 60 whole candles of history, as one of 20 bars does', () => {
    const [a, b] = homeX({ xStart: 500, xEnd: 504, last: 505 });
    expect(a).toBe(439.5); expect(500 - Math.ceil(a)).toBe(60); expect(b).toBe(515.5);        // 10 bars of empty future at least
    expect(homeX({ xStart: 500, xEnd: 520, last: 520 })[0]).toBe(439.5);
  });
  it('a stock with less history shows what it has; a first point before the bars drawn counts from their first', () => {
    expect(homeX({ xStart: 30, xEnd: 60, last: 70 })[0]).toBe(-0.5);
    expect(homeX({ xStart: -400, xEnd: 60, last: 70 })).toEqual([-0.5, 70.5 + 0.5 * 70.5]);
  });
  it('PS-R1/PS-R7: the prices hold every candle of the first view\'s dates, every point (the pole\'s start too) and the levels, with 10 % of room', () => {
    // the pattern of 40 bars on 400 bars (its points 200 later); the bars of the default dates (homeX: 199.5 to ...) lie
    // between 850 and 1000; older bars far lower stay out
    const more = Array.from({ length: 400 }, (_, i) => `k${String(i).padStart(3, '0')}`), later = (k: string) => `k${+k.slice(1) + 200}`;
    const g = geoOf({ ...r, t_start: 'k320', anchors: r.anchors.map(a => ({ ...a, t: later(a.t) })), lines: r.lines.map(l => ({ ...l, a: { ...l.a, t: later(l.a.t) }, b: { ...l.b, t: later(l.b.t) } })) }, more);
    const lo = more.map((_, i) => (i < 199 ? 100 : 850)), hi = more.map((_, i) => (i < 199 ? 200 : 1000));
    const hx = homeX(g), lv = { breakout: 1000, target: 1020, invalidation: 920 };
    expect(hx[0]).toBeCloseTo(199.5, 9);
    const [y0, y1] = homeY(g, lo, hi, lv, hx), pad = (1020 - 800) * 0.1;
    // 800: the pole's start (P0), below every candle of the view; 1020: the target, 220 of 200 (at most 1.3 times)
    expect(y0).toBeCloseTo(800 - pad, 6); expect(y1).toBeCloseTo(1020 + pad, 6);
    const far = homeY(g, lo, hi, { ...lv, target: 1300 }, hx);
    expect(far).toEqual([800 - 20, 1000 + 20]);                                            // 500 of 200: the target waits at the edge
    // the pole's start the person set (extra) and a candle of the dates count too
    expect(homeY(g, lo, hi, lv, hx, [700])[0]).toBeCloseTo(700 - (1020 - 700) * 0.1, 6);
    expect(fitY(lo, hi, 0, 10)).toEqual([100 - 6, 200 + 6]);
    const L = limits(lo, hi); expect(L.x1 - L.x0).toBeCloseTo(560, 6); expect(L.y0).toBeLessThan(0);
  });
  it('the dates reach back to the pole\'s start the person set when it is earlier (the pattern is then longer)', () => {
    const at = { xStart: 500, xEnd: 540, last: 549 };
    expect(homeX(at, 480)).toEqual([480 - 3 * 60 - 0.5, 549.5 + 0.5 * 69]);
    expect(homeX(at, 510)).toEqual(homeX(at));                                                // later than the first point: no change
  });
});

describe('candles narrower than a px are drawn joined (D5: the first view of a daily pattern on 15m candles)', () => {
  it('a bar of 1 px or more is its own candle; below, a power of two, 1 to 2 px a candle', () => {
    expect(joinStep(800, 800)).toBe(1); expect(joinStep(100, 800)).toBe(1);
    expect(joinStep(801, 800)).toBe(2); expect(joinStep(1601, 800)).toBe(4); expect(joinStep(5600, 800)).toBe(8);
    for (const span of [900, 2300, 5600, 9000]) { const px = 800 / span * joinStep(span, 800); expect(px).toBeGreaterThanOrEqual(1); expect(px).toBeLessThanOrEqual(2) }
  });
  it('the first open, the highest high, the lowest low, the last close; a bar without its prices left out', () => {
    const b = { o: [10, 12, null, 11], h: [13, 15, 99, 12], l: [9, 11, 1, 8], c: [12, 14, 5, 9] };
    expect(joined(b, 0, 3)).toEqual([10, 15, 8, 9]); expect(joined(b, 1, 1)).toEqual([12, 15, 11, 14]); expect(joined(b, 2, 2)).toBeNull();
  });
  it('the bars\' times are the same read again (each key is read once)', () => {
    const keys = ['2026-12-10 09:00', '2026-12-10 09:15'], a = timeAt(keys, ['09:00', '09:15'], 1);
    expect(timeAt(keys, ['09:00', '09:15'], 1)).toBe(a); expect(a).toEqual(parseKey(keys[1]));
    expect(timeAt(keys, ['09:00', '09:15'], 2)).toEqual({ d: parseKey('2026-12-11').d, h: '09:00' });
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

/* ---------- PS-R3 and PS-R5: 15m, and a pattern drawn on another timeframe's candles ---------- */
describe('the timeframes and another timeframe\'s candles (PS-R3, PS-R5)', () => {
  it('15m, 1h, 4h, 1D in the page\'s order', () => { expect(TFS.map(t => t.k)).toEqual(['15m', '1h', '4h', '1D']) });
  it('a bar\'s period: its open time for its timeframe\'s length, inside its day; 1D its day', () => {
    const d = keyMin('2026-12-14');
    expect(periodOf('2026-12-14', '1D')).toEqual([d, d + 1440]);
    expect(periodOf('2026-12-14 13:00', '4h')).toEqual([d + 780, d + 1020]);
    expect(periodOf('2026-12-14 15:45', '15m')).toEqual([d + 945, d + 960]);
  });
  // 15m bars of two days: 09:00 .. 09:45 each (4 bars a day here), the low of day 2 on its third bar, its high on its first
  const k15 = ['2026-12-10 09:00', '2026-12-10 09:15', '2026-12-10 09:30', '2026-12-10 09:45', '2026-12-11 09:00', '2026-12-11 09:15', '2026-12-11 09:30', '2026-12-11 09:45'];
  const lo = [10, 9, 9.5, 9.8, 9.6, 9.4, 9.1, 9.3], hi = [11, 10.5, 10.4, 10.2, 12, 11.5, 11, 10.9];
  const place = tfPlace(k15, lo, hi, '1D', '15m');
  it('a 1D point goes to the 15m candle of its day that holds its low or its high; a time to its first or last candle', () => {
    expect(place('2026-12-11', 9.1, 'L')).toBe(6); expect(place('2026-12-11', 12, 'H')).toBe(4);
    expect(place('2026-12-10', 9, 'L')).toBe(1);
    expect(place('2026-12-11', null, 'start')).toBe(4); expect(place('2026-12-11', null, 'end')).toBe(7);
  });
  it('a point before the first bar goes before 0 (off the chart), by the bars\' mean length; a stored start keeps its own timeframe', () => {
    const x = place('2026-12-09', 8, 'L') as number;
    expect(x).toBeLessThan(0);
    expect(place('2026-12-11 09:15', 9.4, 'L', '15m')).toBe(5);
    expect(place('2026-12-11 09:00', 9.1, 'L', '1h')).toBe(6);                               // a 1h start: the 15m candle of its hour with the low
  });
  it('a 15m point on 1D candles: the day that holds it', () => {
    const p1 = tfPlace(['2026-12-10', '2026-12-11'], [9, 9.1], [11, 12], '15m', '1D');
    expect(p1('2026-12-11 09:30', 9.1, 'L')).toBe(1); expect(p1('2026-12-10 09:45', 9.8, 'H')).toBe(0);
  });
  it('the pattern placed on the 15m candles: its points and lines move, its levels stay', () => {
    const r = row({ type: 'bullish_tight_flag', t_start: '2026-12-10', anchors: [{ role: 'pole_start', t: '2026-12-10', price: 9, kind: 'L', provisional: false },
      { role: 'pole_end', t: '2026-12-11', price: 12, kind: 'H', provisional: false }],
      lines: [{ role: 'pole', a: { t: '2026-12-10', price: 9 }, b: { t: '2026-12-11', price: 12 } }], t_seen: '2026-12-11', t_confirmed: '2026-12-11' });
    const g = geoOf(r, k15, place);
    expect(g.an.map(a => a.x)).toEqual([1, 4]); expect(g.lines[0]).toEqual({ role: 'pole', xa: 1, pa: 9, xb: 4, pb: 12 });
    expect(g.xSeen).toBe(7); expect(g.xConf).toBe(7); expect(g.xStart).toBe(1);
  });
});

/* ---------- PS-R2: the pole's start the person sets (CP62 1A 2B 3B; CP69 B: the pole factor) ---------- */
describe('the pole\'s start the person sets (PS-R2)', () => {
  const bull = row({ type: 'bullish_flag', dir: 1, target: 1160, anchors: [{ role: 'pole_start', t: 'k0', price: 800, kind: 'L', provisional: false },
    { role: 'pole_end', t: 'k5', price: 1000, kind: 'H', provisional: false }] });
  it('1A: only the patterns that open with a pole: flags, pennants, tight flags', () => {
    expect(poleOf(bull)?.top.price).toBe(1000);
    expect(poleOf({ ...bull, type: 'double_bottom' })).toBeNull();
    expect(poleOf({ ...bull, anchors: bull.anchors.slice(1) })).toBeNull();
  });
  it('3B, CP69 B: the target moves by the pole factor of the change of the pole\'s height; at EDGE\'s start it is EDGE\'s', () => {
    const pole = poleOf(bull)!;
    expect(POLE_TARGET_FACTOR).toBe(0.8);
    expect(ownTarget(bull, pole, 800)).toBe(1160);
    expect(ownTarget(bull, pole, 750)).toBeCloseTo(1160 + 0.8 * 50, 9);
    const bear = { ...bull, dir: -1 as const, target: 640 }, bp = { start: { ...pole.start, price: 1200 }, top: { ...pole.top, price: 1000 } };
    expect(ownTarget(bear, bp, 1250)).toBeCloseTo(640 - 0.8 * 50, 9);
  });
  it('1A: a start holds a candle\'s low (bullish) before the pole\'s top, below the top; [ and ] step over the others', () => {
    const lo = [800, 1010, 790, 805, 900, 990, 950], hi = lo.map(v => v + 20);
    expect(poleOk(lo, hi, 1, 5, 1000, 1)).toBe(false);                                    // its low above the top
    expect(poleOk(lo, hi, 5, 5, 1000, 1)).toBe(false);                                    // the top's own candle
    expect(poleNear(lo, hi, 1.2, 5, 1000, 1)).toBe(0);
    expect(poleStep(lo, hi, 0, 1, 5, 1000, 1)).toBe(2); expect(poleStep(lo, hi, 4, 1, 5, 1000, 1)).toBeNull();
    expect(poleStep(lo, hi, 2, -1, 5, 1000, 1)).toBe(0);
    // bearish: a candle's high above the top
    expect(poleOk([0, 0], [990, 1010], 0, 2, 1000, -1)).toBe(false); expect(poleOk([0, 0], [990, 1010], 1, 2, 1000, -1)).toBe(true);
  });
  it('2B: the starts kept read back; the newest POLE_CAP within POLE_BYTES; one taken out', () => {
    let all: Poles = {};
    for (let i = 0; i < POLE_CAP + 20; i++) all = putPole(all, `TK${i}|1D|bullish_flag:${i}`, { t: '2026-12-14', tf: '1D', p: 1000 + i, at: i });
    expect(Object.keys(all).length).toBe(POLE_CAP);
    expect(all['TK0|1D|bullish_flag:0']).toBeUndefined(); expect(all[`TK${POLE_CAP + 19}|1D|bullish_flag:${POLE_CAP + 19}`].p).toBe(1000 + POLE_CAP + 19);
    expect(JSON.stringify(JSON.stringify(all)).length).toBeLessThanOrEqual(POLE_BYTES);
    expect(readPoles(JSON.stringify(all))).toEqual(all);
    const k = `TK${POLE_CAP}|1D|bullish_flag:${POLE_CAP}`;
    expect(putPole(all, k, null)[k]).toBeUndefined();
    expect(readPoles('{"a":{"t":"bad","tf":"1D","p":1},"b":{"t":"2026-12-14 09:15","tf":"15m","p":5,"at":3}}')).toEqual({ b: { t: '2026-12-14 09:15', tf: '15m', p: 5, at: 3 } });
    expect(readPoles('not json')).toEqual({});
  });
});

/* CP81 (the user 2026-12-18: "keyword search jg harus semua table, not just ticker"; the screenshot: "resistance" found no
   pattern): the search box reads every column as the table shows it. */
import { lowerTfNote, rowText, searchHit, STAGE_ORDER } from '../src/model.ts';
import { cell } from '../src/table.ts';
/* CP170 (the user 2026-12-24: a triple the engine reads by its second way "masuk ke lower TF"): the tag's sentence says
   what the row is. A box keeps its bars; any other pattern is named by its own name, so no type is listed here. */
describe('the Lower TF tag says why the row carries it (CP36, CP129, CP170)', () => {
  it('a box by its bars, a triple top or bottom and a continuation by their own names', () => {
    expect(lowerTfNote(row({ type: 'resistance_breakout', lower_tf: true, box_bars: 22 }))).toBe('a box of 22 bars: may read as a sideways channel on a lower timeframe');
    expect(lowerTfNote(row({ type: 'triple_top', dir: -1, lower_tf: true }))).toBe('a small triple top: may read as a triple top on a lower timeframe');
    expect(lowerTfNote(row({ type: 'triple_bottom', lower_tf: true }), true)).toBe('A small triple bottom: it may read as a triple bottom on a lower timeframe');
    expect(lowerTfNote(row({ type: 'continuation_up', lower_tf: true }))).toBe('a small continuation up: may read as a continuation up on a lower timeframe');
  });
  it('the table\'s tag carries that sentence, and only on a row with the mark', () => {
    expect(cell(row({ type: 'triple_top', dir: -1, lower_tf: true }), 'pat')).toContain('title="A small triple top: it may read as a triple top on a lower timeframe">Lower TF</span>');
    expect(cell(row({ type: 'triple_top', dir: -1 }), 'pat')).not.toContain('Lower TF');
  });
});
describe('the search reads every column as shown (CP81)', () => {
  const F = defaultFilters();
  const rs = row({ type: 'resistance_breakout', dir: 1, stage: 'confirmed', t_confirmed: '2026-12-01', textbook: true, tf: '4h', close: 1234, breakout: 1780, to_target: -0.097, progress: 0.36 });
  it('finds a row by its pattern, sector, timeframe, stage, Textbook and figures, each word in any order and case', () => {
    for (const q of ['resistance', 'Resistance Breakout', 'potential resistance', 'financials', '4h', 'in play', 'textbook', '1,780', '1780', '1,234', '−9.7', '-9.7', '36%', 'bank beta', 'BETQ', 'betq 4h resistance'])
      expect(match(rs, { ...F, q }), q).toBe(true);
    for (const q of ['support', '1h', 'reached', 'zz', 'resistance zz']) expect(match(rs, { ...F, q }), q).toBe(false);
    expect(match(row(), { ...F, q: 'textbook' })).toBe(false);          // the Textbook tag only where the row has it
  });
  it('the heatmap counts follow the search as the table does (the same match)', () => {
    const rows = [rs, row({ ticker: 'ZEDQ', name: 'Zed Tbk' })];
    expect(rows.filter(r => match(r, { ...F, q: 'resistance' }, { noTf: true, noPat: true, noDir: true })).map(r => r.ticker)).toEqual(['BETQ']);
  });
  /** the text a cell shows: its markup without the logo, the tags taken as words */
  const shown = (html: string) => html.replace(/<(img|span) class="slg[^>]*>(<\/span>)?|<span class="slg[\s\S]*?<\/span>/g, ' ').replace(/<[^>]+>/g, ' ')
    .replace(/&amp;/g, '&').replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&quot;/g, '"').replace(/&#39;/g, "'").replace(/[\s·]+/g, ' ').trim();
  const norm = (t: string) => t.replace(/[\s·]+/g, ' ').trim();
  it('each column\'s searched text is what its cell shows, for every stage, with and without a target, textbook or not', () => {
    const rows = STAGE_ORDER.flatMap(st => [false, true].flatMap(tb => [null, 1200].flatMap(t => [null, '2026-12-01'].map(tc => row({ stage: st, textbook: tb, target: t, invalidation: t && 950, progress: st === 'forming' ? null : 0.5, t_confirmed: tc })))));
    expect(rows.length).toBeGreaterThan(10);
    for (const r of rows) for (const c of COLS) expect(shown(cell(r, c.k)), `${c.k} ${r.stage}`).toBe(norm(c.show(r)));
  });
  it('a row\'s text is every column\'s, so a column added to the table is searched too', () => {
    const t = rowText(rs);
    for (const c of COLS) expect(t.includes(norm(c.show(rs)).toLowerCase().replace(/\u2212/g, '-').split(' ')[0]), c.k).toBe(true);
    expect(searchHit(rs, '   ')).toBe(true);
  });
});

describe('To target (ERRORS M1104)', () => {
  it('never answers with a closed pattern: its target is met or gone', () => {
    const F = { ...defaultFilters(), tgt: '10' }, closed = { ...F, st: 'closed' }, gone = { stage: 'failed' as const, t_outcome: '2026-12-01' };
    expect(match(row(), F)).toBe(true); expect(match(row({ to_target: 0.05 }), F)).toBe(false);
    expect(match(row(gone), { ...closed, tgt: '0' })).toBe(true); expect(match(row(gone), closed)).toBe(false);
  });
});
