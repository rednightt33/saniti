/* UD665 (the user 2026-12-26: "untuk edge tersebut, mungkin kita bisa kasih logonya ... yang saat ini digunakan sebagai
   favicon", "Ini berlaku di ... screener juga, baik yang old dan yang new"): the EDGE mark beside the name of an indicator
   of the EDGE collection, in the lists an indicator is added from (Terminal, Screener, new Screener). Which entries are
   EDGE's is the registries' `collections`, never the name (the new Screener's names are its own). Each page imports shared/edge-mark.css with its own styles. */

/** the collection of indRegistry.json and flowRegistry.json `collections` */
export const EDGE_COLLECTION = 'EDGE';
/** the tab icon's own file and address (static/index.html), so the browser holds it already */
export const EDGE_MARK = '<img class="edge-mark" src="/favicon.svg?v=20261220" width="16" height="16" alt="EDGE" title="EDGE indicator">';
export const edgeMark = (collections?: readonly string[]): string => collections?.includes(EDGE_COLLECTION) ? EDGE_MARK : '';
