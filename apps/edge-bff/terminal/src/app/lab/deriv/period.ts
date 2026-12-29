/* A period of a coin's candles, for the indicators that count one (Futures & Spot Loaders, Futures & Spot Inventory): the candles in view, or the one picked on the chart (Alt+B, "Select on
   chart"), as whole days or, on an intraday chart, from the first candle's first minute to the last one's last. */
import type { DerivApi } from '../../derivHooks';
import { pickedEnd, untilLatest } from '../../flowIndicators';
import { DAY, rowSeconds, startOf, type Contract } from '../../../data/derivatives';

const MONTHS = 'Jan Feb Mar Apr May Jun Jul Aug Sep Oct Nov Dec'.split(' '), two = (n: number) => String(n).padStart(2, '0');
/** a moment in words, UTC: its hour only where `hour` */
export const moment = (t: number, hour: boolean, year = true) => { const d = new Date(t * 1000); return `${d.getUTCDate()} ${MONTHS[d.getUTCMonth()]}${year ? ` ${d.getUTCFullYear()}` : ''}${hour ? ` ${two(d.getUTCHours())}:${two(d.getUTCMinutes())}` : ''}` };
const isoOf = (t: number) => new Date(t * 1000).toISOString().slice(0, 16).replace('T', ' ');
/** [from, to) in words; an end that is open, or still to come: "from" alone */
export const spell = (a: number, b: number) => { const open = b === Infinity || b > Date.now() / 1000;
  /* the end is the last day, or the last minute, that counts: "8 Nov 00:00" on the candle of 7 Nov 20:00 would name a day that is not in it */
  const whole = a % DAY === 0 && (open || b % DAY === 0); if (open) return `from ${moment(a, !whole)}`;
  const z = whole ? b - DAY : b - 60, year = new Date(a * 1000).getUTCFullYear() !== new Date(z * 1000).getUTCFullYear(); return whole && z <= a ? moment(a, false) : `${moment(a, !whole, year)} – ${moment(z, !whole)}` };
export const PERIOD_INPUTS = [
  { key:'start', label:'From', kind:'date', def:'view' }, { key:'end', label:'To', kind:'date', def:'view' },
  { key:'until', label:'Period until', kind:'select', options:['pick', 'latest'], labels:{ pick:'End of pick', latest:'Latest data' }, def:'pick', when:(p: any) => !!pickedEnd(p) },
];
export const picked = (p: any) => (p?.start ?? 'view') !== 'view' || (p?.end ?? 'view') !== 'view';

/** the finest rows that reach back to the start of the period (or to the contract's own beginning), the same on every timeframe: the chart's own below an hour, else the hours,
    else 4 hours, else the days. A period before the chart's own file was counted from the file's first candle under the dates picked, and a coin younger than the period was
    read from its days (check round audit-5, F3, F7, F8; ERRORS M1524) */
export const finest = (tf: string, contract: (tf: string) => Contract) => (from: number): Contract => {
  let c: Contract | null = null, born: number | null = null;
  for (const t of [...(rowSeconds(tf) < 3600 ? [tf] : []), '1h', '4h', 'D']) {
    c = contract(t); if (c.state !== 'ready') return c;
    const begins = c.begins(); if (begins <= from + rowSeconds(t)) return c;
    if (born === null) { const all = contract('D'); if (all.state !== 'ready') return all.state === 'loading' ? all : c; born = all.begins() }
    if (begins - begins % DAY <= born) return c;
  }
  return c!;
};

export function periodIn(api: DerivApi) {
  const step = rowSeconds(api.tf), length = api.tf === 'W' ? 7 * DAY : api.tf === 'M' ? 31 * DAY : step, starts = api.keys.map(startOf), n = starts.length;
  /** the end of candle i: where the next one begins; the last one, a week or a month at most, has no end yet */
  const endOf = (i: number) => i + 1 < n ? starts[i + 1] : Infinity;
  /** the last candle's own end: a month's is the next month's first day */
  const last = n ? starts[n - 1] : 0, lastEnd = api.tf === 'M' ? Date.UTC(new Date(last * 1000).getUTCFullYear(), new Date(last * 1000).getUTCMonth() + 1, 1) / 1000 : last + length;
  const candleAt = (t: number) => { let a = 0, b = n; while (a < b) { const m = (a + b) >> 1; if (starts[m] <= t) a = m + 1; else b = m } return a - 1 };
  /** the period in seconds, [from, to). A day picked is the whole day; an hour picked is that candle's first and last minute */
  const range = (p: any): [number, number] => {
    const [a, b] = api.view(), date = (v: unknown) => typeof v === 'string' && v !== 'view' ? v : null, s = date(p.start), e = date(p.end);
    return [s ? startOf(s) : starts[Math.max(0, a)] ?? 0, e ? (untilLatest(p) ? Infinity : startOf(e) + (e.length > 10 ? 60 : DAY)) : endOf(Math.min(n - 1, b))];
  };
  return { step, starts, n, endOf, lastEnd, candleAt, range,
    pickPeriod:(from: string, to: string, k?: [string, string]) => k && k[0].length > 10 ? { start:k[0], end:isoOf(startOf(k[1]) + step - 60) } : { start:from, end:to },
    pickLabel:'Pick a period on the chart',
    pickSpan:(p: any): [string, string] | null => pickedEnd(p) ? p.start.length > 10 && p.end.length > 10 && !(p.start.endsWith('00:00') && p.end.endsWith('23:59')) ? [p.start, p.end] : [p.start.slice(0, 10), p.end.slice(0, 10)] : null,
    spanOn:(p: any): [number, number] => { const [a, b] = range({ ...p, until:'pick' }), i = Math.max(0, candleAt(a)); return a >= (n ? starts[n - 1] + length : 0) || b <= starts[0] ? [-1, -1] : [i, candleAt(b - 1)] },
  };
}
