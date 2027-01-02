/* EXEC UD1184 (the user 2027-01-03, of the landing page's "Money Flow": "ketika user tanya, cari saham yang saat ini buying phase atau selling is atau strong buying. Nah, itu harus bisa dijawab"): where a share's money flow stands. The flow and its
   band are those of Institutional vs Retail Net (FL34) to the letter: net buying of the institutional brokers less that of the retail ones, in % of the value traded, against its average of the days before, one standard deviation each way, in the regular market. Six states, a day
   stands in exactly one:

     strong buying, strong selling   outside the band, on its own side of nothing
     buying fades, selling eases     back inside since it was outside, and not on the other side since
     normal buying, normal selling   not outside since it changed sides

   A day whose flow or band is not known has none, and what came before it is not known either: the count starts again. Used by the Screener, the AI and the connector (shared/own-bar.ts) and by the Terminal's Flow recap, so one rule says it everywhere. */
import { FLOW } from '../../../calc/flow';
import type { Days } from './exhaustion';

type Col = (number | null)[];
export const STATE_DEFAULTS = { window:20, usual_len:120 };
/** 3 strong buying, 2 buying fades, 1 normal buying; the same below nothing for selling */
export const STATES = { strong_buying:3, buying_fades:2, normal_buying:1, strong_selling:-3, selling_eases:-2, normal_selling:-1 } as const;
export type StateName = keyof typeof STATES;
/** `flow` with its band (`up`, `lo`) in %; `state`; `days`: how many candles it has stood so, this one counted in, none where it began before anything was known; `turned`: 1 on the day it went into it */
export function moneyState(c: Days, given: Partial<typeof STATE_DEFAULTS>): { flow: Col; up: Col; lo: Col; state: Col; days: Col; was: Col } {
  const p = { ...STATE_DEFAULTS, ...given }, f = FLOW.FL34(c as never, { boards:['Regular'], window:p.window, sd_len:p.usual_len } as never) as unknown as Record<'value' | 'upper' | 'lower' | 'band', Col>, n = f.value.length, state: Col = new Array(n).fill(null), days: Col = new Array(n).fill(null), was: Col = new Array(n).fill(null);
  let side = 0, outside = false, last = 0, since = -1;
  for (let t = 0; t < n; t++) { const v = f.value[t], band = f.band[t]; if (v === null || band === null) { side = last = 0; since = -1; continue }
    const s = v >= 0 ? 1 : -1; if (s !== side) { side = s; outside = false }
    // `band` says whether it is outside, with FL34's own tolerance; above nothing and under the band is no strong buying
    const strong = band < 2 && (s > 0 ? v > f.upper[t]! : v < f.lower[t]!); outside ||= strong; const now = s * (strong ? 3 : outside ? 2 : 1);
    if (now !== last) { if (last) { since = t; was[t] = last } last = now } state[t] = now; days[t] = since < 0 ? null : t - since + 1 }
  return { flow:f.value, up:f.upper, lo:f.lower, state, days, was };
}
