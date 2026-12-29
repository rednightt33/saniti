/* Futures & Spot Inventory (DV18, a pane of its own) and its lines on the price chart (DV19, the right axis), as Broker Inventory and Broker Inventory · Price Chart: the count is
   inventory.ts, the period period.ts. The colours and the box are Futures & Spot Loaders' own. */
import type { DerivApi } from '../../derivHooks';
import { boxSelect, eyeSvg, periodSwitch, pickedEnd, untilRow } from '../../flowIndicators';
import type { Contract } from '../../../data/derivatives';
import { inventory, type Inventory } from './inventory';
import { moment, PERIOD_INPUTS, periodIn, picked, spell } from './period';

interface Who { out: string; name: string; on: string; futures: boolean; c: string; ink: string; col: 'longs' | 'shorts' | 'spot' | 'oi'; tip: string; words: string }
export const LINES_OF: Who[] = [
  { out:'inv_l', name:'Longs', on:'longOn', futures:true, c:'#f0903a', ink:'#b45309', col:'longs', tip:'Longs opened less longs closed (estimate)', words:'Long: dibuka dikurangi ditutup (perkiraan)' },
  { out:'inv_s', name:'Shorts', on:'shortOn', futures:true, c:'#34489c', ink:'#34489c', col:'shorts', tip:'Shorts opened less shorts closed (estimate)', words:'Short: dibuka dikurangi ditutup (perkiraan)' },
  { out:'inv_oi', name:'Open interest', on:'oiOn', futures:true, c:'#8a8a8a', ink:'#6b6b6b', col:'oi', tip:'The change of open interest: longs and shorts together (exact)', words:'Perubahan open interest (tepat)' },
  { out:'inv_b', name:'Spot', on:'spotOn', futures:false, c:'#7accf3', ink:'#0e7490', col:'spot', tip:'Aggressive buying less aggressive selling on spot', words:'Spot: beli dikurangi jual agresif' },
];
const on = (p: any, w: Who) => p[w.on] !== false && (p.show === 'futures' ? w.futures : p.show === 'spot' ? !w.futures : true);
const listed = (p: any) => LINES_OF.filter(w => p.show === 'futures' ? w.futures : p.show === 'spot' ? !w.futures : true);

