/* EXEC-EXHAUSTION (DV20): every sign against a plain computation written another way, what cannot be told, the marks, what an alert reads, and what the pane says */
import { describe, expect, it } from 'vitest';
import { DEFAULTS, F } from '../../src/calc/indicators';
import '../../src/app/lab/deriv/formulas';
import { ALERT_OUTPUTS } from '../../src/app/lab/deriv/alertOutputs';
import { lacking, lookOf, said } from '../../src/app/lab/deriv/look';
import REG from '../../src/app/lab/deriv/registry.json';

type Col = (number | null)[];
const N = 900, rnd = (() => { let s = 23; return () => (s = s * 16807 % 2147483647) / 2147483647 })(), g = () => Math.sqrt(-2 * Math.log(rnd() || 1e-9)) * Math.cos(6.2832 * rnd()), line = (f: (i: number) => number | null): Col => Array.from({ length:N }, (_, i) => f(i));
const C: number[] = []; let px = 100; for (let i = 0; i < N; i++) { px *= Math.exp(g() * .006 + Math.sin(i / 25) * .004); C.push(px) }
const H = C.map(c => c * (1 + rnd() * .004)), L = C.map(c => c * (1 - rnd() * .004)), FU = C.map((c, i) => (i ? Math.log(c / C[i - 1]) * 3e8 : 0) + g() * 1.2e6);
const D: any = { c:C.map(c => c * 1.0002), fu:FU, f:FU, oi:line(i => 1e6 * (1 + Math.sin(i / 25 + 1) * .06 + g() * .004)), ls:line(i => 1.5 + Math.sin(i / 30) * .4 + g() * .08), fr:line(i => i % 5 ? 1e-4 : 1e-4 * (1 + g())), sh:line(() => rnd() < .6 ? 0 : 50 * Math.exp(g())), lo:line(() => rnd() < .6 ? 0 : 50 * Math.exp(g())), step:3600 };
const B: any = { C, H, L, D }, P = DEFAULTS.dv_exhaustion as any, run = (p: any = {}, d: any = D, b: any = B): Record<string, Col> => (F as any).dv_exhaustion({ ...b, D:d }, p), row = (REG as any[]).find(r => r.key === 'dv_exhaustion');
/** the value below which `q` % of the last `n` up to i lie, the slow way; null: fewer than n */
const edge = (v: Col, i: number, q: number, n = 300): number | null => { const w = v.slice(0, i + 1).filter(x => x !== null).slice(-n) as number[]; if (w.length < n) return null; w.sort((a, b) => a - b); const f = (n - 1) * q / 100, k = Math.floor(f); return w[k] + ((w[k + 1] ?? w[k]) - w[k]) * (f - k) };
const back = (i: number, m: number) => Array.from({ length:Math.min(m, i + 1) }, (_, k) => i - k);

/** the five signs of side s on candle i, by their definitions */
function plain(s: 1 | -1, i: number, d: any = D) {
  const z = (j: number) => { const w = C.slice(j - 49, j + 1), m = w.reduce((a, x) => a + x, 0) / 50; return (C[j] - m) / Math.sqrt(w.reduce((a, x) => a + (x - m) ** 2, 0) / 50) }, sum5 = (j: number) => d.fu.slice(j - 4, j + 1).reduce((a: number, x: number) => a + x, 0);
  const near = back(i, 5).some(j => j >= 49 && s * z(j) >= 2), win = back(i, 20), top = win.reduce((a, j) => s > 0 ? H[j] > H[a] ? j : a : L[j] < L[a] ? j : a), best = Math.max(0, ...win.filter(j => j >= 4).map(j => s * sum5(j)));
  const flow = (j: number) => { const w = back(j - 1, 300), ret = (k: number) => d.c[k] / d.c[k - 1] - 1; let xy = 0, xx = 0; for (const k of w) { xy += d.fu[k] * ret(k); xx += d.fu[k] ** 2 } const usual = xy / xx * d.fu[j]; return s * d.fu[j] > 0 && Math.abs(d.fu[j]) > edge(d.fu.map((x: number) => Math.abs(x)), j - 1, 90)! && ret(j) / usual < .5 };
  const oi = d.oi.map((x: number, j: number) => j < 10 ? null : x / d.oi[j - 10] - 1), forced = (s > 0 ? d.sh : d.lo).map((x: number, j: number) => x * d.c[j]), beyond = (v: Col, j: number) => s > 0 ? v[j]! > edge(v, j, 95)! : v[j]! < edge(v, j, 5)!;
  return { near, signs:[i - top < 5 && best > 0 && s * sum5(i) <= best / 2, back(i, 5).some(flow), s * (C[i] - C[i - 10]) > 0 && oi[i] < 0 && oi[i] < edge(oi, i, 20)!, back(i, 5).some(j => forced[j] > 0 && forced[j] > edge(forced, j, 97)!), back(i, 5).some(j => beyond(d.fr, j) || beyond(d.ls.map((x: number) => x / (1 + x)), j))] };
}

