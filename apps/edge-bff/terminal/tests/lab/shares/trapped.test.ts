/* Trapped Buyers (EXEC UD1157): what is still held and at a loss against a plain count written another way, who is counted, a split the files do not carry, what cannot be known, what is drawn and said, what an alert reads */
import { describe, expect, it } from 'vitest';
import { flowRows } from '../../../src/calc/flow';
import '../../../src/calc/edgeIndicators';
import '../../../src/app/lab/deriv/index';
import { derivHooks } from '../../../src/app/derivHooks';
import { flowLab } from '../../../src/app/flowLab';
import { ALERT_OUTPUTS } from '../../../src/app/lab/deriv/alertOutputs';
import { trappedBuyers } from '../../../src/app/lab/shares/trapped';

const N = 300, rnd = (() => { let s = 41; return () => (s = s * 16807 % 2147483647) / 2147483647 })(), CODES = ['AK', 'BK', 'CC', 'YP', 'ZP'], day = (i: number) => new Date(Date.UTC(2025, 0, 1 + i)).toISOString().slice(0, 10), at = (d: string) => (Date.parse(d) - Date.UTC(2025, 0, 1)) / 864e5;
const close: number[] = []; let px = 4000; for (let i = 0; i < N; i++) { px *= 1 + (rnd() - .5) * .04 + Math.sin(i / 19) * .006; close.push(Math.round(px / 10) * 10) } const high = close.map(c => c * 1.02), low = close.map(c => c * .98), volume = close.map(() => 1e6);
type Row = { d: string; b: string; i: string; m: string; bv: number; sv: number; bl: number; sl: number };
/** a day of each buyer: what it bought and sold at prices within the candle, now and then nothing, a sale of everything, or trades on the Nego board as well */
const rows: Row[] = close.flatMap((c, t) => CODES.flatMap(b => ['Foreign', 'Domestic'].flatMap(i => ['Regular', ...(rnd() < .15 ? ['Nego'] : [])].flatMap(m => { if (rnd() < .2) return []; const bl = Math.floor(rnd() * 5e3), sl = Math.floor(rnd() * (rnd() < .1 ? 6e4 : 5e3)), p = () => c * (.985 + rnd() * .03); return [{ d:day(t), b, i, m, bl, sl, bv:bl * 100 * p(), sv:sl * 100 * p() }] }))));
const P: any = Object.fromEntries(flowLab.entries!.find((r: any) => r.id === 'FL904').params.filter((q: any) => q.default !== undefined).map((q: any) => [q.key, q.default]));
const days = (list = rows, n = N, more: any = {}): any => ({ rows:flowRows(list as any, n, d => at(d) < n ? at(d) : -1), close:close.slice(0, n), high:high.slice(0, n), low:low.slice(0, n), volume:volume.slice(0, n), classification:{ YP:'Retail-heavy' }, ...more }), run = (p: any = {}, c: any = days()): any => trappedBuyers(c, { ...P, ...p });
/** day t the slow way: lot by lot, every sale taken off every lot */
function plain(t: number, W: number, keep: (r: Row) => boolean): { paid: number[]; lost: number[]; by: Map<string, number> } {
  const held = new Map<string, { p: number; q: number }[]>(); for (let d = t - W + 1; d <= t; d++) { const net = new Map<string, [number, number, number]>(); for (const r of rows) if (at(r.d) === d && keep(r)) { const x = net.get(`${r.b}|${r.i}`) ?? [0, 0, 0]; net.set(`${r.b}|${r.i}`, [x[0] + r.bv, x[1] + r.bl, x[2] + r.sl]) }
    for (const [who, [bv, bl, sl]] of net) { const L = held.get(who) ?? [], q = (bl - sl) * 100; if (q > 0) L.push({ p:bv / (bl * 100), q }); else { const has = L.reduce((s, x) => s + x.q, 0), left = has > 0 ? Math.max(0, has + q) / has : 0; L.forEach(x => { x.q *= left }) } held.set(who, L.filter(x => x.q > 1e-6)) } }
  const paid = [0, 0], lost = [0, 0], by = new Map<string, number>(); for (const [who, L] of held) { const [b, i] = who.split('|'), k = i === 'Foreign' ? 0 : 1; for (const { p, q } of L) { paid[k] += p * q; if (p > close[t]) { lost[k] += p * q; by.set(b, (by.get(b) ?? 0) + p * q) } } } return { paid, lost, by };
}
const REG = (r: Row) => r.m === 'Regular', DAYS = [60, 61, 99, 150, 211, 260, 299], near = (a: number, b: number, what: string) => expect(Math.abs(a - b), `${what}: ${a} ${b}`).toBeLessThan(1e-6 * Math.max(1, Math.abs(b)));

