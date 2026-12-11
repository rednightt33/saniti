/* UD185 (the user 2026-12-09/10, EXEC.md register): the right panel's section "Institutional vs Retail" and its window.
   - "Untuk panel yang kanan bisa buat rolling saja spt F6 dan SS terlampir": FL34 (institutional-heavy net minus
     retail-heavy net over the buy value of every broker, rolling) as a histogram, green above 0 and red below.
   - "yang di show sama seperti broker inventory jadi semakin zoom out maka akan semakin lebar": the bars are the candles in
     the chart's view, so a wider view draws more of them (recomputed when the view settles, app/viewFollow.ts).
   - "toggle rolling 20D 40D dan 60D dan opsi untuk display Rolling (R1) atau as STD (R8)": the rolling window, and the
     display: the bars alone, or with the band of their mean ± 1 standard deviation over the sessions before each day
     ("B"; FL34's own band, calc/flow.ts pastBand; the look-back is FL34's default), the bars outside it solid.
   - "Kemudian W1": its window (⤢): the score of 1D, 5D, 20D and 60D, the daily institutional and retail nets with the
     close and the score's line, and each group's brokers over the period.
   Every number is FL34's formula (calc/flow.ts computeFlow) or a sum of the same broker rows on the same lists (today's
   classification, as FL34's default), so the section, the window and the indicator read the same figures. Live, daily,
   weekly and monthly charts; an intraday chart and an index say why there is nothing. */
import type { Ctx } from './context';
import { $, nfCompact, store, visibleBars } from './context';
import { boardIndex, computeFlow, investorIndex, pastBand, type FlowContext, type FlowRows } from '../calc/flow';
import { followPointer, viewFollower } from './viewFollow';
import { getWin, isWinOpen, openWin, type Win } from '../ui/floatwin';
import { dateFormat, numberFormat } from '../data/intlCache';
import { lifeId } from './life';
import { axHover, dateView, dateZoom, stepDecimals, winTicks, zoomSync, type AxLayer, type Chip, type DWin, type Plot } from '../../../shared/chart-zoom';
import { capList, equalGaps, shareLists } from '../../../shared/table-fit';

