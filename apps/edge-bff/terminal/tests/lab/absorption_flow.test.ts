/* EXEC UD1184 (the user 2027-01-02: "Kenapa beli lebih banyak batang ke bawah? Kalau beli kan nanti harusnya naik ke atas", "V3 sudah OK", "Bangun versi 3, dua tambahan itu ikut", "Mulai, saham juga"): Absorption with all of the flow and how
   much of it was held, of a coin and of a share, counted here a second time; bought stands above zero in both views; a chart saved before keeps its view, and an alert does not change with it */
import { describe, expect, it } from 'vitest';
import '../../src/app/lab/deriv/index';
import '../../src/calc/flow';
import { F } from '../../src/calc/indicators';
import { flowLab } from '../../src/app/flowLab';
import { derivHooks } from '../../src/app/derivHooks';
import { placed } from '../../src/app/barWords';
import { flowView } from '../../src/app/lab/deriv/formulas';
import { heldSays, heldWord, lookOf, said, sizeSays } from '../../src/app/lab/deriv/look';
import { shareAbsorption } from '../../src/app/lab/shares/absorption';
import { ABSORB_DRAWN, absorbSays } from '../../src/app/lab/shares/breakoutAbsorption';
import { paletteSource } from '../../src/data/palette';
import { migrateParams } from '../../src/data/typeChoice';
import COIN from '../../src/app/lab/deriv/registry.json';
import SHARE from '../../src/app/lab/shares/registry.json';

const N = 900, rnd = (() => { let s = 29; return () => (s = s * 16807 % 2147483647) / 2147483647 })(), col = (f: (i: number) => number) => Array.from({ length:N }, (_, i) => f(i));
const fu = col(() => (rnd() - .5) * 2e6 * (rnd() < .1 ? 6 : 1)), c: number[] = [100]; for (let i = 1; i < N; i++) c.push(c[i - 1] * (1 + fu[i] * 2e-9 * (i % 5 ? 1 : i % 10 ? -.3 : 3) + (rnd() - .5) * 4e-4)); for (const i of [500, 640, 777]) { fu[i] = 9e6 * (i % 2 ? 1 : -1); c[i] = c[i - 1] }
const D: any = { c, fu, fv:col(() => 2e7), step:3600, quiet:{ futures:false, spot:false }, lsBefore:[] }, B: any = { C:c, D }, run = (p: any): any => (F as any).dv_absorption(B, p), DV = (COIN as any[]).find(r => r.key === 'dv_absorption'), FL = (SHARE as any[]).find(r => r.id === 'FL903');
const opens = Object.fromEntries(DV.params.map((q: any) => [q.k, q.def])), shareOpens = Object.fromEntries(FL.params.filter((q: any) => q.default !== undefined).map((q: any) => [q.key, q.default]));
const coin = lookOf(DV, { inputs:DV.params.map((q: any) => ({ key:q.k })) }, 'BTC', '1h'), share = flowLab.def!(FL, { reg:{}, inputs:FL.params.map((q: any) => ({ key:q.key })), note:() => '' }), drawn = (d: any, p: any) => d.outsOf(p).filter((o: any) => o.r !== 'state').map((o: any) => o.k);
const plain = (t: string) => t.replace(/<[^>]*>/g, '');
/** a share whose HAKA less HAKI is the same flow */
const days = { rows:{ N, n:0, t:[], b:[], i:[], m:[], bv:[], sv:[], brokers:[], has:col(() => 1) }, close:c, trade:{ has:col(() => 1), bv:fu.map(x => 5e7 + x / 2), sv:fu.map(x => 5e7 - x / 2) } } as any;

