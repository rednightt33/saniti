/* The references whose values exist on the daily bars only (EXEC-MULTI-TIMEFRAME F3, user go 2026-12-07; UD172 B):
   a condition that reads one reads the daily bars whatever the definition's base timeframe. One source for the
   worker's validate.ts (conditionTimeframe) and the page (F4: such a card shows Daily and offers no other timeframe).
   Pure and free of imports, so the page carries it without the worker's validator. */

/** The daily-only reference kinds, with what they are and why: a Flow indicator (broker data, published per session),
    a cross-section (return rank, a rank across stocks: computed over every stock's daily bars), a universe attribute
    (last, 1D change, ADV20: daily, the plan's assumption). Each is a metric reference kind of validate.ts REF_KEYS
    (tests/core/timeframe.test.ts holds that), so an object of a validated test with one of these kinds is a reference. */
export const DAILY_ONLY: Readonly<Record<string, string>> = {
  flow: 'a Flow indicator, whose broker data is published per session',
  xsection: 'a comparison across stocks, computed on every stock\'s daily bars',
  rank: 'a rank across stocks, computed on every stock\'s daily bars',
  universe: 'a stock attribute (last price, 1-day change, ADV20), which is daily',
};

/** The first daily-only reference of a test (DAILY_ONLY), with its path, or null. `maxDepth` bounds the walk (the
    worker passes its own nesting bound; a deeper object is not looked into, and validation refuses it anyway). */
export function dailyOnlyRef(x: unknown, field: string, maxDepth = 128, depth = 0): { field: string; why: string } | null {
  if (depth > maxDepth || !x || typeof x !== 'object') return null;
  if (Array.isArray(x)) {
    for (let i = 0; i < x.length; i++) { const r = dailyOnlyRef(x[i], `${field}[${i}]`, maxDepth, depth + 1); if (r) return r }
    return null;
  }
  const o = x as Record<string, unknown>;
  if (typeof o.kind === 'string' && Object.prototype.hasOwnProperty.call(DAILY_ONLY, o.kind)) return { field, why: DAILY_ONLY[o.kind] };
  for (const [k, v] of Object.entries(o)) { const r = dailyOnlyRef(v, `${field}.${k}`, maxDepth, depth + 1); if (r) return r }
  return null;
}
