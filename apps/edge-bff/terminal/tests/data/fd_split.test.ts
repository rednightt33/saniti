// EXEC-BROKER-INV-PANEL (user 2026-11-06): Top brokers' Domestic / Foreign / Total lanes and the Foreign × Domestic map
import { describe, expect, it } from 'vitest';
import { fdQuadrant, fdShown, fdSplit } from '../../src/data/brokerAgg';
import { mapLimit, mapSvg } from '../../src/app/fdMap';
import { bandarBalance } from '../../src/app/broker';

describe('Top N groups split by investor type', () => {
  // brokers' nets by investor type (domestic d, foreign f); total buy value 1,000
  const part = new Map([['NI', { d:500, f:-20 }], ['CC', { d:300, f:10 }], ['ZP', { d:30, f:-250 }], ['BB', { d:-40, f:-60 }]]);
  it('buy = the buyers\' net, sell = the sellers\' net sale, each split; domestic + foreign = total', () => {
    const s = fdSplit(['NI', 'CC'], ['ZP', 'BB'], part, 1000);
    expect(s.buy).toEqual({ t:790, d:800, f:-10 });             // NI 480 + CC 310; domestic 800, foreign −10 (against)
    expect(s.sell).toEqual({ t:320, d:10, f:310 });             // ZP −220 and BB −100 sold: domestic −30+40 = 10, foreign 310
    expect(s.net).toEqual({ t:470, d:790, f:-320 });
    expect(s.rd + s.rf).toBeCloseTo(s.ratio, 12);
    expect(s.ratio).toBeCloseTo(0.47, 12); expect(s.rd).toBeCloseTo(0.79, 12); expect(s.rf).toBeCloseTo(-0.32, 12);
  });
  it('the total equals the verdict\'s net for the same Top N', () => {
    const list = [{ b:'NI', bv:600, sv:120 }, { b:'CC', bv:400, sv:90 }, { b:'ZP', bv:0, sv:220 }, { b:'BB', bv:0, sv:100 }];
    const bal = bandarBalance(list, 2), s = fdSplit(bal.buyers, bal.sellers, part, bal.total);
    expect(s.net.t).toBe(bal.net); expect(s.ratio).toBeCloseTo(bal.ratio, 12);
  });
  it('no buy value: ratios 0, not NaN', () => {
    const s = fdSplit([], [], part, 0);
    expect([s.ratio, s.rd, s.rf]).toEqual([0, 0, 0]);
  });
});

describe('Foreign × Domestic map', () => {
  it('quadrants by sign (0 counts as positive)', () => {
    expect([fdQuadrant(1, 1), fdQuadrant(-1, 1), fdQuadrant(1, -1), fdQuadrant(-1, -1)]).toEqual([0, 1, 2, 3]);
    // QA round 3: a part that shows as 0.00% is flat (Nego 0.0 / 0.0 was "Both accumulating"); EXEC-QA5-FIX: two decimals
    expect([fdQuadrant(0, 0), fdQuadrant(-0.004, 0.004), fdQuadrant(0, 5), fdQuadrant(0.001, -5), fdQuadrant(5, 0), fdQuadrant(-5, -0.0049)]).toEqual([4, 4, 5, 6, 7, 8]);
    expect([fdQuadrant(0.005, 0.005), fdQuadrant(-0.005, 0.005), fdQuadrant(0.04, -0.04)]).toEqual([0, 1, 2]);
  });
  it('the axis half-range: at least 12 % with room, rounded to 5 (10 above 40)', () => {
    expect(mapLimit([1, -3])).toBe(15); expect(mapLimit([24.2, -9.2, 15.1])).toBe(30); expect(mapLimit([60])).toBe(70);
  });
  it('a point beyond the range is drawn hollow at the edge; non-finite points are left out', () => {
    const svg = mapSvg([{ label:'5D', x:50, y:2, r:52, cur:true, tip:'' }, { label:'1D', x:NaN, y:1, r:1, cur:false, tip:'' }], 15);
    expect(svg).toContain('fill="var(--surface)" stroke="var(--text)" stroke-width="1.2"');
    expect(svg).not.toContain('>1D<');
  });
});

