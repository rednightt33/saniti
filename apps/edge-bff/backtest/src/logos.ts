/* The issuer logo beside a ticker (the user 2026-12-06: "tambahkan company logo di screener dan backtest"), the Radar's
   and the Corporate Actions page's way: the Terminal's logo list read once through the BacktestApi (shared/
   issuer-logos.ts, the Watchlist's list under its key), the image from /api/terminal/v1/logo/<T> on this origin, and a
   stock without a logo, or whose image fails, shows its first letter in a circle (the monogram; no second request).
   Presentation only: nothing here reaches a request, a run or a result. Where a ticker shows: the picker's search list,
   group list and chips (picker.ts), the signal table (signals.ts portTable) and the trade list (results/list.ts).
   The logo names its ticker in data-lg, never data-t: the signal table's rows are found by [data-t] (signals.ts). */
import type { BacktestApi } from './api/types.ts';
import { esc } from './format.ts';

let LOGOS: Record<string, string> = {};
let SRC: ((ticker: string, version: string) => string) | null = null;
const FAILED = new Set<string>();

/** a row's logo place in the tables and lists, in px */
export const LOGO_PX = 18;

/** a stock's monogram: its first letter in a circle */
export const mono = (t: string, size = LOGO_PX) => `<span class="slg" style="width:${size}px;height:${size}px" aria-hidden="true" data-lg="${esc(t)}">${esc(t.charAt(0))}</span>`;
/** the ticker's logo, or its monogram where the list has none (or its image failed) */
export const logo = (t: string, size = LOGO_PX) => LOGOS[t] && SRC && !FAILED.has(t)
  ? `<img class="slg" src="${esc(SRC(t, LOGOS[t]))}" alt="" width="${size}" height="${size}" data-lg="${esc(t)}">` : mono(t, size);

/** the list and the image URLs in use (the page sets them from its API; a test sets them directly) */
export function setLogos(map: Record<string, string>, src: ((ticker: string, version: string) => string) | null) {
  LOGOS = map || {}; SRC = src; FAILED.clear();
}

let listening = false;
/** reads the list (after the first paint) and gives the monograms already drawn their logos in place, so a list being
    scrolled or a field in use is left as it is; an API without logos (the example, the test builds) reads nothing */
export function loadLogos(api: BacktestApi) {
  if (!listening) {
    listening = true;
    document.addEventListener('error', e => {
      const img = e.target as HTMLImageElement;
      if (img?.tagName === 'IMG' && img.classList.contains('slg')) { FAILED.add(img.dataset.lg || ''); img.outerHTML = mono(img.dataset.lg || '?', img.width || LOGO_PX) }
    }, true);
  }
  if (!api.logos || !api.logoSrc) return;
  const src = api.logoSrc.bind(api);
  void api.logos().then(m => {
    setLogos(m || {}, src);
    document.querySelectorAll<HTMLElement>('span.slg[data-lg]').forEach(x => {
      const t = x.dataset.lg || '';
      if (LOGOS[t] && !FAILED.has(t)) x.outerHTML = logo(t, parseInt(x.style.width, 10) || LOGO_PX);
    });
  }, () => { /* no list: the monograms stay */ });
}
