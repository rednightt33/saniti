/* EXEC-ASSET-DERIVATIVES UD994 (the user 2026-12-28: "identify indikator yang sifatnya futures, tapi tidak ada rolling", "kenapa 3 days dan tidak ada opsi untuk atur rolling days-nya?"): the
   rolling settings and the limits that were fixed in the code, against a plain computation written another way */
import { describe, expect, it } from 'vitest';
import { DEFAULTS, F } from '../../src/calc/indicators';
import '../../src/app/lab/deriv/formulas';
import { heldOn, heldOver, type HeldRow } from '../../src/app/lab/deriv/held';
import { DAY, positions, Rows, trapped } from '../../src/data/derivatives';
import { derivHooks } from '../../src/app/derivHooks';
import { lacking, said } from '../../src/app/lab/deriv/index';
import REG from '../../src/app/lab/deriv/registry.json';

const rnd = (() => { let s = 11; return () => (s = s * 16807 % 2147483647) / 2147483647 })(), T0 = Date.UTC(2026, 11, 1) / 1000, N = 520;
const line = (f: (i: number) => number | null) => Array.from({ length:N }, (_, i) => f(i)), close = (a: any, b: number) => expect(a).toBeCloseTo(b, 6 - Math.ceil(Math.log10(Math.abs(b) + 1)));
const c: number[] = [100]; for (let i = 1; i < N; i++) c.push(c[i - 1] * (1 + (rnd() - .5) * .01));
const D: any = { c, f:line(() => (rnd() - .5) * 1e4), fu:line(() => (rnd() - .5) * 1e6), s:line(() => rnd() - .5), su:line(() => rnd() * 100 - 50), oi:[] as number[], ls:line(() => 1), fr:line(() => 0), lo:line(() => rnd() * 10), sh:line(() => rnd() * 10), paid:line(() => 0),
  xl:line(() => rnd() * 50), xs:line(() => rnd() * 40), yl:line(() => rnd() * 45), ys:line(() => rnd() * 30), fv:line(() => 2e6 + rnd() * 1e5), sv:line(() => 120 + rnd() * 9), tl:line(() => 1), ts:line(() => 1), el:line(() => 1), es:line(() => 1), step:3600 };
let open = 1e6; for (let i = 0; i < N; i++) D.oi.push(open += D.xl[i] + D.xs[i] - D.yl[i] - D.ys[i]);
const run = (key: string, p: any, d: any = D): any => F[key]({ C:d.c, D:d } as any, p), sum = (v: any[], i: number, n: number) => v.slice(i - n + 1, i + 1).reduce((a, x) => a + x, 0);

