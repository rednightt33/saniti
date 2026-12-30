/* EXEC-ASSET-DERIVATIVES, DV12 Futures & Spot Loaders (the user 2026-12-27): who came in during a picked period, against a plain computation written another way; that nothing outside the
   period is counted; and that the figures are the same on every timeframe */
import { describe, expect, it } from 'vitest';
import { entries, type EntryRow } from '../../src/app/lab/deriv/entries';
import { entryDef } from '../../src/app/lab/deriv/entryDef';
import { moment } from '../../src/app/lab/deriv/period';
import { startOf } from '../../src/data/derivatives';
import { defaultSpot, sideOf } from '../../src/app/boxPlace';
import REG from '../../src/app/lab/deriv/registry.json';

const T0 = startOf('2026-10-20'), rnd = (() => { let s = 11; return () => (s = s * 16807 % 2147483647) / 2147483647 })();
/** 5-minute rows of 24 days: one side opens or closes in each, as data/derivatives.ts `positions` says it */
let oi = 1e6, c = 80; const FIVE:EntryRow[] = Array.from({ length:24 * 288 }, (_, i) => {
  const moved = (rnd() - .48) * 4000, k = moved > 0 ? (rnd() < .5 ? 0 : 1) : rnd() < .5 ? 2 : 3, by = Math.abs(moved); oi += moved; c *= 1 + (rnd() - .5) * .004;
  return { t:T0 + i * 300, c, su:(rnd() - .5) * 1e5, oi, xl:k === 0 ? by : 0, xs:k === 1 ? by : 0, yl:k === 2 ? by : 0, ys:k === 3 ? by : 0 } });
const fold = (rows: EntryRow[], step: number) => { const out: EntryRow[] = []; for (const r of rows) { const t = r.t - r.t % step, l = out[out.length - 1];
  if (l?.t === t) { l.c = r.c; l.oi = r.oi; for (const k of ['su', 'xl', 'xs', 'yl', 'ys'] as const) l[k] = l[k]! + r[k]! } else out.push({ ...r, t }) } return out };
const HOURS = fold(FIVE, 3600), day = (d: string) => startOf(d);
/** each lot by itself, and every later closing of its side taken off it; its own row's closing half way */
const plain = (rows: EntryRow[], from: number, to: number, open: 'xl' | 'xs', shut: 'yl' | 'ys') => { let coins = 0, usdt = 0;
  rows.forEach((r, i) => { if (r.t < from || r.t >= to || !r[open]) return; const keep = (x: EntryRow) => 1 - x[shut]! / (x.oi! - x.xl! - x.xs! + x.yl! + x.ys!); let left = r[open]! * Math.sqrt(keep(r));
    for (let j = i + 1; j < rows.length && rows[j].t < to; j++) left *= keep(rows[j]); coins += left; usdt += left * (rows[i - 1].c! + r.c!) / 2 }); return { coins, usdt, avg:usdt / coins } };