describe('how much of a flow was held', () => {
  it('is what the price fell short of its usual move, of a coin and of a share, and how large the flow was: counted a second time', () => {
    for (const [roll, len] of [[1, 300], [1, 120], [4, 60]]) { const o = run({ roll, big_len:len }), sum = (i: number) => { let s = 0; for (let k = i - roll + 1; k <= i; k++) s += fu[k]; return s }, move = (i: number) => 100 * (c[i] / c[i - roll] - 1); let n = 0;
      for (let i = roll; i < N; i++) { const w = Array.from({ length:len }, (_, k) => i - roll - len + 1 + k); if (w[0] < (roll === 1 ? 1 : roll)) { expect([o.flow[i], o.part[i], o.effort[i]], `${i}`).toEqual([null, null, null]); continue }
        const xy = w.reduce((s, k) => s + sum(k) * move(k), 0), xx = w.reduce((s, k) => s + sum(k) ** 2, 0); if (xy <= 0) { expect(o.flow[i]).toBeNull(); continue } const usual = xy / xx * sum(i), part = 100 * (1 - move(i) / usual), last = Array.from({ length:len }, (_, k) => Math.abs(sum(i - k))); n++;
        expect(o.flow[i]).toBeCloseTo(sum(i), 3); expect(Math.abs(o.part[i] - part)).toBeLessThan(1e-6 * Math.max(1, Math.abs(part))); expect(o.effort[i]).toBeCloseTo(100 * last.filter(x => x <= last[0] + 1e-6).length / len, 9);
        expect(o.took_l[i] + o.took_s[i]).toBeCloseTo(-sum(i) * Math.min(100, Math.max(0, part)) / 100, 2) }
      expect(n).toBeGreaterThan(400); const s: any = shareAbsorption(days, { ...shareOpens, roll, usual_len:len }); for (const k of ['flow', 'part', 'effort']) for (let i = 0; i < N; i++) { const a = o[k][i], b = s[k][i]; if (a === null) expect(b).toBeNull(); else expect(Math.abs(a - b)).toBeLessThan(1e-5 * Math.max(1, Math.abs(a))) } }
  });
  it('reads a candle and the ones before it only', () => {
    const cut = 700, whole = run({}), part: any = (F as any).dv_absorption({ C:c.slice(0, cut), D:{ ...D, c:c.slice(0, cut), fu:fu.slice(0, cut), fv:D.fv.slice(0, cut) } }, {}); for (const k of ['flow', 'part', 'effort']) expect(part[k], k).toEqual(whole[k].slice(0, cut));
  });
  it('no figure changes with the view: what an alert, the Screener and the AI traders read stands', () => {
    expect(run({ ...opens, show:'Absorbed' })).toEqual(run(opens)); const a: any = shareAbsorption(days, { ...shareOpens, show:'Absorbed' }), b: any = shareAbsorption(days, shareOpens); for (const k of Object.keys(a)) if (k !== '_taken') expect(b[k], k).toEqual(a[k]);
  });
});

describe('the figure at a bar\'s end', () => {
  const o = run(opens), of = (v: number, e: number, flow = -5e6) => heldWord({ part:[v], effort:[e], flow:[flow] }, 0, opens);
  it('stands on the large flows from 10 % on, at most 100, red for a flow bought and green for one sold', () => {
    expect([of(73.4, 96)?.text, of(140, 90)?.text, of(9.9, 99), of(73, 79.9), of(-40, 99), of(73, 80)?.always, of(73, 95)?.always]).toEqual(['73%', '100%', null, null, null, false, true]); expect([of(50, 90, 1)?.color, of(50, 90, -1)?.color]).toEqual(['#d11f33', '#067a66']);
    let n = 0; for (let i = 0; i < N; i++) { const w = heldWord(o, i, opens); expect(!!w, `${i}`).toBe(o.part[i] !== null && o.part[i] >= 10 && o.effort[i] >= 80); n += +!!w } expect(n).toBeGreaterThan(20); expect(heldWord(o, 777, opens)?.text).toBe('100%');
  });
  it('the largest flow is written first; the candles of one day have one figure, in their middle', () => {
    const w = (i: number) => ({ text:String(i), color:'', weight:[[1, 9], [3, 1], [3, 2], [0, 0]][i % 4] }); expect(placed({ v:[1, 1, 1, null], of:w }).map(x => x.i)).toEqual([2, 1, 0]);
    expect(placed({ v:[1, 1, 1, 2, 2, 3], of:i => ({ text:'', color:'', weight:[-i] }), run:[7, 7, 7, 8, 8, null] }).map(x => [x.i, x.n])).toEqual([[1, 3], [3, 2], [5, 1]]);
  });
});

