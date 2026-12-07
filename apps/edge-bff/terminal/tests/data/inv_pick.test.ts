// EXEC-INV-AUTO (user 2026-12-07, "B, B"): Broker inventory's default brokers (4 movers + 3 sellers) and the auto list
// that follows the chart until the user changes it.
import { describe, expect, it } from 'vitest';
import { autoList, corrDaily, pickDays, pickInventory, sameList, type PickDay, type PriceDays } from '../../src/data/invPick';
import type { BrokerRow } from '../../src/data/types';
import { computeFlow, flowRows, type FlowContext } from '../../src/calc/flow';
import { inventoryInChunks, periodSwitch } from '../../src/app/flowIndicators';

/* Broker P&L's own model (apps/edge-bff/broker_pnl/src/model.ts), read at run time so the Terminal's type check does not
   pull another page's sources in; the comparison below runs on its `daily` and `walk` */
const PNL = '../../../broker_pnl/src/model.ts';
const pnl = () => import(/* @vite-ignore */ PNL) as Promise<any>;

/** a seeded random number (mulberry32), so a failure repeats */
function rnd(seed: number) { return () => { seed |= 0; seed = seed + 0x6D2B79F5 | 0; let t = Math.imul(seed ^ seed >>> 15, 1 | seed); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296 } }
const day = (k: number) => new Date(Date.UTC(2026, 0, 5 + k)).toISOString().slice(0, 10);

/** a made-up stock: `n` price sessions, brokers trading on some of them (Regular, both investor types) */
function market(seed: number, n: number, brokers: string[], gaps = true) {
  const r = rnd(seed), d = Array.from({ length:n }, (_, k) => day(k)), c: number[] = [];
  let px = 1000; for (let k = 0; k < n; k++) { px = Math.max(50, Math.round(px * (1 + (r() - 0.5) * 0.06))); c.push(px) }
  const rows: BrokerRow[][] = d.map((_, k) => {
    if (gaps && k % 9 === 4) return [];                                   // a session with no broker row: no traded value
    const out: BrokerRow[] = [];
    for (const b of brokers) for (const i of ['Domestic', 'Foreign']) {
      if (r() < 0.35) continue;                                          // this side did not trade that day
      const bl = Math.round(r() * 50), sl = Math.round(r() * 50), p = c[k];
      out.push([b, i, 'Regular', bl * 100 * p * (0.99 + r() * 0.02), sl * 100 * p * (0.99 + r() * 0.02), bl, sl]);
    }
    return out;
  });
  return { price:{ d, c } as PriceDays, rows };
}

describe('Corr. is Broker P&L\'s (UD142 definition A, BROKER_PNL_FORMULAS.md 6b)', () => {
  it('corrDaily equals model.ts daily().corr on the same arrays', async () => {
    const { daily } = await pnl();
    for (const seed of [1, 2, 3, 4, 5, 6, 7, 8]) {
      const r = rnd(seed), n = 40 + Math.floor(r() * 30), s0 = 1 + Math.floor(r() * 5), E = n - Math.floor(r() * 3);
      const close = Array.from({ length:n }, () => 100 + r() * 50), tv = Array.from({ length:n }, (_, k) => (k % 7 === 3 ? 0 : 1e6 + r() * 1e6));
      const gd = Array.from({ length:E - s0 }, () => (r() - 0.5) * 1e5);
      const want = daily(gd, close, tv, s0, E).corr, got = corrDaily(gd, close, tv, s0, E);
      expect(Number.isNaN(got)).toBe(Number.isNaN(want));
      if (!Number.isNaN(want)) expect(got).toBe(want);                    // the same arithmetic, bit for bit
    }
  });
  it('under 20 sessions, or no variation: none (Broker P&L\'s "—")', async () => {
    const { daily } = await pnl();
    const c = Array.from({ length:19 }, (_, k) => 100 + k), tv = c.map(() => 1e6), gd = c.slice(1).map((_, k) => k * 10);
    expect(corrDaily(gd, c, tv, 1, 19)).toBeNaN(); expect(daily(gd, c, tv, 1, 19).corr).toBeNaN();
    const flat = Array.from({ length:30 }, () => 100);
    expect(corrDaily(flat.map((_, k) => k), flat, flat.map(() => 1e6), 1, 30)).toBeNaN();
  });
  it('a broker\'s Corr. in the pick is Broker P&L\'s sideCorr of its group of sides (walk -> gnet -> daily)', async () => {
    const { walk, daily } = await pnl();
    const B = ['AK', 'BK', 'CC', 'DX', 'EP'], m = market(11, 60, B), s0 = 5, E = 55;
    const days: PickDay[] = m.rows.map((rows, k) => ({ date:m.price.d[k], rows })).slice(s0, E);
    const res = pickInventory(days, m.price, { investors:null, boards:['Regular'], pool:20 });
    /* Broker P&L's path: each broker-side's net lots and price per session (model.ts prep), walked with keepDaily, the
       group's gnet summed, its daily().corr */
    const n = m.price.d.length, tv = new Float64Array(n);
    m.rows.forEach((rows, k) => rows.forEach(r => { tv[k] += r[3] }));
    for (const b of B) {
      const gd = new Float64Array(E - s0);
      for (const side of ['Domestic', 'Foreign']) {
        const s = { code:b, side:side[0], key:`${b}-${side[0]}`, net:new Float64Array(n), px:new Float64Array(n) };
        m.rows.forEach((rows, k) => rows.forEach(r => { if (r[0] !== b || r[1] !== side) return; const net = r[5] - r[6]; if (!net) return;
          s.net[k] += net; s.px[k] = net > 0 ? r[3] / (r[5] * 100) : r[4] / (r[6] * 100) }));
        const p = walk('X', s, m.price.c, s0, E, true);
        if (p) for (let i = 0; i < E - s0; i++) gd[i] += p.gnet[i];
      }
      const want = daily(gd, m.price.c, tv, s0, E).corr, got = res.pool.find(x => x.b === b)!.corr;
      expect(got).toBeCloseTo(want, 12);
    }
    expect(res.sessions).toBeGreaterThanOrEqual(20);
  });
});

