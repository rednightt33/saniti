/* EXEC-BREAKOUT-ABSORB (DV21): the breakouts, their five supports, how they end, the retest and the crowded funding, each against a plain count written another way; that nothing reads a later candle;
   what is drawn on the price and what the pane says */
import { describe, expect, it } from 'vitest';
import { swingsV2 } from '../../src/calc/edgeIndicators';
import { DEFAULTS, F } from '../../src/calc/indicators';
import '../../src/calc/edgeIndicators';
import '../../src/app/lab/deriv/formulas';
import { breakout } from '../../src/app/lab/deriv/breakout';
import { ALERT_OUTPUTS } from '../../src/app/lab/deriv/alertOutputs';
import { levels, priceText } from '../../src/app/lab/deriv/levels';
import { lacking, said } from '../../src/app/lab/deriv/look';
import { derivHooks } from '../../src/app/derivHooks';
import '../../src/app/lab/deriv/index';
import REG from '../../src/app/lab/deriv/registry.json';

type Col = (number | null)[];
const N = 1100, rnd = (() => { let s = 77; return () => (s = s * 16807 % 2147483647) / 2147483647 })(), g = () => Math.sqrt(-2 * Math.log(rnd() || 1e-9)) * Math.cos(6.2832 * rnd()), line = (f: (i: number) => number | null): Col => Array.from({ length:N }, (_, i) => f(i));
const C: number[] = []; let px = 100; for (let i = 0; i < N; i++) { px *= Math.exp(g() * .007 + Math.sin(i / 23) * .0035); C.push(px) }
const H = C.map(c => c * (1 + rnd() * .005)), L = C.map(c => c * (1 - rnd() * .005)), move = (i: number) => i ? Math.log(C[i] / C[i - 1]) : 0;
const D: any = { c:C.slice(), fu:line(i => move(i) * 3e8 + g() * 1.5e6), fv:line(i => 2e7 * Math.exp(Math.abs(move(i)) * 60 + g() * .4)), su:line(i => move(i) * 9e7 + g() * 6e5), sv:line(() => 9e6), oi:line(i => 1e6 * (1 + Math.sin(i / 25) * .06 + g() * .004)), fr:line(i => i % 3 ? 1e-4 : 1e-4 + g() * 1e-4), step:3600 };
D.f = D.fu; D.s = D.su; const P = DEFAULTS.dv_breakout as any, run = (p: any = {}, d: any = D, b: any = { C, H, L }): Record<string, Col> => (F as any).dv_breakout({ ...b, D:d }, p), both = ['V1 Range', 'V2 Structure'] as const, row = (REG as any[]).find(r => r.key === 'dv_breakout');
/** the value below which `q` % of the last 300 up to i lie, the slow way */
const edge = (v: Col, i: number, q: number, n = 300): number | null => { const w = v.slice(0, i + 1).filter(x => x !== null).slice(-n) as number[]; if (w.length < n) return null; w.sort((a, b) => a - b); const f = (n - 1) * q / 100, k = Math.floor(f); return w[k] + ((w[k + 1] ?? w[k]) - w[k]) * (f - k) };
const atr = (i: number) => Array.from({ length:14 }, (_, k) => i - k).reduce((a, j) => a + Math.max(H[j] - L[j], Math.abs(H[j] - C[j - 1]), Math.abs(L[j] - C[j - 1])), 0) / 14, begins = (o: Record<string, Col>) => o.dot.flatMap((x, i) => x === null ? [] : [i]);

