/* FUTURE_PLAN EDGE-ALGO-FLOW (lab): the EDGE algo file as the page reads it (app/algo/model.ts): the two parts join only when
   the older part is the one the recent part names; the sessions land on the chart's candles (a day, a week, an intraday
   day); the lines sum from the first candle in view, a candle without a value has no point; A5's marked sessions group in
   episodes; a member's "in the group since"; the fit of the Members window. The documents are made up here in the
   publisher's shape (apps/terminal-publisher/edge_algo.py part_doc and parts). */
import { describe, expect, it } from 'vitest';
import { corrOf, cumulative, episodes, fitOf, joinParts, memberSince, onCandles, pickAt, sessionAt, type AlgoPart } from '../../src/app/algo/model';

const COLS = ['d', 'r', 'note', 'tv', 'fol', 'abs', 'exp', 'gz', 'gm', 'pz', 'ss', 'sm'];
const PICK_COLS = ['from', 'window_from', 'window_to', 'sessions', 'pool', 'status', 'a', 'b', 'sd', 'n', 'F', 'A', 'S'];
function part(name: 'recent' | 'older', days: (string | number | null)[][], picks: unknown[][], extra: Partial<AlgoPart> = {}): AlgoPart {
  const cols: Record<string, unknown[]> = Object.fromEntries(COLS.map((c, k) => [c, days.map(r => r[k])]));
  return { schema_version:1, dataset:'algo', ticker:'BBRI', rule:1, members:['AK:F', 'YP:D', 'ZP:F'],
    picks:{ columns:PICK_COLS, rows:picks }, days:{ columns:COLS, ...cols }, switch:{}, part:{ name, rows:days.length }, ...extra };
}
const day = (d: string, fol: number | null, extra: Partial<Record<string, unknown>> = {}) =>
  COLS.map(c => c === 'd' ? d : c === 'fol' ? fol : c === 'r' ? 0.01 : c === 'tv' ? 1e12 : c === 'gm' || c === 'sm' ? 0 : c === 'note' ? null : (extra[c] ?? null)).map((v, k) => COLS[k] in extra ? extra[COLS[k]] as any : v);
const P1 = ['2025-12-01', null, null, 0, 0, 'short_history', null, null, null, null, [], [], []];
const P2 = ['2026-01-02', '2025-01-02', '2025-12-31', 250, 40, 'ok', 0.001, 1.2, 0.08, 248, [[0, 0.41, 0.09], [2, 0.2, 0.03]], [[1, -0.3, 0.12]], [[0, 0.5, 0.09]]];
const P3 = ['2026-02-02', '2025-02-03', '2026-01-30', 250, 40, 'ok', 0.002, 1.1, 0.07, 247, [[0, 0.38, 0.08]], [[1, -0.25, 0.1]], []];
const older = part('older', [day('2025-12-30', null), day('2025-12-31', null)], [P1], { part:{ name:'older', to:'2026-01-01', rows:2, digest:'d1' } });
const recent = part('recent', [day('2026-01-02', 10), day('2026-01-05', -4), day('2026-02-02', 6, { sm:1, pz:-1.5, ss:0.03 }), day('2026-02-03', 1, { sm:1 })],
  [P2, P3], { through:'2026-02-03', status:{ state:'ok', from:'2026-02-02', sessions:250, followers:1, absorbers:1 },
              part:{ name:'recent', from:'2026-01-01', rows:4, older:{ digest:'d1', rows:2 } },
              switch:{ '2026-02-02':[['AK', 'F', 0.5, -0.2, 0.03]] } });