/** @param write an amount in figures; @param axis the same in four figures */
export function inventoryDef(r: any, base: any, api: DerivApi, contract: (tf: string) => Contract, coin: string, write: (v: number) => string, axis: (v: number) => string) {
  const { step, starts, n, candleAt, range, pickPeriod, pickLabel, pickSpan, spanOn } = periodIn(api), price = r.zone === 'overlay', signed = (v: number) => (v > 0 ? '+' : '') + write(v), unitOf = (p: any) => p.unit === 'Coins' ? coin : 'USDT';
  let memo: { key: string; I: Inventory } | null = null;
  const compute = (p: any) => {
    const out: any = Object.fromEntries(LINES_OF.map(w => [w.out, new Array(n).fill(null)])); if (!api.live || !n) return out;
    const c = contract(api.tf), [from, to] = range(p); out._state = c.state; if (c.state !== 'ready') return out;
    /* from the first candle in view on, to the newest one; a picked period ends where it was picked, or goes on to the newest */
    const s = Math.max(0, candleAt(from)), e = pickedEnd(p) && to !== Infinity ? candleAt(to - 1) : n - 1; if (from >= (starts[n - 1] ?? 0) + 31 * 86400 || e < s) return out;
    const key = [c.version, s, e, p.unit].join(); if (memo?.key !== key) memo = { key, I:inventory(c.on(api.keys) as any, s, e, p.unit !== 'Coins') };
    for (const w of LINES_OF) out[w.out] = memo.I[w.col]; return Object.assign(out, { _I:memo.I, _from:starts[s], _to:pickedEnd(p) ? to : Infinity, _s:s });
  };
  const why = (raw: any) => !api.live ? 'Needs live data' : raw?._state === 'loading' ? 'Loading' : raw?._state === 'failed' ? 'Could not be loaded: trying again' : raw?._state === 'none' ? 'No futures data for this coin' : 'No futures data in this period';
  const has = (raw: any) => !!raw?._I && (raw._I.candles > 0 || raw._I.spotFrom !== null), newest = (v: (number | null)[]) => { let i = v.length - 1; while (i >= 0 && v[i] === null) i--; return i };
  /** what the lines leave out */
  const less = (raw: any, p: any): string[] => { const I = raw._I as Inventory, fut = listed(p).some(w => w.futures), spot = listed(p).some(w => !w.futures); return [
    fut && I.gaps ? `Who opened and closed is not known in ${Math.max(1, Math.round(100 * I.gaps / Math.max(1, I.candles)))}% of the period: longs and shorts miss that part` : '',
    spot && I.spotFrom === null ? 'No spot data in this period' : spot && I.spotFrom! > raw._s ? `Spot counted from ${moment(starts[I.spotFrom!], starts[I.spotFrom!] % 86400 !== 0)}: its data begins there` : ''].filter(Boolean) };
  const span = Math.max(1, Math.round(86400 / step)), back = step <= 86400 && api.tf !== 'W' && api.tf !== 'M' ? { k:span, head:'24h', tip:'Change over the last 24 hours' } : { k:1, head:'1 candle', tip:'Change over the last candle' };
  const box = (raw: any, p: any): string => {
    const H = api.hl(), head = `<div class="ldb-head" data-drag="1"><b>Futures &amp; Spot Inventory</b><span class="ldb-when">${raw?._from === undefined ? '' : spell(raw._from, raw._to)}</span><span class="ldb-acts">${periodSwitch(!picked(p), 'Choose a period on the chart (as Alt+B): the count starts at its first candle; off: from the first candle in view')}
      <button type="button" class="ldb-x" data-param="box" data-v="false" aria-label="Hide the box" title="Hide the box (Settings → Show box brings it back; the lines stay)">×</button></span></div>${untilRow(p, 'days', 'data')}
      <div class="ldb-ctl">${boxSelect('show', 'Show', [['all', 'All'], ['futures', 'Futures'], ['spot', 'Spot']], p.show)}${boxSelect('unit', 'Unit', [['USDT', 'USDT'], ['Coins', coin]], p.unit)}</div>`;
    if (!has(raw)) return head + `<div class="ldb-empty">${why(raw)}</div>`;
    const cell = (v: number | null) => `<td class="${v === null ? '' : v >= 0 ? 'up' : 'down'}">${v === null ? '—' : signed(v)}</td>`;
    const row = (w: Who) => { const v = raw[w.out], i = newest(v), shown = p[w.on] !== false, was = i - back.k, now = i < 0 ? null : v[i], tip = `${shown ? 'Hide' : 'Show'} ${w.name.toLowerCase()} on the chart`;
      return `<tr data-hl="${w.name}" class="${H?.has(w.name) ? 'ldb-hl' : H?.size && LINES_OF.some(x => H.has(x.name)) || !shown ? 'ldb-dim' : ''}" title="${w.tip}. Click to highlight it on the chart (Ctrl+click: add)"><td><span class="ldb-b" style="--c:${w.c}">${w.name}</span><button type="button" class="ldb-eye${shown ? '' : ' off'}" data-param="${w.on}" data-v="${!shown}" aria-pressed="${shown}" aria-label="${tip}" title="${tip}">${eyeSvg(shown)}</button></td>
        ${cell(now)}${cell(now === null ? null : was >= raw._s && v[was] !== null ? now - v[was] : now)}</tr>` };
    const group = (t: string, tip: string, l: Who[]) => l.length ? `<tr class="ldb-grp" title="${tip}"><td colspan="3">${t}</td></tr>${l.map(row).join('')}` : '', L = listed(p);
    return head + `<div class="ldb-scroll"><table class="ldb-t ldb-ld"><thead><tr><th>Line</th><th title="Since the start, in ${unitOf(p) === 'USDT' ? 'USDT at the price of each candle' : 'coins'}">Net</th><th title="${back.tip}">${back.head}</th></tr></thead><tbody>${
      group('Futures (longs and shorts are estimates)', 'Opened less closed since the start, from open interest and who traded aggressively. Open interest is longs and shorts together', L.filter(w => w.futures))}${group('Spot', 'Aggressive buying less aggressive selling since the start: not what anyone holds', L.filter(w => !w.futures))}</tbody></table>
      ${less(raw, p).length ? `<p class="ldb-foot">${less(raw, p).join('<br>')}</p>` : ''}<p class="ldb-hint"><span>Click a row to highlight it ·</span> <span>Ctrl+click adds · Esc clears</span></p></div>`;
  };
  const bool = (key: string, label: string, more: any = {}) => ({ key, label, kind:'bool', def:true, ...more });
  return {
    ...base, job:undefined, format:signed, axisFmt:(_p: any, v: number) => axis(v), title:(p: any) => `${r.name} (${unitOf(p)}, Binance)`, noteClass:'dv-note', noteOuts:r.outs.map((o: any) => o.k), noteOnly:price,
    inputs:[...PERIOD_INPUTS, { key:'show', label:'Show', kind:'select', options:['all', 'futures', 'spot'], labels:{ all:'All', futures:'Futures', spot:'Spot' }, def:'all' }, { key:'unit', label:'Unit', kind:'select', options:['USDT', 'Coins'], def:'USDT', hint:'USDT: each candle\'s coins at its own price' },
      ...LINES_OF.map(w => bool(w.on, w.name, { when:(p: any) => listed(p).includes(w) })), ...(price ? [bool('box', 'Show box')] : [...base.inputs, { key:'legendShut', label:'Colour legend shut', kind:'bool', def:false, when:() => false }])],
    outsOf:(p: any) => r.outs.filter((o: any) => LINES_OF.some(w => w.out === o.k && on(p, w))).map((o: any) => price ? { ...o, scale:'right', fmt:signed, axis, minMove:.01 } : o),
    ...(price ? { box, boxSide:true, hl:true } : { keys:(p: any) => listed(p).filter(w => on(p, w)).map(w => [w.out, null, w.words]) }),
    /* room for the names at the lines' ends, over the colour legend and under the title */
    ...(price ? {} : { scaleOf:(_pt: any, whole: { minValue: number; maxValue: number }) => { const pad = .14 * (whole.maxValue - whole.minValue || 1); return { minValue:whole.minValue - pad, maxValue:whole.maxValue + pad } } }),
    endLabels:true, viewBound:true, viewKey:(p: any) => (p.start ?? 'view') === 'view' ? String(api.view()[0]) : null, compute, pickPeriod, pickLabel, pickSpan, spanOn, spanColor:'#b45309',
    inkOf:(pt: any) => LINES_OF.find(w => w.out === pt.o.k)?.ink ?? null,
    note:(i: number, raw: any, p: any, shift = 0) => { if (!has(raw)) return why(raw); const since = spell(raw._from, raw._to), k = i - shift;
      if (!price) return [since, k < raw._s ? 'before the start' : 'longs and shorts are estimates', ...less(raw, p)].join(' · ');
      return p.box !== false ? '' : [since, ...listed(p).filter(w => on(p, w) && raw[w.out][k] !== null).map(w => `<b style="color:${w.ink}">${w.name}</b> ${signed(raw[w.out][k])}`)].join(' · ') },
  };
}
