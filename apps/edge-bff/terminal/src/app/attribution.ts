/* EXEC-REFINE-17DEC RF30 (UD466, the user 2026-12-18, after the mockup RF30_ruang_chart_terminal.html: the footer "Charts by
   TradingView" gives its 28 px to the chart, "logo kecil bawaan library di pojok chart" in its place): the chart library's
   attribution logo, a link to TradingView as lightweight-charts' licence asks, at the bottom left of the price pane, 10 px in
   (the library's own place and size). One per price chart: a multi-chart cell is a page of its own and has its own.
   Why the page places it and not the library (`attributionLogo: true`, measured on lightweight-charts 5.2.1 with the
   Terminal's build, 2026-12-18): the library puts its logo in the LOWEST pane only (PaneWidget._internal_setState: the
   last pane widget gets the AttributionLogoWidget) and draws it again only when the panes change. With an indicator pane
   it left the price pane for the bottom pane (row 3 of the chart's table, under the price pane); with that pane folded
   (40 px) the pane's title row covered it (the point at the logo's middle was the row, not the logo); with the price pane
   maximised it hung out of a 2 px pane. So the library's switch stays off and its mark, link, title and size are drawn
   here (LOGO_SVG and logoHref are the library's own: tests/data/attribution.test.ts compares them with the installed
   library), in the price pane, or in the pane a double-click maximised. */

/** the library's mark, verbatim (lightweight-charts 5.2.1, AttributionLogoWidget's `svg`) */
export const LOGO_SVG = `<svg xmlns="http://www.w3.org/2000/svg" width="35" height="19" fill="none"><g fill-rule="evenodd" clip-path="url(#a)" clip-rule="evenodd"><path fill="var(--stroke)" d="M2 0H0v10h6v9h21.4l.5-1.3 6-15 1-2.7H23.7l-.5 1.3-.2.6a5 5 0 0 0-7-.9V0H2Zm20 17h4l5.2-13 .8-2h-7l-1 2.5-.2.5-1.5 3.8-.3.7V17Zm-.8-10a3 3 0 0 0 .7-2.7A3 3 0 1 0 16.8 7h4.4ZM14 7V2H2v6h6v9h4V7h2Z"/><path fill="var(--fill)" d="M14 2H2v6h6v9h6V2Zm12 15h-7l6-15h7l-6 15Zm-7-9a3 3 0 1 0 0-6 3 3 0 0 0 0 6Z"/></g><defs><clipPath id="a"><path fill="var(--stroke)" d="M0 0h35v19H0z"/></clipPath></defs></svg>`;
/** the library's link: TradingView with its campaign marks, the page's host and path as the source (none on a local file) */
export function logoHref(loc: { hostname: string; pathname: string }): string {
  return `https://www.tradingview.com/?utm_medium=lwc-link&utm_campaign=lwc-chart${loc.hostname ? '&utm_source=' + loc.hostname + loc.pathname : ''}`;
}
/** the library's title of the link */
export const LOGO_TITLE = 'Charting by TradingView';

/** The logo of one chart: `place(k)` puts it in pane k's plot cell (the price pane, 0, or a maximised pane); cheap when it is
    there already, so it runs after every layout of the panes. A pane row is the library's <tr> (IPaneApi.getHTMLElement):
    its left axis cell, its plot cell (position: relative, where the library's own logo goes), its right axis cell. */
export function attributionLogo(chart: { panes(): { getHTMLElement(): HTMLElement | null }[] }) {
  const a = document.createElement('a');
  a.className = 'tv-logo'; a.href = logoHref(location); a.target = '_blank'; a.rel = 'noopener';
  a.title = LOGO_TITLE; a.setAttribute('aria-label', LOGO_TITLE); a.innerHTML = LOGO_SVG;
  const place = (k = 0) => {
    const panes = chart.panes(), row = (panes[k] ?? panes[0])?.getHTMLElement(), cell = row?.children[1] as HTMLElement | undefined;
    if (cell && a.parentElement !== cell) cell.appendChild(a);
  };
  return { el:a, place };
}
