/* EXEC-INDICATOR-BOARD stage 1: a cell is extreme exactly where the Terminal says so, against its own words and against a plain computation written another way */
import { describe, expect, it } from 'vitest';
import { said } from '../../../src/app/lab/deriv/index';
import { type Bars, type Col, middleOf, seen, seriesOf, signalWord, timesOut } from '../../../src/app/lab/board/cell';
import { COLUMNS, defaultsOf, DISTANCES, figuresOf, isContract, paramsOf } from '../../../src/app/lab/board/columns';
import { paneOf, titleOf } from '../../../src/app/lab/board/words';

/* a coin of 700 hourly candles and its contract, the same every run */
const N = 700, rnd = (() => { let s = 11; return () => (s = s * 16807 % 2147483647) / 2147483647 })(), g = () => Math.sqrt(-2 * Math.log(rnd() || 1e-9)) * Math.cos(6.2832 * rnd()), line = (f: (i: number) => number | null): Col => Array.from({ length:N }, (_, i) => f(i));
const C: number[] = [], O: number[] = []; let last = 100; for (let i = 0; i < N; i++) { O.push(last); last *= Math.exp(g() * .008 + Math.sin(i / 23) * .002); C.push(last) }
const H = C.map((c, i) => Math.max(c, O[i]) * (1 + Math.abs(g()) * .003)), L = C.map((c, i) => Math.min(c, O[i]) * (1 - Math.abs(g()) * .003)), V = C.map(() => 1e5 * Math.exp(g())), T = C.map((_, i) => new Date(Date.UTC(2026, 10, 1) + i * 36e5).toISOString().slice(0, 16));
const FU = line(() => g() * 1e6), SU = line(() => g() * 1e5), D: any = { c:C, f:line(i => FU[i]! / C[i]), fu:FU, s:line(i => SU[i]! / C[i]), su:SU, oi:line(i => 1e6 * (1 + Math.sin(i / 31) * .1 + g() * .01)), ls:line(i => 1.4 + Math.sin(i / 40) * .4 + g() * .05), tp:line(i => i > N - 20 ? null : 1.1 + g() * .1), fr:line(() => 1e-4 * (1 + g())), paid:line(i => 1e-4 * (1 + Math.sin(i / 17))),
  gap:line(() => 8), lo:line(() => rnd() < .5 ? 0 : 1e3 * Math.exp(g())), sh:line(() => rnd() < .5 ? 0 : 1e3 * Math.exp(g())), xl:line(() => 1e3 * rnd()), xs:line(() => 1e3 * rnd()), yl:line(() => 1e3 * rnd()), ys:line(() => 1e3 * rnd()), fv:line(() => 6e6), sv:line(() => 6e5),
  tl:line(i => i < 72 ? null : 1e6 * Math.exp(g())), ts:line(i => i < 72 ? null : 1e6 * Math.exp(g())), el:line(() => 101), es:line(() => 99), step:3600, lsBefore:[], quiet:{ futures:false, spot:false } };
const B: Bars = { T, O, H, L, C, V, D }, cut = (n: number): Bars => ({ T:T.slice(0, n), O:O.slice(0, n), H:H.slice(0, n), L:L.slice(0, n), C:C.slice(0, n), V:V.slice(0, n), D:Object.fromEntries(Object.entries(D).map(([k, v]: any) => [k, v?.slice && k !== 'lsBefore' ? v.slice(0, n) : v])) as any });
/** every setting of a column on its first values, one other choice at a time, under every Reference line */
const settings = (key: string) => { const D0 = defaultsOf(key), Q = paramsOf(key), one = [{}, ...Q.flatMap(q => (q.opts ?? (q.type === 'boolean' ? [!q.def] : [q.min ?? q.def, Math.min(q.max ?? 1e9, q.def * 2)])).filter(v => v !== D0[q.k] && !(q.k === 'ref_len' && v < 5)).map(v => ({ [q.k]:v })))];
  return (Q.find(q => q.k === 'ref')?.opts ?? [null]).flatMap(ref => one.map(x => ({ ...D0, ...(ref ? { ref } : {}), ...x }) as Record<string, any>)) };