describe('rolling candles', () => {
  const R = 12, at = [R - 1, 60, 333, N - 1];
  it('are the total of the last candles up to this one, and 1 is the candle alone, as before', () => {
    const f = run('dv_cvd_futures', { unit:'USDT', roll:R }), s = run('dv_cvd_spot', { roll:R }), l = run('dv_liquidations', { roll:R }), t = run('dv_taker_futures', { roll:R }), v = run('dv_oi_flow', { by:'Aggressive side', unit:'USDT', roll:R }), o = run('dv_oi_flow', { by:'Aggressive side', roll:R });
    for (const i of at) {
      close(f.delta[i], sum(D.fu, i, R)); close(f.buyers[i], 50 + 50 * sum(D.fu, i, R) / sum(D.fv, i, R)); close(s.delta[i], sum(D.s, i, R));
      const usd = (k: string) => sum(D[k].map((x: number, j: number) => x * c[j]), i, R); close(l.short[i], usd('sh')); close(l.long[i], -usd('lo')); close(v.xl[i], usd('xl')); close(v.close_l[i], -usd('yl') - usd('ys'));
      close(t.buy[i], (sum(D.fv, i, R) + sum(D.fu, i, R)) / 2); close(t.pct[i], f.buyers[i]);
      const began = D.oi[i] - sum(D.xl, i, R) - sum(D.xs, i, R) + sum(D.yl, i, R) + sum(D.ys, i, R); close(o.xs[i], 100 * sum(D.xs, i, R) / began);
    }
    for (const x of [f.delta, l.short, o.xl, t.pct]) expect([x[R - 2], x[R - 1] === null]).toEqual([null, false]);
    for (const r of (REG as any[]).filter(x => x.key !== 'dv_exhaustion' /* counts five together from the start */ && x.params.some((q: any) => q.k === 'roll'))) { const { roll, ...without } = DEFAULTS[r.key] as any; expect(roll, r.id).toBe(1); expect(run(r.key, { roll:1 }), r.id).toEqual(run(r.key, without)) }
    expect(run('dv_cvd_futures', { show:'Cumulative', roll:R }).cvd).toEqual(run('dv_cvd_futures', { show:'Cumulative' }).cvd);
  });
  it('a candle that is not known leaves every total over it unknown; one nobody traded in adds nothing', () => {
    const hole = { ...D, fu:D.fu.map((x: number, i: number) => i === 200 ? null : x), su:D.su.map((x: number, i: number) => i === 200 ? null : x), sv:D.sv.map((x: number, i: number) => i === 200 ? null : x) };
    const f = run('dv_cvd_futures', { unit:'USDT', roll:R }, hole).delta; expect([199, 200, 200 + R - 1, 200 + R].map(i => f[i] === null)).toEqual([false, true, true, false]);
    const still = { ...hole, quiet:{ futures:true, spot:true } }, s = run('dv_cvd_spot', { unit:'USDT', roll:R }, still).delta; expect(s[200]).toBeNull(); close(s[205], sum(hole.su, 205, R)); close(run('dv_taker_spot', { roll:R }, still).pct[205], 50 + 50 * sum(hole.su, 205, R) / sum(hole.sv, 205, R));
    expect(run('dv_cvd_futures', { unit:'USDT', roll:R }, still).delta[205]).toBeNull();                             // the futures candle has a price: traded, and by whom is not known (M1521)
    const none = { ...still, c:c.map((x, i) => i === 200 ? null : x) }; close(run('dv_cvd_futures', { unit:'USDT', roll:R }, none).delta[205], sum(hole.fu, 205, R));
    const late = { ...still, su:hole.su.map((x: any, i: number) => i < 100 ? null : x) }; expect([100 + R - 2, 100 + R - 1].map(i => run('dv_cvd_spot', { unit:'USDT', roll:R }, late).delta[i] === null)).toEqual([true, false]);      // before the market began is not a quiet candle
  });
  it('the files say which market is quiet, and only of candles under an hour', () => {
    const rows = (step: number, every?: any) => { const r = new Rows(step); r.addFile({ t:[T0], c:[1], ...(every ? { every } : {}) }); return r.quiet() };
    expect([rows(300, { futures:true, spot:false }), rows(3600, { futures:true, spot:false }), rows(300)]).toEqual([{ futures:false, spot:true }, { futures:false, spot:false }, { futures:false, spot:false }]);
  });
  it('strength and absorption measure the total against totals, with every limit a setting', () => {
    const n = 80, pct = run('dv_taker_futures', { roll:R }).pct, o = run('dv_strength', { roll:R, big_len:n });
    for (const i of [200, N - 1]) { const w = pct.slice(i - n, i).map((x: number) => Math.abs(x - 50)); close(o.fut[i], (pct[i] - 50) / (w.reduce((a: number, x: number) => a + x, 0) / n)) } expect([o.fut[R - 1 + n - 1], o.fut[R - 1 + n] === null]).toEqual([null, false]);
    const p = { roll:R, big_len:n, big_pct:70, moved:80 }, a = run('dv_absorption', p), dots = run('dv_bubbles', p), x = (i: number) => sum(D.fu, i, R), y = (i: number) => 100 * (c[i] / c[i - R] - 1); let marked = 0;
    for (let i = n + 2 * R - 1; i < N; i++) { const w = Array.from({ length:n }, (_, j) => i - R - n + 1 + j), b = w.reduce((q, j) => q + x(j) * y(j), 0) / w.reduce((q, j) => q + x(j) ** 2, 0); if (b <= 0) { expect(a.usual[i]).toBeNull(); continue }
      const size = w.map(j => Math.abs(x(j))).sort((q, z) => q - z), f = (n - 1) * .7, edge = size[Math.floor(f)] + (size[Math.floor(f) + 1] - size[Math.floor(f)]) * (f % 1), big = Math.abs(x(i)) > edge && y(i) / (b * x(i)) < .8 ? 1 : 0;
      expect(a.big[i], String(i)).toBe(big); marked += big; close(a.usual[i], b * x(i)) }
    expect(marked).toBeGreaterThan(5); expect(a.usual[n + 2 * R - 2]).toBeNull(); expect(dots.shown).toEqual(a.big);
  });
});

