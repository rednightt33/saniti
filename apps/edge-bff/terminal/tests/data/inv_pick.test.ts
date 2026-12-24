// EXEC-INV-AUTO (user 2026-12-07, "B, B"): Broker inventory's default brokers (4 movers + 3 sellers); EXEC-TERMINAL-INV-UI
// (user 2026-12-07, "Opsi B: FL23 juga diubah", B and "A, ketiganya"): one rule for the right panel, FL23 and FL52
// (calc/invPick.ts) and the lists that keep the user's brokers and add the rule's (growList).
import { describe, expect, it } from 'vitest';
import { NO_AUTO, addBroker, convertFrozen, corrDaily, drawnList, dropBroker, growList, growOf, growParams, isAuto, keepBroker, listFollower, pickDays, pickInventory, repick, sameList, setBrokers,
  type GrowList, type PickDay, type PriceDays } from '../../src/data/invPick';
import { InvPick, PICK_MAX, closeReturn } from '../../src/calc/invPick';
import type { BrokerRow } from '../../src/data/types';
import { autoInventoryBrokers, computeFlow, flowRows, type FlowContext } from '../../src/calc/flow';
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

/** Broker P&L's own preparation of the same rows (model.ts prepareStock), from the answer edge-bff builds for its stock
    window (app/broker_pnl.py stock_doc): the Regular board's rows in the file's order, investor type D or F */
async function pnlPrep(m: { price: PriceDays; rows: BrokerRow[][] }) {
  const { prepareStock } = await pnl();
  const reg = m.rows.flatMap((rows, k) => rows.filter(r => r[2] === 'Regular').map(r => ({ d:m.price.d[k], r })));
  const col = (j: number) => reg.map(x => x.r[j] as number), c = m.price.c;
  return prepareStock({ ticker:'X', site:'beta', from:m.price.d[0], through:{ price:null, broker:null }, basis:null,
    price:{ columns:['d', 'o', 'h', 'l', 'c'], d:m.price.d, o:c, h:c, l:c, c },
    broker:{ columns:['d', 'b', 'i', 'bv', 'sv', 'bl', 'sl'], d:reg.map(x => x.d), b:reg.map(x => x.r[0]), i:reg.map(x => (x.r[1] === 'Foreign' ? 'F' : 'D')),
      bv:col(3), sv:col(4), bl:col(5), sl:col(6) } });
}
/** a broker's net value per session [s0, E) the shorter way, net lots x (value / lots), the arithmetic before C1207-I01 */
function shortWay(m: { rows: BrokerRow[][] }, b: string, s0: number, E: number) {
  const gd = new Float64Array(E - s0);
  for (let k = s0; k < E; k++) for (const i of ['Domestic', 'Foreign']) {
    const r = m.rows[k].find(x => x[0] === b && x[1] === i && x[2] === 'Regular'); if (!r) continue;
    const net = r[5] - r[6]; if (net) gd[k - s0] += net > 0 ? net * (r[3] / r[5]) : net * (r[4] / r[6]);
  }
  return gd;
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
  it('a broker\'s Corr. in the pick is Broker P&L\'s to the bit: its prepareStock, walk (gnet) and daily on the same rows (C1207-I01)', async () => {
    const { walk, daily } = await pnl();
    let compared = 0, shortWayOff = 0;
    for (const seed of [11, 12, 13, 14, 15, 16, 17, 18, 19, 20]) {
      const B = ['AK', 'BK', 'CC', 'DX', 'EP'], m = market(seed, 60, B), s0 = 5, E = 55;
      // the Terminal's rows also hold another board: the pick reads the Regular board, as Broker P&L's stock answer does
      m.rows.forEach((rows, k) => { if (k % 5 === 2) rows.push(['AK', 'Domestic', 'Nego', 5e8 + k, 0, 50, 0]) });
      const prep = await pnlPrep(m), days: PickDay[] = m.rows.map((rows, k) => ({ date:m.price.d[k], rows })).slice(s0, E);
      const res = pickInventory(days, m.price, { investors:null, boards:['Regular'], pool:20 });
      for (const b of B) {
        const gd = new Float64Array(E - s0);
        for (const sd of prep.sides) if (sd.code === b) { const p = walk('X', sd, prep.close, s0, E, true); if (p) for (let i = 0; i < E - s0; i++) gd[i] += p.gnet[i] }
        const want = daily(gd, prep.close, prep.tv, s0, E).corr, got = res.pool.find(x => x.b === b)!.corr;
        expect(Number.isNaN(got)).toBe(Number.isNaN(want));
        if (Number.isNaN(want)) continue;
        expect(got).toBe(want); compared++;                               // the same bits, not "close to"
        /* the class: the shorter arithmetic of before (net lots x value / lots) is algebraically equal and rounds
           differently, so this comparison would have failed on it */
        if (corrDaily(shortWay(m, b, s0, E), prep.close, prep.tv, s0, E) !== want) shortWayOff++;
      }
    }
    expect(compared).toBeGreaterThanOrEqual(40);
    expect(shortWayOff).toBeGreaterThan(0);
  });
});