const WINDOWS = [20, 40, 60] as const;
const SD_LEN = 120;                                   // FL34's default STD look-back (flowRegistry.json FL34 sd_len)
const INST = 'Institutional-heavy', RETAIL = 'Retail-heavy';
const UP = '#089981', DOWN = '#f23645', UP_FADED = '#9fd5cb', DOWN_FADED = '#f8b2b8', INST_C = '#3861e8', RET_C = '#df8a1e', IVR_C = '#7c5cd6';
const GRID = '#f0f0f0', AXIS = '#d4d4d4';
const REFRESH = '<svg width="13" height="13" viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M13.5 8a5.5 5.5 0 1 1-1.6-3.9"/><path d="M13.5 2.5v3.2h-3.2"/></svg>';
const POP = '<svg viewBox="0 0 16 16" width="13" height="13" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M9.5 2.5h4v4M13.5 2.5L9 7M6.5 13.5h-4v-4M2.5 13.5L7 9"/></svg>';
const esc = (s: string) => s.replace(/[&<>"]/g, c => ({ '&':'&amp;', '<':'&lt;', '>':'&gt;', '"':'&quot;' } as Record<string, string>)[c]);
const pctText = (v: number) => { const r = +v.toFixed(1); return `${r > 0 ? '+' : r < 0 ? '−' : ''}${Math.abs(r).toFixed(1)}%` };
const rp = (v: number) => { const c = nfCompact.format(Math.abs(v)); return c === '0' ? 'Rp 0' : `${v < 0 ? '−' : '+'}Rp ${c}` };
const price = (v: number) => numberFormat('en-US', { maximumFractionDigits:0 }).format(v);
const cls = (v: number) => v > 0 ? 'up' : v < 0 ? 'down' : '';
/* a figure in a tooltip: green above 0, red below (the user 2026-12-10) */
const sgn = (v: number, t: string) => `<b class="${cls(v)}">${t}</b>`;
const pctT = (v: number, d: number) => `${v > 0 ? '+' : v < 0 ? '−' : ''}${Math.abs(v).toFixed(d)}%`;
const rpT = (v: number) => { const c = nfCompact.format(Math.abs(v)); return c === '0' ? '0' : `${v < 0 ? '−' : ''}${c}` };
const dayText = (d: string) => dateFormat('en-GB', { day:'2-digit', month:'short', year:'numeric', timeZone:'UTC' }).format(new Date(d.slice(0, 10) + 'T00:00:00Z')).replace('Sept', 'Sep');
const seg = (k: string, cur: string, opts: [string, string][], label: string) =>
  `<div class="seg" role="group" aria-label="${label}">${opts.map(([v, t]) => `<button type="button" data-k="${k}" data-v="${v}" class="${v === cur ? 'active' : ''}" aria-pressed="${v === cur}">${t}</button>`).join('')}</div>`;

/** the rows' net (buy value − sell value) per candle of the brokers in `set`, on the chosen investor and board (null: all) */
export function groupNets(R: FlowRows, set: Set<string>, inv: string | null, board: string | null): number[] {
  const out = new Array(R.N).fill(0), ii = inv ? investorIndex(inv) : -1, bi = board ? boardIndex(board) : -1;
  const want = R.brokers.map(b => set.has(b));
  for (let k = 0; k < R.n; k++) {
    if (!want[R.b[k]] || (ii >= 0 && R.inv[k] !== ii) || (bi >= 0 && R.brd[k] !== bi)) continue;
    out[R.t[k]] += R.bv[k] - R.sv[k];
  }
  return out;
}
/** each broker's net over the candles a..b (both included), on the chosen investor and board */
export function brokerNets(R: FlowRows, a: number, b: number, inv: string | null, board: string | null): Map<string, number> {
  const m = new Map<string, number>(), ii = inv ? investorIndex(inv) : -1, bi = board ? boardIndex(board) : -1;
  for (let k = 0; k < R.n; k++) {
    const t = R.t[k]; if (t < a || t > b || (ii >= 0 && R.inv[k] !== ii) || (bi >= 0 && R.brd[k] !== bi)) continue;
    const code = R.brokers[R.b[k]]; m.set(code, (m.get(code) || 0) + R.bv[k] - R.sv[k]);
  }
  return m;
}

export function initInstRetail(ctx: Ctx) {
  const M = ctx.M, sec = document.querySelector('.st[data-sec="ir"]') as HTMLElement | null, body = $('irBody') as HTMLElement | null;
  if (!sec || !body || M.mode !== 'live' || (M.lockedData || []).includes('broker')) return;
  sec.hidden = false;
  const life = lifeId();
  const st = { w:WINDOWS.includes(+store.get('ml.ir.w') as any) ? +store.get('ml.ir.w')! : 20, view:store.get('ml.ir.view') === 'std' ? 'std' : 'rolling' };
  const ws = { p:store.get('ml.ir.win.p') || '120', inv:store.get('ml.ir.win.inv') || 'All', board:store.get('ml.ir.win.board') || 'Regular' };
  let classes: Record<string, string> | null = M.brokerClass ? null : {};
  M.brokerClass?.then(c => { classes = c || {}; if (life === lifeId()) drawAll() }, () => { classes = {}; if (life === lifeId()) drawAll() });

  /* FL34 through the Flow engine, memoised per rows, classification and parameters */
  const memo = new Map<string, { rows: FlowRows; cls: Record<string, string>; out: Record<string, (number | null)[]> }>();
  const fl34 = (p: Record<string, unknown>) => {
    const rows = ctx.flowRows; if (!rows || !classes) return null;
    const key = JSON.stringify(p); let m = memo.get(key);
    if (!m || m.rows !== rows || m.cls !== classes) {
      const c: FlowContext = { rows, dates:ctx.dates.map(d => String(d).slice(0, 10)), close:ctx.closes, volume:ctx.closes.map(() => null), insider:[], classification:classes };
      if (memo.size > 24) memo.clear();
      m = { rows, cls:classes, out:computeFlow('FL34', c, { ...p, inst:`class:${INST}`, retail:`class:${RETAIL}`, sd_len:SD_LEN }) as any }; memo.set(key, m);
    }
    return m.out;
  };
  const why = (): string | null => M.intraday ? 'Institutional vs Retail is drawn on a daily, weekly or monthly chart.' : M.index ? 'An index has no broker classes.'
    : ctx.brokerFailed ? 'Broker data could not be loaded.' : !ctx.flowRows || !classes ? 'Loading broker data…'
    : !Object.values(classes).some(v => v === INST || v === RETAIL) ? 'The broker classification is not available.' : null;
  const view = (): [number, number] => visibleBars(ctx.chart.timeScale().getVisibleLogicalRange(), ctx.N);
  /* CHK1210-A1-3: FL34 counts candles: on a weekly or monthly chart its windows are weeks or months, and a candle's date at
     the right is its last session (ctx.endDates), as the other panels write it */
  const U = M.tf === 'W' ? 'W' : M.tf === 'M' ? 'M' : 'D', UNITS = U === 'W' ? 'weeks' : U === 'M' ? 'months' : 'sessions', ROLL = U === 'W' ? 'Rolling weeks' : U === 'M' ? 'Rolling months' : 'Rolling days';
  const endDay = (i: number) => dayText(String(ctx.endDates?.[i] || ctx.dates[i]));
  /* CHK1210-A1-6: a value shown as 0.0% is neither side */
  const lead = (v: number, long = true) => +v.toFixed(1) === 0 ? 'Balanced' : v > 0 ? (long ? 'Institutional brokers lead' : 'Institutional lead') : (long ? 'Retail brokers lead' : 'Retail lead');
  const cls1 = (v: number) => cls(+v.toFixed(1));
  /* CHK1210-A1-5: a choice redrawn keeps the keyboard focus on the same control */
  const refocus = (root: HTMLElement, sel: string | null) => { if (sel) (root.querySelector(sel) as HTMLElement | null)?.focus() };
  const focusSel = (el: Element | null) => { const b = el as HTMLElement | null; if (!b || !b.dataset?.k) return null;
    return b.tagName === 'SELECT' ? `select[data-k="${b.dataset.k}"]` : `button[data-k="${b.dataset.k}"][data-v="${b.dataset.v}"]` };

  /* ---- a right-panel chart that zooms (CHART_INTERACTIONS.md; EXEC-UD188-PANELS, the user 2026-12-10) ----
     The wheel zooms the dates, a drag (or Shift + wheel) moves them, a drag on the Y axis stretches it both ways and a
     double-click on it gives it back. Not zoomed, the chart follows the main chart's candles; once zoomed it keeps its own
     view while the main chart moves, and the refresh icon brings it back to the main chart (and to following it). */
  const lastBroker = () => { const R = ctx.flowRows; if (!R) return -1; let k = R.N - 1; while (k >= 0 && !R.has[k]) k--; return k };
  const viewWin = (): DWin => { const [a0, b0] = view(), lb = lastBroker(); return { x0:Math.max(0, a0) - 0.5, x1:Math.min(b0, lb) + 0.5, y0:-1, y1:1 } };
  const sameX = (p: DWin, q: DWin) => Math.abs(p.x0 - q.x0) < 1e-6 && Math.abs(p.x1 - q.x1) < 1e-6;
  const S = { z:null as DWin | null, F:null as DWin | null, follow:true, yAuto:true, lastY:null as number[] | null, autoNow:null as number[] | null,
    geo:null as null | { P:Plot; X:(i: number) => number; z:DWin; H:number; m:number; std:boolean; o:Record<string, (number | null)[]>; k0:number; k1:number; ax:AxLayer }, hv:null as number[] | null };
  const atDef = () => !!S.z && sameX(S.z, viewWin()) && S.yAuto;

  /* ---- the section: FL34 rolling over the candles in view ---- */
  /* CHK1210-A5-5 (PAGE_PERFORMANCE rule 3): a view change redraws the figures, never the controls */
  let ctlKey = '';
  const shell = () => {
    if (!body!.querySelector(':scope > .ir-ctls')) { body!.innerHTML = '<div class="ir-ctls"></div><div class="ir-out"></div>'; ctlKey = '' }
    return body!.querySelector('.ir-out') as HTMLElement;
  };
  const controls = (ctl: string) => { shell(); if (ctl !== ctlKey) { body!.querySelector('.ir-ctls')!.innerHTML = ctl; ctlKey = ctl; wireSection() } stackCtls() };
  /* the user 2026-12-11 (SS1, black box): "kalau dibuat tight akan 2 row spt itu, tapi kalau normal buat saja jadi 1 row":
     both choices on one line while the panel is wide enough; when they wrap, each on its own row with the labels one width,
     so the two segments start on one edge. Decided on the labels' own widths, so a row never flips back and forth. */
  let ctlW = -1;
  const stackCtls = () => {
    const c = body!.querySelector(':scope > .ir-ctls') as HTMLElement | null; if (!c) return;
    ctlW = c.clientWidth; c.classList.remove('stacked');
    const k = [...c.children] as HTMLElement[];
    c.classList.toggle('stacked', k.length > 1 && k.some(e => Math.abs(e.offsetTop - k[0].offsetTop) > 1));
  };
  if (typeof ResizeObserver !== 'undefined') new ResizeObserver(() => { const c = body!.querySelector(':scope > .ir-ctls') as HTMLElement | null; if (c && c.clientWidth !== ctlW) stackCtls() }).observe(body!);
  function drawSection() { const t0 = performance.now(); drawSection0(); body!.dataset.drawMs = (performance.now() - t0).toFixed(1) }
  function drawSection0() {
    const msg = why();
    /* the user 2026-12-10: "ini filter mesti di tambah label": each choice named on its row */
    controls(`<div class="rp-ctl ir-ctl"><span class="ir-lab">${ROLL}</span>${seg('w', String(st.w), WINDOWS.map(n => [String(n), `${n}${U}`] as [string, string]), ROLL)}</div>`
      + `<div class="rp-ctl ir-ctl"><span class="ir-lab">Display</span>${seg('view', st.view, [['rolling', 'Rolling'], ['std', 'STD band']], 'Display')}</div>`);
    ($('irHint') as HTMLElement).textContent = `FL34 · ${st.w}${U}${st.view === 'std' ? ' · STD' : ''}`;
    const out = shell();
    if (msg || lastBroker() < 0) { out.innerHTML = `<div class="rp-empty">${msg || 'No broker data for this ticker.'}</div>`; S.geo = null; return }
    if (!out.querySelector(':scope > .ir-plot')) out.innerHTML = '<div class="ir-now"></div><div class="ir-plot own-tip"></div><div class="ir-note"></div><div class="rp-sub"><span class="ir-subt"></span></div>';
    const lb = lastBroker();
    S.F = { x0:-0.5, x1:lb + 0.5, y0:S.F ? S.F.y0 : -1, y1:S.F ? S.F.y1 : 1 };
    if (S.follow || !S.z) { const v = viewWin(); S.z = { ...v, y0:S.z ? S.z.y0 : -1, y1:S.z ? S.z.y1 : 1 } }
    const host = out.querySelector('.ir-plot') as HTMLElement;
    paintSec();
    dateZoom(host, { view:() => S.z && S.F ? { z:S.z, F:S.F } : null, svg:() => host.querySelector(':scope > svg'), plot:() => S.geo ? S.geo.P : { L:0, R:0, T:0, B:0 },
      min:{ x:10 }, reset:'', home:() => ({ ...S.z!, y0:S.autoNow ? S.autoNow[0] : S.z!.y0, y1:S.autoNow ? S.autoNow[1] : S.z!.y1 }),
      atDefault:atDef, toDefault:() => { S.follow = true; S.yAuto = true; S.lastY = null; S.z = { ...viewWin(), y0:0, y1:1 }; paintSec(); zoomSync(host) },
      commit:() => { S.follow = atDef() },
      paint:() => { paintSec(); if (S.hv) hoverSec(S.hv[0], S.hv[1]) }, hover:(mx, my) => { hoverSec(mx, my) }, leave:() => { S.hv = null; S.geo?.ax.hide(); ctx.hideStTip() } });
    const rb = host.querySelector(':scope > .zrs') as HTMLButtonElement | null;
    if (rb && !rb.classList.contains('rp-refresh')) { rb.innerHTML = REFRESH; rb.classList.add('rp-refresh'); rb.title = 'Back to the chart’s candles'; rb.setAttribute('aria-label', rb.title) }
    zoomSync(host);
  }
  /* the section's chart for the window S.z: FL34's bars (and the STD band), a Y axis with its ticks and grid lines */
  function paintSec() {
    const out = body!.querySelector('.ir-out') as HTMLElement, host = out.querySelector('.ir-plot') as HTMLElement, z = S.z!, std = st.view === 'std', o = fl34({ window:st.w })!, v = o.value;
    if (S.yAuto && S.lastY && (z.y0 !== S.lastY[0] || z.y1 !== S.lastY[1])) S.yAuto = false;       // the axis was stretched
    const lb = lastBroker(), k0 = Math.max(0, Math.ceil(z.x0 - 1e-9)), k1 = Math.min(lb, Math.floor(z.x1 + 1e-9));
    const all: number[] = []; for (let i = k0; i <= k1; i++) { const x = v[i]; if (x !== null) all.push(x); if (std && o.upper[i] !== null) all.push(o.upper[i] as number, o.lower[i] as number) }
    const m0 = Math.max(1e-9, ...all.map(Math.abs)), tk0 = winTicks(-m0, m0, 4), m = Math.max(m0, ...tk0.out.map(Math.abs));
    if (!S.yAuto && S.autoNow && Math.abs(z.y0 - S.autoNow[0]) < 1e-9 && Math.abs(z.y1 - S.autoNow[1]) < 1e-9) S.yAuto = true;   // given back
    if (S.yAuto) { z.y0 = -m; z.y1 = m; S.F!.y0 = -100; S.F!.y1 = 100; S.lastY = [-m, m] }
    S.autoNow = [-m, m];
    let last = -1; for (let i = k1; i >= k0; i--) if (v[i] !== null) { last = i; break }
    const now = out.querySelector('.ir-now') as HTMLElement;
    if (last < 0) now.innerHTML = '<span>No broker data in these candles.</span>';
    else { const lv = v[last] as number, up = o.upper[last], lo = o.lower[last];
      const sd = std && up !== null && lo !== null && up - lo > 0 ? (() => { const zz = +((lv - (up + lo) / 2) / ((up - lo) / 2)).toFixed(1); return ` · ${zz < 0 ? '−' : zz > 0 ? '+' : ''}${Math.abs(zz).toFixed(1)} SD from its mean` })() : '';
      now.innerHTML = `<b class="${cls1(lv)}">${pctText(lv)}</b><span>${lead(lv)} · ${endDay(last)}${sd}</span>` }
    const W = Math.max(200, host.clientWidth), H = 168, L = 48, R = W - 4,   /* L: room for a hover chip such as "+11.3%" */ T = 8, B = H - 20, sp = z.x1 - z.x0, bw = (R - L) / sp, X = (i: number) => L + (i - z.x0) / sp * (R - L);
    const y = (x: number) => T + (1 - (x - z.y0) / (z.y1 - z.y0)) * (B - T), y0 = y(0), tk = winTicks(z.y0, z.y1, 4), dec = stepDecimals(tk.st);
    const color = (i: number) => { const x = v[i] as number, bi = o.band[i]; return !std || bi === null ? (x >= 0 ? UP : DOWN) : [UP, DOWN, UP_FADED, DOWN_FADED][bi as number] };
    let s = `<defs><clipPath id="irc0"><rect x="${L}" y="${T}" width="${R - L}" height="${B - T}"/></clipPath></defs>`;
    for (const t of tk.out) s += `<line x1="${L}" x2="${R}" y1="${y(t).toFixed(1)}" y2="${y(t).toFixed(1)}" stroke="${t === 0 ? AXIS : GRID}"/><text x="${L - 5}" y="${(y(t) + 3.5).toFixed(1)}" text-anchor="end" class="ir-ax" data-ax="yl">${pctT(t, dec)}</text>`;
    s += `<line x1="${L}" x2="${L}" y1="${T}" y2="${B}" stroke="${AXIS}"/><g clip-path="url(#irc0)">`;
    for (let i = k0; i <= k1; i++) { const x = v[i]; if (x === null) continue; const yv = y(x);
      s += `<rect x="${(X(i) - bw / 2 + .15).toFixed(2)}" y="${Math.min(yv, y0).toFixed(2)}" width="${Math.max(.5, bw - .3).toFixed(2)}" height="${Math.max(.6, Math.abs(yv - y0)).toFixed(2)}" fill="${color(i)}"/>` }
    if (std) { const ln = (arr: (number | null)[]) => { let d = '', pen = false; for (let i = k0; i <= k1; i++) { const q = arr[i]; if (q === null) { pen = false; continue } d += `${pen ? 'L' : 'M'}${X(i).toFixed(1)} ${y(q).toFixed(1)}`; pen = true } return d };
      s += `<path d="${ln(o.upper)}" fill="none" stroke="#8f8f8f" stroke-dasharray="3 2"/><path d="${ln(o.lower)}" fill="none" stroke="#8f8f8f" stroke-dasharray="3 2"/>` }
    s += `</g><text x="${L}" y="${H - 5}" class="ir-ax" data-ax="x">${dayText(ctx.dates[k0] as any)}</text><text x="${R}" y="${H - 5}" text-anchor="end" class="ir-ax" data-ax="x">${endDay(k1)}</text>`;
    host.querySelector(':scope > svg')?.remove();
    host.insertAdjacentHTML('afterbegin', `<svg width="${W}" height="${H}" role="img" aria-label="FL34 ${st.w}${U} rolling, ${k1 - k0 + 1} candles">${s}</svg>`);
    S.geo = { P:{ L, R, T, B }, X, z, H, m, std, o, k0, k1, ax:axHover(host.querySelector(':scope > svg') as SVGSVGElement, [L, R]) };
    /* 1A: the chart ends at the last session with broker data; it says so when the main chart shows later prices */
    const [, b0] = view(), notes: string[] = [];
    if (!atDef()) notes.push('Zoomed: this panel keeps its own view while the chart moves · ↻ follows the chart again');
    if (b0 > lb && k1 === lb) notes.push(`Broker data to ${endDay(lb)} · the chart shows prices to ${endDay(b0)}`);
    (out.querySelector('.ir-note') as HTMLElement).innerHTML = notes.join('<br>');
    /* the user 2026-12-11 (SS1, red box: "hapus"): no formula line under the Rolling chart (FL34's definition keeps it); the
       STD band keeps its line, which says what the band and the solid bars are */
    const subt = out.querySelector('.ir-subt') as HTMLElement;
    subt.textContent = std ? `Band: mean ± 1 SD of the ${SD_LEN} ${UNITS} before each candle; solid bars are outside it` : '';
    (subt.parentElement as HTMLElement).hidden = !std;
  }
  function hoverSec(mx: number, my: number) {
    const g = S.geo; if (!g) return; S.hv = [mx, my];
    const z = g.z, P = g.P, i = Math.max(g.k0, Math.min(g.k1, Math.round(z.x0 + (mx - P.L) / (P.R - P.L) * (z.x1 - z.x0)))), v = g.o.value[i], cx = g.X(i);
    g.ax.show({ lines:[[cx, P.T, cx, P.B], [P.L, my, P.R, my]], chips:[{ ax:'yl', x:P.L - 5, y:my + 3.5, a:'end', t:pctT(z.y0 + (1 - (my - P.T) / (P.B - P.T)) * (z.y1 - z.y0), 1) }, { ax:'x', x:cx, y:g.H - 5, a:'middle', t:endDay(i) }] });
    const band = g.std && g.o.upper[i] !== null ? `<br>Band ${pctText(g.o.lower[i] as number)} to ${pctText(g.o.upper[i] as number)}${g.o.band[i] !== null && (g.o.band[i] as number) < 2 ? ' · <b>outside</b>' : ''}` : '';
    const r = (body!.querySelector('.ir-plot > svg') as SVGSVGElement).getBoundingClientRect();
    ctx.showStTip(r.left + cx, r.top + my, `<b>${endDay(i)}</b><br>FL34 ${st.w}${U} ${v === null ? '—' : sgn(v, pctText(v))}${band}`);
  }
  function wireSection() {
    body!.querySelectorAll('.ir-ctls button[data-k]').forEach((b: any) => b.onclick = () => {
      if (b.dataset.k === 'w') { st.w = +b.dataset.v; store.set('ml.ir.w', String(st.w)) } else { st.view = b.dataset.v; store.set('ml.ir.view', st.view) }
      const f = document.activeElement === b ? focusSel(b) : null; drawSection(); refocus(body!, f);
    });
  }

  /* ---- the window (W1, EXEC-UD188-PANELS: the user's HTML revision 10) ----
     No score cards. The price on top (its axis on the left); below, the daily institutional and retail nets (Rp, left) with
     the institutional vs retail net over 20 sessions (FL34 20D, %, right). The two panes share their dates (a zoom or a
     move in one moves both), each stretches its own axes. A click on a day shows that day's brokers in the tables (the day
     a dotted line on a yellow band through both panes); a second click or "Back to the period" gives the period back. The
     broker column is as tall as the chart, each list scrolls and shows whole rows (UI_TABLES_LAYOUT.md). */
  const PERIODS: [string, string][] = [['20', `20${U}`], ['60', `60${U}`], ['120', `120${U}`], ['view', 'Chart']];
  const span = (): [number, number] | null => {
    const R = ctx.flowRows; if (!R) return null;
    const last = lastBroker(); if (last < 0) return null;
    /* CHK1210-A1-1: a view that holds no session with broker data (after the last, or before the first) is no period */
    if (ws.p === 'view') { const [a0, b0] = view(), a = Math.max(0, a0), b = Math.min(b0, last); for (let i = a; i <= b; i++) if (R.has[i]) return [a, b]; return null }
    let a = last, n = 1; while (a > 0 && n < +ws.p) { a--; if (R.has[a]) n++ }
    return [a, last];
  };
  type Pane = { host: HTMLElement; z: DWin; F: DWin; home: DWin; P: Plot; X: (k: number) => number; H: number; ax: AxLayer | null };
  let G: null | { w: Win; idx: number[]; ni: number[]; nr: number[]; cl: number[]; f: (number | null)[]; nets: { inst: Set<string>; ret: Set<string>; inv: string | null; board: string | null }; p1: Pane; p2: Pane } = null;
  let pick: number | null = null, wHover: [Pane, number, number] | null = null;
  function drawWin(w: Win) {
    ctx.hideStTip(); wHover = null;
    const msg = why(), inv = ws.inv === 'All' ? null : ws.inv, board = ws.board === 'All' ? null : ws.board;
    const sel = (k: string, cur: string, opts: [string, string][], label: string) => `<select class="rp-sel" data-k="${k}" aria-label="${label}">${opts.map(([v, t]) => `<option value="${v}"${v === cur ? ' selected' : ''}>${t}</option>`).join('')}</select>`;
    const head = `<div class="pw-ctl">${seg('p', ws.p, PERIODS, 'Period')}${sel('inv', ws.inv, [['All', 'All investors'], ['Foreign', 'Foreign'], ['Domestic', 'Domestic']], 'Investor type')}${sel('board', ws.board, [['All', 'All boards'], ['Regular', 'Regular'], ['Nego', 'Nego'], ['Cash', 'Cash']], 'Board')}</div>`;
    const sp = msg ? null : span();
    w.setSub(`${esc(ctx.SYMBOL)}${sp ? ` · ${dayText(ctx.dates[sp[0]] as any)} – ${endDay(sp[1])}` : ''}`);
    if (msg || !sp) { G = null; w.body.innerHTML = head + `<div class="rp-empty">${msg || 'No broker session in the period.'}</div>`; wireWin(w); return }
    const R = ctx.flowRows!, [a, b] = sp, c = classes!;
    const inst = new Set(Object.keys(c).filter(k => c[k] === INST)), ret = new Set(Object.keys(c).filter(k => c[k] === RETAIL));
    const p = { ...(inv ? { investors:[inv] } : { investors:['Foreign', 'Domestic'] }), boards:board ? [board] : ['Regular', 'Nego', 'Cash'] };
    const niAll = groupNets(R, inst, inv, board), nrAll = groupNets(R, ret, inv, board), fAll = fl34({ ...p, window:20 })!.value;
    const idx: number[] = []; for (let i = a; i <= b; i++) if (R.has[i]) idx.push(i);
    if (pick !== null && !idx.includes(pick)) pick = null;
    const narrow = w.body.clientWidth < 780;
    w.body.innerHTML = head + `<div class="ir-win${narrow ? ' narrow' : ''}"><div class="ir-wl"><div class="ir-pane own-tip" data-p="1"></div><div class="ir-pane own-tip" data-p="2"></div>
        <div class="ir-legend"><span><i class="ln" style="background:#171717"></i>Close</span><span><i style="background:${INST_C}"></i>Institutional net</span><span><i style="background:${RET_C}"></i>Retail net</span><span><i class="ln" style="background:${IVR_C}"></i>Institutional vs Retail net, 20${U} (right axis)</span></div></div>
      <div class="ir-side"></div></div>`;
    const ni = idx.map(i => niAll[i]), nr = idx.map(i => nrAll[i]), cl = idx.map(i => ctx.closes[i]), f = idx.map(i => fAll[i]), n = idx.length;
    const mx0 = Math.max(1, ...ni.map(Math.abs), ...nr.map(Math.abs)), c0 = Math.min(...cl), c1 = Math.max(...cl), pad = (c1 - c0) * .06 || 1;
    const fv = f.filter((x): x is number => x !== null), fl0 = Math.min(0, ...fv), fl1 = Math.max(0, ...fv), fp = (fl1 - fl0) * .06 || 1;
    /* the default view (home) is the data's fit; an axis may be stretched three of its spans either way (CHART_INTERACTIONS.md) */
    const wide = (q: DWin, keys: ('y' | 'r')[]) => { const o: any = { ...q }; for (const k of keys) { const a0 = o[k + '0'], a1 = o[k + '1'], d = a1 - a0; o[k + '0'] = a0 - 3 * d; o[k + '1'] = a1 + 3 * d } return o as DWin };
    const H1: DWin = { x0:-0.5, x1:n - 0.5, y0:c0 - pad, y1:c1 + pad }, H2: DWin = { x0:-0.5, x1:n - 0.5, y0:-mx0 * 1.05, y1:mx0 * 1.05, r0:fl0 - fp, r1:fl1 + fp };
    const key = `${ctx.SYMBOL}|${M.tf}|${ws.p}|${ws.inv}|${ws.board}|${a}|${b}`;
    const pane = (k: string, home: DWin, keys: ('y' | 'r')[]): Pane => ({ host:w.body.querySelector(`.ir-pane[data-p="${k}"]`) as HTMLElement, z:dateView('ir-p' + k, key, home), F:wide(home, keys), home, P:{ L:0, R:0, T:0, B:0 }, X:() => 0, H:0, ax:null });
    G = { w, idx, ni, nr, cl, f, nets:{ inst, ret, inv, board }, p1:pane('1', H1, ['y']), p2:pane('2', H2, ['y', 'r']) };
    paintWin(); tables();
    const g = G, at = (q: Pane) => (['x0', 'x1', 'y0', 'y1', 'r0', 'r1'] as const).every(k => (q.home as any)[k] === undefined || Math.abs((q.z as any)[k] - (q.home as any)[k]) < 1e-9);
    for (const [me, other] of [[g.p1, g.p2], [g.p2, g.p1]] as [Pane, Pane][]) {
      dateZoom(me.host, { view:() => ({ z:me.z, F:me.F }), svg:() => me.host.querySelector(':scope > svg'), plot:() => me.P, min:{ x:4 }, reset:'Reset zoom', home:() => me.home,
        atDefault:() => at(g.p1) && at(g.p2),
        toDefault:() => { for (const q of [g.p1, g.p2]) Object.assign(q.z, q.home); paintWin(); zoomSync(g.p1.host); zoomSync(g.p2.host) },
        paint:() => { other.z.x0 = me.z.x0; other.z.x1 = me.z.x1; paintWin(); zoomSync(other.host); if (wHover) hoverWin(...wHover) },
        hover:(mx, my) => { hoverWin(me, mx, my) }, leave:() => { wHover = null; g.p1.ax?.hide(); g.p2.ax?.hide(); ctx.hideStTip() } });
      me.host.onclick = (e: MouseEvent) => { if ((me.host as any).__noClick) return; const r = (me.host.querySelector(':scope > svg') as SVGSVGElement).getBoundingClientRect(), mx = e.clientX - r.left;
        if (mx < me.P.L || mx > me.P.R) return; const i = g.idx[kAt(me, mx)]; pick = pick === i ? null : i; tables(); paintWin() };
    }
    wireWin(w);
  }
  const kAt = (q: Pane, mx: number) => Math.max(0, Math.min(G!.idx.length - 1, Math.round(q.z.x0 + (mx - q.P.L) / (q.P.R - q.P.L) * (q.z.x1 - q.z.x0))));
  function paintWin() {
    const g = G!, wb = g.w.body, n = g.idx.length, W = Math.max(280, g.p1.host.clientWidth), L = 58, R = W - 58;
    /* the panes fill the window's height (no blank space under the chart): 40 % price, 60 % nets, at least 150 and 210 px;
       the price pane a multiple of the 3 + 3 dash so a vertical dotted line runs on into the second pane */
    const narrow = !!wb.querySelector('.ir-win.narrow'), ctl = wb.querySelector('.pw-ctl') as HTMLElement, lg = wb.querySelector('.ir-legend') as HTMLElement, cs = getComputedStyle(wb);
    const avail = wb.clientHeight - parseFloat(cs.paddingTop) - parseFloat(cs.paddingBottom) - (ctl ? ctl.offsetHeight + 10 : 0) - (lg ? lg.offsetHeight + 8 : 0) - 8;
    const h1 = narrow ? 150 : 6 * Math.round(Math.max(150, avail * .4) / 6), h2 = narrow ? 210 : Math.max(210, avail - h1);
    const path = (arr: (number | null)[], X: (k: number) => number, yf: (v: number) => number, k0: number, k1: number) => { let d = '', pen = false; for (let k = Math.max(0, k0 - 1); k <= Math.min(n - 1, k1 + 1); k++) { const v = arr[k]; if (v === null) { pen = false; continue } d += `${pen ? 'L' : 'M'}${X(k).toFixed(1)} ${yf(v).toFixed(1)}`; pen = true } return d };
    /* the clicked day: a dotted line on a yellow band over the pane's whole height (the panes touch: no break) */
    const mark = (X: (k: number) => number, H: number, bw: number, off: number) => { if (pick === null) return ''; const k = g.idx.indexOf(pick); if (k < 0) return ''; const x = X(k), w = Math.max(6, bw);
      return `<rect x="${(x - w / 2).toFixed(1)}" y="0" width="${w.toFixed(1)}" height="${H}" fill="rgba(250,204,21,.3)"/><line x1="${x.toFixed(1)}" x2="${x.toFixed(1)}" y1="0" y2="${H}" stroke="#3f4a7a" stroke-width="1.4" stroke-dasharray="4 3" stroke-dashoffset="${off}"/>` };
    for (const [q, H, T, B] of [[g.p1, h1, 22, h1 - 10], [g.p2, h2, 14, h2 - 22]] as [Pane, number, number, number][]) {
      const z = q.z, sp = z.x1 - z.x0, X = (k: number) => L + (k - z.x0) / sp * (R - L), bw = (R - L) / sp;
      const k0 = Math.max(0, Math.ceil(z.x0 - 1e-9)), k1 = Math.min(n - 1, Math.floor(z.x1 + 1e-9)), Y = (v: number) => T + (1 - (v - z.y0) / (z.y1 - z.y0)) * (B - T);
      const id = q === g.p1 ? 'irw1' : 'irw2', top = q === g.p1;
      let s = `<defs><clipPath id="${id}"><rect x="${L}" y="${T}" width="${R - L}" height="${B - T}"/></clipPath></defs>`;
      const yt = winTicks(z.y0, z.y1, top ? 3 : 4);
      for (const t of yt.out) s += `<line x1="${L}" x2="${R}" y1="${Y(t).toFixed(1)}" y2="${Y(t).toFixed(1)}" stroke="${t === 0 && !top ? AXIS : GRID}"/><text x="${L - 6}" y="${(Y(t) + 3.5).toFixed(1)}" text-anchor="end" class="ir-ax" data-ax="yl">${top ? price(t) : rpT(t)}</text>`;
      s += `<line x1="${L}" x2="${L}" y1="${T}" y2="${B}" stroke="${AXIS}"/>`;
      if (top) s += `<text x="${L - 6}" y="${T - 9}" text-anchor="end" class="ir-ax">Close</text><g clip-path="url(#${id})"><path d="${path(g.cl, X, Y, k0, k1)}" fill="none" stroke="#171717" stroke-width="1.3"/></g>`;
      else {
        const FY = (v: number) => T + (1 - (v - (z.r0 as number)) / ((z.r1 as number) - (z.r0 as number))) * (B - T), ft = winTicks(z.r0 as number, z.r1 as number, 4);
        for (const t of ft.out) s += `<text x="${R + 6}" y="${(FY(t) + 3.5).toFixed(1)}" class="ir-ax ir-ivr" data-ax="yr">${pctT(t, stepDecimals(ft.st))}</text>`;
        s += `<line x1="${R}" x2="${R}" y1="${T}" y2="${B}" stroke="${AXIS}"/><text x="${L - 6}" y="${T - 4}" text-anchor="end" class="ir-ax">Net, Rp</text><text x="${W - 2}" y="${T - 4}" text-anchor="end" class="ir-ax ir-ivr">Inst vs Retail</text><g clip-path="url(#${id})">`;
        for (let k = k0; k <= k1; k++) { const x = X(k) - bw / 2, dim = pick !== null && g.idx[k] !== pick ? ' fill-opacity=".45"' : ' fill-opacity=".9"';
          for (const [v, col, off] of [[g.ni[k], INST_C, 0], [g.nr[k], RET_C, bw / 2]] as [number, string, number][]) { const y0 = Y(0), yv = Y(v);
            s += `<rect x="${(x + off + .15).toFixed(1)}" y="${Math.min(y0, yv).toFixed(1)}" width="${Math.max(.6, bw / 2 - .3).toFixed(1)}" height="${Math.max(.6, Math.abs(yv - y0)).toFixed(1)}" fill="${col}"${dim}/>` } }
        s += `<path d="${path(g.f, X, FY, k0, k1)}" fill="none" stroke="${IVR_C}" stroke-width="1.7"/></g>`;
        const xs = winTicks(z.x0, z.x1, Math.max(2, Math.floor((R - L) / 110))).out.map(Math.round).filter((k, j, arr) => k >= 0 && k < n && arr.indexOf(k) === j);
        for (const k of xs) s += `<text x="${X(k).toFixed(1)}" y="${H - 5}" text-anchor="middle" class="ir-ax" data-ax="x">${endDay(g.idx[k])}</text>`;
      }
      s += mark(X, H, bw, top ? 0 : h1);
      q.host.querySelector(':scope > svg')?.remove();
      q.host.insertAdjacentHTML('afterbegin', `<svg width="${W}" height="${H}" role="img" aria-label="${top ? 'The close' : `The daily institutional and retail nets and the institutional vs retail net over 20 ${UNITS}`}">${s}</svg>`);
      Object.assign(q, { P:{ L, R, T, B }, X, H, ax:axHover(q.host.querySelector(':scope > svg') as SVGSVGElement, [L, R]) });
    }
  }
  function hoverWin(me: Pane, mx: number, my: number) {
    const g = G; if (!g) return; wHover = [me, mx, my];
    const k = kAt(me, mx), i = g.idx[k];
    for (const q of [g.p1, g.p2]) {
      /* the hover line over each pane's whole height: no break between the panes (the user 2026-12-10, "jangan ada gap") */
      const cx = q.X(k), lines: [number, number, number, number][] = [[cx, 0, cx, q.H]], chips: Chip[] = [];
      if (q === me) { lines.push([q.P.L, my, q.P.R, my]); const zy = q.z.y0 + (1 - (my - q.P.T) / (q.P.B - q.P.T)) * (q.z.y1 - q.z.y0);
        chips.push({ ax:'yl', x:q.P.L - 6, y:my + 3.5, a:'end', t:q === g.p1 ? price(zy) : rpT(zy) });
        if (q === g.p2) chips.push({ ax:'yr', x:q.P.R + 6, y:my + 3.5, a:'start', t:pctT((q.z.r0 as number) + (1 - (my - q.P.T) / (q.P.B - q.P.T)) * ((q.z.r1 as number) - (q.z.r0 as number)), 1) }) }
      if (q === g.p2) chips.push({ ax:'x', x:cx, y:q.H - 5, a:'middle', t:endDay(i) });
      q.ax?.show({ lines, chips });
    }
    const r = (me.host.querySelector(':scope > svg') as SVGSVGElement).getBoundingClientRect(), fv = g.f[k];
    ctx.showStTip(r.left + me.X(k), r.top + my, `<b>${endDay(i)}</b><br>Close <b>${price(g.cl[k])}</b><br>Institutional ${sgn(g.ni[k], rp(g.ni[k]))}<br>Retail ${sgn(g.nr[k], rp(g.nr[k]))}<br>Inst vs Retail net 20${U} ${fv === null ? '—' : sgn(fv, pctText(fv))}<br><span class="ir-hint">Click: this day’s brokers</span>`);
  }
  /* the broker tables: the period, or the clicked day */
  function tables() {
    const g = G!, wb = g.w.body, side = wb.querySelector('.ir-side') as HTMLElement, R = ctx.flowRows!, a = g.idx[0], b = g.idx[g.idx.length - 1];
    const nets = pick !== null ? brokerNets(R, pick, pick, g.nets.inv, g.nets.board) : brokerNets(R, a, b, g.nets.inv, g.nets.board);
    const table = (set: Set<string>, col: string, title: string) => {
      const rows = [...nets].filter(([k, v]) => set.has(k) && v !== 0).sort((x, y) => Math.abs(y[1]) - Math.abs(x[1])), tot = rows.reduce((t, r) => t + Math.abs(r[1]), 0) || 1, sum = rows.reduce((t, r) => t + r[1], 0);
      return `<div class="ir-grp"><div class="rp-sub"><span><i class="ir-dot" style="background:${col}"></i><b>${title}</b> · ${rows.length} brokers</span><b class="${cls(sum)}">${rp(sum)}</b></div>
        <div class="ir-tscroll" tabindex="0" aria-label="${title} brokers, scroll for more"><table class="ir-t"><thead><tr><th>Broker</th><th>Net</th><th>Share</th></tr></thead><tbody>${rows.length ? rows.map(([k, v]) => `<tr data-b="${esc(k)}" tabindex="0" role="button" title="Add ${esc(k)} to Broker inventory"><td><b>${esc(k)}</b></td><td class="${cls(v)}">${rp(v)}</td><td>${(100 * Math.abs(v) / tot).toFixed(0)}%</td></tr>`).join('') : '<tr><td colspan="3" class="ir-none">No trade by these brokers</td></tr>'}</tbody></table></div></div>` };
    const when = pick !== null ? `<div class="ir-when"><span><b>${endDay(pick)}</b> · the day you clicked</span><button type="button" class="ir-link" data-act="period">Back to the period</button></div>`
      : `<div class="ir-when"><span><b>${dayText(ctx.dates[a] as any)} – ${endDay(b)}</b> · the period · click a day on the chart for its brokers</span></div>`;
    side.innerHTML = when + table(g.nets.inst, INST_C, 'Institutional-heavy') + table(g.nets.ret, RET_C, 'Retail-heavy');
    side.querySelector('[data-act=period]')?.addEventListener('click', () => { pick = null; tables(); paintWin() });
    side.querySelectorAll('tr[data-b]').forEach((tr: any) => { tr.onclick = () => ctx.brokerShared?.pick(tr.dataset.b);
      tr.onkeydown = (e: KeyboardEvent) => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); ctx.brokerShared?.pick(tr.dataset.b) } } });
    fitSide();
  }
  /* the broker column as tall as the chart column beside it, the two lists sharing it; stacked, five rows each */
  function fitSide() {
    const g = G!, wb = g.w.body, side = wb.querySelector('.ir-side') as HTMLElement, wl = wb.querySelector('.ir-wl') as HTMLElement, narrow = !!wb.querySelector('.ir-win.narrow');
    const lists = [...side.querySelectorAll('.ir-tscroll')] as HTMLElement[];
    lists.forEach(sc => equalGaps(sc.querySelector('table') as HTMLTableElement));
    side.classList.toggle('ir-fit', !narrow);
    if (narrow) { side.style.height = ''; lists.forEach(sc => capList(sc, 5)); return }
    side.style.height = wl.offsetHeight + 'px';
    const fixed = [...side.children].filter(c => !c.classList.contains('ir-grp')).reduce((t, c) => t + (c as HTMLElement).offsetHeight, 0)
      + [...side.querySelectorAll('.ir-grp .rp-sub')].reduce((t, c) => t + (c as HTMLElement).offsetHeight + 6, 0) + lists.length * 6;
    let avail = wl.offsetHeight - fixed; shareLists(lists, avail);
    /* the estimate of the titles and margins is checked against the rendered column: whatever overflows comes off the lists */
    const over = side.scrollHeight - side.clientHeight; if (over > 0.5) { avail -= over; shareLists(lists, avail) }
  }
  function wireWin(w: Win) {
    const redraw = (el: Element) => { const f = document.activeElement === el ? focusSel(el) : null; drawWin(w); refocus(w.body, f) };
    w.body.querySelectorAll('.pw-ctl button[data-k=p]').forEach((b: any) => b.onclick = () => { ws.p = b.dataset.v; store.set('ml.ir.win.p', ws.p); pick = null; redraw(b) });
    w.body.querySelectorAll('.pw-ctl select[data-k]').forEach((s: any) => s.onchange = () => { (ws as any)[s.dataset.k] = s.value; store.set('ml.ir.win.' + s.dataset.k, s.value); redraw(s) });
  }
  const openWindow = () => {
    if (isWinOpen('ir')) { getWin('ir')!.front(); return }
    const rpx = $('brokerPanel').getBoundingClientRect();
    const w = openWin({ id:'ir', title:'Institutional vs Retail', w:960, h:560, x:Math.max(16, (rpx.left > 400 ? rpx.left : innerWidth) - 984), y:72, minW:640, minH:360,
      onClose:() => { win = null; store.set('ml.ir.win.open', '0') }, onResize:() => { if (rz) return; rz = requestAnimationFrame(() => { rz = 0; if (win) drawWin(win) }) } });
    w.el.addEventListener('pointermove', e => { const el = e.target as HTMLElement; if (el.closest('.own-tip')) return; const t = el.closest('[data-tip]') as HTMLElement | null; t ? ctx.showStTip(e.clientX, e.clientY, ctx.tipHtml(t.dataset.tip!)) : ctx.hideStTip() });
    w.el.addEventListener('pointerleave', ctx.hideStTip);
    win = w; store.set('ml.ir.win.open', '1'); drawWin(w);
  };
  let win: Win | null = null, rz = 0;
  if (!sec.querySelector('.st-pop')) {
    const b = document.createElement('button');
    b.type = 'button'; b.className = 'icon-btn st-pop'; b.innerHTML = POP;
    b.title = 'Open Institutional vs Retail in a window'; b.setAttribute('aria-label', b.title);
    b.onclick = openWindow; sec.classList.add('has-pop'); sec.appendChild(b);
  }

  /* redrawn when the view settles (the section, and the window on "Chart"), when the broker rows or the classes arrive */
  const drawAll = () => { drawSection(); if (win) drawWin(win) };
  const follow = viewFollower(() => { if (life !== lifeId()) return; drawSection(); if (win && ws.p === 'view') drawWin(win) }, { quiet:150 });
  followPointer(follow);
  ctx.chart.timeScale().subscribeVisibleLogicalRangeChange(() => follow.moved());
  ctx.brokerShared?.listen(() => { if (life === lifeId()) drawAll() });
  drawSection();
  if (store.get('ml.ir.win.open') === '1') openWindow();
}
