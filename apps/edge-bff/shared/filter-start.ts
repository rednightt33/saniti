/* What a filter of the catalog (apps/screener-table/catalog.json) starts with, and which of its indicator's settings count for it: one rule for the card of the Screener and for the chips of the AI Screener, which each had its own (ERRORS M2094: one page began "Breakout quality" with Up, the other with Down). */
export interface Starts { k: string; kind: string; v?: number; /** the choice it starts with, where that is not the first */ first?: string; pick?: readonly { v: string; t: string }[]; /** the settings it starts with, by their places */ begin?: Record<string, number> }
export interface Setting1 { k: string; /** the filters it changes anything for; all of them where it is left out */ only?: readonly string[]; o: readonly { /** the number a filter starts with beside this choice: 100 is "equal" of a ratio and no share of a whole */ v?: Record<string, number> }[] }
export const firstPick = (f: Starts): string => f.pick?.length ? f.first ?? f.pick[0].v : '';
/** whether a setting changes anything for a filter: the width of a band does not move its middle */
export const counts = (q: Pick<Setting1, 'only'>, f: { k: string }): boolean => !q.only || q.only.includes(f.k);
/** the number a filter starts with, of the settings that stand */
export const beginsAt = (i: { p: readonly Setting1[] }, f: Starts, p: Record<string, number>): number => i.p.map(q => q.o[p[q.k]]?.v?.[f.k]).find(v => v !== undefined) ?? f.v ?? 0;
