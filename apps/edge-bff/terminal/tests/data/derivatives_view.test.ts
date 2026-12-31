/* EXEC-ASSET-DERIVATIVES: what the legend says beside a figure, which lines a choice draws, and where the indicators are offered */
import { describe, expect, it } from 'vitest';
import { chartId, menuItems } from '../../src/app/indMenu';
import { derivHooks } from '../../src/app/derivHooks';
import { firstOf, gaugeOf, partly, said, unreadWhy, unusual } from '../../src/app/lab/deriv/index';
import { ALL_INPUTS, fits, inputsOf, needsOf } from '../../src/data/inputs';
import OWN from '../../src/app/lab/deriv/registry.json';
import INDICATORS from '../../src/data/indRegistry.json';
import FLOW from '../../src/data/flowRegistry.json';
import SHARES from '../../src/app/lab/shares/registry.json';
import menuSource from '../../src/app/indMenu.ts?raw';

const own = OWN as any[], reg = [...INDICATORS as any[], ...own], flow = { families:[], indicators:[] };
const M = (more: any) => inputsOf({ mode:'live', ohlc:[{ time:'2026-12-27', open:1, high:1, low:1, close:1 }], volume:[{ time:'2026-12-27', value:1 }], ...more } as any);
const api = { symbol:'CRYPTO:BTC', tf:'1h', live:false, keys:['2026-12-27 00:00'], run:() => ({}), again:() => true, hold:() => {}, view:() => [0, 0], hl:() => undefined, price:String } as any;