describe('who came in during a period', () => {
  const from = day('2026-10-27'), to = day('2026-11-06'), E = entries(HOURS, from, to);
  it('longs and shorts: every lot less every later closing of its side', () => {
    for (const [side, open, shut] of [[E.long, 'xl', 'yl'], [E.short, 'xs', 'ys']] as const) { const p = plain(HOURS, from, to, open, shut); expect(side.coins).toBeCloseTo(p.coins, 4); expect(side.usdt).toBeCloseTo(p.usdt, 2); expect(side.avg).toBeCloseTo(p.avg, 8);
      expect(side.line[side.line.length - 1]).toBeCloseTo(p.avg, 8); expect(side.lots.reduce((s, x) => s + x.coins, 0)).toBeCloseTo(p.coins, 4) }
    const mid = entries(HOURS, from, day('2026-11-01')); expect(E.long.line[5 * 24 - 1]).toBeCloseTo(mid.long.avg!, 8);         // the line at a row is the average of a period that ends there
  });
  it('counts [from, to) and nothing beside it: not the hour before, not the hour after', () => {
    expect([E.times[0], E.times[E.times.length - 1], E.times.length]).toEqual([from, to - 3600, 240]); expect([E.at, E.close]).toEqual([to - 3600, HOURS.find(r => r.t === to - 3600)!.c]);
    const other = HOURS.map(r => r.t >= to || r.t < from ? { ...r, su:9e9, xl:9e5, xs:9e5, yl:0, ys:0, ...(r.t >= to ? { c:1 } : {}) } : r), F = entries(other, from, to);
    expect([F.long.usdt, F.short.usdt, F.spot.usdt, F.close]).toEqual([E.long.usdt, E.short.usdt, E.spot.usdt, E.close]);
    expect(entries(HOURS, from, from).times).toEqual([]);
  });
  it('spot: the hours aggressive buying was larger, the same whatever the rows', () => {
    const net = new Map<number, number>(); for (const r of FIVE) if (r.t >= from && r.t < to) net.set(r.t - r.t % 3600, (net.get(r.t - r.t % 3600) ?? 0) + r.su!);
    const want = [...net.values()].filter(v => v > 0).reduce((a, b) => a + b, 0); expect(E.spot.usdt).toBeCloseTo(want, 3); expect(entries(FIVE, from, to).spot.usdt).toBeCloseTo(want, 3);
    expect(entries(FIVE, from, to).spot.avg).toBeCloseTo(E.spot.avg!, 6); expect(E.spot.line[239]).toBeCloseTo(E.spot.avg!, 8);
  });
  it('the hours stand for their 5 minutes: the price within 0.3 %, the amount within 2 %', () => {
    const f = entries(FIVE, from, to); for (const k of ['long', 'short'] as const) { expect(Math.abs(E[k].avg! / f[k].avg! - 1)).toBeLessThan(.003); expect(Math.abs(E[k].usdt / f[k].usdt - 1)).toBeLessThan(.02) }
  });
  it('a row without open interest is left out and counted as missing', () => {
    const g = entries(HOURS.map((r, i) => i % 10 ? r : { ...r, oi:null }), from, to); expect(g.gaps).toBe(24); expect(g.long.usdt).toBeLessThan(E.long.usdt); expect(g.spot.usdt).toBe(E.spot.usdt);
  });
});

