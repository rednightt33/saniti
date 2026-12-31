/* Figures another EDGE page shows, as indicators of the Screener (UD943, the user 27 December 2026: "Kalau belum bisa connect ke sektor analisis, leaderboard, dan broker P&L, sepertinya kita mesti buat jalur lagi yang
   mirip-mirip dengan currently how the screener works"). They are taken from the files that page itself reads, by the page's own functions, so no formula of it is written a second time. An indicator of catalog.json with
   `from` names the page's family of files; its settings say whose figures and over how long, its filter's `o.fig` which figure. One more page is one more entry of PAGES. */
import type { Ind } from './keys.ts';
import type { Page, PageDocs, PageInd, Series } from './page.ts';
import { brokerPnl } from './page-pnl.ts';
import { leaderboard } from './page-leaderboard.ts';
import { sector } from './page-sector.ts';

export const PAGES: Record<string, Page> = { broker_pnl: brokerPnl, sector, leaderboard };
export type { PageDocs } from './page.ts';
/** the indicators that read a page's files (of one page: `from`), and why they have no shorter candles */
export const pageInds = (cat: { indicators: Ind[] }, from?: string): PageInd[] => (cat.indicators as PageInd[]).filter(i => from ? i.from === from : i.from! in PAGES);
export const DAY_ONLY = 'a figure of whole trading days';
/** Every series of the pages' indicators. A file that is not there leaves its series empty, and the Screener tells that they wait for their data */
export const pageSeries = (cat: { indicators: Ind[] }, docs: PageDocs, tickers: readonly string[]): Series[] => Object.entries(PAGES).flatMap(([k, p]) => p.series(pageInds(cat, k), docs, tickers));
/** and what a page's files hold beside them */
export const pageBeside = (cat: { indicators: Ind[] }, docs: PageDocs, tickers: readonly string[]): { series: Series[]; meta: Record<string, unknown> } => { const xs = Object.entries(PAGES).flatMap(([k, p]) => p.beside ? [p.beside(pageInds(cat, k), docs, tickers)] : []); return { series: xs.flatMap(x => x.series), meta: Object.assign({}, ...xs.map(x => x.meta)) } };