describe('the default brokers: 4 movers + 3 sellers (Q1 = B)', () => {
  /* 30 sessions, price up on even days, down on odd days. MOV1..MOV5 buy on up days (positive Corr., net buyers, MOV1 the
     most in step), ABS buys on down days (net buyer, negative Corr.), S1..S4 sell every day (S1 the most), TINY buys a
     little every day (outside the pool when the pool is small) */
  const n = 31, d = Array.from({ length:n }, (_, k) => day(k)), c = d.map((_, k) => (k % 2 ? 100 : 110));
  const rowsAt = (k: number): BrokerRow[] => {
    const up = k > 0 && c[k] > c[k - 1], out: BrokerRow[] = [];
    ['MOV1', 'MOV2', 'MOV3', 'MOV4', 'MOV5'].forEach((b, j) => out.push(up ? [b, 'Domestic', 'Regular', (60 - j * 10) * 100 * c[k], 0, 60 - j * 10, 0] : [b, 'Domestic', 'Regular', 5 * 100 * c[k], (10 + j) * 100 * c[k], 5, 10 + j]));
    out.push(up ? ['ABS', 'Domestic', 'Regular', 0, 20 * 100 * c[k], 0, 20] : ['ABS', 'Domestic', 'Regular', 80 * 100 * c[k], 0, 80, 0]);
    ['S1', 'S2', 'S3', 'S4'].forEach((b, j) => out.push([b, 'Foreign', 'Regular', 0, (60 - j * 10) * 100 * c[k], 0, 60 - j * 10]));
    out.push(['TINY', 'Domestic', 'Regular', 100 * c[k], 0, 1, 0]);
    out.push(['NEGO', 'Domestic', 'Nego', 9e9, 0, 900, 0]);                                       // another board
    return out;
  };
  const days = d.map((date, k) => ({ date, rows:rowsAt(k) })).slice(1), price = { d, c };
  it('movers by Corr. (net buyers in step with the price), then the largest net sellers', () => {
    const r = pickInventory(days, price, { investors:null, boards:['Regular'] });
    const cr = (b: string) => r.pool.find(x => x.b === b)!.corr;
    expect(r.movers.length).toBe(4);
    expect(r.movers.every(b => b.startsWith('MOV'))).toBe(true);
    for (let k = 1; k < 4; k++) expect(cr(r.movers[k - 1])).toBeGreaterThanOrEqual(cr(r.movers[k]));   // highest Corr. first
    const left = ['MOV1', 'MOV2', 'MOV3', 'MOV4', 'MOV5'].find(b => !r.movers.includes(b))!;
    expect(cr(left)).toBeLessThanOrEqual(cr(r.movers[3]));
    expect(r.sellers).toEqual(['S1', 'S2', 'S3']);
    expect(r.codes).toEqual([...r.movers, ...r.sellers]);
    expect(r.codes).not.toContain('ABS');                                // a net buyer against the price is not a mover
    expect(r.codes).not.toContain('NEGO');                               // the board choice
    expect(r.pool.find(x => x.b === 'ABS')!.corr).toBeLessThan(0);
  });
  it('the pool is the N largest by gross activity: a broker outside it is no mover', () => {
    const r = pickInventory(days, price, { investors:null, boards:['Regular'], pool:3 });
    expect(r.pool.map(x => x.b)).toHaveLength(3);
    expect(r.movers.every(b => r.pool.some(x => x.b === b))).toBe(true);
  });
  it('fewer movers: the next largest net buyers fill their places, after the movers, sellers last', () => {
    const r = pickInventory(days.slice(0, 15), price, { investors:null, boards:['Regular'] });   // 15 sessions: no Corr. (under 20)
    expect(r.movers).toEqual([]);
    expect(r.fill).toHaveLength(4);
    expect(r.codes).toEqual([...r.fill, 'S1', 'S2', 'S3']);
    expect(new Set(r.codes).size).toBe(r.codes.length);                  // no broker twice
  });
  it('no closes: no Corr., the largest net buyers and sellers', () => {
    const r = pickInventory(days, null, { investors:null, boards:['Regular'] });
    expect(r.movers).toEqual([]); expect(r.codes).toHaveLength(7);
  });
  it('the investor choice: only Foreign rows count (S1..S4 here), so no buyer and four sellers would be wanted; three kept', () => {
    const r = pickInventory(days, price, { investors:['Foreign'], boards:['Regular'] });
    expect(r.codes).toEqual(['S1', 'S2', 'S3']);
  });
  it('the period\'s sessions by date', () => {
    expect(pickDays(d, rowsAt, d[3], d[5]).map(x => x.date)).toEqual([d[3], d[4], d[5]]);
  });
});

