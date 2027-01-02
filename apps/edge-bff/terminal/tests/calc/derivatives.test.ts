/* EXEC-ASSET-DERIVATIVES: the formulas of DV01-DV17 against a plain computation written another way, and the contract's figures on the candles */
import { describe, expect, it, vi } from 'vitest';
import { DEFAULTS, F } from '../../src/calc/indicators';
import { measure } from '../../src/app/lab/deriv/formulas';
import { COLUMNS, Contract, DAY, Rows, positions, sumRows, startOf, trapped } from '../../src/data/derivatives';
import REG from '../../src/app/lab/deriv/registry.json';
import TRAP from '../../../../asset-publisher/trap_rule.json';

const N = 400, rnd = (() => { let s = 7; return () => (s = s * 16807 % 2147483647) / 2147483647 })();
const line = (f: (i: number) => number | null) => Array.from({ length:N }, (_, i) => f(i));
const D: any = { c:line(i => 100 + i % 9), f:line(() => (rnd() - .5) * 1e9), fu:line(() => (rnd() - .5) * 1e11), s:line(() => rnd() - .5), su:line(() => rnd() * 100 - 50), oi:line(i => i % 50 === 3 ? null : 1e6 + rnd() * 1e3),
  ls:line(() => .5 + rnd()), fr:line(() => (rnd() - .4) * 1e-4), lo:line(i => i % 4 ? 0 : rnd() * 10), sh:line(i => i % 3 ? 0 : rnd() * 10), paid:line(() => 1e-4), tp:line(i => i > 390 ? null : 1 + rnd()), xl:line(i => i === 9 ? null : rnd() * 50), xs:line(i => i === 9 ? null : rnd() * 40), yl:line(i => i === 9 ? null : rnd() * 45), ys:line(i => i === 9 ? null : i % 7 ? rnd() * 30 : 0), fv:line(() => 1.2e11 + rnd() * 1e10), sv:line(i => i % 80 === 5 ? null : 120 + rnd() * 9),
  tl:line(i => i < 20 ? null : rnd() * 1e6), ts:line(i => i < 20 ? null : rnd() * 1e6), el:line(i => i < 20 ? null : 100 + rnd()), es:line(i => i < 20 ? null : 100 - rnd()), gap:line(i => i < 200 ? 8 : 4), step:3600, lsBefore:[] };
const B: any = { C:D.c, T:line(i => i), D };
const rows = (REG as any[]).filter(r => /^dv_/.test(r.key));

