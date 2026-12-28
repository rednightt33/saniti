/* Futures & Spot Loaders (DV12, the user 2026-12-27, mock-ups 32 to 38, "Bangun & pasang"): a period picked on the chart (Alt+B, "Select on chart") or the candles in view, and
   who came in during it: the longs and shorts still open (open interest), the buyers of spot. The box, its switches and its rows are Loaders' own (app/flowIndicators.ts). */
import type { DerivApi } from '../../derivHooks';
import { boxSelect, eyeSvg, periodSwitch, pickedEnd, untilLatest, untilRow } from '../../flowIndicators';
import type { Lv } from '../../loadersPaint';
import { rowSeconds, startOf, type Contract } from '../../../data/derivatives';
import { LOAD_COLORS, SELL_COLORS } from '../../../data/loadersView';
import { entries, type Entries, type Side } from './entries';
import { EntryPaint, type EntryEnt } from './entryPaint';

const DAY = 86400, HOUR = 3600;
export const VIEWS = { lines:'Lines', days:'Profile + days', combo:'Profile only' } as const;
type View = keyof typeof VIEWS;
const viewOf = (p: any): View => p?.shape in VIEWS ? p.shape : 'days';
interface Who { k: 'long' | 'short' | 'spot'; out: string; name: string; c: string; ink: string; down: boolean; on: string; futures: boolean }
export const WHO: Who[] = [
  { k:'long', out:'in_l', name:'Longs', c:LOAD_COLORS[0], ink:'#b45309', down:false, on:'longOn', futures:true },
  { k:'short', out:'in_s', name:'Shorts', c:SELL_COLORS[0], ink:SELL_COLORS[0], down:true, on:'shortOn', futures:true },
  { k:'spot', out:'in_b', name:'Spot buyers', c:SELL_COLORS[1], ink:'#0e7490', down:false, on:'spotOn', futures:false },
];
const picked = (p: any) => (p?.start ?? 'view') !== 'view' || (p?.end ?? 'view') !== 'view';
const listed = (p: any) => WHO.filter(w => p.show === 'futures' ? w.futures : p.show === 'spot' ? !w.futures : true);

const MONTHS = 'Jan Feb Mar Apr May Jun Jul Aug Sep Oct Nov Dec'.split(' '), two = (n: number) => String(n).padStart(2, '0');
/** a moment in words, UTC: its hour only where `hour` */
export const moment = (t: number, hour: boolean, year = true) => { const d = new Date(t * 1000); return `${d.getUTCDate()} ${MONTHS[d.getUTCMonth()]}${year ? ` ${d.getUTCFullYear()}` : ''}${hour ? ` ${two(d.getUTCHours())}:${two(d.getUTCMinutes())}` : ''}` };
const isoOf = (t: number) => new Date(t * 1000).toISOString().slice(0, 16).replace('T', ' ');

/** the settings of its own: a period, how far it runs, and what of it is drawn. The figures follow the period, the unit and nothing else */
const INPUTS = [
  { key:'start', label:'From', kind:'date', def:'view' }, { key:'end', label:'To', kind:'date', def:'view' },
  { key:'until', label:'Period until', kind:'select', options:['pick', 'latest'], labels:{ pick:'End of pick', latest:'Latest data' }, def:'pick', when:(p: any) => !!pickedEnd(p) },
  { key:'shape', label:'View', kind:'select', options:Object.keys(VIEWS), labels:VIEWS, def:'days', hint:'Lines: each average entry as it moved. Profile + days: how much came in at each price, and when. Profile only: the prices alone.' },
  { key:'show', label:'Show', kind:'select', options:['all', 'futures', 'spot'], labels:{ all:'All', futures:'Futures', spot:'Spot' }, def:'all' },
  { key:'unit', label:'Unit', kind:'select', options:['USDT', 'Coins'], def:'USDT' },
  { key:'band', label:'Shade the picked period', kind:'bool', def:true, when:(p: any) => !!pickedEnd(p) },
  { key:'box', label:'Show box', kind:'bool', def:true },
  ...WHO.map(w => ({ key:w.on, label:`${w.name} on the chart`, kind:'bool', def:true, when:() => false })),
];

