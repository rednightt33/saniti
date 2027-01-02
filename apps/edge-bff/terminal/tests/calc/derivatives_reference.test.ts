/* EXEC-ASSET-DERIVATIVES UD1030 (the user 2026-12-29: "indikator absorption ini kenapa belum ada standard deviation percentile dan lain-lain ya?", "Semuanya harus ada sih kotak kayak gini",
   "kalau applicable"): the Reference line on every futures indicator it fits, against a plain computation written another way */
import { describe, expect, it } from 'vitest';
import { DEFAULTS, F } from '../../src/calc/indicators';
import '../../src/app/lab/deriv/formulas';
import { derivHooks } from '../../src/app/derivHooks';
import { said, unreadWhy } from '../../src/app/lab/deriv/index';
import { migrateParams } from '../../src/data/typeChoice';
import REG from '../../src/app/lab/deriv/registry.json';

const rnd = (() => { let s = 23; return () => (s = s * 16807 % 2147483647) / 2147483647 })(), N = 620, line = (f: (i: number) => number | null) => Array.from({ length:N }, (_, i) => f(i));
const c: number[] = [100]; for (let i = 1; i < N; i++) c.push(c[i - 1] * (1 + (rnd() - .5) * .01));
const D: any = { c, f:line(() => (rnd() - .5) * 1e4), fu:line(() => (rnd() - .5) * 1e6), s:line(() => rnd() - .5), su:line(() => rnd() * 100 - 50), oi:[] as number[], ls:line(() => .8 + rnd()), fr:line(() => (rnd() - .4) * 1e-4), lo:line(i => i % 3 ? rnd() * 10 : 0), sh:line(i => i % 4 ? rnd() * 10 : 0), paid:line(() => 1e-4), tp:line(() => 1 + rnd()),
  xl:line(() => rnd() * 50), xs:line(() => rnd() * 40), yl:line(() => rnd() * 45), ys:line(() => rnd() * 30), fv:line(() => 2e6 + rnd() * 1e5), sv:line(() => 120 + rnd() * 9), tl:line(() => rnd() ** 4 * 1e6), ts:line(() => rnd() ** 4 * 1e6), el:line(() => 100), es:line(() => 100), gap:line(() => 8), step:3600, lsBefore:[] };
let open = 1e6; for (let i = 0; i < N; i++) { D.oi.push(open += D.xl[i] + D.xs[i] - D.yl[i] - D.ys[i]); D.fu[i] += (c[i] / (c[i - 1] ?? 100) - 1) * 4e7 }       // the price follows the flow, so that there is a usual move
const run = (key: string, p: any): any => F[key]({ C:c, D } as any, p), close = (a: any, b: number) => expect(a).toBeCloseTo(b, 6 - Math.ceil(Math.log10(Math.abs(b) + 1)));
/** the line over the last n values up to i, in the plain way */
const over = (v: number[], i: number, p: any) => { const n = p.ref === 'Average' ? p.ref_avg : p.ref_len, w = v.slice(i - n + 1, i + 1), mean = w.reduce((a, x) => a + x, 0) / n; if (p.ref === 'Average') return mean; if (p.ref === 'Standard deviation') return mean + p.ref_sd * Math.sqrt(w.reduce((a, x) => a + (x - mean) ** 2, 0) / n);
  const s = [...w].sort((a, b) => a - b), f = (n - 1) * p.ref_pct / 100, g = Math.floor(f); return s[g] + (s[Math.min(n - 1, g + 1)] - s[g]) * (f - g) };
const REFS = [{ ref:'Average', ref_avg:20 }, { ref:'Percentile', ref_pct:90, ref_len:80 }, { ref:'Standard deviation', ref_sd:1.5, ref_len:60 }], AT = [200, 333, 480, N - 1];
const own = REG as any[], api = { symbol:'CRYPTO:BTC', tf:'1h', live:false, keys:['2026-12-27 00:00'], run:() => ({}), again:() => true, hold:() => {}, view:() => [0, 0], hl:() => undefined, price:String } as any;
const def = (key: string, inputs: any[] = []) => derivHooks.def!(own.find(r => r.key === key), { inputs }, api) as any;

