// EXEC-FEATURE-ADD-17DEC FA6: the figures behind the Broker inventory window (data/invWindow.ts) on made-up rows, and RF11's
// lock (app/invSpot.ts).
import { describe, expect, it } from 'vitest';
import { candleGroup, cleanLines, contrast, dailyCloses, escStep, fitLabels, INK, joinLine, lightShade, lineData, lineKey, lineTag, nextMembers, nextRulePicks, niceDomain,
  pearson, rangeRow, rightRoom, sessionCandles, sessionPrices, stackLabels, stretch, valueAt, weekdaysAfter, type Line } from '../../src/data/invWindow';
import { invState } from '../../src/app/invWindow';
import { INV_PALETTE } from '../../src/data/brokerColors';
import { brokerLocked, lineLocked, lockClear, lockKeep, lockKeys, lockToggle, onLock } from '../../src/app/invSpot';
import type { BrokerRow } from '../../src/data/types';

// four sessions; [broker, investor, board, buyValue, sellValue, buyLots, sellLots]
const DAYS: BrokerRow[][] = [
  [['AK', 'Foreign', 'Regular', 1000, 0, 10, 0], ['AK', 'Domestic', 'Regular', 0, 500, 0, 5], ['YP', 'Domestic', 'Regular', 200, 0, 2, 0]],
  [['AK', 'Foreign', 'Regular', 0, 300, 0, 3], ['AK', 'Domestic', 'Nego', 800, 0, 8, 0], ['YP', 'Domestic', 'Regular', 0, 600, 0, 6]],
  [['AK', 'Foreign', 'Regular', 2200, 0, 20, 0], ['YP', 'Foreign', 'Regular', 100, 0, 1, 0]],
  [['AK', 'Domestic', 'Regular', 0, 1100, 0, 10], ['YP', 'Domestic', 'Regular', 500, 0, 5, 0]]
];
const rowsOf = (d: number) => DAYS[d] || [];
const L = (b: string, s: 'B' | 'F' | 'D', a?: Line['a']): Line => ({ b, s, ...(a ? { a } : {}) });

describe('a line is a broker on one side (UD410, C20)', () => {
  it('keys: the code for Both, CODE·F / CODE·D for a side; tags only for EDGE algo picks', () => {
    expect([L('AK', 'B'), L('AK', 'F'), L('AK', 'D')].map(lineKey)).toEqual(['AK', 'AK·F', 'AK·D']);
    expect(lineTag(L('AK', 'B', 'A'))).toBe('');
    expect(lineTag(L('AK', 'F', 'Follower'))).toBe('Follower');
  });
  it('a stored list keeps well formed lines only, each key once', () => {
    expect(cleanLines([{ b:'AK', s:'F' }, { b:'AK', s:'F' }, { b:'ak', s:'B' }, { b:'YP', s:'X' }, { b:'YP', s:'D', a:'Absorber' }, null, 'AK']))
      .toEqual([{ b:'AK', s:'F' }, { b:'YP', s:'D', a:'Absorber' }]);
    expect(cleanLines('not a list')).toEqual([]);
  });
});

describe('D3: Ctrl+click adds the broker to the window (EXEC-REFINE-23DEC, UD514 A)', () => {
  it('adds a broker not on the list as Both, and leaves one that is there, on any side', () => {
    const l = [{ b:'AK', s:'B' as const }, { b:'BK', s:'D' as const }];
    expect(joinLine(l, 'KZ')).toEqual([...l, { b:'KZ', s:'B' }]);
    expect(joinLine(l, 'AK')).toBe(l); expect(joinLine(l, 'BK')).toBe(l);
  });
});

