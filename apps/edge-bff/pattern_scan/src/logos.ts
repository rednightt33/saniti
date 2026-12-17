/* EXEC-CHART-PATTERNS F3 (the user 2026-12-17: the round logo left of the ticker, in the chart's title and the table), the
   way the Broker P&L page shows them (broker_pnl/src/logos.ts): the Terminal's logo list (shared/issuer-logos.ts, read
   through the page's API, its reference on the bucket: the page's policy is the Watchlist's, app/main.py WATCHLIST_CSP), the
   images from /api/terminal/v1/logo/<T> on this origin, and the stock's first letter in a grey round where there is no logo
   or its image fails. The list arrives after the first drawing: the monograms already drawn take their logos in place. */
import { esc } from './model.ts';

export const LOGO = { map: {} as Record<string, string>, failed: new Set<string>(), src: null as ((t: string, v: string) => string) | null };
/** the stock's first letter in a round of `size` px (no logo, or its image failed) */
export const mono = (t: string, size: number) => `<span class="slg" style="width:${size}px;height:${size}px" aria-hidden="true" data-t="${esc(t)}" data-l="${esc(t.charAt(0))}"></span>`;
/** the stock's logo (lazy: a long table asks only the rows in view), else its monogram */
export const logo = (t: string, size: number) => (LOGO.src && LOGO.map[t] && !LOGO.failed.has(t)
  ? `<img class="slg" src="${esc(LOGO.src(t, LOGO.map[t]))}" alt="" width="${size}" height="${size}" loading="lazy" data-t="${esc(t)}">` : mono(t, size));
/** the list read (ticker -> version): every monogram drawn whose stock has a logo takes it */
export function logosArrived(map: Record<string, string>) {
  LOGO.map = map || {};
  document.querySelectorAll<HTMLElement>('span.slg[data-t]').forEach(x => { const t = x.dataset.t || ''; if (LOGO.map[t] && !LOGO.failed.has(t)) x.outerHTML = logo(t, parseInt(x.style.width, 10) || 20) });
}
let wired = false;
/** an image that fails becomes its monogram, now and in every later drawing */
export function wireLogos(src: (t: string, v: string) => string) {
  LOGO.src = src;
  if (wired) return; wired = true;
  document.addEventListener('error', e => {
    const img = e.target as HTMLImageElement;
    if (img?.tagName === 'IMG' && img.classList.contains('slg')) { LOGO.failed.add(img.dataset.t || ''); img.outerHTML = mono(img.dataset.t || '?', img.width || 20) }
  }, true);
}
