/* How a screen joins its conditions, one rule for the Screener's service (apps/screener-table/src/screen.ts), the Screener's page and the AI Screener's (UD946, the user 2026-12-27: "Bangun keduanya").
   A condition counts by itself; those of a group (`g`) count as one, and are joined the other way than the screen: any of them where all must hold ("A, and B or C"), all of them where any is enough
   ("A and B, or C"). Two levels say every such sentence. */
type Joined = { g?: string };
/** a condition that keeps the first `v` stocks by its figure, from the highest ("top") or the lowest ("bot") (UD972, the user 2026-12-28: "A"). It ranks the stocks that pass the rest of the screen, so it comes after them whatever
   joins them; with `among` "all" it ranks every stock the filters leave, and is a condition as any other */
export const ranks = (c: { op?: string }): boolean => c.op === 'top' || c.op === 'bot';
export const after = (c: { op?: string; among?: string }): boolean => ranks(c) && c.among !== 'all';
/** the places of the conditions, each alone or with its group, in the order they stand */
export function partsOf(conds: readonly Joined[]): number[][] {
  const at = new Map<string, number[]>(), out: number[][] = [];
  conds.forEach((c, k) => { const x = c.g ? at.get(c.g) : undefined; if (x) return void x.push(k); const y = [k]; out.push(y); if (c.g) at.set(c.g, y) });
  return out;
}
/** whether a part holds, from its conditions' own answers */
export const holds = (logic: string, oks: readonly boolean[]): boolean => (logic === 'any' ? oks.every(Boolean) : oks.some(Boolean));
/** one condition alone is no group: its mark goes */
export function untied<T extends Joined>(conds: T[]): T[] { const n = new Map<string, number>(); for (const c of conds) if (c.g) n.set(c.g, (n.get(c.g) ?? 0) + 1); for (const c of conds) if (c.g !== undefined && (n.get(c.g) ?? 0) < 2) delete c.g; return conds }
/** the word beside a stock whose figures want a second look, from the note the service gives it; the note itself is its hint */
export const markOf = (note: string): string => (!note ? '' : note.startsWith('Last') ? 'No trade' : note.startsWith('Its') ? 'Older data' : 'Check');
/** how far from what it is compared with a figure must be (UD986, the user 2026-12-28: "RSI 10 poin di bawah rata-rata bank"): in its own unit (""), as a share of it ("%"), or so many times it ("x") */
export interface By { v: number; u: '' | '%' | 'x' }
type Far = { op?: string; by?: By };
/** the figure a condition with a distance starts at, from the average or the other stock's figure `m`; a share of nothing, or of less, is none */
export const edgeOf = (m: number, c: Far): number => { const b = c.by, up = c.op === 'gt' ? 1 : -1; return !b ? m : !b.u ? m + up * b.v : !(m > 0) ? NaN : b.u === 'x' ? m * b.v : m * (1 + up * b.v / 100) };
/** its side in words, before what it is compared with: "above", "at least 10 below", "at least 20% above", "at least 2×"; of a figure that is a percent itself, "at least 20 points above", which 20% of it is not */
export const sideOf = (c: Far, amount: (v: number) => string): string => { const b = c.by, up = c.op === 'gt', side = up ? 'above' : 'below'; return !b ? side : b.u === 'x' ? `${up ? 'at least' : 'at most'} ${b.v}×` : `at least ${b.u ? b.v + '%' : amount(b.v).replace(/%$/, b.v === 1 ? ' point' : ' points')} ${side}` };