describe('the signs', () => {
  const o = run();
  it('are the five of a plain count, on both sides, and nothing is counted while the price is near its average', () => {
    const met = [0, 0, 0, 0, 0]; let far = 0;
    for (let i = 330; i < N; i += 1) for (const s of [1, -1] as const) { const w = plain(s, i), bits = (s > 0 ? o.signs_b : o.signs_s)[i]!, n = w.signs.filter(Boolean).length;
      if (w.signs.some((x, k) => x !== !!(bits >> k & 1))) throw new Error(`side ${s} candle ${i}: ${w.signs} against ${bits.toString(2)}`);
      expect(Math.abs((s > 0 ? o.buy : o.sell)[i]!), `candle ${i}`).toBe(w.near ? n : 0); far += +w.near; w.signs.forEach((x, k) => met[k] += +x) }
    expect(far).toBeGreaterThan(80); expect(Math.min(...met), `each sign was met: ${met}`).toBeGreaterThan(2);
  }, 30_000);
  it('read a candle and the ones before it only', () => {
    for (const cut of [400, 555, 700]) { const s = (v: any) => v.slice(0, cut), d = Object.fromEntries(Object.entries(D).map(([k, v]: any) => [k, v?.slice ? s(v) : v])), part = run({ show:'Signs' }, d, { C:s(C), H:s(H), L:s(L) }), whole = run({ show:'Signs' }); for (const k of Object.keys(whole)) expect(part[k], k).toEqual(whole[k].slice(0, cut)) }
  });
  it('do not change with the size of the price or of the flow', () => {
    for (const k of [1e-7, 1e5]) { const x = (v: number[]) => v.map(y => y * k), d = { ...D, c:x(D.c), fu:x(D.fu), oi:D.oi.map((y: number) => y / k), sh:D.sh.map((y: number) => y / k), lo:D.lo.map((y: number) => y / k) }, y = run({}, d, { C:x(C), H:x(H), L:x(L) }); expect([y.buy, y.sell, y.miss]).toEqual([o.buy, o.sell, o.miss]) }
  });
  it('are switched off one by one: the rest stay as they are, and a sign that is off is neither counted, nor missed, nor drawn', () => {
    ['on_fade', 'on_held', 'on_close', 'on_liq', 'on_crowd'].forEach((k, bit) => { const x = run({ [k]:false, show:'Signs' }), left = (v: Col) => v.map(b => b === null ? null : b & ~(1 << bit)); expect([x.signs_b, x.signs_s]).toEqual([left(o.signs_b), left(o.signs_s)]); expect(x.miss.every(m => !((m ?? 0) >> bit & 1))).toBe(true); expect(x[`r${bit}`].every(v => v === null) && x[`c${bit}`].every(v => v === null)).toBe(true) });
    const none = run({ on_fade:false, on_held:false, on_close:false, on_liq:false, on_crowd:false }); expect(none.buy.every(v => !v) && none.sell.every(v => !v)).toBe(true);
  });
  it('move with every setting, and its limits move only its own sign', () => {
    const own: Record<string, [any, number]> = { fade_left:[20, 0], held_pct:[70, 1], held_moved:[90, 1], close_pct:[60, 2], liq_pct:[80, 3], crowd_pct:[75, 4] }, bits = (x: any) => [...x.signs_b, ...x.signs_s];
    for (const [k, [v, bit]] of Object.entries(own)) { const x = bits(run({ [k]:v })), was = bits(o); expect(x.some((b, i) => b !== was[i]), k).toBe(true); expect(x.every((b, i) => b === null || (b ^ was[i]) === 0 || (b ^ was[i]) === 1 << bit), `${k} moves its own sign alone`).toBe(true) }
    for (const [k, v] of Object.entries({ mark:2, avg_len:20, far_sd:1, roll:1, trend:40, seen:1, usual_len:100 })) { const x = run({ [k]:v }); expect(['buy', 'sell', 'big_b', 'big_s'].some(q => x[q].some((y, i) => y !== o[q][i])), k).toBe(true) }
    for (const q of row.params) expect(P[q.k] === q.def || q.k === 'legend', `${q.k}: one first value`).toBe(true);
  });
});