describe('the lines’ sessions', () => {
  const lines = [L('AK', 'B'), L('AK', 'F'), L('AK', 'D'), L('YP', 'B')];
  it('each side reads its own investor rows; Both reads every one; one board', () => {
    const [b, f, d, y] = lineData(rowsOf, 4, lines, 'Regular', 'lot');
    expect([...f.net]).toEqual([10, -3, 20, 0]);
    expect([...d.net]).toEqual([-5, 0, 0, -10]);                 // the Nego row of session 1 is not on the Regular board
    expect([...b.net]).toEqual([5, -3, 20, -10]);
    expect([...y.net]).toEqual([2, -6, 1, 5]);
    const all = lineData(rowsOf, 4, [L('AK', 'D')], 'All', 'lot')[0];
    expect([...all.net]).toEqual([-5, 8, 0, -10]);
  });
  it('value and lots: the unit drawn changes, Corr.’s lots do not', () => {
    const [v] = lineData(rowsOf, 4, [L('AK', 'B')], 'Regular', 'value');
    expect([...v.net]).toEqual([500, -300, 2200, -1100]);
    expect([...v.lots]).toEqual([5, -3, 20, -10]);
  });
  it('a line starts from exactly 0 at the first session drawn and its table Net is its end (mockup v13)', () => {
    const [b] = lineData(rowsOf, 4, [L('AK', 'B')], 'Regular', 'lot');
    expect([0, 1, 2, 3].map(i => valueAt(b, 0, i, true))).toEqual([0, -3, 17, 7]);
    expect([1, 2, 3].map(i => valueAt(b, 1, i, true))).toEqual([0, 20, 10]);
    expect(valueAt(b, 1, 2, false)).toBe(20);                     // Daily: the session's own net
    const close = new Float64Array([100, 110, 121, 110]), ret = new Float64Array([NaN, 0.1, 0.1, -10 / 121]);
    const r = rangeRow(b, 1, 3, close, ret);
    expect(r.end).toBe(10); expect(r.hi).toBe(20); expect(r.lo).toBe(0);
    expect(r.days).toBeCloseTo(100 / 3, 9);                        // one net buy of three sessions
    expect(r.ab).toBeCloseTo(2200 / (20 * 100), 12);              // buy value over buy lots x 100
    expect(r.vs).toBeCloseTo((110 / 1.1 - 1) * 100, 9);
    expect(Number.isNaN(r.cr)).toBe(false);
  });
  it('no buy: no average buy and no vs close (never 0, KS-14)', () => {
    const [d] = lineData(rowsOf, 4, [L('AK', 'D')], 'Regular', 'lot');
    const r = rangeRow(d, 0, 3, new Float64Array([1, 1, 1, 1]), new Float64Array(4).fill(NaN));
    expect(Number.isNaN(r.ab)).toBe(true); expect(Number.isNaN(r.vs)).toBe(true); expect(Number.isNaN(r.cr)).toBe(true);
  });
});

