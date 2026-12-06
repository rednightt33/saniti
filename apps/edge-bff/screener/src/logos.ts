/* The issuer logo beside a ticker (the user 2026-12-06: "tambahkan company logo di screener dan backtest"), the Radar's
   and the Corporate Actions page's way: the Terminal's logo list read once through the ScreenerApi (shared/
   issuer-logos.ts, the Watchlist's list under its key), the image from /api/terminal/v1/logo/<T> on this origin, and a
   stock without a logo, or whose image fails, shows its monogram (no second request): its first letter in a circle in
   the results table and the lookup, the prototype's coloured tile in the preview's head. Presentation only: nothing here
   reaches a screen, a run or the CSV. Where a ticker shows: the results table's Symbol cell (results.ts symbolTd), the
   preview's head and its ticker lookup (preview.ts). The logo names its ticker in data-lg, apart from the attributes
   the page finds its rows and options by (data-tk, data-g). */
import type { ScreenerApi } from './api/types.ts';
import { esc, hue } from './format.ts';

let LOGOS: Record<string, string> = {};
let SRC: ((ticker: string, version: string) => string) | null = null;
const FAILED = new Set<string>();

/** a table row's logo place, in px (the Watchlist table's) */
export const LOGO_PX = 18;
/** the preview head's logo place, in px (the prototype's tile) */
const HEAD_PX = 36;

const has = (t: string) => !!(LOGOS[t] && SRC && !FAILED.has(t));
const img = (t: string, size: number, cls = 'slg') => `<img class="${cls}" src="${esc(SRC!(t, LOGOS[t]))}" alt="" width="${size}" height="${size}" data-lg="${esc(t)}">`;
/** a stock's monogram: its first letter in a circle */
export const mono = (t: string, size = LOGO_PX) => `<span class="slg" style="width:${size}px;height:${size}px" aria-hidden="true" data-lg="${esc(t)}">${esc(t.charAt(0))}</span>`;
/** the ticker's logo, or its monogram where the list has none (or its image failed) */
export const logo = (t: string, size = LOGO_PX) => has(t) ? img(t, size) : mono(t, size);
/** the prototype's tile in the preview's head: two letters on the ticker's own colour */
const tile = (t: string) => `<span class="logo" style="--h:${hue(t)}" aria-hidden="true" data-lg="${esc(t)}">${esc(t.slice(0, 2))}</span>`;
/** the preview head's logo, or the prototype's tile where the list has none */
export const headLogo = (t: string) => has(t) ? img(t, HEAD_PX, 'slg pvlg') : tile(t);

/** the list and the image URLs in use (the page sets them from its API; a test sets them directly) */
export function setLogos(map: Record<string, string>, src: ((ticker: string, version: string) => string) | null) {
  LOGOS = map || {}; SRC = src; FAILED.clear();
}

let listening = false;
/** reads the list (it arrives after the first paint) and gives the monograms already drawn their logos in place, so a
    search being typed or a scrolled table is left as it is; an API without logos (the example, the test builds) reads
    nothing */
export function loadLogos(api: ScreenerApi) {
  if (!listening) {
    listening = true;
    document.addEventListener('error', e => {
      const el = e.target as HTMLImageElement;
      if (el?.tagName !== 'IMG' || !el.classList.contains('slg')) return;
      const t = el.dataset.lg || '';
      FAILED.add(t); el.outerHTML = el.classList.contains('pvlg') ? tile(t || '?') : mono(t || '?', el.width || LOGO_PX);
    }, true);
  }
  if (!api.logos || !api.logoSrc) return;
  const src = api.logoSrc.bind(api);
  void api.logos().then(m => {
    setLogos(m || {}, src);
    document.querySelectorAll<HTMLElement>('span.slg[data-lg]').forEach(x => { const t = x.dataset.lg || ''; if (has(t)) x.outerHTML = logo(t, parseInt(x.style.width, 10) || LOGO_PX) });
    document.querySelectorAll<HTMLElement>('.preview-head span.logo[data-lg]').forEach(x => { const t = x.dataset.lg || ''; if (has(t)) x.outerHTML = headLogo(t) });
  }, () => { /* no list: the monograms stay */ });
}