describe('what cannot be told', () => {
  it('is not "no": a sign without its reading or without enough candles is named, and the others are counted', () => {
    const hole = 700, gone = (v: Col) => v.map((x, i) => i >= hole - 40 ? null : x), o = run(), x = run({}, { ...D, oi:gone(D.oi) });
    for (let i = hole; i < N; i++) { expect(x.signs_b[i]).toBe(o.signs_b[i]! & ~4); expect(x.miss[i]).toBe(4) }
    expect(o.miss.slice(320).every(m => m === 0)).toBe(true); expect(o.miss.slice(60, 290).some(m => m! & 8), 'liquidations before 300 candles').toBe(true);
  });
  it('is said, and an alert neither rings nor takes it for no', () => {
    const o = run({}, { ...D, oi:D.oi.map(() => null) }), i = o.far.findIndex((f, k) => k > 330 && f === 1 && o.buy[k]! < 3), A = Object.fromEntries(ALERT_OUTPUTS.dv_exhaustion.map(x => [x.k, x.from(o, P)]));
    expect(i).toBeGreaterThan(0); expect(said('dv_exhaustion', i, o, P, N - 1, 'ready', false)).toContain('not known here: open interest'); expect([A.is_buy[i], A.mark_b[i], A.buy[i], A.is_sell[i], A.sell[i]]).toEqual([null, null, null, 0, 0]);
  });
  it('before the contract and before the average there is nothing at all', () => {
    const o = run({}, Object.fromEntries(Object.entries(D).map(([k, v]: any) => [k, v?.map ? v.map((x: any, i: number) => i < 500 ? null : x) : v]))); expect(o.far.findIndex(x => x !== null)).toBe(500); expect(run().far.findIndex(x => x !== null)).toBe(49);
    expect(Object.values((F as any).dv_exhaustion({ C, H, L }, {})).every((v: any) => v.every((x: any) => x === null))).toBe(true); expect(run({}, { ...D }, { C:C.map(() => 5), H:C.map(() => 5), L:C.map(() => 5) }).far.every(x => !x)).toBe(true);      // a price that stands still is not far
  });
});

