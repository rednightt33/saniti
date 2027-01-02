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
import { drawOnce, seenOnly } from './firstView';
import { axHover, clampWin, dateScrollbar, dateView, dateZoom, stepDecimals, winTicks, zoomSync, type AxLayer, type Chip, type DWin, type Plot } from '../../../shared/chart-zoom';
import { capList, shareLists } from '../../../shared/table-fit';
import { sortClick, sortMark, sortNote, sortRows, type SortKey } from '../../../shared/table-sort';
import { visitor } from '../../../shared/visitor';

const WINDOWS = [20, 40, 60] as const;
const SD_LEN = 120;                                   // FL34's default STD look-back (flowRegistry.json FL34 sd_len)
const OUT_N = 20;                                     // R1 (UD277): "Outside band N of 20", the last 20 candles up to Now
const INST = 'Institutional-heavy', RETAIL = 'Retail-heavy';
const UP = '#089981', DOWN = '#f23645', UP_FADED = '#9fd5cb', DOWN_FADED = '#f8b2b8', INST_C = '#3861e8', RET_C = '#df8a1e';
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
  // RF44 (ERRORS M1006): a chart frame of the grid shows no right panel (grid.css), so its section is never drawn there
  if (document.documentElement.classList.contains('ml-cell')) return;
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
  /* EXEC-VISITOR-LIVE (the user 2027-01-01: "jangan sampai ada kotak putih"): a visitor's data begins on 1 September 2025, so there the panel starts at its first figure, never at days without one; 0 for everyone else */
  const firstAt = () => visitor() ? Math.max(0, fl34({ window:st.w })?.value.findIndex((v: number | null) => v !== null) ?? 0) : 0;
  const viewWin = (): DWin => { const [a0, b0] = view(), lb = lastBroker(), f = firstAt(), x1 = Math.max(Math.min(b0, lb), f ? Math.min(lb, f + 9) : -Infinity); return { x0:Math.min(Math.max(f, a0), x1) - 0.5, x1:x1 + 0.5, y0:-1, y1:1 } };
  const sameX = (p: DWin, q: DWin) => Math.abs(p.x0 - q.x0) < 1e-6 && Math.abs(p.x1 - q.x1) < 1e-6;
  const S = { z:null as DWin | null, F:null as DWin | null, follow:true, yAuto:true, lastY:null as number[] | null, autoNow:null as number[] | null,
    geo:null as null | { P:Plot; X:(i: number) => number; z:DWin; H:number; m:number; std:boolean; o:Record<string, (number | null)[]>; k0:number; k1:number; ax:AxLayer }, hv:null as number[] | null };
  const atDef = () => !!S.z && sameX(S.z, viewWin()) && S.yAuto;

  /* ---- the section: FL34 rolling over the candles in view ---- */
  /* CHK1210-A5-5 (PAGE_PERFORMANCE rule 3): a view change redraws the figures, never the controls */
  /* EXEC-TERMINAL-REFINE R1 (UD277, the user 2026-12-15, "Opsi 3b": "We'll go with opsi 3 ... Tapi tanpa yang saya kotakin
     hitam. Dengan catatan, tulisan di kotak merah, angkanya kita bold dan besarkan juga."): the two choices on the left and,
     beside them, a column of three figures (the user's red box): Now (FL34 on the last candle in view, bold and large, green
     when institutional brokers lead and red when retail brokers do), vs mean (how many standard deviations Now is from the
     mean of the 120 sessions before it, the STD band's middle) and Outside band (how many of the last 20 candles up to Now
     were outside that band: the solid bars of STD band). The headline sentence under them is gone (the user's black box);
     the lead's words and the date are in the figure's colour and its tooltip, and the chart's hover reads any day. The same
     figures in both displays (Rolling and STD band): they describe the value, not the drawing, so switching the display
     moves nothing. No blank space beside or under the choices (UI_TABLES_LAYOUT.md T3): both columns are as tall as the
     taller and spread their rows over it, the segments stretch to the column, and the layout follows the panel's width
     (fitTop): a wide panel keeps the labels left of the segments on one edge and sets Now beside two rows of label and
     figure; a narrower one (the 316 px default, 280 px on smaller screens, the phone's drawer) puts each label above its
     segment and the three figures under one another. */
  let ctlKey = '';
  const STATS = `<div class="ir-stats" role="group" aria-label="FL34 on the last candle in view">`
    + `<div class="ir-st ir-st-now"><span class="ir-stl">Now</span><b class="ir-stv">—</b></div>`
    + `<div class="ir-st"><span class="ir-stl">vs mean</span><b class="ir-stv">—</b></div>`
    + `<div class="ir-st"><span class="ir-stl">Outside band</span><b class="ir-stv">—</b></div></div>`;
  const shell = () => {
    if (!body!.querySelector(':scope > .ir-top')) { body!.innerHTML = `<div class="ir-top"><div class="ir-ctls"></div>${STATS}</div><div class="ir-out"></div>`; ctlKey = '' }
    return body!.querySelector('.ir-out') as HTMLElement;
  };
  const controls = (ctl: string) => { shell(); if (ctl !== ctlKey) { body!.querySelector('.ir-ctls')!.innerHTML = ctl; ctlKey = ctl; wireSection(); fitTop() } };
  /* the wide layout while the segments keep their own width beside the labels and the figures; else the narrow one. Decided
     on the wide layout's own widths, so it never flips back and forth (the user 2026-12-11, SS1: "kalau dibuat tight akan 2
     row ..., tapi kalau normal buat saja jadi 1 row"; R1 keeps two rows and fills the room beside them) */
  let topW = -1;
  const fitTop = () => {
    const top = body!.querySelector(':scope > .ir-top') as HTMLElement | null; if (!top) return;
    topW = top.clientWidth; top.classList.add('wide');
    const over = top.scrollWidth > top.clientWidth + 1 || [...top.querySelectorAll('.seg, .ir-stats')].some(e => e.scrollWidth > e.clientWidth + 1);
    top.classList.toggle('wide', !over);
  };
  if (typeof ResizeObserver !== 'undefined') new ResizeObserver(() => { const t = body!.querySelector(':scope > .ir-top') as HTMLElement | null; if (t && t.clientWidth !== topW) fitTop() }).observe(body!);
  /* the three figures, written only when they change (PAGE_PERFORMANCE rule 3: a view change touches what shows it) */
  const put = (el: HTMLElement, k: 'textContent' | 'className', v: string) => { if (el[k] !== v) el[k] = v };
  const putTip = (el: HTMLElement, v: string) => { if (el.dataset.tip !== v) el.dataset.tip = v };
  function stats(lv: number | null, z: number | null, out: number | null, n: number, at: string) {
    const cells = [...body!.querySelectorAll('.ir-stats .ir-st')] as HTMLElement[]; if (cells.length !== 3) return;
    const [nv, zv, ov] = cells.map(e => e.querySelector('.ir-stv') as HTMLElement);
    put(nv, 'textContent', lv === null ? '—' : pctText(lv)); put(nv, 'className', `ir-stv ${lv === null ? '' : cls1(lv)}`.trim());
    put(zv, 'textContent', z === null ? '—' : `${z < 0 ? '−' : z > 0 ? '+' : ''}${Math.abs(z).toFixed(1)} SD`);
    put(ov, 'textContent', out === null ? '—' : `${out} of ${n}`);
    putTip(cells[0], lv === null ? `Now|FL34 ${st.w}${U} on the last candle in view` : `Now · ${at}|FL34 ${st.w}${U} ${pctText(lv)}: ${lead(lv)}`);
    putTip(cells[1], `vs mean|How far Now is from the mean of the ${SD_LEN} ${UNITS} before it, in standard deviations (the STD band's middle; its edges are ±1 SD)`);
    putTip(cells[2], `Outside band|How many of the last ${n} ${UNITS} up to Now were outside the band, mean ± 1 SD of the ${SD_LEN} ${UNITS} before each (the solid bars of STD band)`);
  }
  function drawSection() { const t0 = performance.now(); drawSection0(); body!.dataset.drawMs = (performance.now() - t0).toFixed(1) }
  function drawSection0() {
    const msg = why();
    /* the user 2026-12-10: "ini filter mesti di tambah label": each choice named on its row */
    controls(`<div class="rp-ctl ir-ctl"><span class="ir-lab">${ROLL}</span>${seg('w', String(st.w), WINDOWS.map(n => [String(n), `${n}${U}`] as [string, string]), ROLL)}</div>`
      + `<div class="rp-ctl ir-ctl"><span class="ir-lab">Display</span>${seg('view', st.view, [['rolling', 'Rolling'], ['std', 'STD band']], 'Display')}</div>`);
    { const h = $('irHint') as HTMLElement, t = `FL34 · ${st.w}${U}${st.view === 'std' ? ' · STD' : ''}`; if (h.textContent !== t) { h.textContent = t; h.title = t } }   // R1: the whole hint on a narrow panel
    const out = shell();
    if (msg || lastBroker() < 0) { out.innerHTML = `<div class="rp-empty">${msg || 'No broker data for this ticker.'}</div>`; S.geo = null; stats(null, null, null, OUT_N, ''); return }
    if (!out.querySelector(':scope > .ir-plot')) out.innerHTML = '<div class="ir-plot own-tip"></div><div class="ir-note"></div><div class="rp-sub"><span class="ir-subt"></span></div>';
    const lb = lastBroker();
    S.F = { x0:firstAt() - 0.5, x1:lb + 0.5, y0:S.F ? S.F.y0 : -1, y1:S.F ? S.F.y1 : 1 };
    if (S.follow || !S.z) { const v = viewWin(); S.z = { ...v, y0:S.z ? S.z.y0 : -1, y1:S.z ? S.z.y1 : 1 } }
    const host = out.querySelector('.ir-plot') as HTMLElement;
    paintSec();
    dateZoom(host, { view:() => S.z && S.F ? { z:S.z, F:S.F } : null, svg:() => host.querySelector(':scope > svg'), plot:() => S.geo ? S.geo.P : { L:0, R:0, T:0, B:0 },
      min:{ x:10 }, reset:'', home:() => ({ ...S.z!, y0:S.autoNow ? S.autoNow[0] : S.z!.y0, y1:S.autoNow ? S.autoNow[1] : S.z!.y1 }),
      atDefault:atDef, toDefault:() => { S.follow = true; S.yAuto = true; S.lastY = null; S.z = { ...viewWin(), y0:0, y1:1 }; paintSec(); zoomSync(host) },
      commit:() => { S.follow = atDef() }, autoY:() => S.yAuto,
      paint:() => { paintSec(); if (S.hv) hoverSec(S.hv[0], S.hv[1]) }, hover:(mx, my) => { hoverSec(mx, my) }, leave:() => { S.hv = null; ctx.crosshairAt(null); S.geo?.ax.hide(); ctx.hideStTip() } });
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
    /* R1: Now, vs mean and Outside band on the last candle in view with a value (the band of FL34's own earlier candles,
       computed whatever the display) */
    if (last < 0) stats(null, null, null, OUT_N, '');
    else { const lv = v[last] as number, up = o.upper[last], lo = o.lower[last];
      const zz = up !== null && lo !== null && (up as number) - (lo as number) > 0 ? +((lv - ((up as number) + (lo as number)) / 2) / (((up as number) - (lo as number)) / 2)).toFixed(1) : null;
      let n = 0, outN = 0; for (let i = last; i >= 0 && n < OUT_N; i--) { const bi = o.band[i]; if (bi === null || bi === undefined) continue; n++; if ((bi as number) < 2) outN++ }
      stats(lv, zz, n ? outN : null, n || OUT_N, endDay(last)) }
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
  /* the crosshair on session i (null hides it), as Broker inventory draws it (the user 2026-12-11: "hover state ke main
     chart ... Harusnya seperti broker inventory"): the vertical line and the date chip; the horizontal line and its value chip
     only where the pointer is on this panel (my) */
  function showSec(i: number | null, my?: number) {
    const g = S.geo; if (!g) return;
    if (i === null || i < g.k0 || i > g.k1) { g.ax.hide(); return }
    const z = g.z, P = g.P, cx = g.X(i), lines: [number, number, number, number][] = [[cx, P.T, cx, P.B]], chips: Chip[] = [{ ax:'x', x:cx, y:g.H - 5, a:'middle', t:endDay(i) }];
    if (my !== undefined) { lines.push([P.L, my, P.R, my]); chips.unshift({ ax:'yl', x:P.L - 5, y:my + 3.5, a:'end', t:pctT(z.y0 + (1 - (my - P.T) / (P.B - P.T)) * (z.y1 - z.y0), 1) }) }
    g.ax.show({ lines, chips });
  }
  function hoverSec(mx: number, my: number) {
    const g = S.geo; if (!g) return; S.hv = [mx, my];
    const z = g.z, P = g.P, i = Math.max(g.k0, Math.min(g.k1, Math.round(z.x0 + (mx - P.L) / (P.R - P.L) * (z.x1 - z.x0)))), v = g.o.value[i], cx = g.X(i);
    /* the main chart (and the panels that follow it) moves to the same candle, then this panel draws its own crosshair */
    ctx.crosshairAt(i);
    showSec(i, my);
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

  /* ---- the window (W1): EXEC-IR-TIDY, the user's HTML revision 9, approved 2026-12-11 ("Sudah OK ... Eksekusi.") ----
     Three panes over every session with broker data (the period is the default view, the history reachable by zoom and
     move): the close, the daily institutional and retail nets, and the institutional vs retail net over 20 sessions (FL34
     20D) as the side panel's green/red histogram. No hover card ("tool tip bisa ditaruh saja diatas"): each pane's title
     reads the hovered day (else the clicked day, else the last in view) and one line above the panes says the date and what
     a click and a drag do. CHART_INTERACTIONS.md: the wheel zooms; a held left drag picks a range (C14 B, "klik kiri tahan");
     Shift + drag, a sideways scroll and the thin scrollbar move (C3); a drag on an axis stretches it, a double-click gives
     it back (C4, C5); Reset clears the day, the range and the zoom ("reset view fungsinya untuk reset yang sudah di select
     period"). The broker tables (UI_TABLES_LAYOUT.md T1-T3, T9 multiple) sum the period, the clicked day or the range. */
  const PERIODS = ['20', '60', '120'];
  let wLast = PERIODS.includes(ws.p) ? ws.p : '120';
  const XB = 18, YL = 56;                                 // the date axis band under the bottom pane; the value axes' width
  type Pane = { host: HTMLElement; z: DWin; F: DWin; home: DWin; P: Plot; X: (k: number) => number; H: number; ax: AxLayer | null;
    lo: number; hi: number; fmt: (v: number) => string };
  let G: null | { w: Win; idx: number[]; ni: number[]; nr: number[]; cl: number[]; f: (number | null)[]; h0: number; h1: number;
    nets: { inst: Set<string>; ret: Set<string>; inv: string | null; board: string | null }; panes: Pane[]; sb: { sync(): void } | null } = null;
  /* pick: the clicked session; rng: the picked range (sessions); selK/dragK: a range being dragged (positions) */
  let pick: number | null = null, rng: [number, number] | null = null, selK: number | null = null, dragK: number | null = null;
  let wHover: [Pane, number, number] | null = null, hovK: number | null = null;
  const BASE: SortKey[] = [{ k:'sh', dir:-1 }];           // today's order: the biggest share first
  let SORT: SortKey[] = [];
  const LABEL: Record<string, string> = { b:'Broker', net:'Net', sh:'Share' };
  let names: Record<string, { name: string }> = {};
  M.brokerInfo?.then(v => { names = v || {}; if (G && life === lifeId()) tables() }, () => {});
  const perName = () => ws.p === 'view' ? 'chart view' : `${wLast}${U}`;
  /* the period's positions in the list of sessions: the last N, or the main chart's candles in view */
  const homeK = (idx: number[]): [number, number] | null => {
    if (!idx.length) return null;
    if (ws.p !== 'view') return [Math.max(0, idx.length - +wLast), idx.length - 1];
    const [a0, b0] = view(); let k0 = -1, k1 = -1;
    idx.forEach((i, k) => { if (i >= a0 && i <= b0) { if (k0 < 0) k0 = k; k1 = k } });
    return k0 < 0 ? null : [k0, k1];
  };
  const shortDay = (i: number) => dayText(ctx.dates[i] as any);
  /* a range's dates: "06 – 25 Aug 2026", "28 Jul – 25 Aug 2026", "15 Dec 2025 – 09 Jan 2026" */
  const spanText = (i: number, j: number) => { const a = shortDay(i), b = endDay(j);
    return a.slice(-4) !== b.slice(-4) ? `${a} – ${b}` : a.slice(3, 6) !== b.slice(3, 6) ? `${a.slice(0, 6)} – ${b}` : `${a.slice(0, 2)} – ${b}` };
  const RESET = '<svg viewBox="0 0 16 16" width="12" height="12" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M2.5 8a5.5 5.5 0 1 0 1.6-3.9"/><path d="M2.5 2.5v3h3"/></svg>';
  const TREND = '<svg viewBox="0 0 16 16" width="13" height="13" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M2 12l4-4 3 3 5-6"/><path d="M10 5h4v4"/></svg>';
  const PLUS = '<svg viewBox="0 0 16 16" width="13" height="13" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" aria-hidden="true"><path d="M8 3v10M3 8h10"/></svg>';
  /* the user 2026-12-11: "centang buletan fill hijau colour putih" */
  const CHECK = '<span class="ir-ok"><svg viewBox="0 0 16 16" width="10" height="10" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M3.5 8.5l3 3 6-6.5"/></svg></span>';
  function drawWin(w: Win) {
    ctx.hideStTip(); wHover = null; hovK = null; selK = null; dragK = null;
    const msg = why(), inv = ws.inv === 'All' ? null : ws.inv, board = ws.board === 'All' ? null : ws.board, follow = ws.p === 'view';
    const opt = (cur: string, opts: [string, string][]) => opts.map(([v, t]) => `<option value="${v}"${v === cur ? ' selected' : ''}>${t}</option>`).join('');
    const head = `<div class="ir-wctl"><div class="ir-g"><span class="ir-wlab" id="irwP">Period</span><div class="seg" role="group" aria-labelledby="irwP">${PERIODS.map(v => { const on = !follow && v === wLast; return `<button type="button" data-k="p" data-v="${v}" class="${on ? 'active' : ''}" aria-pressed="${on}">${v}${U}</button>` }).join('')}</div>`
      + `<button type="button" class="ir-tog" data-k="view" aria-pressed="${follow}" title="Use the candles in the main chart’s view as the period">${TREND}Chart view</button></div>`
      + `<div class="ir-g"><label class="ir-wlab" for="irwInv">Investors</label><select class="rp-sel" id="irwInv" data-k="inv">${opt(ws.inv, [['All', 'All'], ['Foreign', 'Foreign'], ['Domestic', 'Domestic']])}</select></div>`
      + `<div class="ir-g ir-push"><label class="ir-wlab" for="irwBoard">Board</label><select class="rp-sel" id="irwBoard" data-k="board">${opt(ws.board, [['Regular', 'Regular'], ['Nego', 'Nego'], ['Cash', 'Cash'], ['All', 'All boards']])}</select></div></div>`;
    const R = ctx.flowRows, last = lastBroker();
    const idx: number[] = []; if (R && !msg) for (let i = 0; i <= last; i++) if (R.has[i]) idx.push(i);
    const hk = msg ? null : homeK(idx);
    if (msg || !hk) { G = null; w.setSub(esc(ctx.SYMBOL)); w.body.innerHTML = head + `<div class="rp-empty">${msg || (idx.length ? 'No broker session in the chart’s view.' : 'No broker data for this ticker.')}</div>`; wireWin(w); return }
    const c = classes!, inst = new Set(Object.keys(c).filter(k => c[k] === INST)), ret = new Set(Object.keys(c).filter(k => c[k] === RETAIL));
    const p = { ...(inv ? { investors:[inv] } : { investors:['Foreign', 'Domestic'] }), boards:board ? [board] : ['Regular', 'Nego', 'Cash'] };
    const niAll = groupNets(R!, inst, inv, board), nrAll = groupNets(R!, ret, inv, board), fAll = fl34({ ...p, window:20 })!.value;
    if (pick !== null && !idx.includes(pick)) pick = null;
    if (rng && !(idx.includes(rng[0]) && idx.includes(rng[1]))) rng = null;
    const n = idx.length, [h0, h1] = hk;
    w.setSub(`${esc(ctx.SYMBOL)} · ${spanText(idx[h0], idx[h1])} · ${h1 - h0 + 1} ${UNITS}`);
    const narrow = w.body.clientWidth < 780;
    w.body.innerHTML = head + `<div class="ir-win${narrow ? ' narrow' : ''}"><div class="ir-wl"><div class="ir-ro" aria-live="polite"></div>`
      + `<div class="ir-pane own-tip" data-p="1"></div><div class="ir-pane own-tip" data-p="2"></div><div class="ir-pane own-tip" data-p="3"></div>`
      + `<div class="ir-hs" aria-label="Move the chart through its history" title="Drag to move · or scroll sideways, or Shift + drag on the chart"></div></div>`
      + `<div class="ir-side"></div></div><div class="ir-toast" role="status" aria-live="polite" hidden></div>`;
    const key = `${ctx.SYMBOL}|${M.tf}|${ws.p}|${wLast}|${ws.inv}|${ws.board}|${n}|${last}|${idx[h0]}|${idx[h1]}`;
    /* the x axis in positions of the list of sessions; a value axis as a factor of the visible data's fit (home -1..1), so a
       zoom or a move fits the visible days again, and a stretch (C4) keeps its factor: three spans either way */
    const home: DWin = { x0:h0 - 0.5, x1:h1 + 0.5, y0:-1, y1:1 }, F: DWin = { x0:-0.5, x1:n - 0.5, y0:-7, y1:7 };
    const fmts = [price, rpT, (v: number) => pctT(v, 0)];
    const panes = ['1', '2', '3'].map((k, j): Pane => ({ host:w.body.querySelector(`.ir-pane[data-p="${k}"]`) as HTMLElement, z:dateView('ir-w' + k, key, home), F, home, P:{ L:0, R:0, T:0, B:0 },
      X:() => 0, H:0, ax:null, lo:0, hi:1, fmt:fmts[j] }));
    G = { w, idx, ni:idx.map(i => niAll[i]), nr:idx.map(i => nrAll[i]), cl:idx.map(i => ctx.closes[i]), f:idx.map(i => fAll[i]), h0, h1, nets:{ inst, ret, inv, board }, panes, sb:null };
    paintWin(); tables();
    const g = G;
    for (const me of g.panes) {
      dateZoom(me.host, { view:() => ({ z:me.z, F:me.F }), svg:() => me.host.querySelector(':scope > svg'), plot:() => me.P, min:{ x:4 }, reset:'', home:() => me.home,
        atDefault:atHome, toDefault:resetAll,
        paint:() => { for (const q of g.panes) if (q !== me) { q.z.x0 = me.z.x0; q.z.x1 = me.z.x1 } paintWin(); after(); if (wHover) hoverWin(...wHover) },
        hover:(mx, my) => { hoverWin(me, mx, my) }, leave:leaveWin,
        pick:{ start:mx => { selK = kAt(me, mx); dragK = null },
          move:(mx, my) => { dragK = kAt(me, mx); band(); hoverWin(me, mx, my) },
          end:mx => { const k = kAt(me, mx), a = Math.min(selK ?? k, k), b = Math.max(selK ?? k, k); selK = null; dragK = null;
            if (a === b) { const i = g.idx[a]; pick = pick === i ? null : i; rng = null } else { rng = [g.idx[a], g.idx[b]]; pick = null }
            tables(); paintWin(); after() },
          cancel:() => { selK = null; dragK = null; paintWin(); readout() } } });
      me.host.onclick = (e: MouseEvent) => { if ((me.host as any).__noClick) return; const sv = me.host.querySelector(':scope > svg') as SVGSVGElement, r = sv.getBoundingClientRect(), mx = e.clientX - r.left, my = e.clientY - r.top;
        if (mx < me.P.L || mx > me.P.R || my < me.P.T || my > me.P.B) return; const i = g.idx[kAt(me, mx)]; pick = pick === i ? null : i; rng = null; tables(); paintWin(); after() };
    }
    g.sb = dateScrollbar(w.body.querySelector('.ir-hs') as HTMLElement, { view:() => G ? { z:G.panes[0].z, F:G.panes[0].F } : null,
      set:(x0, x1) => { if (!G) return; const [a, b] = clampWin(x0, x1, G.panes[0].F.x0, G.panes[0].F.x1); G.panes.forEach(q => { q.z.x0 = a; q.z.x1 = b }); paintWin(); after() } });
    const ro = w.body.querySelector('.ir-ro') as HTMLElement;
    /* Reset acts on the press, so a redraw of the line between press and release cannot lose the click */
    ro.addEventListener('pointerdown', e => { if (e.button === 0 && (e.target as HTMLElement).closest('.ir-rst')) { e.preventDefault(); resetAll() } });
    ro.addEventListener('keydown', e => { if ((e.key === 'Enter' || e.key === ' ') && (e.target as HTMLElement).closest('.ir-rst')) { e.preventDefault(); resetAll() } });
    after(); wireWin(w);
  }
  const atHome = () => !!G && G.panes.every(q => (['x0', 'x1', 'y0', 'y1'] as const).every(k => Math.abs(q.z[k] - q.home[k]) < 1e-9));
  const after = () => { if (!G) return; G.panes.forEach(q => zoomSync(q.host)); G.sb?.sync(); readout() };
  function resetAll() { if (!G) return; G.panes.forEach(q => Object.assign(q.z, q.home)); pick = null; rng = null; selK = null; dragK = null; tables(); paintWin(); after() }
  const kAt = (q: Pane, mx: number) => Math.max(0, Math.min(G!.idx.length - 1, Math.round(q.z.x0 + 0.5 + (mx - q.P.L) / (q.P.R - q.P.L) * (q.z.x1 - q.z.x0) - 0.5)));
  function paintWin() {
    const g = G!, wb = g.w.body, n = g.idx.length, W = Math.max(280, g.panes[0].host.clientWidth), L = YL, R = W - 8;
    /* the panes fill the window's height (no blank space under the chart): 34 % the close, 40 % the nets, the rest FL34 */
    const ctl = wb.querySelector('.ir-wctl') as HTMLElement, ro = wb.querySelector('.ir-ro') as HTMLElement, hs = wb.querySelector('.ir-hs') as HTMLElement, cs = getComputedStyle(wb);
    const narrow = !!wb.querySelector('.ir-win.narrow');
    const avail = narrow ? 420 : wb.clientHeight - parseFloat(cs.paddingTop) - parseFloat(cs.paddingBottom) - (ctl ? ctl.offsetHeight + 10 : 0) - ro.offsetHeight - hs.offsetHeight - 2;
    const tot = Math.max(330, avail - XB), hh = [Math.round(tot * .34), Math.round(tot * .40)]; hh.push(tot - hh[0] - hh[1] + XB);
    const z0 = g.panes[0].z, k0 = Math.max(0, Math.ceil(z0.x0 - 1e-9)), k1 = Math.min(n - 1, Math.floor(z0.x1 + 1e-9));
    const vis = (a: (number | null)[]) => { const o: number[] = []; for (let k = k0; k <= k1; k++) { const v = a[k]; if (v !== null && Number.isFinite(v)) o.push(v) } return o };
    const cv = vis(g.cl), c0 = cv.length ? Math.min(...cv) : 0, c1 = cv.length ? Math.max(...cv) : 1, cp = (c1 - c0) * .08 || 1;
    const nm = Math.max(1, ...vis(g.ni).map(Math.abs), ...vis(g.nr).map(Math.abs)) * 1.05, fm = Math.max(0.1, ...vis(g.f).map(Math.abs)) * 1.1;
    const fit: [number, number][] = [[(c0 + c1) / 2, (c1 - c0) / 2 + cp], [0, nm], [0, fm]];
    const kv = hovK ?? (pick !== null ? g.idx.indexOf(pick) : -1);
    let off = 0;
    g.panes.forEach((q, j) => {
      const H = hh[j], bottom = j === 2, T = 20, B = bottom ? H - XB : H, z = q.z, sp = z.x1 - z.x0, X = (k: number) => L + (k - z.x0) / sp * (R - L), bw = (R - L) / sp;
      const [cc, half] = fit[j], lo = cc + z.y0 * half, hi = cc + z.y1 * half, Y = (v: number) => T + (1 - (v - lo) / (hi - lo)) * (B - T);
      const id = 'irw' + (j + 1);
      let s = `<defs><clipPath id="${id}"><rect x="${L}" y="${T}" width="${R - L}" height="${B - T}"/></clipPath></defs>`;
      for (const t of winTicks(lo, hi, j === 2 ? 2 : j === 0 ? 3 : 4).out) { const y = Y(t); if (y < T - 1 || y > B + 1) continue;
        s += `<line x1="${L}" x2="${R}" y1="${y.toFixed(1)}" y2="${y.toFixed(1)}" stroke="${t === 0 && j ? AXIS : GRID}"/><text x="${L - 6}" y="${(y + 3.5).toFixed(1)}" text-anchor="end" class="ir-ax" data-ax="yl">${q.fmt(t)}</text>` }
      s += `<line x1="${L}" x2="${L}" y1="0" y2="${B}" stroke="${AXIS}"/><g clip-path="url(#${id})">`;
      const dim = (k: number) => pick !== null && g.idx[k] !== pick ? ' fill-opacity=".4"' : '';
      if (j === 0) { let d = '', pen = false; for (let k = Math.max(0, k0 - 1); k <= Math.min(n - 1, k1 + 1); k++) { const v = g.cl[k]; if (!Number.isFinite(v)) { pen = false; continue } d += `${pen ? 'L' : 'M'}${X(k).toFixed(1)} ${Y(v).toFixed(1)}`; pen = true }
        s += `<path d="${d}" fill="none" stroke="var(--text)" stroke-width="1.3"/>` }
      else if (j === 1) { const y0 = Y(0); for (let k = k0; k <= k1; k++) { const x = X(k) - bw / 2;
        for (const [v, col, o] of [[g.ni[k], INST_C, 0], [g.nr[k], RET_C, bw / 2]] as [number, string, number][]) { const yv = Y(v);
          s += `<rect x="${(x + o + .15).toFixed(2)}" y="${Math.min(y0, yv).toFixed(1)}" width="${Math.max(.6, bw / 2 - .3).toFixed(2)}" height="${Math.max(.6, Math.abs(yv - y0)).toFixed(1)}" fill="${col}" fill-opacity="${pick !== null && g.idx[k] !== pick ? .4 : .9}"/>` } } }
      else { const y0 = Y(0); for (let k = k0; k <= k1; k++) { const v = g.f[k]; if (v === null) continue; const yv = Y(v);
        s += `<rect x="${(X(k) - bw / 2 + .15).toFixed(2)}" y="${Math.min(y0, yv).toFixed(1)}" width="${Math.max(.6, bw - .3).toFixed(2)}" height="${Math.max(.6, Math.abs(yv - y0)).toFixed(1)}" fill="${v >= 0 ? UP : DOWN}"${dim(k)}/>` } }
      s += '</g>';
      /* the clicked day: a dotted line on a yellow band over every pane (the panes touch: no break); the range: a blue band */
      if (pick !== null) { const k = g.idx.indexOf(pick); if (k >= k0 - 1 && k <= k1 + 1) { const x = X(k), wd = Math.max(6, bw);
        s += `<rect x="${(x - wd / 2).toFixed(1)}" y="0" width="${wd.toFixed(1)}" height="${B}" fill="rgba(250,204,21,.3)"/><line x1="${x.toFixed(1)}" x2="${x.toFixed(1)}" y1="0" y2="${B}" stroke="#3f4a7a" stroke-width="1.4" stroke-dasharray="4 3" stroke-dashoffset="${off}"/>` } }
      s += `<g class="ir-band"></g>`;
      if (bottom) { const xs = winTicks(z.x0, z.x1, Math.max(2, Math.floor((R - L) / 110))).out.map(Math.round).filter((k, i, a) => k >= 0 && k < n && a.indexOf(k) === i && X(k) >= L + 34 && X(k) <= R - 34);   // a label is never cut at the plot's ends
        for (const k of xs) s += `<text x="${X(k).toFixed(1)}" y="${H - 5}" text-anchor="middle" class="ir-ax" data-ax="x">${endDay(g.idx[k])}</text>` }
      s += `<text class="ir-pt" x="${L}" y="13"></text>`;
      q.host.querySelector(':scope > svg')?.remove();
      q.host.insertAdjacentHTML('afterbegin', `<svg width="${W}" height="${H}" role="img" aria-label="${['The close', 'The daily institutional and retail nets', `The institutional vs retail net over 20 ${UNITS}`][j]}">${s}</svg>`);
      Object.assign(q, { P:{ L, R, T, B }, X, H, lo, hi, ax:axHover(q.host.querySelector(':scope > svg') as SVGSVGElement, [L, R]) });
      off += H;
    });
    titles(kv >= 0 ? kv : k1); band();
  }
  /* each pane's title with the figures of position k (hovered, clicked, else the last in view) */
  function titles(k: number) {
    const g = G; if (!g || k < 0) return;
    const sg = (v: number, t: string) => `<tspan class="ir-pv ${cls(v)}">${t}</tspan>`, fv = g.f[k];
    const t = [`Close <tspan class="ir-pv">${price(g.cl[k])}</tspan>`,
      `<tspan fill="${INST_C}">■</tspan> Institutional net ${sg(g.ni[k], rp(g.ni[k]))}<tspan dx="14" fill="${RET_C}">■</tspan> Retail net ${sg(g.nr[k], rp(g.nr[k]))}`,
      `Inst vs Retail net, 20${U} ${fv === null ? '<tspan class="ir-pv">—</tspan>' : `${sg(fv, pctText(fv))}<tspan dx="6">${lead(fv, false)}</tspan>`}`];
    g.panes.forEach((q, j) => { const el = q.host.querySelector(':scope > svg .ir-pt'); if (el) el.innerHTML = t[j] });
  }
  /* the range being dragged (live) or the picked one, as a blue band with its edges through every pane */
  function band() {
    const g = G; if (!g) return;
    const live = selK !== null && dragK !== null, kk = live ? [Math.min(selK!, dragK!), Math.max(selK!, dragK!)] : rng ? [g.idx.indexOf(rng[0]), g.idx.indexOf(rng[1])] : null;
    for (const q of g.panes) { const el = q.host.querySelector(':scope > svg .ir-band'); if (!el) continue;
      if (!kk || kk[0] < 0) { el.innerHTML = ''; continue }
      const bw = (q.P.R - q.P.L) / (q.z.x1 - q.z.x0), x0 = Math.max(q.P.L, q.X(kk[0]) - bw / 2), x1 = Math.min(q.P.R, q.X(kk[1]) + bw / 2);
      el.innerHTML = x1 <= x0 ? '' : `<rect x="${x0.toFixed(1)}" y="0" width="${(x1 - x0).toFixed(1)}" height="${q.P.B}" fill="rgba(0,112,243,${live ? .1 : .12})"/><line x1="${x0.toFixed(1)}" x2="${x0.toFixed(1)}" y1="0" y2="${q.P.B}" stroke="rgba(0,112,243,.6)"/><line x1="${x1.toFixed(1)}" x2="${x1.toFixed(1)}" y1="0" y2="${q.P.B}" stroke="rgba(0,112,243,.6)"/>` }
    if (live) readout();
  }
  function hoverWin(me: Pane, mx: number, my: number) {
    const g = G; if (!g) return; wHover = [me, mx, my];
    const k = kAt(me, mx), i = g.idx[k], changed = k !== hovK; hovK = k;
    for (const q of g.panes) {
      /* the hover line over each pane's whole height: no break between the panes (the user 2026-12-10, "jangan ada gap") */
      const cx = q.X(k), lines: [number, number, number, number][] = [[cx, 0, cx, q.P.B]], chips: Chip[] = [];
      if (q === me) { const yy = Math.max(q.P.T, Math.min(q.P.B, my)); lines.push([q.P.L, yy, q.P.R, yy]); chips.push({ ax:'yl', x:q.P.L - 6, y:yy + 3.5, a:'end', t:q.fmt(q.lo + (1 - (yy - q.P.T) / (q.P.B - q.P.T)) * (q.hi - q.lo)) }) }
      if (q === g.panes[2]) chips.push({ ax:'x', x:cx, y:q.H - 5, a:'middle', t:endDay(i) });
      q.ax?.show({ lines, chips });
    }
    if (changed) { titles(k); readout() }
  }
  function leaveWin() {
    const g = G; if (!g || selK !== null) return; wHover = null; hovK = null; g.panes.forEach(q => q.ax?.hide());
    const k1 = Math.min(g.idx.length - 1, Math.floor(g.panes[0].z.x1 + 1e-9)), kv = pick !== null ? g.idx.indexOf(pick) : -1; titles(kv >= 0 ? kv : k1); readout();
  }
  /* the line above the panes: the hovered day, the range being dragged, the clicked day or range, with what to do; Reset */
  function readout() {
    const g = G; if (!g) return; const ro = g.w.body.querySelector('.ir-ro') as HTMLElement | null; if (!ro) return;
    const S = '<span class="ir-sep">|</span>', dirty = !atHome() || pick !== null || rng !== null;
    const rst = dirty ? `<button type="button" class="ir-rst" title="Back to the ${perName()} period: clears the selected day or range and the zoom">${RESET}Reset</button>` : '';
    const say = (a: string, b: string) => { ro.innerHTML = `${a}${S}<span class="ir-hint">${b}</span>${rst}` };
    if (selK !== null && dragK !== null) { const a = Math.min(selK, dragK), b = Math.max(selK, dragK);
      return say(`<span class="ir-rg">${spanText(g.idx[a], g.idx[b])} · ${b - a + 1} ${UNITS}</span>`, 'Release to see their total · Esc cancels') }
    if (hovK !== null) return say(`<b>${endDay(g.idx[hovK])}</b>`, 'Click: this day · Drag: a range · Shift+drag: move');
    if (rng) { const a = g.idx.indexOf(rng[0]), b = g.idx.indexOf(rng[1]); return say(`<span class="ir-rg">${spanText(rng[0], rng[1])} · ${b - a + 1} ${UNITS}</span>`, 'The broker tables show this range') }
    if (pick !== null) return say(`<b>${endDay(pick)}</b>`, 'The broker tables show this day');
    const k1 = Math.min(g.idx.length - 1, Math.floor(g.panes[0].z.x1 + 1e-9));
    say(`<b>${endDay(g.idx[k1])}</b>`, 'Click: day · Drag: range · Shift+drag: move · Wheel: zoom · Drag an axis: stretch');
  }
  /* the broker tables: the period, the clicked day or the picked range; sorted by their headers (T9, multiple) */
  function tables() {
    const g = G!, wb = g.w.body, side = wb.querySelector('.ir-side') as HTMLElement, R = ctx.flowRows!;
    const [a, b] = pick !== null ? [pick, pick] : rng ? rng : [g.idx[g.h0], g.idx[g.h1]];
    const nets = brokerNets(R, a, b, g.nets.inv, g.nets.board), ks = SORT.length ? SORT : BASE, inInv = ctx.brokerShared?.invSel || new Set<string>();
    const th = (k: string, tip = '') => { const mk = sortMark(ks, k), on = !!mk;
      return `<th class="ir-sort${on ? ' on' : ''}" data-s="${k}" tabindex="0" aria-sort="${on ? (mk.includes('▲') ? 'ascending' : 'descending') : 'none'}"${tip ? ` title="${tip}"` : ''}><span class="ir-lb">${LABEL[k]}</span><span class="ir-ar">${mk}</span></th>` };
    const group = (set: Set<string>, col: string, title: string, gk: string) => {
      const src = [...nets].filter(([k, v]) => set.has(k) && v !== 0), tot = src.reduce((t, r) => t + Math.abs(r[1]), 0) || 1, sum = src.reduce((t, r) => t + r[1], 0);
      const rows = sortRows(src.map(([k, v]) => ({ b:k, net:v, sh:Math.abs(v) / tot })), ks);
      const body = rows.length ? rows.map(r => { const nm = names[r.b]?.name || '', has = inInv.has(r.b);
        return `<tr data-b="${esc(r.b)}" tabindex="0" role="button" title="Add ${esc(r.b)} to Broker inventory"><td class="ir-bc" title="${esc(r.b)}${nm ? ` · ${esc(nm)}` : ''}"><b>${esc(r.b)}</b>${nm ? `<span class="ir-bn">${esc(nm)}</span>` : ''}</td>`
          + `<td class="${cls(r.net)}">${rp(r.net)}</td><td>${(100 * r.sh).toFixed(0)}%</td><td class="ir-add"><button type="button" class="ir-addb${has ? ' in' : ''}" tabindex="-1" aria-label="${has ? `${esc(r.b)} is in Broker inventory` : `Add ${esc(r.b)} to Broker inventory`}" title="${has ? `${esc(r.b)} is in Broker inventory` : `Add ${esc(r.b)} to Broker inventory`}">${has ? CHECK : PLUS}</button></td></tr>` }).join('')
        : '<tr><td colspan="4" class="ir-none">No trade by these brokers</td></tr>';
      return `<div class="ir-grp" data-g="${gk}"><div class="ir-gh"><span><i class="ir-dot" style="background:${col}"></i><span class="ir-gn">${title}</span> <span class="ir-gc" title="${src.length} brokers">· ${src.length}</span></span><b class="${cls(sum)}">${rp(sum)}</b></div>`
        + `<div class="ir-tscroll" tabindex="0" aria-label="${title} brokers, scroll for more"><table class="ir-t"><thead><tr>${th('b')}${th('net')}${th('sh', 'Share of the group’s total |net|')}<th class="ir-addh" data-action aria-label="Add to Broker inventory"></th></tr></thead><tbody>${body}</tbody></table></div></div>` };
    const ttl = pick !== null ? `Brokers · ${endDay(pick)}` : rng ? `${spanText(rng[0], rng[1])} · ${g.idx.indexOf(rng[1]) - g.idx.indexOf(rng[0]) + 1} ${UNITS}` : `Brokers · ${ws.p === 'view' ? 'chart view' : wLast + U}`;
    const note = sortNote(SORT, k => LABEL[k]);
    side.innerHTML = `<div class="ir-sh"><b class="ir-st">${ttl}</b>${pick !== null || rng ? `<button type="button" class="ir-back">Back to ${perName()}</button>` : ''}</div>`
      + `<div class="ir-help">+ adds a broker to Broker inventory · a header click sorts</div>${note ? `<div class="ir-snote">${note} · <button type="button" class="ir-clr">Clear sort</button></div>` : ''}`
      + group(g.nets.inst, INST_C, INST, 'inst') + group(g.nets.ret, RET_C, RETAIL, 'ret');
    fitSide();
  }
  let toastT = 0;
  const toast = (m: string) => { const el = G?.w.body.querySelector('.ir-toast') as HTMLElement | null; if (!el) return; el.textContent = m; el.hidden = false; clearTimeout(toastT); toastT = window.setTimeout(() => { el.hidden = true }, 1800) };
  const addBroker = (b: string) => { const had = ctx.brokerShared?.invSel.has(b); ctx.brokerShared?.pick(b); toast(had ? `${b} is already in Broker inventory` : `${b} added to Broker inventory`) };
  /* UI_TABLES_LAYOUT.md T1: one column grid for both tables; the median row shows one gap between every two neighbouring
     columns, 40 px, wider only where a row's texts (a header with its widest mark " ▼3" included) would come closer than
     12 px; the broker column counts its code and name up to 170 px, a longer name ends in … */
  const rangeW = (el: Element) => { const r = document.createRange(); r.selectNodeContents(el); return r.getBoundingClientRect().width };
  const med = (a: number[]) => { const s = [...a].sort((x, y) => x - y); return s.length ? s[Math.floor(s.length / 2)] : 0 };
  function fitCols() {
    const g = G!, wb = g.w.body, tbls = [...wb.querySelectorAll('.ir-side .ir-t')] as HTMLTableElement[]; if (!tbls.length) return;
    tbls.forEach(tb => { tb.querySelector(':scope > colgroup')?.remove(); tb.style.width = 'auto'; tb.style.tableLayout = 'auto' });
    const rows = tbls.flatMap(tb => [...tb.tBodies[0].rows].filter(r => r.cells.length === 4));
    const CAP = 170, tW = (r: HTMLTableRowElement, c: number) => c ? rangeW(r.cells[c]) : Math.min(CAP, rangeW(r.cells[0]));
    const head = tbls[0].tHead!.rows[0], mk = (() => { const s = document.createElement('span'); s.className = 'ir-ar'; s.textContent = ' ▼3'; head.cells[1].appendChild(s); const w = rangeW(s); s.remove(); return w })();
    const hw = [0, 1, 2].map(c => rangeW(head.cells[c].querySelector('.ir-lb')!) + mk);
    const all = [hw, ...rows.map(r => [0, 1, 2].map(c => tW(r, c)))], Mw = [0, 1, 2].map(c => rows.length ? med(rows.map(r => tW(r, c))) : hw[c]);
    const PAD = 10, END = 12, SEP = 12, ADD = 30, sc = tbls[0].parentElement as HTMLElement;
    let Gp = Math.max(40, ...all.map(w => w[2] - Mw[2] + SEP), hw[0] - Mw[0] + hw[1] - Mw[1] + SEP);
    const ghW = Math.max(...[...wb.querySelectorAll('.ir-gh')].map(e => [...e.children].reduce((s, k) => s + k.getBoundingClientRect().width, 0) + 12));
    const tw0 = PAD + Mw[0] + Mw[1] + Mw[2] + END + ADD + (sc.offsetWidth - sc.clientWidth);
    if (tw0 + 2 * Gp < ghW) Gp = (ghW - tw0) / 2;
    const R1 = PAD + Mw[0] + Gp + Mw[1], R2 = R1 + Gp + Mw[2], X1 = Math.max(...all.map(w => w[1])), b0 = R1 - X1 - SEP, W = R2 + END + ADD;
    /* a name longer than its column ends in …; the name's box is what shows, so the gaps are measured on what is seen */
    tbls.forEach(tb => tb.querySelectorAll('.ir-bn').forEach(e => { (e as HTMLElement).style.maxWidth = Math.max(0, b0 - PAD - 30).toFixed(1) + 'px' }));
    tbls.forEach(tb => { const cg = document.createElement('colgroup'); cg.innerHTML = [b0, R1 - b0, R2 + END - R1, ADD].map(w => `<col style="width:${w.toFixed(2)}px">`).join('');
      tb.prepend(cg); tb.style.tableLayout = 'fixed'; tb.style.width = W.toFixed(2) + 'px';
      [...tb.querySelectorAll('tr')].forEach(r => { const c = (r as HTMLTableRowElement).cells[2]; if (c && (r as HTMLTableRowElement).cells.length === 4) c.style.paddingRight = END + 'px' }) });
    (wb.querySelector('.ir-win') as HTMLElement).style.setProperty('--ir-side', Math.ceil(W + (sc.offsetWidth - sc.clientWidth) + 2) + 'px');
  }
  /* the broker column as tall as the chart column beside it, the two lists sharing it in whole rows; stacked, five rows each */
  let fitting = false;
  function fitSide() {
    const g = G!, wb = g.w.body, side = wb.querySelector('.ir-side') as HTMLElement, wl = wb.querySelector('.ir-wl') as HTMLElement, narrow = !!wb.querySelector('.ir-win.narrow');
    const lists = [...side.querySelectorAll('.ir-tscroll')] as HTMLElement[];
    const w0 = (wb.querySelector('.ir-win') as HTMLElement).style.getPropertyValue('--ir-side');
    fitCols();
    side.classList.toggle('ir-fit', !narrow);
    /* the side column's width changed: the chart column did too, so the panes are drawn again at their new width */
    if (!fitting && (wb.querySelector('.ir-win') as HTMLElement).style.getPropertyValue('--ir-side') !== w0) { fitting = true; paintWin(); after(); fitting = false }
    if (narrow) { side.style.height = ''; lists.forEach(sc => capList(sc, 5)); return }
    side.style.height = wl.offsetHeight + 'px';
    const fixed = [...side.children].filter(c => !c.classList.contains('ir-grp')).reduce((t, c) => t + (c as HTMLElement).offsetHeight, 0)
      + [...side.querySelectorAll('.ir-grp .ir-gh')].reduce((t, c) => t + (c as HTMLElement).offsetHeight, 0) + 10;
    let avail = wl.offsetHeight - fixed; shareLists(lists, avail);
    /* the estimate of the titles and margins is checked against the rendered column: whatever overflows comes off the lists */
    const over = side.scrollHeight - side.clientHeight; if (over > 0.5) { avail -= over; shareLists(lists, avail) }
  }
  function wireWin(w: Win) {
    const redraw = (el: Element | null) => { const f = el && document.activeElement === el ? focusSel(el) : null; drawWin(w); refocus(w.body, f) };
    w.body.querySelectorAll('.ir-wctl button[data-k=p]').forEach((b: any) => b.onclick = () => { ws.p = wLast = b.dataset.v; store.set('ml.ir.win.p', ws.p); pick = null; rng = null; redraw(b) });
    const tog = w.body.querySelector('.ir-wctl .ir-tog') as HTMLButtonElement | null;
    if (tog) tog.onclick = () => { ws.p = ws.p === 'view' ? wLast : 'view'; store.set('ml.ir.win.p', ws.p); pick = null; rng = null; drawWin(w); (w.body.querySelector('.ir-wctl .ir-tog') as HTMLElement | null)?.focus() };
    w.body.querySelectorAll('.ir-wctl select[data-k]').forEach((s: any) => s.onchange = () => { (ws as any)[s.dataset.k] = s.value; store.set('ml.ir.win.' + s.dataset.k, s.value); redraw(s) });
    const side = w.body.querySelector('.ir-side') as HTMLElement | null; if (!side) return;
    const sortBy = (k: string) => { const from = SORT.length ? SORT : BASE.some(x => x.k === k) ? BASE : []; SORT = sortClick(from, k, k === 'b'); tables();
      (side.querySelector(`.ir-grp[data-g="inst"] th[data-s="${k}"]`) as HTMLElement | null)?.focus({ preventScroll:true }) };
    side.onclick = e => { const t = e.target as HTMLElement, th = t.closest('th[data-s]') as HTMLElement | null;
      if (th) { sortBy(th.dataset.s!); return }
      if (t.closest('.ir-clr')) { SORT = []; tables(); return }
      if (t.closest('.ir-back')) { resetAll(); return }
      const tr = t.closest('tr[data-b]') as HTMLElement | null; if (tr) addBroker(tr.dataset.b!) };
    side.onkeydown = e => { if (e.key !== 'Enter' && e.key !== ' ') return; const t = e.target as HTMLElement;
      if (t.matches('th[data-s]')) { e.preventDefault(); sortBy(t.dataset.s!) } else if (t.matches('tr[data-b]')) { e.preventDefault(); addBroker(t.dataset.b!) } };
  }
  const openWindow = () => {
    if (isWinOpen('ir')) { getWin('ir')!.front(); return }
    const rpx = $('brokerPanel').getBoundingClientRect(), ww = Math.min(1040, innerWidth - 32), wh = Math.min(620, innerHeight - 96);
    const w = openWin({ id:'ir', title:'Institutional vs Retail', w:ww, h:wh, x:Math.max(16, (rpx.left > 400 ? rpx.left : innerWidth) - ww - 24), y:72, minW:640, minH:400,
      onClose:() => { win = null; G = null; store.set('ml.ir.win.open', '0') }, onResize:() => { if (rz) return; rz = requestAnimationFrame(() => { rz = 0; if (win) drawWin(win) }) } });
    w.el.classList.add('ir-fw');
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
  const drawSeen = seenOnly(body, () => { if (life === lifeId()) drawSection() });     // the section only while it shows (UD601 step 4)
  const drawAll = () => drawOnce('Institutional vs Retail', () => { drawSeen(); if (win) drawWin(win) });
  const follow = viewFollower(() => { if (life !== lifeId()) return; drawSeen(); if (win && ws.p === 'view') drawWin(win) }, { quiet:150 });
  followPointer(follow);
  ctx.chart.timeScale().subscribeVisibleLogicalRangeChange(() => follow.moved());
  /* the crosshair's session, whoever leads it (the chart, the Flow chart, Broker inventory, an asset pane): this panel's line
     and date chip on the same candle, as Broker inventory does; not while the pointer is on this panel (its own hover leads) */
  ctx.onCross(i => { if (life === lifeId() && !S.hv) showSec(i) });
  ctx.brokerShared?.listen(() => { if (life === lifeId()) drawAll() });
  drawAll();
  if (store.get('ml.ir.win.open') === '1') openWindow();
}