describe('Trapped Buyers', () => {
  it('begins with 60 days, every broker, the regular board, and is a share of the rupiah paid for what is still held', () => {
    expect([P.days, P.limit, P.scope, P.boards, P.investors, P.show]).toEqual([60, 90, 'all', ['Regular'], ['Foreign', 'Domestic'], 'all']); let hi = 0, lo = 0, sold = 0; const def: any = flowLab.def!(flowLab.entries!.find((r: any) => r.id === 'FL904'), { reg:{}, inputs:[], note:() => 'why' });
    for (const [q, W, keep] of [[{}, 60, REG], [{ days:20 }, 20, REG], [{ boards:['Regular', 'Nego'] }, 60, () => true], [{ investors:['Foreign'] }, 60, (r: Row) => REG(r) && r.i === 'Foreign'], [{ scope:'selected', brokers:['YP', 'AK'] }, 60, (r: Row) => REG(r) && ['YP', 'AK'].includes(r.b)], [{ scope:'selected', brokers:['@retail:FD'] }, 60, (r: Row) => REG(r) && r.b === 'YP']] as [any, number, (r: Row) => boolean][]) {
      const o = run(q); for (const t of DAYS) { const x = plain(t, W, keep), all = x.paid[0] + x.paid[1], lost = x.lost[0] + x.lost[1], what = `${JSON.stringify(q)} ${day(t)}`; if (!all) { sold++; expect([o.pct[t], o.held[t], o.trap[t]], what).toEqual([null, 0, null]); expect(def.note(t, o, { ...P, ...q })).toBe('Nothing left of what they bought in 60 days'); continue } near(o.pct[t], 100 * lost / all, what); near(o.held[t], all, what); near(o.lost[t], lost, what); if (x.paid[0]) near(o.pct_f[t], 100 * x.lost[0] / x.paid[0], `${what} foreign`); else expect(o.pct_f[t]).toBeNull(); if (x.paid[1]) near(o.pct_d[t], 100 * x.lost[1] / x.paid[1], `${what} domestic`); else expect(o.pct_d[t]).toBeNull();
        const top = [...x.by].sort((a, b) => b[1] - a[1]).slice(0, 3); expect(o._who(t).map((y: any) => y[0]), what).toEqual(top.map(y => y[0])) } }
    const o = run(); o.pct.forEach((v: number | null, t: number) => { if (v === null) return; expect([o.trap[t], o.tone[t], o.up[t], o.lo[t]]).toEqual([v - 50, v >= 90 ? 3 : v > 50 ? 2 : v <= 10 ? 1 : 0, 40, -40]); hi += +(v >= 90); lo += +(v <= 10) }); expect(Math.min(hi, lo)).toBeGreaterThan(3); expect(sold).toBeGreaterThan(0);
  }, 60_000);
  it('a day is known once the days it looks back over are, and reads none after it', () => {
    const o = run(), cut = run({}, days(rows, 200)); expect(o.pct.findIndex((x: any) => x !== null)).toBe(59); for (const k of ['pct', 'pct_f', 'pct_d', 'held', 'tone']) expect(cut[k], k).toEqual(o[k].slice(0, 200));
    const gap = run({}, days(rows.filter(r => r.d !== day(150)))); expect(gap.pct.slice(150, 210).every((x: any) => x === null)).toBe(true); expect(gap.pct[149]).toBe(o.pct[149]); expect(gap.pct[210]).not.toBeNull();
  });
  it('a split whose lots the file keeps as they were traded does not read as everybody at a loss', () => {
    const o = run(), split = run({}, days(rows.map(r => at(r.d) < 200 ? { ...r, bl:r.bl / 5, sl:r.sl / 5 } : r))), merged = run({}, days(rows.map(r => at(r.d) < 200 ? { ...r, bl:r.bl * 10, sl:r.sl * 10 } : r))); let off = 0, n = 0;
    for (const x of [split, merged]) o.pct.forEach((v: number | null, t: number) => { if (v === null) return; n++; off += Math.abs(v - x.pct[t]) }); expect(off / n).toBeLessThan(1.5);
    const list = rows.map(r => at(r.d) < 200 ? { ...r, bl:r.bl / 5, sl:r.sl / 5 } : r), cut = run({}, days(list, 190)); expect(cut.pct).toEqual(run({}, days(list)).pct.slice(0, 190));      // and reads no later day for it
  });
  it('draws the bars with their two limits, or foreign against domestic as lines, and says what is held, at what price and by whom', () => {
    const def: any = flowLab.def!(flowLab.entries!.find((r: any) => r.id === 'FL904'), { reg:{}, inputs:[], note:() => 'why' }), drawn = (p: any) => def.outsOf({ ...P, ...p }).filter((x: any) => x.r !== 'state').map((x: any) => x.k); expect([drawn({}), drawn({ show:'split' })]).toEqual([['trap', 'up', 'lo'], ['foreign', 'domestic']]);
    expect(def.keys(P).map((x: any) => x[2])).toEqual(['Hampir semua rugi (≥ 90%)', 'Lebih banyak yang rugi', 'Lebih banyak yang untung', 'Hampir semua untung']); expect(def.keys({ ...P, show:'split' }).map((x: any) => x[2])).toEqual(['Pembeli asing', 'Pembeli domestik']); expect([def.format(-50), def.format(0), def.format(45.4), def.title(P)]).toEqual(['0%', '50%', '95%', 'Trapped Buyers (% of 60 days of buying at a loss)']);
    const week: any = flowLab.def!(flowLab.entries!.find((r: any) => r.id === 'FL904'), { reg:{}, inputs:[], note:() => 'why' }, 'weeks'); expect(week.title(P)).toBe('Trapped Buyers (% of 60 weeks of buying at a loss)');
    const o = run(), t = 150, text = def.note(t, o, P).replace(/<[^>]*>/g, ''); expect(text).toMatch(/^\d+% at a loss · Rp [\d.]+[TBM] of the Rp [\d.]+[TBM] still held · average paid [\d,]+ · most: [A-Z]{2} Rp/); expect(def.note(t, o, { ...P, show:'split' }).replace(/<[^>]*>/g, '')).toMatch(/^Foreign \d+% · Domestic \d+% · /); expect(def.note(5, o, P)).toBe('why'); expect(flowLab.line!('FL904')).toContain('nyangkut');
  });
  it('an alert reads the same: nearly all at a loss or in profit, and the part itself, by foreign and domestic buyers where both are read', () => {
    const o = run(), v = (k: string, p: any = {}) => ALERT_OUTPUTS.FL904.find(x => x.k === k)!.from(o, { ...P, ...p }); expect(v('most_lost')).toEqual(o.pct.map((x: any) => x === null ? null : +(x >= 90))); expect(v('most_won')).toEqual(o.pct.map((x: any) => x === null ? null : +(x <= 10))); expect([v('lost_pct'), v('lost_f'), v('lost_d')]).toEqual([o.pct, o.pct_f, o.pct_d]);
    const A = derivHooks.alerts!, k = (p: any) => A.outputs('FL904', A.params('FL904', p)).map(x => x.k); expect([k({}), k({ investors:['Foreign'] })]).toEqual([['most_lost', 'most_won', 'lost_pct', 'lost_f', 'lost_d'], ['most_lost', 'most_won', 'lost_pct']]); expect(ALERT_OUTPUTS.FL904.every(x => x.day)).toBe(true);
  });
  it('says one thing on a phone, in 13 letters at the most (KS-01, ERRORS M1835)', () => {
    const def: any = flowLab.def!(flowLab.entries!.find((r: any) => r.id === 'FL904'), { reg:{}, inputs:[], note:() => '' }), was = (globalThis as any).document, seen = new Set<string>(); (globalThis as any).document = { documentElement:{ classList:{ contains:(x: string) => x === 'ind-narrow' } } };
    try { for (const p of [{}, { show:'split' }, { scope:'selected', brokers:['YP'], days:5 }]) { const o = run(p); close.forEach((_, t) => { const w = def.note(t, o, { ...P, ...p }); if (w) seen.add(w.replace(/<[^>]*>/g, '')) }) } } finally { (globalThis as any).document = was }
    expect([...seen].filter(t => t.length > 13)).toEqual([]); for (const w of [/^\d+% losing$/, /^F \d+ · D \d+$/, /^Nothing held$/]) expect([...seen].some(t => w.test(t)), String(w)).toBe(true);
  });
  it('its line is told as the percent it is, and is counted again with the price only where the newest candle has broker rows (ERRORS M1965, M1970)', () => {
    const def: any = flowLab.def!(flowLab.entries!.find((r: any) => r.id === 'FL904'), { reg:{}, inputs:[], note:() => '' }), o = run({}), t = close.length - 1; expect(def.words({}, o.trap[t])).toBe(`${Math.round(o.pct[t]!)}%`);
    expect([def.followsPrice(o), def.followsPrice({ held:[1, null] }), def.followsPrice({ held:[null, 0] }), def.followsPrice(undefined)]).toEqual([true, false, true, false]);
    /* why none is missed: with no rows on the newest day, its price moves nothing before it, and that day has no figure */
    const c: any = days(rows.filter(r => at(r.d) < t)), a = run({}, c), b = run({}, { ...c, close:close.map((x, i) => i === t ? x! * 1.05 : x) }); expect(b.pct).toEqual(a.pct); expect(a.held.at(-1)).toBe(null);
  });
});