describe('too few signs that can be told (a week or a month chart, a young coin; ERRORS M1819)', () => {
  const cut = 108, s = (v: any) => v?.slice?.(0, cut) ?? v, d = Object.fromEntries(Object.entries(D).map(([k, v]) => [k, s(v)])), b = { C:s(C), H:s(H), L:s(L) }, week = (p: any = {}) => run(p, d, b), A = (p: any) => { const o = week(p); return Object.fromEntries(ALERT_OUTPUTS.dv_exhaustion.map(x => [x.k, x.from(o, { ...P, ...p })])) };
  it('is no number, on no side, near the average or far from it: never a 0 that reads as "none"', () => {
    const o = week(); for (const k of ['buy', 'sell', 'big_b', 'big_s', 'dot']) expect(o[k].every(v => v === null), k).toBe(true); expect(o.miss.slice(60).every(m => m! & 0b11110)).toBe(true); expect(o.far.slice(49).every(f => f !== null)).toBe(true);
    for (const v of Object.values(A({}))) expect(v.every(x => x === null)).toBe(true);
  });
  it('is a number again where the signs asked for can be told: a mark of one, or a shorter "usual"', () => {
    expect(week({ mark:1 }).buy.slice(60).every(v => v !== null)).toBe(true); expect(week({ usual_len:30 }).buy.slice(90).every(v => v !== null)).toBe(true); expect(week({ on_held:false, on_close:false, on_liq:false, on_crowd:false }).buy.slice(60).every(v => v !== null)).toBe(true);
  });
  it('is said on the candle, and the Signs view leaves those rows empty instead of drawing "not there"', () => {
    const o = week({ show:'Signs' }), i = 100, words = (p: any) => said('dv_exhaustion', i, week(p), { ...P, ...p }, cut - 1, 'ready', false, lacking('dv_exhaustion', i, week(p), { ...P, ...p })).replace(/<[^>]*>/g, '');
    for (const p of [{}, { show:'Signs' }]) expect(words(p)).toBe('Too little data before this candle: 1 of 5 signs can be told · not known here: flow held back, open interest, liquidations, funding and accounts');
    expect([0, 1, 2, 3, 4].map(k => o[`r${k}`].slice(60).filter(v => v !== null).length > 0)).toEqual([true, false, false, false, false]);
  });
  it('an alert on a mark of more signs than are switched on has nothing to read, so it is refused when it is made', () => {
    const p = { mark:3, on_held:false, on_close:false, on_liq:false }, o = run(p), x = Object.fromEntries(ALERT_OUTPUTS.dv_exhaustion.map(q => [q.k, q.from(o, { ...P, ...p })])); for (const k of ['mark_b', 'mark_s', 'is_buy', 'is_sell']) expect(x[k].every(v => v === null), k).toBe(true); expect(x.buy.some(v => v === 2)).toBe(true);
  });
});

describe('the marks and the alerts', () => {
  const o = run({ mark:2 }), A = Object.fromEntries(ALERT_OUTPUTS.dv_exhaustion.map(x => [x.k, x.from(o, { ...P, mark:2 })]));
  it('one for each time a side comes to the limit, again only after more than five candles under it', () => {
    for (const [k, s] of [['buy', -1], ['sell', 1]] as const) { let last = -Infinity, n = 0; o[k].forEach((v, i) => { const big = v !== null && Math.abs(v) >= 2, first = big && i - last > 5; if (big) last = i; n += +first; if (first) expect(o.dot[i]).toBe(s * Math.abs(v!)); else if (big) expect((o.dot[i] ?? 0) * s <= 0).toBe(true) }); expect(n, k).toBeGreaterThan(2) }
    expect(o.dotted.map((x, i) => x === 1 === (o.dot[i] !== null)).every(Boolean)).toBe(true);
  });
  it('an alert begins on the candle of the dot, holds with the signs, and counts them above zero on both sides, whether the dots are drawn or not', () => {
    o.buy.forEach((v, i) => { if (v === null || o.miss[i]) return; expect([A.is_buy[i], A.mark_b[i], A.buy[i], A.is_sell[i], A.sell[i], A.mark_s[i]]).toEqual([+(v >= 2), +((o.dot[i] ?? 0) < 0), v, +(o.sell[i]! <= -2), -o.sell[i]! || 0, +((o.dot[i] ?? 0) > 0)]) });
    expect(run({ mark:2, marks:false })).toEqual(o); expect(run({ mark:2, show:'Signs' }).dot).toEqual(o.dot);
  });
});