describe('the parts', () => {
  it('join only when the older part is the one the recent part names', () => {
    const both = joinParts(recent, older);
    expect(both.whole).toBe(true);
    expect(both.days.d).toEqual(['2025-12-30', '2025-12-31', '2026-01-02', '2026-01-05', '2026-02-02', '2026-02-03']);
    expect(both.picks.map(p => p.from)).toEqual(['2025-12-01', '2026-01-02', '2026-02-02']);
    expect(both.picks[1].F).toEqual([{ code:'AK', side:'F', corr:0.41, share:0.09 }, { code:'ZP', side:'F', corr:0.2, share:0.03 }]);
    expect(both.picks[1].A[0]).toEqual({ code:'YP', side:'D', corr:-0.3, share:0.12 });
    expect(both.switchers['2026-02-02']).toEqual([{ code:'AK', side:'F', long:0.5, short:-0.2, share:0.03 }]);
    const other = joinParts(recent, { ...older, part:{ ...older.part, digest:'another publication' } });
    expect(other.whole).toBe(false);
    expect(other.days.d[0]).toBe('2026-01-02');
    expect(joinParts(recent).status.state).toBe('ok');
  });
  it('a pick that holds both parts is kept once', () => {
    const r2 = { ...recent, picks:{ columns:PICK_COLS, rows:[P1, P2, P3] } };
    expect(joinParts(r2, older).picks.map(p => p.from)).toEqual(['2025-12-01', '2026-01-02', '2026-02-02']);
  });
  it('the pick in force on a date is the latest from or before it', () => {
    const d = joinParts(recent, older);
    expect(pickAt(d.picks, '2025-11-30')).toBeNull();
    expect(pickAt(d.picks, '2026-01-31')!.from).toBe('2026-01-02');
    expect(pickAt(d.picks, '2026-02-02')!.from).toBe('2026-02-02');
    expect(sessionAt(d.days, '2026-01-04')).toBe(2);
    expect(sessionAt(d.days, '2025-01-01')).toBe(-1);
  });
});

describe('the candles', () => {
  const d = joinParts(recent, older);
  it('a daily chart: one session per candle; no value before the first ok pick', () => {
    const dates = ['2025-12-30', '2025-12-31', '2026-01-02', '2026-01-05', '2026-02-02', '2026-02-03', '2026-02-04'];
    const o = onCandles(d.days, dates.length, x => dates.indexOf(x));
    expect([...o.has]).toEqual([0, 0, 1, 1, 1, 1, 0]);
    expect([...o.fol]).toEqual([0, 0, 10, -4, 6, 1, 0]);
    expect([...o.sm]).toEqual([0, 0, 0, 0, 1, 1, 0]);
    // from the first candle in view; a candle without a value (before the pick, after the data) has no point
    const c = cumulative(o.fol, o.has, 0);
    expect([...c].map(v => Number.isNaN(v) ? null : v)).toEqual([null, null, 10, 6, 12, 13, null]);
    const c3 = cumulative(o.fol, o.has, 3);
    expect([...c3].map(v => Number.isNaN(v) ? null : v)).toEqual([null, null, null, -4, 2, 3, null]);
  });
  it('a weekly chart: the sessions of a week add up on its candle', () => {
    const weeks = ['2025-12-29', '2026-01-05', '2026-02-02'];
    const of = (x: string) => x < '2026-01-05' ? 0 : x < '2026-02-02' ? 1 : 2;
    const o = onCandles(d.days, 3, of);
    expect([...o.fol]).toEqual([10, -4, 7]);
    expect([...o.has]).toEqual([1, 1, 1]);
  });
  it('an intraday chart: every candle of a day shows that day, and the sum takes the day once', () => {
    const dayOf = Int32Array.from([0, 0, 1, 1, 1, 2]), days = ['2026-01-02', '2026-01-05', '2026-02-02'];
    const o = onCandles(d.days, 6, () => -1, dayOf, days);
    expect([...o.fol]).toEqual([10, 10, -4, -4, -4, 6]);
    const c = cumulative(o.fol, o.has, 1, dayOf);
    expect([...c].map(v => Number.isNaN(v) ? null : v)).toEqual([null, 10, 6, 6, 6, 12]);
  });
});

describe('the Members window', () => {
  const d = joinParts(recent, older);
  it('A5: the marked sessions within 5 sessions of each other are one episode', () => {
    expect(episodes(d.days)).toEqual([{ start:'2026-02-02', last:'2026-02-03', days:['2026-02-02', '2026-02-03'] }]);
  });
  it('a member is in the group since the first pick of its unbroken run', () => {
    expect(memberSince(d.picks, d.picks[2], 'F', 'AK', 'F')).toBe('2026-01-02');
    expect(memberSince(d.picks, d.picks[1], 'F', 'ZP', 'F')).toBe('2026-01-02');
  });
  it('the fit is the Corr. of the return with the followers over the traded value, over the sessions with both', () => {
    expect(corrOf([1, 2, 3, 4, 5, 6, 7, 8, 9, 10], [2, 4, 6, 8, 10, 12, 14, 16, 18, 20])).toBeCloseTo(1, 12);
    expect(corrOf([1, 2, 3], [1, 2, 3])).toBeNaN();                      // under 10 sessions
    const f = fitOf(d.days, d.days.d.length - 1);
    expect(f.sessions).toBe(6);
    expect(f.followers).toBeNaN();                                       // 4 sessions with a value: under 10
  });
});

