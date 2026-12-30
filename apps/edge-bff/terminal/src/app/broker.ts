/* RIGHT PANEL — Broker activity (reference lines 3685-3985). The fixture is the reference's dummy history built around
   a real BBCA day; live data is the published broker summary of the ticker (the last sessions in its files). */
import { A_MARK } from './autoMark';
import type { Ctx } from './context';
import { askLocked } from './locked';
import { $, foldedAtStart, keyOf, minus, nfCompact, pct, rightFold, row, spin, store, tickCompact, visibleBars } from './context';
import { closeRangeCalendar, longDay, openRangeCalendar } from '../ui/calendar';
import { aggregate, avgPrice, fdQuadrant, fdShown, fdSplit, FD_QUADRANTS, SPLIT_LEGEND, splitFill } from '../data/brokerAgg';
import { atLeast } from '../calc/flow';
import FLOW_REG from '../data/flowRegistry.json';
import { fdCross, fdPct, mapLimit, mapPlot, mapReadout, quadrantTag, type MapGeo, type MapPoint, type MapWin } from './fdMap';
import { dateFormat, numberFormat } from '../data/intlCache';
import { NO_AUTO, addBroker, autoOff, autoOn, drawnList, dropBroker, growList, isAuto, isKept, keepBroker, unkeepBroker, listFollower, pickDays, pickInventory, repick, sameList, setBrokers, type GrowList, type PriceDays } from '../data/invPick';
import { followPointer } from './viewFollow';
import { drawOnce, restTimers, seenOnly } from './firstView';
import { lifeId, onEveryDispose } from './life';
import { BROKER_COLORS, INV_PALETTE, brokerColor } from '../data/brokerColors';
import { applySpot, bindLockEsc, lockByClick, lockKeys, lockOnly, lockSet, lockToggle, nearestLine, setSpot, spotByPointer } from './invSpot';
import { isAside, markFloating } from '../ui/aside';
import { dailyCloses } from '../data/invWindow';
import { axHover, dateZoom, scatterZoom, winTicks, zoomSync, EASE_MS, type DWin } from '../../../shared/chart-zoom';
import { smoothDraw } from '../../../shared/smooth-scatter';
import { evenTable } from '../../../shared/table-fit';
/* the refresh icon of a right-panel chart that zoomed: back to the main chart's view (CHART_INTERACTIONS.md) */
const REFRESH_ICON = '<svg width="13" height="13" viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M13.5 8a5.5 5.5 0 1 1-1.6-3.9"/><path d="M13.5 2.5v3.2h-3.2"/></svg>';

/* EXEC-TERMINAL-FLOW-IND (user 2026-10-30: "Kita pakai B dulu ya which B: pakai batas Screener (6/10%), default Top 3"),
   live: the Bandar panel's verdict is the agreed bandar balance, Bandar Balance · % (FL24); its levels and Top N are read
   from FL24's defaults in flowRegistry.json, so the panel and the indicator never disagree */
const FL24 = (FLOW_REG as any).indicators.find((i: any) => i.id === 'FL24');
const FL24_DEF = (k: string) => FL24.params.find((q: any) => q.key === k).default;
export const BANDAR_LEVELS = String(FL24_DEF('levels')).split(/[,;\s]+/).map(Number).filter(x => x > 0).sort((a, b) => a - b);
/* EXEC-REFINE-23DEC D12 (UD520 A, the user 2026-12-23: "and it should be by default"; mockup d12b): the empty room after the last
   date of the right panel's Broker inventory chart, in sessions, for `n` sessions shown: 12 % of the plot. With the last
   `after` broker sessions out of the chart's view it shrinks by as many, so it closes as the chart moves back, not at once */
export const invRoom = (n: number, after: number) => Math.max(0, n * 0.12 / 0.88 - Math.max(0, after));
const LINE_HINT = 'Ctrl/Cmd + click: also a line on the price chart';
export const BANDAR_TOP = Number(FL24_DEF('top'));
/** the agreed verdict of a bandar balance r (a share of the traded value, 0.07 = 7%) */
export function bandarVerdict(r: number): [string, string] {
  const a = Math.abs(r) * 100, [acc, big] = BANDAR_LEVELS;
  if(!atLeast(a, acc)) return ['Neutral', 'neu'];
  return [`${atLeast(a, big) ? 'Big ' : ''}${r > 0 ? 'Acc' : 'Dist'}`, r > 0 ? 'acc' : 'dist'];
}

/** EXEC-BANDAR-MERGE (user 2026-11-01: "Pakai opsi 10 ya Tarik tambang"): the Bandar detector's sums inside Top brokers.
    `list`: each broker's buy and sell value over the period (one board filter, all investors); the N largest net buyers
    and the N largest net sellers (ties by code A-Z), their sums, the net, the ratio to the period's total buy value and
    the FL24 verdict. Ratio 0 and Neutral when nothing was bought. */
export function bandarBalance(list: { b: string; bv: number; sv: number }[], n: number) {
  const nets = list.map(o => ({ b:o.b, n:o.bv - o.sv }));
  const byCode = (x: { b: string }, y: { b: string }) => x.b < y.b ? -1 : x.b > y.b ? 1 : 0;
  const buyers = nets.filter(x => x.n > 0).sort((x, y) => y.n - x.n || byCode(x, y)).slice(0, n);
  const sellers = nets.filter(x => x.n < 0).sort((x, y) => x.n - y.n || byCode(x, y)).slice(0, n);
  const buy = buyers.reduce((t, x) => t + x.n, 0), sell = -sellers.reduce((t, x) => t + x.n, 0);
  const total = list.reduce((t, o) => t + o.bv, 0), ratio = total > 0 ? (buy - sell) / total : 0;
  return { buyers:buyers.map(x => x.b), sellers:sellers.map(x => x.b), buy, sell, net:buy - sell, total, ratio, verdict:bandarVerdict(ratio) };
}

/** the rows of a period, summed per broker for one investor type (the board is the caller's) */
export type AggOf = (f: number, t: number, inv: string) => { b: string; bv: number; sv: number }[];
export interface FdPoint { f: number; t: number; x: number; y: number; r: number; total: number; nf: number; nd: number }   // nf, nd: the parts in Rupiah
/** the Foreign × Domestic point of the sessions f..t (EXEC-BROKER-INV-PANEL): the Top `n` net buyers and sellers of all
    investors (the verdict's groups), their net split into foreign (x) and domestic (y) transactions, in % of the period's
    total buy value; x + y = r, the verdict's ratio. One formula for the panel's map and the window's trail. */
export function fdAt(agg: AggOf, f: number, t: number, n: number): FdPoint {
  const net = (inv: string) => new Map(agg(f, t, inv).map(o => [o.b, o.bv - o.sv]));
  const fm = net('Foreign'), dm = net('Domestic'), bal = bandarBalance(agg(f, t, 'All'), n);
  const sp = fdSplit(bal.buyers, bal.sellers, new Map([...new Set([...fm.keys(), ...dm.keys()])].map(b => [b, { d:dm.get(b) || 0, f:fm.get(b) || 0 }])), bal.total);
  return { f, t, x:sp.rf * 100, y:sp.rd * 100, r:sp.ratio * 100, total:bal.total, nf:sp.net.f, nd:sp.net.d };
}
/** EXEC-FD-WINDOW (user 2026-11-07: "Peta + jejak 20 sesi (opsi 2) dan ada toggle ... Tabel penggerak per sesi (opsi A)";
    "pake seperti HTML terlampir"): the trail, one point per session for the last `span` sessions up to `end`, each the
    period of `len` sessions ending there (a rolling period). A session with fewer than `len` sessions before it starts no
    point; when none can, the one point is the sessions 0..end. Oldest first. */
export function fdTrail(agg: AggOf, end: number, len: number, span: number, n: number): FdPoint[] {
  const out: FdPoint[] = [];
  for (let e = Math.max(len - 1, end - span + 1); e <= end; e++) out.push(fdAt(agg, e - len + 1, e, n));
  return out.length || end < 0 ? out : [fdAt(agg, 0, end, n)];
}

/** EXEC Top brokers 1A (user 2026-11-06: "ada keterangan apakah ini Big accum, accum, normal or what"; "1A"): the verdict
    as a five-step ladder, Big Dist · Dist · Neutral · Acc · Big Acc, the step the ratio falls in marked, the levels written
    under the steps (FL24's ±6% and ±10%) and a pin at the ratio (±15% fills the ladder). The levels come from the verdict
    rule itself (BANDAR_LEVELS), not a second list. */
export function verdictLadder(ratio: number): string {
  const [acc, big] = BANDAR_LEVELS.map(v => v / 100), steps: [string, string][] =   // the levels are percent (6, 10); the ratio a share
    [['Big Dist', 'dist big'], ['Dist', 'dist'], ['Neutral', 'neu'], ['Acc', 'acc'], ['Big Acc', 'acc big']];
  const [cur, vc] = bandarVerdict(ratio), lim = Math.max(big * 1.5, 0.15), x = Math.max(0, Math.min(100, 50 + ratio / lim * 50));
  const pos = (v: number) => (50 + v / lim * 50).toFixed(2);
  const edges = [-lim, -big, -acc, acc, big, lim];
  /* EXEC-RP-LOOK-2 R9 (user 2026-11-08: "tool tipnya sederhana saja -7.31 - Dist (with red badge)"): the tooltip is the
     ratio and the verdict as its coloured badge, nothing else (the formula is no longer in it); the same on every step */
  const pct = `${ratio > 0 ? '+' : ''}${minus((ratio * 100).toFixed(2))}%`;
  const tip = `${pct} · &lt;span class=&quot;tag ${vc}${/^Big /.test(cur) ? ' big' : ''}&quot;&gt;${cur}&lt;/span&gt;`;
  return `<div class="acc-ladder" data-tip="${tip}" role="img" aria-label="Verdict ${cur}: ${minus((ratio * 100).toFixed(2))}% of total buy">`
    + `<div class="acc-steps">${steps.map(([t, c], k) => `<span class="st-${c.replace(' ', '-')}${t === cur ? ' on' : ''}" style="left:${pos(edges[k])}%;width:${(+pos(edges[k + 1]) - +pos(edges[k])).toFixed(2)}%">${t}</span>`).join('')}`
    + `<i class="acc-pin" style="left:${x.toFixed(1)}%"></i></div></div>`;
    /* R10 (user 2026-11-08: the boxed area "di remove saja"): the level labels under the steps are gone */
}

/** four to seven round tick values covering lo..hi (Broker inventory y-axis, EXEC-TERMINAL-PANELS-2 C) */
export function niceTicks(lo: number, hi: number): number[] {
  const span = (hi - lo) || 1, raw = span / 6, mag = 10 ** Math.floor(Math.log10(raw));
  const step = [1, 2, 2.5, 5, 10].map(m => m * mag).find(x => x >= raw)!;
  const out: number[] = [];
  for(let k = Math.ceil(lo / step); k * step <= hi + step * 1e-9; k++) out.push(k === 0 ? 0 : k * step);
  return out;
}

/** the Broker inventory colours (the panel and FL23 draw up to 7 brokers, FL52 up to 10, user 2026-11-08): the default
    colour of each line slot of FL23 and FL52. Since EXEC-TERMINAL-REFINE R4 a broker's colour is its own, not its place in a
    list (data/brokerColors.ts brokerColor); the slots' defaults give way to it (app/indicators.ts invColors) */
export const INV_COLORS = INV_PALETTE;
/* R4: a page built again (a timeframe or ticker switch) lets go of every list; the brokers keep their remembered colours */
onEveryDispose(() => BROKER_COLORS.clear());

