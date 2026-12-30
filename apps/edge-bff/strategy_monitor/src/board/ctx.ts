/* EXEC-INDICATOR-BOARD stage 3: what the parts of the tab share: what is shown (its table is kept for the account: store.ts) and the last picture of the worker */
import type { SortKey } from '../../../shared/table-sort.ts';
import { codeText } from '../../../shared/instrument-code.ts';
import type { Asset } from '../../../terminal/src/app/lab/board/door.ts';
import { type Column, needsContract } from './model.ts';
import type { Frame, List } from './protocol.ts';

/** the first tickers of the table: the coins whose futures and spot figures EDGE has (the agreed mockup v17) */
export const FIRST_TICKERS = ['BTC', 'ETH', 'HYPE', 'XMR', 'GRAM', 'PEPE', 'PUMP', 'LIT', 'RAY', 'CVX', 'DATA'].map(c => `CRYPTO:${c}`);
export interface Shown { /** columns this page cannot read, kept as they are */ aside: unknown[]; /** why the table is not kept for the account, in words */ unkept: string; tickers: string[]; columns: Column[]; keys: SortKey[]; /** only the tickers with a coloured cell */ only: boolean; /** the last close beside the running figure */ last: boolean; pick: { ticker: string; u: string }; tf: string | null; list: List; /** Latest of the picked ticker alone */ one: boolean; /** the candle picked in Latest */ event: number | null; eventKeys: SortKey[] }
export interface Ctx {
  st: Shown; frame(): Frame | null;
  /** something the worker has to know changed: it is told, the page drawn and the table kept */
  changed(): void;
  /** keeps the table as it stands: its order of rows or a view of it changed, or a column that `pick` tells the worker of */
  save(): void;
  pick(ticker: string, u: string, focus?: boolean): void;
  toast(words: string, undo?: () => void): void;
  terminal(ticker: string): void;
  assets(): Promise<Asset[] | null>;
}
export const code = codeText;
export const columnOf = (st: Shown, u: string) => st.columns.find(c => c.u === u);
/** has the figures of the column at all; a coin whose files are not here yet may */
export const has = (x: Ctx, c: Pick<Column, 'key'>, ticker: string) => !needsContract(c) || x.frame()?.about[ticker]?.contract !== false;
export const shows = (x: Ctx, c: Column, ticker: string) => has(x, c, ticker) && (!c.only || c.only.includes(ticker));