describe('the indicators', () => {
  it('are the registry\'s: the defaults, every output, and nothing without a contract', () => {
    expect(rows.map(r => r.id)).toEqual(['DV01', 'DV02', 'DV03', 'DV04', 'DV05', 'DV06', 'DV07', 'DV08', 'DV09', 'DV10', 'DV11', 'DV12', 'DV13', 'DV14', 'DV15', 'DV16', 'DV17', 'DV18', 'DV19', 'DV20', 'DV21', 'DV22']);
    for (const r of rows) {
      const opens = Object.fromEntries(r.params.filter((q: any) => q.k !== 'legend' && q.k !== 'by').map((q: any) => [q.k, q.def]));       // the legend is the pane's, no figure reads it
      if (/^dv_taker/.test(r.key)) { expect([opens.show, opens.ref]).toEqual(['Imbalance', 'Standard deviation']); Object.assign(opens, { show:'Flow share', ref:'Percentile' }) }       // UD1172: the Terminal opens with them; a reader that names none gets the buyers' part as before
      if (r.key === 'dv_absorption') { expect([opens.show, opens.act_pct]).toEqual(['Flow and %', 80]); delete opens.show; delete opens.act_pct }       // UD1184: how it is drawn; no figure reads them (tests/lab/absorption_flow.test.ts)
      expect(DEFAULTS[r.key]).toEqual(opens);
      const out: any = F[r.key](B, DEFAULTS[r.key]), none: any = F[r.key]({ C:D.c } as any, {});
      for (const o of r.outs) { expect(out[o.k], `${r.id} ${o.k}`).toHaveLength(N); expect(none[o.k].every((v: any) => v === null), `${r.id} ${o.k}`).toBe(true) }
    }
  });
  it('read a candle and the ones before it only', () => {
    const cut = 250, short: any = { C:D.c.slice(0, cut), D:Object.fromEntries(Object.entries(D).map(([k, v]: any) => [k, v.slice?.(0, cut) ?? v])) };
    for (const r of rows) for (const [ref, roll, days] of [['Standard deviation', 1, 3], ['Percentile', 7, 5], ['Off', 24, 1]] as const) for (const show of r.params.find((q: any) => q.k === 'show')?.opts ?? [undefined]) {
      const p = { ...DEFAULTS[r.key], ref, ref_len:60, big_len:60, roll, ...(r.key === 'dv_trap' ? { days } : {}), ...(show ? { show } : {}) }, whole: any = F[r.key](B, p), part: any = F[r.key](short, p);
      for (const k of Object.keys(whole)) whole[k].slice(0, cut).forEach((v: number | null, i: number) => v === null ? expect(part[k][i]).toBeNull() : expect(part[k][i]).toBeCloseTo(v, 6 - Math.ceil(Math.log10(Math.abs(v) + 1))));
    }
  }, 30_000);                                                 // 0.8 s alone; over the default 5 s beside three other parts of the suite
  it('every setting offered changes the figure', () => {
    for (const r of rows) for (const q of r.params) {
      const base = { ...Object.fromEntries(r.params.map((x: any) => [x.k, x.def])), ref_len:60, big_len:60, days:3, ...(q.k === 'ref_sd' ? { ref:'Standard deviation' } : q.k === 'ref_pct' ? { ref:'Percentile' } : q.k === 'ref_len' ? { ref:'Percentile' } : q.k === 'ref_avg' ? { ref:'Average' } : q.k === 'ref_of' ? { ref:'Percentile' } : {}) }, was = JSON.stringify(F[r.key](B, base));
      if (q.k !== 'plot' && q.k !== 'legend' && !/^dv_(exhaustion|breakout)$/.test(r.key) /* their own: exhaustion.test.ts, breakout.test.ts */ && !(q.k === 'show' && /taker|trap/.test(r.key)) && !(r.key === 'dv_absorption' && q.drawn)) for (const v of q.type === 'enum' ? q.opts.filter((o: string) => o !== (base as any)[q.k]) : [q.k === 'ref_pct' || q.k === 'big_pct' ? 80 : q.k === 'big_len' ? 25 : q.k === 'moved' ? 1e4 : q.k === 'days' ? 5 : (base as any)[q.k] + q.step]) expect(JSON.stringify(F[r.key](B, { ...base, [q.k]:v })) !== was, `${r.id} ${q.k} ${v}`).toBe(true);
    }
  });
  it('the buyers\' part of the volume, both sides in USDT, and how strong futures and spot are against their own usual', () => {
    const f: any = F.dv_taker_futures(B, {}), s: any = F.dv_taker_spot(B, {}), k = 250, buy = (D.fv[k] + D.fu[k]) / 2, sell = (D.fv[k] - D.fu[k]) / 2;
    expect(f.pct[k]).toBeCloseTo(100 * buy / (buy + sell), 9); expect(f.share[k]).toBeCloseTo(f.pct[k] - 50, 9); expect([f.buy[k], f.sell[k]].map(x => x / 1e9)).toEqual([buy, -sell].map(x => expect.closeTo(x / 1e9, 6))); expect(s.pct[245]).toBeNull();
    const m = measure(f.pct, { ref:'Percentile', ref_pct:95, ref_len:100 }); expect([f.st, f.big_b[k], f.big_s[k], f.tone[k]]).toEqual([m.st, m.st[k] === 1 ? 1 : 0, m.st[k] === -1 ? 1 : 0, (f.share[k] >= 0 ? 0 : 2) + (m.st[k] ? 1 : 0)]);
    const both: any = F.dv_strength(B, {}), usual = (v: any[], i: number) => { const w = v.slice(0, i).filter((x: any) => x !== null).slice(-100); return w.reduce((a: number, x: number) => a + Math.abs(x - 50), 0) / 100 };
    for (const i of [130, 200, 333, 399]) { const a = (f.pct[i] - 50) / usual(f.pct, i), b = (s.pct[i] - 50) / usual(s.pct, i); expect(both.fut[i]).toBeCloseTo(a, 6); expect(both.spot[i]).toBeCloseTo(b, 6);
      expect([both.up_f[i], both.up_s[i], both.dn_f[i], both.dn_s[i]]).toEqual([Math.max(0, a), Math.max(0, a) + Math.max(0, b), Math.min(0, a), Math.min(0, a) + Math.min(0, b)].map(x => expect.closeTo(x, 6))) }
    expect([both.fut[99], both.fut[100] === null]).toEqual([null, false]); const alone: any = F.dv_strength({ C:D.c, D:{ ...D, su:line(() => null), sv:undefined } } as any, {}); expect(alone.up_s).toEqual(alone.up_f); expect(alone.spot.every((x: any) => x === null)).toBe(true);
  });
  it('absorption: the part of a net flow the price did not follow, against the 300 candles before it', () => {
    const n = 700, U = Array.from({ length:n }, () => (rnd() - .5) * 1e6), c = [100]; for (let i = 1; i < n; i++) c.push(c[i - 1] * (1 + (U[i] * 2e-9 * (i % 7 ? 1 : -.2)) + (rnd() - .5) * 1e-4));
    U[650] = -9e5; c[650] = c[649] * .99995; for (let i = 651; i < n; i++) c[i] = c[i - 1] * (1 + U[i] * 2e-9);
    const o: any = F.dv_absorption({ C:c, D:{ ...D, c, fu:U } } as any, {}), dots: any = F.dv_bubbles({ C:c, D:{ ...D, c, fu:U } } as any, {}), r = (i: number) => 100 * (c[i] / c[i - 1] - 1);
    for (const i of [301, 420, 555, 650, 699]) { let a = 0, b = 0; const w: number[] = []; for (let j = i - 300; j < i; j++) { a += U[j] * r(j); b += U[j] ** 2; w.push(Math.abs(U[j])) } w.sort((x, y) => x - y);
      const usual = a / b * U[i], done = r(i) / usual, f = 299 * .95, edge = w[Math.floor(f)] + (w[Math.floor(f) + 1] - w[Math.floor(f)]) * (f % 1), part = -U[i] * Math.min(1, Math.max(0, 1 - done));
      expect(o.usual[i]).toBeCloseTo(usual, 6); expect(o.took_l[i] + o.took_s[i]).toBeCloseTo(part, 1); expect(o.big[i]).toBe(Math.abs(U[i]) > edge && done < .25 ? 1 : 0) }
    expect(o.usual[300]).toBeNull(); expect([o.big[650], o.took_l[650] > 8e5, o.took_s[650]]).toEqual([1, true, 0]);
    dots.held.forEach((x: any, i: number) => expect(x === null).toBe(o.big[i] !== 1)); expect(dots.held[650]).toBe(o.took_l[650]);
    const t0 = performance.now(), L = 17_000, big = { C:Array.from({ length:L }, (_, i) => 100 + Math.sin(i)), D:{ ...D, c:Array.from({ length:L }, (_, i) => 100 + Math.sin(i)), fu:Array.from({ length:L }, (_, i) => Math.sin(i * 1.3) * 1e6) } }; F.dv_absorption(big as any, {}); expect(performance.now() - t0).toBeLessThan(200);
  });
  it('the trap: what is at a loss, longs below zero and shorts above it, and the prices they came in at', () => {
    const o: any = F.dv_trap(B, {}); expect([o.trap_l[50], o.trap_s[50], o.in_l[50], o.in_s[50], o.trap_l[3]]).toEqual([-D.tl[50], D.ts[50], D.el[50], D.es[50], null]);
    expect(o.big_l).toEqual(measure(D.tl, { ref:'Percentile', ref_pct:95, ref_len:300 }).st.map((x, i) => D.tl[i] === null ? null : x === 1 ? 1 : 0));
  });
  it('mark what lies outside the band, or beyond the percentile', () => {
    for (const [v, p] of [[D.f, { ref:'Standard deviation', ref_sd:2, ref_len:50 }], [D.oi, { ref:'Standard deviation', ref_sd:1.5, ref_len:50 }], [D.ls, { ref:'Percentile', ref_pct:90, ref_len:50 }]] as [any, any][]) {
      const m = measure(v, p); let seen = 0;
      v.forEach((x: number | null, i: number) => {
        const w = v.slice(0, i + 1).filter((y: any) => y !== null).slice(-50);
        if (x === null || w.length < 50) { expect(m.up[i]).toBeNull(); return }
        seen++;
        if (p.ref === 'Percentile') {
          const s = [...w].sort((a: number, b: number) => a - b), at = (z: number) => { const f = 49 * z / 100, g = Math.floor(f); return s[g] + (s[Math.min(49, g + 1)] - s[g]) * (f - g) };
          expect(m.up[i]).toBeCloseTo(at(90), 9); expect(m.lo[i]).toBeCloseTo(at(10), 9); expect(m.score[i]).toBeCloseTo(2 * w.filter((y: number) => y <= x).length, 9);
        } else {
          const mean = w.reduce((a: number, y: number) => a + y, 0) / 50, sd = Math.sqrt(w.reduce((a: number, y: number) => a + (y - mean) ** 2, 0) / 50);
          expect(m.up[i]! / (mean + p.ref_sd * sd)).toBeCloseTo(1, 6); expect(m.score[i]).toBeCloseTo((x - mean) / sd, 5);
        }
        expect(m.st[i]).toBe(x > m.up[i]! ? 1 : x < m.lo[i]! ? -1 : 0);
      });
      expect(seen).toBeGreaterThan(200);
    }
    expect(measure([5, 5, 5, 5, 5, 5], { ref:'Standard deviation', ref_len:5 }).score.slice(-1)).toEqual([0]);   // no spread: never "unusual"
  });
  it('open interest is green above the chosen line, whichever it is, and grey at or below it', () => {
    for (const ref of ['Average', 'Standard deviation', 'Percentile'] as const) for (const show of ['Level', 'Change %']) {
      const o: any = F.dv_open_interest(B, { ref, show, ref_len:50, ref_sd:1, ref_pct:90 }), v = show === 'Level' ? o.oi : o.change; let green = 0, grey = 0;
      v.forEach((x: number | null, i: number) => { if (x === null) { expect(o.hit[i]).toBeNull(); return } const want = o.up[i] !== null && x > o.up[i] ? 1 : 0; expect(o.hit[i], `${ref} ${show} ${i}`).toBe(want); want ? green++ : grey++ });
      expect(Math.min(green, grey), `${ref} ${show}`).toBeGreaterThan(3);
    }
    const a: any = F.dv_open_interest(B, { ref_avg:7 }), w = D.oi.slice(0, 40).filter((x: any) => x !== null).slice(-7); expect(a.up[39]).toBeCloseTo(w.reduce((x: number, y: number) => x + y, 0) / 7, 6); expect(a.lo.every((x: any) => x === null)).toBe(true);
    expect((F.dv_open_interest({ C:[5, 5, 5, 5], D:{ ...D, oi:[5, 5, 5, 5], c:[1, 1, 1, 1] } } as any, { ref_avg:3 }) as any).hit).toEqual([0, 0, 0, 0]);       // equal to its line is not above it
  });
  it('Z-score: the distance from the mean of the last days, on any timeframe, with the rows before the chart\'s first candle', () => {
    const z = (more: any, p: any) => F.dv_ls_zscore({ C:D.c, D:{ ...D, ...more } } as any, p) as any, want = (w: number[]) => { const m = w.reduce((a, y) => a + y, 0) / w.length; return [(w[w.length - 1] - m) / Math.sqrt(w.reduce((a, y) => a + (y - m) ** 2, 0) / w.length), m] };
    const o = z({}, { days:4 }), i = 300, [score, mean] = want(D.ls.slice(i - 95, i + 1));                       // 4 days of hours: 96 candles
    expect(o.z[i]).toBeCloseTo(score, 6); expect(o.mean[i]).toBeCloseTo(mean, 9); expect([o.z[94], o.z[95] === null]).toEqual([null, false]);
    expect([o.up[i], o.lo[i], z({}, { days:4, sd:1.5 }).up[i]]).toEqual([2, -2, 1.5]); expect(o.bar[i]).toBe((score >= 0 ? 0 : 2) + (Math.abs(score) > 2 ? 1 : 0));
    const early = z({ lsBefore:D.ls.slice(0, 95) }, { days:4 }); expect(early.z[0]).not.toBeNull(); expect(early.z).toHaveLength(N);
    expect(z({ step:86400 * 7 }, { days:30 }).z.findIndex((x: any) => x !== null)).toBe(19);                    // a week's candle: never fewer than 20
    const t0 = performance.now(), long = Array.from({ length:17_000 }, (_, k) => 1.5 + Math.sin(k / 90)); F.dv_ls_zscore({ C:long, D:{ ...D, ls:long, step:300 } } as any, {}); expect(performance.now() - t0).toBeLessThan(150);   // two months of 5 minutes, a window of 8,640
  });
  it('all accounts beside the top traders, both as the share that is long, and nothing for a top trader not published yet', () => {
    const o: any = F.dv_ls_top(B, {}); expect(o.all[7]).toBeCloseTo(100 * D.ls[7] / (1 + D.ls[7]), 9); expect(o.top[7]).toBeCloseTo(100 * D.tp[7] / (1 + D.tp[7]), 9); expect(o.top[395]).toBeNull();
    expect((F.dv_ls_top({ C:D.c, D:{ ...D, tp:undefined } } as any, {}) as any).top.every((x: any) => x === null)).toBe(true);   // a file from before the column
  });
  it('sum, change and turn as their names say', () => {
    const cum: any = F.dv_cvd_futures(B, { show:'Cumulative', unit:'USDT' }), oi: any = F.dv_open_interest(B, { change_len:5 }), liq: any = F.dv_liquidations(B, { unit:'Coins' }), ls: any = F.dv_long_short(B, { show:'Short %' }), pay: any = F.dv_funding(B, { show:'Paid rate', per:'A payment' }), year: any = F.dv_funding(B, {});
    expect([year.paid[0], year.paid[300]].map(x => +x.toFixed(9))).toEqual([10.95, 21.9]); expect(year.rate[300]).toBeCloseTo(D.fr[300] * 219000, 9);       // a year of 0.01 % each 8 and each 4 hours
    expect(cum.cvd[N - 1]).toBeCloseTo(D.fu.reduce((a: number, b: number) => a + b, 0), 0);
    expect(oi.change[20]).toBeCloseTo((D.oi[20] / D.oi[15] - 1) * 100, 9); expect(oi.change[8]).toBeNull();          // the candle 5 before has no reading
    expect(Object.is(liq.long[1], 0)).toBe(true); expect(liq.long[4]).toBe(-D.lo[4]); expect(liq.short[3]).toBe(D.sh[3]);
    expect(ls.ls[0] + 100 * D.ls[0] / (1 + D.ls[0])).toBeCloseTo(100, 9); expect(pay.paid[0]).toBeCloseTo(.01, 9);
    expect((F.dv_open_interest(B, { unit:'USDT' }) as any).oi[0]).toBe(D.oi[0] * D.c[0]);
    const flow: any = F.dv_oi_flow(B, { by:'Aggressive side' }), value: any = F.dv_oi_flow(B, { by:'Aggressive side', unit:'USDT' }), k = 20, began = D.oi[k - 1];         // each part in percent of what was open when the candle began, or its value
    expect([flow.xl[k], flow.xs[k], flow.yl[k], flow.ys[k]].map(v => +v.toFixed(9))).toEqual([D.xl[k], D.xs[k], -D.yl[k], -D.ys[k]].map(v => +(100 * v / began).toFixed(9)));
    expect(flow.open_l[k]).toBeCloseTo(flow.xl[k] + flow.xs[k], 9); expect(flow.close_l[k]).toBeCloseTo(flow.yl[k] + flow.ys[k], 9); expect([flow.open_s, flow.close_s]).toEqual([flow.xs, flow.ys]);
    expect(value.ys[k]).toBeCloseTo(-D.ys[k] * D.c[k], 9); expect([flow.xl[9], flow.open_l[9], value.ys[9], flow.xl[3]]).toEqual([null, null, null, null]); expect(value.xl[3]).not.toBeNull();   // no reading at the candle's end: no percent, still a value
    expect(Object.is(value.ys[7], 0)).toBe(true); expect(flow.xl[4]).toBeCloseTo(100 * D.xl[4] / (D.oi[4] - D.xl[4] - D.xs[4] + D.yl[4] + D.ys[4]), 9);       // the candle before has no reading: counted back from the parts
    /* UD1051 (the user 2026-12-30: "maybe diganti namanya dengan istilah umum"): the four usual names by their own definition, one for a candle, in percent of what was open before it */
    const by: any = F.dv_oi_flow(B, { by:'Price direction' }), usd: any = F.dv_oi_flow(B, { by:'Price direction', unit:'USDT' }), four: any = F.dv_oi_flow(B, { by:'Price direction', roll:4 }), seen = new Set<string>();
    const name = (i: number): string | null => { const [a, b, c, d] = [D.oi[i - 1], D.oi[i], D.c[i - 1], D.c[i]]; if ([a, b, c, d].some(x => x === null || x === undefined)) return null; return b === a || d === c ? 'none' : b > a ? d > c ? 'xl' : 'xs' : d < c ? 'yl' : 'ys' };
    for (let i = 0; i < N; i++) { const w = name(i), k4 = ['xl', 'xs', 'yl', 'ys'] as const; if (w === null) { expect(k4.map(x => by[x][i]), String(i)).toEqual([null, null, null, null]); continue }
      seen.add(w); for (const x of k4) { const size = x === w ? Math.abs(D.oi[i] - D.oi[i - 1]) : 0, s = x[0] === 'x' ? 1 : -1; expect(by[x][i], `${i} ${x}`).toBeCloseTo(s * 100 * size / D.oi[i - 1], 9); expect(usd[x][i]).toBeCloseTo(s * size * D.c[i], 6) }
      const back = [i - 3, i - 2, i - 1, i]; if (back.every(q => name(q) !== null)) expect(four.xl[i], String(i)).toBeCloseTo(100 * back.reduce((sum, q) => sum + (name(q) === 'xl' ? D.oi[q] - D.oi[q - 1] : 0), 0) / D.oi[i - 4], 9) }
    expect([...seen].filter(x => x !== 'none').sort()).toEqual(['xl', 'xs', 'yl', 'ys']); expect((F.dv_oi_flow(B, {}) as any).xl).toEqual(flow.xl); expect((REG as any[]).find(r => r.key === 'dv_oi_flow').params.find((q: any) => q.k === 'by').def).toBe('Price direction');      // named by nobody it is the reading of before; the Terminal names it
    expect((F.dv_short_interest(B, {}) as any).short).toEqual(ls.ls);                                           // the short side of the same accounts
  });
});

