/* EXEC-FEATURE-ADD-17DEC FA6 (the user 2026-12-17, after sixteen mockup rounds: "Finalize the HTML"; the design is
   verification/broker_inventory_window/EDGE_mockup_broker_inventory_window_final.html, its README the reading guide): the
   Broker inventory window of the Terminal, opened from the right panel's Broker inventory (app/popout.ts).

   - The lines: chips, each a broker on a side (Both, F or D, UD410) with its × (red) and its Both/F/D ▾ list; "+ Add" (a
     broker with its investor type), "+ EDGE pick ▾" (UD417: the Broker Inventory rule, 3 buyers + 2 sellers, then the next
     buyer and seller each click, marked A; EDGE algo Followers and Absorbers, three members each, on Both (UD428 B),
     tagged; lab only) and "Pick period" (Alt+B) beside them. The investor menu of the old window is gone (the user: "Ini
     seharusnya mengeliminate menu drop down all investor").
   - The chart: two panes of one chart (UD415 O1), the daily close as an area without grid lines above (UD416 C), the lines'
     net below, equal heights by default; the border between them and the border above the table drag as rows (C19); the
     axes on the right, a "0" on the left of the zero line; titles as grey badges; the grid's top lines the same distance under
     both titles (nice domains); each line ends in a badge (C20, B4: Domestic a lighter shade, dashed) with a short leader,
     in the room the default view keeps after the last session (about 4 %, wide enough for the badges), and the view can be
     moved right until the last 10 sessions are left (mockup v7, v9).
   - CHART_INTERACTIONS.md through shared/chart-zoom.ts: the wheel zooms at the pointer in a glide (C2, C15), a drag moves
     (C3), a drag on a value axis stretches it and a double-click gives it back (C4, C5), Reset zoom gives every axis back;
     the crosshair with its chips on both panes (C1, C7) and a tooltip that can be switched off; the main chart's crosshair
     follows and leads (C8).
   - Alt+B (or Pick period) then a drag picks a period: the view stays as it was (EXEC-REFINE-23DEC D4, UD515 B: "tidak perlu
     hasil yang di alt B di zoom in"; it was moved to the pick before), the lines are drawn
     inside it only, from exactly 0 to its last session, and the table and Corr. follow it (mockup v11, v13, v14). Esc:
     a pick being made, then an open list, then the picked period, then the highlight (mockup v12).
   - The table: Net accum | Net dist side by side (stacked under 900 px), each row a line in the group its own net puts it in,
     sortable by several keys (T9), a red × beside the name, a click locks the highlight (RF11, T5 `tr.on`).
   - PAGE_PERFORMANCE.md rule 3: a hover or a highlight changes classes and the crosshair only; a view change draws the two
     svgs; the table is made again once the view rests and only when its range, lines or order changed. */
import type { BrokerShared, Ctx } from './context';
import type { Win } from '../ui/floatwin';
import { A_MARK } from './autoMark';
import { nfCompact, spin, tickCompact } from './context';
import { dateFormat, numberFormat } from '../data/intlCache';
import { axHover, atRest, dateZoom, viewMoving, winTicks, zoomSync, type AxLayer, type Chip, type DWin, type Plot } from '../../../shared/chart-zoom';
import { orderRows, sortClick, sortNote, type SortKey } from '../../../shared/table-sort';
import { equalGaps, textW as cellW } from '../../../shared/table-fit';
import { floatAt } from '../ui/floatPlace';
import { download } from '../data/worker';
import { pickDays, pickInventory } from '../data/invPick';
import { joinParts, pickAt, type AlgoData, type AlgoPart } from './algo/model';
import { BROKER_COLORS, brokerColor } from '../data/brokerColors';
import { lineLocked, lockClear, lockKeep, lockKeys, lockToggle, nearestLine, onLock, setEscHook } from './invSpot';
import { SIDE_WORD, badgeInk, cleanLines, dailyCloses, escStep, keyCode, lightShade, lineData, lineKey, lineTag, fitLabels, nextMembers, nextRulePicks, niceDomain,
  candleGroup, rangeRow, homeSpan, joinLine, sessionCandles, sessionPrices, stackLabels, stretch, valueAt, weekdaysAfter, type Line, type LineData, type RangeRow, type SessionPrices, type Side } from '../data/invWindow';
import '../styles/invWindow.css';

/** the window's choices, kept with the other windows' (ml.winst.inv) */
/* EXEC-REFINE-23DEC D22 (UD526, the user 2026-12-23): `px` how the price is drawn (Candle first, then the last choice); `ch` the
   chart's height: 0 (the default) the room the table leaves in a window that fills the Terminal, a number the height the user
   dragged it to (`chv` 2: a height kept from the smaller window before is not carried) */
export interface InvState { board: string; unit: 'lot' | 'value'; view: 'cum' | 'day'; px: 'line' | 'candle'; tip: boolean; ps: number; ch: number; chv: 2; open: boolean;
  sort: SortKey[]; lines: Line[]; sym: string }
export const INV_STATE0 = (): InvState => ({ board:'Regular', unit:'lot', view:'cum', px:'candle', tip:true, ps:0.5, ch:0, chv:2, open:true, sort:[{ k:'end', dir:-1 }], lines:[], sym:'' });
/** a stored state read back: every field checked, a wrong one its default */
export function invState(x: any): InvState {
  const d = INV_STATE0(), o = x && typeof x === 'object' ? x : {};
  return { board:BOARDS.some(([v]) => v === o.board) ? o.board : d.board, unit:o.unit === 'value' ? 'value' : 'lot',
    view:o.view === 'day' ? 'day' : 'cum', px:o.px === 'line' ? 'line' : 'candle', tip:o.tip !== false, ps:Number.isFinite(o.ps) ? Math.max(0.15, Math.min(0.6, o.ps)) : d.ps,
    ch:o.chv === 2 && o.ch > 0 && Number.isFinite(o.ch) ? Math.max(220, o.ch) : 0, chv:2, open:o.open !== false,
    sort:Array.isArray(o.sort) ? o.sort.filter((k: any) => k && COLS.some(c => c[0] === k.k) && (k.dir === 1 || k.dir === -1)).slice(0, 3) : d.sort,
    lines:cleanLines(o.lines), sym:typeof o.sym === 'string' ? o.sym : '' };
}

/** the board choice as the final mockup offers it (UD452 a, the user 2026-12-18: "Fix all a-d mockup"): Regular first, then
    all boards; a stored Nego or Cash reads back as Regular */
const BOARDS: [string, string][] = [['Regular', 'Regular'], ['All', 'All boards']];
const COLS: [string, string, string][] = [['b', 'Broker', 'The line: the broker, and F or D for its foreign or domestic clients'],
  ['end', 'Net', 'The line at the last session: the net added up from the first session'], ['hi', 'High', 'The highest the line reached'],
  ['lo', 'Low', 'The lowest the line reached'], ['ab', 'Avg buy', 'Buy value ÷ (buy lots × 100) over the sessions'],
  ['vs', 'vs close', 'The last close against the average buy price'], ['days', 'Buy days', 'The sessions with a net buy, in %'],
  ['cr', 'Corr.', "The line's daily net against the day's price change (−1 to +1)"]];
const XB = 20, GAP = 18, TH = 26, LEFT = 20, AXW = 60, MIN_TABLE = 84, CH0 = 380;
const EDGE_ITEMS: ['inv' | 'fol' | 'abs', string, string][] = [
  ['inv', 'Broker Inventory rule', 'Adds the next buyer most in step with the price and the next largest seller (3 + 2 becomes 4 + 3)'],
  ['fol', 'EDGE algo · Followers', 'Three members whose buying moves with the price, each added as Both'],
  ['abs', 'EDGE algo · Absorbers', 'Three members who buy into falls, each added as Both']];