describe('the trap over any number of days', () => {
  const n = 5 * 288, t = Array.from({ length:n }, (_, i) => T0 + i * 300), oi = t.map((_, i) => 1000 + 40 * Math.sin(i / 9) + 25 * Math.sin(i / 2.3)), net = t.map((_, i) => Math.sin(i * 1.7)), px = t.map((_, i) => Math.round(1e4 * (50 + 5 * Math.sin(i / 60))) / 1e4);
  const five: HeldRow[] = t.map((x, i) => { const [xl, xs, yl, ys] = positions(i ? oi[i] - oi[i - 1] : null, net[i]); return { t:x, end:x + 300, c:px[i], oi:oi[i], xl, xs, yl, ys } });
  it('is the published figure at 3 days, from the same 5 minutes', () => {
    const want = trapped(t.map((x, i) => ({ t:x, c:px[i], moved:i ? oi[i] - oi[i - 1] : null, before:i ? oi[i - 1] : null, net:net[i] }))), got = heldOver(five, 3);
    want.forEach((w, i) => { expect(got[i] === null, String(i)).toBe(w === null); if (w) [got[i]!.tl, got[i]!.ts, got[i]!.el!, got[i]!.es!].forEach((x, k) => expect(x).toBeCloseTo(w[k]!, 6)) });
  });
  it('counts 1, 2 and 4 days as a plain walk over the lots does', () => {
    for (const days of [1, 2, 4]) { const got = heldOver(five, days), i = n - 7, from = i - days * 288 + 1, lots: [number, number][][] = [[], []];
      for (let j = from; j <= i; j++) { const r = five[j], began = oi[j - 1]; [[r.xl!, r.yl!], [r.xs!, r.ys!]].forEach(([open, shut], k) => { if (shut) lots[k].forEach(l => { l[1] *= 1 - shut / began }); if (open) lots[k].push([r.c!, open]) }) }
      const usd = (v: [number, number][]) => v.reduce((a, [p, k]) => a + p * k, 0), mean = (v: [number, number][]) => usd(v) / v.reduce((a, [, k]) => a + k, 0);
      expect([got[i]!.tl, got[i]!.ts, got[i]!.el, got[i]!.es]).toEqual([usd(lots[0].filter(([p]) => p > px[i])), usd(lots[1].filter(([p]) => p < px[i])), mean(lots[0]), mean(lots[1])].map(x => expect.closeTo(x, 6)));
      expect([got[days * 288 - 2], got[days * 288 - 1] === null]).toEqual([null, false]) }
  });
  it('says nothing while too much of what moved has no known side, and reads older days from longer rows', () => {
    const blind = five.map((r, i) => i > 600 && i < 640 ? { ...r, xl:null, xs:null, yl:null, ys:null } : r), got = heldOver(blind, 1); expect([got[599] === null, got[650], got[640 + 288] === null]).toEqual([false, null, false]);
    const gap = heldOver([...five.slice(0, 600), ...five.slice(640)], 1); expect([gap[599] === null, gap[610]]).toEqual([false, null]);      // rows that are missing altogether, the same
    const hours: HeldRow[] = Array.from({ length:n / 12 }, (_, h) => { const v = five.slice(h * 12, h * 12 + 12), s = (k: 'xl') => v.some(r => r[k] === null) ? null : v.reduce((a, r) => a + r[k]!, 0); return { t:v[0].t, end:v[0].t + 3600, c:v[11].c, oi:v[11].oi, xl:s('xl'), xs:s('xs' as 'xl'), yl:s('yl' as 'xl'), ys:s('ys' as 'xl') } });
    const cut = 2 * 288, mixed = heldOn([...hours.slice(0, 48), ...five.slice(cut)], 1, t.slice(cut), t.slice(cut).map(x => x + 300)), whole = heldOver(five, 1).slice(cut); expect(mixed.tl[0]).not.toBeNull(); for (const i of [288, 700]) close(mixed.tl[i], whole[i]!.tl);
  });
  it('holds through years of closings and reads a year of hours at once', () => {
    const L = 17_000, rows: HeldRow[] = Array.from({ length:L }, (_, i) => ({ t:T0 + i * 3600, end:T0 + (i + 1) * 3600, c:100 + 10 * Math.sin(i / 50), oi:1000, xl:60, xs:40, yl:60, ys:40 })), t0 = performance.now(), got = heldOver(rows, 365); expect(performance.now() - t0).toBeLessThan(400);
    /* 6 % of the longs close every hour, a thousand times over: what is left settles at the same few lots */
    const i = L - 1; let want = 0; for (let j = 0; j < 800; j++) if (rows[i - j].c! > rows[i].c!) want += 60 * rows[i - j].c! * .94 ** j; expect(got[i]!.tl / want).toBeCloseTo(1, 9); expect(Number.isFinite(got[i]!.es)).toBe(true);
  });
  it('the indicator takes the published figure at 3 days and the page\'s own at any other', () => {
    const asked: number[] = [], d = { ...D, held:(days: number) => { asked.push(days); return { tl:D.c, ts:D.c, el:D.c, es:D.c } } }; run('dv_trap', {}, d); run('dv_trap', { days:3 }, d); expect(asked).toEqual([]);
    expect(run('dv_trap', { days:10 }, d).trap_s).toEqual(D.c); expect(asked).toEqual([10]); expect(run('dv_trap', { days:10 }, { ...D, held:() => null }).trap_s.every((x: any) => x === null)).toBe(true); expect(run('dv_trap', { days:10 }).trap_s[10 * 24]).not.toBeNull();
  });
});

