/* EXEC UD1172 (the user 2027-01-02, "ok" to the mock-ups): aggressive buying against selling in four views, one rule for a coin and a share (data/flowViews.ts), against a plain second computation */
import { describe, expect, it } from 'vitest';
import { F } from '../../src/calc/indicators';
import '../../src/app/lab/deriv/formulas';
import { computeFlow, flowRows, refOf, refRead, tradeFlow } from '../../src/calc/flow';
import { MONEY, moneySize, moneyTone, netTone, tradeSides, viewOf } from '../../src/data/flowViews';
import { shareNet } from '../../src/app/lab/shares/net';
import { withViews, TRADE_VIEW_INPUTS, VIEW_NAMES } from '../../src/app/tradeViews';
import { said } from '../../src/app/lab/deriv/look';
import { dotted } from '../../src/app/barDots';
import { migrateParams } from '../../src/data/typeChoice';
import COINS from '../../src/app/lab/deriv/registry.json';
import LOOK from '../../src/data/flowLook.json';

const N = 260, rnd = (() => { let s = 11; return () => (s = s * 16807 % 2147483647) / 2147483647 })(), line = (f: (i: number) => number | null) => Array.from({ length:N }, (_, i) => f(i));
const V = line(i => i === 40 ? null : i === 41 ? 0 : 1000 * (1 + 9 * rnd() ** 4)) as number[], U = line(i => V[i] === null ? null : V[i] * (rnd() * 1.6 - .8)) as number[];
const D: any = { c:line(() => 100), fv:V, fu:U, sv:V, su:U, f:U, s:U }, run = (p: any): any => F.dv_taker_futures({ C:D.c, D } as any, p), known = (i: number) => V[i] !== null && V[i] > 0;
const near = (a: any, b: number) => expect(a).toBeCloseTo(b, 6);

