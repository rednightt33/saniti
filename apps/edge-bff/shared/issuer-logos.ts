/* The Terminal's issuer logos for the EDGE pages that show a stock (the Watchlist since EXEC-WATCHLIST L5; the Radar since
   EXEC-RADAR-VIEW, the user 2026-11-28: "tambahin asset logo ya disini"). One list for every page: the Terminal's reference
   file (GET /api/terminal/v1/reference/logos answers a presigned URL on the bucket, so a page reading it needs the
   Terminal's connect-src) and the images from /api/terminal/v1/logo/<T> on this origin. A stock without a logo, or whose
   image fails, shows its first letter (the page's monogram).

   The list is read at most every LOGO_HOURS per browser (each read of a reference file counts against the terminal
   account's quota, as the Terminal's); a per-viewer convenience, so a blocked storage only costs one more read. Its key is
   the Watchlist's (registered in shared/edge-session.ts STORAGE), shared by the pages so one read serves all of them.
   WORKSPACE-TABS (the user 2026-12-10: "cache logo ikut dikerjakan"): when the list is read, its bytes come from the
   Terminal's file cache by their sha256 where any page (the Terminal included) already read them, else they are
   downloaded once and kept there (shared/reference-file.ts); the presigned URL changes on every answer, so the browser's
   own cache never held them. */
import { readReferenceBytes, referenceJson, type RefAnswer } from './reference-file.ts';
import { visitor } from './visitor.ts';
export const LOGO_KEY = 'edge.watchlist.logos';
const LOGO_HOURS = 12;
const enc = encodeURIComponent;

/** ticker → a short version of its logo (the image URL carries it, so a new logo is a new URL); {} when unreadable */
export async function readIssuerLogos(reference: () => Promise<RefAnswer>): Promise<Record<string, string>> {
  const seen = visitor(); if (seen) return seen.logos;
  try {
    const c = JSON.parse(localStorage.getItem(LOGO_KEY) || 'null');
    if (c && typeof c.at === 'number' && Date.now() - c.at < LOGO_HOURS * 3600e3 && c.map && typeof c.map === 'object') return c.map;
  } catch { /* storage off or unreadable: read the list */ }
  const doc = await referenceJson(await readReferenceBytes(await reference()));   // not the announced file: throws (monograms)
  const map: Record<string, string> = {};
  (doc.ticker || []).forEach((t: string, i: number) => { if (doc.sha256?.[i]) map[t] = String(doc.sha256[i]).slice(0, 12) });
  try { localStorage.setItem(LOGO_KEY, JSON.stringify({ at: Date.now(), map })) } catch { /* storage off */ }
  return map;
}

/** the image URL of a ticker's logo at a version */
export const issuerLogoSrc = (ticker: string, version: string) => visitor()?.logo(ticker) ?? `/api/terminal/v1/logo/${enc(ticker)}?v=${enc(version)}`;

/** the list this browser already holds, whatever its age, without reading anything ({} when it holds none). For an icon
    only: the image comes from the logo route, which counts against no quota (terminal-api main.py logo), while reading
    the list again would (PAGE_PERFORMANCE.md rule 7) */
export function cachedIssuerLogos(): Record<string, string> {
  try {
    const c = JSON.parse(localStorage.getItem(LOGO_KEY) || 'null');
    if (c && c.map && typeof c.map === 'object') return c.map;
  } catch { /* storage off or unreadable */ }
  return {};
}

/** a ticker's logo image URL for an icon: at its version when the list is known (null when the list names no logo for
    it), else the route alone, which answers 404 for a ticker without one (the caller then keeps its own icon) */
export function issuerLogoIcon(ticker: string, versions: Record<string, string>, failed: ReadonlySet<string>): string | null {
  if (failed.has(ticker)) return null;
  if (Object.keys(versions).length) return versions[ticker] ? issuerLogoSrc(ticker, versions[ticker]) : null;
  return `/api/terminal/v1/logo/${enc(ticker)}`;
}