describe('the default brokers: 3 movers + 2 sellers, all of the pool (the user 2026-12-07 "1A OK", UD150)', () => {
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
    expect(r.movers.length).toBe(3);
    expect(r.movers.every(b => b.startsWith('MOV'))).toBe(true);
    for (let k = 1; k < 3; k++) expect(cr(r.movers[k - 1])).toBeGreaterThanOrEqual(cr(r.movers[k]));   // highest Corr. first
    for (const left of ['MOV1', 'MOV2', 'MOV3', 'MOV4', 'MOV5'].filter(b => !r.movers.includes(b))) expect(cr(left)).toBeLessThanOrEqual(cr(r.movers[2]));
    expect(r.sellers).toEqual(['S1', 'S2']);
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
    expect(r.fill).toHaveLength(3);
    expect(r.codes).toEqual([...r.fill, 'S1', 'S2']);
    expect(new Set(r.codes).size).toBe(r.codes.length);                  // no broker twice
  });
  it('no closes: no Corr., the largest net buyers and sellers', () => {
    const r = pickInventory(days, null, { investors:null, boards:['Regular'] });
    expect(r.movers).toEqual([]); expect(r.codes).toHaveLength(5);
  });
  it('the investor choice: only Foreign rows count (S1..S4 here), so no buyer; two sellers kept', () => {
    const r = pickInventory(days, price, { investors:['Foreign'], boards:['Regular'] });
    expect(r.codes).toEqual(['S1', 'S2']);
  });
  it('UD150: the sellers and the fill come from the pool, never from a broker outside it', () => {
    /* a pool of 4 by gross activity: MOV1, ABS, MOV2 and S1 here (S2..S4 sell less); S2 is the second largest seller of
       every broker but outside this pool, so it is not chosen */
    const r = pickInventory(days, price, { investors:null, boards:['Regular'], pool:4 });
    const pool = r.pool.map(x => x.b);
    expect(r.codes.every(b => pool.includes(b))).toBe(true);
    expect(r.sellers.every(b => pool.includes(b))).toBe(true);
    expect(r.fill.every(b => pool.includes(b))).toBe(true);
  });
  it('the period\'s sessions by date', () => {
    expect(pickDays(d, rowsAt, d[3], d[5]).map(x => x.date)).toEqual([d[3], d[4], d[5]]);
  });
});