describe('the reference line', () => {
  it('is offered by every futures indicator it fits, with the same choices and any number', () => {
    const without = own.filter(r => !r.params.some((q: any) => q.k === 'ref')).map(r => r.key); expect(without).toEqual(['dv_ls_zscore', 'dv_entry', 'dv_inventory', 'dv_inventory_price', 'dv_exhaustion', 'dv_breakout', 'dv_liq_levels']);       // one is a distance in standard deviations itself, the others count a period
    for (const r of own.filter(x => !without.includes(x.key))) { const q = Object.fromEntries(r.params.map((x: any) => [x.k, x])); expect(q.ref.opts, r.id).toEqual(['Off', 'Average', 'Percentile', 'Standard deviation', ...(/^dv_(absorption|bubbles)$/.test(r.key) ? ['Bollinger Bands'] : [])]); for (const k of ['ref_avg', 'ref_pct', 'ref_sd', 'ref_len']) expect(q[k] && q[k].max === undefined, `${r.id} ${k}`).toBe(true);
      if (r.key !== 'dv_bubbles') expect(r.outs.filter((o: any) => o.mute).map((o: any) => o.k), r.id).toEqual(r.key === 'dv_absorption' ? ['up', 'lo', 'mid'] : ['up', 'lo']) }
  });
  /* UD1121 (the user 2026-12-31: "Kalau dia di luar band, warnanya jangan orange, tapi warnanya seperti liquidated USDT nih, which is lebih pekat", "Semua futures"), against the lines as they are drawn */
  it('a bar is full beyond the drawn line and pale within it, in its own colour, in every futures indicator: no orange, no switch', () => {
    const TOTAL: Record<string, string> = { up_f:'up_s', up_s:'up_s', dn_f:'dn_s', dn_s:'dn_s', open_l:'open_l', open_s:'open_l', close_l:'close_l', close_s:'close_l' }, wrong: any[] = [], full: Record<string, Set<string>> = {}; let seen = 0, lit = 0;
    for (const reg of own.filter(x => x.params.some((q: any) => q.k === 'ref') && x.key !== 'dv_bubbles')) { const q = def(reg.key, reg.params.map((x: any) => ({ key:x.k, def:x.def }))); expect(q.inputs.some((x: any) => /color|contrast/i.test(`${x.key} ${x.label}`)), reg.id).toBe(false); expect(reg.info).not.toMatch(/oranye di luar|Contrast/);
      for (const R of REFS) for (const show of (reg.params.find((x: any) => x.k === 'show')?.opts ?? [undefined]).filter((x: any) => x !== 'Imbalance' /* its colour is the money (tests/calc/flow_views.test.ts) */ && x !== 'Flow and %' /* no line beside it (tests/lab/absorption_flow.test.ts) */)) for (const plot of ['Histogram', 'Line']) for (const of of reg.key === 'dv_ls_top' ? ['All accounts', 'Top traders'] : [undefined]) {
        const pa = { ...DEFAULTS[reg.key], ...(show ? { show } : {}), ...(of ? { ref_of:of } : {}), plot, ...R }, old = { ...pa, ref_color:true }, o = run(reg.key, pa), outs = q.outsOf(pa); expect(q.outsOf(old), 'a chart saved with the switch on').toEqual(outs); expect(JSON.stringify(outs)).not.toContain('ffa500');
        if (plot === 'Line') { expect(outs.filter((x: any) => x.palette), `${reg.id}: a line is one colour`).toEqual([]); continue }
        for (const x of outs.filter((y: any) => y.r === 'histogram')) { const at = `${reg.id} ${show} ${R.ref} ${x.k}`; if (of === 'Top traders') { expect(x.palette, at).toBeUndefined(); continue }      // the line is of the other figure
          expect(x.palette, at).toBeTruthy(); expect(outs.some((y: any) => y.k === x.paletteFrom), `${at}: ${x.paletteFrom} reaches the drawing`).toBe(true); const mark = o[x.paletteFrom], v = o[TOTAL[x.k] ?? x.k]; (full[reg.key] ??= new Set()).add(x.palette.filter((_: string, i: number) => i % 2).join()); if (reg.key === 'dv_absorption' || show === 'Long ÷ short') continue;      // held below; clipped at 10x
          for (let i = 0; i < N; i++) { if (v[i] === null || !v[i] && !x.contrast) continue; const up = o.up[i], lo = o.lo[i], one = R.ref === 'Average' && x.palette.length === 4 && /bar|tone|paint/.test(x.paletteFrom) && /taker|trap/.test(reg.key), two = R.ref !== 'Average' && !/far_|big_|bar_/.test(x.paletteFrom) && !x.contrast;
            const want = up === null && lo === null ? 0 : one ? +(v[i] >= 0 ? v[i] > up : v[i] < up) : two ? +(v[i] > up || lo !== null && v[i] < lo) : /far_|big_|bar_/.test(x.paletteFrom) ? +(v[i] > 0 && up !== null && v[i] > up || v[i] < 0 && lo !== null && v[i] < lo) : +(v[i] > up);
            seen++; lit += want; const is = mark[i] % 2; if (is !== want && Math.min(Math.abs(v[i] - up), Math.abs(v[i] - (lo ?? Infinity))) > 1e-6 * Math.max(1, Math.abs(v[i]))) wrong.push([at, i, v[i], up, lo, mark[i]]) } } } }
    expect(wrong.slice(0, 5)).toEqual([]); expect(seen).toBeGreaterThan(30_000); expect(lit).toBeGreaterThan(3_000);
    expect(Object.fromEntries(['dv_strength', 'dv_oi_flow', 'dv_liquidations', 'dv_long_short', 'dv_short_interest', 'dv_ls_top', 'dv_taker_spot'].map(k => [k, [...full[k]].sort()]))).toEqual({ dv_strength:['#089981', '#62bfae', '#f23645', '#f78a94'], dv_oi_flow:['#089981', '#f23645'], dv_liquidations:['#089981', '#f23645'], dv_long_short:['#475569'], dv_short_interest:['#b45309'], dv_ls_top:['#0070f3'], dv_taker_spot:['#089981', '#089981,#f23645', '#f23645'] });
    /* without a line every bar has its one colour, the spot's its own */
    const plain = (key: string) => def(key).outsOf({ ...DEFAULTS[key], ref:'Off' }).filter((x: any) => x.r === 'histogram').map((x: any) => [x.k, x.palette, x.colors[0]]); expect(plain('dv_strength')).toEqual([['up_s', undefined, '#62bfae'], ['up_f', undefined, '#089981'], ['dn_s', undefined, '#f78a94'], ['dn_f', undefined, '#f23645']]); expect(plain('dv_oi_flow').map((x: any) => x[2])).toEqual(['#089981', '#f23645', '#a5d8cf', '#f8b4ba']);
  });
  it('of two sizes stands on either side of zero, each over its own', () => {
    for (const p of REFS) {
      const l = run('dv_liquidations', p), o = run('dv_oi_flow', { ...p, by:'Aggressive side', unit:'USDT' }), t = run('dv_trap', p), v = run('dv_taker_futures', { ...p, show:'Value (USDT)' }), s = run('dv_strength', { ...p, big_len:50 });
      const usd = (a: any[], b?: any[]) => a.map((x, i) => (x + (b ? b[i] : 0)) * c[i]), sum = (sign: number) => D.fv.map((x: number, i: number) => (x + sign * D.fu[i]) / 2);
      for (const i of AT) for (const [got, up, lo] of [[l, usd(D.sh), usd(D.lo)], [o, usd(D.xl, D.xs), usd(D.yl, D.ys)], [t, D.ts, D.tl], [v, sum(1), sum(-1)], [s, s.up_s, s.dn_s.map((x: any) => x === null ? null : -x)]]) { close(got.up[i], over(up as number[], i, p)); close(got.lo[i], -over(lo as number[], i, p)) }
    }
  });
  it('of a comparison stands around its middle, and marks the same candles in both views of the trap', () => {
    for (const p of REFS) { const t = run('dv_taker_spot', p), pct = D.sv.map((v: number, i: number) => 50 + 50 * D.su[i] / v), a = run('dv_trap', { ...p, show:'Long %' }), b = run('dv_trap', { ...p, show:'Long ÷ short' }), part = D.tl.map((x: number, i: number) => 100 * x / (x + D.ts[i]));
      for (const i of AT) { close(t.up[i], over(pct, i, p) - 50); const y = Math.min(100, over(part, i, p)); close(a.up[i], y - 50); const far = Math.log10(y / (100 - y)); if (Math.abs(far) < 1) close(b.up[i], far); else expect(b.up[i]).toBeNull(); /* past 10x, where the bars stop, no line is drawn: every bar at that end stood at its height, beyond it or not (A3-1-F6) */ } expect(a.tone).toEqual(b.tone); if (p.ref !== 'Average') expect(t.lo[AT[0]]).toBeLessThan(t.up[AT[0]]) }
    const top = run('dv_ls_top', { ...REFS[1] }), all = run('dv_ls_top', { ...REFS[1], ref_of:'All accounts' }); for (const i of AT) { close(top.up[i], over(top.top, i, REFS[1])); close(all.up[i], over(all.all, i, REFS[1])) }
  });
  it('of absorption is one size for both directions; without it the two limits mark as before, and the bubbles mark the same candles', () => {
    const off = run('dv_absorption', {}), limits = run('dv_absorption', { big_pct:60, moved:90 }); expect(off.up.every((x: any) => x === null)).toBe(true); expect(limits.big.filter((x: any) => x === 1).length).toBeGreaterThan(off.big.filter((x: any) => x === 1).length);
    for (const q of REFS) { const p = { ...q, big_len:100 }, a = run('dv_absorption', p), size = a.took.map((x: any) => x === null ? null : Math.abs(x)), from = size.findIndex((x: any) => x !== null), i = N - 1; expect(from).toBeGreaterThan(99); close(a.up[i], over(size, i, p)); expect(a.lo[i]).toBe(-a.up[i]); expect(run('dv_bubbles', p).shown).toEqual(a.big); expect(a.big).toEqual(size.map((x: any, k: number) => x === null ? null : a.up[k] !== null && x > a.up[k] ? 1 : 0));
      expect(run('dv_absorption', { ...p, big_pct:60, moved:90 }).big).toEqual(a.big) }                                                  // the two limits rest while a line marks
  });
  it('of absorption can be Bollinger Bands (UD1146): the bars as they stand on either side of zero, their own average and spread, this candle counted in; marked is a bar beyond the band on its own side of zero', () => {
    for (const q of [{}, { ref_avg:20, ref_sd:2 }, { ref_avg:7, ref_sd:1 }, { ref_avg:50, ref_sd:2.5, roll:4 }]) { const p = { ref:'Bollinger Bands', big_len:100, ...q }, n = q.ref_avg ?? 20, k = q.ref_sd ?? 2, a = run('dv_absorption', p), seen: number[] = [], at = { up:0, down:0, weak:0 };
      a.took.forEach((x: number | null, i: number) => { if (x === null) { expect([a.big[i], a.up[i]]).toEqual([null, null]); return } seen.push(x); if (seen.length < n) { expect([a.big[i], a.up[i], a.lo[i], a.mid[i]]).toEqual([0, null, null, null]); return }
        const w = seen.slice(-n), m = w.reduce((s, y) => s + y, 0) / n, sd = Math.sqrt(w.reduce((s, y) => s + (y - m) ** 2, 0) / n); close(a.up[i], m + k * sd); close(a.lo[i], m - k * sd); close(a.mid[i], m); const far = x > 0 ? x > m + k * sd : x < 0 && x < m - k * sd; expect(a.big[i], `${JSON.stringify(q)} ${i}`).toBe(+far); if (far) at[x > 0 ? 'up' : 'down']++; else if (x > 0 ? x < m - k * sd : x < 0 && x > m + k * sd) at.weak++ });
      expect(Math.min(at.up, at.down), JSON.stringify(at)).toBeGreaterThan(q.ref_avg === 50 ? 3 : 8); expect(run('dv_bubbles', p).shown).toEqual(a.big); expect(run('dv_absorption', { ...p, big_pct:60, moved:90 }).big).toEqual(a.big) }
    const p = { ...DEFAULTS.dv_absorption, plot:'Histogram', ref:'Bollinger Bands' }, d = def('dv_absorption'), lines = (x: any) => d.outsOf(x).filter((o: any) => o.mute).map((o: any) => o.k); expect([lines(p), lines({ ...p, ref:'Standard deviation' }), lines({ ...p, plot:'Line' }), lines({ ...p, ref:'Off' })]).toEqual([['up', 'lo', 'mid'], ['up', 'lo'], ['up', 'lo', 'mid'], []]);
    expect(d.keys(p).map((x: any) => x[2])).toEqual(['Beli ditahan penjual, di luar band', 'Beli ditahan, di dalam band', 'Jual ditahan pembeli, di luar band', 'Jual ditahan, di dalam band']);
    const raw = run('dv_absorption', { ...p, big_len:100 }), text = (i: number) => said('dv_absorption', i, raw, p, N - 1, 'ready', false).replace(/<[^>]*>/g, ''), first = raw.took.findIndex((x: any) => x !== null), hit = raw.big.findIndex((x: any) => x === 1); expect(text(hit)).toMatch(/^(Selling|Buying) absorbed, beyond the band · /); expect([unreadWhy('dv_absorption', raw, p, first + 3), unreadWhy('dv_absorption', raw, p, first + 19)]).toEqual(['not measured yet: the reference line needs 20 candles (4 so far)', '']);
  });
  it('a bar is in full colour exactly where it stands beyond the line drawn, in every indicator and view', () => {
    let seen = 0, full = 0; const views = (r: any) => (r.params.find((q: any) => q.k === 'show')?.opts ?? [undefined]).filter((x: any) => x !== 'Imbalance' && x !== 'Flow and %');
    for (const r of own.filter(x => ['dv_liquidations', 'dv_trap', 'dv_taker_futures', 'dv_taker_spot', 'dv_absorption'].includes(x.key))) for (const show of views(r)) for (const q of [{ ref:'Off' }, ...REFS]) {
      const p = { ...DEFAULTS[r.key], ...q, big_len:100, plot:'Histogram', ...(show ? { show } : {}) }, raw = run(r.key, p), outs = def(r.key).outsOf(p), bars = outs.filter((o: any) => o.r === 'histogram'); expect(outs.some((o: any) => o.mute), `${r.id} ${show} ${q.ref}`).toBe(q.ref !== 'Off');
      if (r.key === 'dv_absorption' && q.ref === 'Off') continue;
      for (const o of bars) for (let i = 150; i < N; i++) { const v = raw[o.k][i], state = raw[o.paletteFrom][i]; if (v === null || !v || state === null || o.k === 'ratio' && Math.abs(v) === 1) continue;      // at 10× the bar and its line both stop
        const is = state % 2 === 1, past = q.ref === 'Off' || raw.up[i] !== null && (/^(paint|ntone)$/.test(o.paletteFrom) && q.ref !== 'Average' ? v > raw.up[i] + 1e-9 || v < raw.lo[i] - 1e-9 : v > 0 ? v > raw.up[i] + 1e-9 : v < (raw.lo[i] ?? raw.up[i]) - 1e-9); seen++; if (is) full++; if (is !== past) expect(`${r.id} ${show} ${q.ref} ${o.k} ${i}: ${v} ${raw.up[i]} ${raw.lo[i]}`).toBe(is) }
    }
    expect(seen).toBeGreaterThan(15_000); expect(full).toBeGreaterThan(1000);
  });
  it('a layout saved before keeps its numbers under the new names, and its colours without any', () => {
    const reg = (key: string) => own.find(r => r.key === key).params; expect(migrateParams({ big_pct:85, big_len:150, plot:'Line' }, reg('dv_trap'))).toEqual({ ref_pct:85, ref_len:150, plot:'Line' }); expect(migrateParams({ big_pct:85, ref_pct:90 }, reg('dv_taker_spot'))).toEqual({ ref_pct:90 });
    expect(migrateParams({ big_pct:85, big_len:200 }, reg('dv_absorption'))).toEqual({ big_pct:85, big_len:200 });                                               // there they are still settings of their own
    const t = run('dv_trap', {}), k = run('dv_taker_futures', {}), pct = D.fv.map((v: number, i: number) => 50 + 50 * D.fu[i] / v), q = { ref:'Percentile', ref_pct:95 };
    for (let i = 320; i < N; i++) { expect(t.big_l[i]).toBe(D.tl[i] > over(D.tl, i, { ...q, ref_len:300 }) ? 1 : 0); expect(k.big_b[i]).toBe(pct[i] > over(pct, i, { ...q, ref_len:100 }) ? 1 : 0) }
  });
});

