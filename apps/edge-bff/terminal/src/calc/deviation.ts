/* The spread of the price around a line, and the bands it gives (pure calculations, no DOM).

   One rule for two readers: the alerts' "Above By / Below By X Std dev" (the Screener core's transform `gap`, unit sd;
   EXEC-ALERT-LINE-GAP, the user 2026-12-18, UD464 1A: "Sebaran harga di sekitar garis itu sendiri") and the Terminal's
   deviation bands on a Flow price line (EXEC-REFINE-23DEC D25, the user 2026-12-23: "deviation band sama seperti Bollinger
   Band"; UD528 A, UD529 A). So the band drawn at 2 Std dev is exactly the level the alert "Below By 2 Std dev" fires at. */
import { isN, type Series } from './indicators';

type In = ArrayLike<number | null | undefined>;
const at = (a: In, i: number): number | null => { const v = a[i]; return isN(v) ? v : null };

/** S_t = sqrt(the mean of (close_j - x_j)^2 over the N sessions before t, t-N .. t-1), over the sessions where both are
    present; null with fewer than 2 such sessions or where S_t is 0. It never reads session t itself (today is set against
    the past spread and never widens it), nor anything after it. Summed afresh, no running sum: a window where the price
    sat on the line reads exactly 0, so missing, never a huge value. */
export function spreadBefore(close: In, x: In, t: number, n: number): number | null {
  let sq = 0, count = 0;
  for (let j = Math.max(0, t - n); j < t; j++) { const c = at(close, j), w = at(x, j); if (c !== null && w !== null) { sq += (c - w) * (c - w); count++ } }
  return count >= 2 && sq > 0 ? Math.sqrt(sq / count) : null;
}

/** The line plus and minus k spreads, per session (null where the line or its spread is missing). */
export function deviationBands(x: In, close: In, n: number, k: number): { upper: Series; lower: Series } {
  const N = x.length, upper: Series = new Array(N).fill(null), lower: Series = new Array(N).fill(null);
  if (!(Number.isInteger(n) && n >= 2) || !(k > 0)) return { upper, lower };
  for (let t = 0; t < N; t++) {
    const v = at(x, t), s = v === null ? null : spreadBefore(close, x, t, n);
    if (v !== null && s !== null) { upper[t] = v + k * s; lower[t] = v - k * s }
  }
  return { upper, lower };
}
