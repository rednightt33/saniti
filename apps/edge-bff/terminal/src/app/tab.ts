/* WORKSPACE-TABS (the user 2026-12-10, decision 2: "ticker tiap tab dari alamat tab"; the one change to the Terminal the
   user allowed beside "Terminal jangan disentuh"): opened in an EDGE workspace tab (/terminal-app/?in=edge&s=<TICKER>) the
   Terminal's ticker is the tab's own, so choosing a ticker in one tab never changes the chart of another tab. Without `s`
   (the Terminal opened alone, the fixture) the ticker is ml.symbol, as before. A choice still writes ml.symbol: it is the
   account's last ticker, the one a new Terminal tab opens on. Nothing here changes the look of the page. */
import { isInstrumentCode } from '../../../shared/instrument-code';
/** EXEC-CRYPTO-PAGES T2: a tab's ticker is an instrument's code: an IDX code or an asset's CLASS:CODE (shared/instrument-code.ts) */
export const TICKER = { test:(s: string) => isInstrumentCode(s) };

/** the tab's own ticker (`s` of the page's address), or null outside a workspace tab or for a value that is no ticker */
export function tabSymbol(search: string = location.search): string | null {
  const s = new URLSearchParams(search).get('s')?.trim().toUpperCase();   // typed by hand: ?s=bbri is BBRI (ERRORS M1106)
  return s && TICKER.test(s) ? s : null;
}

/** the ticker the page opens on: the tab's own, else the stored one (ml.symbol) */
export const symbolNow = (stored: () => string | null): string | null => tabSymbol() ?? stored();

/** the last close and the one before it, with their session dates (EXEC-WORKSPACE-TABS UD194, the user 2026-12-11: "selain
    logo, di tab atas apabila terminal tambahkan disebelah kanan tan latest price dan daily change"; shape C6). There is no
    live price: the latest price is the last daily close the Terminal already holds, so this reads nothing more. */
export interface TabQuote { d: string; c: number; pd: string; pc: number }
export interface DailySource {
  intraday?: { days: string[]; daily: { c: number }[] };
  dailyClose?: { d: string[]; c: number[] };
  ohlc?: { time: string; close: number }[];
  tf?: string;
  fixedIncome?: unknown;
}
export function quoteOf(M: DailySource): TabQuote | null {
  if (M.fixedIncome) return null;                                  // a bond's chart is its yield or price: no daily change shown
  const src = M.intraday ? { d:M.intraday.days, c:M.intraday.daily.map(r => r.c) }
    : M.dailyClose ? M.dailyClose
    : !M.tf || M.tf === 'D' ? { d:(M.ohlc || []).map(b => b.time.slice(0, 10)), c:(M.ohlc || []).map(b => b.close) } : null;
  if (!src) return null;
  const n = Math.min(src.d.length, src.c.length);
  let i = n - 1; while (i >= 0 && !(src.c[i] > 0)) i--;
  let j = i - 1; while (j >= 0 && !(src.c[j] > 0)) j--;
  return j >= 0 ? { d:src.d[i], c:src.c[i], pd:src.d[j], pc:src.c[j] } : null;
}

/** what the EDGE shell writes of an instrument it holds no list of (UD714, ERRORS M1167; the user 2026-12-26: "tidak ada logo"): its
    name (UNIUSDT), the decimals of its price and, once the page's logo list is here, its logo's version. The shell knows the
    IDX's tickers and logos alone; the page has them for every instrument, from its data, and a list read by the shell too would
    count twice in the account's quota. Null for an IDX security and a bond: the shell writes those itself, as before */
export interface TabFace { label: string; decimals?: number; logo?: string }
export function faceOf(M: { market?: { label: string; priceDecimals: number | null } }, logo?: string): TabFace | null {
  return M.market ? { label:M.market.label, ...(M.market.priceDecimals === null ? {} : { decimals:M.market.priceDecimals }), ...(logo ? { logo } : {}) } : null;
}

/** tells the EDGE shell which ticker this tab shows (the tab's label), its last close (`quote`) and how it is written (`face`);
    only inside EDGE's frame, only to this origin */
export function tellTab(symbol: string, quote: TabQuote | null = null, face: TabFace | null = null) {
  try { if (parent !== window && TICKER.test(symbol)) parent.postMessage({ source:'terminal', type:'symbol', symbol, ...(quote ? { quote } : {}), ...(face ? { face } : {}) }, location.origin) }
  catch { /* not framed by this origin */ }
}

/** the page goes to a new ticker (app/pick.ts, a layout): the tab's address names it, so a reload opens on it, and the shell is told */
export function followTab(symbol: string) {
  if (tabSymbol() && TICKER.test(symbol)) {
    const u = new URL(location.href); u.searchParams.set('s', symbol);
    try { history.replaceState(history.state, '', u.href) } catch { /* the address stays; ml.symbol was written */ }
  }
  tellTab(symbol);
}