describe('what the pane says of it', () => {
  const up = (t: string) => `<b class="up">${t}</b>`, down = (t: string) => `<b class="down">${t}</b>`, pc = { ref:'Percentile' }, avg = { ref:'Average', ref_avg:20 }, off = { ref:'Off' }, say = (key: string, raw: any, p: any) => said(key, 0, raw, p, 3, 'ready', false);
  it('names what is beyond its line, by the line that was chosen', () => {
    const trap = { trap_l:[-9], trap_s:[2], big_l:[1], big_s:[0], in_l:[90], in_s:[80], px:[87.3], share:[-30], ratio:[-.6], tone:[3] }; expect([pc, avg, off].map(p => say('dv_trap', trap, p).split(' · ')[0])).toEqual([up('Longs at a loss, unusually many'), up('Longs at a loss, above the average of 20'), up('Longs at a loss')]);
    expect([pc, avg, off].map(p => say('dv_trap', trap, { ...p, show:'Long %' }).split(' · ')[0])).toEqual([down('More shorts at a loss, unusual'), down('More shorts at a loss, below the average of 20'), down('More shorts at a loss')]);
    const tk = { pct:[40], share:[-10], buy:[1], sell:[-2], big_b:[0], big_s:[1] }; expect([pc, avg, off].map(p => say('dv_taker_futures', tk, { ...p, show:'Buyers %' }))).toEqual([down('Sellers ahead, unusual'), down('Sellers ahead, below the average of 20'), down('Sellers ahead')]); expect(say('dv_taker_futures', tk, { ...avg, show:'Value (USDT)' })).toBe(down('Sellers 60.0%, above the average of 20'));
    const ab = { took_l:[5], took_s:[0], took:[5], big:[1], net:[-22e6], ret:[-.7], usual:[-3] }; expect([pc, avg, off].map(p => say('dv_absorption', ab, p).split(' · ')[0])).toEqual([up('Selling absorbed, unusual'), up('Selling absorbed, above the average of 20'), up('Selling absorbed')]);
    const oi = { xl:[1], open_l:[1], far_a:[1], far_b:[1] }; expect([pc, avg, off, { ...pc, plot:'Line' }].map(p => say('dv_oi_flow', oi, p))).toEqual(['<b>Buildup unusually much</b> · <b>Closing unusually much</b>', '<b>Buildup above the average of 20</b> · <b>Closing above the average of 20</b>', '', '']);
    expect(say('dv_ls_top', { all:[60], top:[66], st:[1] }, { ...pc, ref_of:'Top traders' })).toBe(`Top traders ${up('unusually high')}`); expect(say('dv_ls_top', { all:[60], top:[66], st:[1] }, off)).toBe('');
  });
  it('shows a setting only where it does something', () => {
    const shown = (key: string, p: any) => def(key, own.find(r => r.key === key).params.map((q: any) => ({ key:q.k }))).inputs.filter((q: any) => !q.when || q.when(p)).map((q: any) => q.key).filter((k: string) => k !== 'legend');
    expect(shown('dv_absorption', { ...off })).toEqual(['show', 'plot', 'roll', 'ref', 'big_pct', 'moved', 'big_len']); expect(shown('dv_absorption', { ref:'Standard deviation' })).toEqual(['show', 'plot', 'roll', 'ref', 'ref_sd', 'ref_len', 'big_len']); expect(shown('dv_absorption', avg)).toEqual(['show', 'plot', 'roll', 'ref', 'ref_avg', 'big_len']); expect(shown('dv_absorption', { ref:'Bollinger Bands' })).toEqual(['show', 'plot', 'roll', 'ref', 'ref_avg', 'ref_sd', 'big_len']);
    expect(shown('dv_oi_flow', { ...pc, plot:'Line' })).toEqual(['plot', 'by', 'unit', 'roll']); expect(shown('dv_oi_flow', { ...pc, plot:'Histogram' })).toEqual(['plot', 'by', 'unit', 'roll', 'ref', 'ref_pct', 'ref_len']); expect(shown('dv_ls_top', off)).toEqual(['plot', 'ref']); expect(shown('dv_ls_top', pc)).toEqual(['plot', 'ref', 'ref_of', 'ref_pct', 'ref_len']);
    expect(def('dv_oi_flow').outsOf({ ...pc, plot:'Line' }).some((o: any) => o.mute)).toBe(false); expect(def('dv_trap').outsOf({ ...avg, plot:'Histogram' }).filter((o: any) => o.mute).map((o: any) => o.label)).toEqual(['Average line', 'Average line below zero']); expect(def('dv_trap').outsOf({ ...avg, show:'Long %' }).filter((o: any) => o.mute)).toHaveLength(1);
  });
  it('and its colours in words', () => {
    const keys = (key: string, p: any) => def(key).keys({ plot:'Histogram', ...p }).map((x: any) => x[2]);
    expect(keys('dv_absorption', pc)).toEqual(['Beli ditahan penjual, luar biasa', 'Beli ditahan, wajar', 'Jual ditahan pembeli, luar biasa', 'Jual ditahan, wajar']); expect(keys('dv_trap', off)).toEqual(['Long terjebak', 'Short terjebak']); expect(keys('dv_trap', avg)).toEqual(['Long terjebak, di atas rata-rata', 'Long terjebak, di bawahnya', 'Short terjebak, di atas rata-rata', 'Short terjebak, di bawahnya']);
    expect(keys('dv_strength', pc)).toEqual(['Futures HAKA', 'Spot HAKA', 'Futures HAKI', 'Spot HAKI', 'Pucat: wajar']); expect(keys('dv_strength', avg).at(-1)).toBe('Pucat: di bawah rata-rata'); expect(keys('dv_strength', off)).toEqual(['Futures HAKA', 'Spot HAKA', 'Futures HAKI', 'Spot HAKI']);
    expect(keys('dv_oi_flow', pc)).toEqual(['Long (atas dibuka, bawah ditutup)', 'Short', 'Pucat: wajar']); expect(keys('dv_long_short', pc)).toEqual(['Luar biasa tinggi atau rendah', 'Wajar']); expect(keys('dv_short_interest', avg)).toEqual(['Di atas rata-rata', 'Di bawahnya']);
    expect(keys('dv_ls_top', { ...pc, ref_of:'All accounts' })).toEqual(['Semua akun, luar biasa tinggi atau rendah', 'Semua akun, wajar', 'Top trader (besar posisi)']); expect(keys('dv_ls_top', { ...pc, ref_of:'Top traders' })).toEqual(['Semua akun (jumlah akun)', 'Top trader (besar posisi)']); expect(keys('dv_open_interest', { ...avg, show:'Level' })).toEqual(['Di atas rata-rata', 'Tidak di atas rata-rata']);
    expect(keys('dv_taker_spot', { ...avg, show:'Buyers %' })).toEqual(['Pembeli unggul, di atas rata-rata', 'Pembeli unggul', 'Penjual unggul, di bawah rata-rata', 'Penjual unggul']);
  });
});
