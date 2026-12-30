/* Longer candles put together from a chart's own, for a question that names them ("support di candle 4 jam" over candles of an hour): nothing is loaded for it. A day begins at 00:00 of the chart's clock, a week on Monday, as the published ones do
   (data/timeframe.ts bucketKey). The first of them is left out where the chart begins in the middle of it. */
import { SECONDS, startOf } from '../../../data/derivatives';
import { bucketKey, isIntraday, type Timeframe } from '../../../data/timeframe';

export interface Raw { dates: readonly string[]; o: number[]; h: number[]; l: number[]; c: number[]; v: (number | null)[] }
const RANK: Record<string, number> = { ...SECONDS, D:86400, W:7 * 86400, M:30 * 86400 };
/** the key of the candle of `to` that holds a moment */
const holds = (key: string, to: Timeframe): string => { if (!isIntraday(to)) { const d = key.slice(0, 10); return to === 'D' ? d : bucketKey(d, to) } const t = startOf(key), s = SECONDS[to]; return new Date((t - t % s) * 1000).toISOString().slice(0, 16) };
/** null where `to` is no longer than the chart's own candles */
export function longer(x: Raw, own: Timeframe, to: Timeframe): Raw | null {
  if (!(RANK[to] > RANK[own]) || !RANK[own]) return null; const out: Raw = { dates:[], o:[], h:[], l:[], c:[], v:[] }, dates = out.dates as string[]; let was = '';
  for (let i = 0; i < x.dates.length; i++) {
    const k = holds(x.dates[i], to), j = dates.length - 1; if (k !== was) { was = k; dates.push(k.length === 7 ? `${k}-01` : k); out.o.push(x.o[i]); out.h.push(x.h[i]); out.l.push(x.l[i]); out.c.push(x.c[i]); out.v.push(x.v[i]); continue }
    out.h[j] = Math.max(out.h[j], x.h[i]); out.l[j] = Math.min(out.l[j], x.l[i]); out.c[j] = x.c[i]; const v = x.v[i]; if (v !== null) out.v[j] = (out.v[j] ?? 0) + v;
  }
  const first = x.dates[0], whole = !first || (isIntraday(own) ? first.slice(0, 16) : first) === (isIntraday(own) && !isIntraday(to) ? `${dates[0]}T00:00` : dates[0]); if (!whole) for (const a of [dates, out.o, out.h, out.l, out.c, out.v] as unknown[][]) a.shift(); return out;
}