/** @param rows the contract in a timeframe, listened to while the chart stands; @param coin its name; @param write an amount in figures */
export function entryDef(r: any, base: any, api: DerivApi, contract: (tf: string) => Contract, coin: string, write: (v: number) => string, pct: (v: number) => string) {
  const step = rowSeconds(api.tf), length = api.tf === 'W' ? 7 * DAY : api.tf === 'M' ? 31 * DAY : step, starts = api.keys.map(startOf), n = starts.length, days = api.keys.every(k => k.length <= 10);
  /** the end of candle i: where the next one begins; the last one, a week or a month at most, has no end yet */
  const endOf = (i: number) => i + 1 < n ? starts[i + 1] : Infinity, blank = () => new Array(n).fill(null);
  const candleAt = (t: number) => { let a = 0, b = n; while (a < b) { const m = (a + b) >> 1; if (starts[m] <= t) a = m + 1; else b = m } return a - 1 };
  /** the period in seconds, [from, to). A day picked is the whole day; an hour picked is that candle's first and last minute */
  const range = (p: any): [number, number] => {
    const [a, b] = api.view(), date = (v: unknown) => typeof v === 'string' && v !== 'view' ? v : null, s = date(p.start), e = date(p.end);
    return [s ? startOf(s) : starts[Math.max(0, a)] ?? 0, e ? (untilLatest(p) ? Infinity : startOf(e) + (e.length > 10 ? 60 : DAY)) : endOf(Math.min(n - 1, b))];
  };
  /** the finest rows that reach back to the start of the period (or to the contract's own beginning), the same on every timeframe: the chart's own below an hour, else the hours,
      else 4 hours, else the days. A period before the chart's own file was counted from the file's first candle under the dates picked, and a coin younger than the period was
      read from its days (check round audit-5, F3, F7, F8; ERRORS M1524) */
  const source = (from: number): Contract => {
    let c: Contract | null = null, born: number | null = null;
    for (const tf of [...(step < HOUR ? [api.tf] : []), '1h', '4h', 'D']) {
      c = contract(tf); if (c.state !== 'ready') return c;
      const begins = c.begins(); if (begins <= from + rowSeconds(tf)) return c;
      if (born === null) { const all = contract('D'); if (all.state !== 'ready') return all.state === 'loading' ? all : c; born = all.begins() }
      if (begins - begins % DAY <= born) return c;
    }
    return c!;
  };
  const value = (p: any, s: Side) => p.unit === 'Coins' ? s.coins : s.usdt, unitOf = (p: any) => p.unit === 'Coins' ? coin : 'USDT';
  const dist = (w: Who, s: Side, close: number | null) => s.avg === null || close === null ? null : 100 * (close / s.avg - 1) * (w.down ? -1 : 1);
  let memo: { key: string; E: Entries; /** the first row of the period with a spot figure */ spot: number | null } | null = null;
  const compute = (p: any) => {
    const out: any = Object.fromEntries(WHO.map(w => [w.out, blank()])); if (!api.live || !n) return out;
    const [from, to] = range(p), c = source(from); out._state = c.state;
    if (c.state !== 'ready' || !(to > from)) return out;
    const key = [c.tf, c.version, from, to].join(); if (memo?.key !== key) { const rows = c.between(from - 2 * rowSeconds(c.tf), to); memo = { key, E:entries(rows, from, to), spot:rows.find(r => r.t >= from && r.su !== null)?.t ?? null } }
    const E = memo.E; if (!E.times.length) return out;
    const lines = viewOf(p) === 'lines', s = Math.max(0, candleAt(E.times[0])), e = Math.max(s, candleAt(E.times[E.times.length - 1])), on = new Set(listed(p).filter(w => p[w.on] !== false).map(w => w.k));
    if (lines) for (const w of WHO) if (on.has(w.k)) E.times.forEach((t, i) => { const k = candleAt(t); if (k >= 0) out[w.out][k] = E[w.k].line[i] });
    const ents = listed(p).map((w): EntryEnt => { const S = E[w.k], foot = new Map<number, number>();
      /* a lot keeps the moment it came in (the card names it); at the foot it stands on its candle, one before the chart's first candle on none */
      const lots = S.lots.map(x => ({ t:x.t, price:x.price, net:p.unit === 'Coins' ? x.coins : x.coins * x.price })); for (const x of lots) { const k = candleAt(x.t); if (k >= 0) foot.set(k, (foot.get(k) ?? 0) + x.net) }
      return { id:w.name, name:w.name, codes:[w.name], side:'l', listed:false, c:w.c, ink:w.ink, down:w.down, held:w.futures ? 'still open' : 'bought', on:on.has(w.k), net:value(p, S), cost:S.avg, dist:dist(w, S, E.close), line:[], days:lots, foot, unit:unitOf(p), write, gain:(d => d === null ? '' : pct(d))(dist(w, S, E.close)) } });
    const lv: Lv = { shape:viewOf(p), s, e, ents, zones:[], names:false, show:true, unit:'Candles', costWord:'Avg entry', candles:t => t >= 0 && t < n ? [t, t] : null, day:t => moment(t < n ? starts[t] : t, !days, false) };         // a candle, or a moment
    return Object.assign(out, { _lv:lv, _E:E, _from:from, _to:to, _rows:rowSeconds(c.tf), _begins:c.begins(), _spot:memo.spot });
  };
  const why = (raw: any) => !api.live ? 'Needs live data' : raw?._state === 'loading' ? 'Loading' : raw?._state === 'failed' ? 'Could not be loaded: trying again' : raw?._state === 'none' ? 'No futures data for this coin' : 'No futures data in this period';
  const when = (raw: any, p: any) => { if (raw?._from === undefined) return ''; const { _from:a, _to:b } = raw, open = b === Infinity || b > Date.now() / 1000;
    /* the end is the last day, or the last minute, that counts: "8 Nov 00:00" on the candle of 7 Nov 20:00 would name a day that is not in it */
    const whole = a % DAY === 0 && (open || b % DAY === 0); if (open) return `from ${moment(a, !whole)}`;
    const z = whole ? b - DAY : b - 60, year = new Date(a * 1000).getUTCFullYear() !== new Date(z * 1000).getUTCFullYear(); return whole && z <= a ? moment(a, false) : `${moment(a, !whole, year)} – ${moment(z, !whole)}` };
  const esc = (s: string) => s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/"/g, '&quot;');
  const box = (raw: any, p: any): string => {
    const shape = viewOf(p), H = api.hl(), E = raw?._E as Entries | undefined, on = !!pickedEnd(p);
    const head = `<div class="ldb-head" data-drag="1"><b>${esc(r.name)}</b><span class="ldb-when">${when(raw, p)}</span><span class="ldb-acts">${periodSwitch(!picked(p), 'Choose a period on the chart (as Alt+B); off: the candles in view')}
      <button type="button" class="ldb-x" data-param="box" data-v="false" aria-label="Hide the box" title="Hide the box (Settings → Show box brings it back; the chart keeps what it shows)">×</button></span></div>
      <div class="ldb-ctl ldb-tabs"><span class="ldb-sg" role="group" aria-label="View">${(Object.keys(VIEWS) as View[]).map(v => `<button type="button" data-param="shape" data-v="${v}" aria-pressed="${v === shape}">${VIEWS[v]}</button>`).join('')}</span></div>${untilRow(p, shape === 'lines' ? 'lines' : 'days', 'futures data')}
      <div class="ldb-ctl">${boxSelect('show', 'Show', [['all', 'All'], ['futures', 'Futures'], ['spot', 'Spot']], p.show)}${boxSelect('unit', 'Unit', [['USDT', 'USDT'], ['Coins', coin]], p.unit)}${on ? `<label class="ldb-chk" title="The orange shading of the picked period; its two ends stay marked"><input type="checkbox" data-param="band" data-not="1"${p.band === false ? ' checked' : ''}>Hide overlay</label>` : ''}</div>`;
    if (!E) return head + `<div class="ldb-empty">${why(raw)}</div>`;
    const row = (w: Who) => { const S = E[w.k], d = dist(w, S, E.close), shown = p[w.on] !== false, name = w.futures ? w.name : 'Buyers', tip = `${shown ? 'Hide' : 'Show'} ${w.name.toLowerCase()} on the chart`;
      return `<tr data-hl="${w.name}" class="${H?.has(w.name) ? 'ldb-hl' : H?.size && WHO.some(x => H.has(x.name)) || !shown ? 'ldb-dim' : ''}" title="Click to highlight ${w.name.toLowerCase()} on the chart (Ctrl+click: add)"><td><span class="ldb-b" style="--c:${w.c}">${name}</span><button type="button" class="ldb-eye${shown ? '' : ' off'}" data-param="${w.on}" data-v="${!shown}" aria-pressed="${shown}" aria-label="${tip}" title="${tip}">${eyeSvg(shown)}</button></td>
        <td>${S.avg === null ? '—' : write(value(p, S))}</td><td>${S.avg === null ? '—' : api.price(S.avg)}</td><td class="${d === null ? '' : d >= 0 ? 'up' : 'down'}">${d === null ? '—' : pct(d)}</td></tr>` };
    const group = (t: string, tip: string, l: Who[]) => l.length ? `<tr class="ldb-grp" title="${tip}"><td colspan="4">${t}</td></tr>${l.map(row).join('')}` : '', L = listed(p);
    const till = E.at === null ? 0 : E.at + raw._rows, price = E.close === null ? '' : `${till > Date.now() / 1000 ? 'Latest futures price' : `Futures price at ${till % DAY ? moment(till - 60, true, false) : `the end of ${moment(till - DAY, false, false)}`} UTC`}: ${api.price(E.close)}`;
    const rows = raw._rows, by = rows > 4 * HOUR ? 'daily' : '4-hour', first = E.times[0], spot = L.some(w => !w.futures);
    const less = [first - raw._from >= Math.max(rows, 2 * HOUR) ? `Counted from ${moment(first, first % DAY !== 0)}: the futures data begins there` : '', rows > HOUR ? `Read from ${by} candles, which reach back this far; the hourly ones do not` : '',
      spot && raw._spot === null ? 'No spot data in this period' : spot && raw._spot - first >= Math.max(rows, 2 * HOUR) ? `Spot counted from ${moment(raw._spot, raw._spot % DAY !== 0)}: its data begins there` : '',
      L.some(w => w.futures) && E.gaps ? E.gaps === E.times.length ? 'Who opened and closed is not known in this period: no longs or shorts to count' : `Who opened and closed is not known in ${Math.max(1, Math.round(100 * E.gaps / E.times.length))}% of the period: longs and shorts miss that part` : ''].filter(Boolean);
    return head + `<div class="ldb-scroll"><table class="ldb-t ldb-ld"><thead><tr><th>Side</th><th title="${p.unit === 'Coins' ? 'Coins' : 'USDT, at the price they came in at'}">Amount</th><th title="The average price they came in at">Avg entry</th><th title="Their gain or loss at the price below">vs price</th></tr></thead><tbody>${
      group('Futures (still open, estimate)', 'Positions opened in the period and not closed by its end, estimated from open interest and who traded aggressively', L.filter(w => w.futures))}${
      group('Spot (bought)', `The ${rows > 4 * HOUR ? 'days' : rows > HOUR ? '4-hour candles' : 'hours'} in which aggressive buying was larger than aggressive selling`, L.filter(w => !w.futures))}</tbody></table>
      <p class="ldb-foot">${[price, ...less].filter(Boolean).join('<br>')}</p><p class="ldb-hint"><span>Click a row to highlight it ·</span> <span>Ctrl+click adds · Esc clears</span><br><span>The eye hides or shows a position on the chart</span></p></div>`;
  };
  return {
    ...base, job:undefined, inputs:INPUTS, title:(p: any) => `${r.name} (${unitOf(p)}, Binance)`, noteOnly:true, noteClass:'dv-note',
    viewBound:true, viewKey:(p: any) => (p.start ?? 'view') === 'view' || (p.end ?? 'view') === 'view' ? api.view().join(':') : null,
    view:true, paint:EntryPaint, hl:true, endLabels:true, box, boxSide:true, compute,
    /* the period as picked: whole days, or on an intraday chart from the first candle's first minute to the last one's last */
    pickPeriod:(from: string, to: string, k?: [string, string]) => k && k[0].length > 10 ? { start:k[0], end:isoOf(startOf(k[1]) + step - 60) } : { start:from, end:to },
    pickLabel:'Pick a period on the chart', spanColor:'#b45309',
    pickSpan:(p: any): [string, string] | null => pickedEnd(p) ? p.start.length > 10 && p.end.length > 10 && !(p.start.endsWith('00:00') && p.end.endsWith('23:59')) ? [p.start, p.end] : [p.start.slice(0, 10), p.end.slice(0, 10)] : null,
    spanOn:(p: any): [number, number] => { const [a, b] = range({ ...p, until:'pick' }), i = Math.max(0, candleAt(a)); return a >= (n ? starts[n - 1] + length : 0) || b <= starts[0] ? [-1, -1] : [i, candleAt(b - 1)] },
    /* the row in the legend: the averages while the box is hidden, and why there is none */
    note:(_i: number, raw: any, p: any) => !raw?._E ? why(raw) : p.box !== false ? '' : listed(p).filter(w => p[w.on] !== false && raw._E[w.k].avg !== null).map(w => `<b style="color:${w.ink}">${w.name}</b> ${api.price(raw._E[w.k].avg)}`).join(' · '),
  };
}
