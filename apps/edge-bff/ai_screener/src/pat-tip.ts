/* A chart pattern beside the pointer (UD957, the user 2026-12-27: "Ini kalau hover ke pattern column, setiap tickernya bisa nggak kamu kasih tooltip? Ambil chartnya aja dari thread scan"): the lines and candles Pattern Scan kept of its
   scan, drawn small. Asked for once a pattern, when the pointer rests on it. A finger has no hover: a tap opens Pattern Scan as before. */
import { openCandles, type CandlePack } from '../../shared/candle-pack.ts';
import { price } from '../../shared/fmt.ts';
import type { Pattern } from './api.ts';

export interface Drawn { shape: { from: string; broke: string | null; lines: [string, string, number, string, number][] }; candles: CandlePack | null }
/** `n`: the company's name, as the table has it */
export type Shown = Pattern & { tf: string; n: string };
const W = 352, H = 178, AXIS = 46, n1 = (x: number) => x.toFixed(1), day = (t: string) => new Date(t.slice(0, 10) + 'T00:00:00Z').toLocaleDateString('en-GB', { day: 'numeric', month: 'short', timeZone: 'UTC' });
/** the pattern's own stretch of candles with some before it, its lines, where it broke out and how far the target is; '' without candles */
export function chart({ shape, candles }: Drawn, p: Shown): string {
  if (!candles) return ''; const { t, o, h, l, c } = openCandles(candles), n = t.length, at = (k: string) => { const i = t.findIndex(x => x >= k); return i < 0 ? n - 1 : i }, a = at(shape.from), i0 = Math.max(0, a - Math.max(18, Math.round((n - 1 - a) * .55))), i1 = n - 1 + Math.max(6, Math.round((n - i0) * .14)), broke = shape.broke ? at(shape.broke) : n - 1;
  const goals = [p.g, p.b].filter((v): v is number => v !== null); let lo = Math.min(...l.slice(i0), ...goals), hi = Math.max(...h.slice(i0), ...goals); const pad = (hi - lo) * .07 || 1; lo -= pad; hi += pad;
  const R = W - AXIS, X = (i: number) => 2 + (i - i0) / (i1 - i0) * (R - 4), Y = (v: number) => 6 + (hi - v) / (hi - lo) * (H - 26), wide = Math.max(1.4, Math.min(6, R / (i1 - i0) * .62)), dir = p.d === 1 ? 'u' : 'd'; let s = '';
  const [U, D] = ['upper', 'lower'].map(r => shape.lines.find(x => x[0] === r)); if (U && D) s += `<polygon class="in" points="${[[U[1], U[2]], [U[3], U[4]], [D[3], D[4]], [D[1], D[2]]].map(([k, v]) => `${n1(X(at(k as string)))},${n1(Y(v as number))}`).join(' ')}"/>`;
  for (let i = i0; i < n; i++) { const x = X(i), up = c[i] >= o[i]; s += `<g class="${up ? 'u' : 'd'}"><path d="M${n1(x)} ${n1(Y(h[i]))}V${n1(Y(l[i]))}"/><rect x="${n1(x - wide / 2)}" y="${n1(Y(Math.max(o[i], c[i])))}" width="${n1(wide)}" height="${n1(Math.max(1, Math.abs(Y(o[i]) - Y(c[i]))))}"/></g>` }
  for (const [role, ka, va, kb, vb] of shape.lines) { const b = at(kb); s += `<path class="${role === 'pole' ? 'pole' : 'ln'}" d="M${n1(X(at(ka)))} ${n1(Y(va))}L${n1(X(b))} ${n1(Y(vb))}"/>`; if (role !== 'pole' && b < broke) s += `<path class="ln da" d="M${n1(X(b))} ${n1(Y(vb))}H${n1(X(broke))}"/>` }
  if (shape.broke) { const x = X(broke), y = p.d === 1 ? Y(l[broke]) + 8 : Y(h[broke]) - 8, k = p.d === 1 ? 7 : -7; s += `<path class="${dir} ar" d="M${n1(x)} ${n1(y)}l-4 ${k}h8z"/>` }
  const badge = (v: number, k: string) => `<g class="bd ${k}"><rect x="${R + 1}" y="${n1(Y(v) - 8)}" width="${AXIS - 1}" height="16" rx="4"/><text x="${R + AXIS / 2 + .5}" y="${n1(Y(v) + 4)}">${price(v)}</text></g>`;
  if (p.g !== null) s += `<path class="${dir} go" d="M${n1(X(broke))} ${n1(Y(p.g))}H${R}"/>` + badge(p.g, dir); if (p.b !== null && (p.g === null || Math.abs(Y(p.b) - Y(p.g)) > 17)) s += badge(p.b, 'i');
  const hours = /^\d+[mh]$/.test(p.tf) && t[0].length > 10; let last = -99; for (const i of [Math.min(i0 + 4, n - 1), a, n - 1]) { const x = X(i); if (x - last < (hours ? 76 : 44)) continue; last = x; s += `<text x="${n1(Math.max(hours ? 34 : 18, x))}" y="${H - 4}">${day(t[i])}${hours ? ` ${t[i].slice(11, 16)}` : ''}</text>` }
  return `<svg width="${W}" height="${H}" viewBox="0 0 ${W} ${H}" role="img" aria-label="Chart of the pattern">${s}</svg>`;
}
const N = (n: number) => `${n} candle${n === 1 ? '' : 's'} ago`;
const foot = (p: Shown, broke: string | null) => [p.b === null ? '' : `<span>Breakout <b>${price(p.b)}</b></span>`, p.g === null ? '' : `<span>Target <b>${price(p.g)}</b></span>`, p.st === 'reached' ? '<span><b>Target reached</b></span>' : broke ? `<span>Broke out <b>${p.age ? N(p.age) : 'on the last candle'}</b></span>` : p.to === null ? '' : `<span>To breakout <b>${p.to > 0 ? '+' : p.to < 0 ? '−' : ''}${Math.abs(p.to).toFixed(1)}%</b></span>`].join('');