describe('where a breakout is', () => {
  it('V1: a close beyond the high or low of the 20 candles before; the next one to that side waits for 5 candles without a close beyond, or for this one to fail', () => {
    const o = run({ level_by:'V1 Range' }), want: [number, number, number][] = []; let now: any = null; const last: any = { 1:-99, [-1]:-99 };
    for (let i = 20; i < N; i++) { const hi = Math.max(...H.slice(i - 20, i)), lo = Math.min(...L.slice(i - 20, i)), s = C[i] > hi ? 1 : C[i] < lo ? -1 : 0; if (s && now?.s !== s && i - last[s] > 5) { now = { i, s, at:s > 0 ? hi : lo }; want.push([i, s, now.at]) } if (s) last[s] = i; if (now) { if (now.s * (C[i] - now.at) < 0) { last[now.s] = -99; now = null } else if (i - now.i >= 5) now = null } }
    expect(begins(o).map(i => [i, o.side[i], o.level[i]])).toEqual(want); expect(want.length).toBeGreaterThan(30); expect(o.hi[N - 1]).toBe(Math.max(...H.slice(-20))); expect(o.low[N - 1]).toBe(Math.min(...L.slice(-20)));
    for (const i of begins(o)) expect((o.side[i]! > 0 ? H : L)[o.origin[i]!]).toBe(o.level[i]);
  });
  it('V2: the breaks of EDGE Price Structure V2 with its own settings, at its level, from the candle of the swing; a broken level is no next one', () => {
    for (const p of [{}, { smi_threshold:35, smi_k_length:10 }, { one_signal_per_level:false }]) {
      const o = run(p), s = (F as any).alpha_price_structure_v2({ O:C, H, L, C, V:C }, { ...p }), want = C.flatMap((_, i) => s.break_high[i] === 1 ? [[i, 1, s.swing_high[i - 1]]] : s.break_low[i] === 1 ? [[i, -1, s.swing_low[i - 1]]] : []); expect(begins(o).map(i => [i, o.side[i], o.level[i]]), JSON.stringify(p)).toEqual(want); expect(want.length).toBeGreaterThan(5);
      const made = new Set(swingsV2({ H, L, C } as any, { ...p }).swings.map(x => `${x.high} ${x.i}`));
      for (const i of begins(o)) { expect((o.side[i]! > 0 ? H : L)[o.origin[i]!]).toBe(o.level[i]); expect(made.has(`${o.side[i]! > 0} ${o.origin[i]}`), `the swing's own candle, not a later one of that price (ERRORS M1987): ${i}`).toBe(true); if (!('one_signal_per_level' in p) && s.confirmed_high[i] !== 1 && s.confirmed_low[i] !== 1) expect((o.side[i]! > 0 ? o.hi : o.low)[i]).toBeNull() }
    }
  });
  it('reads a candle and the ones before it only', () => {
    const cut = 700, s = (v: any) => v?.slice?.(0, cut) ?? v, d = Object.fromEntries(Object.entries(D).map(([k, v]) => [k, s(v)]));
    for (const level_by of both) for (const show of ['Score', 'Signs']) { const p = { level_by, show }, whole = run(p), part = run(p, d, { C:s(C), H:s(H), L:s(L) }); for (const k of Object.keys(whole)) expect(part[k], `${level_by} ${show} ${k}`).toEqual(whole[k].slice(0, cut)) }
  });
  it('UD1107: a candle without a breakout is empty, or says by thin bars which supports it has, by itself alone, and nothing else moves', () => {
    for (const level_by of both) { const was = run({ level_by, show:'Signs' }), o = run({ level_by, show:'Signs', quiet:'Thin bars' }), first = o.bar.findIndex(x => x !== null), seen = [0, 0, 0, 0, 0]; let quiet = 0, known = 0;
      const pct = (v: Col, i: number, q: number) => { const e = edge(v, i, q); return e === null || v[i] === null ? null : e }, oi = D.oi.map((x: number, k: number) => k ? x / D.oi[k - 1] - 1 : null);
      const side = (v: Col, i: number, q: number) => pct(v, i, q) === null ? null : v[i]! > edge(v, i, q)! ? 1 : v[i]! < edge(v, i, 100 - q)! ? -1 : 0, large = (v: Col, i: number, q: number) => pct(v, i, q) === null ? null : v[i]! > edge(v, i, q)! ? Math.sign(C[i] - C[i - 1]) : 0;
      for (const k of Object.keys(was)) if (!/^[rc][0-4]$/.test(k)) expect(o[k], k).toEqual(was[k]);
      for (let i = 0; i < C.length; i++) { if (was.side[i] !== null || i < first) { for (let k = 0; k < 5; k++) expect([o[`r${k}`][i], o[`c${k}`][i]], `${level_by} ${i} ${k}`).toEqual([was[`r${k}`][i], was[`c${k}`][i]]); continue } if (i < 331) continue; quiet++;
        [side(D.fu, i, 80), large(D.fv, i, 80), 0, large(oi, i, 70), side(D.su, i, 70)].forEach((w, k) => { if (w === null) return; known++; if (w) seen[k]++; expect([o[`r${k}`][i], o[`c${k}`][i]], `${level_by} candle ${i}, row ${k}`).toEqual([4 - k + .34, w > 0 ? 3 : w < 0 ? 1 : 4]) }) }
      expect(quiet).toBeGreaterThan(100); expect(seen.filter((n, k) => k !== 2 && n > 5)).toHaveLength(4); expect(known).toBeGreaterThan(4 * quiet); expect(run({ level_by, quiet:'Thin bars' })).toEqual(run({ level_by })) }
  });
  it('every setting that is no drawing changes it, and without a contract there is nothing', () => {
    const was = (p: any) => JSON.stringify(run({ level_by:p.level_by ?? 'V2 Structure', show:'Signs' }));
    for (const q of row.params) { if (['legend', 'mark_style', 'level', 'next'].includes(q.k)) continue; const at = q.k === 'len' ? { level_by:'V1 Range' } : {}, v = q.type === 'boolean' ? !q.def : q.type === 'enum' ? q.opts.find((x: any) => x !== (q.k === 'show' ? 'Signs' : q.def)) : q.k === 'mark' ? 5 : q.k === 'fund_pct' ? 98 : q.k === 'hold' ? 2 : q.k === 'retest_within' ? 2 : q.k === 'clear_atr' || q.k === 'retest_away' ? 1.5 : q.k === 'retest_atr' ? 1 : /pct/.test(q.k) ? 95 : Math.ceil(q.def * 1.7); expect(JSON.stringify(run({ ...at, show:'Signs', [q.k]:v })) !== was(at), `${q.k} ${v}`).toBe(true) }
    expect(Object.values((F as any).dv_breakout({ C, H, L }, {})).every((v: any) => v.every((x: any) => x === null))).toBe(true);
  });
});

