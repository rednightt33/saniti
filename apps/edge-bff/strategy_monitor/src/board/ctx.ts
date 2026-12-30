/* EXEC-INDICATOR-BOARD stage 3: what the parts of the tab share: what is shown (its table is kept for the account: store.ts) and the last picture of the worker */
import type { SortKey } from '../../../shared/table-sort.ts';
import { codeText } from '../../../shared/instrument-code.ts';
import type { Asset } from '../../../terminal/src/app/lab/board/door.ts';
import { type Column, needsContract } from './model.ts';
import { hhmm } from '../model.ts';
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

/* ---- how fresh it is ---- */
/** a price candle of 5 minutes, and two more for it to come */
const LATE_S = 420, HEARD_MS = 180_000;
/** what of a ticker is not of now, though the live service answers: its last trade (a coin that few trade has none in some minutes) or its contract's last figures */
export function late(F: Frame | null, ticker: string, now = Date.now()): string {
  const a = F?.about[ticker], old = (at: number) => at > 0 && now / 1000 - at > LATE_S; if (!a || F!.link.prices !== 'on') return '';
  return [old(a.at) ? `last price ${hhmm(a.at)} WIB` : '', F!.link.heard && old(a.rows) ? `last futures figures ${hhmm(a.rows)} WIB` : ''].filter(Boolean).join(', ');
}
/** how fresh the whole table is: [the pill's class, its words, more]. "Live" is said only of prices and futures figures that came (the audit of 2026-12-30, F1 to F5) */
export function standing(F: Frame | null, now = Date.now()): [string, string, string] {
  if (!F) return ['', 'Loading', '']; const { prices, heard, asked, out } = F.link, last = F.priced || Math.max(0, ...Object.values(F.about).map(a => a.at)), to = last ? `, last ${hhmm(last)} WIB` : '';
  if (out) return ['warn', `Signed out${to}`, 'Sign in again to see live figures']; if (prices === 'off') return ['warn', `No live prices${to}`, 'The live service does not answer. EDGE tries again'];
  if (prices === 'wait') return ['', last ? 'Getting live prices' : 'Loading', last ? `The figures are those of ${hhmm(last)} WIB` : '']; if (now / 1000 - last > LATE_S) return ['warn', `Prices late${to}`, 'No newer price has come'];
  if (asked && now - (heard || asked) > HEARD_MS) return ['warn', heard ? `Futures late, last ${hhmm(heard / 1000)} WIB` : 'No futures figures', 'No newer futures figures have come']; return ['pos', `Live, ${hhmm(now / 1000)} WIB`, ''];
}
