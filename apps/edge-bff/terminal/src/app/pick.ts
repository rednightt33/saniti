/* ERRORS M1086, UD604 (the user 2026-12-24: "switching tickers di terminal lambat, lebih lambat dari sebelumnya ... cari cara
   untuk efisiensikan"; the go: "Bangun dan deploy"): the one door of another ticker. The search, the Watchlist and Alerts
   panels, an alert opened from EDGE and the charts of a multi-chart Terminal each stored the ticker and reloaded the page, so
   every switch loaded the script, the session and the lists again and waited for the whole first view (app/firstView.ts). The
   page is built again in place instead, as for a timeframe (main.ts switchTo): the chart in view stays until the new one is
   there. What was stored first (ml.symbol, the tab's address) is what a reload opens on, so a page that cannot build in place,
   or fails to, reloads on the same ticker as before. */
import { store } from './context';
import { followTab } from './tab';

let build: ((ticker: string, tf: string | null) => boolean) | null = null;
let going: string | null = null;                             // the ticker whose page is on its way
/** main.ts: how the page is built on another ticker; false when it cannot be now (no chart yet) */
export const buildsPicks = (fn: (ticker: string, tf: string | null) => boolean): void => { build = fn };
/** the page stands on what was asked last */
export const pickDone = (): void => { going = null };
/** the page goes to `ticker` (and to `tf`, an alert's timeframe); `shown`: the ticker in view. The one on its way already, or
    in view with none on its way, is nothing to do; the one in view while another is on its way takes the page back to it */
export function pickTicker(ticker: string, shown: string, tf: string | null = null, reload: () => void = () => location.reload()): void {
  if (ticker === (going ?? shown)) return;
  store.set('ml.symbol', ticker); followTab(ticker);
  going = ticker;
  if (build?.(ticker, tf)) return;
  if (tf) store.set('ml.tf', tf);
  reload();
}