describe('the indicators of a perpetual contract', () => {
  it('are listed for a coin only, muted with the reason where it has no contract or no Binance spot pair', () => {
    const list = (more: any) => menuItems(reg, flow as any, M(more)).filter(i => /^DV/.test(i.id)).map(i => [i.id, i.why ? i.na : null]);
    expect(list({ later:{} })).toEqual([]);                                  // a stock
    expect(list({ market:{}, perpetual:{ contract:'BTCUSDT', spot:true } }).every(([, na]) => na === null)).toBe(true);
    expect(list({ market:{}, perpetual:{ contract:'XMRUSDT', spot:false } }).filter(([, na]) => na)).toEqual([['DV02', 'No Binance spot pair'], ['DV14', 'No Binance spot pair']]);
    expect(new Set(list({ market:{} }).map(([, na]) => na))).toEqual(new Set(['No futures data']));
    for (const r of own) expect(fits(needsOf({ reg:r }), M({ later:{} })), r.id).toBe(false);      // a saved list keeps them parked on a stock
  });
  it('ERRORS M1858: a row is added by its own id, where a coin\'s indicator and a share\'s have one name', () => {
    const shares = SHARES as any[], flows = { families:[...new Set([...(FLOW as any).families, ...shares.map(r => r.family)])], indicators:[...(FLOW as any).indicators, ...shares] }, rows = menuItems(reg, flows as any, new Set([...ALL_INPUTS, 'asset', 'perp', 'perpSpot'] as any)).filter(i => i.kind !== 'Base'), ids = rows.map(chartId);
    expect(new Set(ids).size).toBe(rows.length); const of = (id: string) => chartId(rows.find(i => i.id === id)!);
    expect(['DV16', 'DV20', 'DV21', 'FL901', 'FL902', 'FL903', 'I01', 'FL17'].map(of)).toEqual(['dv_absorption', 'dv_exhaustion', 'dv_breakout', 'FL901', 'FL902', 'FL903', 'sma', 'FL17']);
    expect(rows.filter((r, k) => rows.findIndex(x => x.name === r.name) !== k).length).toBeGreaterThan(0);    // names do repeat: they are for reading, not for finding
    expect(menuSource).not.toMatch(/byName/);
  });
  it('draw the lines of the choice, the band only with a measure, and name themselves by it', () => {
    const def = (key: string) => derivHooks.def!(reg.find(r => r.key === key), { inputs:[] }, api);
    const drawn = (key: string, p: any) => def(key).outsOf(p).filter((o: any) => o.r !== 'state').map((o: any) => o.k);
    expect(drawn('dv_cvd_futures', { show:'Per candle', plot:'Histogram', ref:'Off' })).toEqual(['delta']);
    expect(drawn('dv_open_interest', { show:'Level', ref:'Percentile' })).toEqual(['oi', 'up', 'lo']); expect(drawn('dv_open_interest', { show:'Level', ref:'Average' })).toEqual(['oi', 'up']);
/* every figure in both forms, whatever Show says (the user 2026-12-27) */
    const shape = (key: string, p: any) => def(key).outsOf({ ref:'Off', ...p }).filter((o: any) => o.r !== 'state').map((o: any) => o.r);
    for (const r of own.filter(x => x.zone === 'panel' && !/^dv_(inventory|exhaustion|breakout)$/.test(x.key))) for (const show of r.params.find((q: any) => q.k === 'show')?.opts ?? [undefined]) for (const [plot, form] of [['Histogram', 'histogram'], ['Line', 'line']]) {
      const got = shape(r.key, { show, plot }); expect(new Set(got), `${r.id} ${show} ${plot}`).toEqual(new Set(r.key === 'dv_ls_top' ? [form, 'line'] : [form])); expect(got, r.id).toHaveLength(r.key === 'dv_oi_flow' ? 4 : r.key === 'dv_strength' ? (plot === 'Line' ? 2 : 4) : /liquidations|ls_top|absorption/.test(r.key) || r.key === 'dv_trap' && show === 'USDT' || show === 'Value (USDT)' ? 2 : 1) }
    expect(own.map(r => r.params.find((q: any) => q.k === 'plot')?.def)).toEqual([...Array(5).fill('Histogram'), 'Line', 'Line', 'Histogram', 'Line', 'Histogram', 'Histogram', undefined, ...Array(4).fill('Histogram'), undefined, undefined, undefined, undefined, undefined]);
    expect(drawn('dv_bubbles', {})).toEqual(['held']);
    for (const r of own.filter(x => !/^dv_(entry|inventory)/.test(x.key))) for (const o of def(r.key).outsOf({ plot:'Line', ref:'Average' })) if (o.r === 'line') expect(o.palette, `${r.id}: a line is one colour`).toBeUndefined();
    expect(def('dv_open_interest').outsOf({ show:'Level', ref:'Average' }).map((o: any) => o.label).slice(0, 2)).toEqual(['Open interest', 'Average line']);
    const contrast = (key: string, p: any) => !!def(key).outsOf({ plot:'Histogram', ...p })[0].contrast;       // green above the line, grey not (FL34)
    expect([contrast('dv_open_interest', { show:'Level', ref:'Standard deviation' }), contrast('dv_long_short', { show:'Ratio', ref:'Average' }), contrast('dv_cvd_futures', { show:'Cumulative', ref:'Percentile' }), contrast('dv_cvd_futures', { show:'Per candle', ref:'Average' })]).toEqual([true, true, true, true]);
    expect([contrast('dv_cvd_futures', { show:'Per candle', ref:'Standard deviation' }), contrast('dv_funding', { show:'Paid rate', ref:'Percentile' }), contrast('dv_open_interest', { show:'Level', ref:'Off' }), contrast('dv_liquidations', { ref:'Average' })]).toEqual([false, false, false, false]);
    const ink = (key: string, o: string, v: number, raw: any = {}) => def(key).inkOf({ kind:'hist', o:{ k:o, contrast:!!raw.hit } }, 0, v, raw);
    expect([ink('dv_cvd_spot', 'delta', -1), ink('dv_cvd_spot', 'cvd_b', -1), ink('dv_long_short', 'ls_b', 1.2), ink('dv_open_interest', 'oi', 5, { hit:[1] })]).toEqual(['var(--red)', null, null, 'var(--green)']);
    expect(drawn('dv_liquidations', { plot:'Histogram', ref:'Percentile' })).toEqual(['short', 'long', 'up', 'lo']); expect(drawn('dv_liquidations', { plot:'Histogram', ref:'Off' })).toEqual(['short', 'long']);
    expect(def('dv_open_interest').title({ show:'Level', unit:'Coins' })).toBe('Open Interest (BTC, Binance)');
    expect(def('dv_cvd_spot').title({ show:'Per candle', unit:'USDT' })).toBe('CVD Spot (per candle, USDT, Binance)');
    expect([1234567, -45678, 9999, .5, -.00251, 0].map(def('dv_cvd_spot').format)).toEqual(['1.23M', '−45.68K', '9,999', '0.50', '−0.0025', '0']);
    expect(['A payment', 'A year'].map(per => def('dv_funding').words({ per }, -.0051))).toEqual(['−0.0051%', '−0.01%']); expect([def('dv_funding').title({ per:'A year' }), def('dv_funding').guidesFor({ per:'A year' }, [0, 10.95]), def('dv_funding').guidesFor({ per:'A payment' }, [0, 10.95])]).toEqual(['Funding Rate (running, % a year, Binance)', [0, 10.95], [0]]); expect(derivHooks.def!(reg[0], {}, api)).toBeNull();
    expect(def('dv_funding').scaleOf({ o:{ k:'rate' }, kind:'hist' }, { minValue:2, maxValue:3 })).toEqual({ minValue:0, maxValue:3 }); expect(def('dv_funding').scaleOf({ o:{ mute:true } }, {})).toBeNull(); expect(def('dv_cvd_futures').scaleOf({ o:{ k:'cvd_b' }, kind:'hist' }, { minValue:0, maxValue:200 }, () => ({ minValue:100, maxValue:200 })).minValue).toBe(82);     // from the lowest in view, not from 0
  });
  it('open as the user set them (2026-12-27): a black 1 px band without its fill', () => {
    for (const r of own.filter(x => x.fill)) { const band = r.outs.filter((o: any) => o.mute);
      expect(band.map((o: any) => [o.vis, o.w, o.colors[0]]), r.id).toEqual(Array(2).fill([true, 1, '#000000'])); expect(r.fillOff, r.id).toBe(true) }
  });
  it('the Z-score says the ratio it stands for, and the top traders that they are a day late', () => {
    const raw = { z:[-2.4, 1], ls:[1.39, 2], mean:[2.5, 1.5] }, p = { sd:2, days:30 };
    expect(said('dv_ls_zscore', 0, raw, p, 1, 'ready', false)).toBe('<b class="down">Fewer longs than usual</b> · ratio 1.39, usually 2.50'); expect(said('dv_ls_zscore', 1, raw, p, 1, 'ready', false)).toBe('<b>About as usual</b> · ratio 2.00, usually 1.50');
    expect([0, 1].map(i => said('dv_ls_top', i, { all:[60, 61], top:[66, null] }, {}, 1, 'ready', false))).toEqual(['', 'Top traders follow a day later']);
    const def = (key: string) => derivHooks.def!(reg.find(r => r.key === key), { inputs:[] }, api);
    expect([def('dv_long_short').guidesFor({ show:'Ratio' }, [1]), def('dv_long_short').guidesFor({ show:'Long %' }, [1, 40])]).toEqual([[1], [50, 40]]);
    expect(def('dv_ls_zscore').scaleOf({ o:{ mute:true } }, { minValue:2, maxValue:2 })).toEqual({ minValue:2, maxValue:2 }); expect(def('dv_ls_zscore').format(-1.67)).toBe('−1.7');
  });
  it('Open Interest Flow names each part by its own figure and colour (the user 2026-12-27)', () => {
    const def = derivHooks.def!(reg.find(r => r.key === 'dv_oi_flow'), { inputs:[] }, api), pc = { unit:'% of OI', plot:'Histogram' }, usd = { ...pc, unit:'USDT' }, raw = { open_l:[1], open_s:[.3], close_l:[-.5], close_s:[-.1], xl:[.7], xs:[.3], yl:[-.4], ys:[-.1] };
    const bars = def.outsOf(pc).map((o: any) => ({ o, kind:'hist' }));
    expect(bars.map((b: any) => [b.o.label, b.o.colors[0], def.words(pc, def.figure(b, 0, raw) ?? raw[b.o.k as 'xl'][0])])).toEqual([['Long buildup', '#089981', '0.7%'], ['Short buildup', '#f23645', '0.3%'], ['Long unwinding', '#a5d8cf', '0.4%'], ['Short covering', '#f8b4ba', '0.1%']]);
    expect(def.outsOf({ ...pc, plot:'Line' }).map((o: any) => [o.k, o.label])).toEqual([['xl', 'Long buildup'], ['xs', 'Short buildup'], ['yl', 'Long unwinding'], ['ys', 'Short covering']]); expect(def.figure({ o:{ k:'xl' } }, 0, raw)).toBeNull();
    expect([def.title(pc), def.title(usd)]).toEqual(['Open Interest Flow (by aggressor, per candle, Binance)', 'Open Interest Flow (by aggressor, USDT per candle, Binance)']);
    expect([-.034, .0012, 0, 12.34].map(v => def.words(pc, v))).toEqual(['0.03%', '<0.01%', '0.0%', '12.3%']); expect(def.words(usd, -2.5e6)).toBe('2.50M');
    expect([-10, .5, 0].map(v => def.axisFmt(pc, v))).toEqual(['−10.0%', '0.50%', '0%']); expect(def.scaleOf({ o:{ k:'open_l' }, kind:'hist' }, { minValue:2, maxValue:3 })).toEqual({ minValue:0, maxValue:3 });
    expect([said('dv_oi_flow', 0, raw, pc, 1, 'ready', false), said('dv_oi_flow', 0, { open_l:[null] }, pc, 1, 'ready', false)]).toEqual(['', 'No data on this candle']);
    /* by the way of the price a candle is one of the four: the others are left out, and what made it so is said (UD1051) */
    const by = { ...pc, by:'Price direction', roll:1 }, one = (o: any) => ({ open_l:[0], open_s:[0], close_l:[0], close_s:[0], xl:[0], xs:[0], yl:[0], ys:[0], ...o }), covering = one({ ys:[-.3], close_l:[-.3], close_s:[-.3] });
    expect(bars.filter((b: any) => !def.omit(b, 0, covering, by)).map((b: any) => b.o.label)).toEqual(['Short covering']); expect(bars.filter((b: any) => !def.omit(b, 0, covering, { ...by, roll:12 }))).toHaveLength(4); expect(bars.filter((b: any) => !def.omit(b, 0, covering, pc))).toHaveLength(4);
    expect([covering, one({ xl:[1] }), one({ xs:[1] }), one({ yl:[-1] }), one({})].map(x => said('dv_oi_flow', 0, x, by, 1, 'ready', false))).toEqual(['futures price up, open interest down', 'futures price up, open interest up', 'futures price down, open interest up', 'futures price down, open interest down', 'futures price or open interest did not move']);
  });
  it('every pane names its colours at its bottom left, whatever is chosen, and can put them away (the user 2026-12-27)', () => {
    for (const r of own) { const def = derivHooks.def!(r, { inputs:[] }, api), all = (q: string) => r.params.find((x: any) => x.k === q)?.opts ?? [undefined];
      if (r.zone !== 'panel') { expect(def.keys, r.id).toBeUndefined(); expect(r.params.some((q: any) => q.k === 'legend')).toBe(false); continue }
      expect(r.params.at(-1)).toMatchObject({ k:'legend', def:'Show', opts:['Show', 'Hide'] });
      for (const show of all('show')) for (const plot of all('plot')) for (const ref of all('ref')) { const p = { show, plot, ref }, keys = def.keys(p), outs = def.outsOf(p), at = `${r.id} ${show} ${plot} ${ref}`;
        expect(keys.length, at).toBeGreaterThan(0);
        for (const [k, i, text] of keys) { const o = outs.find((x: any) => x.k === k); expect(o, `${at} ${k}`).toBeTruthy(); expect(o.mute, at).toBeFalsy(); expect(text.trim() && !/undefined/.test(text), `${at}: ${text}`).toBeTruthy(); if (i !== null) expect(o.palette?.[i], `${at} ${text}`).toBeTruthy(); else expect(o.palette, `${at} ${text}: one colour`).toBeUndefined() }
        for (const o of outs.filter((x: any) => x.r === 'histogram' && x.base === undefined /* a row of Exhaustion is named on the axis */)) expect(keys.some(([k]: any) => k === o.k), `${at}: ${o.k} is named`).toBe(true) } }
    const keys = (key: string, p: any) => derivHooks.def!(reg.find(r => r.key === key), { inputs:[] }, api).keys(p).map((x: any) => x[2]);
    expect(keys('dv_absorption', { plot:'Histogram' })).toEqual(['Jual besar ditahan pembeli', 'Jual, sebagian ditahan', 'Beli besar ditahan penjual', 'Beli, sebagian ditahan']); expect(keys('dv_strength', { plot:'Histogram' })).toEqual(['Futures HAKA', 'Spot HAKA', 'Futures HAKI', 'Spot HAKI']);
  });
  it('a candle whose reference line has not begun is never called usual (check round 2026-12-30, A3-1-F1)', () => {
    const n = 6, raw = { short:[1, 2, 3, 4, 5, 6], long:[-1, -2, -3, -4, -5, -6], up:[null, null, null, 9, 9, 9], lo:[null, null, null, -9, -9, -9] }, p = { plot:'Histogram', ref:'Percentile', ref_len:300, unit:'USDT' };
    const keys = (q: any, view: [number, number], key = 'dv_liquidations', r: any = raw) => derivHooks.def!(reg.find(x => x.key === key), { inputs:[] }, { ...api, view:() => view }).keys(q, r).map((x: any) => x[2]);
    expect(keys(p, [3, n - 1])).toEqual(['Long ditutup paksa, luar biasa', 'Long, wajar', 'Short ditutup paksa, luar biasa', 'Short, wajar']); expect(keys(p, [1, 4]).filter((t: string) => /wajar/.test(t))).toEqual(['Long, wajar atau belum terukur', 'Short, wajar atau belum terukur']);
    expect(keys(p, [0, 2])).toEqual(['Long, belum terukur', 'Short, belum terukur']); expect(keys({ ...p, ref:'Off' }, [0, 2])).toEqual(['Long ditutup paksa', 'Short ditutup paksa']);
    expect(keys({ ...p, ref_color:true }, [0, 2])).toEqual(['Belum terukur']); expect(keys({ ...p, ref_color:true }, [0, 5])[1]).toBe('Wajar atau belum terukur');
    const oi = { oi:[5, 6, 7], up:[null, null, null], lo:[null, null, null], st:[null, null, null] }; expect(keys({ plot:'Histogram', show:'Level', ref:'Average', ref_avg:20 }, [0, 2], 'dv_open_interest', oi)).toEqual(['Belum terukur']);
    expect([unreadWhy('dv_liquidations', raw, p, 1), unreadWhy('dv_liquidations', raw, p, 4), unreadWhy('dv_liquidations', raw, { ...p, ref:'Off' }, 1), gaugeOf('dv_liquidations', raw, p, [0, 9])]).toEqual(['not measured yet: the reference line needs 300 candles (2 so far)', '', '', 'some']);
    expect(unreadWhy('dv_trap', { ratio:[1], up:[null], lo:[null], st:[1] }, { show:'Long ÷ short', ref:'Percentile' }, 0)).toBe('');                       // measured: its line lies past the end of the bars
  });
  it('the contrast says that a band is left on either side (A3-1-F2)', () => { const keys = (key: string, p: any) => derivHooks.def!(reg.find(r => r.key === key), { inputs:[] }, api).keys({ plot:'Histogram', ref_color:true, ...p }).map((x: any) => x[2]);
    expect(keys('dv_funding', { show:'Running rate', ref:'Percentile' })[0]).toBe('Luar biasa tinggi atau rendah (atas long bayar short, bawah sebaliknya)'); expect(keys('dv_liquidations', { ref:'Percentile' })[0]).toBe('Luar biasa (atas short, bawah long)'); expect(keys('dv_funding', { show:'Running rate', ref:'Average' })[0]).toBe('Di atas rata-rata (atas long bayar short, bawah sebaliknya)') });
  it('counts a contract\'s own candles, and says where a part of open interest\'s change is not known (A3-1-F4, B3-5)', () => {
    const D = { f:[null, null, 1, 1], s:[null, 1, 1, 1], oi:[null, null, null, 5], ls:[1, 1, 1, 1] }; expect(['dv_absorption', 'dv_cvd_spot', 'dv_open_interest', 'dv_ls_zscore'].map(k => firstOf(D, k))).toEqual([2, 1, 3, 0]);
    const F = (oi: (number | null)[]) => ({ oi, xl:[0, 5, 5], xs:[0, 5, 5], yl:[0, 2, 2], ys:[0, 1, 1] }); expect([partly(F([100, 107, 114]), 2, 1), partly(F([100, 107, 114]), 2, 2), partly(F([100, 107, 90]), 2, 1), partly(F([100, 107, null]), 2, 1), partly(F([null, null, 114]), 2, 1)]).toEqual([false, false, true, true, false]) });
  it('says what is true of the line that is drawn, and which reading is on (check round 2026-12-30, area 3)', () => {
    const say = (key: string, raw: any, q: any) => said(key, 0, raw, q, 3, 'ready', false), text = (h: string) => h.replace(/<[^>]+>/g, ''), title = (key: string, p: any) => derivHooks.def!(reg.find(r => r.key === key), { inputs:[] }, api).title(p);
    const ls = (st: number | null, usual: number, q: any) => text(say('dv_long_short', { ls:[66], usual:[usual], st:[st], score:[50], up:[60] }, { show:'Long %', ...q }));       // A3-6
    expect([ls(1, 0, { ref:'Percentile' }), ls(0, 1, { ref:'Standard deviation' }), ls(-1, 1, { ref:'Average', ref_avg:20 }), ls(null, 1, { ref:'Off' }), ls(null, 1, { ref:'Percentile' })]).toEqual(['More long than usual · accounts, not size', 'As usual · accounts, not size', 'Below its average of 20 · accounts, not size', 'More long than usual · accounts, not size', 'accounts, not size']);
    expect(text(say('dv_short_interest', { short:[34], usual:[0], st:[-1] }, { ref:'Percentile' }))).toBe('Fewer short than usual · accounts, not size');
    expect([title('dv_oi_flow', { by:'Price direction', unit:'% of OI', roll:12 }), title('dv_oi_flow', { by:'Aggressive side', unit:'% of OI', roll:12 })]).toEqual(['Open Interest Flow (by price, total of 12 candles, Binance)', 'Open Interest Flow (by aggressor, total of 12 candles, Binance)']);     // A3-7
    /* outside the band for being less than usual: orange with the contrast on, and said (A3-4) */
    const cvd = (q: any) => text(say('dv_cvd_futures', { delta:[5], cvd:[9], buyers:[52], st:[-1] }, { show:'Per candle', ref:'Standard deviation', ...q })), taker = (q: any) => text(say('dv_taker_spot', { share:[3.5], pct:[53.5], st:[-1], big_b:[0], big_s:[1] }, { show:'Buyers %', ref:'Percentile', ...q }));
    expect([cvd({}), cvd({ ref_color:true }), taker({}), taker({ ref_color:true })]).toEqual(['Buyers 52% of volume', 'Buyers 52% of volume, unusually weak', 'Buyers ahead', 'Buyers ahead, unusually weak']);
    /* A3-15, A3-17 */
    const move = (ret: number, usual: number) => text(say('dv_absorption', { took_l:[1], took_s:[0], took:[1], big:[0], net:[-5], ret:[ret], usual:[usual] }, {})).replace(/^.*price /, 'price '); expect([move(.031, -.004), move(0, -.0004), move(-1.26, .996)]).toEqual(['price +0.03%, usually 0%', 'price 0%, usually 0%', 'price −1.3%, usually +1.0%']);
    const w = derivHooks.def!(reg.find(r => r.key === 'dv_liquidations'), { inputs:[] }, api); expect([999_994, 999_999, 999_999_999, 12_345, 9_999.6].map(w.format)).toEqual(['999.99K', '1.00M', '1.00B', '12.35K', '10,000']);
    /* A3-9, A3-12 */
    const top = derivHooks.def!(reg.find(r => r.key === 'dv_ls_top'), { inputs:[] }, api), q = { plot:'Histogram', ref:'Percentile', ref_color:true, ref_of:'All accounts' }; expect([top.outsOf(q).find((o: any) => o.k === 'top').palette, top.outsOf({ ...q, ref_color:false }).find((o: any) => o.k === 'top').palette, top.keys(q).at(-1)]).toEqual([['#404040'], undefined, ['top', 0, 'Top trader (besar posisi)']]);
    expect(derivHooks.def!(reg.find(r => r.key === 'dv_oi_flow'), { inputs:[] }, api).keys({ plot:'Histogram', ref:'Percentile', ref_color:true })[0][2]).toBe('Long, luar biasa (atas buildup, bawah closing)');
  });
  it('green is the longs and the buyers, red the shorts and the sellers, in every pane', () => {
    const side = (l: string) => /^(Long|Buy(?!ing|er exh)|Selling absorbed|Seller exhaustion|Futures HAKA|Spot HAKA)/.test(l) ? 'g' : /^(Short|Sell(?!ing|er exh)|Buying absorbed|Buyer exhaustion|Futures HAKI|Spot HAKI)/.test(l) ? 'r' : null, GREEN = ['#089981', '#a5d8cf'], RED = ['#f23645', '#f8b4ba'];
    for (const r of own.filter(x => !/dv_(cvd|open_interest|funding|long_short|short_interest|ls_|breakout)/.test(x.key))) for (const o of r.outs.filter((x: any) => x.r === 'histogram' && x.palette?.length !== 4 && x.base === undefined)) expect(o.colors.every((c: string) => (side(o.label) === 'g' ? GREEN : RED).includes(c)), `${r.id} ${o.label}`).toBe(true);
  });
  it('say how unusual a figure is, or why there is none', () => {
    const p = { show:'Ratio', ref:'Percentile' };
    expect(unusual(p, 97, 1)).toBe('97th percentile <b class="up">unusually high</b>'); expect(unusual({ ref:'Standard deviation' }, -2.31, -1)).toBe('−2.3 SD <b class="down">below the band</b>');
    expect(unusual(p, .33, -1)).toContain('1st percentile');                                       // the lowest of 300 is the first, never a "0th"
    const raw = { ls:[66, null, null], usual:[0, null, null], score:[97, null, null], st:[1, null, null] };
    expect([0, 1, 2].map(i => said('dv_long_short', i, raw, { ...p, show:'Long %' }, 2, 'ready', false))).toEqual(['<b>More long than usual</b> · accounts, not size', 'No data on this candle', 'Read when the candle closes']);
    expect(said('dv_long_short', 2, raw, p, 2, 'ready', true)).toBe('Live figures are late'); expect(said('dv_long_short', 0, raw, p, 2, 'failed', false)).toBe('Could not be loaded: trying again');
    expect(said('dv_open_interest', 0, { oi:[5], change:[-1.5], score:[.02], st:[0] }, { show:'Level', change_len:12, ref:'Standard deviation' }, 3, 'ready', false)).toBe('−1.50% in 12 candles · 0.0 SD');
    const oi = (st: number) => said('dv_open_interest', 0, { oi:[5], change:[1], up:[4], score:[null], st:[st] }, { show:'Level', change_len:12, ref:'Average', ref_avg:20 }, 3, 'ready', false);
    expect([oi(1), oi(-1)]).toEqual(['+1.00% in 12 candles · <b class="up">above its average of 20</b>', '+1.00% in 12 candles · below its average of 20']);
    /* plain sentences ("jadi meaningnya straightforward"), green for longs and buyers, red for shorts and sellers */
    const say = (key: string, raw: any, q: any = {}) => said(key, 0, raw, q, 3, 'ready', false), up = (t: string) => `<b class="up">${t}</b>`, down = (t: string) => `<b class="down">${t}</b>`, pc = { ref:'Percentile' };
    expect([say('dv_liquidations', { short:[2], long:[-1], bar_s:[1], bar_l:[0] }, pc), say('dv_liquidations', { short:[1], long:[-3], bar_s:[1], bar_l:[0] }, pc), say('dv_liquidations', { short:[0], long:[0], bar_s:[0], bar_l:[0] }, pc)]).toEqual([down('Shorts forced to buy, unusual'), up('Longs forced to sell'), 'None']);
    const cvd = (st: number, q: any = {}) => say('dv_cvd_futures', { delta:[-5], cvd:[9], buyers:[43], st:[st] }, { show:'Per candle', ref:'Standard deviation', ...q });
    expect([cvd(-1), cvd(0), cvd(1, { show:'Cumulative' }), cvd(1, { ref:'Off' })]).toEqual([down('Sellers 57% of volume, unusual'), down('Sellers 57% of volume'), `${down('Sellers 57% of volume')} · ${up('unusually high')}`, down('Sellers 57% of volume')]);
    const fund = (rate: number, st = 0, per = 'A year') => say('dv_funding', { rate:[rate], paid:[null], st:[st] }, { show:'Running rate', per, ref:'Percentile' });
    expect([fund(10.95), fund(40, 1), fund(3), fund(-8, -1), fund(.005, 0, 'A payment')]).toEqual(['<b>Longs pay shorts</b> · the normal rate', `<b>Longs pay shorts</b> · above the normal rate · ${up('unusually high')}`, '<b>Longs pay shorts</b> · under the normal rate', `<b>Shorts pay longs</b> · ${down('unusually low')}`, '<b>Longs pay shorts</b>']);
    const trap = (l: number, s: number, big = 0) => say('dv_trap', { trap_l:[-l], trap_s:[s], big_l:[big], big_s:[0], in_l:[90], in_s:[80], px:[87.3] }, pc);
    /* the figure is of those at a loss, the price of all the recent ones: named so (audit-5, F2) */
    expect([trap(9, 2, 1), trap(2, 9), trap(0, 0)]).toEqual([`${up('Longs at a loss, unusually many')} · all longs of 3 days averaged 90, now −3.0%`, `${down('Shorts at a loss')} · all shorts of 3 days averaged 80, now −9.1%`, 'Nobody']); expect(said('dv_trap', 0, { trap_l:[-5], trap_s:[1], big_l:[0], big_s:[0], in_l:[89294.7], in_s:[1], px:[88000] }, {}, 3, 'ready', false)).toBe(`${up('Longs at a loss')} · all longs of 3 days averaged 89,295, now −1.4%`);
    /* unusual is the side that is named, never the other one being weak (audit-5, F4); above an average is not unusual (F5) */
    expect([say('dv_taker_futures', { share:[-.03], pct:[49.97], st:[1], big_b:[1], big_s:[0] }, { show:'Buyers %', ref:'Percentile' }), cvd(1)]).toEqual([down('Sellers ahead'), down('Sellers 57% of volume')]);
    expect(say('dv_liquidations', { short:[2], long:[-1], bar_s:[1], bar_l:[0] }, { ref:'Average', ref_avg:20 })).toBe(down('Shorts forced to buy, above the average of 20'));
    const top = { top:[null, 5, null, null], all:[1, 1, 1, 1] }; expect([0, 1, 2, 3].map(i => said('dv_ls_top', i, top, {}, 3, 'ready', false))).toEqual(['No top traders on this candle', '', 'Top traders follow a day later', 'Top traders follow a day later']);      // F10
    expect(said('dv_strength', 1, { fut:[null, null], spot:[null, null], up_s:[null, null], up_f:[null, null], dn_s:[null, null], dn_f:[null, null] }, { plot:'Line' }, 5, 'ready', false, 'why there is none')).toBe('why there is none');
    const z = (tf: string, days: number) => derivHooks.def!(reg.find(r => r.key === 'dv_ls_zscore'), { inputs:[] }, { ...api, tf }).title({ days }); expect([z('1h', 30), z('D', 30), z('D', 10), z('W', 30), z('M', 30), z('4h', 2)]).toEqual(['30 days', '30 days', '20 days', '20 weeks', '20 months', '20 candles'].map(x => `Long/Short Z-Score (${x}, Binance)`));   // F12
    expect(own.find(r => r.key === 'dv_bubbles').outs.find((o: any) => o.k === 'held').paletteLabels).toEqual(['Selling absorbed', 'Buying absorbed']);                 // F15
    expect(say('dv_bubbles', { held:[null], shown:[0], net:[5], ret:[0], usual:[1] })).toBe('');
    expect([say('dv_taker_futures', { share:[-7], buy:[43], sell:[-57], pct:[43], st:[-1], big_b:[0], big_s:[1] }, { show:'Buyers %', ref:'Percentile' }), say('dv_taker_spot', { share:[4], buy:[54], sell:[-46], pct:[54], st:[0], big_b:[0], big_s:[0] }, { show:'Value (USDT)', ref:'Percentile' })]).toEqual([down('Sellers ahead, unusual'), up('Buyers 54.0%')]);
    const both = { up_s:[.2], up_f:[0], dn_s:[-2.5], dn_f:[-2.5], fut:[-2.5], spot:[.2], pf:[40], ps:[52] };                                          // the market is always named (the user: "Pasarnya itu apa?")
    expect([say('dv_strength', both), say('dv_strength', { ...both, spot:[null], ps:[null] })]).toEqual([`Futures ${down('HAKI 2.5×')} (40% buy) · Spot ${up('HAKA 0.2×')} (52% buy)`, `Futures ${down('HAKI 2.5×')} (40% buy) · Spot –`]);
    const took = (net: number, part: number, big: number) => say('dv_absorption', { took_l:[1], took_s:[0], took:[part], big:[big], net:[net], ret:[-.7], usual:[-3] });
    expect([took(-22e6, 17e6, 1), took(22e6, -17e6, 0), took(-22e6, 1e6, 0)]).toEqual([`${up('Selling absorbed')} · 22.00M net sold, price −0.70%, usually −3.0%`, '<b>Partly absorbed</b> · 22.00M net bought, price −0.70%, usually −3.0%', '<b>Price followed</b> · 22.00M net sold, price −0.70%, usually −3.0%']);
    expect(say('dv_bubbles', { held:[5], shown:[1], big:[1], net:[-22e6], ret:[1.2], usual:[-3] })).toBe(`${up('Selling absorbed')} · 22.00M net sold, price +1.2%, usually −3.0%`);
  });
});