/* A4-A7 (UD309): the new columns and the marked sessions' details, as the publisher writes them (edge_algo.py part_doc) */
describe('A4, A6, A7', () => {
  const COLS2 = [...COLS, 'pz10', 'bz', 'bm', 'um', 'vm'];
  const at = (d: string, v: Record<string, unknown>) => COLS2.map(c => c === 'd' ? d : c === 'fol' ? 5 : c === 'r' ? -0.01 : c === 'tv' ? 1e12
    : ['gm', 'sm', 'bm', 'um', 'vm'].includes(c) ? (v[c] ?? 0) : c === 'note' ? null : (v[c] ?? null));
  const rows = [at('2026-01-02', { bz:-0.5, pz10:-0.2 }), at('2026-01-05', { bz:-2.4, bm:1, um:1, pz10:-1.6 }),
                at('2026-01-06', { bz:-2.1, bm:1, um:1 }), at('2026-02-02', { vm:1 })];
  const rec: AlgoPart = { schema_version:1, dataset:'algo', ticker:'BBRI', rule:1, members:['AK:F'], picks:{ columns:PICK_COLS, rows:[P2, P3] },
    days:{ columns:COLS2, ...Object.fromEntries(COLS2.map((c, k) => [c, rows.map(r => r[k])])) } as any, switch:{},
    break:{ '2026-01-05':['2025-09-01', -0.2, 0.5], '2026-01-06':['2025-09-01', -0.15, 0.48] },
    under:{ '2026-01-05':[4210.5, 0.25, 9, [['ZP', 'F', 4300.5, 0.12], ['YP', 'D', 4100.25, 0.13]]], '2026-01-06':[4180, 0.23, 1, [['ZP', 'F', 4290, 0.23]]] },
    valley:{ '2026-02-02':['2025-11-03', '2025-12-29', -0.061, 5.4e10] },
    part:{ name:'recent', from:'2026-01-01', rows:4, older:{ digest:'d9', rows:2 } } };
  it('the parts carry the new columns and each mark\'s details by session', () => {
    const d = joinParts(rec);
    expect(d.days.bz).toEqual([-0.5, -2.4, -2.1, null]);
    expect(d.days.bm).toEqual([0, 1, 1, 0]);
    expect(d.breaks['2026-01-05']).toEqual({ pick:'2025-09-01', r20:-0.2, r60:0.5 });
    expect(d.under['2026-01-05']).toEqual({ cost:4210.5, share:0.25, count:9, members:[{ code:'ZP', side:'F', cost:4300.5, share:0.12 }, { code:'YP', side:'D', cost:4100.25, share:0.13 }] });
    expect(d.valleys['2026-02-02']).toEqual({ low1:'2025-11-03', low2:'2025-12-29', move:-0.061, net:5.4e10 });
  });
  it('a part without the new columns (an older publisher\'s) has no value, never 0', () => {
    const d = joinParts(recent, older);
    expect(d.days.bz).toEqual([null, null, null, null, null, null]);
    expect(d.days.bm.every(v => v === null)).toBe(true);
    expect(d.under).toEqual({}) ; expect(d.valleys).toEqual({});
    const o = onCandles(d.days, 6, x => d.days.d.indexOf(x), undefined, undefined, d.under);
    expect([...o.bz].every(Number.isNaN)).toBe(true);
    expect([...o.uc].every(Number.isNaN)).toBe(true);
  });
  it('on the candles: A4 z every session, the marks, A6\'s cost on its marked sessions only', () => {
    const d = joinParts(rec), dates = d.days.d;
    const o = onCandles(d.days, dates.length + 1, x => dates.indexOf(x), undefined, undefined, d.under);
    expect([...o.bz].map(v => Number.isNaN(v) ? null : v)).toEqual([-0.5, -2.4, -2.1, null, null]);
    expect([...o.bm]).toEqual([0, 1, 1, 0, 0]);
    expect([...o.um]).toEqual([0, 1, 1, 0, 0]);
    expect([...o.vm]).toEqual([0, 0, 0, 1, 0]);
    expect([...o.uc].map(v => Number.isNaN(v) ? null : v)).toEqual([null, 4210.5, 4180, null, null]);
  });
  it('A4 and A6 marks group in episodes as A5\'s', () => {
    const d = joinParts(rec);
    expect(episodes(d.days, 'bm')).toEqual([{ start:'2026-01-05', last:'2026-01-06', days:['2026-01-05', '2026-01-06'] }]);
    expect(episodes(d.days, 'um').length).toBe(1);
    expect(episodes(d.days)).toEqual([]);
  });
});