describe('Corr. (UD414 A) and the daily closes', () => {
  it('Pearson over the finite pairs; NaN under three pairs or without variation', () => {
    expect(pearson([1, 2, 3, 4], [2, 4, 6, 8])).toBeCloseTo(1, 12);
    expect(pearson([1, 2, 3, 4], [8, 6, 4, 2])).toBeCloseTo(-1, 12);
    expect(pearson([1, 2, NaN, 4], [1, 2, 3, NaN])).toBeNaN();
    expect(pearson([1, 1, 1], [1, 2, 3])).toBeNaN();
  });
  it('the daily closes come first whatever the chart: an intraday chart’s daily rows, then the chart’s own (FA6)', () => {
    const daily = { d:['2026-01-02', '2026-01-05'], c:[10, 11] };
    expect(dailyCloses({ dailyClose:daily, intraday:{ days:['2026-01-05'], daily:[{ c:99 }] } }, { dates:[], closes:[] })).toBe(daily);
    expect(dailyCloses({ intraday:{ days:['2026-01-05'], daily:[{ c:99 }] } }, { dates:[], closes:[] })).toEqual({ d:['2026-01-05'], c:[99] });
    expect(dailyCloses({}, { dates:['2026-01-05T09:00'], closes:[7] })).toEqual({ d:['2026-01-05'], c:[7] });
  });
  it('a broker session gets its daily close and change; one before the price data has none, and says where the close starts', () => {
    const p = sessionPrices(['2016-01-04', '2016-01-05', '2016-01-06', '2016-01-07'], { d:['2016-01-05', '2016-01-06', '2016-01-07'], c:[100, 110, 99] });
    expect(Number.isNaN(p.close[0])).toBe(true); expect([...p.close].slice(1)).toEqual([100, 110, 99]);
    expect(Number.isNaN(p.ret[1])).toBe(true); expect(p.ret[2]).toBeCloseTo(0.1, 12); expect(p.ret[3]).toBeCloseTo(-0.1, 12);
    expect(p.first).toBe(1); expect(p.bars).toBeNull();
  });
  it('D22: the candles: open, high and low of each session; a missing open is the close, a high or low never inside the body', () => {
    const p = sessionPrices(['d0', 'd1', 'd2', 'd3', 'd4'], { d:['d1', 'd2', 'd3', 'd4'], c:[100, 110, 99, 0], o:[98, 0, 104, 5], h:[105, 108, 103, 6], l:[97, NaN, 100, 4] });
    expect(sessionCandles(p, 0, 4, 1)).toEqual([{ i0:1, i1:1, o:98, h:105, l:97, c:100 }, { i0:2, i1:2, o:110, h:110, l:110, c:110 }, { i0:3, i1:3, o:104, h:104, l:99, c:99 }]);
    // groups start at the same sessions whatever the view (0, 2, 4), so a move never regroups them
    expect(sessionCandles(p, 0, 4, 2)).toEqual([{ i0:0, i1:1, o:98, h:105, l:97, c:100 }, { i0:2, i1:3, o:110, h:110, l:99, c:99 }]);
    expect(sessionCandles(p, 3, 4, 2)).toEqual([{ i0:2, i1:3, o:110, h:110, l:99, c:99 }]);
    expect(sessionCandles({ ...p, bars:null }, 0, 4, 1)).toEqual([]);
    expect(dailyCloses({ intraday:{ days:['d1'], daily:[{ o:1, h:3, l:0.5, c:2 }] } }, { dates:[], closes:[] })).toEqual({ d:['d1'], c:[2], o:[1], h:[3], l:[0.5] });
  });
  it('D22: one candle a session while a session is 2 px or wider, else the fewest whole sessions that are', () => {
    expect([6, 2, 1.99, 1, 0.69, 0.5].map(candleGroup)).toEqual([1, 1, 2, 2, 3, 4]);
  });
});

describe('axes, labels and the view', () => {
  it('a domain in whole steps, so the top grid line is the plot’s top (mockup v8); its step is the pane’s tick step', () => {
    expect(niceDomain(812, 2037, 3)).toEqual([500, 2500, 500]);
    expect(niceDomain(-4630, 5210, 4)).toEqual([-5000, 7500, 2500]);
    expect(niceDomain(0, 0, 4)[1]).toBeGreaterThan(0);
    expect(stretch([0, 10], -1, 1)).toEqual([0, 10]);
    expect(stretch([0, 10], -2, 2)).toEqual([-5, 15]);
  });
  it('the default right room holds the widest badge (mockup v10), at least about 4 % of the view', () => {
    expect(rightRoom(2500, 20, 3000)).toBe(100);
    expect(rightRoom(2500, 20, 1300)).toBe(Math.ceil(2500 * (60 / 1300) / (1 - 60 / 1300)));
    expect(rightRoom(2500, 120, 1000)).toBe(Math.ceil(2500 * 0.14 / 0.86));
    expect(rightRoom(2500, 2000, 1000)).toBe(Math.ceil(2500 * 0.3 / 0.7));
  });
  it('the end badges never cover each other and stay in the pane; those that do not fit are left out, farthest from 0 kept', () => {
    const ys = stackLabels([50, 52, 51, 200], 10, 120);
    const sorted = [...ys].sort((a, b) => a - b);
    for (let k = 1; k < sorted.length; k++) expect(sorted[k] - sorted[k - 1]).toBeGreaterThanOrEqual(15 - 1e-9);
    expect(Math.max(...ys)).toBeLessThanOrEqual(120); expect(Math.min(...ys)).toBeGreaterThanOrEqual(10);
    expect(ys).toEqual([50, 80, 65, 120]);                           // only the badge past the bottom moved up
    expect(fitLabels([1, -2, 3], 0, 100)).toEqual([0, 1, 2]);
    expect(fitLabels([1, -9, 3, 0.5, 7], 0, 30)).toEqual([1, 2, 4]);   // room for three: |−9|, 7, 3
  });
  it('the dates after the data are weekdays', () => {
    expect(weekdaysAfter('2026-12-18', 3)).toEqual(['2026-12-21', '2026-12-22', '2026-12-23']);
  });
});

