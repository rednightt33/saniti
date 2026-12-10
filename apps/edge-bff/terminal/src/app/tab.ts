/* WORKSPACE-TABS (the user 2026-12-10, decision 2: "ticker tiap tab dari alamat tab"; the one change to the Terminal the
   user allowed beside "Terminal jangan disentuh"): opened in an EDGE workspace tab (/terminal-app/?in=edge&s=<TICKER>) the
   Terminal's ticker is the tab's own, so choosing a ticker in one tab never changes the chart of another tab. Without `s`
   (the Terminal opened alone, the fixture) the ticker is ml.symbol, as before. A choice still writes ml.symbol: it is the
   account's last ticker, the one a new Terminal tab opens on. Nothing here changes the look of the page. */
const TICKER = /^[A-Z0-9]{1,12}$/;

/** the tab's own ticker (`s` of the page's address), or null outside a workspace tab or for a value that is no ticker */
export function tabSymbol(search: string = location.search): string | null {
  const s = new URLSearchParams(search).get('s');
  return s && TICKER.test(s) ? s : null;
}

/** the ticker the page opens on: the tab's own, else the stored one (ml.symbol) */
export const symbolNow = (stored: () => string | null): string | null => tabSymbol() ?? stored();

/** tells the EDGE shell which ticker this tab shows (the tab's label); only inside EDGE's frame, only to this origin */
export function tellTab(symbol: string) {
  try { if (parent !== window && TICKER.test(symbol)) parent.postMessage({ source:'terminal', type:'symbol', symbol }, location.origin) }
  catch { /* not framed by this origin */ }
}

/** before a reload on a new ticker: the tab's address names it (a reload keeps the address), and the shell is told */
export function followTab(symbol: string) {
  if (tabSymbol() && TICKER.test(symbol)) {
    const u = new URL(location.href); u.searchParams.set('s', symbol);
    try { history.replaceState(history.state, '', u.href) } catch { /* the address stays; ml.symbol was written */ }
  }
  tellTab(symbol);
}
