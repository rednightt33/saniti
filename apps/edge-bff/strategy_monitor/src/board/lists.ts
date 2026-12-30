/* EXEC-INDICATOR-BOARD stage 3: under the table, left: Latest (every candle of the last 24 hours a column became extreme on, the newest first) and the 24h map of the picked column */
import { orderRows, sortClick, sortMark } from '../../../shared/table-sort.ts';
import { day, hhmm, ud } from '../model.ts';
import { esc } from '../tables.ts';
import { TIMEFRAMES } from '../../../terminal/src/app/lab/board/coin.ts';
import { code, columnOf, type Ctx } from './ctx.ts';
import { type Column, nameOf, ruleOf } from './model.ts';
import type { Found, HourMap } from './protocol.ts';
import { change } from './table.ts';

const HEADS: [string, string, string][] = [['at', 'Candle', 'l'], ['t', 'Ticker', 'l'], ['n', 'Indicator', 'l'], ['o', 'Value', ''], ['since', 'Price since', 'px_']], ROW = 28;
type Line = Found & { c: Column; n: string };
export function makeLists(x: Ctx, el: HTMLElement, tabs: HTMLElement, filter: HTMLElement, go: (e: Found) => void) {
  const { st } = x; let had = '', rows: string[] = [];
  const put = (html: string) => { if (html === had) return; had = html; const top = el.scrollTop, a = document.activeElement as HTMLElement | null, k = a && el.contains(a) ? a.dataset.e ? `[data-e="${a.dataset.e}"]` : a.dataset.ev ? `[data-ev="${CSS.escape(a.dataset.ev)}"]` : '' : ''; el.innerHTML = html; el.scrollTop = top; if (k) el.querySelector<HTMLElement>(k)?.focus({ preventScroll: true }) };
  /** the row's value a head sorts by: a cell's is a figure of its own unit, so that head goes by side and then by how lately */
  const value = (e: Line, k: string): string | number | null => k === 't' ? code(e.ticker) : k === 'n' ? `${e.n} ${String(TIMEFRAMES[e.c.tf]).padStart(6)}` : k === 'since' ? e.since : k === 'o' ? e.side * 1e12 + e.at : e.at;
  /** an empty list says that nothing was extreme only once every figure is here */
  const none = (): string => { const { wait, lost } = x.frame()!; return wait ? 'Loading the history. What was extreme in the last 24 hours shows here once it is read.' : lost ? 'Some of the history could not be read, and nothing was extreme in the rest of it. EDGE tries again.' : 'Nothing was extreme in the last 24 hours.' };
  function latest(all: readonly Found[]): void {
    let L: Line[] = all.filter(e => !st.one || e.ticker === st.pick.ticker).flatMap(e => { const c = columnOf(st, e.u); return c ? [{ ...e, c: ruleOf(c, e.ticker), n: nameOf(c) }] : [] }); L.sort((a, b) => b.at - a.at || a.ago - b.ago);
    if (st.eventKeys.length) L = orderRows(L, st.eventKeys, (a, b, { k, dir }) => { const p = value(a, k), q = value(b, k); return p === null || q === null ? +(p === null) - +(q === null) : (typeof p === 'string' ? p.localeCompare(q as string) : p - (q as number)) * dir });
    const today = day(Date.now() / 1000), keys = st.eventKeys, since = (e: Line) => e.since === null ? 'now' : change(e.since), tone = (e: Line) => `px_ ${e.since === null ? '' : ud(Number(e.since.toFixed(2)))}`;
    /* prices move every second and the rows seldom: of the same rows only what changed is written */
    const now = [today, JSON.stringify([keys, st.pick, st.event]), ...L.map(e => `${e.ticker}|${e.u}|${e.at}|${e.n}|${e.c.tf}|${e.side > 0 ? e.c.up : e.c.down}`)], same = now.length === rows.length && now.every((r, i) => r === rows[i]); rows = now;
    if (same && L.length && had) { el.querySelectorAll<HTMLElement>('tr[data-ev]').forEach((r, i) => { const [v, s] = [r.children[3], r.children[4]] as HTMLElement[], w = since(L[i]); if (v.textContent !== L[i].text) v.firstElementChild!.textContent = L[i].text; if (s.textContent !== w) { s.textContent = w; s.className = tone(L[i]) } }); return }
    had = ''; put(L.length ? `<table class="evt"><thead><tr>${HEADS.map(([k, w, cls]) => `<th class="${cls}${(keys.length ? keys.some(q => q.k === k) : k === 'at') ? ' on' : ''}" data-e="${k}" tabindex="0"${k === 'at' ? ' title="When the candle opened, WIB"' : ''}>${w}<span class="ar">${keys.length ? sortMark(keys, k) : k === 'at' ? ' ▼' : ''}</span></th>`).join('')}</tr></thead><tbody>${L.map(e => { const on = e.ticker === st.pick.ticker && e.u === st.pick.u && e.at === st.event; return `<tr data-ev="${esc(`${e.ticker}|${e.u}|${e.at}`)}" tabindex="0" aria-selected="${on}" class="${on ? 'on' : ''}"><td class="l">${day(e.at) === today ? '' : `${day(e.at)} `}${hhmm(e.at)}</td><td class="l"><b>${esc(code(e.ticker))}</b></td><td class="l nm_"><div class="nf_"><i class="dot_ k-${e.side > 0 ? e.c.up : e.c.down}"></i><span class="nx_">${esc(e.n)}</span><span class="tfc">${e.c.tf}</span></div></td><td><b>${esc(e.text)}</b></td><td class="${tone(e)}">${since(e)}</td></tr>` }).join('')}</tbody></table>`
      : `<p class="nt_">${none()}</p>`); whole();
  }
  /** rows share the height, so that the last one in view is a whole one */
  function whole(): void { el.style.removeProperty('--eh'); if (matchMedia('(max-width:1010px)').matches) return; const h = el.querySelector<HTMLElement>('.evt thead')?.offsetHeight ?? 0, room = el.clientHeight - h, n = Math.floor(room / ROW); if (h && n > 0) el.style.setProperty('--eh', `${room / n}px`) }
  function map(m: HourMap): void {
    const c = columnOf(st, m.u); if (!c) return; rows = []; const per = Math.max(1, 3600 / TIMEFRAMES[c.tf]), H = Array.from({ length: 24 }, (_, i) => m.from + i * 3600), mh = Math.max(14, Math.min(22, Math.floor((el.clientHeight - 86) / Math.max(1, m.rows.length))));
    put(`<div class="mpw"><table class="mp" style="--mh:${mh}px"><colgroup><col></colgroup><thead><tr><th></th>${H.map((t, i) => `<th>${i % 4 ? '' : hhmm(t)}</th>`).join('')}</tr></thead><tbody>${m.rows.map(r => { const own = ruleOf(c, r.ticker), n = esc(code(r.ticker)); if (r.state !== 'ready') return `<tr><th>${n}</th><td class="un_" colspan="24">${r.state === 'failed' ? 'Could not be read. EDGE tries again' : 'Loading its history…'}</td></tr>`; return `<tr><th>${n}</th>${r.side.map((s, i) => `<td class="${s ? `lit k-${s > 0 ? own.up : own.down}` : ''}" data-h="${esc(r.ticker)}" title="${n}, ${hhmm(H[i])}: ${s ? per > 1 ? `${r.n[i]} of ${per} candles extreme` : 'extreme' : 'nothing extreme'}"></td>`).join('')}</tr>` }).join('')}</tbody><tfoot><tr><th>Total</th>${H.map((_, i) => `<td>${m.rows.filter(r => r.side[i]).length || ''}</td>`).join('')}</tr></tfoot></table></div><p class="nt_">${esc(nameOf(c))} ${c.tf}, extremes by the hour. Total: tickers extreme in that hour.</p>`);
  }
  function draw(): void {
    tabs.querySelectorAll<HTMLElement>('button').forEach(b => b.setAttribute('aria-selected', String(b.dataset.p === st.list))); filter.hidden = st.list !== 'ev'; const [every, one] = filter.children as unknown as HTMLElement[]; one.textContent = code(st.pick.ticker); every.setAttribute('aria-pressed', String(!st.one)); one.setAttribute('aria-pressed', String(st.one));
    const F = x.frame(); if (st.list === 'ev') { if (F?.events) latest(F.events) } else if (F?.map) map(F.map); else if (F && !columnOf(st, st.pick.u)) put('<p class="nt_">Pick a cell in the table.</p>');
  }
  const sort = (k: string) => { st.eventKeys = sortClick(st.eventKeys, k, k === 't' || k === 'n'); draw(); el.querySelector<HTMLElement>(`[data-e="${k}"]`)?.focus() }, open = (r: HTMLElement) => { const [t, u, at] = r.dataset.ev!.split('|'), e = x.frame()?.events?.find(q => q.ticker === t && q.u === u && q.at === +at); if (e) go(e) };
  el.addEventListener('click', e => { const q = e.target as HTMLElement, h = q.closest<HTMLElement>('[data-e]'), r = q.closest<HTMLElement>('[data-ev]'), m = q.closest<HTMLElement>('[data-h]'); if (h) sort(h.dataset.e!); else if (r) open(r); else if (m) x.pick(m.dataset.h!, st.pick.u) });
  el.addEventListener('keydown', e => { if (e.key !== 'Enter' && e.key !== ' ') return; const q = e.target as HTMLElement; if (q.dataset.e) { e.preventDefault(); sort(q.dataset.e) } else if (q.dataset.ev) { e.preventDefault(); open(q) } });
  tabs.addEventListener('click', e => { const p = (e.target as HTMLElement).closest<HTMLElement>('button')?.dataset.p; if (p) { st.list = p as typeof st.list; el.scrollTop = 0; x.changed() } }); filter.addEventListener('click', e => { const v = (e.target as HTMLElement).closest<HTMLElement>('button')?.dataset.v; if (v) { st.one = v === '1'; draw() } });
  return { draw, resized: () => { had = ''; rows = []; draw() } };
}