describe('C20 and B4: the Domestic shade', () => {
  it('reads dark text at 4.5:1 or more and stands apart from the other colours of the chart, for every palette colour', () => {
    for (const c of INV_PALETTE) {
      const s = lightShade(c, INV_PALETTE);
      expect(contrast(s, INK)).toBeGreaterThanOrEqual(4.5);
      expect(s.toLowerCase()).not.toBe(c.toLowerCase());
      for (const o of INV_PALETTE) if (o !== c) expect(s.toLowerCase()).not.toBe(o.toLowerCase());
    }
  });
  it('contrast is WCAG’s', () => {
    expect(contrast('#ffffff', '#000000')).toBeCloseTo(21, 6);
    expect(contrast('#777777', '#777777')).toBeCloseTo(1, 9);
  });
});

describe('EDGE pick (UD417)', () => {
  it('the rule adds its next buyer and next seller each click: 3 + 2 becomes 4 + 3', () => {
    const buyers = ['AA', 'BB', 'CC', 'DD', 'EE'], sellers = ['XX', 'YY', 'ZZ', 'WW'];
    let lines: Line[] = ['AA', 'BB', 'CC', 'XX', 'YY'].map(b => L(b, 'B', 'A'));
    expect(nextRulePicks(lines, buyers, sellers)).toEqual(['DD', 'ZZ']);
    lines = [...lines, L('DD', 'F'), L('ZZ', 'B', 'A')];          // a broker counts as drawn with any of its lines
    expect(nextRulePicks(lines, buyers, sellers)).toEqual(['EE', 'WW']);
    expect(nextRulePicks(['AA', 'BB', 'CC', 'DD', 'EE', 'XX', 'YY', 'ZZ', 'WW'].map(b => L(b, 'B')), buyers, sellers)).toEqual([]);
  });
  it('Followers and Absorbers add three members not drawn yet, each as Both (UD428 B), tagged', () => {
    const m = [{ code:'AK', side:'F' as const, corr:0.4 }, { code:'YP', side:'D' as const, corr:0.3 }, { code:'ZP', side:'F' as const, corr:0.5 },
      { code:'CC', side:'D' as const, corr:-0.2 }, { code:'KZ', side:'F' as const, corr:0.1 }];
    expect(nextMembers([L('ZP', 'F')], m, 'Follower')).toEqual([L('AK', 'B', 'Follower'), L('YP', 'B', 'Follower'), L('KZ', 'B', 'Follower')]);
    expect(nextMembers([], m, 'Absorber', 2)).toEqual([L('CC', 'B', 'Absorber'), L('KZ', 'B', 'Absorber')]);
    expect(nextMembers([], m, 'Follower', 1)).toEqual([L('ZP', 'B', 'Follower')]);
  });
  it('UD428 B: a broker drawn on any side counts as drawn; a member on both sides is added once, at its stronger place', () => {
    const m = [{ code:'AK', side:'F' as const, corr:0.6 }, { code:'AK', side:'D' as const, corr:0.5 }, { code:'YP', side:'D' as const, corr:0.4 },
      { code:'ZP', side:'F' as const, corr:0.3 }, { code:'CC', side:'D' as const, corr:0.2 }];
    expect(nextMembers([], m, 'Follower')).toEqual([L('AK', 'B', 'Follower'), L('YP', 'B', 'Follower'), L('ZP', 'B', 'Follower')]);
    for (const drawn of [L('YP', 'B'), L('YP', 'F'), L('YP', 'D', 'Absorber')])          // drawn on Both, on F, on D
      expect(nextMembers([drawn], m, 'Follower').map(l => l.b)).toEqual(['AK', 'ZP', 'CC']);
    expect(nextMembers(['AK', 'YP', 'ZP', 'CC'].map(b => L(b, 'D')), m, 'Follower')).toEqual([]);
    /* added twice in a row: the next click adds the next three, never a broker again */
    const first = nextMembers([], m, 'Absorber'), next = nextMembers(first, m, 'Absorber');
    expect(first.map(l => l.b)).toEqual(['CC', 'ZP', 'YP']);
    expect(next).toEqual([L('AK', 'B', 'Absorber')]);
    expect(new Set([...first, ...next].map(lineKey)).size).toBe(4);
  });
});