describe('the pane', () => {
  it('opens with all of the flow, and the part held in full colour on it; no line beside it, whatever the other view had', () => {
    expect([flowView(opens), flowView(shareOpens)]).toEqual([true, true]); for (const more of [{}, { plot:'Line' }, { ref:'Percentile' }, { ref:'Bollinger Bands', plot:'Line' }]) expect(drawn(coin, { ...opens, ...more }), JSON.stringify(more)).toEqual(['flow', 'took_l', 'took_s']);
    expect([drawn(share, shareOpens), drawn(share, { ...shareOpens, band:'Bollinger Bands', mark_style:'Bubble' }), drawn(share, { ...shareOpens, marks:false })]).toEqual([['flow', 'took_l', 'took_s', 'dot'], ['flow', 'took_l', 'took_s', 'held'], ['flow', 'took_l', 'took_s']]);
    for (const [d, p, raw] of [[coin, opens, run(opens)], [share, shareOpens, shareAbsorption(days, shareOpens)]] as const) { for (const o of d.outsOf(p).filter((x: any) => /^took_/.test(x.k))) { const at = paletteSource(o, p, raw as any)!; (raw as any)[o.k].forEach((v: number | null, i: number) => expect(at[i]).toBe(v === null ? null : 1)) }
      expect(d.keys(p).map((k: any) => k[2])).toEqual(['Beli ditahan penjual', 'Jual ditahan pembeli', 'Diikuti harga', 'Atas beli, bawah jual']); for (const [k, i] of d.keys(p)) if (k !== 'word') { const o = d.outsOf(p).find((x: any) => x.k === k); expect(i === null ? `${o.colors[0]}${o.colors[1]}` /* bought and sold */ : o.palette[i], k).toBe(k === 'flow' ? '#d4d4d8#d4d4d8' : k === 'took_s' ? '#f23645' : '#089981') } }
  });
  it('a flow bought stands above zero and one sold below it, in both views and both forms, its lines with it', () => {
    for (const outs of [DV.outs, ABSORB_DRAWN]) expect(Object.fromEntries(outs.filter((o: any) => !/^(state|bubble)$/.test(o.r)).map((o: any) => [o.k, !!o.mirror]))).toEqual({ flow:false, took_l:true, took_s:true, ...(outs === DV.outs ? { took_l_l:true, took_s_l:true } : {}), up:true, lo:true, mid:true });
    const o = run(opens), way = (k: string, i: number) => (DV.outs.find((x: any) => x.k === k).mirror ? -1 : 1) * o[k][i]; let up = 0, down = 0; for (let i = 0; i < N; i++) if (o.flow[i] !== null) { const held = way('took_l', i) + way('took_s', i); expect(held * fu[i], `${i}`).toBeGreaterThanOrEqual(0); expect(Math.abs(held)).toBeLessThanOrEqual(Math.abs(fu[i]) + 1e-3); held > 0 ? up++ : held < 0 && down++ } expect(Math.min(up, down)).toBeGreaterThan(50);
    /* the line named upper is the one drawn above */
    const b = run({ ref:'Bollinger Bands' }), name = (k: string) => coin.outsOf({ show:'Absorbed', plot:'Histogram', ref:'Bollinger Bands' }).find((x: any) => x.k === k).label; expect([name('up'), name('lo')]).toEqual(['Lower line', 'Upper line']); const i = b.up.findLastIndex((x: any) => x !== null); expect(-b.lo[i]).toBeGreaterThan(-b.up[i]);
    expect(coin.outsOf({ show:'Absorbed', plot:'Histogram', ref:'Average' }).filter((x: any) => x.mute).map((x: any) => [x.k, x.label])).toEqual([['up', 'Average line below zero'], ['lo', 'Average line']]);
  });
  it('asks the settings its view reads', () => {
    const of = (d: any, p: any) => d.inputs.filter((q: any) => !q.when || q.when(p)).map((q: any) => q.key); expect(of(coin, { ...opens, ref:'Percentile' })).toEqual(['show', 'roll', 'act_pct', 'big_pct', 'big_len', 'legend']); expect(of(coin, { ...opens, show:'Absorbed' })).toEqual(['show', 'plot', 'roll', 'ref', 'big_pct', 'moved', 'big_len', 'legend']);
    const two = (p: any) => of(share, p).filter((k: string) => /^(big_pct|moved)$/.test(k)); expect([two({ ...shareOpens, band:'Bollinger Bands' }), two({ ...shareOpens, marks:false }), two({ ...shareOpens, show:'Absorbed', band:'Bollinger Bands' }), two({ ...shareOpens, show:'Absorbed' })]).toEqual([['big_pct', 'moved'], ['big_pct'], [], ['big_pct', 'moved']]);
    expect(Object.fromEntries(FL.params.filter((q: any) => /^(band|act_pct)/.test(q.key)).map((q: any) => [q.key, q.when]))).toEqual({ act_pct:{ show:['Flow and %'] }, band:{ show:['Absorbed'] }, band_len:{ show:['Absorbed'], band:['Bollinger Bands'] }, band_sd:{ show:['Absorbed'], band:['Bollinger Bands'] } });
  });
  it('a chart saved before keeps the part alone with all it had; one that is added opens with all of the flow', () => {
    const was = { plot:'Histogram', roll:5, ref:'Percentile', ref_pct:95, big_pct:95, legend:'Show' }; expect(migrateParams(was, DV.params)).toEqual({ ...was, show:'Absorbed' }); expect(migrateParams({ ...was, plot:'Line' }, DV.params).show).toBe('Absorbed'); expect(migrateParams({ ...was, show:'Flow and %' }, DV.params).show).toBe('Flow and %'); expect(migrateParams({}, DV.params)).toEqual({});
    const old = { marks:true, roll:1, band:'Bollinger Bands' }; expect(migrateParams(old, share.reg.params)).toEqual({ ...old, show:'Absorbed' }); expect(migrateParams({ marks:false }, share.reg.params).show).toBe('Absorbed'); expect(migrateParams({ ...old, show:'Flow and %' }, share.reg.params).show).toBe('Flow and %'); expect(migrateParams({}, share.reg.params)).toEqual({});
  });
  it('names itself by what the bars are', () => {
    expect([coin.title(opens), coin.title({ ...opens, roll:5 }), coin.title({ ...opens, show:'Absorbed' }), coin.title({ ...opens, show:'Absorbed', roll:5 })]).toEqual(['Absorption (net flow in USDT, % absorbed, futures, Binance)', 'Absorption (net flow of 5 candles in USDT, % absorbed, futures, Binance)', 'Absorption (USDT per candle, futures, Binance)', 'Absorption (USDT, total of 5 candles, futures, Binance)']);
    expect([share.title(shareOpens), share.title({ ...shareOpens, roll:3 }), share.title({ ...shareOpens, show:'Absorbed' }), share.title({ ...shareOpens, show:'Absorbed', roll:3 })]).toEqual(['Absorption (net HAKA/HAKI in Rupiah, % absorbed)', 'Absorption (net HAKA/HAKI of 3 days in Rupiah, % absorbed)', 'Absorption (Rupiah)', 'Absorption (3 days, Rupiah)']);
    /* who reads the bars as figures (the chat beside a chart) is told which side: bought above zero */
    expect([coin.words(opens, -5e6), coin.words(opens, 5e6), coin.words({ show:'Absorbed' }, -5e6), share.words(shareOpens, -5e9), share.words({ show:'Absorbed' }, -5e9)]).toEqual(['−5.00M', '5.00M', '5.00M', '−Rp 5.0B', 'Rp 5.0B']);
  });
});