/** the chart in a timeframe over a contract that holds the rows */
const chart = (tf: string, step: number, o: any = {}) => {
  const all = fold(FIVE, step), keys = all.map(r => new Date(r.t * 1000).toISOString().slice(0, step >= 86400 ? 10 : 16).replace('T', ' ')), hl = new Set<string>(), asked: string[] = [];
  const contract = (t: string) => { asked.push(t); const rows = (t === '1h' ? HOURS : t === '5m' ? FIVE : fold(FIVE, t === '4h' ? 14400 : 86400)).filter(r => r.t >= (o.begins?.[t] ?? 0)).map(r => r.t < (o.spotFrom ?? 0) ? { ...r, su:null } : r); return { tf:t, version:1, state:o.state ?? 'ready', begins:() => rows[0].t, late:o.late ?? false, quietSince:() => ({ oi:o.stopped ?? null, ls:null }), between:(a: number, b: number) => rows.filter(r => r.t >= a && r.t < b) } as any };
  const def = entryDef((REG as any[]).find(r => r.id === 'DV12'), {}, { symbol:'CRYPTO:X', tf, live:true, keys, view:() => o.view ?? [0, keys.length - 1], hl:() => hl, price:(v: number) => v.toFixed(2) } as any, contract, 'X', v => v.toFixed(0), v => v.toFixed(1) + '%') as any;
  const P = (more: any = {}) => ({ ...Object.fromEntries(def.inputs.map((q: any) => [q.key, q.def])), ...more }); return { def, P, keys, hl, asked, text:(raw: any, p: any) => def.box(raw, p).replace(/<select.*?<\/select>/g, '').replace(/<[^>]+>/g, '|').replace(/[|\s]*\|[|\s]*/g, '|') };
};
describe('Futures & Spot Loaders on the chart', () => {
  const days = { start:'2026-10-27', end:'2026-11-05' }, FROM = day('2026-10-27'), TO = day('2026-11-06');
  it('a period picked reads the same on every timeframe, its last day whole', () => {
    const E = entries(HOURS, FROM, TO);
    for (const [tf, step] of [['1h', 3600], ['4h', 14400], ['D', 86400], ['5m', 300]] as const) { const { def, P, keys, asked } = chart(tf, step), raw = def.compute(P(days)), lv = raw._lv;
      expect([keys[lv.s].slice(0, 10), keys[lv.e].slice(0, 10)], tf).toEqual(['2026-10-27', '2026-11-05']); expect(def.spanOn(P(days)), tf).toEqual([lv.s, lv.e]); expect(asked[0]).toBe(tf === '5m' ? '5m' : '1h');
      expect(raw._E.close, tf).toBe(E.close); lv.ents.forEach((e: any, k: number) => { const w = [E.long, E.short, E.spot][k]; expect(Math.abs(e.net / w.usdt - 1), tf).toBeLessThan(tf === '5m' ? .02 : 1e-9); expect([...e.foot.values()].reduce((a: any, b: any) => a + b, 0)).toBeCloseTo(e.net, 2);
        expect(e.days.every((x: any) => x.t >= FROM && x.t < TO)).toBe(true); expect([...e.foot.keys()].every((x: any) => x >= lv.s && x <= lv.e)).toBe(true) }) }
  });
  it('an hour picked is kept to the minute, on this timeframe and on another', () => {
    const { def, P } = chart('4h', 14400), p = P(def.pickPeriod('2026-10-27', '2026-11-05', ['2026-10-27 08:00', '2026-11-05 08:00']));
    expect([p.start, p.end]).toEqual(['2026-10-27 08:00', '2026-11-05 11:59']); expect(def.pickSpan(p)).toEqual(['2026-10-27 08:00', '2026-11-05 11:59']);
    const raw = def.compute(p); expect([raw._from, raw._to]).toEqual([FROM + 8 * 3600, day('2026-11-05') + 12 * 3600]); const d = chart('D', 86400); expect(d.def.compute(p)._E.long.usdt).toBeCloseTo(raw._E.long.usdt, 4); expect(d.def.spanOn(p)).toEqual([7, 16]);
    expect(chart('1h', 3600).def.spanOn(p)).toEqual([7 * 24 + 8, 16 * 24 + 11]); expect(def.pickPeriod('2026-10-27', '2026-11-05', ['2026-10-27', '2026-11-05'])).toEqual(days);
  });
  it('without a pick it is the candles in view, and follows them; until the latest data it runs on', () => {
    const { def, P } = chart('D', 86400, { view:[3, 9] }), raw = def.compute(P()); expect([raw._from, raw._to, raw._lv.s, raw._lv.e]).toEqual([day('2026-10-23'), day('2026-10-30'), 3, 9]); expect([def.viewKey(P()), def.viewKey(P(days)), def.pickSpan(P())]).toEqual(['3:9', null, null]);
    const on = def.compute(P({ ...days, until:'latest' })); expect([on._to, on._lv.e, on._E.close]).toEqual([Infinity, 23, HOURS[HOURS.length - 1].c]); expect(def.spanOn(P({ ...days, until:'latest' }))).toEqual([7, 16]);
  });
  it('the box: the amounts, the average, the gain on the right side, and the moment of its price', () => {
    const { def, P, text, hl } = chart('4h', 14400), p = P(days), raw = def.compute(p), E = raw._E, gain = (s: any, sign: number) => (100 * sign * (E.close / s.avg - 1)).toFixed(1) + '%', t = text(raw, p);
    expect(t).toContain('|27 Oct – 5 Nov 2026|'); expect(t).toContain(`Longs|${E.long.usdt.toFixed(0)}|${E.long.avg.toFixed(2)}|${gain(E.long, 1)}|`); expect(t).toContain(`Shorts|${E.short.usdt.toFixed(0)}|${E.short.avg.toFixed(2)}|${gain(E.short, -1)}|`); expect(t).toContain(`Buyers|${E.spot.usdt.toFixed(0)}|${E.spot.avg.toFixed(2)}|${gain(E.spot, 1)}|`);
    expect(t).toContain(`Futures price at the end of 5 Nov UTC: ${E.close.toFixed(2)}`); expect(text(def.compute(P({ ...days, unit:'Coins' })), P({ ...days, unit:'Coins' }))).toContain(`Longs|${E.long.coins.toFixed(0)}|`);
    const D = chart('D', 86400); expect(D.text(D.def.compute(P(days)), P(days))).toContain('|27 Oct – 5 Nov 2026|');
    const cut = P(def.pickPeriod('', '', ['2026-10-27 08:00', '2026-11-05 08:00'])), u = text(def.compute(cut), cut); expect(u).toContain('|27 Oct 08:00 – 5 Nov 2026 11:59|'); expect(u).toContain('Futures price at 5 Nov 11:59 UTC:'); expect(def.pickSpan(P(def.pickPeriod('', '', ['2026-10-27 00:00', '2026-11-05 20:00'])))).toEqual(['2026-10-27', '2026-11-05']);
    hl.add('Longs'); expect(def.box(raw, p).match(/ldb-hl|ldb-dim/g)).toEqual(['ldb-hl', 'ldb-dim', 'ldb-dim']); hl.clear(); expect(def.box(raw, { ...p, shortOn:false }).match(/ldb-hl|ldb-dim/g)).toEqual(['ldb-dim']);
    const spot = P({ ...days, show:'spot' }); expect(text(def.compute(spot), spot)).not.toContain('Longs'); expect(def.compute(P({ ...days, shortOn:false }))._lv.ents.map((e: any) => e.on)).toEqual([true, false, true]);
  });
  it('Lines draws the averages as they moved and nothing outside the period', () => {
    const { def, P } = chart('4h', 14400), o = def.compute(P({ ...days, shape:'lines' })), { s, e } = o._lv; expect([o.in_l[s - 1], o.in_l[e + 1]]).toEqual([null, null]); expect(o.in_l[e]).toBeCloseTo(o._E.long.avg, 8); expect(o.in_b[e]).toBeCloseTo(o._E.spot.avg, 8);
    expect(def.compute(P(days)).in_l.every((v: any) => v === null)).toBe(true); expect(def.compute(P({ ...days, shape:'lines', longOn:false })).in_l.every((v: any) => v === null)).toBe(true);
  });
  it('says why there is nothing, and when the hours do not reach back', () => {
    for (const [state, word] of [['loading', 'Loading'], ['failed', 'Could not be loaded'], ['none', 'No futures data for this coin']]) { const { def, P, text } = chart('4h', 14400, { state }); expect(text(def.compute(P(days)), P(days))).toContain(word); expect(def.note(0, def.compute(P(days)), P(days))).toContain(word) }
    const { def, P, text } = chart('D', 86400);
    const past = { start:'2025-01-01', end:'2025-01-05' }; expect(text(def.compute(P(past)), P(past))).toContain('No futures data in this period'); expect(def.spanOn(P(past))).toEqual([-1, -1]);
  });
  it('reads the same rows on every timeframe where the finer ones do not reach back, and names the first day it counts', () => {
    const late = day('2026-11-01'), want = entries(fold(FIVE, 14400), FROM, TO);
    for (const [tf, step] of [['5m', 300], ['1h', 3600], ['4h', 14400], ['D', 86400]] as const) { const { def, P, text } = chart(tf, step, { begins:{ '5m':day('2026-11-04'), '1h':late } }), p = P(days), raw = def.compute(p), t = text(raw, p);
      expect([raw._rows, raw._E.times[0]], tf).toEqual([14400, FROM]); expect(raw._E.long.usdt, tf).toBeCloseTo(want.long.usdt, 4); expect(raw._E.spot.usdt, tf).toBeCloseTo(want.spot.usdt, 4); expect(t).toContain('Read from 4-hour candles'); expect(t).not.toContain('Counted from') }
    /* a contract that began inside the period: its hours, not its days, and the box says from when */
    for (const [tf, step] of [['1h', 3600], ['D', 86400]] as const) { const { def, P, text } = chart(tf, step, { begins:{ '5m':late, '1h':late, '4h':late, D:late } }), p = P(days), raw = def.compute(p), t = text(raw, p);
      expect([raw._rows, raw._E.times[0]], tf).toEqual([3600, late]); expect(t).toContain('Counted from 1 Nov 2026: the futures data begins there'); expect(t).not.toContain('Read from') }
    const { def, P, text } = chart('D', 86400, { spotFrom:day('2026-11-03') }), t = text(def.compute(P(days)), P(days)); expect(t).toContain('Spot counted from 3 Nov 2026: its data begins there'); expect(text(chart('D', 86400, { spotFrom:9e9 }).def.compute(P(days)), P(days))).toContain('No spot data in this period');
  });
  it('the days of the running week are shaded and marked', () => { const w = chart('D', 86400), keys = w.keys.filter((_, i) => i % 7 === 0), def = entryDef((REG as any[]).find(r => r.id === 'DV12'), {}, { symbol:'CRYPTO:X', tf:'W', live:true, keys, view:() => [0, 3], hl:() => undefined, price:String } as any, (() => { throw new Error('not asked') }) as any, 'X', String, String) as any;
    expect(def.spanOn({ start:'2026-11-12', end:'2026-11-12' })).toEqual([3, 3]); expect(def.spanOn({ start:'2026-11-20', end:'2026-11-21' })).toEqual([-1, -1]) });
  it('writes a moment in UTC', () => expect([moment(day('2026-11-05') + 12 * 3600, true), moment(day('2026-11-05'), false, false)]).toEqual(['5 Nov 2026 12:00', '5 Nov']));
});
describe('the box keeps clear of the picked period', () => {
  it('at the right, or at the left where the period runs under the right', () => {
    expect([sideOf(null, 380, 1400, 60, 0), sideOf([300, 700], 380, 1400, 60, 0), sideOf([800, 1300], 380, 1400, 60, 0), sideOf([500, 850], 380, 1400, 60, 0), sideOf([500, 900], 380, 1400, 60, 0), sideOf([200, 1300], 380, 1400, 60, 0)]).toEqual(['right', 'right', 'left', 'right', 'left', 'right']);      // 12 px of a name hidden: it stays; 62: it goes
    /* it stays where it is while that side is clear; where neither is, the side that hides less, the left end counted twice */
    expect([sideOf([600, 700], 380, 1400, 60, 0, 'left'), sideOf([100, 700], 380, 1400, 60, 0, 'left'), sideOf([100, 1300], 380, 1400, 60, 0, 'left'), sideOf([420, 1200], 380, 1400, 60, 0)]).toEqual(['left', 'right', 'right', 'left']);
    const s = { W:1400, H:800, axis:0, top:120, paneB:700, w:380, m:{ chrome:200, natural:360, rows:[] }, userH:null, narrow:false, others:[], axisL:60 };
    expect([defaultSpot({ ...s, side:'left' }), defaultSpot({ ...s, side:'right' })].map(r => [r.x, r.y, r.h])).toEqual([[72, 120, 360], [1008, 120, 360]]); expect(defaultSpot(s).y).toBeGreaterThan(200);
  });
});