describe('the trap, longs against shorts (the user 2026-12-28: "long dibagi short", "A dan B jadikan 1, bisa di opsikan")', () => {
  const l = [30e6, 10e6, 5e6, 7e6, 0, 0, null, 99e6, 1e6], s = [10e6, 30e6, 5e6, 0, 7e6, 0, 5, 1e6, 99e6], d = { ...D, c:l.map(() => 100), tl:l, ts:s, el:l, es:s }, o = run('dv_trap', {}, d);
  it('is the longs\' part of both, and how many times one side is the other, as far up as down', () => {
    expect(o.share.map((x: any) => x === null ? null : 50 + x)).toEqual([75, 25, 50, 100, 0, null, null, 99, 1]);
    expect(o.ratio.map((x: any) => x === null ? null : +(10 ** Math.abs(x) * Math.sign(x)).toFixed(6))).toEqual([3, -3, 0, 10, -10, null, null, 10, -10]); expect(o.ratio[0]).toBeCloseTo(-o.ratio[1], 12);        // it stops at 10, also where one side is nothing
  });
  it('is unusual at both ends of its own last candles, the same in both views', () => {
    const share = Array.from({ length:N }, (_, i) => i === 480 ? .99 : i === 490 ? .01 : .5 + .3 * Math.sin(i / 7)), x = run('dv_trap', { big_len:100, big_pct:95 }, { ...D, tl:share.map(v => v * 1e6), ts:share.map(v => (1 - v) * 1e6) });
    expect([x.tone[480], x.tone[490]]).toEqual([1, 3]); for (const i of [200, 311, 402]) expect(x.tone[i] < 2).toBe(share[i] >= .5);
  });
  it('names the side, the other view\'s figure and both amounts; nobody, where nobody is at a loss', () => {
    const api = { symbol:'CRYPTO:BTC', tf:'1h', live:false, keys:['2026-12-27 00:00'], run:() => ({}), again:() => true, hold:() => {}, view:() => [0, 0], hl:() => undefined, price:String } as any, def = derivHooks.def!((REG as any[]).find(r => r.key === 'dv_trap'), { inputs:[] }, api) as any;
    const pc = { show:'Long %', plot:'Histogram' }, x = { show:'Long ÷ short', plot:'Histogram' }, say = (i: number, p: any) => said('dv_trap', i, o, p, 99, 'ready', false, lacking('dv_trap', i, o, p));
    expect([say(0, pc), say(1, pc), say(3, x)]).toEqual(['<b class="up">More longs at a loss</b> · 3.0× · long 30.00M, short 10.00M', '<b class="down">More shorts at a loss</b> · 3.0× · long 10.00M, short 30.00M', '<b class="up">More longs at a loss</b> · 100.0% long · long 7.00M, short 0']);
    expect([say(5, pc), say(5, x), say(6, pc)]).toEqual(['Nobody', 'Nobody', 'No data on this candle']); expect(say(0, {})).toBe(say(0, { show:'USDT' }));                                       // an indicator saved before the choice was there
    expect([def.words(pc, 25), def.words(x, Math.log10(4.5)), def.words(x, -Math.log10(4.5)), def.words(x, 1), def.words({}, -5e6)]).toEqual(['75.0%', '4.5×', '4.5×', '>10×', '5.00M']);
    expect([def.axisFmt(pc, 40), def.axisFmt(pc, -40), def.axisFmt(x, 0), def.axisFmt(x, -.5), def.axisFmt(x, 1)]).toEqual(['90%', '10%', '1×', '3.2×', '10×']);
    expect([def.title(pc), def.title({ ...x, days:7 }), def.title({})]).toEqual(['Long/Short Trap (long, % of both, opened in 3 days, Binance)', 'Long/Short Trap (long ÷ short, opened in 7 days, Binance)', 'Long/Short Trap (opened in 3 days, USDT, Binance)']);
    const outs = (p: any) => def.outsOf(p).filter((q: any) => q.r !== 'state').map((q: any) => q.k); expect([outs({ plot:'Histogram' }), outs(pc), outs(x), outs({ ...pc, plot:'Line' }), outs({ ...x, plot:'Line' })]).toEqual([['trap_l', 'trap_s'], ['share'], ['ratio'], ['share_l'], ['ratio_l']]);
  });
});