// EXEC-FD-WINDOW (user 2026-11-07): the window's trail, its per-session changes and the map's marked point
import { fdAt, fdTrail } from '../../src/app/broker';
import { fdCross, fdNearest, trailDeltas, trailPlot, trailSvg } from '../../src/app/fdMap';
describe('Foreign × Domestic window', () => {
  // four sessions; per session each broker's buy and sell value by investor type (F foreign, D domestic)
  const DAYS: Record<string, { F: [number, number]; D: [number, number] }>[] = [
    { AA:{ F:[100, 0], D:[0, 20] }, BB:{ F:[0, 60], D:[10, 0] } },
    { AA:{ F:[50, 0], D:[30, 0] }, BB:{ F:[0, 0], D:[0, 90] } },
    { AA:{ F:[0, 40], D:[0, 0] }, BB:{ F:[70, 0], D:[0, 10] } },
    { AA:{ F:[10, 0], D:[60, 0] }, BB:{ F:[0, 30], D:[0, 20] } }
  ];
  const agg = (f: number, t: number, inv: string) => {
    const m = new Map<string, { b: string; bv: number; sv: number }>();
    for (let d = f; d <= t; d++) for (const [b, s] of Object.entries(DAYS[d])) for (const k of ['F', 'D'] as const) {
      if (inv !== 'All' && inv !== (k === 'F' ? 'Foreign' : 'Domestic')) continue;
      const o = m.get(b) || { b, bv:0, sv:0 }; o.bv += s[k][0]; o.sv += s[k][1]; m.set(b, o);
    }
    return [...m.values()];
  };
  it('one point per session, each the rolling period ending there; foreign + domestic = the verdict', () => {
    const T = fdTrail(agg, 3, 2, 20, 1);
    expect(T.map(p => [p.f, p.t])).toEqual([[0, 1], [1, 2], [2, 3]]);       // a session with fewer than 2 before it starts none
    for (const p of T) { expect(p.x + p.y).toBeCloseTo(p.r, 10); expect(p).toEqual(fdAt(agg, p.f, p.t, 1)) }
    expect(fdTrail(agg, 3, 1, 2, 1).map(p => p.t)).toEqual([2, 3]);       // the last `span` sessions only
    expect(fdTrail(agg, 1, 5, 20, 1).map(p => [p.f, p.t])).toEqual([[0, 1]]);   // fewer sessions than one period: all of them
  });
  it('the change of each session: Δ verdict = Δ foreign + Δ domestic, the larger side drives, newest first', () => {
    const D = trailDeltas([{ d:'2026-11-02', x:-5, y:2, r:-3 }, { d:'2026-11-03', x:-6, y:6, r:0 }, { d:'2026-11-04', x:-1, y:4, r:3 }]);
    expect(D.map(s => s.d)).toEqual(['2026-11-04', '2026-11-03']);
    expect(D[0]).toMatchObject({ i:2, dx:5, dy:-2, dr:3, driver:'fx' });
    expect(D[1]).toMatchObject({ i:1, dx:-1, dy:4, dr:3, driver:'dm' });
    for (const s of D) expect(s.dx! + s.dy!).toBeCloseTo(s.dr!, 10);
  });
  // EXEC-QA5-FIX (QA 2026-11-07, F1, F2, F4, F10)
  it('the figures as shown add up after rounding; the verdict is rounded as Top brokers', () => {
    // 2 Jan 2026 1D Regular Top 3: −57.556 + 30.438 = −27.118 read "−57.6 + 30.4 = −27.1" at one decimal
    const v = fdShown(-57.556, 30.438, -27.118);
    expect(v.r).toBe(-27.12); expect(+(v.x + v.y).toFixed(2)).toBe(v.r);
    for (let k = 0; k < 2000; k++) { const x = (Math.random() - .5) * 80, y = (Math.random() - .5) * 80, s = fdShown(x, y);
      expect(+(s.x + s.y).toFixed(2)).toBe(s.r); expect(Math.abs(s.x - x)).toBeLessThanOrEqual(0.0151); expect(Math.abs(s.y - y)).toBeLessThanOrEqual(0.0151) }
    expect(fdShown(5.959, 0, 5.959).r).toBe(5.96);              // "+6.0%" beside a Neutral tag cannot happen at two decimals
  });
  it('a session without buy value breaks the trail: no change across it, no driver when the verdict did not move', () => {
    const T = [{ d:'2026-10-20', x:-1, y:1, r:0 }, { d:'2026-10-21', x:0, y:0, r:0, empty:true }, { d:'2026-10-22', x:-2, y:3, r:1 }, { d:'2026-10-23', x:-1.8, y:2.8, r:1 }];
    const D = trailDeltas(T);
    expect(D.map(s => [s.d, s.dr])).toEqual([['2026-10-23', 0], ['2026-10-22', null], ['2026-10-21', null]]);
    expect(D[0].driver).toBeNull(); expect(D[0]).toMatchObject({ dx:0.2, dy:-0.2 });
    const svg = trailSvg(T, 15);
    expect(svg.match(/<polyline/g) || []).toHaveLength(1);      // only the 22-23 Oct run is a line; 20 Oct stands alone
    expect(svg.match(/class="fdw-pt/g)).toHaveLength(3);
    expect(trailSvg([...T, { d:'2026-10-24', x:0, y:0, r:0, empty:true }], 15)).toContain('>23 Oct<');   // the newest point is not "now"
  });
  it('the map marks the row under the pointer and names the newest point "now"', () => {
    const T = [{ d:'2026-11-02', x:-5, y:2, r:-3 }, { d:'2026-11-03', x:-6, y:6, r:0 }, { d:'2026-11-04', x:-1, y:4, r:3 }];
    expect(trailSvg(T, 15)).toContain('>now<');
    const h = trailSvg(T, 15, 1);
    expect(h).toContain('class="fdw-pt hl"'); expect(h).toContain('>03 Nov<');
  });
  /* ERRORS M1151: one rule for what the pointer is on. Made-up points on a map of 10 px per percent: an older session and a
     newer one 4.9 px apart (as the two of 2026-12-25), a third far from both, a session without buy value */
  const G = { X:(v: number) => 100 + v * 10, Y:(v: number) => 100 - v * 10 };
  const PTS = [{ x:0, y:0 }, { x:5, y:5 }, { x:-0.23, y:0.43 }, { x:0, y:0, empty:true }];
  it('the pointer is on the nearest point, an older one too with a newer one beside it', () => {
    expect(fdNearest(G, PTS, 100, 100)).toBe(0);                // on the older point's middle, the newer 4.9 px away
    expect(fdNearest(G, PTS, G.X(-0.23), G.Y(0.43))).toBe(2);   // on the newer one's middle
    expect(fdNearest(G, PTS, 98.5, 97)).toBe(2);                // between them, nearer the newer: 1.5 px against 3.4 px
    expect(fdNearest(G, PTS, 99, 98)).toBe(0);                  // between them, nearer the older: 2.2 px against 2.6 px
    expect(fdNearest(G, PTS, 101, 101)).toBe(0);                // on the other side of the older one
    expect(fdNearest(G, PTS, 150, 50)).toBe(1);
  });
  it('no point further than the reach, never a session without buy value, the later of two on one spot', () => {
    expect(fdNearest(G, PTS, 111.9, 100)).toBe(0); expect(fdNearest(G, PTS, 112.1, 100)).toBe(-1);   // 12 px
    expect(fdNearest(G, [{ x:0, y:0, empty:true }], 100, 100)).toBe(-1);
    expect(fdNearest(G, [{ x:1, y:1 }, { x:NaN, y:1 }, { x:1, y:1 }], 110, 90)).toBe(2);             // drawn last: on top
    expect(fdNearest(G, PTS, 104, 100, 3)).toBe(-1);            // a reach of its own
  });
  it('the hover reads the point a click there selects (fdCross asks fdNearest)', () => {
    const shown: { chips: { t: string }[] }[] = [], ax = { show:(o: { chips: { t: string }[] }) => { shown.push(o) }, hide() {} };
    const g = { ...G, html:'', z:{ x0:-10, x1:10, y0:-10, y1:10 }, P:{ L:0, R:200, T:0, B:200 } };
    for (const [mx, my] of [[100, 100], [G.X(-0.23), G.Y(0.43)], [98.5, 97], [99, 98], [150, 50]]) {
      expect(fdCross(g, ax as never, PTS, mx, my)).toBe(true);
      const k = fdNearest(G, PTS, mx, my), s = fdShownPct(PTS[k]);
      expect(shown.at(-1)!.chips.map(c => c.t)).toEqual(s);
    }
    expect(fdCross(g, ax as never, PTS, 30, 170)).toBe(false);  // on no point: the values under the pointer
  });
  it("the window's map on a canvas holds no element per point: a click cannot land on another point's circle", () => {
    const T = [{ d:'2026-11-02', x:-5, y:2, r:-3 }, { d:'2026-11-03', x:-5.2, y:2.3, r:-2.9 }, { d:'2026-11-04', x:-1, y:4, r:3 }];
    const svg = trailPlot(T, 15, -1, { S:300, id:'t' }).html;
    expect(svg).not.toContain('data-i='); expect(svg).not.toContain('<circle');
    expect(trailPlot(T, 15, -1, { S:300, id:'t' }).ink).toBeTypeOf('function');   // the points are the canvas's
  });
});
const fdShownPct = (p: { x: number; y: number }) => { const f = (v: number) => { const r = +v.toFixed(2); return `${r > 0 ? '+' : r < 0 ? '−' : ''}${Math.abs(r).toFixed(2)}%` }; return [f(p.y), f(p.x)] };
