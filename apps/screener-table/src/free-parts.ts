/* What the one table is made of (EXEC UD1092): its rows, its ways to tell several stocks as one, and its columns. Apart from what works it out (free.ts) and from what reads a question for it (free-said.ts), for the form of the model names them too
   (chat.ts SCHEMA) and is there before either. */
import type { Average } from './average.ts';
import type { Cat, Said, tell as Tell } from './chat.ts';
import type { MeasureAsk } from './measure.ts';
import type { Ask, Cond } from './screen.ts';
import { PERS, type Per } from '../../edge-bff/shared/measure.ts';

/** what its rows may be: read from the calculator's own list, so a way to part the days that is new there is a kind of row here */
export const TIME_ROWS = ['day', ...PERS.filter((p): p is Exclude<Per, 'period'> => p !== 'period')] as const, GROUP_ROWS = ['sector', 'industry', 'index', 'group', 'size'] as const, FREE_ROWS = ['stock', 'all', ...GROUP_ROWS, ...TIME_ROWS, 'broker', /* kinds of stocks with names of the person's own (EXEC UD1106) */ 'case'] as const;
export type FreeBy = (typeof FREE_ROWS)[number]; export type TimeBy = (typeof TIME_ROWS)[number];
/** how a figure of several stocks is told as one. `count`: how many of them have it above 0 */
export const WAYS = ['sum', 'average', 'median', 'weighted', 'share', 'highest', 'lowest', 'count'] as const; export type Way = (typeof WAYS)[number];
/** what a broker did in the stock whose brokers are the rows */
export const OF_BROKER = ['net', 'avg_buy', 'avg_sell', 'bought', 'sold', 'last_vs_buy', 'share'] as const; export type OfBroker = (typeof OF_BROKER)[number];
/** a question of the calculator as a column: its parts, and what held on the days it is of */
export type Over = Omit<MeasureAsk, 'of' | 'against'> & { conds: Cond[]; logic: Ask['logic']; need: number };
/** a kind of stock with a name of the person's own, as CASE WHEN makes one: what holds of it (free-cases.ts) */
export interface Case { n: string; conds: Cond[]; logic: Ask['logic']; need: number }
export type FreeCol = ({ c: Cond } | { over: Over } | { avg: Average; of: 'buy' | 'sell' | 'net' | 'gap' } | { own: 'sector' | 'industry' | 'case' } | { br: OfBroker; days?: number; dates?: { from: string; to: string } } | { /** how many stocks a row has, or of one kind */ n: 1 }) & { how?: Way; /** told of the stocks of that kind alone (its place in `cases`) */ case?: number; /** only the rows whose figure is past it, as HAVING */ above?: number; below?: number };
/** the types of broker, as the catalog's "who" names them */
export const TYPES = ['Institutions', 'Retail', 'Mixed', 'Niche'] as const;
export interface FreeAsk { by: FreeBy; /** a second grouping: the columns of one figure, or a second name beside each row */ and?: FreeBy; cases?: Case[]; cols: FreeCol[]; /** with brokers as rows: whose trades through them, and of which type of broker; of the whole table, so no column is of others than the one beside it */ clients?: 'Foreign' | 'Domestic'; type?: (typeof TYPES)[number]; /** the column the rows go by, and which end comes first */ sort?: number; low?: 1; /** so many rows */ first?: number; /** of rows of days: the newest so many, or between two days, and what held on them */ last?: number; from?: string; to?: string; held?: { conds: Cond[]; logic: Ask['logic']; need: number }; /** its days are the index's own */ index?: 1 }
export const isTimeRow = (by: string): by is TimeBy => (TIME_ROWS as readonly string[]).includes(by), isGroupRow = (by: string): boolean => by === 'all' || by === 'case' || (GROUP_ROWS as readonly string[]).includes(by);
/** every figure of the catalog in it, for what asks which data an answer is of */
export const condsOf = (t: FreeAsk): Cond[] => [...t.cols.flatMap(x => 'c' in x ? [x.c] : 'over' in x ? [...x.over.conds, ...('own' in x.over.fig ? [] : [x.over.fig])] : []), ...(t.held?.conds ?? []), ...(t.cases ?? []).flatMap(k => k.conds)];

/** the one table in the words of the form, as an earlier answer is told: its rows, and the figures of the catalog in it; an answer over time as the parts it was asked in. What goes on from it is written with "same" true, so this is read and not copied */
export function tellFree(a: Ask, t: FreeAsk, cat: Cat, /** chat.ts's own, handed over: this file is there before that one */ tell: typeof Tell): Partial<Said> {
  const x0 = tell(t.held ? { ...a, conds: t.held.conds, logic: t.held.logic, need: t.held.need } : a, cat), x = t.cases ? { ...x0, conditions: [...x0.conditions, ...t.cases.flatMap(k => tell({ ...a, conds: k.conds, logic: k.logic, need: k.need, rank: undefined, like: undefined, topics: undefined }, cat).conditions.map(c => ({ ...c, case: k.n })))] } : x0;
  const fs = t.cols.flatMap(c => { const more = { how: c.how ?? null, ...(c.case !== undefined ? { case: t.cases![c.case].n } : {}), ...(c.above !== undefined ? { above: c.above } : {}), ...(c.below !== undefined ? { below: c.below } : {}) }; return 'c' in c ? [{ ...tell({ ...a, conds: [], rank: undefined, like: { t: 'X', d: 0, of: [c.c], n: 1 } }, cat).like!.figures[0], ...more }] : 'n' in c ? [{ i: 'stocks', f: '', set: [], broker: null, tf: 'daily', change: 0, ...more } as any] : [] }), o = t.cols.find((c): c is Extract<FreeCol, { over: Over }> => 'over' in c && (c.over.conds.length > 0 || c.over.tell !== 'last'))?.over;
  const m = o ? { conditions: tell({ ...a, conds: o.conds }, cat).conditions.map((c, k) => o.whose?.[k] ? { ...c, set: [...c.set ?? [], `of=${o.whose[k]}`] } : t.clients || t.type ? { ...c, set: [...c.set ?? [], ...(t.type ? [`who=${t.type}`] : []), ...(t.clients ? [`clients=${t.clients}`] : [])] } : c), measure: { of: [], figure: 'own' in o.fig ? { i: o.fig.own, f: '', set: [], broker: null } : (({ i, f, set, broker }) => ({ i, f, set, broker }))(tell({ ...a, conds: [], cols: [o.fig as any] }, cat).columns![0]), tell: o.tell, per: o.per, which: o.which ?? null, by: t.by, from: o.from ?? t.from ?? null, to: o.to ?? t.to ?? null, against: null } } : {};
  return { ...x, ...m, answer: o ? 'measure' : 'table', table: { shape: isTimeRow(t.by) ? 'time' : 'groups', by: t.by, ...(t.and ? { and: t.and } : {}), figures: fs.map(({ change: _, ...y }) => ({ ...y, dates: (y as any).dates ?? null, last: null, every: null })) as any, first: t.first ?? null, order: t.low ? 'lowest' : 'highest', sort: null, month: null, above: null, below: null } };
}