describe('what the pane says of them', () => {
  const api = { symbol:'CRYPTO:BTC', tf:'1h', live:false, keys:['2026-12-27 00:00'], run:() => ({}), again:() => true, hold:() => {}, view:() => [0, 0], hl:() => undefined, price:String } as any;
  const def = (key: string, inputs: any[] = []) => derivHooks.def!((REG as any[]).find(r => r.key === key), { inputs }, api), title = (key: string, p: any) => def(key).title(p);
  it('the name says how many candles or days', () => {
    expect([title('dv_oi_flow', { unit:'USDT', roll:12 }), title('dv_oi_flow', { unit:'% of OI', roll:12 }), title('dv_cvd_futures', { show:'Per candle', unit:'Coins', roll:12 }), title('dv_cvd_futures', { show:'Cumulative', unit:'Coins', roll:12 }), title('dv_liquidations', { unit:'USDT', roll:12 }), title('dv_liquidations', { unit:'USDT' })])
      .toEqual(['Open Interest Flow (by aggressor, USDT, total of 12 candles, Binance)', 'Open Interest Flow (by aggressor, total of 12 candles, Binance)', 'CVD Futures (total of 12 candles, BTC, Binance)', 'CVD Futures (BTC, Binance)', 'Liquidated (USDT, total of 12 candles, Binance)', 'Liquidated (USDT, Binance)']);
    expect([title('dv_taker_spot', { show:'Buyers %', roll:6 }), title('dv_taker_spot', { show:'Flow share', roll:6 }), title('dv_taker_spot', { show:'Imbalance' }), title('dv_taker_spot', { show:'Net (USDT)', roll:6 }), title('dv_taker_spot', { show:'Value (USDT)', roll:6 }), title('dv_taker_spot', { show:'Value (USDT)', roll:1 }), title('dv_strength', { roll:6 }), title('dv_absorption', { roll:6 }), title('dv_bubbles', { roll:6 }), title('dv_bubbles', {})])
      .toEqual(['Taker Buy/Sell Spot (flow share, bought % of the volume of 6 candles, Binance)', 'Taker Buy/Sell Spot (flow share, bought % of the volume of 6 candles, Binance)', 'Taker Buy/Sell Spot (imbalance, % of volume, Binance)', 'Taker Buy/Sell Spot (net, USDT, total of 6 candles, Binance)', 'Taker Buy/Sell Spot (USDT, total of 6 candles, Binance)', 'Taker Buy/Sell Spot (USDT per candle, Binance)', 'HAKA/HAKI Strength (futures + spot, total of 6 candles, Binance)', 'Absorption (USDT, total of 6 candles, futures, Binance)', 'Absorption Bubbles (USDT, total of 6 candles, futures, Binance)', 'Absorption Bubbles (USDT, futures, Binance)']);
    expect([title('dv_trap', {}), title('dv_trap', { days:1 }), title('dv_trap', { days:14 })]).toEqual(['3 days', '1 day', '14 days'].map(x => `Long/Short Trap (opened in ${x}, USDT, Binance)`));
    expect(said('dv_trap', 0, { trap_l:[-9], trap_s:[2], big_l:[0], big_s:[0], in_l:[90], in_s:[80], px:[87.3] }, { days:14 }, 3, 'ready', false)).toContain('all longs of 14 days averaged 90');
  });
  it('a candle that has its data and no figure says which is missing', () => {
    expect([lacking('dv_absorption', 0, { net:[5], ret:[1] }, { roll:12 }), lacking('dv_absorption', 0, { net:[null], ret:[1] }, { roll:12 }), lacking('dv_oi_flow', 0, {}, { roll:12 }), lacking('dv_oi_flow', 0, {}, { roll:1 }), lacking('dv_cvd_futures', 0, {}, { roll:12, show:'Cumulative' }), lacking('dv_ls_top', 0, {}, {})])
      .toEqual(['Price did not follow the flow in the candles before: no usual move to compare with', 'Part of the last 12 candles is not known', 'Part of the last 12 candles is not known', '', '', '']);
    /* the last candle: its own words when it has closed, none while it runs (then: read when it closes) */
    expect([lacking('dv_absorption', 0, { net:[5], ret:[1] }, { roll:1 }, true), lacking('dv_absorption', 0, { net:[null], ret:[null] }, { roll:12 }, true), lacking('dv_oi_flow', 0, {}, { roll:12 }, true)]).toEqual(['Price did not follow the flow in the candles before: no usual move to compare with', '', '']);
  });
  it('every one that counts per candle can roll, the levels cannot, and a cumulative CVD does not ask', () => {
    const has = (k: string) => (REG as any[]).filter(r => r.params.some((q: any) => q.k === k)).map(r => r.key);
    expect(has('roll')).toEqual(['dv_cvd_futures', 'dv_cvd_spot', 'dv_liquidations', 'dv_oi_flow', 'dv_taker_futures', 'dv_taker_spot', 'dv_strength', 'dv_absorption', 'dv_bubbles', 'dv_exhaustion']); expect(has('days')).toEqual(['dv_ls_zscore', 'dv_trap']);
    const roll = def('dv_cvd_futures', [{ key:'roll' }]).inputs[0]; expect([roll.when({ show:'Per candle' }), roll.when({ show:'Cumulative' })]).toEqual([true, false]); expect(def('dv_oi_flow', [{ key:'roll' }]).inputs[0].when({})).toBe(true);
    for (const r of REG as any[]) for (const q of r.params.filter((x: any) => /^(roll|days|big_len|big_pct|moved)$/.test(x.k))) { expect(q.max, `${r.id} ${q.k}: any number`).toBeUndefined(); expect(q.type).not.toBe('enum') }
  });
});
