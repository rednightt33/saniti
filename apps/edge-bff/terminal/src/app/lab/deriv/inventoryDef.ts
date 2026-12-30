/* Futures & Spot Inventory (DV18, a pane of its own) and its lines on the price chart (DV19, the right axis), as Broker Inventory and Broker Inventory · Price Chart: the count is
   inventory.ts, the period period.ts, both read from the contract's rows as Futures & Spot Loaders does. The colours and the box are Loaders' own. */
import type { DerivApi } from '../../derivHooks';
import { boxSelect, eyeSvg, periodSwitch, untilRow } from '../../flowIndicators';
import { DAY, rowSeconds, type Contract } from '../../../data/derivatives';
import { carry, inventory, newest, type Inventory } from './inventory';
import { finest, moment, PERIOD_INPUTS, periodIn, picked, spell } from './period';

const HOUR = 3600;
interface Who { out: string; name: string; on: string; futures: boolean; c: string; ink: string; col: 'longs' | 'shorts' | 'spot' | 'oi'; tip: (coins: boolean) => string; words: (coins: boolean) => string }
export const LINES_OF: Who[] = [
  { out:'inv_l', name:'Longs', on:'longOn', futures:true, c:'#f0903a', ink:'#b45309', col:'longs', tip:() => 'Longs opened less longs closed by aggressive traders (estimate)', words:() => 'Long: dibuka dikurangi ditutup (perkiraan)' },
  { out:'inv_s', name:'Shorts', on:'shortOn', futures:true, c:'#34489c', ink:'#34489c', col:'shorts', tip:() => 'Shorts opened less shorts closed by aggressive traders (estimate)', words:() => 'Short: dibuka dikurangi ditutup (perkiraan)' },
  { out:'inv_oi', name:'Open interest', on:'oiOn', futures:true, c:'#8a8a8a', ink:'#6b6b6b', col:'oi',
    tip:coins => coins ? 'The change of open interest (exact). Longs and Shorts split it' : 'Coins added to open interest less coins taken off, each at its price of that time. Longs and Shorts split it. Not the change of its value; in coins it is exact',
    words:coins => coins ? 'Perubahan open interest (tepat)' : 'Perubahan open interest (koin × harga saat itu)' },
  { out:'inv_b', name:'Spot', on:'spotOn', futures:false, c:'#7accf3', ink:'#0e7490', col:'spot', tip:() => 'Aggressive buying less aggressive selling on spot: not what anyone holds', words:() => 'Spot: beli dikurangi jual agresif' },
];
const on = (p: any, w: Who) => p[w.on] !== false && (p.show === 'futures' ? w.futures : p.show === 'spot' ? !w.futures : true);
const listed = (p: any) => LINES_OF.filter(w => p.show === 'futures' ? w.futures : p.show === 'spot' ? !w.futures : true);