describe('the supports', () => {
  it('are the five of a plain count, on the breakout\'s own candle alone', () => {
    const met = [0, 0, 0, 0, 0]; for (const level_by of both) { const o = run({ level_by }); for (const i of begins(o).filter(k => k > 330)) { const s = o.side[i]!, far = (v: Col, q: number) => s > 0 ? v[i]! > edge(v, i, q)! : v[i]! < edge(v, i, 100 - q)!, oi = D.oi.map((x: number, k: number) => k ? x / D.oi[k - 1] - 1 : null);
      const want = [far(D.fu, 80), D.fv[i] > edge(D.fv, i, 80)!, s * (C[i] - o.level[i]!) / atr(i) >= .5, oi[i] > edge(oi, i, 70)!, far(D.su, 70)]; expect(want, `${level_by} ${i}`).toEqual([0, 1, 2, 3, 4].map(k => !!(o.bits[i]! >> k & 1))); expect(Math.round(Math.abs(o.dot[i]!))).toBe(want.filter(Boolean).length); want.forEach((x, k) => met[k] += +x);
      for (let k = i; o.play[k] === i; k++) expect([o.bits[k], o.bar[k]]).toEqual([o.bits[i], s * want.filter(Boolean).length]) } } expect(Math.min(...met), String(met)).toBeGreaterThan(2);
  });
  it('one that cannot be known is not counted as missing, and one that is switched off is not there', () => {
    const o = run({ level_by:'V1 Range', show:'Signs' }, { ...D, su:line(() => null) }), i = begins(o).find(k => k > 330)!; expect([o.miss[i], o.r4[i], o.r0[i]]).toEqual([16, null, 4.9]); expect(said('dv_breakout', i, o, P, N - 1, 'ready', false)).toMatch(/of 4<.*not known: spot/);
    /* between two breakouts the first row has a figure without a colour: a pane with none in view keeps its scale, and the names of its rows their order */ const idle = o.r0.findIndex((x, k) => k > 330 && x !== null && o.side[k] === null); expect([o.c0[idle], row.outs.find((x: any) => x.k === 'r0').palette[5]]).toEqual([5, 'rgba(255,255,255,0)']);
    const off = run({ level_by:'V1 Range', show:'Signs', on_vol:false }); expect(off.r1.every(x => x === null)).toBe(true); expect(off.bits.every(b => b === null || !(b & 2))).toBe(true);
  });
});

