/* Formatting, colours and small DOM helpers of the reference page (backtest.html app script, the lines before
   section 1). Numbers are written as on every EDGE page (shared/fmt.ts, design system rule 7; EXEC-UI-CONSISTENCY
   decision 7, the user 2026-12-12: "7 OK", the Indonesian format ended): 1,236 · +0.2% · Rp 4.6B · Rp 100.0M, the minus
   U+2212. The pages import num, rp and cls from shared/fmt.ts; here only what the result's fractions add. */
import { int, num, pct } from '../../shared/fmt.ts';

export const $ = (id: string): any => document.getElementById(id);
export const esc = (s: unknown) => String(s ?? '').replace(/[&<>"]/g, c => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;'}[c]));
export const css = (v: string) => getComputedStyle(document.documentElement).getPropertyValue(v).trim();

/* market colours come from CSS tokens (--up / --dn / --navy) so charts and text always match, in both themes */
export const PAL: Record<string, string> = {};
const hexRgb = (h: string) => { const x = h.replace('#',''); return [0,2,4].map(k=>parseInt(x.slice(k,k+2),16)).join(',') };
export const setPal = () => { PAL.up = css('--up'); PAL.dn = css('--dn'); PAL.navy = css('--navy-c'); PAL.bm = css('--bench'); PAL.upRgb = hexRgb(PAL.up); PAL.dnRgb = hexRgb(PAL.dn); PAL.navyRgb = hexRgb(PAL.navy) };

let toastTimer: ReturnType<typeof setTimeout> | undefined;
/** the reference's toast; line: as wide as its text up to the window (backtest.css .toast.line), for the preview's
    one-line warnings and for every text the page did not write (toastError) */
export const toast = (m: string, line = false) => { const t=$('toast'); t.textContent=m; t.classList.toggle('line', line); t.hidden=false; clearTimeout(toastTimer); toastTimer=setTimeout(()=>t.hidden=true,2200) };
/** a message the page did not write (the server's error, a network failure): any length, so it takes the window's
    width instead of the reference's half (review PG-6). The page's own toasts keep the reference's look. */
export const toastError = (m: string) => toast(m, true);

/** a fraction (the results' unit: 0.0123) as a signed percent, "+1.2%": shared/fmt.ts pct on the fraction × 100 */
export const pctf = (v: number | null | undefined, d=1) => v==null||!isFinite(v) ? '—' : pct(v*100, d);
/** a fraction as a percent without a forced sign (a share, a rate), "45.0%": shared/fmt.ts num on the fraction × 100 */
export const pctfu = (v: number | null | undefined, d=1) => v==null||!isFinite(v) ? '—' : num(v*100, d)+'%';
export const MONTHS = ['January','February','March','April','May','June','July','August','September','October','November','December'];
// EXEC-MULTI-TIMEFRAME F4c: an intraday bar key ('YYYY-MM-DDTHH:MM', the exchange's clock) shows its date and open time
/** a bar's key as a table shows it (EXEC-MULTI-TIMEFRAME F4c): a daily key as it is, an intraday one with a space
    before its time on the exchange's clock ('2026-12-08T10:00' -> '2026-12-08 10:00') */
export const keyText = (k: string): string => k.replace('T', ' ');
export const fmtD = (iso: string | null | undefined): string => { if(!iso) return '—'; if(iso.length > 10) return `${fmtD(iso.slice(0,10))} ${iso.slice(11,16)}`; const [y,m,d] = iso.split('-'); return d ? `${d} ${MONTHS[+m-1]} ${y}` : `${MONTHS[+m-1]} ${y}` };
/** a typed amount in its field, grouped as every figure (shared/fmt.ts int: 100,000,000); parseMoney reads it back */
export const fmtMoney = (v: unknown) => int(Math.round(+(v as number)||0));
export const parseMoney = (t: unknown) => +String(t).replace(/[^\d]/g,'') || 0;
export const CMP_COLORS = ['#b7791f','#7c3aed'];

/* the condition colours; the reference fixes them once at start (PAL.up of the theme the page opened in) */
export const COLORS: string[] = [];
export const initColors = () => { COLORS.splice(0, COLORS.length, '#0070f3','#7928ca','#f5a623',PAL.up,'#e5484d','#0ea5e9','#a16207','#db2777') };

export const ico = (d: string) => `<svg class="ico" viewBox="0 0 24 24">${d}</svg>`;
export const OPS: Record<string, string> = {gt:'>',lt:'<',ca:'crosses above',cb:'crosses below'};