describe('the auto list follows the chart until the user changes it (Q2 = B)', () => {
  const fake = () => { let t = 0, q: { at: number; fn: () => void; id: number }[] = [], id = 0;
    return { timers:{ set:(fn: () => void, ms: number) => { q.push({ at:t + ms, fn, id:++id }); return id }, clear:(x: unknown) => { q = q.filter(e => e.id !== x) } },
      tick(ms: number) { t += ms; const due = q.filter(e => e.at <= t); q = q.filter(e => e.at > t); due.forEach(e => e.fn()) } } };
  it('chooses again 500 ms after the view settles, once, not while it moves', () => {
    const f = fake(); let n = 0; const a = autoList(() => n++, { timers:f.timers });
    a.moved(); f.tick(200); a.moved(); f.tick(200); a.moved(); f.tick(499);
    expect(n).toBe(0);                                                  // the chart is still moving
    f.tick(1); expect(n).toBe(1);
  });
  it('not while the pointer is held; 500 ms after the release', () => {
    const f = fake(); let n = 0; const a = autoList(() => n++, { timers:f.timers });
    a.down(); a.moved(); f.tick(600); expect(n).toBe(0);
    a.up(); f.tick(499); expect(n).toBe(0); f.tick(1); expect(n).toBe(1);
  });
  it('a manual edit stops it; Auto turns it back on and chooses at once', () => {
    const f = fake(); let n = 0; const a = autoList(() => n++, { timers:f.timers });
    a.edit(); a.moved(); f.tick(600); expect(n).toBe(0); expect(a.on).toBe(false);
    a.resume(); expect(n).toBe(1); expect(a.on).toBe(true);
    a.moved(); f.tick(500); expect(n).toBe(2);
  });
  it('sameList compares codes and order', () => {
    expect(sameList(['A', 'B'], ['A', 'B'])).toBe(true); expect(sameList(['A', 'B'], ['B', 'A'])).toBe(false);
  });
});

describe('FL52 draws the whole default list of 7 (calc/flow.ts FL23 draws at most 5)', () => {
  const D = Array.from({ length:6 }, (_, k) => day(k)), at = new Map(D.map((d, k) => [d, k]));
  const codes = ['A1', 'A2', 'A3', 'A4', 'A5', 'A6', 'A7'];
  const rows = D.flatMap((d, k) => codes.map((b, j) => ({ d, b, i:'Domestic', m:'Regular', bv:(j + 1) * 1000 * (k + 1), sv:500 * k, bl:(j + 1) * (k + 1), sl:k, bf:1, sf:1 })));
  const c: FlowContext = { rows:flowRows(rows, D.length, d => at.get(d) ?? -1), dates:D, close:D.map(() => 100), volume:D.map(() => 1), insider:[], classification:{} };
  const p = { brokers:codes, unit:'lot', boards:['Regular'], start:D[0] };
  it('FL52 alone stops at 5 lines; computed 5 at a time it has all 7, each the same line as alone', () => {
    expect(Object.keys(computeFlow('FL52', c, p))).toHaveLength(5);
    const all = inventoryInChunks(codes, part => computeFlow('FL52', c, { ...p, brokers:part }));
    expect(Object.keys(all)).toEqual(codes);
    for (const b of codes) expect(all[b]).toEqual(computeFlow('FL52', c, { ...p, brokers:[b] })[b]);
  });
});

describe('the boxes\' period switch (Select on chart)', () => {
  it('off in view: a switch that starts the pick; on: one that returns to the view', () => {
    const off = periodSwitch(true, 'pick'), on = periodSwitch(false, 'pick');
    expect(off).toMatch(/role="switch" aria-checked="false" data-act="pick"/); expect(on).toMatch(/role="switch" aria-checked="true" data-act="view"/);
    for (const h of [off, on]) expect(h).toMatch(/>Select on chart<\/button>$/);
  });
});