describe('what it says of a candle', () => {
  const say = (part: number, effort: number, flow = -7.63e6, ret = -.6) => plain(said('dv_absorption', 0, { flow:[flow], took_l:[1], took_s:[0], part:[part], effort:[effort], ret:[ret], usual:[-2.2], net:[flow], big:[0] }, opens, 9, 'ready', false));
  it('first how much was held, or how far the price went, then what was bought or sold', () => {
    expect(say(73, 100)).toBe('Selling 73% absorbed · 7.63M net sold, price −0.60%, usually −2.2% · the largest flow in 300 candles'); expect(say(73, 90)).toMatch(/ · larger than 89% of the last 300 candles$/);
    expect([say(130, 90), say(100, 90, -7e6, 0), say(5, 90), say(-5, 90), say(-60, 90, 7e6), say(73, 40), say(73, 79)].map(t => t.split(' · ')[0])).toEqual(['Selling fully absorbed, price went the other way', 'Selling fully absorbed, price did not move', 'Selling not absorbed: price moved as usual', 'Selling not absorbed: price moved as usual', 'Buying not absorbed: price moved 1.6× its usual', 'Small flow', 'Usual flow']); expect(say(73, 40)).not.toMatch(/larger|largest/);
    expect([heldSays({ part:[73], effort:[90], flow:[1], ret:[1] }, 0, opens), heldSays({ part:[73], effort:[90], flow:[-1], ret:[1] }, 0, opens)].map(t => /class="(\w+)"/.exec(t)![1])).toEqual(['down', 'up']);
  });
  it('on a phone it is the part alone, in a few letters', () => {
    const was = (globalThis as any).document; (globalThis as any).document = { documentElement:{ classList:{ contains:(x: string) => x === 'ind-narrow' } } }; try { expect([say(73, 90), say(130, 90), say(99.6, 90, 7e6), say(5, 90), say(50, 60), say(50, 20)]).toEqual(['Sell 73%', 'Sell 100%', 'Buy 100%', 'Followed', 'Usual flow', 'Small flow']) } finally { (globalThis as any).document = was }
  });
  it('is true of how many candles the flow is larger than', () => { const o = run(opens); for (let i = 400; i < N; i += 7) { const under = 100 * Array.from({ length:300 }, (_, k) => Math.abs(fu[i - k])).filter(x => x < Math.abs(fu[i])).length / 300; expect(sizeSays(o.effort[i], 300, 'candles')).toBe(under > 99.6 ? 'the largest flow in 300 candles' : `larger than ${Math.floor(under + 1e-9)}% of the last 300 candles`) } });
  it('of a share with its HAKA or HAKI, who took it, and for a phone in a few letters', () => {
    const raw: any = { net:[-145.6e9], flow:[-145.6e9], ret:[-.69], usual:[-.91], part:[24], effort:[90], took:[34.7e9], big:[0], day:[0], up:[null], few:[0], _taken:() => ({ names:[['AK', 5e10]], part:.4 }) };
    expect(plain(absorbSays(0, raw, shareOpens))).toBe('Selling 24% absorbed · net HAKI Rp 145.6B, price −0.69%, usually −0.91% · bought by AK Rp 50.0B (40% of all net buying) · larger than 89% of the last 120 days'); expect(plain(absorbSays(0, { ...raw, effort:[49], big:[1] }, shareOpens))).toBe('Small flow · net HAKI Rp 145.6B, price −0.69%, usually −0.91%');
    expect(plain(absorbSays(0, { ...raw, usual:[null] }, shareOpens))).toContain('the price did not follow the flow in the days before'); expect(plain(absorbSays(0, raw, { ...shareOpens, band:'Bollinger Bands' }))).not.toContain('band');
  });
});