describe('a coin', () => {
  it('Imbalance, Flow share, Value and Net are four ways of the same two amounts, and the old name reads as the new one', () => {
    const o = run({ show:'Imbalance' }); for (let i = 0; i < N; i++) { if (!known(i)) { expect([o.imb[i], o.share[i], o.buy[i], o.net[i], o.mtone[i]]).toEqual([null, null, null, null, null]); continue }
      const b = (V[i] + U[i]) / 2, s = (V[i] - U[i]) / 2; near(o.imb[i], 100 * (b - s) / (b + s)); near(o.pct[i], 100 * b / (b + s)); near(o.pct[i], (100 + o.imb[i]) / 2); near(o.share[i], o.pct[i] - 50); near(o.buy[i], b); near(o.sell[i], -s); near(o.net[i], b - s); near(o.net[i], o.imb[i] / 100 * o.money[i]); near(o.net_v[i], b - s) }
    expect(run({ show:'Buyers %' })).toEqual(run({ show:'Flow share' })); expect(run({})).toEqual(run({ show:'Flow share' })); expect(['Imbalance', 'Flow share', 'Buyers %', 'Value (USDT)', 'Net (USDT)', 'imb', 'net', 'value', undefined].map(viewOf)).toEqual(['imb', 'share', 'share', 'value', 'net', 'imb', 'net', 'value', 'share']);
  });
  it('the normal range is the net\'s: a dot in Imbalance stands exactly where the bar of Net is full', () => {
    for (const p of [{ ref:'Standard deviation', ref_sd:2, ref_len:100 }, { ref:'Percentile', ref_pct:90, ref_len:60 }, { ref:'Average', ref_avg:20 }]) { const a = run({ ...p, show:'Imbalance' }), b = run({ ...p, show:'Net (USDT)' }); expect(a.dot).toEqual(b.dot); expect(a.up).toEqual(b.up); let seen = 0;
      for (let i = 0; i < N; i++) { if (!known(i)) { expect([a.dot[i], b.ntone[i]]).toEqual([null, null]); continue } const x = b.net[i], far = b.up[i] === null ? null : p.ref === 'Average' ? x >= 0 ? x > b.up[i] : x < b.up[i] : x > b.up[i] || x < b.lo[i]; expect(a.dot[i], `${p.ref} ${i}`).toBe(far === null ? null : +far); expect(b.ntone[i]).toBe((x >= 0 ? 0 : 2) + +(far === true)); seen += +!!far } expect(seen).toBeGreaterThan(3) }
    const sd = run({ show:'Net (USDT)', ref:'Standard deviation', ref_sd:2, ref_len:100 }), i = N - 1, w = U.filter((_, k) => known(k)).slice(-100), m = w.reduce((a, b) => a + b, 0) / 100, s = Math.sqrt(w.reduce((a, b) => a + (b - m) ** 2, 0) / 100); near(sd.up[i], m + 2 * s); near(sd.lo[i], m - 2 * s); near(sd.score[i], (U[i] - m) / s);
    const off = run({ show:'Imbalance', ref:'Off' }); expect(off.dot.every((x: any) => x === null)).toBe(true); expect(run({ show:'Net (USDT)', ref:'Off' }).ntone.filter((x: any) => x !== null).every((x: number) => x % 2 === 1)).toBe(true);
  });
  it('says the money, the net and whether the two together are normal', () => {
    const o = run({ show:'Imbalance', ref:'Standard deviation', ref_sd:2, ref_len:100 }), text = (show: string, i: number) => said('dv_taker_futures', i, run({ show, ref:'Standard deviation', ref_sd:2, ref_len:100 }), { show, ref:'Standard deviation', ref_sd:2, ref_len:100 }, N, 'ready', false).replace(/<[^>]*>/g, ''), far = o.dot.findIndex((x: any) => x === 1), calm = o.dot.lastIndexOf(0);
    expect(text('Imbalance', far)).toMatch(/^(Buyers|Sellers) ahead · [\d.,KM]+ USDT traded \((small|usual|large)\) · net −?[\d.,KM]+, outside the normal range$/); expect(text('Imbalance', calm)).toMatch(/, normal$/); expect(text('Net (USDT)', far)).toMatch(/ahead · outside the normal range · imbalance [+−][\d.]+% · .* USDT traded/); expect(text('Imbalance', 30)).toMatch(/net −?[\d.,KM]+$/);      // no range yet: nothing said of it
    const reg = (COINS as any[]).find(r => r.key === 'dv_taker_futures').params; expect(migrateParams({ show:'Buyers %', ref:'Percentile' }, reg)).toEqual({ show:'Flow share', ref:'Percentile' }); expect(migrateParams({ show:'Buyers %', big_pct:85 }, reg), 'saved before there was a choice of line: Percentile then').toMatchObject({ show:'Flow share', ref:'Percentile', ref_pct:85 }); expect(migrateParams({ show:'Value (USDT)', ref:'Average' }, reg)).toEqual({ show:'Value (USDT)', ref:'Average' });
  });
});

describe('the money', () => {
  it('is told against its own last candles, itself among them: large above the chosen percentile, usual above half, small below', () => {
    const v = line(i => i % 17 === 3 ? null : 1 + Math.floor(rnd() * 50)), [pct, len] = [80, 100], got = moneySize(v, pct, len), win: number[] = []; const seen = new Set<number>();
    v.forEach((x, i) => { if (x === null) { expect(got[i]).toBeNull(); return } win.push(x); const w = win.slice(-len); if (w.length < 10) { expect(got[i]).toBeNull(); return } const at = 100 * (w.filter(y => y < x).length + w.filter(y => y === x).length / 2) / w.length, want = at >= pct ? 2 : at >= 50 ? 1 : 0; expect(got[i], String(i)).toBe(want); seen.add(want) });
    expect([...seen].sort()).toEqual([0, 1, 2]); expect(new Set(moneySize(line(() => 5), 80, 100).slice(20))).toEqual(new Set([1])); expect(moneySize(line(i => i), NaN, NaN)[N - 1]).toBe(2); expect(MONEY).toEqual({ money_pct:80, money_len:100 });
    expect(moneyTone([5, 5, 5, -5, -5, -5, null, 5], [0, 1, 2, 0, 1, 2, 2, null])).toEqual([0, 1, 2, 3, 4, 5, null, 1]); expect(netTone([1, 1, -1, -1, null], [0, 1, 0, 1, 1], false)).toEqual([0, 1, 2, 3, null]);
    expect(dotted({ v:[1, null, -2, 3], on:[1, 1, 1, 0], color:'', visible:true }, -3, 9)).toEqual([0, 2]);
  });
});

