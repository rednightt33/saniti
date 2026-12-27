/* EXEC-ASSET-DERIVATIVES: what the legend says beside a figure, which lines a choice draws, and where the indicators are offered */
import { describe, expect, it } from 'vitest';
import { menuItems } from '../../src/app/indMenu';
import { derivHooks } from '../../src/app/derivHooks';
import { said, unusual } from '../../src/app/lab/deriv/index';
import { fits, inputsOf, needsOf } from '../../src/data/inputs';
import OWN from '../../src/app/lab/deriv/registry.json';
import INDICATORS from '../../src/data/indRegistry.json';

const own = OWN as any[], reg = [...INDICATORS as any[], ...own], flow = { families:[], indicators:[] };
const M = (more: any) => inputsOf({ mode:'live', ohlc:[{ time:'2026-12-27', open:1, high:1, low:1, close:1 }], volume:[{ time:'2026-12-27', value:1 }], ...more } as any);
const api = { symbol:'CRYPTO:BTC', tf:'1h', live:false, keys:['2026-12-27 00:00'], run:() => ({}), again:() => true, hold:() => {} } as any;

describe('the indicators of a perpetual contract', () => {
  it('are listed for a coin only, muted with the reason where it has no contract or no Binance spot pair', () => {
    const list = (more: any) => menuItems(reg, flow as any, M(more)).filter(i => /^DV/.test(i.id)).map(i => [i.id, i.why ? i.na : null]);
    expect(list({ later:{} })).toEqual([]);                                  // a stock
    expect(list({ market:{}, perpetual:{ contract:'BTCUSDT', spot:true } }).every(([, na]) => na === null)).toBe(true);
    expect(list({ market:{}, perpetual:{ contract:'XMRUSDT', spot:false } }).filter(([, na]) => na)).toEqual([['DV02', 'No Binance spot pair']]);
    expect(new Set(list({ market:{} }).map(([, na]) => na))).toEqual(new Set(['No futures data']));
    for (const r of own) expect(fits(needsOf({ reg:r }), M({ later:{} })), r.id).toBe(false);      // a saved list keeps them parked on a stock
  });
  it('draw the lines of the choice, the band only with a measure, and name themselves by it', () => {
    const def = (key: string) => derivHooks.def!(reg.find(r => r.key === key), { inputs:[] }, api);
    const drawn = (key: string, p: any) => def(key).outsOf(p).filter((o: any) => o.r !== 'state').map((o: any) => o.k);
    expect(drawn('dv_cvd_futures', { show:'Per candle', plot:'Histogram', ref:'Off' })).toEqual(['delta']);
    expect(drawn('dv_open_interest', { show:'Level', ref:'Percentile' })).toEqual(['oi', 'up', 'lo']); expect(drawn('dv_open_interest', { show:'Level', ref:'Average' })).toEqual(['oi', 'up']);
/* every figure in both forms, whatever Show says (the user 2026-12-27) */
    const shape = (key: string, p: any) => def(key).outsOf({ ref:'Off', ...p }).filter((o: any) => o.r !== 'state').map((o: any) => o.r);
    for (const r of own) for (const show of r.params.find((q: any) => q.k === 'show')?.opts ?? [undefined]) for (const [plot, form] of [['Histogram', 'histogram'], ['Line', 'line']]) {
      const got = shape(r.key, { show, plot }); expect(new Set(got), `${r.id} ${show} ${plot}`).toEqual(new Set(r.key === 'dv_ls_top' ? [form, 'line'] : [form])); expect(got, r.id).toHaveLength(r.key === 'dv_oi_flow' ? 4 : /liquidations|ls_top/.test(r.key) ? 2 : 1) }
    expect(own.map(r => r.params.find((q: any) => q.k === 'plot').def)).toEqual([...Array(5).fill('Histogram'), 'Line', 'Line', 'Histogram', 'Line', 'Histogram']);
    for (const r of own) for (const o of def(r.key).outsOf({ plot:'Line', ref:'Average' })) if (o.r === 'line') expect(o.palette, `${r.id}: a line is one colour`).toBeUndefined();
    expect(def('dv_open_interest').outsOf({ show:'Level', ref:'Average' }).map((o: any) => o.label).slice(0, 2)).toEqual(['Open interest', 'Average line']);
    const contrast = (key: string, p: any) => !!def(key).outsOf({ plot:'Histogram', ...p })[0].contrast;       // green above the line, grey not (FL34)
    expect([contrast('dv_open_interest', { show:'Level', ref:'Standard deviation' }), contrast('dv_long_short', { show:'Ratio', ref:'Average' }), contrast('dv_cvd_futures', { show:'Cumulative', ref:'Percentile' }), contrast('dv_cvd_futures', { show:'Per candle', ref:'Average' })]).toEqual([true, true, true, true]);
    expect([contrast('dv_cvd_futures', { show:'Per candle', ref:'Standard deviation' }), contrast('dv_funding', { show:'Paid rate', ref:'Percentile' }), contrast('dv_open_interest', { show:'Level', ref:'Off' }), contrast('dv_liquidations', { ref:'Average' })]).toEqual([false, false, false, false]);
    const ink = (key: string, o: string, v: number, raw: any = {}) => def(key).inkOf({ kind:'hist', o:{ k:o, contrast:!!raw.hit } }, 0, v, raw);
    expect([ink('dv_cvd_spot', 'delta', -1), ink('dv_cvd_spot', 'cvd_b', -1), ink('dv_long_short', 'ls_b', 1.2), ink('dv_open_interest', 'oi', 5, { hit:[1] })]).toEqual(['var(--red)', null, null, 'var(--green)']);
    expect(drawn('dv_liquidations', { plot:'Histogram', ref:'Percentile' })).toEqual(['short', 'long']);
    expect(def('dv_open_interest').title({ show:'Level', unit:'Coins' })).toBe('Open Interest (BTC)');
    expect(def('dv_cvd_spot').title({ show:'Per candle', unit:'USDT' })).toBe('CVD Spot (per candle, USDT)');
    expect([1234567, -45678, 9999, .5, -.00251, 0].map(def('dv_cvd_spot').format)).toEqual(['1.23M', '−45.68K', '9,999', '0.50', '−0.0025', '0']);
    expect(def('dv_funding').format(-.0051)).toBe('−0.0051%'); expect(derivHooks.def!(reg[0], {}, api)).toBeNull();
    expect(def('dv_funding').scaleOf({ o:{ k:'rate' }, kind:'hist' }, { minValue:2, maxValue:3 })).toEqual({ minValue:0, maxValue:3 }); expect(def('dv_funding').scaleOf({ o:{ mute:true } }, {})).toBeNull(); expect(def('dv_cvd_futures').scaleOf({ o:{ k:'cvd_b' }, kind:'hist' }, { minValue:0, maxValue:200 }, () => ({ minValue:100, maxValue:200 })).minValue).toBe(82);     // from the lowest in view, not from 0
  });
  it('open as the user set them (2026-12-27): a black 1 px band without its fill', () => {
    for (const r of own.filter(x => x.fill)) { const band = r.outs.filter((o: any) => o.mute);
      expect(band.map((o: any) => [o.vis, o.w, o.colors[0]]), r.id).toEqual(Array(2).fill([true, 1, '#000000'])); expect(r.fillOff, r.id).toBe(true) }
  });
  it('the Z-score says the ratio it stands for, and the top traders that they are a day late', () => {
    const raw = { z:[-2.4, 1], ls:[1.39, 2], mean:[2.5, 1.5] }, p = { sd:2, days:30 };
    expect(said('dv_ls_zscore', 0, raw, p, 1, 'ready', false)).toBe('ratio 1.39, usually 2.50 · <b class="down">unusually few longs</b>'); expect(said('dv_ls_zscore', 1, raw, p, 1, 'ready', false)).toBe('ratio 2.00, usually 1.50');
    expect([0, 1].map(i => said('dv_ls_top', i, { all:[60, 61], top:[66, null] }, {}, 1, 'ready', false))).toEqual(['', 'Top traders follow a day later']);
    const def = (key: string) => derivHooks.def!(reg.find(r => r.key === key), { inputs:[] }, api);
    expect([def('dv_long_short').guidesFor({ show:'Ratio' }, [1]), def('dv_long_short').guidesFor({ show:'Long %' }, [1, 40])]).toEqual([[1], [50, 40]]);
    expect(def('dv_ls_zscore').scaleOf({ o:{ mute:true } }, { minValue:2, maxValue:2 })).toEqual({ minValue:2, maxValue:2 }); expect(def('dv_ls_zscore').format(-1.67)).toBe('−1.7 SD');
  });
  it('Open Interest Flow names each part by its own figure and colour (the user 2026-12-27)', () => {
    const def = derivHooks.def!(reg.find(r => r.key === 'dv_oi_flow'), { inputs:[] }, api), pc = { unit:'% of OI', plot:'Histogram' }, usd = { ...pc, unit:'USDT' }, raw = { open_l:[1], open_s:[.3], close_l:[-.5], close_s:[-.1], xl:[.7], xs:[.3], yl:[-.4], ys:[-.1] };
    const bars = def.outsOf(pc).map((o: any) => ({ o, kind:'hist' }));
    expect(bars.map((b: any) => [b.o.label, b.o.colors[0], def.words(pc, def.figure(b, 0, raw) ?? raw[b.o.k as 'xl'][0])])).toEqual([['Long open', '#089981', '0.7%'], ['Short open', '#f23645', '0.3%'], ['Long close', '#a5d8cf', '0.4%'], ['Short close', '#f8b4ba', '0.1%']]);
    expect(def.outsOf({ ...pc, plot:'Line' }).map((o: any) => [o.k, o.label])).toEqual([['xl', 'Long open'], ['xs', 'Short open'], ['yl', 'Long close'], ['ys', 'Short close']]); expect(def.figure({ o:{ k:'xl' } }, 0, raw)).toBeNull();
    expect([def.title(pc), def.title(usd)]).toEqual(['Open Interest Flow (per candle, Binance)', 'Open Interest Flow (USDT per candle, Binance)']);
    expect([-.034, .0012, 0, 12.34].map(v => def.words(pc, v))).toEqual(['0.03%', '<0.01%', '0.0%', '12.3%']); expect(def.words(usd, -2.5e6)).toBe('2.50M');
    expect([-10, .5, 0].map(v => def.axisFmt(pc, v))).toEqual(['−10.0%', '0.50%', '0%']); expect(def.scaleOf({ o:{ k:'open_l' }, kind:'hist' }, { minValue:2, maxValue:3 })).toEqual({ minValue:0, maxValue:3 });
    expect([said('dv_oi_flow', 0, raw, pc, 1, 'ready', false), said('dv_oi_flow', 0, { open_l:[null] }, pc, 1, 'ready', false)]).toEqual(['', 'No data on this candle']);
  });
  it('say how unusual a figure is, or why there is none', () => {
    const p = { show:'Ratio', ref:'Percentile' };
    expect(unusual(p, 97, 1)).toBe('97th percentile <b class="up">unusually high</b>'); expect(unusual({ ref:'Standard deviation' }, -2.31, -1)).toBe('−2.3 SD <b class="down">below the band</b>');
    expect(unusual(p, .33, -1)).toContain('1st percentile');                                       // the lowest of 300 is the first, never a "0th"
    const raw = { ls:[1.2, null, null], score:[61, null, null], st:[0, null, null] };
    expect([0, 1, 2].map(i => said('dv_long_short', i, raw, p, 2, 'ready', false))).toEqual(['61st percentile', 'No data on this candle', 'Read when the candle closes']);
    expect(said('dv_long_short', 2, raw, p, 2, 'ready', true)).toBe('Live figures are late'); expect(said('dv_long_short', 0, raw, p, 2, 'failed', false)).toBe('Could not be loaded: trying again');
    expect(said('dv_open_interest', 0, { oi:[5], change:[-1.5], score:[.02], st:[0] }, { show:'Level', change_len:12, ref:'Standard deviation' }, 3, 'ready', false)).toBe('−1.50% in 12 candles · 0.0 SD');
    const oi = (st: number) => said('dv_open_interest', 0, { oi:[5], change:[1], up:[4], score:[null], st:[st] }, { show:'Level', change_len:12, ref:'Average', ref_avg:20 }, 3, 'ready', false);
    expect([oi(1), oi(-1)]).toEqual(['+1.00% in 12 candles · <b class="up">above its average of 20</b>', '+1.00% in 12 candles · below its average of 20']);
    expect(said('dv_liquidations', 0, { short:[1], long:[-1], bar_s:[1], bar_l:[0] }, { ref:'Percentile' }, 3, 'ready', false)).toContain('Shorts unusually large');
  });
});