/* a small price, made by hand: 20 flat candles at 100 (high 101, low 99), then what is given: [close, low, high] */
const made = (rest: number[][], p: any = {}, crowded?: any) => { const c = [...Array(20).fill([100, 99, 101]), ...rest]; return breakout(c.map(x => x[0]), c.map(x => x[2]), c.map(x => x[1]), { ...P, level_by:'V1 Range', ...p }, [], [], crowded) }, up = [104, 100, 104.5], flat = [105, 104, 106];
describe('how it ends', () => {
  it('held after five candles without a close back inside, failed on the first one that closes there, and a close beyond after that is a new one', () => {
    const held = made([up, flat, flat, flat, flat, flat, flat]); expect(held.state.slice(20)).toEqual([0, 0, 0, 0, 0, 1, null]); expect(held.level[20]).toBe(101);
    const lost = made([up, flat, [100.5, 100, 104], [107, 104, 107.5]]); expect(lost.state.slice(20)).toEqual([0, 0, -1, 0]); expect(lost.play.slice(20)).toEqual([20, 20, 20, 23]); expect(lost.tone[22]).toBe(4);
  });
  it('the retest: the price had left the level, comes back to it and closes on the breakout\'s side; a close back inside loses it; it is waited for 20 candles, and known on its own candle', () => {
    const o = made([up, flat, [102, 101.1, 103], flat, flat, flat, flat]); expect(o.re.slice(20)).toEqual([0, 0, 1, 1, 1, 1, null]); expect(o.re_at[22]).toBe(101); expect(o.re_age[22]).toBe(2);
    expect(made([up, ...Array(9).fill(flat), [100.5, 100, 105]]).re.slice(20)).toEqual([...Array(10).fill(0), -1]); expect(made([up, ...Array(24).fill(flat)]).re.slice(20)).toEqual([...Array(21).fill(0), null, null, null, null]);
    /* a touch without having left it is none; leaving it later makes the next touch one */
    const near = [101.3, 101.05, 101.6]; expect(made([near, near, near]).re.slice(20)).toEqual([0, 0, 0]); expect(made([near, near, flat, [102, 101.1, 105]]).re.slice(20)).toEqual([0, 0, 0, 1]);
    /* held, then the breakout failed within its five candles: it failed too */
    const both = made([up, [102, 101.1, 104], [100, 99.5, 102]]); expect(both.re.slice(20)).toEqual([0, 1, -1]); expect(levels(both, { ...P, next:false })[0].retest).toEqual({ at:21, ok:false, touched:true }); expect(made([up, flat], { retest:false }).re.every(x => x === null)).toBe(true);
  });
  it('one that ends on the very candle another begins is told and counted there: broken back by the other side, or held by its age (ERRORS M1833)', () => {
    /* 25 quiet candles in 99 to 101, up through 101, and two candles later down through the low of the last 20 */
    const quiet = Array.from({ length:25 }, () => [100, 99, 101]), go = (more: number[][], p: any = {}) => { const all = [...quiet, ...more], [c, l, h] = [0, 1, 2].map(k => all.map(x => x[k])); return breakout(c, h, l, { ...P, level_by:'V1 Range', ...p }, [], []) };
    const o = go([[103, 101, 104], [102, 101.5, 103], [97, 96, 102], [96, 95, 97]]); expect([o.dot[25]! > 0, o.dot[27]! < 0, o.state[27], o.side[27]]).toEqual([true, true, 0, -1]); expect([o.was[27], o.was_s[27]]).toEqual([-1, 1]); expect(o.was.filter(x => x !== null)).toHaveLength(1);
    const out = (k: string) => ALERT_OUTPUTS.dv_breakout.find(x => x.k === k)!.from(o as any, P).flatMap((x, i) => x === 1 ? [i] : []); expect([out('new_up'), out('failed_up'), out('new_dn'), out('failed_dn'), out('held_up')]).toEqual([[25], [27], [27], [], []]);
    expect(o.rec_n[27]).toBe(1); expect(o.rec_k[27]).toBe(0);
    expect(said('dv_breakout', 27, { ...o, hot:o.hot }, { ...P, level_by:'V1 Range' }, 28, 'ready', false).replace(/<[^>]*>/g, '')).toContain('this candle · the breakout up before it failed');
  });
  it('the record holds only what can be told: one that lacks supports to know is neither strong nor weak (ERRORS M1841)', () => {
    /* every breakout fails at once; the first two supports are there or cannot be told */
    const n = 900, c = Array.from({ length:n }, (_, i) => i % 30 === 25 ? 110 : 100), h = c.map(x => x + 1), l = c.map(x => x - 1), go = (f: (i: number) => number) => breakout(c, h, l, { ...P, level_by:'V1 Range', mark:3 }, [f, f, f, () => 0, () => 0]), at = (o: any) => begins(o).at(-1)!;
    const no = go(() => 0), unknown = go(() => -1), half = go(i => i < 450 ? -1 : 0), yes = go(() => 1); expect([no, unknown, yes].map(o => o.rec_n[at(o)])).toEqual([begins(no).length - 1, 0, begins(yes).length - 1]); expect(half.rec_n[at(half)]).toBe(begins(half).filter(i => i >= 450).length - 1);
  });
  it('a level the close stands beyond already is not told as the next one; it is again when the price is back within (ERRORS M1843)', () => {
    for (const by of both) { const o = run({ level_by:by }); C.forEach((c, i) => { if (o.hi[i] !== null) expect(c, `${by} ${i}`).toBeLessThanOrEqual(o.hi[i]!); if (o.low[i] !== null) expect(c, `${by} ${i}`).toBeGreaterThanOrEqual(o.low[i]!); expect(o.hi[i] === null).toBe(o.hi_from[i] === null) }) }
    /* the breakouts are the ones of EDGE Price Structure V2 all the same, each beyond a level that was open the candle before or crossed from within */
    const e = (F as any).alpha_price_structure_v2({ O:C, H, L, C, V:C }, DEFAULTS.alpha_price_structure_v2); expect(begins(run({ level_by:'V2 Structure' }))).toEqual(C.flatMap((_, i) => e.break_high[i] === 1 || e.break_low[i] === 1 ? [i] : []));
  });
  it('while the newest candle runs the levels are the ones it has to break itself; once it has closed, the next one\'s (ERRORS M1853)', () => {
    /* a price that falls a step a candle: the oldest of the 20 is the highest, and leaves with every candle */
    const c = Array.from({ length:60 }, (_, i) => 200 - i), h = c.map(x => x + .5), l = c.map(x => x - .5), go = (more: any = {}, last = c[59]) => breakout([...c.slice(0, 59), last], [...h.slice(0, 59), Math.max(h[59], last)], l, { ...P, level_by:'V1 Range', ...more }, [], []);
    expect(go().hi[59]).toBe(h[40]); const run_ = go({ running:true }); expect([run_.hi[59], run_.hi_from[59]]).toEqual([h[39], 39]);
    /* between the two: beyond the next candle's level and not a breakout; beyond its own: one */
    expect(go({ running:true }, h[40] + .3).dot[59]).toBeNull(); expect(go({ running:true }, h[40] + .3).hi[59]).toBe(h[39]); expect(go({ running:true }, h[39] + .1).dot[59]).not.toBeNull(); expect(go({ running:true }).hi.slice(0, 59)).toEqual(go().hi.slice(0, 59)); expect(go({ running:true }).bar).toEqual(go().bar);
  });
  it('exactly half an ATR away is away, whatever came before; a price that never left its level has no retest to fail (ERRORS M1845, M1846)', () => {
    /* closes and ranges in thousandths, the breakout exactly half an ATR beyond; the same candles after 0 to 400 others */
    const tail = [...Array.from({ length:25 }, () => [.9, .894, .906]), [.912, .9, .912], [.914, .908, .916], [.907, .905, .913]], at = (k: number) => { const all = [...Array.from({ length:k }, (_, i) => { const x = .9 + .001 * (i % 3); return [x, x - .0063 - .0001 * (i % 7), x + .0051 + .0001 * (i % 5)] }), ...tail]; const [c, l, h] = [0, 1, 2].map(j => all.map(x => x[j])), o = breakout(c, h, l, { ...P, level_by:'V1 Range', len:20, retest_atr:.1 }, [], []), i = k + 25; return [o.dot[i] !== null, o.re.slice(i)] };
    const base = at(0); for (const k of [1, 7, 50, 199, 400]) expect(at(k), String(k)).toEqual(base);
    const never = [100.5, 100.2, 100.8], quiet = Array.from({ length:21 }, () => [100, 99, 100.4]), all = [...quiet, never, never, [99.8, 99.5, 100.4]], [c, l, h] = [0, 1, 2].map(j => all.map(x => x[j])), o = breakout(c, h, l, { ...P, level_by:'V1 Range' }, [], []); expect([o.state[23], o.re[23], o.re[22]]).toEqual([-1, null, 0]);
  });
  it('funding is crowded where it is far to that side by its own habit and truly so: over its resting rate, or below zero; it is no part of the score', () => {
    const o = run({ level_by:'V1 Range' }), none = run({ level_by:'V1 Range', fund:false }); let hot = 0;
    for (const i of begins(o).filter(k => k > 330)) { const x = D.fr[i], s = o.side[i]!, want = s > 0 ? x > edge(D.fr, i, 80)! && x > 1e-4 : x < edge(D.fr, i, 20)! && x < 0; expect(o.hot[i] === 1, String(i)).toBe(want); expect(o.rate[i]).toBe(+want); hot += +want } expect(hot).toBeGreaterThan(1);
    expect(none.bar).toEqual(o.bar); expect(none.hot.every(x => x === null)).toBe(true); const rests = { ...D, fr:line(() => 1e-4) }; expect(run({ level_by:'V1 Range' }, rests).hot.every(x => x === null)).toBe(true);
    /* no rate that stands: over zero is enough */
    const loose = { ...D, fr:line(i => 1e-6 * (i % 997)) }; expect(run({ level_by:'V1 Range' }, loose).hot.some(x => x === 1)).toBe(true);
  });
});