describe('alerts', () => {
  const A = derivHooks.alerts!;
  it('keep their settings whatever the view: how it is drawn is no part of one, and a reference line that is not seen is not taken along', () => {
    for (const id of ['DV16', 'FL903']) { const given = id === 'DV16' ? { ...opens, ref:'Percentile' } : { ...shareOpens, band:'Bollinger Bands' }, one = A.params(id, { ...given, show:'Absorbed' }), all = A.params(id, given); for (const p of [one, all]) for (const k of ['show', 'act_pct']) expect(p, `${id} ${k}`).not.toHaveProperty(k);
      expect(one).toMatchObject(id === 'DV16' ? { ref:'Percentile' } : { band:'Bollinger Bands' }); expect(Object.keys(all).filter(k => /^(ref|band)/.test(k)), id).toEqual([]); for (const k of Object.keys(all)) expect(all[k]).toEqual(one[k]);
      expect(A.outputs(id, { ...given }).map(o => o.label)).toEqual(['DV16' === id ? ['Selling absorbed', 'Buying absorbed', 'Large selling absorbed', 'Large buying absorbed'] : ['Large selling absorbed', 'Large buying absorbed', 'Selling absorbed', 'Buying absorbed']].flat()) }
  });
  it('a line drawn in the pane is read where the part stands there; over all of the flow it is not offered', () => {
    for (const [id, p] of [['DV16', opens], ['FL903', shareOpens]] as const) { const at = (q: any) => Object.fromEntries(A.outputs(id, q).filter(o => o.kind === 'value').map(o => [o.k, o.height])); expect(at({ ...p, show:'Absorbed' }), id).toEqual({ took_l:[-1, 0], took_s:[1, 0] }); expect(at(p), id).toEqual({ took_l:null, took_s:null }) }
  });
});