describe('one rule for every caller (calc/invPick.ts), session by session', () => {
  it('the running Corr. is Broker P&L\'s over the same sessions (walk\'s gnet, daily), to the bit, after every session', async () => {
    const { walk, daily } = await pnl();
    for (const seed of [21, 22, 23]) {
      const B = ['AK', 'BK', 'CC', 'DX', 'EP', 'FS'], m = market(seed, 70, B), P = new InvPick(B), n = m.price.d.length, prep = await pnlPrep(m);
      /* each broker's net value per session as Broker P&L walks it (its sides' gnet summed), index 0 = the first session */
      const gd = B.map(b => { const g = new Float64Array(n);
        for (const sd of prep.sides) if (sd.code === b) { const p = walk('X', sd, prep.close, 0, n, true); if (p) for (let k = 0; k < n; k++) g[k] += p.gnet[k] }
        return g });
      for (let k = 0; k < n; k++) {
        P.begin();
        for (const r of m.rows[k]) { P.traded(r[3]); P.row(B.indexOf(r[0]), r[1] === 'Foreign' ? 1 : 0, r[3], r[4], r[5], r[6]) }
        P.end(closeReturn(m.price.c[k], k > 0 ? m.price.c[k - 1] : null));
        if (k < 25) continue;
        B.forEach((_, b) => { const want = daily(gd[b], prep.close, prep.tv, 0, k + 1).corr, got = P.corr(b);
          expect(corrDaily(gd[b], prep.close, prep.tv, 0, k + 1)).toBe(want);
          expect(Number.isNaN(got)).toBe(Number.isNaN(want)); if (!Number.isNaN(want)) expect(got).toBe(want) });
      }
    }
  });
  it('FL23\'s auto_c (calc/flow.ts) is the panel\'s pickInventory on the same sessions, at most 5', () => {
    const B = ['AK', 'BK', 'CC', 'DX', 'EP', 'FS', 'GR', 'HP', 'II'], m = market(31, 60, B), at = new Map(m.price.d.map((d, k) => [d, k]));
    const rows = m.rows.flatMap((rs, k) => rs.map(r => ({ d:m.price.d[k], b:r[0], i:r[1], m:r[2], bv:r[3], sv:r[4], bl:r[5], sl:r[6] })));
    const c: FlowContext = { rows:flowRows(rows, m.price.d.length, d => at.get(d) ?? -1), dates:m.price.d, close:m.price.c, volume:m.price.c.map(() => 1), insider:[], classification:{} };
    for (const s0 of [0, 10, 35]) {
      const want = pickInventory(m.rows.map((rows, k) => ({ date:m.price.d[k], rows })).slice(s0), m.price, { investors:null, boards:['Regular'] }).codes;
      expect(autoInventoryBrokers(c, { start:m.price.d[s0], boards:['Regular'] })).toEqual(want);
      expect(want.length).toBeLessThanOrEqual(PICK_MAX);
    }
    // FL23 draws the rule's 5 (3 + 2 since the user 2026-12-07; its list grows to 7 with the auto brokers, data/invPick.ts)
    const five = autoInventoryBrokers(c, { start:m.price.d[10], boards:['Regular'] });
    expect(five).toHaveLength(5);
    expect(Object.keys(computeFlow('FL23', c, { brokers:'auto_c', start:m.price.d[10], boards:['Regular'], investors:['Foreign', 'Domestic'], unit:'lot', view:'cum' }))).toEqual(five);
  });
});