/* ---- the figures on the candles ---- */
const T0 = 1_798_329_600;                                    // 2026-12-27 00:00 UTC
const row = (k: number, more: Partial<Record<string, number | null>> = {}) => COLUMNS.map(n => n in more ? more[n]! : k);
const doc = (t: number[], f: (t: number) => (number | null)[], paid: [number, number][] = []) => ({ t, ...Object.fromEntries(COLUMNS.map((n, k) => [n, t.map(x => f(x)[k])])), paid:{ t:paid.map(p => p[0]), rate:paid.map(p => p[1]) } });

describe('the contract on the chart\'s candles', () => {
  it('sums the live candles over the published ones, and a longer candle that began before them stays the file\'s', () => {
    const r = new Rows(3600);
    r.addFile(doc([T0 - 7200, T0 - 3600, T0], () => row(100)));
    const live = Array.from({ length:18 }, (_, i) => [T0 - 1800 + i * 300, ...row(1, i === 17 ? { oi:null, ls:null } : { oi:i }).slice(0, COLUMNS.indexOf('tp'))]);        // the live rows carry no top traders
    expect(r.addLive(live, { t:[T0], rate:[2e-4] })).toBe(true); expect(r.addLive(live, { t:[T0], rate:[2e-4] })).toBe(false);
    const on = r.on([T0 - 7200, T0 - 3600, T0, T0 + 3600], false);
    expect(on.f).toEqual([100, 100, 12, null]); expect(on.oi).toEqual([100, 100, 16, null]); expect(on.tp).toEqual([100, 100, 100, null]);   // the file's, kept under a live candle
    expect(on.c[2]).toBe(1);
    expect(on.paid).toEqual([null, null, 2e-4, null]);
    r.addLive([[T0 + 300, ...row(5)]], null);                  // a corrected candle: its hour is summed again
    expect(r.on([T0], false).f).toEqual([16]);
    r.addFile(doc([T0 - 3600, T0], () => row(7)));             // the file that arrives after the live rows does not cover them
    expect(r.on([T0 - 3600, T0], false).f).toEqual([7, 16]);
  });
  it('reads who opened and who closed from the live candles as the files do, from the file\'s last reading on', () => {
    expect([positions(5, 1), positions(5, -1), positions(-5, -1), positions(-5, 1), positions(5, 0), positions(0, 1), positions(null, 1), positions(5, null), positions(0, null)]).toEqual([[5, 0, 0, 0], [0, 5, 0, 0], [0, 0, 5, 0], [0, 0, 0, 5], [0, 0, 0, 0], [0, 0, 0, 0], [null, null, null, null], [null, null, null, null], [0, 0, 0, 0]]);
    const part = (r: Rows, t: number[]) => { const on = r.on(t, false); return t.map((_, i) => [on.xl[i], on.xs[i], on.yl[i], on.ys[i]]) }, live = (t: number, oi: number | null, f: number) => [t, ...row(1, { oi, f }).slice(0, 10)];
    const given = [live(T0, 103, 1), live(T0 + 300, 110, -1), live(T0 + 600, null, 1), live(T0 + 900, 90, -1), live(T0 + 1200, 86, -1), live(T0 + 1500, 80, 1)];
    for (const [step, want] of [[300, [[3, 0, 0, 0], [0, 7, 0, 0], [null, null, null, null], [null, null, null, null], [0, 0, 4, 0], [0, 0, 0, 6]]], [3600, [[3, 7, 4, 6]]]] as [number, any][]) {
      const r = new Rows(step), at = want.map((_: any, i: number) => T0 + i * step), file = doc([T0 - step], () => row(9, { oi:100 }));
      r.addLive(given, null); r.addFile(file); expect(part(r, at), `${step}, the file second`).toEqual(want);
      const q = new Rows(step); q.addFile(file); q.addLive(given, null); expect(part(q, at), `${step}, the file first`).toEqual(want);
    }
    const r = new Rows(300); r.addLive(given, null); expect(part(r, [T0])).toEqual([[null, null, null, null]]);                                    // nothing before the first live candle
    r.addLive([live(T0 + 300, 100, -1)], null); expect(part(r, [T0 + 300])).toEqual([[0, 0, 3, 0]]);
    r.addLive([live(T0 + 600, 120, 1)], null); expect(part(r, [T0 + 600, T0 + 900])).toEqual([[20, 0, 0, 0], [0, 0, 30, 0]]);                        // the candle after a late reading is read again
  });
  it('carries what is still open for 3 days, each closing taking the same part of every lot, and counts what is at a loss', () => {
    const n = 1000, at = (i: number) => T0 + i * 300, oi = Array.from({ length:n }, (_, i) => 1000 + 40 * Math.sin(i / 9) + 25 * Math.sin(i / 2.3)), net = Array.from({ length:n }, (_, i) => Math.sin(i * 1.7)), c = Array.from({ length:n }, (_, i) => 50 + 5 * Math.sin(i / 60));
    const moved = oi.map((x, i) => i ? x - oi[i - 1] : null), got = trapped(oi.map((_, i) => ({ t:at(i), c:c[i], moved:moved[i], before:i ? oi[i - 1] : null, net:net[i] })));
    expect([got[862], got[863] === null]).toEqual([null, false]);
    for (const i of [863, 900, 999]) { const held: [number, number][][] = [[], []];
      for (let j = i - 863; j <= i; j++) { const [a, b, x, y] = positions(moved[j], net[j]) as number[]; if (a === null) continue; [[a, x], [b, y]].forEach(([open, shut], side) => { if (shut) held[side].forEach(l => { l[1] *= 1 - shut / oi[j - 1] }); if (open) held[side].push([c[j], open]) }) }
      const sum = (v: [number, number][]) => v.reduce((a, [p, k]) => a + p * k, 0), mean = (v: [number, number][]) => sum(v) / v.reduce((a, [, k]) => a + k, 0);
      expect(got[i]).toEqual([sum(held[0].filter(([p]) => p > c[i])), sum(held[1].filter(([p]) => p < c[i])), mean(held[0]), mean(held[1])].map(x => expect.closeTo(x, 6))) }
    /* laid over the file: the live candles' own once 3 days are known, the file's before */
    const live = oi.map((x, i) => [at(i), ...row(1, { c:c[i], f:net[i], oi:x }).slice(0, 13)]), r = new Rows(3600); r.addFile(doc([T0 - 3600, T0, T0 + 71 * 3600], () => row(7, { oi:1000 }))); r.addLive(live, null);
    const on = r.on([T0, T0 + 71 * 3600, T0 + 72 * 3600], false); expect([on.tl[0], on.el[0], on.xl[0] === 7]).toEqual([7, 7, false]); expect(on.el[1]).toBeCloseTo(got[863]![2]!, 6); expect(on.tl[2]).toBeCloseTo(got[875]![0]!, 6); expect(on.fv[2]).toBe(12);
    r.addLive([[at(900), ...row(1, { c:c[900], f:net[900], oi:oi[900] + 30 }).slice(0, 13)]], null); expect(r.on([at(996)], false).tl[0]).not.toBe(on.tl[2]);           // a corrected reading moves every candle after it
    const t0 = performance.now(); trapped(Array.from({ length:1728 }, (_, i) => ({ t:at(i), c:50, moved:Math.sin(i), before:1000, net:Math.cos(i * 1.9) }))); expect(performance.now() - t0).toBeLessThan(120);                                          // six days of live candles
  });
  it('a candle known in part has no figure of who bought, never the sum of the known part under its name (ERRORS M1521)', () => {
    const at = (n: string) => COLUMNS.indexOf(n as any), known = row(2), filled = row(3, { f:null, fu:null, fv:null, xl:null, xs:null, yl:null, ys:null }), s = sumRows([filled, known, known]);
    for (const n of ['f', 'fu', 'fv', 'xl', 'xs', 'yl', 'ys']) expect(s[at(n)], n).toBeNull(); for (const n of ['s', 'su', 'lo', 'sh']) expect(s[at(n)], n).toBe(7); expect(s[at('c')]).toBe(2);
    expect(sumRows([row(2), row(1, { c:null, f:null, fu:null, fv:null })])[at('f')]).toBe(2);                                                                     // no trade at all in a part: nothing is missing
    /* laid over the file from live candles, and every longer one; the trap waits until the unknown is a small part of what moved */
    const r = new Rows(3600), live = Array.from({ length:24 }, (_, i) => [T0 + i * 300, ...row(1, { oi:100 + i, ...(i === 3 ? { f:null, fu:null, fv:null } : {}) }).slice(0, 13)]); r.addLive(live, null);
    const on = r.on([T0, T0 + 3600], false); expect([on.f, on.fv, on.s]).toEqual([[null, 12], [null, 12], [12, 12]]); expect([on.xl[0], on.xl[1]]).toEqual([null, 12]);
    const lots = (gone: number) => trapped(Array.from({ length:1000 }, (_, i) => ({ t:T0 + i * 300, c:50, moved:1, before:1000, net:i >= 100 && i < 100 + gone ? null : 1 }))); expect([lots(10)[900] === null, lots(40)[900], lots(40)[999] === null]).toEqual([false, null, false]);
  });
  it('a hole in the live candles is no smaller sum: the file\'s row, or none (audit-3, A3-2)', () => {
    const live = (gone: (i: number) => boolean, more: (i: number) => any = () => ({})) => Array.from({ length:288 }, (_, i) => i).filter(i => !gone(i)).map(i => [T0 + i * 300, ...row(1, more(i)).slice(0, 13)]), hour = (h: number) => T0 + h * 3600, day = Array.from({ length:24 }, (_, h) => hour(h));
    /** a chart with every hour of the day, read at some of them */
    const at = (r: Rows, hours: number[]) => Object.fromEntries(Object.entries(r.on(day, false)).map(([k, v]) => [k, hours.map(h => v[h])]));
    const file = (futures: boolean, spot: boolean, t: number[] = []) => ({ ...doc(t, () => row(7)), every:{ futures, spot } });
    const r = new Rows(3600); r.addFile(file(true, true, [hour(2)])); r.addLive(live(i => (i >= 26 && i < 30) || i === 65 || i >= 282), null); const on = at(r, [2, 5, 6, 23]);
    expect([on.f, on.fv, on.lo]).toEqual([[7, null, 12, 6], [7, null, 12, 6], [7, null, 12, 6]]); expect(on.c[1]).toBe(1);                                              // hour 2 is the file's, 5 has a hole, 23 is running
    const quiet = new Rows(3600); quiet.addFile(file(false, false)); quiet.addLive(live(i => i % 3 === 1), null); expect(quiet.on([hour(3)], false).f).toEqual([8]);    // a coin nobody trades every 5 minutes
    const spotOf = (always: boolean, gone: (i: number) => boolean) => { const r = new Rows(3600); r.addFile(file(true, always)); r.addLive(live(() => false, i => gone(i) ? { s:null, su:null, sv:null } : {}), null); return [at(r, [3, 4, 23]).s, r.on([hour(3)], false).f] };
    expect(spotOf(true, i => i === 40 || i === 287)).toEqual([[null, 12, 11], [12]]);                                                                                   // the newest 5 minutes: spot's first trade is still to come
    expect(spotOf(false, i => i === 40)).toEqual([[11, 12, 12], [12]]);                                                                                                 // RAY and CVX: nobody traded in it
  });
  it('every live candle is asked for again now and then: a late fill is seen by a page that stays open (ERRORS M1523)', async () => {
    const asked: number[] = [], now = Date.now(); vi.useFakeTimers(); vi.setSystemTime(now);
    try { const c = new Contract('CRYPTO:X', '5m', async () => ({ contract:'X', docs:[] }), (async (_t: string, since: number) => { asked.push(since); return { rows:[[T0, ...row(1)]], paid:null, at:null } }) as any); await c.first; await (c as any).poll(); vi.setSystemTime(now + 601_000); await (c as any).poll(); await (c as any).poll(); expect(asked).toEqual([0, T0 - 1800, 0, T0 - 1800]); } finally { vi.useRealTimers() }
  });
  it('open interest\'s change is of the figure beside it, in its own unit (audit-5, F1)', () => {
    const E = { ...D, oi:line(() => 100), c:line(i => 100 - i / 10) }, o = (unit: string): any => F.dv_open_interest({ C:E.c, D:E } as any, { unit, change_len:12 }); expect([o('Coins').change[50], o('USDT').change[50]]).toEqual([0, expect.closeTo(100 * (95 / 96.2 - 1), 8)]);
  });
  it('the hours between two settlements, for the rate of a year', () => {
    { const r = new Rows(3600), t = Array.from({ length:12 }, (_, i) => T0 + i * 3600), d: any = doc(t, () => row(1), [[T0, 1e-4], [T0 + 28800, 1e-4]]); d.paid.h = [4, 4]; r.addFile(d); expect([r.on(t, false).gap[0], r.on(t, false).gap[9]]).toEqual([4, 4]) }      // the settlement between them is missing in the source: the hours are its own
    const r = new Rows(3600), day = Array.from({ length:30 }, (_, i) => T0 + i * 3600); r.addFile(doc(day, () => row(1), [[T0 - 28800, 1e-4], [T0, 1e-4], [T0 + 14400, 5e-5], [T0 + 18000, 1e-5]]));
    const g = r.on(day, false).gap; expect([g[0], g[3], g[4], g[5], g[29]]).toEqual([8, 8, 4, 1, 1]); const q = new Rows(3600); q.addFile(doc(day, () => row(1), [[T0, 1e-4], [T0 + 57600, 1e-4]])); expect([q.on(day, false).gap[1], q.on(day, false).gap[20]]).toEqual([null, 8]);
  });
  it('gives the rows of a coin without a price candle to the candle after them, and never changes a candle that has closed (UD1041, ERRORS M1695)', () => {
    const t = Array.from({ length:12 }, (_, i) => T0 + i * 300), r = new Rows(300), nth = (x: number) => (x - T0) / 300; r.addFile({ ...doc(t, x => row(nth(x), { f:nth(x) + 1, fu:10 * (nth(x) + 1), oi:100 + nth(x), lo:1 })), every:{ futures:true, spot:true } }); const seen = [0, 1, 4, 5, 9].map(i => t[i]), on = r.on(seen, false);
    expect([on.f, on.fu, on.lo]).toEqual([[1, 2, 3 + 4 + 5, 6, 7 + 8 + 9 + 10], [10, 20, 120, 60, 340], [1, 1, 3, 1, 4]]); expect([on.oi, on.c]).toEqual([[100, 101, 104, 105, 109], [0, 1, 4, 5, 9]]);        // what is summed, and what is read at the end
    for (let k = 1; k < seen.length; k++) { const then = r.on(seen.slice(0, k), false); expect(then.f).toEqual(on.f.slice(0, k)) }                                     // as it was read when each candle was the last
    const hole = new Rows(300); hole.addFile({ ...doc(t.filter((_, i) => i !== 4), x => row(nth(x), { f:1 })), every:{ futures:true, spot:true } }); expect(hole.on(seen, false).f).toEqual([1, 1, null, 1, 4]);        // its own row is missing: a hole, not a smaller sum
    const quiet = new Rows(300); quiet.addFile({ ...doc(t.filter((_, i) => i !== 4), x => row(nth(x), { f:1 })), every:{ futures:false, spot:false } }); expect(quiet.on(seen, false).f).toEqual([1, 1, 2, 1, 4]);
  });
  it('names a row by its columns, in their order, and says when the first one opens', () => { const r = new Rows(300); r.addFile(doc([T0 + 300, T0], () => COLUMNS.map((_, k) => k + 1))); expect(r.between(0, Infinity)).toEqual([T0, T0 + 300].map(t => ({ ...Object.fromEntries(COLUMNS.map((n, k) => [n, k + 1])), t })));
    expect(Object.keys(r.between(0, Infinity)[0])).toEqual([...COLUMNS, 't']); expect(r.begins()).toBe(T0); r.addFile(doc([T0 - 300], () => row(1))); expect([r.begins(), r.between(T0 - 300, T0 + 300).length]).toEqual([T0 - 300, 2]) });
  it('what is trapped is counted alone where it is asked for, and is the same there (ERRORS M1703)', () => {
    const n = 1000, rows = Array.from({ length:n }, (_, i) => ({ t:T0 + i * 300, c:50 + 5 * Math.sin(i / 30), moved:i ? 9 * Math.sin(i * 1.3) : null, before:1000 + 9 * Math.cos(i), net:Math.sin(i * 1.7) })), all = trapped(rows), part = trapped(rows, T0 + 990 * 300);
    expect(part.slice(990)).toEqual(all.slice(990)); expect(all.slice(990).every(x => x)).toBe(true); expect(part.slice(0, 990).every(x => x === null)).toBe(true); });
  /* audit of 2026-12-30 (agents_20261230-futures-audit) */
  const day = (more: (i: number) => any, n = 288) => Array.from({ length:n }, (_, i) => [T0 + i * 300, ...row(1, { oi:1000 + i, ls:1 + i / 1000, ...more(i) }).slice(0, 13)]);
  it('open interest that stopped coming is not the current one of a longer candle, and nothing is said of who opened (B3-1)', () => {
    const at = (step: number, more: (i: number) => any, n = 200) => { const r = new Rows(step); r.addFile({ ...doc([T0 - step], () => row(9, { oi:990 })), every:{ futures:true, spot:true } }); r.addLive(day(more, n), null); return r.on([T0 - T0 % step + (step === DAY ? 0 : Math.floor((n - 1) * 300 / step) * step)], false) };
    const gone = (from: number) => (i: number) => i >= from ? { oi:null, ls:null } : {};
    expect([at(DAY, gone(999)).oi, at(DAY, gone(999)).xl]).toEqual([[1199], [209]]);
    expect([at(DAY, gone(198)).oi, at(DAY, gone(197)).oi, at(DAY, gone(197)).ls]).toEqual([[1197], [1196], [expect.closeTo(1.196)]]);        // a reading follows its candle by up to a minute, and the source now and then by some more
    for (const step of [DAY, 14400]) { const r = at(step, gone(192)); for (const k of ['oi', 'ls', 'xl', 'xs', 'yl', 'ys', 'tl', 'ts', 'el', 'es'] as const) expect([k, r[k]]).toEqual([k, [null]]); expect(r.f[0]).toBeGreaterThan(0) }       // what was traded is known
    expect([at(DAY, i => i >= 100 ? { ls:null } : {}).oi, at(DAY, i => i >= 100 ? { ls:null } : {}).ls]).toEqual([[1199], [null]]);      // each reading by itself
    const back = at(DAY, i => i >= 100 && i < 190 ? { oi:null } : {}); expect(back.oi).toEqual([1199]);                                  // it came back
    const r = new Rows(DAY); r.addLive(day(gone(150)), null); expect(r.quietSince()).toEqual({ oi:T0 + 150 * 300, ls:T0 + 150 * 300 }); const w = new Rows(DAY); w.addLive(day(gone(286)), null); expect(w.quietSince()).toEqual({ oi:null, ls:null });
  });
  it('what open interest moved over a hole is unknown to the trap, as in the published files (B3-4)', () => {
    const n = 1000, oi = (i: number, hole: number[]) => i >= hole[0] && i < hole[1] ? null : 5000 + 300 * Math.sin(i / 40), rows = (hole: number[]) => Array.from({ length:n }, (_, i) => { const now = oi(i, hole), was = i ? oi(i - 1, hole) : null; let k = i - 1; while (k >= 0 && oi(k, hole) === null) k--;
      return { t:T0 + i * 300, c:50 + 3 * Math.sin(i / 25), moved:now === null || was === null ? null : now - was, over:now === null || was !== null || k < 0 ? null : now - oi(k, hole)!, before:was, net:Math.sin(i * 1.7) } });
    for (const { hole, at, expected } of TRAP.cases as any[]) { const got = trapped(rows(hole)); expect(at.map((i: number) => got[i]), String(hole)).toEqual(expected.map((e: any) => e && e.map((x: number) => expect.closeTo(x, 3)))) }       // the publisher's own answers (its test reads the same file)
    const r = new Rows(300); r.addLive(rows([900, 940]).map((x, i) => [x.t, ...row(1, { c:x.c, f:x.net, oi:oi(i, [900, 940]) }).slice(0, 13)]), null); expect(r.on([T0 + 999 * 300], false).tl).toEqual([null]);
  });
  it('the running rate is for the hours until the next settlement, the paid one for those before its own (B3-3)', () => {
    const r = new Rows(3600), t = Array.from({ length:12 }, (_, i) => T0 + (i - 4) * 3600), d: any = doc(t, () => row(1), [[T0 - 28800, 1e-4], [T0, 1e-4], [T0 + 14400, 5e-5]]); d.paid.h = [8, 8, 4]; r.addFile(d); const on = r.on(t, false);
    expect([on.gap[3], on.gap[4], on.gap[8]]).toEqual([8, 8, 4]); expect([on.due[3], on.due[4], on.due[7], on.due[8]]).toEqual([8, 4, 4, 4]);           // after the last one known: as it was
    const live = new Rows(3600); live.addFile({ ...doc(t, () => row(1)), paid:null }); live.addLive([], { t:[T0 - 28800, T0, T0 + 14400], rate:[1e-4, 1e-4, 5e-5] }); expect([live.on(t, false).due[4], live.on(t, false).gap[4]]).toEqual([4, 8]);
    const f = (F.dv_funding as any)({ C:t.map(() => 1), D:{ ...on, fr:t.map((_, i) => i < 4 ? 1e-4 : 5e-5) } }, {}); expect([f.rate[3], f.rate[4], f.rate[8]]).toEqual([10.95, 10.95, 10.95].map(x => expect.closeTo(x, 9)));
  });
  it('says how many minutes without a price candle are counted with a candle (A3-1-F7)', () => {
    const t = Array.from({ length:8 }, (_, i) => T0 + i * 300), r = new Rows(300); r.addFile(doc(t, () => row(1))); expect(r.on([0, 1, 4, 5].map(i => t[i]), false).with).toEqual([0, 0, 2, 0]);
  });
  it('the files are read again while yesterday\'s top traders are not in them, once an hour at most (B3-6)', async () => {
    const now = (T0 + DAY + 9 * 3600) * 1000, tp = COLUMNS.indexOf('tp'); vi.useFakeTimers(); vi.setSystemTime(now); let read = 0, there = false;
    try { const c = new Contract('CRYPTO:X', '1h', async () => { read++; const d: any = doc([T0 - 3600, T0 + 23 * 3600], () => row(9)); d.tp = [9, there ? 9 : null]; return { contract:'X', docs:[d] } }, async () => ({ rows:[[T0 + DAY, ...row(1)]], paid:null, at:null }) as any); await c.first; const end = c.listen(() => {});
      const later = async (minutes: number) => { vi.setSystemTime(Date.now() + minutes * 60_000); await (c as any).poll(); await Promise.resolve() }; await later(11); expect(read).toBe(1); await later(50); expect(read).toBe(2); there = true; await later(61); expect(read).toBe(3); await later(61); await later(61); expect(read).toBe(3);
      expect(c.on(['2026-12-27 23:00']).tp).toEqual([9]); end(); expect(tp).toBeGreaterThan(0) } finally { vi.useRealTimers() }
  });
  it('a service that falls silent is told once, and once that it is back; files that cannot be read are asked for as long as the page is there (A3-2, A3-10, A3-11)', async () => {
    const now = (T0 + 9 * 3600) * 1000; vi.useFakeTimers(); vi.setSystemTime(now); let at = now / 1000, broken = true, read = 0, told = 0;
    try { const c = new Contract('CRYPTO:X', '1h', async () => { read++; if (broken) throw new Error('away'); return { contract:'X', docs:[] } }, async () => ({ rows:[[T0, ...row(1)]], paid:null, at }) as any), end = c.listen(() => { told++ }); await c.first;
      const go = async (s: number, heard: boolean) => { await vi.advanceTimersByTimeAsync(s * 1000); if (heard) at = Date.now() / 1000; await (c as any).poll() };
      await go(5, true); await go(16, true); await go(61, true); expect(read).toBe(4); await go(50, true); expect(read).toBe(4); await go(61, true); expect(read).toBe(5); broken = false; await go(61, true); expect([read, c.state]).toEqual([6, 'ready']);
      told = 0; await go(60, false); expect([told, c.late]).toEqual([0, false]); await go(150, false); expect([told, c.late]).toEqual([1, true]); await go(20, false); expect(told).toBe(1); await go(20, true); expect([told, c.late]).toEqual([2, false]); end(); } finally { vi.useRealTimers() }
  });
  it('keeps the last reading of a candle and never a gap as a zero', () => {
    expect(sumRows([row(2), row(3, { oi:null, s:null })])).toEqual(row(5, { c:3, oi:2, ls:3, fr:3, tp:3, s:2, tl:3, ts:3, el:3, es:3 }));
    expect(sumRows([row(1, { s:null }), row(1, { s:null })])[COLUMNS.indexOf('s')]).toBeNull();
  });
  it('sums a week and a month from the days, the running one included, and shows what was paid last in it', () => {
    const r = new Rows(DAY), days = Array.from({ length:20 }, (_, i) => T0 - (20 - i) * DAY);
    r.addFile(doc(days, () => row(1), days.map(t => [t + 57_600, 1e-4 + (t - T0) / DAY * 1e-6])));
    r.addLive([[T0, ...row(3)]], null);
    const on = r.on([days[0], days[7], days[14]], true);
    expect(on.f).toEqual([7, 7, 9]); expect(on.paid[2]).toBeCloseTo(1e-4 - 1e-6, 12);
  });
  it('reads a candle\'s key on the coin\'s clock', () => { expect(startOf('2026-12-27')).toBe(T0); expect(startOf('2026-12-27 08:05')).toBe(T0 + 8 * 3600 + 300) });
  it('answers with the file and the live rows, tells its readers of a change only, and says when the live figures stand still', async () => {
    let asked: number[] = [], rows = [[T0, ...row(1)]];
    const c = new Contract('CRYPTO:X', '5m', async (_t, tf) => { expect(tf).toBe('5m'); return { contract:'XUSDT', docs:[doc([T0 - 300], () => row(9))] } }, async (_t, since) => { asked.push(since); return { rows, paid:{ t:[], rate:[] }, at:null } });
    let told = 0; const end = c.listen(() => { told++ });
    await c.first;
    expect([c.state, c.on(['2026-12-26 23:55', '2026-12-27 00:00']).f, told]).toEqual(['ready', [9, 1], 2]);
    const same = c.on(['2026-12-26 23:55', '2026-12-27 00:00']); expect(c.on(['2026-12-26 23:55', '2026-12-27 00:00'])).toBe(same);
    await (c as any).poll(); expect([told, asked]).toEqual([2, [0, T0 - 1800]]);
    rows = [[T0, ...row(2)]]; await (c as any).poll(); expect([told, c.on(['2026-12-27 00:00']).f]).toEqual([3, [2]]);
    expect(c.late).toBe(false); (c as any).made = Date.now() - 200_000; expect(c.late).toBe(true);
    end();
    const lost = new Contract('CRYPTO:X', '1h', async () => { throw new Error('away') }, async () => { throw new Error('away') });
    await lost.first; expect(lost.state).toBe('failed');
  });
  it('a reader that comes now and then gets the newest figures though nobody listens for them, and asks no more than once in a while (UD1045)', async () => {
    let asked = 0, rows = [[T0, ...row(1)]]; const c = new Contract('CRYPTO:X', '5m', async () => ({ contract:'XUSDT', docs:[] }), async () => { asked++; return { rows, paid:{ t:[], rate:[] }, at:null } }), at = () => c.on(['2026-12-27 00:00', '2026-12-27 00:05']).f;
    await c.first; expect([asked, at()]).toEqual([1, [1, null]]);
    rows = [[T0, ...row(1)], [T0 + 300, ...row(4)]]; await c.fresh(); expect([asked, at()]).toEqual([1, [1, null]]) /* a moment ago */;
    (c as any).askedAt = Date.now() - 6_000; const v = c.version; await Promise.all([c.fresh(), c.fresh()]); expect([asked, at(), c.version > v]).toEqual([2, [1, 4], true]);
    const end = c.listen(() => {}); (c as any).askedAt = 0; const n = asked; await c.fresh(); expect(asked).toBe(n) /* asked by itself every few seconds */; end();
  });
});
