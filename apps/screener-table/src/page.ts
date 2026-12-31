/* What a page's reader is (pages.ts): its files, how they are checked, and the series made of them. */
import { DataError } from '../../edge-bff/backtest/src/core/datafile.ts';
import type { Ind, Opt } from './keys.ts';

export type PageInd = Ind & { from?: string; f: (Ind['f'][number] & { o?: { fig?: string } })[] };
/** a series of the table: its key, days a stock and the figures of each stock that has one, by the stock's place, the newest day first */
export type Series = [key: string, width: number, figures: Map<number, number[]>];
export type PageDocs = Record<string, unknown>;
export interface Page {
  /** the day its files must be of: that of the broker data, or of the prices. An earlier one would stand under the other's date, so it is left out until it is made */
  day: 'broker' | 'price';
  /** what its figures are counted by (screen.ts dayOf): the stock's days with broker data, the market's days, or its days up to the newest broker data */
  kind: 'flow' | 'market' | 'broker';
  /** the files read, of those there are */
  files(inds: PageInd[], there: readonly string[]): string[];
  /** a file as far as it is read, checked; throws where a part is not there */
  read(name: string, x: any): unknown;
  series(inds: PageInd[], docs: PageDocs, tickers: readonly string[]): Series[];
  /** what is kept beside the indicators, for a table whose rows are not stocks, and what is said of it: read by its own module (holders.ts), no figure of the catalog */
  beside?(inds: PageInd[], docs: PageDocs, tickers: readonly string[]): { series: Series[]; meta: Record<string, unknown> };
}
export const choicesOf = (i: Ind, k: string): Opt[] => i.p.find(q => q.k === k)?.o ?? [];
/** the columns named of a file with columns and rows; a file without one of them is refused */
export function columnsOf(name: string, x: any, want: string[]): { columns: string[]; rows: unknown[][] } {
  if (!Array.isArray(x?.columns) || !Array.isArray(x.rows)) throw new DataError('DATA_INTEGRITY', `${name} has no columns or rows.`, name);
  const at = want.map(c => x.columns.indexOf(c)), none = want.filter((_, k) => at[k] < 0); if (none.length) throw new DataError('DATA_INTEGRITY', `${name} lacks the columns ${none.join(', ')}.`, name);
  return { columns: want, rows: x.rows.map((r: unknown[]) => at.map(k => r[k])) };
}