describe('the pane', () => {
  const def: any = lookOf(row, { inputs:row.params.map((q: any) => ({ key:q.k })) }, 'BTC', '1h'), drawn = (p: any) => def.outsOf({ ...P, ...p }).filter((x: any) => x.r !== 'state').map((x: any) => x.k);
  it('draws the number of signs or a row for each, with the dots on the price unless they are put away', () => {
    expect([drawn({}), drawn({ marks:false }), drawn({ show:'Signs' })]).toEqual([['buy', 'sell', 'up', 'lo', 'dot'], ['buy', 'sell', 'up', 'lo'], ['r0', 'r1', 'r2', 'r3', 'r4', 'dot']]);
    const o = run({ show:'Signs' }), five = [0, 1, 2, 3, 4]; for (let i = 330; i < N; i++) for (const k of five) { const c = o[`c${k}`][i]!, b = o.signs_b[i]! >> k & 1, s = o.signs_s[i]! >> k & 1, far = o.far[i]!; expect(o[`r${k}`][i]).toBeCloseTo(4 - k + .9, 9); expect(c === 4).toBe(!b && !s); if (far > 0 && b) expect(c).toBe(1); if (far < 0 && s) expect(c).toBe(3); if (!far && c !== 4) expect([0, 2]).toContain(c) }
    for (const k of five) { const r = row.outs.find((x: any) => x.k === `r${k}`); expect([r.base, r.palette.length]).toEqual([4 - k + .1, 5]) } expect(row.outs.find((x: any) => x.k === 'r0').axisNames).toHaveLength(5);
  });
  it('says how many signs and which, of those that are counted', () => {
    const o: any = { buy:[3], sell:[0], far:[1], signs_b:[0b01101], signs_s:[0b10000], miss:[0] }, say = (x: any, p: any = {}) => said('dv_exhaustion', 0, { ...o, ...x }, { ...P, ...p }, 1, 'ready', false).replace(/<[^>]*>/g, '');
    expect([say({}), say({}, { on_crowd:false }), say({ buy:[0], sell:[-1], far:[-1] }), say({ far:[0] }), say({ signs_b:[0] }), say({ signs_b:[0], miss:[0b11000] })]).toEqual(['Buyer exhaustion 3 of 5 · HAKA fading, short covering, shorts liquidated', 'Buyer exhaustion 3 of 4 · HAKA fading, short covering, shorts liquidated', 'Seller exhaustion 1 of 5 · shorts crowded',
      'Price is near its average', 'Price is far above its average, no sign yet', 'Price is far above its average, no sign yet · not known here: liquidations, funding and accounts']);
    expect([def.title(P), def.title({ ...P, show:'Signs' }), def.words(P, -3), def.axisFmt(P, -5), def.axisFmt(P, 2.5), def.axisFmt(P, 6), def.axisFmt({ ...P, show:'Signs' }, 3)]).toEqual(['Exhaustion (number of signs, Binance)', 'Exhaustion (signs, Binance)', '3 of 5', '5', '', '', '']);
    const asks = (k: string, p: any) => def.inputs.find((q: any) => q.key === k).when(p); expect([asks('liq_pct', P), asks('liq_pct', { ...P, on_liq:false }), asks('held_moved', { ...P, on_held:false })]).toEqual([true, false, false]);
    expect(def.keys({ ...P, mark:2 }).map((x: any) => x[2])).toEqual(['Pembeli mulai habis, 2 tanda atau lebih', 'Kurang dari itu', 'Penjual mulai habis, 2 tanda atau lebih', 'Kurang dari itu']); expect(def.scaleOf({ o:{ k:'buy' }, kind:'hist' }, { minValue:0, maxValue:1 })).toEqual({ minValue:-5, maxValue:5 });
  });
});