describe('the saved list kept, the rule\'s brokers added (user 2026-12-07 B, "1. A", "2. B", "A, ketiganya")', () => {
  const L = (saved: string[], add: string[] = [], off: string[] = []): GrowList => ({ saved, auto:{ add, off } });
  it('the saved brokers stay, the rule\'s new ones are added after them, marked auto', () => {
    const l = growList(L(['YP', 'AK']), ['BK', 'YP', 'CC'], 10);
    expect(l.saved).toEqual(['YP', 'AK']); expect(l.auto.add).toEqual(['BK', 'CC']);
    expect(drawnList(l, 10)).toEqual(['YP', 'AK', 'BK', 'CC']);
    expect(isAuto(l, 'BK')).toBe(true); expect(isAuto(l, 'YP')).toBe(false);
  });
  it('the added brokers accumulate over the periods (2. B) up to the cap: 10 on FL52, 7 on the panel and FL23', () => {
    let l = growList(L(['YP']), ['A1', 'A2', 'A3'], 10);
    l = growList(l, ['A3', 'A4', 'A5', 'A6', 'A7'], 10);                 // the next period: A1-A3 stay
    expect(drawnList(l, 10)).toEqual(['YP', 'A1', 'A2', 'A3', 'A4', 'A5', 'A6', 'A7']);
    l = growList(l, ['B1', 'B2'], 10);                                    // 10 lines (1. A)
    expect(drawnList(l, 10)).toEqual(['YP', 'A1', 'A2', 'A3', 'A4', 'A5', 'A6', 'A7', 'B1', 'B2']);
    const p = growList(L([]), ['A1', 'A2', 'A3', 'A4', 'A5', 'A6', 'A7', 'A8'], 7);
    expect(drawnList(p, 7)).toEqual(['A1', 'A2', 'A3', 'A4', 'A5', 'A6', 'A7']);   // one period: the rule's order, 7
  });
  it('on a full list the oldest added broker makes room for the rule\'s new one; saved brokers are never touched (user 2026-12-07, Opsi B)', () => {
    let l = growList(L(['YP']), ['A1', 'A2', 'A3', 'A4', 'A5', 'A6', 'A7', 'A8', 'A9'], 10);
    expect(drawnList(l, 10)).toHaveLength(10);
    l = growList(l, ['B1', 'B2'], 10);                                    // A1, A2 (the oldest) leave
    expect(drawnList(l, 10)).toEqual(['YP', 'A3', 'A4', 'A5', 'A6', 'A7', 'A8', 'A9', 'B1', 'B2']);
    l = growList(l, ['A3', 'C1'], 10);                                    // A3 is chosen again: it stays, A4 leaves
    expect(drawnList(l, 10)).toEqual(['YP', 'A3', 'A5', 'A6', 'A7', 'A8', 'A9', 'B1', 'B2', 'C1']);
    // the panel follows the chart: 7 places, a new period's 7 replace the old ones
    let panel = growList(L([]), ['A1', 'A2', 'A3', 'A4', 'A5', 'A6', 'A7'], 7);
    panel = growList(panel, ['A6', 'A7', 'N1', 'N2', 'N3', 'N4', 'N5'], 7);
    expect(drawnList(panel, 7)).toEqual(['A6', 'A7', 'N1', 'N2', 'N3', 'N4', 'N5']);
    // only saved brokers (or added ones chosen again): none leaves, nothing is added
    const full = L(['S1', 'S2', 'S3', 'S4', 'S5', 'S6', 'S7']);
    expect(growList(full, ['X1'], 7)).toEqual(full);
    const again = growList(L(['S1', 'S2', 'S3', 'S4', 'S5']), ['A1', 'A2'], 7);
    expect(drawnList(growList(again, ['A1', 'A2', 'X1'], 7), 7)).toEqual(['S1', 'S2', 'S3', 'S4', 'S5', 'A1', 'A2']);
    // a dismissed broker never comes back, also into a freed place
    const d = dropBroker(growList(L([]), ['A1', 'A2', 'A3'], 3), 'A1');
    expect(drawnList(growList(d, ['A1', 'N1', 'N2'], 3), 3)).toEqual(['A3', 'N1', 'N2']);   // A2, the oldest not chosen, leaves
    expect(drawnList(growList(growList(d, ['A1', 'N1', 'N2'], 3), ['A1', 'N2', 'N3'], 3), 3)).toEqual(['N1', 'N2', 'N3']);
  });
  it('an FL23 saved before the lists kept the user\'s brokers (no brokers_auto) becomes the rule\'s list once (user 2026-12-07, Opsi B)', () => {
    const old = { brokers:['AK', 'BK', 'CC'], brokers_ticker:'BBRI', unit:'lot' };
    const c = convertFrozen(old, 'auto_c', 'BBRI');
    expect(c).toEqual({ brokers:'auto_c', brokers_auto:{ t:'BBRI', add:[], off:[] }, unit:'lot' });
    expect(convertFrozen(c, 'auto_c', 'BBRI')).toBe(c);                   // once: it carries brokers_auto now
    // a list saved since (Keep, a pick, Settings) carries brokers_auto and stays the user's
    const kept = growParams(keepBroker(growList(L([]), ['AK', 'BK'], 7), 'AK'), 'auto_c', 'BBRI');
    expect(convertFrozen({ ...kept, brokers_ticker:'BBRI' }, 'auto_c', 'BBRI').brokers).toEqual(['AK']);
    expect(convertFrozen({ ...kept, brokers_auto:{ ...kept.brokers_auto, t:'TLKM' } }, 'auto_c', 'BBRI').brokers).toEqual(['AK']);   // another ticker's mark still marks it
    expect(convertFrozen(old, 'panel', 'BBRI')).toBe(old);                 // FL52's lists were the user's: untouched
    expect(convertFrozen({ brokers:'auto_c' }, 'auto_c', 'BBRI')).toEqual({ brokers:'auto_c' });   // a token: nothing to convert
  });
  it('a broker taken off is not added again for that list (dismissed); Auto empties the added and dismissed ones', () => {
    let l = growList(L(['YP']), ['A1', 'A2'], 10);
    l = dropBroker(l, 'A1'); expect(drawnList(l, 10)).toEqual(['YP', 'A2']);
    l = growList(l, ['A1', 'A3'], 10); expect(drawnList(l, 10)).toEqual(['YP', 'A2', 'A3']);
    l = dropBroker(l, 'YP'); l = growList(l, ['YP'], 10); expect(l.saved).toEqual([]); expect(drawnList(l, 10)).toEqual(['A2', 'A3']);
    const r = repick(l, ['A1', 'A9'], 10); expect(drawnList(r, 10)).toEqual(['A1', 'A9']); expect(r.auto.off).toEqual([]);
  });
  it('Keep (the auto mark) moves an added broker to the saved list; the user\'s own pick is saved; on a full list the oldest added makes room', () => {
    let l = growList(L(['YP']), ['A1', 'A2'], 3);
    l = keepBroker(l, 'A2'); expect(l.saved).toEqual(['YP', 'A2']); expect(l.auto.add).toEqual(['A1']); expect(isAuto(l, 'A2')).toBe(false);
    l = addBroker(l, 'ZZ', 3); expect(l.saved).toEqual(['YP', 'A2', 'ZZ']); expect(l.auto.add).toEqual([]);
    l = addBroker(l, 'QQ', 3); expect(l.saved).toEqual(['A2', 'ZZ', 'QQ']);   // no added left: the oldest saved
    const back = addBroker(dropBroker(l, 'ZZ'), 'ZZ', 3); expect(back.auto.off).toEqual([]);   // added again by the user
  });
  it('a split broker loses one of its two lines, not both (EXEC-REFINE-23DEC D9: "remove KZ-D maka menghilangkan KZ-F juga")', () => {
    let l = dropSide(L(['YP', 'KZ', 'BK']), 'KZ', 'D'); expect(l.saved).toEqual(['YP', 'KZ:F', 'BK']);   // its Foreign line stays, in its place
    l = dropSide(l, 'KZ:F', 'F'); expect(l.saved).toEqual(['YP', 'BK']);   // the last line of it: the broker leaves
    const a = dropSide(growList(L([]), ['AK', 'ZP'], 7), 'AK', 'F'); expect(a.saved).toEqual(['AK:D']); expect(a.auto.add).toEqual(['ZP']);   // an added one: the user's now
    expect(drawnList(growList(a, ['AK', 'ZP'], 7), 7).filter(b => b.startsWith('AK'))).toEqual(['AK:D']);   // Auto-pick does not bring the other line back
    expect(dropSide(L(['KZ']), 'KZ', 'D', ['Domestic']).saved).toEqual([]);       // counted on one investor type alone: its one line
    expect(addBroker(L(['YP', 'KZ:F', 'BK']), 'KZ', 7).saved).toEqual(['YP', 'KZ', 'BK']);   // added again: both lines, one entry
  });
  it('a list set from the filter or Settings keeps its kinds: who left is dismissed, who came is the user\'s', () => {
    const l = setBrokers(growList(L(['YP']), ['A1', 'A2'], 10), ['YP', 'A2', 'NEW'], 10);
    expect(l.saved).toEqual(['YP', 'NEW']); expect(l.auto.add).toEqual(['A2']); expect(l.auto.off).toEqual(['A1']);
  });
  it('in the parameters: the token while nothing is saved, the auto part with its ticker (another ticker starts empty)', () => {
    const l = growList(L([]), ['A1'], 10), p = growParams(l, 'panel', 'BBCA');
    expect(p.brokers).toBe('panel'); expect(growOf(p, 'BBCA')).toEqual(l);
    expect(growOf(p, 'TLKM').auto).toEqual(NO_AUTO);
    expect(growParams(keepBroker(l, 'A1'), 'panel', 'BBCA').brokers).toEqual(['A1']);
  });
  it('the list follower chooses 500 ms after the view settles, not while it moves or a held pointer moves it', () => {
    let t = 0, q: { at: number; fn: () => void; id: number }[] = [], id = 0;
    const timers = { set:(fn: () => void, ms: number) => { q.push({ at:t + ms, fn, id:++id }); return id }, clear:(x: unknown) => { q = q.filter(e => e.id !== x) } };
    const tick = (ms: number) => { t += ms; const due = q.filter(e => e.at <= t); q = q.filter(e => e.at > t); due.forEach(e => e.fn()) };
    let n = 0; const a = listFollower(() => n++, { timers });
    a.moved(); tick(200); a.moved(); tick(499); expect(n).toBe(0); tick(1); expect(n).toBe(1);
    a.down(); a.moved(); tick(600); expect(n).toBe(1); a.up(); tick(500); expect(n).toBe(2);
    /* C1207-I02: a held pointer that keeps moving the view (frames up to 900 ms apart) never chooses; one that stopped
       with the button down chooses 1 s after its last move (the view stopped: Q2 B, ERRORS M538 U1), and its release
       with no further move chooses nothing again */
    a.down(); for (let k = 0; k < 8; k++) { a.moved(); tick(900) } expect(n).toBe(2);
    tick(99); expect(n).toBe(2); tick(1); expect(n).toBe(3);
    a.up(); tick(2000); expect(n).toBe(3);
    /* C1207-I04: a glide after a throw is moves of the view (lightweight-charts' kinetic scroll, a frame each 16 ms for
       1.1-1.4 s on TLKM): the list is chosen 500 ms after the glide's last frame, once, never in the glide */
    a.down(); a.moved(); a.up();
    for (let k = 0; k < 85; k++) { tick(16); a.moved() }
    expect(n).toBe(3); tick(499); expect(n).toBe(3); tick(1); expect(n).toBe(4); tick(3000); expect(n).toBe(4);
  });
  it('sameList compares codes and order', () => {
    expect(sameList(['A', 'B'], ['A', 'B'])).toBe(true); expect(sameList(['A', 'B'], ['B', 'A'])).toBe(false);
  });
});

