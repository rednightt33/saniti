/* EXEC-REFINE-17DEC RF3 (UD400 "1B"): a chart's view taken by its dates and given back to the chart of the next period
   (lw.ts lwCarry): pure, so the page's and the windows' charts use one reading (tests/carry.test.ts). A chart's logical index
   is its session's index in the stock's dates less `off` (0 for a chart of the whole history, the period's first index
   for a chart of the period alone). Since UD423 "B" (the user 2026-12-17) only the charts of the whole history carry their
   view; a chart of its period alone (the page's Close and avg cost card) frames the new period (lw.ts). */
export type Carried = { a: string; fa: number; b: string; fb: number };

/** a chart's view (its logical range) as dates: the session at each edge, held inside the dates, and how far past it */
export function viewDates(dates: readonly string[], v: { from: number; to: number }, off: number): Carried | null {
  if (!dates.length) return null;
  const at = (x: number) => { const d = x + off, i = Math.max(0, Math.min(dates.length - 1, Math.floor(d))); return [dates[i], d - i] as const };
  const [a, fa] = at(v.from), [b, fb] = at(v.to);
  return { a, fa, b, fb };
}
/** a carried view as a chart's logical range, or null when one of its dates is not in the chart's dates */
export function carriedRange(dates: readonly string[], at: Carried, off: number): { from: number; to: number } | null {
  const a = dates.indexOf(at.a), b = dates.indexOf(at.b);
  return a < 0 || b < 0 ? null : { from: a + at.fa - off, to: b + at.fb - off };
}
