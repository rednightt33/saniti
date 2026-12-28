/* A coin's logo (the user 2026-12-28: "tambahin logo juga ya, di page strategy monitor untuk setiap tickernya"): the Terminal's own image of the ticker, from this origin and kept a week by the browser. The route is asked by the
   ticker alone, so a coin that joins needs nothing here; one without a logo, or whose image fails, shows its first letter, and is not asked again on this page. */
import { esc } from './tables.ts';
const failed = new Set<string>(), mono = (ticker: string, px: number) => `<span class="slg" style="width:${px}px;height:${px}px;font-size:${Math.max(8, Math.round(px * .45))}px" aria-hidden="true" data-l="${esc(ticker.split(':').pop()![0] ?? '')}"></span>`;
export const logo = (ticker: string, px = 22): string => failed.has(ticker) ? mono(ticker, px) : `<img class="slg" src="/api/terminal/v1/logo/${encodeURIComponent(ticker)}" alt="" width="${px}" height="${px}" data-logo="${esc(ticker)}" decoding="sync">`;
/** an image that fails becomes its letter: `error` does not bubble, so it is caught on the way down (the page's rules allow no script in an attribute) */
export function watchLogos(root: EventTarget) { root.addEventListener('error', e => { const i = e.target; if (i instanceof HTMLImageElement && i.dataset.logo) { failed.add(i.dataset.logo); i.outerHTML = mono(i.dataset.logo, i.width) } }, true) }
/** long and short on the AI Trader tab (the user 2026-12-28: a full green or red with white letters, easier to read) */
export const sideTag = (s: 'long' | 'short'): string => `<span class="sd ${s}">${s === 'long' ? 'LONG' : 'SHORT'}</span>`;