/** the limits of a value among its last n, written the slow way */
const limits = (v: Col, p: any) => { const w: number[] = [], n = p.ref_len; return v.map(x => { if (x === null) return null; w.push(x); if (w.length > n) w.shift(); if (w.length < n) return null; const m = w.reduce((a, b) => a + b, 0) / n, sd = Math.sqrt(w.reduce((a, b) => a + (b - m) ** 2, 0) / n), s = [...w].sort((a, b) => a - b), at = (z: number) => { const f = (n - 1) * z / 100, i = Math.floor(f); return s[i] + ((s[i + 1] ?? s[i]) - s[i]) * (f - i) }, pct = Math.min(99.9, Math.max(50, p.ref_pct));
  return p.ref === 'Percentile' ? [at(pct), at(100 - pct)] : [m + p.ref_sd * sd, m - p.ref_sd * sd] }) };

describe('a cell of a futures or spot indicator', () => {
  const keys = COLUMNS.filter(isContract);
  it('is coloured on the candles the Terminal\'s own sentence calls unusual, with every choice of every setting', () => {
    /* three sentences say something else than the bar beside them, as the Terminal has it today: Global Long/Short and Short Accounts always judge by percentile 95 of 300, Funding's says "unusually low" of a figure on the other side of zero, which a cell does not colour (nor what is unusually weak).
       Two figures in one pane share a sentence. Those are held by the plain computation below */
    const own = new Set(['dv_long_short', 'dv_short_interest', 'dv_funding']); let candles = 0, coloured = 0;
    for (const key of keys.filter(k => !own.has(k))) for (const p of settings(key)) { const f = figuresOf(key, p); if (f.length > 1) continue; const s = seriesOf(key, p, f[0].k, B);
      for (let i = N - 150; i < N; i++) if (s.v[i] !== null) { const w = said(key, i, s.raw, p, N - 1, 'ready', false); candles++; coloured += +!!s.side[i]; if (/unusual(?!ly (weak|few))|than usual<|(above|below) the band|outside the normal range/.test(w) !== !!s.side[i]) throw new Error(`${key} ${JSON.stringify(p)} candle ${i}: ${s.v[i]} is ${s.side[i]}, the Terminal says "${w}"`) } }
    expect(candles).toBeGreaterThan(10_000); expect(coloured).toBeGreaterThan(300);
  }, 60_000);
  it('Absorption: a large flow the price did not follow', () => {
    const met = new Set<string>();
    for (const p of settings('dv_absorption')) for (const [k, sign] of [['took_l', 1], ['took_s', -1]] as const) { const s = seriesOf('dv_absorption', p, k, B); s.v.forEach((x, i) => { const want = p.ref !== 'Average' && s.raw.big[i] === 1 && x !== null && Math.sign(x) === sign ? 1 : 0; if (s.side[i] !== want) throw new Error(`absorption ${k} ${JSON.stringify(p)} candle ${i}: ${x} is ${s.side[i]}`); if (want) met.add(k) }) }
    expect([...met].sort()).toEqual(['took_l', 'took_s']);
  }, 60_000);
  it('is beyond its limit on its own side, against the limits computed the slow way', () => {
    const signed = new Set(['delta', 'change', 'rate', 'paid', 'fut', 'spot']), seenBoth = new Set<string>();
    for (const key of keys) for (const p of settings(key)) for (const f of figuresOf(key, p)) { const s = seriesOf(key, p, f.k, B); expect(s.v).toHaveLength(N); expect(s.side).toHaveLength(N);
      if (key === 'dv_ls_zscore') { s.v.forEach((x, i) => expect(s.side[i]).toBe(x === null || Math.abs(x) <= p.sd ? 0 : Math.sign(x))); continue }
      if (key === 'dv_exhaustion') { s.v.forEach((x, i) => { if (s.side[i] !== +(x !== null && Math.abs(x) >= p.mark)) throw new Error(`exhaustion ${f.k} ${JSON.stringify(p)} candle ${i}: ${x}`); if (s.side[i]) seenBoth.add(key) }); continue }      // from the marked number of signs
      if (key === 'dv_absorption') { if (p.ref === 'Average') expect(s.side.every(x => x === 0), `${key} average`).toBe(true); continue }     // the test above
      if (p.ref !== 'Percentile' && p.ref !== 'Standard deviation' || key === 'dv_ls_top' && (f.k === 'all') !== (p.ref_of === 'All accounts')) { expect(s.side.some(x => x !== 0), `${key} ${p.ref}`).toBe(false); continue }
      const v = f.one ? s.v.map(x => x === null ? null : Math.abs(x)) : f.k === 'ratio' ? seriesOf(key, { ...p, show:'Long %' }, 'share', B).v : f.k === 'imb' ? s.raw.net /* told by the net's own range (EXEC UD1172) */ : s.v, at = limits(v, p);
      for (let i = N - 200; i < N; i++) { const x = v[i], l = f.one && at[i]?.[0] === 0 && p.ref === 'Percentile' ? null : at[i], near = l && x !== null && l.some(y => Math.abs(y! - x) < 1e-9 * Math.max(1, Math.abs(x))); if (near) continue; const want = x === null || !l ? 0 : x > l[0] ? 1 : x < l[1] ? -1 : 0, ownSide = f.one ? want === 1 && x !== 0 : !signed.has(f.k) && f.k !== 'share' && f.k !== 'ratio' || (want > 0) === (x! >= 0);
        if (s.side[i] !== (ownSide ? want : 0) && !(f.one && want < 1 && !s.side[i])) throw new Error(`${key} ${f.k} ${JSON.stringify(p)} candle ${i}: ${x} between ${l} is ${s.side[i]}`); if (s.side[i]) seenBoth.add(key) } }
    expect([...seenBoth].sort()).toEqual(keys.filter(k => !['dv_ls_zscore', 'dv_absorption'].includes(k)).sort());
  }, 60_000);
  it('the line a figure is drawn against is the one that coloured it, and the middle said in words is the one that kept a side out (the audit of 2026-12-30, A5)', () => {
    let out = 0; for (const key of keys) for (const p of settings(key).filter(q => q.ref === 'Percentile' || q.ref === 'Standard deviation')) for (const f of figuresOf(key, p)) { const s = seriesOf(key, p, f.k, B); if (f.one || !s.up || !s.lo || key === 'dv_ls_zscore' || key === 'dv_ls_top' && (f.k === 'all') !== (p.ref_of === 'All accounts')) continue;
      const mid = middleOf(key, f.k); for (let i = N - 200; i < N; i++) { const x = s.v[i], u = s.up[i], l = s.lo[i]; if (x === null || u === null || l === null || Math.abs(x - u) < 1e-9 || Math.abs(x - l) < 1e-9) continue; const side = x > u ? 1 : x < l ? -1 : 0; if (side === s.side[i]) continue; if (mid === null || s.side[i] !== 0) throw new Error(`${key} ${f.k} ${JSON.stringify(p)} candle ${i}: ${x} between ${l} and ${u} is ${s.side[i]}`); out++ } }
    expect(out, 'a high that is under its middle, or a low that is over it').toBeGreaterThan(20);
    for (const k of ['fut', 'spot']) { const p = defaultsOf('dv_strength'), s = seriesOf('dv_strength', p, k, B), at = limits(s.v, p); expect(s.up!.at(-1)).toBeCloseTo(at.at(-1)![0]!, 9); expect(paneOf('dv_strength', 'HYPE', '1h', p, k).under.filter(o => !o.limit).map(o => [o.k, o.from])).toEqual([[k, 'own']]); expect(titleOf('dv_strength', 'HYPE', '1h', p, k)).toContain(k === 'fut' ? '(futures,' : '(spot,') }
  }, 60_000);
});

