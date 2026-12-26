/* The ticker search's rows, best first: the rule of every EDGE search (shared/instruments.ts findInstruments; ERRORS M1108) on the page's own rows. */
import { findInstruments } from '../../../shared/instruments';
export type Row = readonly [ticker: string, name: string, sector: string, ...rest: any[]];

export function rankInstruments<T extends Row>(rows: readonly T[], query: string): T[] {
  return findInstruments(rows, query, r => ({ ticker:r[0], name:r[1], sector:r[2], ...(r[4] as { market?: string; place?: string; label?: string; symbol?: string } | undefined) }));
}
