/* The name of a series, the same in series.json (the generator), the table and a request: indicator, filter and the
   numbers of the settings chosen, in the catalog's order; a second length, a choice, a broker behind it.
   "FL11.n1:3:1:0@YP" = Net Flow / Turnover, value, One broker, 5 days, Regular, broker YP. */
export interface Catalog { indicators: Ind[]; missing: [string, string][] }
export interface Opt { t: string; s: Record<string, unknown>; b?: 1; u?: string }
export interface Filter { k: string; kind: 'number' | 'line' | 'signal'; l: string; u?: string; ch?: boolean; x?: boolean; a?: string; b?: string; two?: 1; st?: 1; pick?: { v: string; t: string }[] }
export interface Ind { id: string; n: string; h: string; g: string; sub: string; desc: string; p: { k: string; l: string; d: number; o: Opt[] }[]; f: Filter[]; beta?: 1; now?: 1 }
/** The unit of a filter's figure. A setting may change it ("Top 3, in %" or in rupiah), but only of the figure the indicator is
    about, its first filter: "how many brokers" stays a number of brokers. */
export const unitOf = (i: { p: Ind['p']; f: { k: string }[] }, f: { k: string; u?: string }, p: Record<string, number>): string => (f.k === i.f[0].k ? i.p.map(q => q.o[p[q.k]].u).find(Boolean) : undefined) ?? f.u ?? '';
/** the most days a person may ask back ("within N days") */
export const WITHIN = 20;
/** stands for "this broker" in series.json; calc.ts gives the broker it computes this name */
export const BROKER = 'YP';
export const seriesKey = (i: Pick<Ind, 'id' | 'p'>, c: { f: string; p: Record<string, number>; two?: number; pick?: string }): string =>
  `${i.id}.${c.f}${i.p.map(q => ':' + c.p[q.k]).join('')}${c.two === undefined ? '' : '~' + c.two}${c.pick ? '=' + c.pick : ''}`;
/** the broker of the figures a broker has in a stock it did not trade in the window: often 0, not "no figure" */
export const NOBODY = '';
export const brokerKey = (key: string, broker: string): string => `${key}@${broker}`;