describe('a cell of a technical indicator', () => {
  const of = (key: string, more: any = {}, figure = figuresOf(key, { ...defaultsOf(key), ...more })[0].k) => seriesOf(key, { ...defaultsOf(key), ...more }, figure, B);
  it('Price Structure V2: how far the price is from its resistance or support, extreme against its own last 100 candles', () => {
    for (const show of ['Resistance', 'Support']) for (const more of [{}, { ref_sd:1 }, { ref:'Percentile', ref_pct:90, ref_len:60 }]) { const p = { ...defaultsOf('alpha_price_structure_v2'), show, ...more }, s = of('alpha_price_structure_v2', { show, ...more }), at = limits(s.v, p); let n = 0;
      s.v.forEach((x, i) => { const y = s.raw[show === 'Support' ? 'swing_low' : 'swing_high'][i]; if (y === null) return expect(x).toBeNull(); expect(x).toBeCloseTo(show === 'Support' ? 100 * (C[i] - y) / y : 100 * (y - C[i]) / C[i], 9);
        const l = at[i]; if (l && l.every(z => Math.abs(z! - x!) > 1e-9)) { expect(s.side[i]).toBe(x! > l[0] ? 1 : x! < l[1] ? -1 : 0); n += +!!s.side[i] } });
      expect(n, `${show} ${JSON.stringify(more)}`).toBeGreaterThan(10) }
    expect(of('alpha_price_structure_v2', { ref:'Off' }).side.some(x => x)).toBe(false); expect(of('alpha_price_structure_v2', { ref:'Average' }).side.some(x => x)).toBe(false);
  });
  it('EDGE Volatile: the dot outside its band; Price Action: a break of the chosen level, up by itself; Extract: its last signal', () => {
    for (const z of [1, 2]) { const s = of('alpha_volatile', { z_multiplier:z }); s.v.forEach((x, i) => { const d = s.raw.distance[i], u = s.raw.upper_z[i], l = s.raw.lower_z[i]; if (x === null) return; expect(x).toBe(u !== null && d! > u ? 1 : l !== null && d! < l ? -1 : 0); expect(s.side[i]).toBe(x) }); expect(new Set(s.side)).toEqual(new Set([-1, 0, 1])) }
    const up = of('price_action_buy'), down = of('price_action_buy', { dir:'Down' }), both = of('price_action_buy', { dir:'Both' }), one = (level: string) => of('price_action_buy', { level }).side;
    up.side.forEach((x, i) => { expect(x).toBe(up.raw.break_a[i] === 1 || up.raw.break_b[i] === 1 ? 1 : 0); expect(both.side[i]).toBe(x || down.side[i]); expect(Math.max(one('A')[i], one('B')[i])).toBe(x) });
    expect([up, down].map(s => [...new Set(s.side)].sort())).toEqual([[0, 1], [-1, 0]]); expect(one('Candle 1').some(x => x === 1)).toBe(true);
    expect(up.v.map(x => x === null)).toEqual(C.map((_, i) => i < 30)); expect(up.raw.break_a.slice(30).some(x => x === null), 'a level that is not there is N').toBe(true);
    const e = of('alpha_extract'); let was: number | null = null; e.v.forEach((x, i) => { was = e.raw.bull[i] === 1 ? 1 : e.raw.bear[i] === 1 ? -1 : was; expect(x).toBe(was); expect(e.side[i]).toBe(e.raw.bull[i] === 1 ? 1 : e.raw.bear[i] === 1 ? -1 : 0) }); expect(new Set(e.side).size).toBe(3);
  });
  /* the user 2026-12-31: "Y kalau dia break swing high N candles back", with the two marks of the Terminal beside it */
  it('Price Structure V2 Break: the Terminal\'s own marks, on the side asked, each a close beyond the swing known before it', () => {
    const [up, down, both, every] = [{}, { dir:'Swing Low' }, { dir:'Both' }, { dir:'Both', one_signal_per_level:false }].map(p => of('price_structure_break', p)), raw = of('alpha_price_structure_v2').raw; let n = 0;
    both.side.forEach((x, i) => { expect(up.side[i]).toBe(raw.break_high[i] === 1 ? 1 : 0); expect(down.side[i]).toBe(raw.break_low[i] === 1 ? -1 : 0); expect(x).toBe(up.side[i] || down.side[i]); if (!x) return; n++; const level = (x > 0 ? raw.swing_high : raw.swing_low)[i - 1]!; expect((C[i] - level) * x).toBeGreaterThan(0); expect((C[i - 1] - level) * x).toBeLessThanOrEqual(0) });
    expect(n).toBeGreaterThan(5); expect(new Set(both.side).size).toBe(3); expect(every.side.filter(x => x).length).toBeGreaterThanOrEqual(n); expect(up.v.findIndex(x => x !== null)).toBe(raw.swing_high.findIndex(x => x !== null)); expect(up.v.slice(up.v.findIndex(x => x !== null)).every(x => x === 0 || x === 1)).toBe(true);
  });
  it('EDGE Stochastic, Stochastic and RSI: beyond the outer two levels, also where the user moves them; EMA: the distance of the price', () => {
    for (const [key, more, over, under] of [['alpha_stochastic', {}, 60, -60], ['alpha_stochastic', { ob_level:40, os_level:-30 }, 40, -30], ['stochastic', {}, 80, 20], ['stochastic', { over:90, under:10 }, 90, 10], ['rsi', {}, 70, 30], ['rsi', { over:60, under:45 }, 60, 45]] as const) {
      const s = of(key, more); let n = 0; s.v.forEach((x, i) => { const want = x === null ? 0 : x > over ? 1 : x < under ? -1 : 0; n += +!!want; expect(s.side[i]).toBe(want) }); expect(n, key).toBeGreaterThan(0); expect([s.up![9], s.lo![9]]).toEqual([over, under]) }
    const s = of('ema', { length:10 }); let e = C.slice(0, 10).reduce((a, b) => a + b, 0) / 10; for (let i = 10; i < N; i++) { e += (C[i] - e) * 2 / 11; if (i > 200) expect(s.v[i]).toBeCloseTo(100 * (C[i] / e - 1), 6) } expect(new Set(s.side).size).toBe(3);
  });
  it('says no more than the candle knew: a longer chart changes no cell of the past', () => {
    for (const key of COLUMNS) { const p = defaultsOf(key); for (const f of figuresOf(key, p)) { const a = seriesOf(key, p, f.k, B), b = seriesOf(key, p, f.k, cut(520)); b.v.forEach((x, i) => { if (x === null) expect(a.v[i], `${key} ${i}`).toBeNull(); else expect(a.v[i]! / (x || 1), `${key} ${i}`).toBeCloseTo(x ? 1 : 0, 6) }); expect([...a.side.slice(0, 520)], key).toEqual([...b.side]) } }
    expect(DISTANCES.size).toBe(2);
  }, 30_000);
});

