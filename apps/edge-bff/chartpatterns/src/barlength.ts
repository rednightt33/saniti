/* EXEC-CHART-PATTERNS PS-R8, CP68 A (the user 2026-12-18: "tight kita exclude untuk time frame di bawah 1 jam"; asked
   whether the Terminal keeps drawing them: "No, terminal juga tetap hide it"): the length of one bar, read from the bars'
   own keys (Bars.T), so the engine decides a rule by the timeframe without being told it and without a list of
   timeframes in any caller (the profile's `minBarMinutes`, config.ts).

   - A date key 'YYYY-MM-DD' is a bar of a day or longer: a daily bar, or a weekly or monthly one keyed by the date of its
     first session (the Terminal's W and M). Read as DAY_MINUTES.
   - An intraday key 'YYYY-MM-DDTHH:MM' or 'YYYY-MM-DD HH:MM' (optional ':SS') names the bar's open on the exchange's
     clock (backtest core timekey.ts barKey; the pattern-worker's rows write a space for the T). The bar length is the
     most common positive gap, in minutes, between consecutive keys of the same date (a lunch break, a missing bar or the
     night is a longer gap and rarer; of two gaps equally common, the shorter). Measured on the newest 1h and 4h bars of
     300 stocks (verification/chart_patterns/datasets, 2026-12-18, outside Git): the most common gap is 60 and 240 on
     every one of them (64 to 100 % of a series' gaps; the rest are the lunch break and bars without a trade).
   - Anything else ('b0001', a number, an hour past 23) reads nothing, and a gap that is not positive counts for nothing.
     With no reading yet the length is unknown (null) and a rule by bar length cannot be applied: the engine then reports
     every type (core.ts), so every product caller passes readable keys (the pattern-worker, the Terminal's I68; their
     tests).
   Causal: `BarLength` is fed one key at a time, so what the engine decides at bar t reads the keys up to t only. */

/** the length a date key stands for: one day (a session, or longer) */
export const DAY_MINUTES = 1440;
const DATE = /^(\d{4})-(\d{2})-(\d{2})$/;
const INTRADAY = /^(\d{4}-\d{2}-\d{2})[T ](\d{2}):(\d{2})(?::\d{2})?$/;

/** The bar length known from the keys fed so far (`minutes`, null while unknown). */
export class BarLength {
  private gaps = new Map<number, number>();
  private best = 0; private bestCount = 0;
  private dates = 0;
  private last: { date: string; minute: number } | null = null;
  /** feed the next bar's key (null or unreadable: it reads nothing and breaks the same-date run) */
  push(key: string | null | undefined): void {
    if (typeof key !== 'string') { this.last = null; return }
    if (DATE.test(key)) { this.dates++; this.last = null; return }
    const m = INTRADAY.exec(key);
    const hour = m ? Number(m[2]) : NaN, min = m ? Number(m[3]) : NaN;
    if (!m || hour > 23 || min > 59) { this.last = null; return }
    const at = { date: m[1], minute: hour * 60 + min };
    const gap = this.last && this.last.date === at.date ? at.minute - this.last.minute : 0;
    this.last = at;
    if (gap <= 0) return;
    const n = (this.gaps.get(gap) ?? 0) + 1;
    this.gaps.set(gap, n);
    if (n > this.bestCount || (n === this.bestCount && gap < this.best)) { this.best = gap; this.bestCount = n }
  }
  /** the most common same-date gap of the intraday keys; else a day when date keys were read; else null (unknown) */
  get minutes(): number | null { return this.bestCount ? this.best : this.dates ? DAY_MINUTES : null }
}

/** The bar length of a whole series of keys (`BarLength` fed every key): minutes, or null when the keys do not tell. */
export function barMinutes(keys: ArrayLike<string | null | undefined> | null | undefined): number | null {
  if (!keys) return null;
  const b = new BarLength();
  for (let i = 0; i < keys.length; i++) b.push(keys[i]);
  return b.minutes;
}
