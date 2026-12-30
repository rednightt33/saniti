/* What every part of an answer is drawn with, light enough for the files that stand apart from the page's own script (panes.ts, pat-tip.ts, cards.ts): text made safe, a stock's face, the badge of a timeframe. No DOM. */
export const esc = (s: unknown) => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c] as string);
const hue = (t: string) => [...t].reduce((a, c) => (a * 31 + c.charCodeAt(0)) % 360, 7);
export const picture = (t: string, logo: string | null) => logo ? `<img src="${esc(logo)}" alt="" loading="lazy" data-logo="${esc(t)}">` : '';
export const face = (t: string, logo: string | null) => `<i class="fc" data-tk="${esc(t)}" style="background:hsl(${hue(t)} 45% 38%)">${esc(t.split(':').pop()!.slice(0, 2))}${picture(t, logo)}</i>`;
const TF: Record<string, string> = { '15m': '15m', '1h': '1H', '4h': '4H', daily: '1D', weekly: '1W', monthly: '1M' };
/** the candles a figure is read on, beside its name, so that nobody takes one of an hour for one of a day (the user 2026-12-29: "kalau bisa RSI lalu ada badge timeframe biar tidak mislead") */
export const tfTag = (tf: string) => TF[tf] ? `<i class="tf" title="Read on ${tf} candles">${TF[tf]}</i>` : '';