describe('how far back a signal still counts', () => {
  const s = { side:Int8Array.from([0, -1, 0, 0, 1, 0, 0]), v:[null, -1, 0, 0, 1, 0, 0] as Col } as any;
  it('from the running candle to as many ago as asked, on the side asked, as it stood then', () => {
    expect([0, 1, 2, 3, 9].map(n => seen(s, 'both', n)?.ago ?? null)).toEqual([null, null, 2, 2, 2]); expect(seen(s, 'low', 4)).toBeNull(); expect(seen(s, 'low', 5)).toEqual({ ago:5, side:-1 }); expect(seen(s, 'high', 99)).toEqual({ ago:2, side:1 });
    expect(seen(s, 'both', 0, 2)).toEqual({ ago:0, side:1 }); expect(seen(s, 'both', 1, 3)).toBeNull(); expect(seen(s, 'both', 99, 6)).toBeNull();
  });
  it('Y while it counts, else N; Extract keeps its last signal; a dash where nothing is known', () => {
    const word = (key: string, n: number, at = 0) => signalWord(key, s, seen(s, 'both', n, at), at);
    expect([0, 1, 2, 5].map(n => word('alpha_volatile', n))).toEqual(['N', 'N', 'Y', 'Y']); expect(word('price_action_buy', 3, 6)).toBe('–');
    const e = { side:s.side, v:[null, -1, -1, -1, 1, 1, 1] as Col } as any; expect([0, 2].map(n => signalWord('alpha_extract', e, seen(e, 'both', n)))).toEqual(['BULL', 'BULL']); expect(signalWord('alpha_extract', e, seen(e, 'both', 0, 3), 3)).toBe('BEAR');
  });
});

describe('how far out of its band', () => {
  it('Absorption against Bollinger Bands: 1 on the band and 0 on its average, also where a band stands beyond zero', () => {
    const s = (v: Col, by: any) => ({ v, side:new Int8Array(v.length), up:null, lo:null, raw:{}, by }) as any, mid = -10, up = -4, x = 2; expect(timesOut(s([x], { size:[x - mid], limit:[up - mid] }), 0, true)).toBe(2);
    let lit = 0; for (const [k, way] of [['took_l', 1], ['took_s', -1]] as const) for (const more of [{}, { ref_avg:10, ref_sd:1 }]) { const q = seriesOf('dv_absorption', { ...defaultsOf('dv_absorption'), ref:'Bollinger Bands', ...more }, k, B); q.v.forEach((v, i) => { const t = timesOut(q, i, true); if (v === null || q.raw.up[i] === null) { expect(t).toBeNull(); return } expect(t).toBeCloseTo(Math.max(0, (v - q.raw.mid[i]!) * way) / (q.raw.up[i]! - q.raw.mid[i]!), 9); if (q.side[i]) { lit++; expect(t!).toBeGreaterThan(1) } }) } expect(lit).toBeGreaterThan(5);
  });
});