/** `ask`: the lines and candles of patterns. The patterns of a table are asked for together as soon as it stands (AHEAD at most, those further down when the list draws them), so the card
    is there with the pointer: one by one each was a way to the server and back, 0.27 s from Indonesia. The card follows the pointer from pattern to pattern and goes with it, with a scroll and with a key */
const AHEAD = 60, REST = 60, SOON = 150;
export function patternTips(ask: (ps: Shown[]) => Promise<(Drawn | null)[]>, /** the head of its card, from the page: the logos, the names of the patterns and what draws them are there already */ head: (p: Shown) => string): void {
  const box = Object.assign(document.createElement('div'), { className: 'pt', hidden: true }), had = new Map<string, Promise<Drawn | null>>(); box.setAttribute('role', 'tooltip'); document.body.append(box); let on: HTMLElement | null = null, wait = 0, due = 0;
  const need = (keys: string[]) => { const xs = keys.filter(k => !had.has(k)).slice(0, AHEAD); if (!xs.length) return; const all = ask(xs.map(k => JSON.parse(k) as Shown)); xs.forEach((k, j) => { const one = all.then(a => a[j] ?? null); had.set(k, one); one.then(d => { if (!d?.candles) had.delete(k) /* its candles are not there yet, or it is of an older scan: asked again when it is pointed at */ }, () => had.delete(k)) }) };
  const away = () => { clearTimeout(wait); on?.closest('tr')?.classList.remove('pton'); on = null; box.hidden = true };
  const show = async (el: HTMLElement) => {
    const key = el.dataset.pt!, p = JSON.parse(key) as Shown; let d: Drawn | null; need([key]); try { d = await had.get(key)! } catch { return } if (on !== el || !el.isConnected) return; const svg = d && chart(d, p); if (!d || !svg) return;
    box.innerHTML = `<header>${head(p)}</header>${svg}<footer>${foot(p, d.shape.broke)}</footer>`; box.hidden = false; el.closest('tr')?.classList.add('pton');
    const r = el.getBoundingClientRect(), h = box.offsetHeight, w = box.offsetWidth, down = r.bottom + 8 + h <= innerHeight - 8 || r.top < h + 16; box.style.left = Math.round(Math.max(8, Math.min(document.documentElement.clientWidth - w - 8, r.left + 20))) + 'px'; box.style.top = Math.round(down ? Math.min(r.bottom + 8, innerHeight - h - 8) : r.top - 8 - h) + 'px';
  };
  document.addEventListener('pointerover', e => { if (e.pointerType === 'touch') return; const el = (e.target instanceof Element ? e.target.closest('td') : null)?.querySelector<HTMLElement>('[data-pt]') ?? null; if (el === on) return; away(); if (el) { on = el; need([el.dataset.pt!]); wait = window.setTimeout(() => void show(el), REST) } });
  document.addEventListener('pointerleave', away); document.addEventListener('scroll', away, true); document.addEventListener('keydown', away); document.addEventListener('pointerdown', away);
  // a screen without a mouse shows no card and asks for nothing
  const all = () => need([...document.querySelectorAll<HTMLElement>('[data-pt]')].map(x => x.dataset.pt!)); if (matchMedia('(hover: hover)').matches) { all() /* those that stood before this file came */; new MutationObserver(() => { clearTimeout(due); due = window.setTimeout(all, SOON) }).observe(document.body, { childList: true, subtree: true }) }
}