describe('a share', () => {
  const days = Array.from({ length:N }, (_, k) => new Date(Date.UTC(2026, 0, 1 + k)).toISOString().slice(0, 10)), rows = days.flatMap((d, k) => k < 7 || k === 38 /* one day without a row: the range starts again there (calc/flow.ts pastBand) */ ? [] : [{ d, bv:k === 53 ? 0 : 1e9 * (1 + 3 * rnd() + (k % 47 === 9 ? 40 : 0)), sv:k === 53 ? 0 : 1e9 * (1 + 3 * rnd() + (k % 47 === 31 ? 40 : 0)), bl:1, sl:1 }]), trade = tradeFlow(rows, N, d => days.indexOf(d));
  const ctx: any = { rows:flowRows([], N, () => -1), dates:days, close:days.map(() => 1), volume:days.map(() => 1), insider:[], classification:{}, trade };
  const base: any = { reg:{ id:'FL58', outs:[{ k:'value', r:'histogram' }, { k:'slow', r:'line', colors:['#171717'] }], guides:[0] }, inputs:[{ key:'window', def:5 }, { key:'plot', def:'hist' }, { key:'slow', def:true }, { key:'slow_window', def:20, when:(p: any) => p.slow }, { key:'ref', def:'off' }, { key:'ref_sd', def:1 }, { key:'ref_sd_len', def:120 }, { key:'ref_color', def:false }],
    compute:(p: any) => computeFlow('FL58', ctx, { window:p.window, slow_window:20 }), meaning:() => ({ head:'h', paras:['base'], empty:'' }), title:(p: any) => `Trade Flow · Net Ratio (${p.window}D${p.slow ? ', slow 20D' : ''})`, format:(v: number) => `${v.toFixed(1)}%` };
  const look = (LOOK as any).indicators.FL58, def = withViews({ def:base, look, sides:(p: any) => tradeSides(trade, p.window), onCandles:o => o, rupiah:v => `Rp ${(v / 1e9).toFixed(1)}B` }), P = (q: any) => ({ window:5, plot:'hist', slow:false, ref:'sd', ref_sd:2, ref_sd_len:100, ...q });
  it('both sides of the window give the ratio of calc/flow.ts, candle for candle', () => {
    for (const w of [1, 5, 20]) { const { buy, sell } = tradeSides(trade, w), v = computeFlow('FL58', ctx, { window:w, slow_window:20 }).value as any[]; let n = 0; for (let i = 0; i < N; i++) { expect(buy[i] === null, `${w} ${i}`).toBe(v[i] === null); if (v[i] === null) continue; near(100 * (buy[i]! - sell[i]!) / (buy[i]! + sell[i]!), v[i]); n++ } expect(n).toBeGreaterThan(200) }
  });
  it('draws only what the view shows, its range only in Net, and the ratio the other pages read stays as it is', () => {
    const drawn = (q: any) => def.outsOf(P(q)).filter((o: any) => o.r !== 'state' && !o.hidden).map((o: any) => o.k); expect([drawn({ show:'imb' }), drawn({ show:'share' }), drawn({ show:'value' }), drawn({ show:'net' }), drawn({ show:'net', ref:'off' }), drawn({ show:'net', plot:'line' }), drawn({ show:'imb', slow:true })])
      .toEqual([['value'], ['share', 'share_ref', 'share_lo'], ['buy', 'sell', 'net_v'], ['net', 'net_ref', 'net_lo'], ['net'], ['net_l', 'net_ref', 'net_lo'], ['value', 'slow']]);
    expect(['hist', 'line'].map(plot => def.outsOf(P({ show:'value', plot })).filter((o: any) => o.mirror).map((o: any) => o.k)), 'what was sold stands below zero').toEqual([['sell'], []]);
    for (const show of Object.keys(VIEW_NAMES)) for (const plot of ['hist', 'line']) for (const o of def.outsOf(P({ show, plot }))) expect(def.reg.outs.some((x: any) => x.k === o.k), `${show} ${o.k} has a style`).toBe(true);
    const o = def.compute(P({ show:'net' })), v = computeFlow('FL58', ctx, { window:5, slow_window:20 }).value as any[], r = refRead(o.net, refOf(P({}))!); expect(o.value).toEqual(v); const own = shareNet({ close:ctx.close, trade } as any, { window:5 }); expect([own.net, own.far_up, own.far_dn]).toEqual([o.net, r.above, r.below]);      // what the Screener reads of it (FL905)
    expect(o.net_ref).toEqual(r.line); expect(o.dot).toEqual(r.out!.map((x, i) => o.net[i] === null ? null : x)); expect(def.compute(P({ show:'imb' })).dot).toEqual(o.dot); expect(o.dot.filter((x: any) => x === 1).length).toBeGreaterThan(3);
    for (let i = 0; i < N; i++) if (v[i] !== null) { near(o.share[i], 50 + v[i] / 2); expect(o.net[i] / o.money[i]).toBeCloseTo(v[i] / 100, 9) }
  });
  it('opens as agreed, asks a setting only where it does something, and says its view, its money and its range', () => {
    const by = Object.fromEntries(def.inputs.map((q: any) => [q.key, q])); expect([by.window.def, by.show.def, by.slow.def, by.ref.def, by.ref_sd.def, by.ref_sd_len.def, by.money_pct.def, by.money_len.def]).toEqual([1, 'imb', false, 'sd', 2, 100, 80, 100]); expect(def.inputs[0].key).toBe('show'); expect(TRADE_VIEW_INPUTS.first[0].labels).toEqual({ imb:'Imbalance', share:'Flow share', value:'Value (Rp)', net:'Net (Rp)' });
    const asked = (show: string) => ['slow', 'ref', 'ref_sd', 'ref_color', 'money_pct'].filter(k => by[k].when(P({ show }))); expect([asked('imb'), asked('share'), asked('value'), asked('net')]).toEqual([['slow', 'ref', 'ref_sd', 'money_pct'], ['ref', 'ref_sd', 'ref_color'], [], ['ref', 'ref_sd']]);
    expect([def.title(P({ show:'imb', slow:true })), def.title(P({ show:'net', slow:true }))]).toEqual(['Trade Flow · Net Ratio (Imbalance, 5D, slow 20D)', 'Trade Flow · Net Ratio (Net (Rp), 5D)']); expect([def.guidesFor(P({ show:'share' }), [0]), def.guidesFor(P({ show:'net' }), [0])]).toEqual([[50], [0]]);
    const raw = def.compute(P({})), far = raw.dot.indexOf(1), text = (i: number, q: any = {}) => def.quiet(i, raw, P(q)).replace(/<[^>]*>/g, ''); expect(text(far)).toMatch(/^(Buyers|Sellers) ahead · Rp [\d.]+B traded \((small|usual|large)\) · net Rp -?[\d.]+B, outside the normal range$/); expect(text(30)).toContain('no normal range yet'); expect(text(far, { show:'net' })).toMatch(/ahead · outside the normal range · imbalance/); expect(text(far, { ref:'off' })).toMatch(/net Rp -?[\d.]+B$/);
    const mean = (q: any, r = raw) => { const m = def.meaning(P(q), r); expect(m.paras[0]).toBe('base'); return m.paras[1].replace(/<[^>]*>/g, '') }; expect(mean({})).toMatch(/^Uang yang lewat Rp [\d.]+B, tergolong (kecil|biasa|besar) dibanding 100 hari terakhir saham ini\. Selisihnya dalam Rupiah \(Net\) Rp -?[\d.]+B, (di luar|masih dalam) batas normal saham ini: rata-rata 100 hari sebelumnya, ditambah dan dikurangi 2 simpangan baku\.$/);
    expect(mean({ show:'share' })).toMatch(/^Dari setiap Rp 100 transaksi agresif, Rp [\d.]+ adalah beli dan Rp [\d.]+ jual\.$/); expect(mean({ show:'value' })).toMatch(/^Beli agresif Rp .*, jual agresif Rp .*\. Selisihnya/); expect(mean({ show:'net', ref:'off' })).toMatch(/^Selisihnya dalam Rupiah \(Net\) Rp -?[\d.]+B\.$/);
    expect(['imb', 'share', 'value', 'net'].map(show => def.words(P({ show }), show === 'share' ? 45.5 : -9e9))).toEqual(['-9000000000.0%', '45.5%', 'Rp -9.0B', 'Rp -9.0B']);
    expect(def.keys(P({})).map((k: any) => k[2])).toEqual(['Pembeli unggul', 'Penjual unggul', 'Pucat: uang kecil', 'Net di luar batas normal']); expect(def.keys(P({ ref:'off' }))).toHaveLength(3);
  });
});
