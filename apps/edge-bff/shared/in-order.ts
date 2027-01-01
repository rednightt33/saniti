/* One thing after the other over the days of one stock or coin: "remark tradeflow beralih positif, hanya ketika sebelumnya baru tembus EMA 26" (ERRORS M2018). A list of stocks has told the order within its newest 20 days since M1806 (apps/screener-table/src/screen.ts
   `inOrder`); the days of one stock refused it wherever they are told. One rule for the chart (ai_screener/src/over-days.ts, over-coin.ts), the calculator (apps/screener-table/src/measure.ts) and the test of the past (after.ts): the later one holds on its own candle, and the
   earlier one held on one of the candles before that, never on the same one. As many as are asked stand in one chain. */
/** how many candles back the earlier one may lie, where the question names no number: the same as in a list of stocks */
export const SPAN = 20;
/** on a later condition: the place of the one that came first, and how many candles back that may lie; 0 ties two to one candle, where several things came first together */
export interface Turn { first: number; span: number }
type Turns = readonly (Turn | undefined)[];
interface Timed { id: string; after?: string; span?: number; n?: number; w?: number }
/** Conditions of which one comes after another, as they are read on every candle: each on its own candle, for the time they were given (`span`; without it `n` of an event or `w` of a figure) says how far apart they may lie. Null where none waits for another */
export function turnsOf<T extends Timed>(conds: readonly T[]): { conds: T[]; turns: (Turn | undefined)[] } | null {
  if (!conds.some(c => c.after !== undefined)) return null; const at = new Map(conds.map((c, k) => [c.id, k])), linked = new Set(conds.flatMap(c => c.after === undefined ? [] : [c.id, c.after])), given = (c: T) => c.w ?? ((c.n ?? 1) > 1 ? c.n : undefined);
  const turns = conds.map((c): Turn | undefined => { const first = c.after === undefined ? undefined : at.get(c.after); if (first === undefined) return undefined; const xs = c.span !== undefined ? [c.span] : [given(conds[first]), given(c)].filter((x): x is number => x !== undefined); return { first, span: xs.length ? Math.min(...xs) : SPAN } });
  return { turns, conds: conds.map(c => { if (!linked.has(c.id)) return c; const { w: _, ...x } = c; return { ...x, n: 1 } as T }) };
}
/** Holds the order on what each condition says on its own (`on`, 1 where it held; `lo` and `hi`, the first and the last candle on which it is known): a later one stays only where the earlier one held before it. What is not known of those candles is not told. Gives the conditions that
    only had to come before, which need not hold on the day itself */
export function keepOrder(on: readonly Uint8Array[], lo: number[], hi: number[], turns: Turns): Set<number> {
  const done = new Set<number>(), early = new Set<number>(); const go = (j: number): void => { const t = turns[j]; if (!t || done.has(j)) return; done.add(j); go(t.first); early.add(t.first);
    const was = on[t.first], mine = on[j], a = lo[t.first], z = hi[t.first]; let last = -Infinity; for (let k = 0; k < mine.length; k++) { const held = k >= a && k <= z && !!was[k]; if (t.span ? k - last > t.span : !held) mine[k] = 0; if (held) last = k } lo[j] = Math.max(lo[j], a + t.span); hi[j] = Math.min(hi[j], t.span ? z + 1 : z) };
  turns.forEach((_, j) => go(j)); for (const j of early) { lo[j] = 0; hi[j] = on[j].length - 1 } return early; /* what was not known of an earlier one is held by the one after it */
}
/** the parts that have to hold on the day itself: without those that only had to come before */
export const onTheDay = (parts: readonly number[][], early: ReadonlySet<number>): number[][] => early.size ? parts.map(p => p.filter(j => !early.has(j))).filter(p => p.length) : parts as number[][];
/** how long before it may lie, behind the words of an earlier condition; "before that" where it is before another that came first itself. Nothing for a condition of the day itself */
export function beforeOf(turns: Turns, k: number, unit: string): string {
  const next = turns.flatMap((t, j) => t?.first === k ? [{ j, span: t.span }] : []); if (!next.length) return ''; const far = next.filter(x => x.span); if (!far.length) return beforeOf(turns, next[0].j, unit); const x = far.reduce((a, b) => b.span < a.span ? b : a); return `, up to ${x.span} ${unit} before${turns.some(t => t?.first === x.j) ? ' that' : ''}`;
}