describe('what is shown', () => {
  it('a line for each broken level, from the candle that made it to its end, the strong ones alone when asked, and the next ones by name', () => {
    const o = run(), all = levels(o, P), done = all.filter(l => !l.next); expect(done).toHaveLength(begins(o).length); for (const l of done) expect((l.up ? H : L)[l.from]).toBe(l.price); expect(all.filter(l => l.next).map(l => l.next!.split(' ')[0]).every(n => ['Resistance', 'Support'].includes(n))).toBe(true);
    const strong = levels(o, { ...P, marks:'Strong', next:false }); expect(strong.every(l => l.strong)).toBe(true); expect(strong.length).toBeLessThan(done.length); expect(levels(o, { ...P, level:false, next:false })).toEqual([]); expect([69.853, 2260, 78581.93, 3190.5, .0123456].map(priceText)).toEqual(['69.853', '2,260', '78,582', '3,190.5', '0.012346']);
  });
  it('Show picks the bars or the rows; retest and funding have a row each, and none when they are off; the marks can go and the levels stay', () => {
    const look: any = derivHooks.def!(row, { inputs:[] }, { symbol:'CRYPTO:BTC', tf:'1h', live:false, keys:[], run:() => ({}), again:() => true, hold:() => {}, view:() => [0, 0], hl:() => undefined, price:String } as any), drawn = (p: any) => look.outsOf({ ...P, ...p }).filter((o: any) => o.r !== 'state').map((o: any) => o.k); expect(drawn({})).toEqual(['bar', 'up', 'lo', 'dot']); expect(drawn({ show:'Signs' })).toEqual(['r0', 'r1', 'r2', 'r3', 'r4', 'r5', 'r6', 'dot']);
    expect(drawn({ show:'Signs', retest:false, fund:false })).toEqual(['r0', 'r1', 'r2', 'r3', 'r4', 'dot']); expect(drawn({ marks:'Off' })).toContain('dot'); expect(drawn({ marks:'Off', level:false, next:false })).not.toContain('dot'); expect(run({ marks:'Off' }).dotted.every(x => !x)).toBe(true);
  });
  it('the sentence: which supports, how far, how it stands, its retest, and between two breakouts the levels', () => {
    const o = run(), say = (i: number) => said('dv_breakout', i, o, P, N - 1, 'ready', false).replace(/<[^>]*>/g, ''), i = begins(o).find(k => k > 400)!; expect(say(i)).toMatch(/^Breakout (up|down) \d of 5 · .*closed beyond (resistance|support) [\d.,]+ by [\d.]+ ATR · this candle/); expect(say(i + 1)).toMatch(/1 of 5 to hold|failed: closed back/);
    const all = C.map((_, k) => say(k)).join('\n'); for (const t of ['retest of', 'not yet, ', ' held', 'failed: closed back', 'No breakout · resistance', 'the next one is not formed yet', 'funding crowded: ']) expect(all, t).toContain(t); expect(all).not.toMatch(/NaN|undefined|null/); expect([o.bar[5], lacking('dv_breakout', 5, o, P), lacking('dv_breakout', 24, { bar:Array(30).fill(null) }, P)]).toEqual([null, '', 'No resistance or support has formed yet']);
  });
});
