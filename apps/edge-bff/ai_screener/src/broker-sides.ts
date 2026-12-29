/* Whose trades a broker's net buying is of, over the days of an answer: from the broker rows the chart holds (the Terminal's own columns, terminal/src/calc/flow.ts FlowRows). The Regular market, as the answer's own sums are. */
export const INVESTORS = ['Foreign', 'Domestic'] as const;
export interface Rows { n: number; t: ArrayLike<number>; b: ArrayLike<number>; inv: ArrayLike<number>; brd: ArrayLike<number>; bv: ArrayLike<number>; sv: ArrayLike<number>; brokers: readonly string[] }
/** net buying in rupiah of its foreign and of its domestic clients */
export interface Net { F: number; D: number }
export function netBy(R: Rows, dates: readonly string[], from: string, to: string): Map<string, Net> {
  const all = R.brokers.map((): Net => ({ F: 0, D: 0 })), inside = dates.map(d => +(d.slice(0, 10) >= from && d.slice(0, 10) <= to)); for (let k = 0; k < R.n; k++) if (inside[R.t[k]] && R.brd[k] === 0) all[R.b[k]][R.inv[k] === 0 ? 'F' : 'D'] += R.bv[k] - R.sv[k]; return new Map(R.brokers.map((c, k) => [c, all[k]]));
}
