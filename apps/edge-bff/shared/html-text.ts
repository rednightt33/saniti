/* ERRORS M625 (2026-12-08): a cell's text as the browser shows it, for the tables that size their columns from their
   cells' html (the Leaderboard's fit, the Broker P&L sizer rows). A tag starts with a letter, "/" or "!" (the HTML
   parser's rule), so the "<" of a figure such as "−<0.1%" or "<0.001×" stays text; the old rule (`<[^>]*>`) read it as the
   start of a tag, swallowed the figure up to the cell's closing tag and ranked the column too narrow, which cut the
   figure. An entity the cell writes reads as its own character ("&lt;" one "<", "&amp;" one "&"). */
const ENT: Readonly<Record<string, string>> = { '&lt;': '<', '&gt;': '>', '&amp;': '&', '&quot;': '"', '&#39;': "'", '&nbsp;': ' ' };
export const htmlText = (html: string) => html.replace(/<[a-zA-Z/!][^>]*>/g, '').replace(/&#?\w+;/g, e => ENT[e] ?? '_');