/** @param write an amount in figures; @param axis the same in four figures */
export function inventoryDef(r: any, base: any, api: DerivApi, contract: (tf: string) => Contract, coin: string, write: (v: number) => string, axis: (v: number) => string) {
  const { step, starts, n, lastEnd, candleAt, range, pickPeriod, pickLabel, pickSpan, spanOn } = periodIn(api), source = finest(api.tf, contract), price = r.zone === 'overlay', signed = (v: number) => (v > 0 ? '+' : '') + write(v);
  const coins = (p: any) => p.unit === 'Coins', unitOf = (p: any) => coins(p) ? coin : 'USDT', dated = (v: unknown) => typeof v === 'string' && v !== 'view';
  /* a contract's rows, read once for each of its versions: the chart being dragged counts from another candle at every step (80 ms a step over 17,000 rows read anew, 5 to 13 from these) */
  const read = new Map<string, { version: number; rows: ReturnType<Contract['between']> }>(), rowsOf = (c: Contract) => { let k = read.get(c.tf); if (k?.version !== c.version) read.set(c.tf, k = { version:c.version, rows:c.between(-Infinity, Infinity) }); return k!.rows };
  const placeOf = (rows: readonly { t: number }[], t: number) => { let a = 0, b = rows.length; while (a < b) { const m = (a + b) >> 1; if (rows[m].t < t) a = m + 1; else b = m } return a };
  /** the rows of [from, to) counted, the one before it with them: open interest at its start */
  const count = (c: Contract, from: number, to: number, p: any) => { const rows = rowsOf(c), step = rowSeconds(c.tf); return inventory(rows.slice(placeOf(rows, from - 2 * step), placeOf(rows, to)), from, to, !coins(p), step) };
  /** what the last 24 hours of the period added, from rows of an hour or less on every timeframe; none in a shorter period, or where the hours do not reach */
  const lastDay = (h: Contract, from: number, to: number, p: any): Inventory | null => {
    if (h.state !== 'ready') return null; const rows = rowsOf(h), last = rows[placeOf(rows, to) - 1]?.t; if (last === undefined || last < from) return null;
    const since = Math.min(to, last + rowSeconds(h.tf)) - DAY; return since < from || h.begins() > since ? null : count(h, since, to, p);
  };
  let memo: { key: string; I: Inventory; day: Inventory | null; on: Record<string, (number | null)[]> } | null = null;
  const compute = (p: any) => {
    const out: any = Object.fromEntries(LINES_OF.map(w => [w.out, new Array(n).fill(null)])); if (!api.live || !n) return out;
    /* from the first candle in view on, to the newest one; a picked period ends where it was picked, or goes on to the newest. Never past the chart's last candle: prices that come
       later than the contract's figures had all of these on that one candle */
    const [from, end] = range(p), to = dated(p.end) ? end : Infinity, till = Math.min(to, lastEnd), c = source(from); out._state = c.state; if (c.state !== 'ready') return out;
    if (!(to > from)) return Object.assign(out, { _turned:true });
    const h = rowSeconds(c.tf) <= HOUR ? c : contract('1h'), key = [c.tf, c.version, h.state, h.version, from, till, p.unit].join();
    if (memo?.key !== key) {
      const I = count(c, from, till, p), rows = rowSeconds(c.tf), lines: Record<string, (number | null)[]> = {};
      /* a row's figure stands on the candle in which the row ends: the hours of a day on the day; a row between two candles on the one after it, as in every futures indicator
         (data/derivativeRows.ts `on`), or on the one before where the period ends there */
      let k = I.t.length ? candleAt(I.t[0] + rows - 1) : 0; const place = I.t.map(t => { while (k + 1 < n && starts[k + 1] <= t + rows - 1) k++; return step <= DAY && api.tf !== 'W' && api.tf !== 'M' && k >= 0 && k + 1 < n && t + rows > starts[k] + step && starts[k + 1] < till ? k + 1 : k });
      for (const w of LINES_OF) { const line = new Array(n).fill(null), of = I[w.col]; for (let i = 0; i < place.length; i++) if (of[i] !== null && place[i] >= 0) line[place[i]] = of[i]; lines[w.out] = carry(line) }
      memo = { key, I, day:lastDay(h, from, till, p), on:lines };
    }
    const first = LINES_OF.map(w => (out[w.out] = memo!.on[w.out]).findIndex((v: number | null) => v !== null)).filter(k => k >= 0);
    return Object.assign(out, { _I:memo.I, _day:memo.day, _from:from, _to:to, _s:first.length ? Math.min(...first) : n, _rows:rowSeconds(c.tf), _late:c.late && to > Date.now() / 1000, _stopped:to > Date.now() / 1000 ? c.quietSince().oi : null });
  };
  const why = (raw: any) => !api.live ? 'Needs live data' : raw?._state === 'loading' ? 'Loading' : raw?._state === 'failed' ? 'Could not be loaded: trying again' : raw?._state === 'none' ? 'No futures data for this coin' : raw?._turned ? 'The period ends before it starts' : 'No futures data in this period';
  const has = (raw: any) => !!raw?._I && (raw._I.futuresFrom !== null || raw._I.spotFrom !== null), at = (t: number) => moment(t, t % DAY !== 0);
  /** what the lines leave out */
  const less = (raw: any, p: any): string[] => { const I = raw._I as Inventory, fut = listed(p).some(w => w.futures), spot = listed(p).some(w => !w.futures), rows = raw._rows, late = Math.max(rows, 2 * HOUR); return [
    raw._late ? 'Live figures are late' : raw._stopped && fut ? `Open interest stopped coming at ${at(raw._stopped)} UTC` : '',
    rows > HOUR ? `Read from ${rows > 4 * HOUR ? 'daily' : '4-hour'} candles, which reach back this far; the hourly ones do not` : '',
    fut && I.futuresFrom === null ? 'No futures data in this period' : fut && I.futuresFrom! - raw._from >= late ? `Futures counted from ${at(I.futuresFrom!)}: the data begins there` : '',
    fut && I.hole && I.hole[1] - I.hole[0] >= DAY ? `No futures data ${spell(...I.hole)}` : '',
    fut && I.unsplit > .01 * I.most ? `${write(I.unsplit)} ${unitOf(p)} of the change in open interest could not be split into longs and shorts (missing data)` : '',
    !spot ? '' : !api.spot ? 'No Binance spot pair for this coin' : I.spotFrom === null ? 'No spot data in this period' : I.spotFrom - raw._from >= late ? `Spot counted from ${at(I.spotFrom)}: the data begins there` : ''].filter(Boolean) };
  const box = (raw: any, p: any): string => {
    const H = api.hl(), head = `<div class="ldb-head" data-drag="1"><b>Futures &amp; Spot Inventory</b><span class="ldb-when">${raw?._from === undefined ? '' : spell(raw._from, raw._to)}</span><span class="ldb-acts">${periodSwitch(!picked(p), 'Choose a period on the chart (as Alt+B): the count starts at its first candle; off: from the first candle in view')}
      <button type="button" class="ldb-x" data-param="box" data-v="false" aria-label="Hide the box" title="Hide the box (Settings → Show box brings it back; the lines stay)">×</button></span></div>${untilRow(p, 'days', 'data')}
      <div class="ldb-ctl">${boxSelect('show', 'Show', [['all', 'All'], ['futures', 'Futures'], ['spot', 'Spot']], p.show)}${boxSelect('unit', 'Unit', [['USDT', 'USDT'], ['Coins', coin]], p.unit)}</div>`;
    if (!has(raw)) return head + `<div class="ldb-empty">${why(raw)}</div>`;
    const cell = (v: number | null) => `<td class="${v === null ? '' : v >= 0 ? 'up' : 'down'}">${v === null ? '—' : signed(v)}</td>`, ended = raw._to < Date.now() / 1000, notes = less(raw, p);
    const row = (w: Who) => { const shown = p[w.on] !== false, tip = `${shown ? 'Hide' : 'Show'} ${w.name.toLowerCase()} on the chart`;
      return `<tr data-hl="${w.name}" class="${H?.has(w.name) ? 'ldb-hl' : H?.size && LINES_OF.some(x => H.has(x.name)) || !shown ? 'ldb-dim' : ''}" title="${w.tip(coins(p))}. Click to highlight it on the chart (Ctrl+click: add)"><td><span class="ldb-b" style="--c:${w.c}">${w.name}</span><button type="button" class="ldb-eye${shown ? '' : ' off'}" data-param="${w.on}" data-v="${!shown}" aria-pressed="${shown}" aria-label="${tip}" title="${tip}">${eyeSvg(shown)}</button></td>
        ${cell(newest(raw._I[w.col]))}${cell(raw._day ? newest(raw._day[w.col]) : null)}</tr>` };
    const group = (t: string, tip: string, l: Who[]) => l.length ? `<tr class="ldb-grp" title="${tip}"><td colspan="3">${t}</td></tr>${l.map(row).join('')}` : '', L = listed(p);
    return head + `<div class="ldb-scroll"><table class="ldb-t ldb-ld"><thead><tr><th>Line</th><th title="Since the start, to the ${ended ? 'end of the period' : 'newest data'}, in ${coins(p) ? 'coins' : 'USDT: futures coins at their price of that time, spot at what was paid'}">Net</th><th title="The change over the last 24 hours${ended ? ' of the period' : ''}; none for a shorter period">${ended ? 'Final 24h' : '24h'}</th></tr></thead><tbody>${
      group('Futures (longs and shorts are estimates)', 'Every contract has a long and a short, so there are always as many longs as shorts. These two lines split the change of open interest by who was aggressive: one above the other does not mean there are more of them', L.filter(w => w.futures))}${group('Spot', 'Aggressive buying less aggressive selling since the start: not what anyone holds', L.filter(w => !w.futures))}</tbody></table>
      ${notes.length ? `<p class="ldb-foot">${notes.join('<br>')}</p>` : ''}<p class="ldb-hint"><span>Click a row to highlight it ·</span> <span>Ctrl+click adds · Esc clears</span></p></div>`;
  };
  const bool = (key: string, label: string, more: any = {}) => ({ key, label, kind:'bool', def:true, ...more });
  return {
    ...base, job:undefined, format:signed, axisFmt:(_p: any, v: number) => axis(v), title:(p: any) => `${r.name} (${unitOf(p)}, Binance)`, noteClass:'dv-note', noteOuts:r.outs.map((o: any) => o.k), noteOnly:price, named:true,
    inputs:[...PERIOD_INPUTS, { key:'show', label:'Show', kind:'select', options:['all', 'futures', 'spot'], labels:{ all:'All', futures:'Futures', spot:'Spot' }, def:'all' }, { key:'unit', label:'Unit', kind:'select', options:['USDT', 'Coins'], def:'USDT', hint:'USDT: futures coins at their price of that time, spot at what was paid' },
      ...LINES_OF.map(w => bool(w.on, w.name, { when:(p: any) => listed(p).includes(w) })), ...(price ? [bool('box', 'Show box')] : [...base.inputs, { key:'legendShut', label:'Colour legend shut', kind:'bool', def:false, when:() => false }])],
    outsOf:(p: any) => r.outs.filter((o: any) => LINES_OF.some(w => w.out === o.k && on(p, w))).map((o: any) => price ? { ...o, scale:'right', fmt:signed, axis, minMove:.01 } : o),
    ...(price ? { box, boxSide:true, hl:true } : { keys:(p: any) => listed(p).filter(w => on(p, w)).map(w => [w.out, null, w.words(coins(p))]) }),
    /* room for the names at the lines' ends, over the colour legend and under the title */
    ...(price ? {} : { scaleOf:(_pt: any, whole: { minValue: number; maxValue: number }) => { const pad = .14 * (whole.maxValue - whole.minValue || 1); return { minValue:whole.minValue - pad, maxValue:whole.maxValue + pad } } }),
    endLabels:true, viewBound:true, viewKey:(p: any) => (p.start ?? 'view') === 'view' ? String(api.view()[0]) : null, compute, pickPeriod, pickLabel, pickSpan, spanOn, spanColor:'#b45309',
    inkOf:(pt: any) => LINES_OF.find(w => w.out === pt.o.k)?.ink ?? null,
    note:(i: number, raw: any, p: any, shift = 0) => { if (!has(raw)) return why(raw); const since = spell(raw._from, raw._to), k = i - shift;
      const estimate = listed(p).some(w => (w.col === 'longs' || w.col === 'shorts') && on(p, w)) ? 'longs and shorts are estimates' : '', tail = [estimate, ...less(raw, p)];
      if (!price) return [since, ...(k < raw._s ? ['before the start', ...tail.slice(1)] : tail)].filter(Boolean).join(' · ');
      return p.box !== false ? '' : [since, ...listed(p).filter(w => on(p, w) && raw[w.out][k] !== null).map(w => `<b style="color:${w.ink}">${w.name}</b> ${signed(raw[w.out][k])}`), ...tail].filter(Boolean).join(' · ') },
  };
}