describe('Esc in the window (mockup v12): one step a press', () => {
  it('a pick being made, then an open list, then the picked period, then the highlight', () => {
    const all = { picking:true, menu:true, pick:true, lock:true };
    expect(escStep(all)).toBe('cancel-pick');
    expect(escStep({ ...all, picking:false })).toBe('close-menu');
    expect(escStep({ ...all, picking:false, menu:false })).toBe('clear-pick');
    expect(escStep({ picking:false, menu:false, pick:false, lock:true })).toBe('clear-lock');
    expect(escStep({ picking:false, menu:false, pick:false, lock:false })).toBeNull();
  });
});

describe('RF11: the lock shared by the panel and its window', () => {
  it('a click locks one, a second click on it releases, Ctrl adds or takes off; a code locks every line of its broker', () => {
    lockClear(); let heard = 0; const off = onLock(() => { heard++ });
    lockToggle('AK', false); expect([...lockKeys()]).toEqual(['AK']);
    lockToggle('YP·D', true); expect([...lockKeys()]).toEqual(['AK', 'YP·D']);
    lockToggle('ZP', false); expect([...lockKeys()]).toEqual(['ZP']);                 // a plain click: only that one
    lockToggle('ZP', false); expect(lockKeys().size).toBe(0);                          // again: released
    lockToggle('AK', false); lockToggle('YP·D', true); lockToggle('AK', true); expect([...lockKeys()]).toEqual(['YP·D']);
    expect(brokerLocked('YP')).toBe(true); expect(brokerLocked('AK')).toBe(false);     // the panel marks a broker with any key locked
    expect(lineLocked('YP·D')).toBe(true); expect(lineLocked('YP·F')).toBe(false); expect(lineLocked('YP')).toBe(false);
    lockToggle('YP', true); expect(lineLocked('YP·F')).toBe(true);                     // a bare code locks every line of the broker
    lockKeep(k => k !== 'YP'); expect([...lockKeys()]).toEqual(['YP·D']);
    expect(lockClear()).toBe(true); expect(lockClear()).toBe(false);
    expect(heard).toBeGreaterThan(5); off();
  });
});

describe('the window’s kept choices (D22)', () => {
  it('Candle first, the last choice kept; the height the user dragged kept, one from the smaller window before not', () => {
    expect(invState(null)).toMatchObject({ px:'candle', ch:0, open:true });
    expect(invState({ px:'line', ch:500, chv:2 })).toMatchObject({ px:'line', ch:500 });
    expect(invState({ px:'x', ch:380 })).toMatchObject({ px:'candle', ch:0 });
    expect(invState({ ch:100, chv:2 }).ch).toBe(220);
  });
});
