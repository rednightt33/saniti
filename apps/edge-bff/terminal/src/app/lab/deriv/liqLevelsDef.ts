/* Liquidation Levels (DV22, EXEC UD1178): the settings, what is counted for the chart on screen, and the row in the legend. The formula is liqLevels.ts, the drawing liqLevelsPaint.ts */
import type { DerivApi } from '../../derivHooks';
import { rowSeconds, startOf, type Contract } from '../../../data/derivatives';
import { LEVERAGES, levelsOf, standing, zonesOf, type Levels, type LiqBar, type LiqRow } from './liqLevels';
import { away, LIQ_VIEWS, LiqLevelsPaint, SIDES, type LiqView } from './liqLevelsPaint';
import { finest, moment } from './period';

const DAY = 86400, DAYS = { def:7, max:30 }, ZONES = { def:3, max:6 }, ALL = LEVERAGES.map(String), OPEN = ['25', '50', '100'];
/** the candles counted back from the newest: what an older one held is drawn nowhere near them */
export const COUNTED = 3000;
const whole = (v: unknown, r: { def: number; max: number }) => Math.max(1, Math.min(r.max, Math.floor(+(v as number)) || r.def));
const levsOf = (p: any): string[] => (Array.isArray(p?.lev) ? ALL.filter(l => p.lev.map(String).includes(l)) : OPEN);
const viewOf = (p: any): LiqView['view'] => p?.view in LIQ_VIEWS ? p.view : 'zones';
export const LIQ_INPUTS = [
  { key:'view', label:'View', kind:'select', segment:true, options:Object.keys(LIQ_VIEWS), labels:LIQ_VIEWS, def:'zones', hint:'Zones: the largest on each side. Profile: every price, at the right. Heatmap: what stood at each candle, until the price came' },
  { key:'lev', label:'Leverage', kind:'multi', def:OPEN, options:() => LEVERAGES.map(l => ({ id:String(l), label:`${l}x` })), all:() => ALL, title:'Leverage', hint:'Assumed, with an equal share each: no exchange tells it' },
  { key:'days', label:'Opened in the last (days)', kind:'int', def:DAYS.def, min:1, max:DAYS.max, hint:'Older positions are left out' },
  { key:'top', label:'Zones on each side', kind:'int', def:ZONES.def, min:1, max:ZONES.max, when:(p: any) => viewOf(p) === 'zones' },
];

export function liqLevelsDef(r: any, base: any, api: DerivApi, contract: (tf: string) => Contract) {
  const source = finest(api.tf, contract), step = rowSeconds(api.tf), starts = api.keys.map(startOf), n = starts.length, first = Math.max(0, n - COUNTED), days = api.keys.every(k => k.length <= 10);
  /* the levels are counted again when the contract's rows or the newest candle's ends move, the zones with the price */
  let levels: { key: string; L: Levels } | null = null, seen: { key: string; now: LiqView['now']; zones: LiqView['zones'] } | null = null;
  const compute = (p: any) => {
    const out: any = {}; if (!api.live || !n) return out;
    const back = whole(p.days, DAYS), from = starts[first] - back * DAY, c = source(from), levs = levsOf(p); out._state = c.state; out._none = !levs.length; if (c.state !== 'ready' || !levs.length) return out;
    const { H, L: low, C } = api.bars(), price = C[n - 1], key = [c.tf, c.version, back, levs, H[n - 1], low[n - 1]].join(); if (!(price > 0)) return out;
    if (levels?.key !== key) { const bars: LiqBar[] = []; for (let i = first; i < n; i++) bars.push({ t:starts[i], end:starts[i + 1] ?? starts[i] + step, h:H[i], l:low[i] });
      const long = rowSeconds(c.tf), rows = c.between(from, Infinity).map((x): LiqRow => ({ t:x.t, end:x.t + long, c:x.c, oi:x.oi, xl:x.xl, xs:x.xs, yl:x.yl, ys:x.ys })); levels = { key, L:levelsOf(rows, bars, levs.map(Number), back) } }
    const top = whole(p.top, ZONES), at = [key, price, top].join(); if (seen?.key !== at) { const now = seen?.key.startsWith(key + ',') ? seen.now : standing(levels.L); seen = { key:at, now, zones:([0, 1] as const).flatMap(s => zonesOf(now, s, price, top)) } }
    const liq: LiqView = { view:viewOf(p), levels:shifted(levels.L), now:seen.now, zones:seen.zones.map(z => ({ ...z, a:z.a + first })), price, most:Math.max(1e-300, ...seen.zones.map(z => z.w)), write:api.price, day:t => moment(t, !days, false), start:i => starts[i] };
    return Object.assign(out, { _liq:liq, _late:c.late, _lv:{ shape:'combo', s:0, e:n - 1, ents:[], zones:[], names:false, show:true, unit:'Candles', costWord:'', candles:(t: number) => t >= 0 && t < n ? [t, t] : null, day:liq.day } });
  };
  /* the painter speaks of the chart's candles, the count of those it was given */
  let moved: { of: Levels; L: Levels } | null = null;
  const shifted = (L: Levels): Levels => { if (!first) return L; if (moved?.of !== L) { const left = new Float64Array(n); left.set(L.left, first); moved = { of:L, L:{ n, left, list:L.list.map(x => ({ ...x, a:x.a + first, b:x.b + first })) } } } return moved!.L };
  const why = (raw: any) => !api.live ? 'Needs live data' : raw?._none ? 'Choose a leverage in the settings' : raw?._state === 'loading' ? 'Loading' : raw?._state === 'failed' ? 'Could not be loaded: trying again' : raw?._state === 'none' ? 'No futures data for this coin' : 'No futures data for these days';
  return {
    ...base, job:undefined, inputs:LIQ_INPUTS, followsPrice:true, view:true, noOffset:true, paint:LiqLevelsPaint, compute, noteOnly:true, noteAlways:true, noteClass:'dv-note',
    title:(p: any) => `${r.name} (est., ${levsOf(p).join('/') || '—'}${levsOf(p).length ? 'x' : ''}, ${whole(p.days, DAYS)}d)`,
    /* the nearest zone of each side; on a phone its distance alone, which fits on one line */
    note:(_i: number, raw: any) => { const v = raw?._liq as LiqView | undefined; if (!v) return why(raw); const narrow = document.documentElement.classList.contains('ind-narrow');
      const near = ([0, 1] as const).flatMap(s => { const z = v.zones.filter(q => q.side === s).map(q => (q.lo + q.hi) / 2).sort((a, b) => Math.abs(a - v.price) - Math.abs(b - v.price))[0]; return z === undefined ? [] : [`<b style="color:${SIDES[s].ink}">${SIDES[s].name.toLowerCase()}</b>${narrow ? '&nbsp;' : ' '}${narrow ? away(z, v.price) : `${api.price(z)} (${away(z, v.price)})`}`] });
      return [near.length ? `${narrow ? '' : 'Nearest zone: '}${near.join(' · ')}` : 'No level is left standing', ...(raw._late ? ['live figures are late'] : [])].join(' · ') },
  };
}