const esc = (s: string) => s.replace(/[&<>"']/g, c => '&#' + c.charCodeAt(0) + ';');
const cmp = (v: number) => { const a = Math.abs(v), t = nfCompact.format(a); return t === '0' ? '0' : (v < 0 ? '−' : '+') + t };
const price = (v: number) => Number.isFinite(v) ? numberFormat('en-US', { maximumFractionDigits:v < 100 ? 2 : 0 }).format(v) : '—';
const signed = (v: number, d: number, u = '') => Number.isFinite(v) ? `${v > 0 ? '+' : v < 0 ? '−' : ''}${Math.abs(v).toFixed(d)}${u}` : '—';
const tone = (v: number) => v > 0 ? 'up' : v < 0 ? 'down' : '';
const day = (d: string | undefined) => { const t = new Date((d || '') + 'T00:00:00Z'); return Number.isFinite(t.getTime()) ? dateFormat('en-GB', { day:'2-digit', month:'short', year:'2-digit', timeZone:'UTC' }).format(t).replace('Sept', 'Sep') : '' };
/* a label's width as Inter draws it (L7: a badge grows to hold its text), measured once per text */
const TW = new Map<string, number>(); let tctx: CanvasRenderingContext2D | null = null, textStamp = 0;
if (typeof document !== 'undefined') (document as any).fonts?.ready?.then(() => { TW.clear(); textStamp++ });     // a width measured before Inter came is measured again
const textW = (t: string, font: string) => { const k = font + '|' + t; let w = TW.get(k); if (w === undefined) { tctx ||= document.createElement('canvas').getContext('2d'); if (tctx) { tctx.font = font; w = tctx.measureText(t).width } else w = t.length * 6.4; TW.set(k, w) } return w };
const F_BADGE = '600 10.5px Inter, sans-serif', F_TAG = '500 9.5px Inter, sans-serif';

export interface InvWindow { join(b: string): void; render(): void; cross(day: string | null): void; destroy(): void }
export function mountInvWindow(o: { ctx: Ctx; S: BrokerShared; w: Win; st: InvState; keep(): void; IDX: boolean; tf: string; inFront(): boolean }): InvWindow {
  const { ctx, S, w, st } = o, M = ctx.M, B = () => M.broker, IDX = o.IDX;
  if (IDX) st.unit = 'value';
  const body = w.body;
  body.innerHTML = `<div class="iw">
    <div class="iw-chips" role="toolbar" aria-label="Lines"></div>
    <div class="iw-ctl"><select class="rp-sel iw-sel" data-k="board" aria-label="Board">${BOARDS.map(([v, t]) => `<option value="${v}">${t}</option>`).join('')}</select>
      ${IDX ? '' : `<div class="seg" role="group" aria-label="Unit">${[['lot', 'Lot'], ['value', 'Value']].map(([v, t]) => `<button type="button" data-k="unit" data-v="${v}">${t}</button>`).join('')}</div>`}
      <div class="seg" role="group" aria-label="Cumulative or daily">${[['cum', 'Cumulative'], ['day', 'Daily']].map(([v, t]) => `<button type="button" data-k="view" data-v="${v}">${t}</button>`).join('')}</div>
      <div class="seg" role="group" aria-label="Price as a line or candles">${[['line', 'Line'], ['candle', 'Candle']].map(([v, t]) => `<button type="button" data-k="px" data-v="${v}">${t}</button>`).join('')}</div>
      <button type="button" class="ldb-sw iw-tipsw" role="switch" title="Show or hide the tooltip"><span class="ldb-sw-t" aria-hidden="true"><i></i></span>Tooltip</button></div>
    <div class="iw-chart"><div class="iw-pane own-tip" data-p="1"></div><div class="iw-pane own-tip" data-p="2"></div>
      <div class="iw-split" role="separator" aria-orientation="horizontal" aria-label="Border between the close and the lines" title="Drag: more room for the close or the lines · double-click: equal again"></div>
      <span class="iw-z0" aria-hidden="true" hidden>0</span><div class="iw-tip" hidden></div><button type="button" class="iw-clear" hidden>Clear pick</button></div>
    <div class="iw-znote"></div>
    <div class="iw-chrs" role="separator" aria-orientation="horizontal" aria-label="Border between the chart and the table" title="Drag: more chart, less table (or the reverse) · double-click: back"></div>
    <div class="iw-thead"><b class="iw-tt">Brokers table</b><span class="iw-scope"></span><span class="iw-grow"></span>
      <button type="button" class="iw-tog" aria-expanded="true" title="Hide or show the brokers table"><span class="iw-chev" aria-hidden="true">▾</span><span class="iw-togt">Hide table</span></button><span class="iw-sort"></span></div>
    <div class="iw-tbl"><div class="iw-tg2"></div><p class="iw-foot"></p></div></div>`;
  const $ = <T extends HTMLElement = HTMLElement>(s: string) => body.querySelector(s) as T;
  const iw = $('.iw'), chipsEl = $('.iw-chips'), chart = $('.iw-chart'), hosts = [...chart.querySelectorAll(':scope > .iw-pane')] as HTMLElement[];
  const split = $('.iw-split'), tip = $('.iw-tip'), zero = $('.iw-z0'), clearBtn = $<HTMLButtonElement>('.iw-clear'), znote = $('.iw-znote'), chrs = $('.iw-chrs');
  const tbl = $('.iw-tbl'), tg2 = $('.iw-tg2'), foot = $('.iw-foot'), scopeEl = $('.iw-scope'), sortEl = $('.iw-sort'), tog = $<HTMLButtonElement>('.iw-tog');

  /* ---------------------------------------------------------------- state --------------------------------------------- */
  const R: { z: DWin[] | null; mode: 'pan' | 'zoom'; pick: [number, number] | null; picking: boolean; dragPick: [number, number] | null;
    hov: string | null; geo: Geo[]; tKey: string; fitKey: string; roomKey: string; rows: Map<string, RangeRow>; algo: AlgoData | null; algoErr: string; ci: number; pop: HTMLElement | null;
    hovering: boolean; hv: [number, number, number] | null; home: boolean; leftOut: number; h1: number; group: number } =
    { z:null, mode:'zoom', pick:null, picking:false, dragPick:null, hov:null, geo:[], tKey:'', fitKey:'', roomKey:'', rows:new Map(), algo:null, algoErr:'', ci:-1, pop:null,
      hovering:false, hv:null, home:true, leftOut:0, h1:0, group:1 };
  interface Geo { P: Plot; W: number; H: number; lo: number; hi: number; X(i: number): number; Y(v: number): number; ax: AxLayer | null; fmt(v: number): string; svg: SVGSVGElement | null; ticks(n: number): number[] }
  let data: { key: string; LD: LineData[] } = { key:'', LD:[] }, prices: SessionPrices & { dates: string[] | null; src: unknown } = { dates:null, src:null, close:new Float64Array(0), ret:new Float64Array(0), first:-1, bars:null };
  let future: string[] = [], dead = false;
  const N = () => B().dates.length;
  const colourOf = (l: Line) => brokerColor(l.b);
  const shadeOf = (() => { const memo = new Map<string, string>(); return (l: Line) => { const c = colourOf(l), others = [...new Set(st.lines.map(colourOf))], k = c + '|' + others.join(); let s = memo.get(k); if (!s) { s = lightShade(c, others); memo.set(k, s) } return s } })();
  const stroke = (l: Line) => l.s === 'D' ? shadeOf(l) : colourOf(l);
  const save = () => o.keep();

  /* the lines start from the panel's list (its brokers on Both, those its rule added marked A) on a first open or another
     ticker; a broker picked anywhere later joins as Both (the old window's rule: "a broker clicked in any window or panel
     joins it") */
  let panelSeen = new Set<string>(S.invSel), seeded = false;
  const seed = () => { seeded = true; if (st.sym === B().label && st.lines.length) return;
    st.sym = B().label; st.lines = [...S.invSel].map(b => ({ b, s:'B' as Side, ...(S.isAuto(b) ? { a:'A' as const } : {}) })); panelSeen = new Set(S.invSel); save() };

  /* ---------------------------------------------------------------- data --------------------------------------------- */
  const ensureData = () => {
    const n = N(), key = `${n}|${B().label}|${st.lines.map(lineKey).join(',')}|${st.board}|${st.unit}`;
    if (data.key !== key) data = { key, LD:lineData(B().rows, n, st.lines, st.board, st.unit, !IDX) };
    const src = dailyCloses(M as any, ctx);
    if (prices.dates !== B().dates || prices.src !== src) { const p = sessionPrices(B().dates, src); prices = { dates:B().dates, src, ...p } }
    if (future.length < n + 10) future = weekdaysAfter(B().dates[n - 1] || '2000-01-03', n + 10);
    BROKER_COLORS.hold('invwin', st.lines.map(l => l.b));
  };
  const dateOf = (i: number) => { const n = N(); return i < n ? B().dates[Math.max(0, i)] : future[i - n] || '' };

  /* ---------------------------------------------------------------- the view ----------------------------------------- */
  /** the widest end badge (C20 text, its tag), for the default view's right room */
  const badgeW = (l: Line) => 10 + textW(lineKey(l), F_BADGE) + (lineTag(l) ? 6 + textW(lineTag(l), F_TAG) : 0);
  let pw = 0;                            // the plot's width as drawn last (read once per drawing, never during a hover)
  const plotW = () => Math.max(200, pw || chart.clientWidth - LEFT - AXW);
  /* the panes start LEFT px into the chart (their plot at their own left edge): the "0" of the lines' pane stands in that
     margin, outside them, so no pixel left of a plot is a value-axis zone of the module (its 'y'): the value axis is the
     right one alone ('r'), the one the user drags (mockup v2) */
  /* RF34 (UD487 C): the default view starts where the daily close starts (data/invWindow.ts homeSpan); the older broker
     sessions are reached by a zoom out or a move left (limits below keep 0 reachable) */
  const home = (): DWin => { const [x0, x1] = homeSpan(N(), prices.first, Math.max(0, ...st.lines.map(badgeW)), plotW()); return { x0, x1, y0:-1, y1:1, r0:-1, r1:1 } };
  const span = (z: DWin) => z.x1 - z.x0;
  /* the limits the module keeps a gesture in (CHART_INTERACTIONS.md C2, C3): a move may go right until the last 10 sessions
     are left (mockup v7); a zoom out stops at the default view's span (or what a move already showed) */
  const limits = (z: DWin): DWin => {
    const n = N(), h = home(), sm = span(h);
    const x = R.mode === 'pan' ? [0, Math.max(n - 10, 1) + span(z)] : [0, Math.max(sm, h.x1, z.x1)];   // RF34: a zoom out reaches the first broker session
    return { x0:x[0], x1:x[1], r0:-7, r1:7 } as DWin;            // no 'y': the value axis is the right one alone
  };
  const atHome = () => { const h = home(); return !!R.z && R.z.every(q => Math.abs(q.x0 - h.x0) < 1e-6 && Math.abs(q.x1 - h.x1) < 1e-6 && Math.abs(q.r0! + 1) < 1e-9 && Math.abs(q.r1! - 1) < 1e-9) };
  const toHome = () => { R.z = [home(), home()]; R.home = true };
  /** the sessions in view (whole sessions of the data), and the ones the lines are drawn on (inside the pick) */
  const inView = (): [number, number] => { const z = R.z![0], n = N(); return [Math.max(0, Math.ceil(z.x0 - 1e-9)), Math.min(n - 1, Math.floor(z.x1 + 1e-9))] };
  const drawn = (): [number, number] => { const [v0, v1] = inView(); return R.pick ? [Math.max(v0, R.pick[0]), Math.min(v1, R.pick[1])] : [v0, v1] };
  const tableSpan = (): [number, number] => R.pick || inView();

  /* ---------------------------------------------------------------- the chips ---------------------------------------- */
  function chips() {
    chipsEl.innerHTML = st.lines.map((l, j) => { const k = lineKey(l), tg = lineTag(l);
      return `<span class="iw-chip" data-k="${k}" style="--c:${colourOf(l)};--d:${shadeOf(l)}" title="Click to highlight ${k} · Ctrl+click adds"><i class="iw-sw${l.s === 'D' ? ' d' : ''}"></i><b>${l.b}</b>`
        + (l.a ? `<span class="iw-am" title="${tg ? `Picked by EDGE algo (${tg})` : 'Picked by the Broker Inventory rule'}">${A_MARK}</span>${tg ? `<span class="iw-tag">${tg}</span>` : ''}` : '')
        + `<button type="button" class="iw-side" data-side="${j}" aria-haspopup="menu" title="Investor type of this line">${SIDE_WORD[l.s]} ▾</button><button type="button" class="iw-x" data-rm="${j}" aria-label="Take ${k} off" title="Take ${k} off">×</button></span>` }).join('')
      + `<button type="button" class="iw-add" data-act="add" aria-haspopup="menu">+ Add</button><button type="button" class="iw-add" data-act="edge" aria-haspopup="menu" title="Add the brokers EDGE picks">+ EDGE pick ▾</button>`
      + `<button type="button" class="iw-btn iw-pick" data-act="pick" aria-pressed="${R.picking}" aria-keyshortcuts="Alt+B" title="Pick a period on the chart">Pick period <kbd>Alt+B</kbd></button>`;
    active();
  }
  const setLines = (next: Line[]) => {
    st.lines = next; save(); lockKeep(k => st.lines.some(l => lineKey(l) === k || l.b === k)); if (R.hov && !st.lines.some(l => lineKey(l) === R.hov)) R.hov = null;
    R.tKey = ''; chips(); render();
  };

  /* ---------------------------------------------------------------- drawing ------------------------------------------ */
  /** the chart's height with the table open: the height the user dragged it to (st.ch), else 380 px; either way at least the
      room the whole table leaves (`tblH`: no blank under the table, EXEC-REFINE-23DEC D22), and the table keeps at least 84 px;
      the table's room too when folded (mockup v4: the window keeps its height) */
  let extra = 0;                        // px the chart takes over its own height so the table ends on a whole row (T2, KS-03)
  let tblH = 0;                         // the whole table's height as drawn last (tableH, 0 while folded)
  const layout = () => {
    const fixed = [chipsEl, $('.iw-ctl'), znote, chrs, $('.iw-thead')].reduce((s, e) => s + e.offsetHeight, 0);   /* UD452: no gap under the control row, as the mockup */
    const room = iw.clientHeight - fixed, Hc = st.open ? Math.max(220, Math.min(Math.max(st.ch || CH0, tblH ? room - tblH : 0), room - MIN_TABLE)) + extra : Math.max(260, room);
    if (chart.style.height !== Hc + 'px') chart.style.height = Hc + 'px';
    const pt = Hc - XB - GAP, h1 = Math.round(pt * st.ps);
    hosts[0].style.height = h1 + GAP + 'px'; hosts[1].style.height = Hc - h1 - GAP + 'px';
    split.style.top = h1 - 4 + 'px'; split.style.height = GAP + 4 + 'px';
    return { Hc, h1 };
  };
  /** the panes' own value ranges for the sessions a..b: the close pane from the candles' lows and highs (or the closes) in
      view, nice steps (3); the lines' pane from the drawn values and 0, nice steps (4) */
  const priceBase = (a: number, b: number) => { const bars = st.px === 'candle' ? prices.bars : null, lowOf = bars?.l || prices.close, highOf = bars?.h || prices.close;
    let lo = Infinity, hi = -Infinity; for (let i = a; i <= b; i++) { if (lowOf[i] < lo) lo = lowOf[i]; if (highOf[i] > hi) hi = highOf[i] }
    return Number.isFinite(lo) ? niceDomain(lo, hi, 3) : [0, 1, 0.5] };
  const linesBase = (a: number, b: number) => { const cum = st.view === 'cum'; let lo = 0, hi = 0;
    if (b > a) for (const D of data.LD) for (let i = a; i <= b; i++) { const v = valueAt(D, a, i, cum); if (v < lo) lo = v; if (v > hi) hi = v }
    return niceDomain(lo, hi, 4) };
  function paint() {
    if (!R.z || dead) return;
    const n = N(), { Hc, h1 } = layout(), W = Math.max(280, chart.clientWidth - LEFT), L = 0, Rx = W - AXW, AX = Rx + 8; pw = Rx - L; R.h1 = h1;
    const [v0, v1] = inView(), [a0, a1] = drawn(), cum = st.view === 'cum', LD = data.LD, A = activeSet();
    const z = R.z, X = (i: number) => L + (i - z[0].x0) / span(z[0]) * (Rx - L);
    const close = prices.close;
    /* the close pane: its domain from the closes in view, nice steps (3), stretched as its axis */
    /* D22: candles, or the close as an area; the candles' highs and lows are inside the domain */
    const bars = st.px === 'candle' ? prices.bars : null, stepPx = (Rx - L) / span(z[0]), group = candleGroup(stepPx);
    R.group = bars ? group : 1;
    const base1 = priceBase(v0, v1), base2 = linesBase(a0, a1);
    const geo = (j: number, H: number, T: number, Bt: number, base: number[], fmt: (v: number) => string): Geo => {
      const [lo, hi] = stretch(base, z[j].r0!, z[j].r1!), Y = (v: number) => T + (1 - (v - lo) / (hi - lo)) * (Bt - T);
      /* C9: at the default view the pane keeps its own step (its top grid line at the plot's top); stretched, the window's */
      const own = Math.abs(z[j].r0! + 1) < 1e-9 && Math.abs(z[j].r1! - 1) < 1e-9;
      return { P:{ L, R:Rx, T, B:Bt }, W, H, lo, hi, X, Y, ax:null, fmt, svg:null, ticks:(n: number) => winTicks(lo, hi, n, own ? base[2] : undefined).out };
    };
    const g1 = geo(0, h1 + GAP, TH, h1 - 4, base1, price), g2 = geo(1, Hc - h1 - GAP, TH, Hc - h1 - GAP - XB - 4, base2, v => Math.abs(v) < 1000 ? signed(Math.round(v), 0) : cmp(v));
    const badge = (x: number, y: number, lab: string, val: string, id = '') => { const wv = 12 + textW(lab, '500 10.5px Inter, sans-serif') + (val ? 6 + textW(val, '600 10.5px Inter, sans-serif') : 0);
      return `<g class="iw-title"><rect x="${x}" y="${y}" width="${wv.toFixed(1)}" height="18" rx="5"/><text x="${x + 6}" y="${y + 12.5}">${lab}${val ? ` <tspan class="iw-tv"${id ? ` data-id="${id}"` : ''}>${val}</tspan>` : ''}</text></g>` };
    const band = (g: Geo, top: number, bot: number) => { const p = R.dragPick || R.pick; if (!p) return '';
      const x0 = Math.max(L, X(Math.max(p[0], z[0].x0))), x1 = Math.min(Rx, X(Math.min(p[1], z[0].x1))); if (x1 <= x0) return '';
      return `<rect class="iw-band" x="${x0.toFixed(1)}" y="${top}" width="${(x1 - x0).toFixed(1)}" height="${bot - top}"/><line class="iw-bedge" x1="${x0.toFixed(1)}" x2="${x0.toFixed(1)}" y1="${top}" y2="${bot}"/><line class="iw-bedge" x1="${x1.toFixed(1)}" x2="${x1.toFixed(1)}" y1="${top}" y2="${bot}"/>` };
    const step = Math.max(1, Math.floor((v1 - v0 + 1) / Math.max(1, Rx - L)));
    /* one point a pixel or more apart (PAGE_PERFORMANCE.md), the range's last session always drawn */
    const idx = (a: number, b: number) => { const out: number[] = []; for (let i = a; i < b; i += step) out.push(i); if (b >= a) out.push(b); return out };
    /* ---- pane 1: the close as an area (UD416 C), no grid; its last close as a dark chip on the axis ---- */
    let s1 = `<defs><clipPath id="iwc1"><rect x="${L}" y="0" width="${Rx - L}" height="${g1.H}"/></clipPath></defs>` + band(g1, 0, h1 - 4);
    let lastI = -1; for (let i = v1; i >= v0; i--) if (Number.isFinite(close[i])) { lastI = i; break }
    const lastY = lastI >= 0 ? g1.Y(close[lastI]) : -99;
    for (const t of g1.ticks(3)) { const y = g1.Y(t); if (y < g1.P.T - 1 || y > g1.P.B + 1 || Math.abs(y - lastY) < 12) continue; s1 += `<text class="iw-ax" x="${AX}" y="${(y + 3.5).toFixed(1)}" data-ax="yr">${price(t)}</text>` }
    if (bars) {
      /* D22: one path per colour for the wicks and one for the bodies (PAGE_PERFORMANCE.md: four elements whatever the number of
         sessions); a session (or a group of them, candleGroup) as wide as the main chart draws its candles */
      const wickU: string[] = [], wickD: string[] = [], bodyU: string[] = [], bodyD: string[] = [], bw = Math.max(1, Math.min(14, stepPx * group * 0.68));
      for (const c of sessionCandles(prices, Math.max(0, v0 - 1), Math.min(n - 1, v1 + 1), group)) {
        const x = X((c.i0 + c.i1) / 2), up = c.c >= c.o, y0 = g1.Y(Math.max(c.o, c.c)), hb = Math.max(1, g1.Y(Math.min(c.o, c.c)) - y0);
        (up ? wickU : wickD).push(`M${x.toFixed(1)},${g1.Y(c.h).toFixed(1)}V${g1.Y(c.l).toFixed(1)}`);
        (up ? bodyU : bodyD).push(`M${(x - bw / 2).toFixed(1)},${y0.toFixed(1)}h${bw.toFixed(1)}v${hb.toFixed(1)}h${(-bw).toFixed(1)}Z`);
      }
      s1 += `<g clip-path="url(#iwc1)" class="iw-cndl"><path class="iw-wk u" d="${wickU.join('')}"/><path class="iw-wk d" d="${wickD.join('')}"/><path class="iw-bd u" d="${bodyU.join('')}"/><path class="iw-bd d" d="${bodyD.join('')}"/></g>`;
    } else {
    let path = '', area = '', run: string[] = [], runX: number[] = [];
    const flush = () => { if (run.length > 1) { const p = 'M' + run.join('L'); path += p; area += `${p}L${runX[runX.length - 1].toFixed(1)},${g1.P.B}L${runX[0].toFixed(1)},${g1.P.B}Z` } run = []; runX = [] };
    for (const i of idx(Math.max(0, v0 - 1), Math.min(n - 1, v1 + 1))) { const c = close[i]; if (!Number.isFinite(c)) { flush(); continue } const x = X(i); run.push(`${x.toFixed(1)},${g1.Y(c).toFixed(1)}`); runX.push(x) }
    flush();
    s1 += `<g clip-path="url(#iwc1)"><path class="iw-area" d="${area}"/><path class="iw-close" d="${path}"/></g>`;
    }
    if (lastI >= 0 && lastY >= g1.P.T - 7 && lastY <= g1.P.B + 7) { const t = price(close[lastI]); s1 += `<rect class="iw-lastc" x="${AX - 4}" y="${(lastY - 7).toFixed(1)}" width="${(8 + textW(t, '600 10.5px Inter, sans-serif')).toFixed(1)}" height="14" rx="3"/><text class="iw-lastt" x="${AX}" y="${(lastY + 3.6).toFixed(1)}">${t}</text>` }
    s1 += badge(L, 4, 'Close', price(lastI >= 0 ? close[lastI] : NaN), 'close');
    if (R.dragPick || R.pick) { const p = (R.dragPick || R.pick)!, x0 = Math.max(L, X(Math.max(p[0], z[0].x0))), t = `${day(dateOf(p[0]))} – ${day(dateOf(p[1]))} · ${p[1] - p[0] + 1} sessions`, tw = 12 + textW(t, '600 10.5px Inter, sans-serif'), bx = Math.min(x0 + 4, Rx - tw - 2);
      s1 += `<g class="iw-plab"><rect x="${bx.toFixed(1)}" y="${h1 - 24}" width="${tw.toFixed(1)}" height="16" rx="4"/><text x="${(bx + 6).toFixed(1)}" y="${h1 - 12.5}">${t}</text></g>` }
    /* ---- pane 2: the lines' net, grid, a "0" on the left, the badges at the lines' ends, the date axis ---- */
    let s2 = `<defs><clipPath id="iwc2"><rect x="${L}" y="${g2.P.T - 2}" width="${Rx - L}" height="${g2.P.B - g2.P.T + 4}"/></clipPath></defs>` + band(g2, 0, g2.P.B);
    for (const t of g2.ticks(4)) { const y = g2.Y(t); if (y < g2.P.T - 1 || y > g2.P.B + 1) continue;
      s2 += `<line class="${t === 0 ? 'iw-zero' : 'iw-grid'}" x1="${L}" x2="${Rx}" y1="${y.toFixed(1)}" y2="${y.toFixed(1)}"/><text class="iw-ax" x="${AX}" y="${(y + 3.5).toFixed(1)}" data-ax="yr">${t === 0 ? '0' : tickCompact(t)}</text>` }
    { const y0 = g2.Y(0), on = y0 > g2.P.T && y0 < g2.P.B; zero.hidden = !on; if (on) zero.style.top = (h1 + GAP + y0 - 7).toFixed(1) + 'px' }
    s2 += badge(L, 4, `Net ${st.unit === 'lot' ? 'lots' : 'value'} · ${cum ? 'cumulative' : 'per session'}`, '');
    const ends: { l: Line; k: string; y0: number; v: number }[] = [];
    s2 += `<g clip-path="url(#iwc2)">`;
    if (a1 > a0) LD.forEach((D, k) => { const l = st.lines[k]; let p = '';
      for (const i of idx(a0, a1)) p += `${p ? 'L' : 'M'}${X(i).toFixed(1)},${g2.Y(valueAt(D, a0, i, cum)).toFixed(1)}`;
      const on = !A.size || A.has(D.key);
      s2 += `<path class="iw-ln${on && A.size ? ' on' : ''}" data-k="${D.key}" d="${p}" stroke="${stroke(l)}"${l.s === 'D' ? ' stroke-dasharray="5 3"' : ''}/>`;
      ends.push({ l, k:D.key, y0:g2.Y(valueAt(D, a0, a1, cum)), v:valueAt(D, a0, a1, cum) }) });
    s2 += '</g>';
    /* the end badges (C20): in the room after the last session, or at the plot's right edge when the view ends earlier; the
       text white or the ink by contrast with the badge's fill (UD427 A, data/brokerAgg.ts badgeInk: a Domestic shade and the
       light palette colours take the ink). ERRORS M890: the text's colour is an inline style, not a fill attribute: the
       window's `.iw-svg text{fill:var(--text-3)}` (styles/invWindow.css) beats an svg presentation attribute, so every
       badge read grey #8f8f8f (1.3:1 to 2.4:1 on the palette) whatever the attribute said */
    R.leftOut = 0;
    if (ends.length) {
      const keepI = fitLabels(ends.map(e => e.v), g2.P.T + 7, g2.P.B - 7), kept = keepI.map(k => ends[k]); R.leftOut = ends.length - kept.length;
      const bws = kept.map(e => badgeW(e.l)), bw = Math.max(...bws), endX = X(a1), room = a1 === (R.pick ? R.pick[1] : n - 1) && z[0].x1 > a1;
      const bx = room ? Math.min(endX + 12, Rx - bw - 2) : Rx - bw - 2, ys = stackLabels(kept.map(e => e.y0), g2.P.T + 7, g2.P.B - 7);
      kept.forEach((e, j) => { const y = ys[j], tg = lineTag(e.l), on = !A.size || A.has(e.k);
        s2 += `<g class="iw-end${on && A.size ? ' on' : ''}" data-k="${e.k}"><path class="iw-lead" d="M${endX.toFixed(1)},${e.y0.toFixed(1)}L${(bx - 6).toFixed(1)},${y.toFixed(1)}L${bx.toFixed(1)},${y.toFixed(1)}" stroke="${stroke(e.l)}"/>`
          + `<rect x="${bx.toFixed(1)}" y="${(y - 7).toFixed(1)}" width="${bws[j].toFixed(1)}" height="14" rx="3" fill="${stroke(e.l)}"/><text x="${(bx + 5).toFixed(1)}" y="${(y + 3.6).toFixed(1)}" style="fill:${badgeInk(stroke(e.l))}">${esc(e.k)}${tg ? `<tspan dx="5" class="iw-btag">${tg}</tspan>` : ''}</text></g>` });
    }
    /* the date axis: first and last labels inside the plot (mockup v3), the room after the data dated too */
    const xt = Math.max(2, Math.floor((Rx - L) / 110));
    for (let k = 0; k <= xt; k++) { const i = Math.round(z[0].x0 + span(z[0]) * k / xt), x = k === 0 ? L : k === xt ? Rx : X(i), an = k === 0 ? 'start' : k === xt ? 'end' : 'middle', d = dateOf(Math.max(0, i));
      if (d) s2 += `<text class="iw-ax" x="${x.toFixed(1)}" y="${g2.H - 5}" text-anchor="${an}" data-ax="x">${day(d)}</text>` }
    const put = (host: HTMLElement, g: Geo, s: string, label: string) => {
      host.querySelector(':scope > svg')?.remove();
      host.insertAdjacentHTML('afterbegin', `<svg class="iw-svg" width="${W}" height="${g.H}" role="img" aria-label="${label}">${s}</svg>`);
      g.svg = host.querySelector(':scope > svg'); g.ax = axHover(g.svg!, [L, Rx]);
    };
    put(hosts[0], g1, s1, bars ? 'The daily candles' : 'The daily close'); put(hosts[1], g2, s2, `Net ${st.unit === 'lot' ? 'lots' : 'value'} of the lines${cum ? ', added up from the first session drawn' : ', per session'}`);
    R.geo = [g1, g2];
    hosts.forEach(h => zoomSync(h));
    clearBtn.hidden = !R.pick; if (!clearBtn.hidden) { const rs = hosts[0].querySelector(':scope > .zrs') as HTMLElement | null; clearBtn.style.right = (W - Rx) + (rs && !rs.hidden ? rs.offsetWidth + 6 : 0) + 'px' }
    note(v0, v1);
    w.setSub(`${esc(B().label)}${v0 <= v1 ? ` · ${day(B().dates[v0])} – ${day(B().dates[v1])}` : ''} · ${st.board === 'All' ? 'all boards' : st.board}${o.tf}`);
    if (R.hovering && R.hv) hover(...R.hv);
  }
  const note = (v0: number, v1: number) => {
    const z = R.z![0], parts: string[] = [];
    /* RF34: the default view starts at the first close; the older broker sessions are named only while they exist and are out
       of view, the close's start only while it is in view after older sessions */
    const fromClose = prices.first > 0;
    if (R.picking) parts.push('Drag over the chart to pick a period · Esc cancels');
    else if (!atHome()) parts.push(`Zoomed: ${numberFormat('en-US').format(Math.max(0, v1 - v0 + 1))} sessions · Reset zoom shows ${fromClose ? `every session from the first close (${day(B().dates[prices.first])})` : 'all'}`);
    if (v0 > v1) parts.push('No session in view: move left or Reset zoom');
    if (R.group > 1) parts.push(`Each candle: ${R.group} sessions at this zoom`);
    if (R.leftOut) parts.push(`${R.leftOut} line label${R.leftOut > 1 ? 's' : ''} left out: point at a line to read it`);
    else if (prices.first > v0 && prices.first <= v1 + 1) parts.push(`The close starts ${day(B().dates[prices.first])}: no daily price before it`);
    else if (prices.first < 0) parts.push('No daily price for these sessions');
    else if (fromClose && v0 > 0 && v0 >= prices.first) parts.push(`Broker data from ${day(B().dates[0])}, before the first close: zoom out or move left to see it`);
    const t = parts.join(' · '); if (znote.textContent !== t) { znote.textContent = t; znote.title = t }
  };

  /* ---------------------------------------------------------------- highlight (RF11 lock + hover) ------------------- */
  /** the keys spotlit: the locked ones and the one under the pointer (RF11: hover still spotlights over the lock) */
  const activeSet = () => { const a = new Set<string>(); for (const l of st.lines) { const k = lineKey(l); if (lineLocked(k) || k === R.hov) a.add(k) } return a };
  function active() {
    const A = activeSet(), any = A.size > 0;
    iw.classList.toggle('iw-act', any);
    body.querySelectorAll('[data-k].iw-chip, .iw-svg [data-k], tr.r[data-k]').forEach(e => { const k = (e as HTMLElement).dataset.k!, on = A.has(k), lk = lineLocked(k);
      if (e.classList.contains('on') !== (e.tagName === 'TR' ? lk : on)) e.classList.toggle('on', e.tagName === 'TR' ? lk : on);
      if (e.classList.contains('iw-chip') && e.classList.contains('lock') !== lk) e.classList.toggle('lock', lk) });
  }
  const setHov = (k: string | null) => { if (R.hov === k) return; R.hov = k; active() };
  const offLock = onLock(() => active());

  /* ---------------------------------------------------------------- hover and crosshair ------------------------------ */
  const idxAt = (mx: number) => { const z = R.z![0], g = R.geo[0]; return Math.round(z.x0 + (mx - g.P.L) / (g.P.R - g.P.L) * span(z)) };
  function crossAt(i: number | null, on = -1, my = 0) {
    if (!R.geo.length) return;
    if (i === null) { R.geo.forEach(g => g.ax?.hide()); titleClose(null); return }
    const [g1, g2] = R.geo, cx = g1.X(i);
    R.geo.forEach((g, j) => { const lines: [number, number, number, number][] = [[cx, 0, cx, j === 0 ? g.H : g.P.B]], chips: Chip[] = [];
      if (j === on) { const yy = Math.max(g.P.T, Math.min(g.P.B, my)); lines.push([g.P.L, yy, g.P.R, yy]); chips.push({ ax:'yr', x:g.P.R + 8, y:yy + 3.5, a:'start', t:g.fmt(g.lo + (1 - (yy - g.P.T) / (g.P.B - g.P.T)) * (g.hi - g.lo)) }) }
      if (j === 1) chips.push({ ax:'x', x:cx, y:g2.H - 5, a:'middle', t:day(dateOf(i)) });
      g.ax?.show({ lines, chips }) });
    void g1; titleClose(i);
  }
  const titleClose = (i: number | null) => { const t = R.geo[0]?.svg?.querySelector('[data-id="close"]'); if (!t) return;
    let k = i; if (k === null || k >= N() || !Number.isFinite(prices.close[k])) { const [v0, v1] = inView(); k = -1; for (let x = v1; x >= v0; x--) if (Number.isFinite(prices.close[x])) { k = x; break } }
    const s = k >= 0 ? price(prices.close[k]) : '—'; if (t.textContent !== s) t.textContent = s };
  function hover(j: number, mx: number, my: number) {
    if (!R.z || !R.geo.length) return; R.hv = [j, mx, my]; R.hovering = true;
    const z = R.z[0], i = Math.max(Math.ceil(z.x0 - 1e-9), Math.min(Math.floor(z.x1 + 1e-9), idxAt(mx))), n = N(), [a0, a1] = drawn(), cum = st.view === 'cum';
    crossAt(i, j, my);
    /* the main chart's crosshair on the same day, once per day and not while this window's view moves (PAGE_PERFORMANCE.md) */
    if (i < n) { const d = B().dates[i], ci = ctx.idxByTime.get(M.barOf ? M.barOf(d) ?? d : d); if (ci !== undefined && ci !== R.ci && !viewMoving(hosts[j])) { R.ci = ci; ctx.crosshairAt(ci) } }
    /* the line within 6 px of the pointer is spotlit (R3) */
    if (j === 1 && i >= a0 && i <= a1) { const g = R.geo[1], k = nearestLine(data.LD.map(D => g.Y(valueAt(D, a0, i, cum))), my); setHov(k < 0 ? null : data.LD[k].key) } else if (j === 0) setHov(null);
    /* the tooltip (switchable): the date, the close, each line's value green or red, inside the lines' sessions */
    if (!st.tip || i >= n) { if (!tip.hidden) tip.hidden = true; return }
    const rows = i >= a0 && i <= a1 ? data.LD.map((D, k) => { const v = valueAt(D, a0, i, cum); return `<div><span><i style="background:${stroke(st.lines[k])}"></i>${esc(D.key)}</span><span class="${tone(v)}">${cmp(v)}</span></div>` }).join('') : '';
    tip.innerHTML = `<div class="iw-tip-h"><b>${day(B().dates[i])}</b><span>Close ${price(prices.close[i])}</span></div>${rows}`;
    tip.hidden = false;
    /* placed from the drawing's own numbers (no layout read while the pointer moves): left or right of the pointer, always
       above the date axis (mockup v12); its height from its rows (17 px each and the head) */
    const g = R.geo[j], W = g.W + LEFT, x = LEFT + mx, Hc = R.geo[0].H + R.geo[1].H, y = (j === 0 ? 0 : R.geo[0].H) + my, th = 14 + 17 * (1 + (rows ? data.LD.length : 0));
    const top = Math.max(4, Math.min(y - 20, Hc - XB - th - 6));
    if (x > W / 2) { tip.style.left = ''; tip.style.right = (W - x + 14).toFixed(0) + 'px' } else { tip.style.right = ''; tip.style.left = (x + 14).toFixed(0) + 'px' }
    tip.style.top = top.toFixed(0) + 'px';
  }
  function leave() { R.hv = null; R.hovering = false; R.ci = -1; ctx.crosshairAt(null); crossAt(null); tip.hidden = true; setHov(null) }

  /* ---------------------------------------------------------------- gestures (shared/chart-zoom.ts) ------------------ */
  const pickObj = {
    start(mx: number) { const i = clampI(idxAt(mx)); (pickObj as any).a = i; R.dragPick = null },
    move(mx: number) { const a = (pickObj as any).a as number, b = clampI(idxAt(mx)), p: [number, number] = [Math.min(a, b), Math.max(a, b)]; if (p[1] - p[0] >= 2) { R.dragPick = p; paint() } },
    end() { const p = R.dragPick; R.dragPick = null; R.picking = false; pickBtn(); if (p) R.pick = p; R.tKey = ''; paint(); table() },
    cancel() { R.dragPick = null; R.picking = false; pickBtn(); paint() }
  };
  const clampI = (i: number) => Math.max(0, Math.min(N() - 1, i));
  const pickBtn = () => { const b = chipsEl.querySelector('.iw-pick'); if (b) b.setAttribute('aria-pressed', String(R.picking)); chart.classList.toggle('picking', R.picking); if (R.z) note(...inView()) };
  hosts.forEach((host, j) => {
    /* the limits follow the gesture: a press in the plot moves (pan), the wheel, the axes and a second finger zoom (zoom); C3, C2, C12 */
    host.addEventListener('pointerdown', e => { const g = R.geo[j]; if (!g?.svg) return; const r = g.svg.getBoundingClientRect(), mx = e.clientX - r.left, my = e.clientY - r.top;
      R.mode = e.isPrimary && mx >= g.P.L && mx <= g.P.R && my >= g.P.T && my <= g.P.B && !e.ctrlKey && !e.metaKey && !R.picking ? 'pan' : 'zoom' }, true);
    host.addEventListener('wheel', e => { R.mode = e.shiftKey || Math.abs(e.deltaX) > Math.abs(e.deltaY) ? 'pan' : 'zoom' }, { capture:true, passive:true });
    dateZoom(host, {
      view:() => R.z ? { z:R.z[j], F:limits(R.z[j]) } : null, svg:() => R.geo[j]?.svg || null,
      plot:() => R.geo[j]?.P || { L:0, R:0, T:0, B:0 }, min:{ x:4 }, reset:j === 0 ? 'Reset zoom' : '', resetAbove:true,
      home:() => home(), atDefault:atHome, toDefault:() => { toHome(); paint(); table() }, commit:() => { R.home = atHome() },
      get pick() { return R.picking ? pickObj : undefined },
      /* the pane's axis is told from the sessions in view, so the boxed values are said again from the new view's range (KS-04:
         a box from 2,630 to 6,150 showed 2,370 to 4,490); the cumulative lines count from the view's first session, so their
         box chooses the dates and the axis fits the lines there */
      boxed:w => { const g = R.geo[j], q = R.z![j], n = N();
        if (j === 1 && st.view === 'cum') { w.r0 = -1; w.r1 = 1; return }
        const h = (g.hi - g.lo) / (q.r1! - q.r0!), c = g.lo - q.r0! * h, a = Math.max(0, Math.ceil(w.x0 - 1e-9)), b = Math.min(n - 1, Math.floor(w.x1 + 1e-9)); if (b < a) return;
        const p = R.pick, B2 = j === 0 ? priceBase(a, b) : linesBase(p ? Math.max(a, p[0]) : a, p ? Math.min(b, p[1]) : b), c2 = (B2[0] + B2[1]) / 2, h2 = (B2[1] - B2[0]) / 2 || 1, to = (r: number) => Math.max(-7, Math.min(7, (c + r * h - c2) / h2));
        w.r0 = to(w.r0!); w.r1 = to(w.r1!) },
      /* the panes share their dates (C7) */
      paint:() => { const me = R.z![j];
        R.z!.forEach((q, k) => { if (k !== j) { q.x0 = me.x0; q.x1 = me.x1 } }); paint(); table() },
      hover:(mx, my) => { hover(j, mx, my); return R.picking ? 'col-resize' : undefined }, leave });
  });
  /* the rows' foot is measured again when anything above the table changes its height (the chips wrap, the window resized) */
  let rowsRaf = 0;
  if (typeof ResizeObserver !== 'undefined') { const ro = new ResizeObserver(() => { if (!rowsRaf) rowsRaf = requestAnimationFrame(() => { rowsRaf = 0; if (dead) return; fitTable(); wholeRows() }) });
    [iw, chipsEl, $('.iw-thead'), tg2].forEach(e => ro.observe(e)) }
  (chart as any).__iw = (run?: boolean) => { if (run) wholeRows(); return { z:R.z?.map(q => ({ ...q })), pick:R.pick, mode:R.mode, home:R.home, extra } };   // the browser checks read the view
  /* a click on a line or its badge locks it (RF11); the module stops the click that ends a drag */
  chart.addEventListener('click', e => { if ((e.target as Element).closest?.('button')) return; const t = (e.target as Element).closest?.('.iw-end[data-k]') as HTMLElement | null, k = t?.dataset.k || (R.hovering ? R.hov : null);
    if (k && !R.picking) lockToggle(k, e.ctrlKey || e.metaKey) });
  chart.addEventListener('pointerover', e => { const t = (e.target as Element).closest?.('.iw-end[data-k]') as HTMLElement | null; if (t) setHov(t.dataset.k!) });
  clearBtn.addEventListener('click', () => { R.pick = null; R.tKey = ''; paint(); table() });
  /* the borders that drag as rows (C19): between the panes (15-60 % for the close, double-click 50 %), above the table
     (the chart at least the room the table leaves, the table at least 84 px; double-click: that room again); a 1 px black line under the pointer and while
     dragged; the crosshair and the tooltip stay away while the pointer is on them (the panes see a leave) */
  const rowDrag = (el: HTMLElement, start: () => number, set: (v0: number, dy: number) => void, back: () => void) => {
    el.addEventListener('pointerdown', e => { if (e.button !== 0) return; e.preventDefault(); el.setPointerCapture(e.pointerId); el.classList.add('on'); const y0 = e.clientY, v0 = start();
      const mv = (ev: PointerEvent) => set(v0, ev.clientY - y0), up = () => { el.classList.remove('on'); el.removeEventListener('pointermove', mv); el.removeEventListener('pointerup', up); el.removeEventListener('pointercancel', up); save() };
      el.addEventListener('pointermove', mv); el.addEventListener('pointerup', up); el.addEventListener('pointercancel', up) });
    el.addEventListener('dblclick', () => { back(); save() });
  };
  rowDrag(split, () => st.ps, (p0, dy) => { st.ps = Math.max(0.15, Math.min(0.6, p0 + dy / Math.max(100, chart.clientHeight - XB - GAP))); paint() }, () => { st.ps = 0.5; paint() });
  rowDrag(chrs, () => chart.clientHeight - extra, (h0, dy) => { if (!st.open) return; extra = 0; st.ch = Math.max(220, h0 + dy); paint(); st.ch = chart.clientHeight; wholeRows() }, () => { st.ch = 0; extra = 0; paint(); wholeRows() });
  /** T2 (KS-03): the table's scroll box ends on a whole row at rest: the part of a row (or a group band) cut at its foot goes to
      the chart, which is drawn again only when that changes */
  function wholeRows() {
    if (dead || !R.z || viewMoving(hosts[0]) || viewMoving(hosts[1])) return;
    const was = extra; extra = 0;
    if (st.open && tbl.scrollHeight > tbl.clientHeight + 1) {
      if (was) layout();
      const bot = tbl.getBoundingClientRect().top + tbl.clientTop + tbl.clientHeight;      // the box's inside (a scrollbar excluded)
      for (const e of tbl.querySelectorAll('tr, .iw-ghd, .iw-foot')) { const r = e.getBoundingClientRect(); if (r.top < bot - 0.5 && r.bottom > bot + 0.5) { extra = Math.ceil(bot - r.top); break } }
    }
    if (extra !== was) paint();                              // a new height: the chart drawn again
    else if (was) layout();                                  // the same: back to it (the measure laid the chart out without it)
  }

  /* ---------------------------------------------------------------- the table ---------------------------------------- */
  const label = (k: string) => COLS.find(c => c[0] === k)?.[1] || k;
  const cmpKey = (a: RangeRow & { b: string }, b: RangeRow & { b: string }, key: SortKey) => {
    if (key.k === 'b') return a.b.localeCompare(b.b) * key.dir;
    const x = (a as any)[key.k] as number, y = (b as any)[key.k] as number, fx = Number.isFinite(x), fy = Number.isFinite(y);
    return fx && fy ? (x - y) * key.dir : fx ? -1 : fy ? 1 : 0;      // a missing value last whichever way
  };
  function table() {
    atRest(hosts[1], () => {
      if (dead || !R.z) return;
      const n = N(), [t0, t1] = tableSpan(), key = `${data.key}|${t0}|${t1}|${JSON.stringify(st.sort)}|${IDX}|${prices.first}`;
      scopeEl.textContent = n ? `${R.pick ? 'Pick' : 'View'}: ${day(B().dates[t0])} – ${day(B().dates[t1])} · ${numberFormat('en-US').format(t1 - t0 + 1)} sessions` : '';
      sortEl.innerHTML = st.sort.length ? `${st.sort.length > 1 ? esc(sortNote(st.sort, label)) : `Sorted by ${label(st.sort[0].k)} ${st.sort[0].dir > 0 ? '↑' : '↓'}`} · <button type="button" class="iw-lnk" data-act="clear-sort">Clear sort</button>` : '';
      if (R.tKey === key) { active(); return } R.tKey = key;
      const rows = data.LD.map((D, k) => ({ ...rangeRow(D, t0, Math.max(t0, t1), prices.close, prices.ret), b:D.key, l:st.lines[k] }));
      R.rows = new Map(rows.map(r => [r.k, r]));
      const ordered = st.sort.length ? orderRows(rows, st.sort, cmpKey) : rows;
      const cols = COLS.filter(c => !(IDX && (c[0] === 'ab' || c[0] === 'vs')));
      const head = `<thead><tr>${cols.map(([k, t, h]) => { const i = st.sort.findIndex(s => s.k === k), mk = i < 0 ? '' : (st.sort[i].dir > 0 ? '▲' : '▼') + (st.sort.length > 1 ? i + 1 : '');
        return `<th class="${k === 'b' ? 'l' : ''}${i >= 0 ? ' on' : ''}" data-sk="${k}" tabindex="0" aria-sort="${i < 0 ? 'none' : st.sort[i].dir < 0 ? 'descending' : 'ascending'}" title="${h}">${t}<span class="iw-mk">${mk}</span></th>` }).join('')}</tr></thead>`;
      const tr = (r: typeof rows[number]) => `<tr class="r${lineLocked(r.k) ? ' on' : ''}" data-k="${r.k}"><td class="l"><i class="iw-sw${r.l.s === 'D' ? ' d' : ''}" style="--c:${colourOf(r.l)};--d:${shadeOf(r.l)}"></i><b>${esc(r.k)}</b>${lineTag(r.l) ? `<span class="iw-tag">${lineTag(r.l)}</span>` : ''}<button type="button" class="iw-rm" data-rmk="${r.k}" aria-label="Take ${r.k} off" title="Take ${r.k} off">×</button></td>`
        + `<td class="${tone(r.end)}">${cmp(r.end)}</td><td>${cmp(r.hi)}</td><td>${cmp(r.lo)}</td>${IDX ? '' : `<td>${price(r.ab)}</td><td class="${tone(r.vs)}">${signed(r.vs, 1, '%')}</td>`}<td>${Number.isFinite(r.days) ? r.days.toFixed(0) + '%' : '—'}</td><td class="${tone(r.cr)}">${signed(r.cr, 2)}</td></tr>`;
      const acc = ordered.filter(r => r.end >= 0), dst = ordered.filter(r => r.end < 0);
      const side = (title: string, rs: typeof rows, cls: string, cap: string) => `<div class="iw-col"><div class="iw-ghd ${cls}"><i class="iw-dot"></i>${title}<span class="iw-n">${rs.length}</span><small>${cap}</small></div>`
        + `<table class="iw-t">${head}<tbody>${rs.length ? rs.map(tr).join('') : `<tr><td colspan="${cols.length}" class="l iw-emp">No broker in this group</td></tr>`}</tbody></table></div>`;
      tg2.innerHTML = !st.lines.length ? `<p class="iw-empty">Add a broker or an EDGE pick to see the lines and their figures.</p>`
        : side('Net accum', acc, 'acc', 'net bought in the period') + side('Net dist', dst, 'dst', 'net sold in the period');
      R.fitKey = '';
      /* the final mockup's words (UD452 b); the index window, which the mockup does not draw, its value and no vs close */
      foot.innerHTML = IDX ? `Each line adds up the broker's net value bought since the first session drawn. <b>Corr.</b>: the broker's daily net against the day's price change over the sessions in the view, or in the picked period (−1 to +1). Domestic lines are the broker's colour, lighter and dashed.`
        : `Each line adds up the broker's net lots (or value) bought since the first session drawn. <b>Corr.</b>: the broker's daily net against the day's price change over the sessions in the view, or in the picked period (−1 to +1). <b>vs close</b>: the last close against the broker's average buy price. Domestic lines are the broker's colour, lighter and dashed.`;
      active(); fitTable();
      requestAnimationFrame(() => { if (!dead) wholeRows() });
    });
  }
  /** the table's shape, measured: L5, KS-04 the two tables side by side only where both fit whole, else one above the other (as
      under 900 px); T1 equal gaps between their columns; its height, which the chart leaves it. EXEC-REFINE-23DEC D22 (the
      user's screenshot, "table as screenshot 2"): only while the table is shown, and again when it is shown or its width
      changes. It was measured once when the rows were made: with the table folded every width was 0, "does not fit", and Show
      table kept the two tables one above the other */
  const seenText = (c: Element) => { const rm = c.querySelector('.iw-rm'); if (!rm) return cellW(c); const g = document.createRange(); g.setStart(c, 0); g.setEndBefore(rm); return g.getBoundingClientRect().width };
  const headText = (th: Element) => { const g = document.createRange(); g.selectNodeContents(th.firstChild || th); return g.getBoundingClientRect().width };
  function fitTable() {
    if (dead || !R.z || !st.open || !tbl.clientWidth) return;
    const key = `${R.tKey}|${tbl.clientWidth}|${textStamp}`;
    if (R.fitKey !== key) { R.fitKey = key;
      const tabs = [...tg2.querySelectorAll('table.iw-t')] as HTMLTableElement[];
      tg2.classList.remove('stack'); tabs.forEach(t => { t.querySelector(':scope > colgroup')?.remove(); t.style.tableLayout = ''; t.style.width = '' });
      if (tabs.some(t => { const col = t.closest('.iw-col') as HTMLElement; return t.getBoundingClientRect().width > col.clientWidth - parseFloat(getComputedStyle(col).paddingLeft) + 0.5 })) tg2.classList.add('stack');
      tabs.forEach(t => { if (t.tBodies[0]?.querySelector('tr.r')) equalGaps(t, { head:headText, seen:seenText }) });
    }
    /* a view change that moves a broker to the other side may need one more row: the room only grows then, so the chart does
       not go up and down as the view moves; the lines, the choices or the window's size changed: measured afresh */
    const now = Math.ceil(tg2.getBoundingClientRect().height + foot.getBoundingClientRect().height), rk = `${data.key}|${iw.clientWidth}x${iw.clientHeight}|${textStamp}`;
    const h = R.roomKey === rk ? Math.max(tblH, now) : now; R.roomKey = rk;
    if (Math.abs(h - tblH) > 0.5) { tblH = h; extra = 0; paint() }
  }
  tbl.addEventListener('click', e => {
    const t = e.target as Element, rm = t.closest('[data-rmk]') as HTMLElement | null;
    if (rm) { const k = rm.dataset.rmk!; setLines(st.lines.filter(l => lineKey(l) !== k)); return }
    const th = t.closest('th[data-sk]') as HTMLElement | null; if (th) { sortBy(th.dataset.sk!); return }
    const r = t.closest('tr.r[data-k]') as HTMLElement | null; if (r) lockToggle(r.dataset.k!, (e as MouseEvent).ctrlKey || (e as MouseEvent).metaKey);
  });
  tbl.addEventListener('keydown', e => { const th = (e.target as Element).closest?.('th[data-sk]') as HTMLElement | null; if (th && (e.key === 'Enter' || e.key === ' ')) { e.preventDefault(); sortBy(th.dataset.sk!); (tbl.querySelector(`th[data-sk="${th.dataset.sk}"]`) as HTMLElement | null)?.focus() } });
  tbl.addEventListener('pointerover', e => { if ((e as PointerEvent).pointerType === 'touch') return; const r = (e.target as Element).closest?.('tr.r[data-k]') as HTMLElement | null; setHov(r ? r.dataset.k! : null) });
  tbl.addEventListener('pointerleave', () => setHov(null));
  const sortBy = (k: string) => { st.sort = sortClick(st.sort, k, k === 'b'); save(); R.tKey = ''; table() };
  $('.iw-thead').addEventListener('click', e => { if ((e.target as Element).closest('[data-act="clear-sort"]')) { st.sort = []; save(); R.tKey = ''; table() } });
  const fold = () => { tog.setAttribute('aria-expanded', String(st.open)); ($('.iw-togt') as HTMLElement).textContent = st.open ? 'Hide table' : 'Show table';
    tbl.hidden = !st.open; sortEl.hidden = !st.open; chrs.style.visibility = st.open ? '' : 'hidden' };
  tog.addEventListener('click', () => { st.open = !st.open; save(); fold(); extra = 0; if (st.open) fitTable(); paint(); wholeRows() });

  /* ---------------------------------------------------------------- controls ------------------------------------------ */
  const ctl = $('.iw-ctl'), boardSel = ctl.querySelector('select') as HTMLSelectElement, tipSw = ctl.querySelector('.iw-tipsw') as HTMLButtonElement;
  const segs = () => ctl.querySelectorAll('button[data-k]').forEach((b: any) => { const on = (st as any)[b.dataset.k] === b.dataset.v; b.classList.toggle('active', on); b.setAttribute('aria-pressed', String(on)) });
  /* a source with closes only (no open, high and low) draws the line; Candle says why */
  const pxSeg = () => { const b = ctl.querySelector('button[data-v="candle"]') as HTMLButtonElement, no = prices.first >= 0 && !prices.bars; if (b.disabled !== no) { b.disabled = no; b.title = no ? 'Only daily closes are published for this ticker' : '' } };
  boardSel.value = st.board; segs(); tipSw.setAttribute('aria-checked', String(st.tip)); fold();
  boardSel.onchange = () => { st.board = boardSel.value; save(); render() };
  ctl.querySelectorAll('button[data-k]').forEach((b: any) => b.onclick = () => { (st as any)[b.dataset.k] = b.dataset.v; save(); segs(); render() });
  tipSw.onclick = () => { st.tip = !st.tip; save(); tipSw.setAttribute('aria-checked', String(st.tip)); if (!st.tip) tip.hidden = true };

  /* chips: a click locks (RF11), × takes the line off, ▾ chooses its side; + Add, + EDGE pick, Pick period */
  chipsEl.addEventListener('click', e => {
    const t = e.target as Element, act = (t.closest('[data-act]') as HTMLElement | null)?.dataset.act;
    if (act === 'add') { openAdd(t.closest('button')!); return }
    if (act === 'edge') { openEdge(t.closest('button')!); return }
    if (act === 'pick') { R.picking ? pickObj.cancel() : startPick(); return }
    const rm = t.closest('[data-rm]') as HTMLElement | null; if (rm) { const j = +rm.dataset.rm!; setLines(st.lines.filter((_, k) => k !== j)); return }
    const sd = t.closest('[data-side]') as HTMLElement | null; if (sd) { openSide(sd as HTMLElement, +sd.dataset.side!); return }
    const c = t.closest('.iw-chip[data-k]') as HTMLElement | null; if (c) lockToggle(c.dataset.k!, (e as MouseEvent).ctrlKey || (e as MouseEvent).metaKey);
  });
  chipsEl.addEventListener('pointerover', e => { if ((e as PointerEvent).pointerType === 'touch') return; const c = (e.target as Element).closest?.('.iw-chip[data-k]') as HTMLElement | null; setHov(c ? c.dataset.k! : null) });
  chipsEl.addEventListener('pointerleave', () => setHov(null));
  const startPick = () => { closePop(); R.picking = true; pickBtn() };

  /* ---------------------------------------------------------------- pops (L7: floatPlace, text inside its box) ------- */
  function pop(anchor: HTMLElement, html: string, cls: string): HTMLElement {
    closePop();
    const p = document.createElement('div'); p.className = 'iw-pop ' + cls; p.setAttribute('role', 'menu'); p.innerHTML = html;
    w.el.appendChild(p); floatAt(p, anchor, { align:'left' }); R.pop = p; anchor.setAttribute('aria-expanded', 'true'); (p as any).__a = anchor;
    return p;
  }
  function closePop() { if (!R.pop) return; ((R.pop as any).__a as HTMLElement | undefined)?.setAttribute('aria-expanded', 'false'); R.pop.remove(); R.pop = null; return true }
  const outside = (e: PointerEvent) => { if (R.pop && !R.pop.contains(e.target as Node) && !(e.target as Element).closest?.('[data-act="add"],[data-act="edge"],[data-side]')) closePop() };
  document.addEventListener('pointerdown', outside, true);
  function openSide(btn: HTMLElement, j: number) {
    const l = st.lines[j]; if (!l) return;
    const p = pop(btn, [['B', 'Both', 'all clients'], ['F', 'Foreign', 'foreign clients'], ['D', 'Domestic', 'domestic clients']].map(([s, nm, h]) => {
      const taken = s !== l.s && st.lines.some(x => x.b === l.b && x.s === s);
      return `<button type="button" role="menuitemradio" class="iw-it${l.s === s ? ' on' : ''}" data-s="${s}" aria-checked="${l.s === s}"${taken ? ' disabled title="This broker already has that line"' : ''}><b>${nm}</b><small>${taken ? 'already a line' : h}</small></button>` }).join(''), 'iw-pside');
    p.addEventListener('click', e => { const b = (e.target as Element).closest('[data-s]') as HTMLButtonElement | null; if (!b || b.disabled) return;
      const next = st.lines.map((x, k) => k === j ? { ...x, s:b.dataset.s as Side } : x); closePop(); lockKeep(k => k !== lineKey(l)); setLines(next) });
  }
  let names: Record<string, { name: string }> = {};
  M.brokerInfo?.then(v => { names = v || {} }, () => {});
  function openAdd(btn: HTMLElement) {
    const side: Record<string, Side> = {}, all = S.brokers();
    const p = pop(btn, `<input class="rp-sel iw-q" placeholder="Broker code or name" aria-label="Find a broker" autocomplete="off"><div class="iw-mlist"></div>
      <p class="iw-mnote">Both = one line for all its clients · F / D = only its Foreign or Domestic clients. Add a broker twice for two lines.</p>`, 'iw-padd');
    const q = p.querySelector('.iw-q') as HTMLInputElement, list = p.querySelector('.iw-mlist') as HTMLElement;
    const draw = () => { const s = q.value.trim().toUpperCase(), codes = all.filter(b => !s || b.includes(s) || (names[b]?.name || '').toUpperCase().includes(s));
      list.innerHTML = codes.map(b => { const sd = side[b] || 'B';
        const drawn = st.lines.some(l => l.b === b);
        return `<div class="iw-mr" data-b="${b}"><i class="iw-sw${drawn ? '' : ' none'}"${drawn ? ` style="--c:${brokerColor(b)}"` : ''}></i><b>${b}</b><span class="iw-nm" title="${esc(names[b]?.name || '')}">${esc(names[b]?.name || '')}</span>`
          + `<span class="seg iw-s3" role="group" aria-label="Investor type of ${b}">${(['B', 'F', 'D'] as Side[]).map(x => `<button type="button" data-s="${x}" class="${sd === x ? 'active' : ''}" aria-pressed="${sd === x}">${SIDE_WORD[x]}</button>`).join('')}</span>`
          + `<button type="button" class="iw-go" data-go="${b}">Add</button></div>` }).join('') || '<p class="iw-mnote">No broker matches</p>';
      /* ten whole rows, as the mockup shows ten (KS-03, T2): the list's height a whole number of its rows, the rest scrolled */
      const r0 = list.querySelector('.iw-mr') as HTMLElement | null, rh = r0 ? r0.getBoundingClientRect().height : 0;
      list.style.maxHeight = rh ? `${rh * Math.min(10, list.children.length)}px` : '';
      floatAt(p, btn, { align:'left' }) };
    q.oninput = draw; draw(); q.focus({ preventScroll:true });
    list.addEventListener('click', e => { const t = e.target as HTMLElement, r = t.closest('.iw-mr') as HTMLElement | null; if (!r) return; const b = r.dataset.b!;
      if (t.closest('[data-s]')) { side[b] = (t.closest('[data-s]') as HTMLElement).dataset.s as Side; draw(); return }
      if (t.closest('[data-go]')) { const s = side[b] || 'B'; closePop(); if (!st.lines.some(l => l.b === b && l.s === s)) setLines([...st.lines, { b, s }]) } });
  }
  function openEdge(btn: HTMLElement) {
    const lab = !!M.algo, why = algoWhy();
    const items = EDGE_ITEMS.filter(([k]) => k === 'inv' || lab).map(([k, t, h]) => { const off = k !== 'inv' && !!why;
      return `<button type="button" role="menuitem" class="iw-it2" data-e="${k}"${off ? ` disabled title="${esc(why)}"` : ''}><b>${t}</b><small>${off ? esc(why) : h}</small></button>` }).join('');
    const p = pop(btn, items + `<p class="iw-mnote">${lab ? 'Added as Both and marked A; Followers and Absorbers also carry that name.' : 'Added as Both and marked A.'}</p>`, 'iw-pedge');
    p.addEventListener('click', async e => { const b = (e.target as Element).closest('[data-e]') as HTMLButtonElement | null; if (!b || b.disabled) return; closePop(); await addEdge(b.dataset.e as any) });
  }
  /* the Broker Inventory rule over the table's sessions (its period), on the window's board: its buyers in order, its sellers */
  const ruleLists = () => { const [t0, t1] = tableSpan(), d = B().dates, src = dailyCloses(M as any, ctx);
    const r = pickInventory(pickDays(d, B().rows, d[t0], d[t1]), src, { investors:null, boards:st.board === 'All' ? null : [st.board], movers:20, sellers:20, max:40 });
    return { buyers:[...r.movers, ...r.fill], sellers:r.sellers } };
  const algoWhy = () => { const ref = M.algo; if (!ref || ref.locked) return ref?.reason || 'EDGE algo is not published for this ticker.';
    if (!ref.files?.length) return 'EDGE algo is not computed for this ticker.'; if (ref.status && ref.status.state !== 'ok') return ref.status.reason || 'EDGE algo has no members for this ticker.'; return R.algoErr };
  async function algoData(): Promise<AlgoData | null> {
    if (R.algo) return R.algo; const ref = M.algo; if (!ref?.files?.length) return null;
    try { const rf = ref.files.find(f => f.part === 'recent'), of = ref.files.find(f => f.part === 'older');
      const recent = await download({ url:rf!.url, sha:rf!.sha256, bytes:rf!.bytes, name:'algo/recent' }) as unknown as AlgoPart;
      const older = of ? await download({ url:of.url, sha:of.sha256, bytes:of.bytes, name:'algo/older' }) as unknown as AlgoPart : null;
      R.algo = joinParts(recent, older); return R.algo }
    catch { R.algoErr = 'The EDGE algo file could not be read. Reload the page to try again.'; return null }
  }
  async function addEdge(kind: 'inv' | 'fol' | 'abs') {
    if (kind === 'inv') { const { buyers, sellers } = ruleLists(), add = nextRulePicks(st.lines, buyers, sellers);
      if (!add.length) { znote.textContent = 'The Broker Inventory rule has no further broker in this period'; return }
      setLines([...st.lines, ...add.map(b => ({ b, s:'B' as Side, a:'A' as const }))]); return }
    const d = await algoData(), [, t1] = tableSpan(), p = d ? pickAt(d.picks, B().dates[t1]) : null;
    if (!d || !p || p.status !== 'ok') { znote.textContent = d ? `EDGE algo chose no members on or before ${day(B().dates[t1])}` : algoWhy(); return }
    const add = nextMembers(st.lines, kind === 'fol' ? p.F : p.A, kind === 'fol' ? 'Follower' : 'Absorber');
    if (!add.length) { znote.textContent = `Every ${kind === 'fol' ? 'follower' : 'absorber'} of that pick is drawn already`; return }
    setLines([...st.lines, ...add]);
  }

  /* ---------------------------------------------------------------- keys: Alt+B and Esc ------------------------------ */
  const onKey = (e: KeyboardEvent) => {
    if (!e.altKey || e.ctrlKey || e.metaKey || e.code !== 'KeyB' || !o.inFront()) return;
    const t = e.target as HTMLElement | null; if (t && (/^(INPUT|SELECT|TEXTAREA)$/.test(t.tagName) || t.isContentEditable)) return;
    e.preventDefault(); e.stopImmediatePropagation(); if (!e.repeat) startPick();
  };
  document.addEventListener('keydown', onKey, true);
  setEscHook(() => { const s = escStep({ picking:R.picking, menu:!!R.pop, pick:!!R.pick, lock:lockKeys().size > 0 });
    if (s === 'cancel-pick') pickObj.cancel(); else if (s === 'close-menu') closePop(); else if (s === 'clear-pick') { R.pick = null; R.tKey = ''; paint(); table() } else if (s === 'clear-lock') lockClear();
    return s !== null });

  /* ---------------------------------------------------------------- render -------------------------------------------- */
  const empty = (t: string) => { hosts.forEach(h => { h.querySelector(':scope > svg')?.remove() }); R.geo = []; tg2.innerHTML = `<p class="iw-empty">${t}</p>`; foot.textContent = ''; scopeEl.textContent = ''; znote.textContent = '' };
  let shown = '';
  function render() {
    if (dead) return;
    if (!S.ready()) { chips(); empty(spin('Loading')); return }
    if (!N()) { chips(); empty('No broker data for this ticker'); return }
    if (!seeded) seed();
    /* a broker the user picked elsewhere (a click in Broker summary, Top brokers or the panel's list) joins as Both; the ones the
       panel's Auto-pick adds as the chart moves do not (the window keeps its own list and view) */
    const now = new Set(S.invSel), added = [...now].filter(b => !panelSeen.has(b) && !S.isAuto(b) && !st.lines.some(l => l.b === b)); panelSeen = now;
    if (added.length) { st.lines = [...st.lines, ...added.map(b => ({ b, s:'B' as Side }))]; save() }
    ensureData(); pxSeg();
    const sig = `${B().dates.length}|${B().label}`; if (shown !== sig) { shown = sig; toHome(); R.pick = null }
    if (!R.z || R.home) toHome();
    chips(); paint(); R.tKey = ''; table();
  }
  return {
    /* D3 (the check of 2026-12-23): Ctrl+click adds the broker whatever this window's own list was: also one taken off here before,
       or picked in the panel earlier (render's rule takes only brokers new to the panel's list) */
    join:(b: string) => { st.lines = joinLine(st.lines, b); save(); R.tKey = ''; render() },
    render,
    /* the main chart's crosshair (C8): the day's line and date chip, while the pointer is not in this window's chart */
    cross:(d: string | null) => { if (R.hovering || !R.z) return; const k = d ? B().dates.indexOf(d.slice(0, 10)) : -1, [v0, v1] = inView(); crossAt(k >= v0 && k <= v1 ? k : null) },
    destroy:() => { dead = true; document.removeEventListener('keydown', onKey, true); document.removeEventListener('pointerdown', outside, true); setEscHook(null); offLock(); closePop(); BROKER_COLORS.release('invwin') }
  };
}
export { keyCode };
