/* EXEC-ASSET-DERIVATIVES: the formulas of DV01-DV10 against a plain computation written another way, and the contract's figures on the candles */
import { describe, expect, it } from 'vitest';
import { DEFAULTS, F } from '../../src/calc/indicators';
import { measure } from '../../src/app/lab/deriv/formulas';
import { COLUMNS, Contract, DAY, Rows, positions, sumRows, startOf } from '../../src/data/derivatives';
import REG from '../../src/app/lab/deriv/registry.json';

const N = 400, rnd = (() => { let s = 7; return () => (s = s * 16807 % 2147483647) / 2147483647 })();
const line = (f: (i: number) => number | null) => Array.from({ length:N }, (_, i) => f(i));
const D: any = { c:line(i => 100 + i % 9), f:line(() => (rnd() - .5) * 1e9), fu:line(() => (rnd() - .5) * 1e11), s:line(() => rnd() - .5), su:line(() => rnd() * 100 - 50), oi:line(i => i % 50 === 3 ? null : 1e6 + rnd() * 1e3),
  ls:line(() => .5 + rnd()), fr:line(() => (rnd() - .4) * 1e-4), lo:line(i => i % 4 ? 0 : rnd() * 10), sh:line(i => i % 3 ? 0 : rnd() * 10), paid:line(() => 1e-4), tp:line(i => i > 390 ? null : 1 + rnd()), xl:line(i => i === 9 ? null : rnd() * 50), xs:line(i => i === 9 ? null : rnd() * 40), yl:line(i => i === 9 ? null : rnd() * 45), ys:line(i => i === 9 ? null : i % 7 ? rnd() * 30 : 0), step:3600, lsBefore:[] };
const B: any = { C:D.c, T:line(i => i), D };
const rows = (REG as any[]).filter(r => /^dv_/.test(r.key));

describe('the indicators', () => {
  it('are the registry\'s: the defaults, every output, and nothing without a contract', () => {
    expect(rows.map(r => r.id)).toEqual(['DV01', 'DV02', 'DV03', 'DV04', 'DV05', 'DV06', 'DV07', 'DV08', 'DV09', 'DV10']);
    for (const r of rows) {
      expect(DEFAULTS[r.key]).toEqual(Object.fromEntries(r.params.map((q: any) => [q.k, q.def])));
      const out: any = F[r.key](B, DEFAULTS[r.key]), none: any = F[r.key]({ C:D.c } as any, {});
      for (const o of r.outs) { expect(out[o.k], `${r.id} ${o.k}`).toHaveLength(N); expect(none[o.k].every((v: any) => v === null), `${r.id} ${o.k}`).toBe(true) }
    }
  });
  it('read a candle and the ones before it only', () => {
    const cut = 250, short: any = { C:D.c.slice(0, cut), D:Object.fromEntries(Object.entries(D).map(([k, v]: any) => [k, v.slice?.(0, cut) ?? v])) };
    for (const r of rows) for (const ref of ['Standard deviation', 'Percentile', 'Off']) for (const show of r.params.find((q: any) => q.k === 'show')?.opts ?? [undefined]) {
      const p = { ...DEFAULTS[r.key], ref, ref_len:60, ...(show ? { show } : {}) }, whole: any = F[r.key](B, p), part: any = F[r.key](short, p);
      for (const k of Object.keys(whole)) whole[k].slice(0, cut).forEach((v: number | null, i: number) => v === null ? expect(part[k][i]).toBeNull() : expect(part[k][i]).toBeCloseTo(v, 6 - Math.ceil(Math.log10(Math.abs(v) + 1))));
    }
  });
  it('every setting offered changes the figure', () => {
    for (const r of rows) for (const q of r.params) {
      const base = { ...DEFAULTS[r.key], ref_len:60, days:3, ...(q.k === 'ref_sd' ? { ref:'Standard deviation' } : q.k === 'ref_pct' ? { ref:'Percentile' } : q.k === 'ref_len' ? { ref:'Percentile' } : q.k === 'ref_avg' ? { ref:'Average' } : {}) }, was = JSON.stringify(F[r.key](B, base));
      if (q.k !== 'plot') for (const v of q.type === 'enum' ? q.opts.filter((o: string) => o !== (base as any)[q.k]) : [q.k === 'ref_pct' ? 80 : q.k === 'days' ? 5 : (base as any)[q.k] + q.step]) expect(JSON.stringify(F[r.key](B, { ...base, [q.k]:v })) !== was, `${r.id} ${q.k} ${v}`).toBe(true);
    }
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
    const cum: any = F.dv_cvd_futures(B, { show:'Cumulative', unit:'USDT' }), oi: any = F.dv_open_interest(B, { change_len:5 }), liq: any = F.dv_liquidations(B, {}), ls: any = F.dv_long_short(B, { show:'Short %' }), pay: any = F.dv_funding(B, { show:'Paid rate' });
    expect(cum.cvd[N - 1]).toBeCloseTo(D.fu.reduce((a: number, b: number) => a + b, 0), 0);
    expect(oi.change[20]).toBeCloseTo((D.oi[20] / D.oi[15] - 1) * 100, 9); expect(oi.change[8]).toBeNull();          // the candle 5 before has no reading
    expect(Object.is(liq.long[1], 0)).toBe(true); expect(liq.long[4]).toBe(-D.lo[4]); expect(liq.short[3]).toBe(D.sh[3]);
    expect(ls.ls[0] + 100 * D.ls[0] / (1 + D.ls[0])).toBeCloseTo(100, 9); expect(pay.paid[0]).toBeCloseTo(.01, 9);
    expect((F.dv_open_interest(B, { unit:'USDT' }) as any).oi[0]).toBe(D.oi[0] * D.c[0]);
    const flow: any = F.dv_oi_flow(B, {}), value: any = F.dv_oi_flow(B, { unit:'USDT' }), k = 20, began = D.oi[k] - D.xl[k] - D.xs[k] + D.yl[k] + D.ys[k];         // each part in percent of what was open when the candle began, or its value
    expect([flow.xl[k], flow.xs[k], flow.yl[k], flow.ys[k]].map(v => +v.toFixed(9))).toEqual([D.xl[k], D.xs[k], -D.yl[k], -D.ys[k]].map(v => +(100 * v / began).toFixed(9)));
    expect(flow.open_l[k]).toBeCloseTo(flow.xl[k] + flow.xs[k], 9); expect(flow.close_l[k]).toBeCloseTo(flow.yl[k] + flow.ys[k], 9); expect([flow.open_s, flow.close_s]).toEqual([flow.xs, flow.ys]);
    expect(value.ys[k]).toBeCloseTo(-D.ys[k] * D.c[k], 9); expect([flow.xl[9], flow.open_l[9], value.ys[9], flow.xl[3]]).toEqual([null, null, null, null]); expect(value.xl[3]).not.toBeNull();   // no reading at the candle's end: no percent, still a value
    expect(Object.is(value.ys[7], 0)).toBe(true);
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
    expect([positions(5, 1), positions(5, -1), positions(-5, -1), positions(-5, 1), positions(5, 0), positions(0, 1), positions(null, 1)]).toEqual([[5, 0, 0, 0], [0, 5, 0, 0], [0, 0, 5, 0], [0, 0, 0, 5], [0, 0, 0, 0], [0, 0, 0, 0], [null, null, null, null]]);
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
  it('keeps the last reading of a candle and never a gap as a zero', () => {
    expect(sumRows([row(2), row(3, { oi:null, s:null })])).toEqual(row(5, { c:3, oi:2, ls:3, fr:3, tp:3, s:2 }));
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
});