export function initBroker(ctx: Ctx) {
  const { M, ws, showStTip, hideStTip, tipHtml, makeFilter } = ctx;
  if(M.hide.bandar) ($('brokerPanel').querySelector('.st[data-sec="bd"]') as HTMLElement).hidden = true;   // a page that hides it (none since EXEC-TERMINAL-FLOW-IND)
  const rpAside = $('brokerPanel');
  /* RF35 (ui/aside.ts): the panel is a floating surface where it is the drawer over the chart (1100 px and below); beside the
     chart it overlaps nothing, so a pick on the chart leaves it alone */
  markFloating(rpAside);
  // panel state kept across redraws (declared before the first draw below can run)
  const live = M.mode === 'live';
  const kept: Record<string, { bn: string; f: string; t: string }> = {};      // each panel's period, by date
  const topKept = Number(store.get('ml.acc.top'));
  /* EXEC-IHSG-FLOW (user 2026-11-03: "B", "Sembunyikan"): an index's broker rows are the market aggregate, so its panels
     show Rupiah only: no Lot and no Avg in Broker summary, Broker inventory in Value without the Lot button */
  const IDX = !!M.index;
  /* EXEC-FLOW-PANE-FILTERS 2A (user 2026-11-06: "semua board ... defaultnya adalah Regular"): live panels start on the
     Regular board; the fixture keeps All (the reference's 1:1 check) */
  const BOARD0 = live ? 'Regular' : 'All';
  const RS = { d:0, inv:'All', board:BOARD0, mode:'net', more:false, accSide:'buy', accBoard:BOARD0, accN:[3, 5, 10].includes(topKept) ? topKept : BANDAR_TOP, bdN:live ? BANDAR_TOP : 5, broker:null, invUnit:IDX ? 'value' : 'lot', invInv:'All', invBoard:BOARD0, fdBoard:BOARD0,
    fdN:[3, 5, 10].includes(Number(store.get('ml.fd.top'))) ? Number(store.get('ml.fd.top')) : 3 };
  if(live){
    $('bdTop').querySelectorAll('button').forEach((b: any) => b.classList.toggle('active', +b.dataset.n === RS.bdN));
    $('bdHint').textContent = `Top ${RS.bdN}`;
  }
  const invSel = new Set<string>();                                 // brokers drawn in Broker inventory (max INV_MAX)
  /* EXEC-INV-AUTO (user 2026-12-07: "Saat ini total ada 5 by default, but we can make it 7"; Q1 = B): live, up to 7
     brokers, the default 4 movers + 3 sellers; the fixture keeps the reference's 5 (1:1 check) */
  const INV_MAX = live ? 7 : 5;
  /* EXEC-TERMINAL-POPOUT: the panel and its windows share the inventory brokers and the highlighted broker; a change
     redraws the panel (when drawn) and every open window */
  const listeners: (() => void)[] = [];
  let panelRefresh = () => {};
  /* the windows follow every change of the inventory list */
  const notify = () => listeners.forEach(fn => fn());
  const redraw = () => { if(rendered) panelRefresh(); notify() };
  const brokerCodes = () => { const B = M.broker, s = new Set<string>(); for(let d = 0; d < B.dates.length; d++) for(const r of B.rows(d)) s.add(r[0]); return [...s].sort() };
  /* EXEC-INV-AUTO (user 2026-12-07, Q1 = B "4 penggerak + 3 penjual"; 3 + 2 since the user 2026-12-07, "1A OK") and EXEC-TERMINAL-INV-UI (B: "Tetap hormati daftar
     tersimpan + kalau bergeser ... will auto add"; "A, ketiganya"): live, the list is the brokers the user put on it
     (kept) and the brokers the rule added (marked auto): each time the chart's view settles (500 ms after it stopped
     moving, or 1 s after the last move while a pointer is still held: data/invPick.ts listFollower) or the investor or
     board choice changes, the period's 4 movers (net buyers whose buying moved with the price,
     Broker P&L's Corr.) and 3 largest net sellers (data/invPick.ts) not on the list and not taken off are added, until 7.
     The auto mark keeps an added broker; × takes a broker off (not added again); Auto takes the added ones off and adds
     the rule's brokers of the view again. */
  /* EXEC-FEATURE-ADD-17DEC FA6: the daily closes from the one reader of every broker figure (data/invWindow.ts dailyCloses:
     the daily sessions' closes first, whatever the chart's timeframe) */
  let closesMemo: { k: unknown; v: PriceDays } | null = null;
  const priceDays = (): PriceDays => {
    const k = M.dailyClose || M.intraday || ctx.closes;
    if(closesMemo?.k !== k) closesMemo = { k, v:dailyCloses(M, ctx) };
    return closesMemo.v;
  };
  /** the default brokers of the sessions from..to (dates) on an investor and board choice (null: every one) */
  const autoPick = (from: string, to: string, investors: string[] | null, boards: string[] | null): string[] => {
    const B = M.broker; if(!B.dates.length || from > to) return [];
    return pickInventory(pickDays(B.dates, B.rows, from, to), priceDays(), { investors, boards }).codes;
  };
  /** the chart's sessions in view: the first candle's session to the last candle's last session (the panel's period) */
  const viewSpan = (): [string, string] | null => {
    if(!ctx.N) return null;
    const [a, b] = visibleBars(ctx.chart.timeScale().getVisibleLogicalRange(), ctx.N);
    return [ctx.dates[a].slice(0, 10), ctx.endDates[b] || ctx.dates[b].slice(0, 10)];
  };
  /** the rule's brokers of the sessions in view, on the panel's choice (null: no view yet) */
  const viewPicks = (): string[] | null => {
    const sp = viewSpan(); if(!sp || !M.broker.dates.length) return null;
    return autoPick(sp[0], sp[1], RS.invInv === 'All' ? null : [RS.invInv], RS.invBoard === 'All' ? null : [RS.invBoard]);
  };
  /* the list (live): saved and added brokers (data/invPick.ts GrowList); invSel is the list drawn, the set the panel, its
     windows and the broker filter read */
  let inv: GrowList = { saved:[], auto:NO_AUTO };
  const setInv = (l: GrowList): boolean => {
    inv = l; const now = drawnList(l, INV_MAX), was = [...invSel];
    invSel.clear(); now.forEach(c => invSel.add(c));
    BROKER_COLORS.hold('panel', now);                               // R4: the brokers keep their colours (data/brokerColors.ts)
    if(!RS.broker && now.length) RS.broker = now[0];
    return !sameList(was, now);
  };
  /** the rule's brokers of the view added to the list; true when it changed */
  const growInv = (): boolean => { const picks = viewPicks(); return !!picks && setInv(growList(inv, picks, INV_MAX)) };
  /* a timer of a page built again in place (a timeframe switch, app/life.ts) does nothing */
  const life = lifeId(), invAuto = listFollower(() => { if(life === lifeId() && ready && growInv()) redraw() });
  /** a change the user made, one step of the chart's undo timeline (the list before and after, with its kinds) */
  const userInv = (l: GrowList) => {
    const before = inv; setInv(l); redraw();
    const after = inv; if(before === after) return;
    ctx.Hist?.push({ undo:() => { setInv(before); redraw() }, redo:() => { setInv(after); redraw() } });
  };
  /* invSel changed outside (the Broker filter, a window's list or ×): who left is taken off, who came is the user's */
  const changed = () => { if(!live) return redraw(); const codes = [...invSel]; invSel.clear(); drawnList(inv, INV_MAX).forEach(c => invSel.add(c)); userInv(setBrokers(inv, codes, INV_MAX)) };
  /* Auto: the brokers marked auto (and the ones taken off) emptied, the rule's brokers of the view added again */
  const resumeAuto = () => userInv(repick(inv, viewPicks() || [], INV_MAX));
  // no broker chosen: live, the rule above; the fixture, the three biggest net accumulators of the last 20 sessions
  const ensureDefaults = () => {
    const n = M.broker.dates.length;
    if(live && n) growInv();
    if(invSel.size || !n) return;
    // EXEC-QA5-FIX (S-13): on the inventory's own investor and board choice (live: Regular), as its hint says
    const top = aggregate(M.broker.rows, Math.max(0, n - 20), n - 1, live ? RS.invInv : 'All', live ? RS.invBoard : 'All').sort((a,b) => (b.bv-b.sv)-(a.bv-a.sv)).slice(0,3);
    top.forEach(o => invSel.add(o.b)); RS.broker = top.length ? top[0].b : brokerCodes()[0] ?? null;
  };
  ctx.brokerShared = { invSel, max:INV_MAX, colors:INV_COLORS, color:brokerColor, changed, ensureDefaults, brokers:brokerCodes, autoPick, isAuto:(b: string) => live && isAuto(inv, b), keep:(b: string) => { if(live) userInv(keepBroker(inv, b)) },
    isKept:(b: string) => live && isKept(inv, b), unkeep:(b: string) => { if(live) userInv(unkeepBroker(inv, b)) },
    /* a pick that adds the broker: one of the user's (live: on a full list the oldest added broker makes room); one
       already on it only highlights it.
       RF38 (the user 2026-12-19): every pick path (the panel's sections, the pop-out windows, a legend box's broker, Inst vs
       Retail) also locks the broker's highlight in Broker inventory, the panel's section and its window (app/invSpot.ts, one
       lock for both): the picked broker is the only one locked; a second pick of it keeps it. The price chart's Broker
       Inventory box keeps its own highlight (UD405 "6 B"). Undo of a pick that added the broker gives back the list and the
       lock as they were before the click (redo adds and locks it again); a pick of a broker already on the list moves only
       the highlight, as a click on its chip does, and like that click is not a step of the undo timeline */
    pick(b, line = false){ const before = [...invSel], was = inv, lockWas = [...lockKeys()]; RS.broker = b;
      if(!invSel.has(b)){ if(live) setInv(addBroker(inv, b, INV_MAX)); else { if(invSel.size >= INV_MAX) invSel.delete(invSel.values().next().value!); invSel.add(b) } }
      lockOnly(b); redraw(); const now = inv;
      /* one undo step with the indicators that follow the picks (user 2026-11-08); undo brings back the list's kinds too */
      ctx.Ind?.brokerPicked?.(b, { before, after:[...invSel], restore:codes => { if(live) setInv(codes === before ? was : now); else { invSel.clear(); codes.forEach(c => invSel.add(c)) }
        if(codes === before) lockSet(lockWas); else lockOnly(b); redraw() } }, line);
      if(line) ctx.invWindowAdd?.(b) },
    listen:fn => { listeners.push(fn) }, ready:() => ready, selected:() => RS.broker };
  let applyChartRange = (_f: string, _t: string) => {};
  /* EXEC-TERMINAL-BS-SIDE (user 2026-10-28: "Bisa nggak dibuatkan shortcut seperti alt apa kek? ... tombol select on
     chart buat lihat broker summary keluar"; "Alt+B sama persis dengan menekan Custom → Select on chart di panel kanan"),
     live: Alt+B starts choosing a period on the chart for the right panel's four panels, then shows Broker summary.
     Not while typing, and not before the broker data has come. Pop-out windows keep their own Custom button. */
  const showBS = () => {
    if($('workspace').classList.contains('right-collapsed')) $('rpExpand').click();
    const sec = $('bsBody').closest('.st') as HTMLElement | null;
    if(sec?.classList.contains('collapsed')) (sec.querySelector('.st-head') as HTMLElement).click();
    /* EXEC-TERMINAL-LOOK-2 (user 2026-11-06: "once alt B sudah selected custom timeframe, maka panel kanan otomatis ke
       scroll ke atas"): the panel's scrolling column goes back to its top, Broker summary from its title */
    let sc = sec?.parentElement || null;
    while(sc && !(/(auto|scroll)/.test(getComputedStyle(sc).overflowY) && sc.scrollHeight > sc.clientHeight)) sc = sc.parentElement;
    if(sc) sc.scrollTo({ top:0, behavior:'smooth' }); else sec?.scrollIntoView({ block:'start', behavior:'smooth' });
  };
  if(live) document.addEventListener('keydown', (e: any) => {
    if(!e.altKey || e.ctrlKey || e.metaKey || e.code !== 'KeyB' || e.repeat || !ready) return;
    // 3e (the 3e checker TL-2): Alt+B asks the lock box while broker data is closed (main.ts lockedPage)
    if((ctx.M.lockedData || []).includes('broker')) { e.preventDefault(); askLocked({ kind:'feature', id:'terminal.dataset:broker', name:'Broker data' }); return }
    if(/^(INPUT|SELECT|TEXTAREA)$/.test(e.target.tagName) || e.target.isContentEditable) return;
    e.preventDefault(); closeRangeCalendar();
    /* EXEC-REFINE-23DEC D19 (UD542, the user 2026-12-23: "kalau saya OLTB [Alt+B], let's say, dari 29 Juli, sampai 29 Agustus, maka
       cukup broker overlay line yang di-show di rentan tanggal itu saja"): the Broker Inventory lines on the chart take it too */
    ctx.selectRangeOnChart((f, t) => { showBS(); applyChartRange(f, t); ctx.Ind?.periodPicked?.(f, t) });   // a collapsed panel draws itself on opening
  });
  /* EXEC-TERMINAL-PANELS-2 C: Broker inventory follows the chart (its visible range and its crosshair), live */
  let invFollow: (() => void) | null = null, invOnCross: ((t: string | null) => void) | null = null, invTimer: any = 0;
  /* the live chart's own window (EXEC-UD188-PANELS): followed view, zoom, Y stretch */
  /* day: the session date of a broker index, from the drawing's own broker answer. The gestures are bound once per chart and
     the panel is drawn again when the whole history comes after the recent years (EXEC-BROKER-FULL), so they read the dates
     here, never from the first answer they were bound with (it put the main chart's crosshair on the wrong day) */
  let IG: { P: { L: number; R: number; T: number; B: number }; f: number; n: number; z: DWin; show: (i: number | null, my?: number) => void; day: (k: number) => string; near: (i: number, my: number) => string | null } | null = null;
  /* `base`: the dates the panel shows while it follows (the chart's view, or the panel's whole range before the chart has
     told it its view): the default the refresh icon gives back and the one atView compares with (UD188: compared with the
     chart's view alone, the first drawing, made before the chart's view came, counted as zoomed and showed the icon) */
  const IZ: { z: DWin | null; F: DWin | null; view: DWin | null; base: DWin | null; follow: boolean; yAuto: boolean; lastY: number[] | null; autoNow: number[] | null; dates: string[] | null; mode: 'pan' | 'zoom' } = { mode:'zoom', z:null, F:null, view:null, base:null, follow:true, yAuto:true, lastY:null, autoNow:null, dates:null };
  /* ERRORS M683: the panel's drawing of the broker answer now on screen. The gestures are bound once (below) but the panel is
     drawn again for every broker answer (EXEC-BROKER-FULL: the recent years, then the whole history), each with its own
     dates; the gestures call this, never the drawing they were bound with (a stretch of the Y axis drew with the first
     answer's 440 days a window kept in the whole history's 2,610: "no broker data in view") */
  let invRender: () => void = () => {};
  if(live){
    /* EXEC-TERMINAL-LAG (user 2026-10-29: "slide cross hair di main chart ... sangat laggy"): redrawn once the chart stops
       moving for a moment, not on every frame of a drag (each redraw sums every broker day of the view) */
    ctx.chart.timeScale().subscribeVisibleLogicalRangeChange(() => { restTimers.clear(invTimer); invTimer = restTimers.set(() => invFollow?.(), 120); if(ready) invAuto.moved() });
    followPointer(invAuto);                                         // EXEC-INV-AUTO: chosen again once the view has settled
    ctx.onCross(i => invOnCross?.(i === null ? null : String(ctx.dates[i])));
  }
  const RIGHT_MIN = 260, RIGHT_MAX = 520;
  let rightW = parseInt(store.get('ml.broker.w'),10) || 0;
  const clampR = w => Math.max(RIGHT_MIN, Math.min(RIGHT_MAX, Math.round((ws.clientWidth||1400)*.4), w));
  const applyRightW = () => {
    if(rightW && !ws.classList.contains('right-collapsed')) ws.style.setProperty('--right-w', rightW+'px');
    else ws.style.removeProperty('--right-w');
  };
  const setRightCollapsed = c => {
    ws.classList.toggle('right-collapsed', c);
    applyRightW();
    $('rpCollapse').setAttribute('aria-expanded', String(!c));
    $('rpExpand').setAttribute('aria-expanded', String(!c));
    rightFold.put(c?'1':'0');
    if(!c) renderWhenReady();
  };
  /* audit U13 (user 2026-11-08: "tambahkan laci"): where the layout has no room for the panel (1100 px and below) it opens as
     a drawer over the chart from the toolbar's Broker activity button; », Esc or a click outside closes it */
  const drawerMode = () => matchMedia('(max-width:1100px)').matches;
  const setDrawer = (open: boolean) => {
    ws.classList.toggle('rp-drawer', open); $('rpDrawerBtn').setAttribute('aria-expanded', String(open));
    if(open) { if(ws.classList.contains('right-collapsed')) setRightCollapsed(false); renderWhenReady(); ($('rpCollapse') as HTMLElement).focus({ preventScroll:true }) }
  };
  /* a window opened from the drawer lay under it: the drawer makes way, and comes back when the last window has gone */
  let gaveWay = false;
  document.addEventListener('fwopen', () => { if(drawerMode() && ws.classList.contains('rp-drawer')) { setDrawer(false); gaveWay = true } });
  document.addEventListener('fwclose', () => { if(gaveWay && !document.querySelector('.fw')) { gaveWay = false; if(drawerMode()) setDrawer(true) } });
  $('rpDrawerBtn').onclick = () => { gaveWay = false; setDrawer(!ws.classList.contains('rp-drawer')) };
  document.addEventListener('keydown', (e: KeyboardEvent) => { if(e.key === 'Escape' && ws.classList.contains('rp-drawer') && !document.querySelector('.fw, .idlg-back:not([hidden])')) { setDrawer(false); ($('rpDrawerBtn') as HTMLElement).focus() } });
  /* RF35: while the drawer is stepped aside for a pick on the chart, a press on the chart is the pick's: the drawer comes back */
  document.addEventListener('pointerdown', (e: PointerEvent) => { const t = e.target as HTMLElement;
    if(ws.classList.contains('rp-drawer') && !isAside(rpAside) && !t.closest('#brokerPanel, #rpDrawerBtn, .fw, .rc-pop, .cs-pop, .st-tip, .idlg-back, .lay-pop')) setDrawer(false) });
  addEventListener('resize', () => { if(!drawerMode() && ws.classList.contains('rp-drawer')) setDrawer(false) });
  $('rpCollapse').onclick = () => { if(drawerMode() && ws.classList.contains('rp-drawer')) { setDrawer(false); return } setRightCollapsed(true) };
  $('rpExpand').onclick = () => setRightCollapsed(false);
  /* EXEC-TERMINAL-UI-1026 U5: live, the panel starts closed and is filled when it is opened (the user's last choice is
     remembered); the fixture keeps the reference's open panel */
  let ready = !M.later, rendered = false;
  /* UD601 step 4: drawn only while its sections show (folded, on Watchlist or Alerts, the closed drawer: when they come back) */
  const renderSeen = seenOnly($('rightScroll'), () => { if(!ready || rendered) return; rendered = true; renderData() });
  function renderWhenReady() { renderSeen() }
  /* EXEC-TERMINAL-PANELS B1, EXEC-BROKER-FULL: the panel gets the recent broker years first and the whole history after them; a second
     answer redraws it with the user's choices (periods by date, filters, picked brokers) kept */
  ctx.setBrokerPanelData = broker => { M.broker = broker; ready = true; rendered = false;
    drawOnce('Broker activity', () => { ensureDefaults(); renderWhenReady(); listeners.forEach(fn => fn()) }, () => ctx.brokerPanelFailed?.());
    ctx.refreshFlowIndicators?.() };
  ctx.brokerPanelFailed = () => {
    $('rpSub').textContent = `${M.broker.label} · broker data could not be loaded`;
    ['bsBody','accBody','fdBody','invBody', ...(M.hide.bandar ? [] : ['bdBody'])].forEach(id => { const el = document.getElementById(id); if(el) el.innerHTML = '<div class="rp-empty">Broker data could not be loaded. Reload the page to try again.</div>' });
  };
  if(M.later){
    $('rpSub').textContent = `${M.broker.label} · loading`;
    // the hidden Bandar section gets no ring: nothing would ever replace it
    ['bsBody','accBody','invBody', ...(M.hide.bandar ? [] : ['bdBody'])].forEach(id => { $(id).innerHTML = `<div class="rp-empty">${spin('Loading')}</div>` });
  }
  setRightCollapsed(foldedAtStart('broker', !!M.later));          // ERRORS M821: main.ts drawRights's rule
  {
    const rz = $('rpResize');
    const setW = w => { rightW = clampR(w); applyRightW() };
    /* the panel's own width: the aside also holds the rail at its right edge (EXEC-TERMINAL-ALERTS A6, app/rail.ts; the grid
       column is --right-w plus --rail-w), which a drag or a key must not add to the panel (it jumped 44 px wider) */
    const ownW = () => rpAside.getBoundingClientRect().width - (parseFloat(getComputedStyle(ws).getPropertyValue('--rail-w')) || 0);
    rz.addEventListener('pointerdown', e => {
      e.preventDefault(); rz.setPointerCapture(e.pointerId);
      const x0 = e.clientX, w0 = ownW();
      ws.classList.add('resizing'); rz.classList.add('active');
      const mv = ev => setW(w0 - (ev.clientX - x0));
      const up = () => { rz.removeEventListener('pointermove', mv); rz.removeEventListener('pointerup', up); rz.removeEventListener('pointercancel', up);
        ws.classList.remove('resizing'); rz.classList.remove('active'); store.set('ml.broker.w', String(rightW)) };
      rz.addEventListener('pointermove', mv); rz.addEventListener('pointerup', up); rz.addEventListener('pointercancel', up);
    });
    rz.addEventListener('dblclick', () => { rightW = 0; applyRightW(); store.set('ml.broker.w','0') });
    rz.addEventListener('keydown', e => {
      const cur = ownW();
      if(e.key==='ArrowLeft'){ setW(cur+16); e.preventDefault() } else if(e.key==='ArrowRight'){ setW(cur-16); e.preventDefault() }
      else if(e.key==='Home'){ setW(RIGHT_MAX); e.preventDefault() } else if(e.key==='End'){ setW(RIGHT_MIN); e.preventDefault() }
      store.set('ml.broker.w', String(rightW));
    });
  }
  rpAside.addEventListener('pointermove', e => {
    if(e.target.closest('.own-tip')) return;                         // a chart that drives its own tooltip (CHART_INTERACTIONS.md)
    const t = e.target.closest('[data-tip]');
    t ? showStTip(e.clientX, e.clientY, tipHtml(t.dataset.tip)) : hideStTip();
  });
  rpAside.addEventListener('pointerleave', hideStTip);
  $('rightScroll').addEventListener('scroll', hideStTip, {passive:true});
  /* QA M4 (2026-11-06): a map point's tooltip also on keyboard focus and on a tap (no hover on touch screens) */
  const tipAt = (el: Element) => { const r = el.getBoundingClientRect(); showStTip(r.right, r.top, tipHtml((el as HTMLElement).dataset.tip as string)) };
  rpAside.addEventListener('focusin', (e: any) => { const t = e.target.closest?.('.fdm-pt[data-tip]'); if(t) tipAt(t) });
  rpAside.addEventListener('focusout', (e: any) => { if(e.target.closest?.('.fdm-pt[data-tip]')) hideStTip() });
  rpAside.addEventListener('click', (e: any) => { const t = e.target.closest?.('.fdm-pt[data-tip]'); if(t) tipAt(t) });
  rpAside.addEventListener('keydown', (e: any) => { if(e.key === 'Escape' && e.target.closest?.('.fdm-pt')) hideStTip() });

  let rpSec = {};
  try{ rpSec = JSON.parse(store.get('ml.broker.sections') || '{}') || {} }catch(e){}
  rpAside.querySelectorAll('.st').forEach(sec => {
    const head = sec.querySelector('.st-head'), key = sec.dataset.sec;
    const apply = c => { sec.classList.toggle('collapsed', c); head.setAttribute('aria-expanded', String(!c)) };
    apply(!!rpSec[key]);
    head.onclick = () => { const c = !sec.classList.contains('collapsed'); apply(c); rpSec[key] = c; store.set('ml.broker.sections', JSON.stringify(rpSec)) };
  });

  function renderData() {
  // (body kept at its reference indentation: its template strings are the panel's markup, compared 1:1)
  /* ---- broker-summary history: fixture = the reference's last real day (BK_BASE) + 29 synthetic sessions before it;
          live = the last sessions of the published broker files ---- */
  const bkDates = M.broker.dates;
  const BK_DAYS = bkDates.length;
  const bkCat = M.broker.category;
  const bkRows = M.broker.rows;
  if(!BK_DAYS){                                                   // live: a ticker with no broker summary (an index)
    $('rpSub').textContent = `${M.broker.label} · no broker data`;
    ['bsBody','accBody','invBody','bdBody'].forEach(id => { $(id).innerHTML = `<div class="rp-empty">${live ? 'No broker data for this ticker' : 'Tidak ada data'}</div>` });
    if(live) ['bsHint','accHint','invHint','fdHint'].forEach(id => { const el = document.getElementById(id); if(el) el.textContent = '' });   // QA F9: no stale "5D net" 
    ['bsRange','accRange','invRange','bdRange'].forEach(id => { $(id).innerHTML = '' });
    return;
  }
  const bkAgg = (d, inv='All', board='All') => {
    const m = new Map();
    for(const r of bkRows(d)){
      if(inv!=='All' && r[1]!==inv) continue;
      if(board!=='All' && r[2]!==board) continue;
      const o = m.get(r[0]) || {b:r[0], bv:0, sv:0, bl:0, sl:0};
      o.bv += r[3]; o.sv += r[4]; o.bl += r[5]; o.sl += r[6]; m.set(r[0], o);
    }
    return [...m.values()];
  };
  const bkList = [...new Set(Array.from({ length:BK_DAYS }, (_, d) => bkRows(d).map(r=>r[0])).flat())].sort();
  // broker summary over a date range (from..to inclusive), summed per broker
  const bkAggRange = (f, t, inv, board) => {
    const m = new Map();
    for(let d=f; d<=t; d++) for(const o of bkAgg(d, inv, board)){
      const x = m.get(o.b) || {b:o.b, bv:0, sv:0, bl:0, sl:0};
      x.bv += o.bv; x.sv += o.sv; x.bl += o.bl; x.sl += o.sl; m.set(o.b, x);
    }
    return [...m.values()];
  };
  const netOf = o => o.bv - o.sv;
  const netLotOf = o => o.bl - o.sl;

  /* ---- state ---- */
  RS.d = BK_DAYS-1;
  const bkFmtDay = d => { const t = new Date(bkDates[d]+'T00:00:00Z'); return dateFormat('en-GB',{weekday:'short',day:'2-digit',month:'short',year:'numeric',timeZone:'UTC'}).format(t).replace('Sept', 'Sep') };
  // QA (2026-11-06): en-GB writes September "Sept"; the Terminal's other dates use three letters
  const dayShort = d => dateFormat('en-GB',{day:'2-digit',month:'short',timeZone:'UTC'}).format(new Date(bkDates[d]+'T00:00:00Z')).replace('Sept', 'Sep');
  const cv = v => nfCompact.format(Math.abs(v));
  const sgn = v => { const c = cv(v); return c === '0' ? '0' : (v<0?'−':'+') + c };   // QA round 2: one minus sign; round 4 (L3): no "+0"
  const bkTag = (b) => `<span class="bk ${bkCat(b)}"><i></i>${b}</span>`;
  const verdict = r => {
    if(live) return bandarVerdict(r);                                  // the agreed levels (FL24); the fixture keeps the reference's
    const a = Math.abs(r); if(a < .03) return ['Neutral','neu'];
    const size = a < .06 ? 'Small' : a < .12 ? 'Normal' : 'Big';
    return [`${size} ${r>0?'Acc':'Dist'}`, r>0?'acc':'dist'];
  };

  /* ---- period picker shared by every panel: presets + custom from/to (default = the latest session) ---- */
  const makeRange = (root, { key, presets, def, nav = false, onChange }) => {
    const last = BK_DAYS - 1;
    const st = { bn:String(def), bf:0, bt:last };
    /* live (EXEC-TERMINAL-PANELS D1): Custom opens one range calendar (with "Select on chart"); the fixture keeps the
       reference's two date fields (1:1 check) */
    root.innerHTML = `${nav ? `<div class="rp-ctl"><button class="rp-btn" data-act="prev" aria-label="Previous period" title="Previous period">‹</button><span class="rp-date"></span><button class="rp-btn" data-act="next" aria-label="Next period" title="Next period">›</button></div>` : ''}
      <div class="rp-ctl"><div class="seg" role="group" aria-label="Period">${presets.map(n => `<button data-n="${n}">${n}D</button>`).join('')}<button data-n="custom"${live ? ' aria-haspopup="dialog" title="Choose a period · Alt + B: select it on the chart"' : ''}>Custom</button></div></div>
      ${live ? '<div class="rp-note" hidden></div>' : '<div class="rp-ctl rp-custom" hidden><input class="rp-sel" type="date" aria-label="From date"><span class="rp-dash">–</span><input class="rp-sel" type="date" aria-label="To date"></div>'}`;
    const $q = s => root.querySelector(s), from = $q('input:first-of-type'), to = root.querySelectorAll('input')[1];
    const days = () => st.bt - st.bf + 1;
    // live periods may span two years: the year is written when the ends fall in different years
    const yearOf = d => bkDates[d].slice(0, 4);
    const text = () => days() === 1 ? dayShort(st.bt) : live && yearOf(st.bf) !== yearOf(st.bt)
      ? `${dayShort(st.bf)} ${yearOf(st.bf)} – ${dayShort(st.bt)} ${yearOf(st.bt)}` : `${dayShort(st.bf)} – ${dayShort(st.bt)}`;
    const note = (msg = '') => { const n = $q('.rp-note'); if(n){ n.textContent = msg; n.hidden = !msg } };
    const save = () => { kept[key] = { bn:st.bn, f:bkDates[st.bf], t:bkDates[st.bt] } };
    const preset = n => { st.bn = String(n); if(st.bn !== 'custom') st.bf = Math.max(0, st.bt - (+st.bn) + 1) };
    const render = () => {
      root.querySelectorAll('.seg button').forEach(b => b.classList.toggle('active', b.dataset.n === st.bn));
      if(!live){
      root.querySelector('.rp-custom').hidden = st.bn !== 'custom';
      from.value = bkDates[st.bf]; to.value = bkDates[st.bt];
      from.min = to.min = bkDates[0]; from.max = to.max = bkDates[last];
      }
      save();
      // QA S-12 (live): a custom period counts sessions, "3 sessions", not "3D" (16-25 Mar holds 3 trading sessions)
      if(nav){ $q('.rp-date').textContent = days() === 1 ? bkFmtDay(st.bt) : `${text()} ${bkDates[st.bt].slice(0,4)} · ${live && st.bn === 'custom' ? `${days()} sessions` : `${days()}D`}`;
        $q('[data-act=prev]').disabled = st.bf <= 0; $q('[data-act=next]').disabled = st.bt >= last }
    };
    const shift = dir => {
      const n = days(); let f = st.bf + dir*n, t = st.bt + dir*n;
      if(f < 0){ f = 0; t = n-1 } if(t > last){ t = last; f = t-n+1 }
      st.bf = f; st.bt = t;
    };
    const idxOnOrAfter = v => { const i = bkDates.findIndex(x => x >= v); return i < 0 ? last : i };
    const idxOnOrBefore = v => { let r = 0; bkDates.forEach((x,i) => { if(x <= v) r = i }); return r };
    const setIdx = (f, t, msg = '') => { st.bf = f; st.bt = t; st.bn = 'custom'; note(msg); render(); onChange() };
    /* a period chosen by date (calendar or chart): clipped to the panel's broker dates, with a note when it was */
    const setDates = (fd, td) => {
      if(td < bkDates[0] || fd > bkDates[last]) { note(`${longDay(fd)} – ${longDay(td)} is outside the broker data (${longDay(bkDates[0])} – ${longDay(bkDates[last])}); nothing changed.`); return }
      const f = idxOnOrAfter(fd), t = idxOnOrBefore(td);
      // no session inside the chosen days (a weekend or a holiday): the last session before them, with a note
      if(f > t) return setIdx(t, t, `No trading session in ${fd === td ? longDay(fd) : `${longDay(fd)} – ${longDay(td)}`}; showing ${longDay(bkDates[t])}.`);
      setIdx(f, t, fd < bkDates[0] ? `Starts ${longDay(bkDates[0])}: the broker data starts there.` : '');
    };
    root.querySelectorAll('.seg button').forEach(b => b.onclick = () => {
      if(live && b.dataset.n === 'custom'){
        openRangeCalendar({ anchor:b, dates:bkDates, from:bkDates[st.bf], to:bkDates[st.bt], onPick:setDates,
          onChart:() => ctx.selectRangeOnChart((f, t) => applyChartRange(f, t)) });
        return;
      }
      // QA S-12 (live): a preset is the last N sessions of the data, as every panel's (not N sessions back from a stepped end)
      note(); if(live) st.bt = last; preset(b.dataset.n); render(); onChange();
    });
    if(nav) root.querySelectorAll('[data-act]').forEach(b => b.onclick = () => { note(); shift(b.dataset.act === 'prev' ? -1 : 1); render(); onChange() });
    const custom = () => {
      if(!from.value || !to.value) return;
      let f = idxOnOrAfter(from.value), t = idxOnOrBefore(to.value); if(f > t) [f, t] = [t, f];
      st.bf = f; st.bt = t; st.bn = 'custom'; render(); onChange();
    };
    if(from) { from.onchange = custom; to.onchange = custom }
    const k = kept[key];
    if(k && k.bn !== 'custom' && k.bn !== String(def)) preset(k.bn);
    else if(k && k.bn === 'custom') { st.bf = idxOnOrAfter(k.f); st.bt = idxOnOrBefore(k.t); st.bn = 'custom'; if(st.bf > st.bt) preset(def) }
    else preset(def);
    render();
    return Object.assign(st, { text, days, setDates });
  };

  /* ---- Broker summary ---- */
  const bsRange = makeRange($('bsRange'), { key:'bs', presets:[1,5,20], def:1, nav:true, onChange:() => renderBS() });
  /* EXEC-REFINE-23DEC UD540 A (the user 2026-12-24: "3A", the picture "Jarak rata"; UI_TABLES_LAYOUT T1): the buyers' and the
     sellers' columns stand under each other with the same gap between every two (it was 40 to 76 px); again when the panel
     opens or changes its width */
  const evenBS = () => { const ts = [...$('bsBody').querySelectorAll('table.rp-t')] as HTMLTableElement[]; if (!ts.length) return;
    evenTable(ts, Math.floor(ts[0].parentElement!.clientWidth - 2 * (parseFloat(getComputedStyle(ts[0].parentElement!).paddingLeft) || 0)), { sides: [...ts[0].tHead!.rows[0].cells].map((_, i) => (i ? 'r' : 'l')), solid: '.bk', lead: 0, tail: 0 }) };
  let bsW = 0;
  if (typeof ResizeObserver === 'function') { new ResizeObserver(() => { const w = $('bsBody').clientWidth; if (w && w !== bsW) { bsW = w; evenBS() } }).observe($('bsBody')) }
  function renderBS(){
    const list = bkAggRange(bsRange.bf, bsRange.bt, RS.inv, RS.board);
    const totBuy = list.reduce((s,o)=>s+o.bv,0);
    // broker action gauge: top-5 net buyers vs top-5 net sellers
    const nets = list.map(netOf).sort((a,b)=>b-a);
    const t5b = nets.filter(x=>x>0).slice(0,5).reduce((s,x)=>s+x,0);
    const t5s = -nets.filter(x=>x<0).slice(-5).reduce((s,x)=>s+x,0);
    const g = totBuy ? Math.max(-1, Math.min(1, (t5b-t5s)/totBuy*4)) : 0;
    const [gt, gc] = g>.6?['Big Acc','acc']:g>.2?['Acc','acc']:g<-.6?['Big Dist','dist']:g<-.2?['Dist','dist']:['Neutral','neu'];
    const gross = RS.mode==='gross';
    const buyers = list.filter(o=> gross ? o.bv>0 : netOf(o)>0).sort((a,b)=> gross ? b.bv-a.bv : netOf(b)-netOf(a));
    const sellers = list.filter(o=> gross ? o.sv>0 : netOf(o)<0).sort((a,b)=> gross ? b.sv-a.sv : netOf(a)-netOf(b));
    const N = RS.more ? 10 : 5;
    const rowsHtml = (arr, side) => arr.slice(0,N).map(o => {
      const val = gross ? (side==='b'?o.bv:o.sv) : Math.abs(netOf(o));
      const lot = gross ? (side==='b'?o.bl:o.sl) : Math.abs(netLotOf(o));
      /* EXEC-QA5-FIX H1 (QA 2026-11-07, S-01): live, the average is a price, what the buyers paid or the sellers received
         (value ÷ (lots × 100)), as the window's Avg buy / Avg sell; net value ÷ net lots is not a price (NI read 11,681 in
         a 2,660-2,950 period). The fixture keeps the reference (1:1 check) */
      const avg = live ? avgPrice(side==='b'?o.bv:o.sv, side==='b'?o.bl:o.sl) : lot ? Math.round(val/(lot*100)) : 0;
      return `<tr data-b="${o.b}" class="${o.b===RS.broker?'sel':''}" data-tip="${o.b}|Buy ${live ? 'Rp ' : ''}${cv(o.bv)} · Sell ${live ? 'Rp ' : ''}${cv(o.sv)} · Net ${live ? sgn(netOf(o)).replace(/^([+−]?)/, '$1Rp ') : sgn(netOf(o))}${live ? '<br>' + LINE_HINT : ''}"><td>${bkTag(o.b)}</td>${IDX ? '' : `<td>${cv(lot)}</td>`}<td class="${side==='b'?'up':'down'}">${cv(val)}</td>${IDX ? '' : `<td>${avg == null ? '–' : numberFormat('en-US').format(Math.round(avg))}</td>`}</tr>`;
    }).join('') || `<tr><td colspan="${IDX ? 2 : 4}" class="rp-empty">${!live ? 'Tidak ada data' : !list.length ? 'No broker trades in this period' : gross ? 'No trades on this side' : `No net ${side === 'b' ? 'buyer' : 'seller'}: ${buyers.length || sellers.length ? 'every other broker nets to 0' : 'every broker nets to 0 (crossing)'}`}</td></tr>`;
    // live: the average's side is named, with how it is computed (EXEC-QA5-FIX H1)
    const head = (side: 'b' | 's') => IDX ? `<thead><tr><th>Broker</th><th>Value</th></tr></thead>` : `<thead><tr><th>Broker</th><th>Lot</th><th>Value</th>${live ? `<th data-tip="${side === 'b' ? 'Avg buy|Buy value ÷ (buy lots × 100): the price the broker paid' : 'Avg sell|Sell value ÷ (sell lots × 100): the price the broker received'}">${side === 'b' ? 'Avg buy' : 'Avg sell'}</th>` : '<th>Avg</th>'}</tr></thead>`;
    const can = Math.max(buyers.length, sellers.length) > 5;
    $('bsBody').innerHTML = (M.hide.brokerGauge ? '' : `
      <div class="rp-gauge"><div class="rp-gauge-top"><span>Broker action</span><span class="tag ${gc}">${gt}</span></div>
        <div class="rp-track" data-tip="Broker action|${g>=0?'+':''}${g.toFixed(2)} (−1 … +1)"><b style="left:${((g+1)/2*100).toFixed(1)}%"></b></div></div>`) + `
      <div class="rp-sub"><span>${gross?'Top buyers · gross':'Top net buyers'}</span><span>${buyers.length} brokers</span></div>
      <table class="rp-t">${head('b')}<tbody>${rowsHtml(buyers,'b')}</tbody></table>
      <div class="rp-sub"><span>${gross?'Top sellers · gross':'Top net sellers'}</span><span>${sellers.length} brokers</span></div>
      <table class="rp-t">${head('s')}<tbody>${rowsHtml(sellers,'s')}</tbody></table>
      ${can?`<button class="rp-more" id="bsMore">${RS.more?'Show less':'Show top 10'}</button>`:''}`;
    evenBS();
    $('bsHint').textContent = (gross ? 'Gross' : 'Net') + ' · ' + bsRange.text() + (live && RS.board !== 'All' ? ` · ${RS.board}` : '');   // QA round 3 (F3)
    const mb = $('bsMore'); if(mb) mb.onclick = () => { RS.more = !RS.more; renderBS() };
    $('bsBody').querySelectorAll('tr[data-b]').forEach(tr => tr.onclick = e => selectBroker(tr.dataset.b, e));
  }

  /* ---- Top accumulators / distributors ---- */
  const accRange = makeRange($('accRange'), { key:'acc', presets:[1,5,20], def:5, onChange:() => renderAcc() });
  /* EXEC-TERMINAL-PANELS-2 E (user 2026-10-27: "top accumulators dan distributors digabung saja tidak usah pakai
     switcher ... Top accumulators|Value|Bar Buy (ke kiri)|Bar Sell (ke kanan)|Sell|Top Distributors"), live: one table,
     rank k pairs the k-th accumulator with the k-th distributor; both bars share one scale. The fixture keeps the
     reference's Buy/Sell switch (1:1 check). */
  /* EXEC-TERMINAL-TOPSPLIT (user 2026-10-28: "di bagian top broker bisa ditambahkan filter lagi untuk boards", 2026-10-29
     "All boards", "pakai versi ini saja, tapi di balik ya, yang tebal = domestic"), live: a Board choice (All boards by
     default) where the fixture has its Buy/Sell switch, and each bar split into Domestic (solid) and Foreign (faded) */
  /* renderData runs again when the whole history arrives: the switch is replaced once (like the inventory filters
     below), then rewired with the user's choice kept (a second replace found no #accSide and stopped the render,
     2026-10-30) */
  if(live){
    $('accTitle').textContent = 'Top brokers';
    /* EXEC-RP-LOOK R3 (user 2026-11-07: the map's positions "Aplikasikan ... di panel top brokers"): the period row alone, then
       the Top N row with the Board choice at its right (renderAccPaired) */
    document.getElementById('accSide')?.closest('.rp-ctl')?.remove();
  }
  function renderAccPaired(){
    const board = RS.accBoard, part = inv => new Map(bkAggRange(accRange.bf, accRange.bt, inv, board).map(o => [o.b, netOf(o)]));
    const fm = part('Foreign'), dm = part('Domestic');
    const all = bkAggRange(accRange.bf, accRange.bt, 'All', board).map(o => ({ b:o.b, net:netOf(o), lot:netLotOf(o), f:fm.get(o.b) || 0, d:dm.get(o.b) || 0 }));
    /* EXEC-BANDAR-MERGE: the Top N balance of the same period and board (the Bandar detector's sums and verdict); the
       table shows at least N rows, its Top N shaded */
    const N = RS.accN, bal = bandarBalance(bkAggRange(accRange.bf, accRange.bt, 'All', board), N);
    const rows = Math.max(8, N), byCode = (a, b) => a.b < b.b ? -1 : a.b > b.b ? 1 : 0;
    const buy = all.filter(x => x.net > 0).sort((a,b) => b.net-a.net || byCode(a, b)).slice(0,rows);
    const sell = all.filter(x => x.net < 0).sort((a,b) => a.net-b.net || byCode(a, b)).slice(0,rows);
    const mx = Math.max(1, ...buy.map(x => x.net), ...sell.map(x => -x.net));
    // EXEC-QA5-FIX (QA F11): the tooltip names its units (Rupiah values, lots)
    const rp = (v: number) => sgn(v).replace(/^([+−]?)/, '$1Rp ');
    const cell = (x, side) => x ? `<span class="pa-b" data-b="${x.b}" data-tip="${x.b}|${accRange.text()}${board === 'All' ? '' : ' ' + board} · net value ${rp(x.net)} · net ${sgn(x.lot)} lot · Domestic ${rp(x.d)} · Foreign ${rp(x.f)}<br>${LINE_HINT}">${bkTag(x.b)}</span>` : '<span class="pa-b"></span>';
    const val = (x, side) => `<span class="v ${side==='buy'?'up':'down'}">${x ? sgn(x.net) : ''}</span>`;
    const bar = (x, side) => `<div class="trk ${side}">${x ? splitFill(Math.abs(x.net)/mx*100, x.f, x.d, side) : ''}</div>`;
    const n = Math.max(buy.length, sell.length);
    const r2 = +(bal.ratio * 100).toFixed(2), ratio = (r2 > 0 ? '+' : r2 < 0 ? '−' : '') + Math.abs(r2).toFixed(2) + '%';   // QA: never "−0.00%"
    /* QA round 3 (agent 3 F1): the verdict, the ladder and the header read the ratio as shown (two decimals), so "+6.00%"
       is never called Neutral */
    const shown = r2 / 100, [vt, vc] = bandarVerdict(shown), big = /^Big /.test(vt) ? ' big' : '', onBoard = board === 'All' ? '' : ` · ${board}`;
    /* EXEC-BROKER-INV-PANEL (user 2026-11-06, design top_brokers_panel.html "Dua lajur"): three lanes, Domestic, Foreign and
       Total, each the Top N buyers' net against the Top N sellers' net in that investor type; Domestic + Foreign = Total */
    const sp = fdSplit(bal.buyers, bal.sellers, new Map(all.map(x => [x.b, { d:x.d, f:x.f }])), bal.total);
    const lane = (nm: string, b: number, s: number, net: number, faded: boolean, strong = false) => {
      /* EXEC-QA5-FIX (QA F6): a part against its side pushes the other way (buyers that sold in this type add to the sell
         side), so both parts negative is not drawn 50/50; the bar's split follows the net's sign */
      const pb = Math.max(b, 0) + Math.max(-s, 0), ps = Math.max(s, 0) + Math.max(-b, 0), w = pb + ps ? pb / (pb + ps) * 100 : 50;
      return `<div class="acc-lane${faded ? ' f' : ''}${strong ? ' total' : ''}" data-tip="${nm} · Top ${N}|Buyers' net ${rp(b)} · Sellers' net sale ${rp(s)} · Net ${rp(net)}">`
        + `<span class="nm${strong ? ' strong' : ''}">${nm}</span><div class="acc-tl"><i class="b" style="width:${w.toFixed(1)}%"></i><span class="mid"></span><i class="s" style="width:${(100 - w).toFixed(1)}%"></i></div>`
        + `<span class="nv ${net > 0 ? 'up' : net < 0 ? 'down' : ''}">${sgn(net)}</span></div>`;
    };
    const lanes = lane('Domestic', sp.buy.d, sp.sell.d, sp.net.d, false) + lane('Foreign', sp.buy.f, sp.sell.f, sp.net.f, true)
      + '<div class="acc-cut"></div>' + lane('Total', sp.buy.t, sp.sell.t, sp.net.t, false, true);
    const boards = ['All', 'Regular', 'Nego', 'Cash'].map(v => `<option value="${v}"${v === board ? ' selected' : ''}>${v === 'All' ? 'All boards' : v}</option>`).join('');
    const ctlRow = `<div class="rp-ctl acc-bal"><div class="seg" id="accTop" role="group" aria-label="Top N">${[3, 5, 10].map(k =>
        `<button type="button" data-n="${k}" class="${k === N ? 'active' : ''}" aria-pressed="${k === N}">Top ${k}</button>`).join('')}</div>`
      /* EXEC-TERMINAL-LOOK-3 (user 2026-11-06: "C ... bisa dipindah ke posisi D. Dikasih batch. Fill-nya hijau pekat, font-nya
         putih"; "Q3- A"): the ratio as a badge beside Top 3/5/10, solid green above zero, solid red below, grey at zero */
      + `<select class="rp-sel" id="accBoard" aria-label="Board">${boards}</select></div>`;
    /* EXEC-RP-LOOK R3 (user 2026-11-07: "X dan Y nya di tuker saja untuk top brokers"): the ratio badge sits on the period
       row (rebuilt by makeRange when the data arrives, so it is placed on every render), the Board choice on the Top N row */
    /* R8 (user 2026-11-07: the badge "dihilangkan saja"): the ratio is read from the ladder's marked step (its tooltip) */
    $('accRange').querySelector('.acc-ratio')?.remove();
    const tug = verdictLadder(shown)
      /* QA M3 (2026-11-06): the lanes split the trades by the investor type of each trade, inside the Top N brokers; the
         dots beside the codes are the broker's own type (live: Foreign or local) */
      + `<div class="acc-lanes">${lanes}</div>`;            // R10: the caption above the lanes removed
    $('accBody').innerHTML = ctlRow + (n ? tug + `<div class="pa-head"><span class="l"><i class="up"></i>Top accumulators</span><span class="r">Top distributors<i class="down"></i></span></div>`
      + Array.from({ length:n }, (_, k) => { const b = buy[k], s = sell[k];
        return `<div class="pa-row${k < N ? ' in-top' : ''}">${cell(b,'buy')}${val(b,'buy')}${bar(b,'buy')}${bar(s,'sell')}${val(s,'sell')}${cell(s,'sell')}</div>` }).join('')
        + `<div class="acc-leg">${SPLIT_LEGEND}</div>`        /* EXEC-TERMINAL-LOOK-3: the "Dot: broker's own type" key removed (user) */
      /* QA M7 (2026-11-06): trades whose every broker nets to 0 (crossing on Nego or Cash) are not "no data" */
      : `<div class="rp-empty">${all.length ? 'No broker has a net buy or sell on this board in this period' : 'No broker trades in this period'}</div>`);
    $('accBoard').onchange = (e: any) => { RS.accBoard = e.target.value; renderAcc() };
    $('accBody').querySelectorAll('.pa-b[data-b]').forEach(el => { el.classList.toggle('sel', el.dataset.b === RS.broker); el.onclick = e => selectBroker(el.dataset.b, e) });
    $('accBody').querySelectorAll('#accTop button').forEach(btn => btn.onclick = () => { RS.accN = +btn.dataset.n; store.set('ml.acc.top', String(RS.accN)); renderAcc() });
    $('accHint').textContent = accRange.text(); $('accHint').title = accRange.text();   // re-test N5   // EXEC-RP-LOOK R5 (user 2026-11-07: " · net · Acc · Regular" "tidak perlu ada, atau hapus saja")
  }
  function renderAcc(){
    if(live) return renderAccPaired();
    const buy = RS.accSide === 'buy';
    const l = bkAggRange(accRange.bf, accRange.bt, 'All', 'All').map(o => ({ b:o.b, net:netOf(o), lot:netLotOf(o) }))
      .filter(x => buy ? x.net > 0 : x.net < 0).sort((a,b) => buy ? b.net-a.net : a.net-b.net).slice(0,8);
    const mx = Math.max(1, ...l.map(x => Math.abs(x.net)));
    $('accTitle').textContent = buy ? 'Top accumulators' : 'Top distributors';
    $('accBody').innerHTML = l.length ? l.map(x => {
      const w = Math.abs(x.net)/mx*50;
      return `<div class="rp-bar ${x.b===RS.broker?'sel':''}" data-b="${x.b}" data-tip="${x.b}|${accRange.text()} net ${sgn(x.net)} · ${sgn(x.lot)} lot"><span>${bkTag(x.b)}</span><div class="trk"><div class="fill" style="${buy?`left:50%;width:${w}%;background:#089981`:`right:50%;width:${w}%;background:#f23645`}"></div></div><span class="v ${buy?'up':'down'}">${sgn(x.net)}</span></div>`;
    }).join('') : `<div class="rp-empty">Tidak ada data</div>`;
    $('accHint').textContent = `${accRange.text()} · net`;
    $('accBody').querySelectorAll('.rp-bar').forEach(el => el.onclick = e => selectBroker(el.dataset.b, e));
  }

  /* ---- Broker inventory: cumulative net position of up to 5 brokers over the chosen period ---- */
  /* EXEC-TERMINAL-REFINE R3 (CHART_INTERACTIONS.md C16): pointing at a broker's chip or line spotlights it (app/invSpot.ts) */
  const invRoot = $('invBody').closest('.st-body') as HTMLElement;
  spotByPointer(invRoot);
  /* EXEC-REFINE-17DEC RF11 (UD405 "6 B"): a click on a pill locks its broker's highlight, shared with the window (app/invSpot.ts) */
  if(live){ lockByClick(invRoot); bindLockEsc() }
  const invRange = makeRange($('invRange'), { key:'inv', presets:[10,20,30], def:20, onChange:() => renderInv() });
  const invFilter = makeFilter($('invFilter'), { title:'Broker', searchable:true, placeholder:'Search broker code…', grid:true, mono:true, max:INV_MAX,
    getOptions:() => bkList.map(b => ({ id:b, label:b })), state:invSel,
    summary:s => s.size ? [...s].slice(0,3).join(', ') + (s.size > 3 ? ` +${s.size-3}` : '') : 'None', onChange:() => changed() });
  /* EXEC-TERMINAL-POPOUT F1 (user 2026-10-27: "broker inventory di filter"), live: investor type and board filters, one
     line per broker as before; the fixture keeps the reference's panel (1:1 check) */
  if(live && !$('invInv')){
    const row = document.createElement('div'); row.className = 'rp-ctl';
    row.innerHTML = '<select class="rp-sel" id="invInv" aria-label="Investor type"><option value="All">All investors</option><option value="Foreign">Foreign</option><option value="Domestic">Domestic</option></select>'
      + '<select class="rp-sel" id="invBoard" aria-label="Board"><option value="All">All boards</option><option value="Regular">Regular</option><option value="Nego">Nego</option><option value="Cash">Cash</option></select>';
    $('invFilter').closest('.rp-ctl').after(row);
  }
  if(live){
    $('invInv').value = RS.invInv; $('invBoard').value = RS.invBoard;
    // EXEC-INV-AUTO: an auto list is chosen again on the new choice
    $('invInv').onchange = e => { RS.invInv = e.target.value; if(growInv()) redraw(); else renderInv() };
    $('invBoard').onchange = e => { RS.invBoard = e.target.value; if(growInv()) redraw(); else renderInv() };
  }
  const invSeries = b => {
    const out = []; let cum = 0;
    for(let d = invRange.bf; d <= invRange.bt; d++){
      const o = bkAgg(d, RS.invInv, RS.invBoard).find(x => x.b === b), v = o ? (RS.invUnit === 'lot' ? netLotOf(o) : netOf(o)) : 0;
      cum += v; out.push({ d, v, cum });
    }
    return out;
  };
  /* EXEC-TERMINAL-PANELS-2 C (user 2026-10-27: "C2", "C3 + begitupun kalau kita hover di broker inventory, crosshair di
     main chart ... boleh gerak"), live: the period is the chart's visible sessions inside the broker window (no presets);
     the chart has a y-axis with ticks and a vertical line at the crosshair session, both ways with the main chart */
  if(live) ($('invRange') as HTMLElement).hidden = true;
  /* EXEC-QA5-FIX H2 (QA 2026-11-07, S-02): the lines are net buying added up from the first session in view, not the shares
     a broker holds (they change with the zoom); said under the chart, with the date they start from, and when the view
     starts before the broker data, that the data starts there */
  /* an axis date as the rest of the page writes it, "02 Jan", with its year when the span crosses one (re-test N-4) */
  const axDay = (f: number, t: number, d: number) => { const x = dateFormat('en-GB', { day:'2-digit', month:'short', timeZone:'UTC' }).format(new Date(bkDates[d] + 'T00:00:00Z')).replace('Sept', 'Sep');
    return bkDates[f].slice(0, 4) === bkDates[t].slice(0, 4) ? x : `${x} ${bkDates[d].slice(2, 4)}` };
  invRender = () => renderInvLive();
  function renderInvLive(){
    /* ERRORS M683: a window kept from another broker answer (its own dates) is carried over by its dates: the same sessions
       in this answer's index (a session it lacks: the nearest one after it) */
    if(IZ.dates !== bkDates){
      const old = IZ.dates; IZ.dates = bkDates;
      // a session of the old answer -> its index in this one (the first session on or after its date)
      const idx = (i: number) => { const d = (old as string[])[Math.max(0, Math.min((old as string[]).length - 1, i))]; const k = bkDates.findIndex(v => v >= d); return k < 0 ? BK_DAYS - 1 : k };
      // base is the view object: each window carried once; the first and last sessions drawn (ceil x0, floor x1) move to their
      // dates' index, with the window's fraction beyond them kept (the same sessions are drawn)
      for(const w of new Set([IZ.z, IZ.base, IZ.view])) if(w && old && old.length){
        const i0 = Math.ceil(w.x0 - 1e-9), i1 = Math.min(old.length - 1, Math.floor(w.x1 + 1e-9)), a = idx(i0), b = Math.max(a, idx(i1));
        w.x0 = a - (i0 - w.x0); w.x1 = b + (w.x1 - i1);
      }
    }
    const picks = [...invSel], r = ctx.chart.timeScale().getVisibleLogicalRange();
    BROKER_COLORS.hold('panel', picks);
    const [a, b] = visibleBars(r, ctx.N);
    const va = ctx.dates[a].slice(0, 10), vb = ctx.endDates[b];   // EXEC-TERMINAL-WM: to the last session of the last candle (an intraday key's session: its date)
    let f = bkDates.findIndex(x => x >= va);
    let t = -1; for(let i = 0; i < BK_DAYS && bkDates[i] <= vb; i++) t = i;
    let none = f < 0 || t < 0 || f > t;
    /* EXEC-UD188-PANELS (CHART_INTERACTIONS.md): not zoomed, the panel follows the chart's view; zoomed, it shows its own
       window of broker days until the refresh icon brings it back */
    IZ.view = none ? null : { x0:f - 0.5, x1:t + 0.5 + invRoom(t - f + 1, BK_DAYS - 1 - t), y0:0, y1:1 };
    /* D12: with room after the last date a zoom at the empty side could leave no session: two always stay in view */
    if(!IZ.follow && IZ.z && IZ.z.x0 > BK_DAYS - 2.5){ const d = IZ.z.x0 - (BK_DAYS - 2.5); IZ.z.x0 -= d; IZ.z.x1 -= d }
    if(!IZ.follow && IZ.z){ f = Math.max(0, Math.ceil(IZ.z.x0 - 1e-9)); t = Math.min(BK_DAYS - 1, Math.floor(IZ.z.x1 + 1e-9)); none = f > t }
    if(!none){ invRange.bf = f; invRange.bt = t }                    // invSeries reads the period from invRange
    const n = none ? 0 : t - f + 1, all = none ? [] : picks.map(invSeries);
    const scope = [RS.invInv, RS.invBoard].filter(v => v !== 'All').join(' · ');      // F1: the filters in force
    // EXEC-TERMINAL-INVBADGE (user 2026-10-29: "batch 3/5 dikasih batch juga"): the count of brokers as a badge
    // QA S-11: on a weekly or monthly chart the broker figures stay daily, as the window says
    const tfNote = M.tf === 'W' || M.tf === 'M' || M.intraday ? ' · daily figures' : '';
    $('invHint').innerHTML = `<span class="rp-count">${picks.length}/${INV_MAX}</span>${scope ? ' · ' + scope : ''} · ${none ? 'no broker data in view' : invRange.text()}${tfNote}`;
    $('invHint').title = $('invHint').textContent;
    const chips = (i = null) => picks.map((bk, k) => {
      const p = all[k] ? (i === null ? all[k].at(-1) : all[k][i]) : null, v = p ? p.cum : 0;
      /* EXEC-TERMINAL-INV-UI: a broker the rule added carries its auto mark; a click keeps it */
      const am = isAuto(inv, bk) ? `<button type="button" class="rp-am" data-keep="${bk}" aria-label="${bk} was added by the rule: keep it" data-tip="${bk} · A|Added automatically. Click to keep it on your list">${A_MARK}</button>`
        : isKept(inv, bk) ? `<button type="button" class="rp-am is-kept" data-unkeep="${bk}" aria-label="${bk} was kept: give it back to Auto-pick" data-tip="${bk} · A|Kept from Auto-pick (faded A). Click to give it back to Auto-pick">${A_MARK}</button>` : '';
      return `<span class="rp-chip${am ? ' is-auto' : ''}" data-b="${bk}" style="--c:${brokerColor(bk)}"><i></i>${bk}${am}<b class="${v>0?'up':v<0?'down':''}">${sgn(v)}</b><button type="button" data-rm="${bk}" aria-label="Remove ${bk}">×</button></span>`;
    }).join('');
    /* EXEC-TERMINAL-INV-UI: Auto after the chips: the brokers marked auto taken off, the rule's of the view added again */
    /* the user 2026-12-07 ("4 OK"): Auto is a switch, Auto-pick, as the boxes' (data/invPick.ts autoOn) */
    const autoBtn = () => { const on = autoOn(inv); return `<button type="button" class="ldb-sw rp-autosw" role="switch" aria-checked="${on}" data-tip="Auto-pick|${on
      ? 'On: as the chart moves, the rule adds its brokers of the period in view (3 net buyers whose buying moved with the price, Corr., and 2 net sellers, of the 20 most active), marked A. Switch off to keep this list as it is'
      : 'Off: the list stays as it is. Switch on to choose the brokers of the period in view again; your own brokers stay'}"><span class="ldb-sw-t" aria-hidden="true"><i></i></span>Auto-pick</button>` };
    const wireChips = () => { $('invLegend').querySelectorAll('[data-rm]').forEach(x => x.onclick = () => { hideStTip(); userInv(dropBroker(inv, x.dataset.rm)) });
      $('invLegend').querySelectorAll('[data-keep]').forEach(x => x.onclick = () => { hideStTip(); userInv(keepBroker(inv, x.dataset.keep)) });
      $('invLegend').querySelectorAll('[data-unkeep]').forEach(x => x.onclick = () => { hideStTip(); userInv(unkeepBroker(inv, x.dataset.unkeep)) });
      const a = $('invLegend').querySelector('.rp-autosw'); if(a) a.onclick = () => { hideStTip(); if(autoOn(inv)) userInv(autoOff(inv)); else resumeAuto() }
      applySpot(invRoot) };
    $('invLegend').innerHTML = chips() + autoBtn(); wireChips();
    invOnCross = null;
    if(!picks.length){ $('invBody').innerHTML = `<div class="rp-empty">Choose 1–${INV_MAX} brokers to see their net buying.</div>`; return }
    if(none){ $('invBody').innerHTML = `<div class="rp-empty">The chart shows ${longDay(va)} – ${longDay(vb)}; broker data covers ${longDay(bkDates[0])} – ${longDay(bkDates[BK_DAYS-1])}.</div>`; return }
    if(n < 2){ $('invBody').innerHTML = `<div class="rp-empty">Zoom the chart out to at least 2 sessions with broker data.</div>`; return }
    drawInvChart(picks, all, f, t, chips, autoBtn, wireChips);
  }
  /* EXEC-UD188-PANELS (CHART_INTERACTIONS.md): the live chart drawn at the panel's width, its Y axis inside it; the wheel zooms
     the dates, a drag (or Shift + wheel) moves them, a drag on the Y axis stretches it both ways, a double-click gives it
     back; zoomed, the refresh icon brings the panel back to the chart's view. The crosshair still moves the main chart's
     and follows it (EXEC-TERMINAL-PANELS-2 C3). */
  const setInvF = () => { const w = IZ.z && !IZ.follow ? IZ.z : IZ.base, full = BK_DAYS - 0.5 + invRoom(BK_DAYS, 0); if(!IZ.F || !w) return;
    IZ.F.x1 = IZ.mode === 'pan' ? Math.max(w.x1, BK_DAYS - 10.5 + (w.x1 - w.x0)) : Math.max(full, w.x1) };
  function drawInvChart(picks: string[], all: any[], f: number, t: number, chips: (i?: number | null) => string, autoBtn: () => string, wireChips: () => void){
    const n = t - f + 1;
    if(!$('invBody').querySelector(':scope > .inv-plot')) $('invBody').innerHTML = '<div class="inv-plot own-tip"></div><div class="ir-note inv-znote"></div>';
    const host = $('invBody').querySelector('.inv-plot') as HTMLElement;
    const flat = all.flatMap(s => s.map(p => p.cum)), lo = Math.min(0, ...flat), hi = Math.max(0, ...flat), pad = (hi - lo) * .06 || 1, ay0 = lo - pad, ay1 = hi + pad, span = ay1 - ay0;
    /* the axis may be stretched three of its spans either way (the module's floor, 3 % of that, lets it narrow to a fifth) */
    IZ.base = IZ.view || { x0:f - 0.5, x1:t + 0.5 + invRoom(n, BK_DAYS - 1 - t), y0:0, y1:1 };
    /* D12: a move may go right until the last 10 sessions are left; a zoom out stops at the whole range with its room */
    IZ.F = { x0:-0.5, x1:0, y0:ay0 - 3 * span, y1:ay1 + 3 * span }; setInvF();
    /* following, the window is the chart's with this drawing's automatic axis, which becomes the one a stretch is told from
       (UD188: Auto-pick's brokers, added after the first drawing, moved the automatic axis and that counted as a stretch) */
    if(!IZ.z || IZ.follow){ IZ.z = { ...IZ.base, y0:ay0, y1:ay1 }; if(IZ.yAuto) IZ.lastY = [ay0, ay1] }
    const z = IZ.z;
    if(IZ.yAuto && IZ.lastY && (z.y0 !== IZ.lastY[0] || z.y1 !== IZ.lastY[1])) IZ.yAuto = false;             // the axis was stretched
    if(!IZ.yAuto && IZ.autoNow && Math.abs(z.y0 - IZ.autoNow[0]) < 1e-9 && Math.abs(z.y1 - IZ.autoNow[1]) < 1e-9) IZ.yAuto = true;
    if(IZ.yAuto){ z.y0 = ay0; z.y1 = ay1; IZ.lastY = [ay0, ay1] }
    IZ.autoNow = [ay0, ay1];
    /* ERRORS M683 (second part): a double-click that gives the Y axis back makes this drawing the default again (the axis is
       the automatic one once more, just above); the panel follows again now, so its note and its state agree in this drawing
       (the gesture's commit came after it: "Zoomed" stayed under a panel that was no longer zoomed) */
    if(!IZ.follow && IZ.yAuto && IZ.base && Math.abs(z.x0 - IZ.base.x0) < 1e-6 && Math.abs(z.x1 - IZ.base.x1) < 1e-6) IZ.follow = true;
    const W = Math.max(200, host.clientWidth), H = 150, L = 48, R = W - 4, T = 8, B = H - 20, X = (d: number) => L + (d - z.x0) / (z.x1 - z.x0) * (R - L), Y = (v: number) => T + (1 - (v - z.y0) / (z.y1 - z.y0)) * (B - T);
    const tk = winTicks(z.y0, z.y1, 4);
    let g = `<defs><clipPath id="invc"><rect x="${L}" y="${T}" width="${R - L}" height="${B - T}"/></clipPath></defs>`;
    for(const v of tk.out) g += `<line x1="${L}" x2="${R}" y1="${Y(v).toFixed(1)}" y2="${Y(v).toFixed(1)}" stroke="${v === 0 ? '#d4d4d4' : '#f0f0f0'}"${v === 0 ? ' stroke-dasharray="3 3"' : ''}/><text x="${L - 5}" y="${(Y(v) + 3.5).toFixed(1)}" text-anchor="end" class="inv-ax" data-ax="yl">${v === 0 ? '0' : tickCompact(v)}</text>`;
    g += `<line x1="${L}" x2="${L}" y1="${T}" y2="${B}" stroke="#d4d4d4"/><g clip-path="url(#invc)">`;
    all.forEach((s, k) => { g += `<path class="inv-ln" data-b="${picks[k]}" d="${s.map((p, i) => (i ? 'L' : 'M') + X(f + i).toFixed(1) + ' ' + Y(p.cum).toFixed(1)).join('')}" fill="none" stroke="${brokerColor(picks[k])}" stroke-width="1.6"/>` });
    /* D12: the last date drawn: a dashed line where the lines end, its date under it (inside the plot, and alone when a move
       to the right brings it over the first one) */
    const xe = X(t), inRoom = xe < R - 1, lastDay = axDay(f, t, t), hw = lastDay.length * 3.1 + 1, xt = Math.max(L + hw, Math.min(R - hw, xe));
    g += '</g>' + (inRoom ? `<line class="inv-end" x1="${xe.toFixed(1)}" x2="${xe.toFixed(1)}" y1="${T}" y2="${B}" stroke="#d4d4d4" stroke-dasharray="3 3"/>` : '')
      + (xt - hw > L + 2 * hw + 6 ? `<text x="${L}" y="${H - 5}" class="inv-ax" data-ax="x">${axDay(f, t, f)}</text>` : '')
      + `<text x="${xt.toFixed(1)}" y="${H - 5}" text-anchor="middle" class="inv-ax" data-ax="x">${lastDay}</text>`;
    host.querySelector(':scope > svg')?.remove();
    host.insertAdjacentHTML('afterbegin', `<svg width="${W}" height="${H}" role="img" aria-label="Net buying of the chosen brokers from the first session shown">${g}</svg>`);
    const svg = host.querySelector(':scope > svg') as SVGSVGElement, ax = axHover(svg, [L, R]), P = { L, R, T, B };
    applySpot(invRoot);
    ($('invBody').querySelector('.inv-znote') as HTMLElement).textContent = IZ.follow ? '' : 'Zoomed: this panel keeps its own view while the chart moves · ↻ follows the chart again';
    const show = (i: number | null, my?: number) => {
      if(i === null){ ax.hide(); $('invLegend').innerHTML = chips() + autoBtn(); wireChips(); return }
      const x = X(f + i), chipsAx: any[] = [{ ax:'x', x, y:H - 5, a:'middle', t:longDay(bkDates[f + i]) }], lines: any[] = [[x, T, x, B]];
      if(my !== undefined){ lines.push([L, my, R, my]); chipsAx.push({ ax:'yl', x:L - 5, y:my + 3.5, a:'end', t:tickCompact(z.y0 + (1 - (my - T) / (B - T)) * (z.y1 - z.y0)) }) }
      ax.show({ lines, chips:chipsAx }); $('invLegend').innerHTML = chips(i) + autoBtn(); wireChips();
    };
    // the crosshair's session, whoever leads it (the chart, the Flow chart, this panel, Institutional vs Retail, an asset pane)
    // ERRORS M1095: a drag sends the crosshair every frame; the same session writes nothing
    let crossed: number | null | undefined; invOnCross = d => { const k = d ? bkDates.indexOf(d.slice(0, 10)) : -1, at = k >= f && k <= t ? k - f : null; if (at === crossed) return; crossed = at; show(at) };
    /* the drawing the gestures read: kept in IG, so the gestures are bound once per chart and a redraw during a drag never
       drops it (a binding made again would start without the drag) */
    /* R3: the broker whose line passes within 6 px of the pointer at session i of this drawing */
    const near = (i: number, my: number) => { const k = nearestLine(all.map(s => s[i] ? Y(s[i].cum) : null), my); return k < 0 ? null : picks[k] };
    IG = { P, f, n, z, show, day:k => bkDates[k], near };
    if(!(host as any).__invBound){ (host as any).__invBound = true;
      /* the limits follow the gesture (D12), as the window's: a press in the plot moves, the wheel and the axis zoom */
      host.addEventListener('pointerdown', (e: PointerEvent) => { const s = host.querySelector(':scope > svg'); if(!s || !IG) return; const r = s.getBoundingClientRect(), mx = e.clientX - r.left, my = e.clientY - r.top;
        const m = mx >= IG.P.L && mx <= IG.P.R && my >= IG.P.T && my <= IG.P.B && !e.ctrlKey && !e.metaKey ? 'pan' : 'zoom'; if(m !== IZ.mode){ IZ.mode = m; setInvF() } }, true);
      host.addEventListener('wheel', (e: WheelEvent) => { const m = e.shiftKey || Math.abs(e.deltaX) > Math.abs(e.deltaY) ? 'pan' : 'zoom'; if(m !== IZ.mode){ IZ.mode = m; setInvF() } }, { capture:true, passive:true });
      const atView = () => !!IZ.base && !!IZ.z && Math.abs(IZ.z.x0 - IZ.base.x0) < 1e-6 && Math.abs(IZ.z.x1 - IZ.base.x1) < 1e-6 && IZ.yAuto;
      dateZoom(host, { view:() => IZ.z && IZ.F ? { z:IZ.z, F:IZ.F } : null, svg:() => host.querySelector(':scope > svg'), plot:() => IG ? IG.P : { L:0, R:0, T:0, B:0 }, min:{ x:4 }, reset:'',
        home:() => ({ ...IZ.z!, y0:IZ.autoNow ? IZ.autoNow[0] : IZ.z!.y0, y1:IZ.autoNow ? IZ.autoNow[1] : IZ.z!.y1 }),
        atDefault:atView, toDefault:() => { IZ.follow = true; IZ.yAuto = true; IZ.lastY = null; IZ.z = null; invRender(); zoomSync(host) },
        commit:() => { IZ.follow = atView() }, autoY:() => IZ.yAuto,
        /* the lines count from the first session shown, so a box chooses its dates and the axis fits the lines there */
        boxed:w => { const y = IZ.yAuto || !IZ.autoNow ? null : IZ.autoNow; if(y){ w.y0 = y[0]; w.y1 = y[1] } else { delete (w as any).y0; delete (w as any).y1 } },
        /* a stretched axis is no longer the automatic one: known before deciding whether the panel still follows the chart */
        paint:() => { if(IZ.z && IZ.lastY && (IZ.z.y0 !== IZ.lastY[0] || IZ.z.y1 !== IZ.lastY[1])) IZ.yAuto = false; IZ.follow = atView(); invRender() },
        hover:(mx, my) => { const g = IG; if(!g) return; const zz = g.z, i = Math.max(0, Math.min(g.n - 1, Math.round(zz.x0 + (mx - g.P.L) / (g.P.R - g.P.L) * (zz.x1 - zz.x0)) - g.f)), d = g.day(g.f + i), ci = ctx.idxByTime.get(ctx.M.barOf ? ctx.M.barOf(d) ?? d : d);
          /* EXEC-TERMINAL-LAG: a crosshair put on the chart from code fires no crosshair event, so this panel draws its own line */
          if(ci !== undefined) ctx.crosshairAt(ci);
          g.show(i, my); setSpot(invRoot, g.near(i, my)) },
        leave:() => { ctx.crosshairAt(null); IG?.show(null); setSpot(invRoot, null) } });
      const rb = host.querySelector(':scope > .zrs') as HTMLButtonElement | null;
      if(rb){ rb.innerHTML = REFRESH_ICON; rb.classList.add('rp-refresh'); rb.title = 'Back to the chart’s view'; rb.setAttribute('aria-label', rb.title) }
      /* RF11: a click on a line (the one the pointer spotlights, within 6 px) locks it as its pill does; the module stops the
         click that ends a drag */
      host.addEventListener('click', (e: MouseEvent) => { const b = invRoot.dataset.spot; if(b && (e.target as Element).closest('svg')) lockToggle(b, e.ctrlKey || e.metaKey) });
    }
    zoomSync(host);
  }
  invFollow = live ? () => { if(rendered) renderInvLive() } : null;
  function renderInv(){
    if(live) return renderInvLive();
    const picks = [...invSel], n = invRange.days();
    BROKER_COLORS.hold('panel', picks);
    $('invHint').textContent = `${picks.length}/${INV_MAX} · ${invRange.text()}`;
    $('invLegend').innerHTML = picks.map((b, k) => {
      const s = invSeries(b), end = s.at(-1) ? s.at(-1).cum : 0;
      return `<span class="rp-chip" data-b="${b}" style="--c:${brokerColor(b)}"><i></i>${b}<b class="${end>=0?'up':'down'}">${sgn(end)}</b><button type="button" data-rm="${b}" aria-label="Remove ${b}">×</button></span>`;
    }).join('');
    $('invLegend').querySelectorAll('[data-rm]').forEach(x => x.onclick = () => { invSel.delete(x.dataset.rm); invFilter.refresh(); renderInv(); notify() });
    applySpot(invRoot);
    if(!picks.length){ $('invBody').innerHTML = `<div class="rp-empty">Pilih 1–${INV_MAX} broker untuk melihat pergerakannya.</div>`; return }
    if(n < 2){ $('invBody').innerHTML = `<div class="rp-empty">Pilih periode minimal 2 hari.</div>`; return }
    const all = picks.map(invSeries), W = 272, H = 120;
    const flat = all.flatMap(s => s.map(p => p.cum)), lo = Math.min(0, ...flat), hi = Math.max(0, ...flat), sp = (hi-lo) || 1;
    const x = i => i/(n-1)*W, y = v => H-6-(v-lo)/sp*(H-12);
    const lines = all.map((s, k) => `<path class="inv-ln" data-b="${picks[k]}" d="${s.map((p,i)=>(i?'L':'M')+x(i).toFixed(1)+' '+y(p.cum).toFixed(1)).join('')}" fill="none" stroke="${brokerColor(picks[k])}" stroke-width="1.6" vector-effect="non-scaling-stroke"/>`).join('');
    const unit = RS.invUnit === 'lot' ? 'lot' : '';
    const hits = Array.from({ length:n }, (_, i) => {
      const d = invRange.bf + i, rows = picks.map((b,k) => `${b} ${all[k][i].cum<0?'−':'+'}${cv(all[k][i].cum)}`).join('<br>');
      return `<rect class="hit" x="${(x(i)-W/(n-1)/2).toFixed(1)}" y="0" width="${(W/(n-1)).toFixed(1)}" height="${H}" data-tip="${bkDates[d].slice(5)}|<br>${rows}"></rect>`;
    }).join('');
    $('invBody').innerHTML = `
      <div class="rp-invwrap"><span class="rp-ymax">${hi>0?'+'+cv(hi):'0'}</span><span class="rp-ymin">${lo<0?'−'+cv(lo):'0'}</span>
        <svg class="rp-inv" viewBox="0 0 ${W} ${H}" preserveAspectRatio="none" style="height:${H}px">
          <line x1="0" x2="${W}" y1="${y(0).toFixed(1)}" y2="${y(0).toFixed(1)}" stroke="#d4d4d4" stroke-dasharray="3 3"/>${lines}${hits}</svg></div>
      <div class="axis"><span class="l">${bkDates[invRange.bf].slice(5)}</span><span class="r">${bkDates[invRange.bt].slice(5)}</span></div>`;
    applySpot(invRoot);
  }
  if (IDX) $('invUnit').querySelectorAll('button').forEach((b: any) => { b.classList.toggle('active', b.dataset.unit === 'value'); b.hidden = b.dataset.unit === 'lot' });
  $('invUnit').querySelectorAll('button').forEach(b => b.onclick = () => {
    RS.invUnit = b.dataset.unit; $('invUnit').querySelectorAll('button').forEach(x => x.classList.toggle('active', x === b)); renderInv();
  });
  ensureDefaults();               // the three biggest net accumulators of the default period (shared with the windows)
  invFilter.refresh();

  /* ---- Bandar detector ---- */
  const bdRange = makeRange($('bdRange'), { key:'bd', presets:[1,5,20], def:1, onChange:() => renderBD() });
  function renderBD(){
    if(M.hide.bandar) return;
    const list = bkAggRange(bdRange.bf, bdRange.bt, 'All', 'All');
    const totBuy = list.reduce((s,o)=>s+o.bv,0) || 1;
    const nets = list.map(o=>({b:o.b, n:netOf(o)}));
    const topB = nets.filter(x=>x.n>0).sort((a,b)=>b.n-a.n).slice(0,RS.bdN);
    const topS = nets.filter(x=>x.n<0).sort((a,b)=>a.n-b.n).slice(0,RS.bdN);
    const sb = topB.reduce((s,x)=>s+x.n,0), ss = -topS.reduce((s,x)=>s+x.n,0);
    const r = (sb-ss)/totBuy, [vt, vc] = verdict(r);
    const mx = Math.max(sb, ss, 1);
    const bar = (lab, v, color) => `<div class="rp-bar nz" style="cursor:default" data-tip="${lab}|Top ${RS.bdN} · ${cv(v)}"><span>${lab}</span><div class="trk"><div class="fill" style="left:0;width:${(v/mx*100).toFixed(1)}%;background:${color}"></div></div><span class="v">${cv(v)}</span></div>`;
    const fshare = sb ? topB.filter(x=>bkCat(x.b)==='F').reduce((s,x)=>s+x.n,0)/sb*100 : 0;
    $('bdBody').innerHTML = `
      <div class="rp-gauge-top" style="margin-top:2px"><span>Top ${RS.bdN} verdict</span><span class="tag ${vc}">${vt}</span></div>
      ${bar('Buy', sb, '#089981')}${bar('Sell', ss, '#f23645')}
      ${row('Net', sgn(sb-ss), sb>=ss?'up':'down')}
      ${row('Ratio to total buy', pct(r*100), r>=0?'up':'down')}
      ${row('Foreign share of buyers', fshare.toFixed(0)+'%')}
      <div class="rp-sub"><span>Top ${RS.bdN} buyers</span><span>click to inspect</span></div>
      <div>${topB.map(x=>`<div class="rp-bar ${x.b===RS.broker?'sel':''}" data-b="${x.b}" data-tip="${x.b}|Net ${sgn(x.n)}"><span>${bkTag(x.b)}</span><div class="trk"><div class="fill" style="left:50%;width:${(x.n/mx*50).toFixed(1)}%;background:#089981"></div></div><span class="v up">${sgn(x.n)}</span></div>`).join('') || '<div class="rp-empty">Tidak ada data</div>'}</div>`;
    $('bdHint').textContent = `${bdRange.text()} · ${vt}`;
    $('bdBody').querySelectorAll('.rp-bar[data-b]').forEach(el => el.onclick = e => selectBroker(el.dataset.b, e));
  }

  /* ---- Foreign × Domestic map (EXEC-BROKER-INV-PANEL, user 2026-11-06: own panel "1B", English "2A") ----
     the points are the 20D, 5D and 1D periods ending at the panel's chosen end, plus the chosen period when it is custom;
     on the map's Board choice (Regular by default, 2A), every investor type split into Foreign (x) and Domestic (y) */
  const fdSec = document.querySelector('.st[data-sec="fdmap"]') as HTMLElement | null;
  if(fdSec && live) fdSec.hidden = false;
  const fdRange = makeRange($('fdRange'), { key:'fd', presets:[1,5,20], def:5, onChange:() => renderFD() });
  const fdRangeText = (f: number, t: number) => f === t ? dayShort(t) : `${dayShort(f)} – ${dayShort(t)}`;
  const fdPoint = (f: number, t: number, label: string, cur: boolean): MapPoint => {
    const N = RS.fdN, board = RS.fdBoard, { x, y, r, total } = fdAt((a, b, inv) => bkAggRange(a, b, inv, board), f, t, N);
    const sh = fdShown(x, y, r);   // EXEC-QA5-FIX (QA F1, F2): the figures as shown, two decimals, adding up
    return { label, x, y, r, cur, empty:!(total > 0),
      tip:`${label} · ${fdRangeText(f, t)} · Top ${N}, ${board === 'All' ? 'all boards' : board + ' board'}|Foreign ${fdPct(sh.x)} + Domestic ${fdPct(sh.y)} = verdict ${fdPct(sh.r)} of total buy value · ${FD_QUADRANTS[fdQuadrant(sh.x, sh.y)]}` };
  };
  function renderFD(){
    if(!fdSec || fdSec.hidden) return;
    // a period near the first session holds fewer sessions: its label says how many
    /* QA M4 (2026-11-06): one point per distinct period: near the first session the presets collapse, and a custom period
       equal to a preset marks that preset */
    const t = fdRange.bt, custom = fdRange.bn === 'custom', spans = new Map<string, [number, number, boolean]>();
    for (const d of [20, 5, 1]) { const f = Math.max(0, t - d + 1), k = `${f}-${t}`; const was = spans.get(k); spans.set(k, [f, t, (was?.[2] || false) || (!custom && +fdRange.bn === d)]) }
    if (custom) { const k = `${fdRange.bf}-${fdRange.bt}`, was = spans.get(k); spans.set(k, [fdRange.bf, fdRange.bt, true]); void was }
    const pts: MapPoint[] = [...spans.values()].sort((a, b) => (b[1] - b[0]) - (a[1] - a[0])).map(([f, tt, c]) => fdPoint(f, tt, `${tt - f + 1}D`, c));
    const cur = pts.find(p => p.cur) || pts[1], lim = mapLimit(pts.flatMap(p => [p.x, p.y, p.r]));
    const [vt, vc] = bandarVerdict(Math.round(cur.r * 100) / 1e4), big = /^Big /.test(vt) ? ' big' : '';   // as Top brokers: the ratio as shown
    $('fdTop').innerHTML = [3, 5, 10].map(k => `<button type="button" data-n="${k}" class="${k === RS.fdN ? 'active' : ''}" aria-pressed="${k === RS.fdN}">Top ${k}</button>`).join('');
    // the map has its own Board choice (reviewer 1: it does not follow Top brokers' choice); x, y and the verdict share it
    $('fdBoard').value = RS.fdBoard;
    $('fdBoard').onchange = (e: any) => { RS.fdBoard = e.target.value; renderFD() };
    $('fdTop').querySelectorAll('button').forEach((b: any) => b.onclick = () => { RS.fdN = +b.dataset.n; store.set('ml.fd.top', String(RS.fdN)); renderFD() });
    $('fdBody').innerHTML = `<div class="rp-ctl fdm-now">${quadrantTag(fdShown(cur.x, cur.y, cur.r).x, fdShown(cur.x, cur.y, cur.r).y, cur.empty, RS.fdN)}${cur.empty ? '' : `<span class="tag ${vc}${big}">${vt}</span>`}</div>`
      + '<div class="fdm-zoom own-tip"></div>' + mapReadout(cur, pts.slice().reverse(), store.get('ml.fd.readout') !== '0');
    const fold = $('fdBody').querySelector('.fdm-fold') as HTMLButtonElement;
    fold.onclick = () => { const open = fold.getAttribute('aria-expanded') !== 'true'; store.set('ml.fd.readout', open ? '1' : '0');
      fold.setAttribute('aria-expanded', String(open)); fold.parentElement!.classList.toggle('folded', !open); ($('fdmDetail') as HTMLElement).hidden = !open };
    $('fdHint').textContent = fdRange.text(); $('fdHint').title = fdRange.text();   // QA F13: the full text in a narrow panel
    drawFdMap(pts, lim);
    $('fdBody').querySelectorAll('.fdm-now .tag').forEach((t: any) => { t.title = t.textContent });
  }

  /* EXEC-UD188-PANELS (CHART_INTERACTIONS.md): the panel's map zooms at the pointer (wheel), moves (drag), stretches an axis
     (drag on it, both ways) and gives it back (double-click on it); the refresh icon gives the whole map back. A window kept
     while the map's range stays the same (a new period or Top N redraws inside it). No tooltip on a point (EXEC-RP-LOOK R7):
     the crosshair's axis chips read the values. */
  const FZ: { z: MapWin | null; lim: number } = { z:null, lim:0 };
  function drawFdMap(pts: MapPoint[], lim: number){
    const host = $('fdBody').querySelector('.fdm-zoom') as HTMLElement | null; if(!host) return;
    const home = { x0:-lim, x1:lim, y0:-lim, y1:lim }, F = { x0:-3 * lim, x1:3 * lim, y0:-3 * lim, y1:3 * lim };
    if(!FZ.z || FZ.lim !== lim){ FZ.z = { ...home }; FZ.lim = lim }
    const S = Math.max(160, Math.min(300, host.clientWidth - 58));
    let geo: MapGeo | null = null, ax: ReturnType<typeof axHover> | null = null;
    const paint = () => { host.querySelector(':scope > svg')?.remove(); host.querySelector(':scope > .fdm-ytl')?.remove();
      geo = mapPlot(pts, lim, { S, z:FZ.z!, id:'fdm-z' }); host.insertAdjacentHTML('afterbegin', geo.html); const sv = host.querySelector(':scope > svg') as SVGSVGElement;
      // EXEC-SMOOTH-SCATTER (opsi B): the picture on a canvas under the svg (the grid moves, the numbers fade, the points grow)
      smoothDraw(host, sv, geo.W!, geo.H!, geo.P, FZ.z!, home, geo.ink!); ax = axHover(sv, [geo.P.L, geo.P.R]) };
    paint();
    // the icon in the band above the map (its top right corner names a quadrant, UD188)
    scatterZoom(host, { z:FZ.z!, F, home, svg:() => host.querySelector(':scope > svg'), plot:() => geo!.P, paint, reset:'', resetAbove:true, ease:EASE_MS,
      hover:(mx, my) => fdCross(geo!, ax!, pts, mx, my), leave:() => ax?.hide() });
    const rb = host.querySelector(':scope > .zrs') as HTMLButtonElement | null;
    if(rb && !rb.classList.contains('rp-refresh')){ rb.innerHTML = REFRESH_ICON; rb.classList.add('rp-refresh'); rb.title = 'The whole map again'; rb.setAttribute('aria-label', rb.title) }
  }

  /* ---- wiring ---- */
  $('rpSub').textContent = `${M.broker.label} · ${bkDates[RS.d].slice(8)} ${dateFormat('en-GB',{month:'short',timeZone:'UTC'}).format(new Date(bkDates[RS.d]+'T00:00:00Z')).replace('Sept', 'Sep')} ${bkDates[RS.d].slice(0,4)}`;
  const renderAll = () => { renderBS(); renderAcc(); renderFD(); renderInv(); renderBD() };
  // EXEC-TERMINAL-PANELS C1: a period dragged on the chart applies to every panel (each can change it again)
  applyChartRange = (f, t) => { closeRangeCalendar(); [bsRange, accRange, fdRange, invRange, bdRange].forEach(r => r.setDates(f, t)) };
  // clicking a broker anywhere highlights it and adds it to the inventory chart (oldest one drops out past 5)
  panelRefresh = () => { invFilter.refresh(); renderAll() };
  /* EXEC-REFINE-23DEC D3 (UD514 A, the user 2026-12-23: "ctrl + klik kiri maka tambah broker ke inventory line overlay dan chart"):
     with Ctrl or Cmd held the broker also gets its line on the price chart; a plain click as before */
  const selectBroker = (b, e?: MouseEvent) => ctx.brokerShared!.pick(b, live && !!e && (e.ctrlKey || e.metaKey));
  $('bsInv').onchange = e => { RS.inv = e.target.value; renderBS() };
  /* EXEC-RP-LOOK R3 (user 2026-11-07: the map's positions also "di panel broker summary"), live only (the fixture stays 1:1
     with the reference): the switch on the left, the investor and board choices on the right */
  if(live){ const row = $('bsInv').parentElement as HTMLElement; row.prepend($('bsMode')); row.classList.add('bs-ctl') }
  $('bsBoard').value = RS.board;
  $('bsBoard').onchange = e => { RS.board = e.target.value; renderBS() };
  const segWire = (id, attr, fn) => $(id).querySelectorAll('button').forEach(btn => btn.onclick = () => {
    $(id).querySelectorAll('button').forEach(x=>x.classList.toggle('active', x===btn)); fn(btn.dataset[attr]);
  });
  segWire('bsMode','mode', v => { RS.mode = v; renderBS() });
  if($('accSide')) segWire('accSide','side', v => { RS.accSide = v; renderAcc() });   // live: the Board choice took its place
  segWire('bdTop','n', v => { RS.bdN = +v; renderBD() });
  renderAll();
  }
  renderWhenReady();
}