describe('FL52 draws its whole list of 10 (calc/flow.ts FL23 draws at most 7)', () => {
  const D = Array.from({ length:6 }, (_, k) => day(k)), at = new Map(D.map((d, k) => [d, k]));
  const codes = ['A1', 'A2', 'A3', 'A4', 'A5', 'A6', 'A7', 'A8', 'A9', 'A10'];
  const rows = D.flatMap((d, k) => codes.map((b, j) => ({ d, b, i:'Domestic', m:'Regular', bv:(j + 1) * 1000 * (k + 1), sv:500 * k, bl:(j + 1) * (k + 1), sl:k, bf:1, sf:1 })));
  const c: FlowContext = { rows:flowRows(rows, D.length, d => at.get(d) ?? -1), dates:D, close:D.map(() => 100), volume:D.map(() => 1), insider:[], classification:{} };
  const p = { brokers:codes, unit:'lot', boards:['Regular'], start:D[0] };
  it('FL52 alone stops at 7 lines; computed 7 at a time it has all 10, each the same line as alone', () => {
    expect(Object.keys(computeFlow('FL52', c, p))).toHaveLength(7);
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

/* UD170 (the user 2026-12-09: "ketika di klik mungkin A jadi blur, di klik lagi jadi terang"): a kept broker keeps a faded A;
   a second click gives it back to the rule; the mark survives the saved parameters and a repick */
import { dropSide, isKept, unkeepBroker } from '../../src/data/invPick';
describe('UD170: a kept broker can be given back to Auto-pick', () => {
  it('keeps, marks kept, gives back as an added broker; a removal or a pick of the user clears the mark', () => {
    const l0 = growList({ saved:['AK'], auto:{ add:[], off:[] } }, ['BK', 'CC'], 7);
    const kept = keepBroker(l0, 'BK');
    expect(isKept(kept, 'BK')).toBe(true); expect(kept.saved).toEqual(['AK', 'BK']); expect(isAuto(kept, 'BK')).toBe(false);
    const back = unkeepBroker(kept, 'BK');
    expect(isKept(back, 'BK')).toBe(false); expect(isAuto(back, 'BK')).toBe(true); expect(back.saved).toEqual(['AK']);
    expect(unkeepBroker(kept, 'AK')).toBe(kept);                          // AK is the user's own: nothing to give back
    expect(isKept(dropBroker(kept, 'BK'), 'BK')).toBe(false);
    const p = growParams(kept, 'auto_c', 'BBRI'), again = growOf(p, 'BBRI');
    expect(isKept(again, 'BK')).toBe(true);
    expect(isKept(repick(kept, ['CC'], 7), 'BK')).toBe(true);
  });
});
