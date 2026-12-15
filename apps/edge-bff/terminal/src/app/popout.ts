/* EXEC-TERMINAL-POPOUT W1 + I2 (user 2026-10-27: "setiap panel di sebelah kanan harus bisa di-expand ... window
   terpisah di dalam browsernya ... panel dynamic agar bisa melihat data tersebut dengan lebih besar"; "Jendela di dalam
   halaman terminal. Yes, diperbesar dan ditambahkan fungsi-fungsi lain yang lebih detail. + W1 + I2"; "tanpa frekuensi
   dulu."), live: the ⤢ button of Broker summary, Top brokers and Broker inventory opens that panel as a window over
   the page (src/ui/floatwin.ts), larger and with more detail. The panel stays where it is. Each window keeps its own
   choices; the brokers drawn in Broker inventory are the panel's (one list), and a broker clicked in any window or
   panel joins it. Windows follow the chart's ticker, timeframe, visible range and crosshair. Open windows, their
   places and their choices are remembered across reloads. */
import { A_MARK } from './autoMark';
import type { Ctx } from './context';
import { $, keyOf, nfCompact, spin, store, tickCompact, visibleBars } from './context';
import { longDay, openRangeCalendar } from '../ui/calendar';
import { getWin, isWinOpen, openWin, type Win } from '../ui/floatwin';
import { aggregate, avgPrice, FD_DP, fdNomShown, fdNomText, fdNomUnit, fdShown, inventory, invStats, sessionSpan, sidesTable, SPLIT_LEGEND, splitFill, toCsv, type SumKey, type SumRow, type SumSide } from '../data/brokerAgg';
import { fdTrail } from './broker';
import { fdCls, fdCross, fdPct, mapLimit, trailDay, trailDeltas, trailPlot, type MapWin, type TrailPoint } from './fdMap';
import { atRest, axHover, dateZoom, scatterZoom, viewMoving, winTicks, zoomSync, EASE_MS, type AxLayer, type Chip, type DWin, type Plot } from '../../../shared/chart-zoom';
import { applySpot, nearestLine, setSpot, spotByPointer } from './invSpot';
import { smoothDraw } from '../../../shared/smooth-scatter';
import { capList, equalGaps, fillList, scrollToRow } from '../../../shared/table-fit';
import { dateFormat, numberFormat } from '../data/intlCache';

type Key = 'bs' | 'acc' | 'inv' | 'fd';
const KEYS: Key[] = ['bs', 'acc', 'inv', 'fd'];
const TITLE: Record<Key, string> = { bs:'Broker summary', acc:'Top brokers', inv:'Broker inventory', fd:'Foreign × Domestic map' };
const SIZE: Record<Key, { w: number; h: number }> = { bs:{ w:880, h:520 }, acc:{ w:640, h:460 }, inv:{ w:720, h:620 }, fd:{ w:860, h:540 } };   // inv: two panes since R5
const ICON = {
  pop:'<svg viewBox="0 0 16 16" width="13" height="13" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M9.5 2.5h4v4M13.5 2.5L9 7M6.5 13.5h-4v-4M2.5 13.5L7 9"/></svg>',
  csv:'<svg viewBox="0 0 16 16" width="14" height="14" fill="none" stroke="currentColor" stroke-width="1.4" stroke-linejoin="round" aria-hidden="true"><rect x="5" y="5" width="8.5" height="8.5" rx="1.5"/><path d="M11 5V3.5A1 1 0 0 0 10 2.5H3.5a1 1 0 0 0-1 1V10a1 1 0 0 0 1 1H5"/></svg>'
};
const OPEN_KEY = 'ml.win.open';
const cv = (v: number) => nfCompact.format(Math.abs(v));
const sgn = (v: number) => { const c = cv(v); return c === '0' ? '0' : (v < 0 ? '−' : '+') + c };            // QA round 3: one minus sign, as the panel
const price = (v: number | null) => v == null ? '–' : numberFormat('en-US', { maximumFractionDigits:v < 100 ? 2 : 0 }).format(v);
const esc = (s: string) => s.replace(/[&<>"]/g, c => ({ '&':'&amp;', '<':'&lt;', '>':'&gt;', '"':'&quot;' } as Record<string, string>)[c]);
const INVESTORS = ['All', 'Foreign', 'Domestic'], BOARDS = ['All', 'Regular', 'Nego', 'Cash'];
const select = (k: string, cur: string, opts: string[], all: string, label: string) =>
  `<select class="rp-sel" data-k="${k}" aria-label="${label}">${opts.map(v => `<option value="${v}"${v === cur ? ' selected' : ''}>${v === 'All' ? all : v}</option>`).join('')}</select>`;
const seg = (k: string, cur: string, opts: [string, string][], label: string) =>
  `<div class="seg" role="group" aria-label="${label}">${opts.map(([v, t]) => `<button type="button" data-k="${k}" data-v="${v}" class="${v === cur ? 'active' : ''}" aria-pressed="${v === cur}">${t}</button>`).join('')}</div>`;

/** a window's period: a preset of the last n sessions, the chart's visible sessions, or chosen dates */
interface Period { n: string; from?: string; to?: string }

export function initPopout(ctx: Ctx) {
  const S = ctx.brokerShared;
  if (ctx.M.mode !== 'live' || !S) return;
  // 3e (the 3e checker TL-2): broker data closed to the principal opens no window, and a window remembered from an
  // earlier visit (ml.win.open, kept in this browser) is neither drawn nor forgotten: it comes back on a raised plan
  if ((ctx.M.lockedData || []).includes('broker')) return;
  const B = () => ctx.M.broker;
  /* EXEC-QA5-FIX (QA 2026-11-07, S-03): an index ticker (IHSG) has no lots that add up and no price per share (user
     2026-11-03, the panels' rule): its windows show Rupiah only, without lots or average prices */
  const IDX = !!ctx.M.index;
  const state: Record<Key, any> = {
    bs:{ p:{ n:'5' }, inv:'All', board:'Regular', mode:'net', limit:'20', q:'' },
    acc:{ p:{ n:'5' }, inv:'All', board:'Regular', unit:'value', limit:'10' },
    inv:{ inv:'All', board:'Regular', unit:'lot', view:'cum' },
    fd:{ p:{ n:'5' }, top:'3', span:'20', view:'level', board:'Regular' }
  };
  // 2A (user 2026-11-06): windows start on the Regular board; a window state already saved keeps its own choice
  KEYS.forEach(k => { try { Object.assign(state[k], JSON.parse(store.get('ml.winst.' + k) || '{}') || {}) } catch { /* the defaults */ } });
  // EXEC-TERMINAL-BS-SIDE: a Broker summary window remembered before the two sides (sorted by a column) keeps its
  // Net or Gross choice: "% of value" was Gross
  if ('sort' in state.bs) { state.bs.mode = state.bs.sort === 'share' ? 'gross' : 'net'; delete state.bs.sort; delete state.bs.desc }
  const keep = (k: Key) => store.set('ml.winst.' + k, JSON.stringify({ ...state[k], q:'' }));
  const remember = () => store.set(OPEN_KEY, JSON.stringify(KEYS.filter(isWinOpen)));
  const renders: Partial<Record<Key, () => void>> = {};
  const rzf: Partial<Record<Key, number>> = {};   // a redraw asked by a resize, one per frame

  /* ---- the chart's visible sessions as broker session indexes (Broker inventory, and the "Chart" period) ---- */
  /** the date of the first candle in view (before the broker data, the inventory says the data starts later) */
  const viewStart = () => ctx.dates[visibleBars(ctx.chart.timeScale().getVisibleLogicalRange(), ctx.N)[0]].slice(0, 10);
  const visibleSpan = (): [number, number] | null => {
    const [a, b] = visibleBars(ctx.chart.timeScale().getVisibleLogicalRange(), ctx.N);
    return a > b ? null : sessionSpan(B().dates, ctx.dates[a].slice(0, 10), ctx.endDates[b]);
  };
  const resolve = (p: Period): [number, number] | null => {
    const d = B().dates, last = d.length - 1;
    if (p.n === 'view') return visibleSpan();
    if (p.n === 'custom' && p.from && p.to) return sessionSpan(d, p.from, p.to);
    const n = +p.n || 5;
    return [Math.max(0, last - n + 1), last];
  };
  /* QA S-12: a chosen range without a session names its days, as the panel's note does */
  const noSession = (p: Period) => p.n === 'custom' && p.from && p.to ? `No trading session in ${p.from === p.to ? longDay(p.from) : `${longDay(p.from)} – ${longDay(p.to)}`}` : 'No broker session in the chosen days';
  const spanText = (f: number, t: number) => {
    const d = B().dates;
    return f === t ? longDay(d[f]) : `${longDay(d[f])} – ${longDay(d[t])} · ${t - f + 1} sessions`;
  };
  // EXEC-INTRADAY-FEATURES C4: on an intraday chart the broker figures stay daily
  const tf = ctx.M.intraday ? ` · daily figures, ${ctx.M.tf!.toUpperCase()} chart` : ctx.M.tf && ctx.M.tf !== 'D' ? ` · ${ctx.M.tf === 'W' ? 'weekly' : 'monthly'} chart` : '';
  const bkTag = (b: string) => `<span class="bk ${B().category(b)}"><i></i>${b}</span>`;
  const periodCtl = (k: Key) => seg('p', state[k].p.n, [['1', '1D'], ['5', '5D'], ['20', '20D'], ['view', 'Chart'], ['custom', 'Custom']], 'Period');
  /** no data yet, an index without broker data, or no session in the period: the message, else null */
  const blocked = (): string | null => !S.ready() ? spin('Loading') : !B().dates.length ? 'No broker data for this ticker' : null;

  /* the period buttons: presets, the chart's view, or the range calendar (with "Select on chart") */
  const wirePeriod = (k: Key, w: Win, render: () => void) => w.body.querySelectorAll('[data-k=p]').forEach((b: any) => b.onclick = () => {
    const st = state[k];
    if (b.dataset.v !== 'custom') { st.p = { n:b.dataset.v }; keep(k); render(); return }
    const d = B().dates, cur = resolve(st.p);
    if (!d.length) return;
    const set = (f: string, t: string) => { st.p = { n:'custom', from:f, to:t }; keep(k); render() };
    openRangeCalendar({ anchor:b, dates:d, from:d[cur ? cur[0] : 0], to:d[cur ? cur[1] : d.length - 1], onPick:set,
      onChart:() => ctx.selectRangeOnChart(set) });
  });
  const wireCtl = (k: Key, w: Win, render: () => void) => {
    w.body.querySelectorAll('select[data-k]').forEach((s: any) => s.onchange = () => { state[k][s.dataset.k] = s.value; keep(k); render() });
    w.body.querySelectorAll('button[data-k]:not([data-k=p])').forEach((b: any) => b.onclick = () => { state[k][b.dataset.k] = b.dataset.v; keep(k); render() });
    wirePeriod(k, w, render);
    w.body.querySelectorAll('[data-b]').forEach((el: any) => el.onclick = () => S.pick(el.dataset.b));
  };

  /* ---- Broker summary (EXEC-TERMINAL-BS-SIDE, user 2026-10-28: "dijajarin aja kiri dan kanan"; "Opsi B: Ringkas +
     % of value"): every broker of the period, the buyers on the left beside the sellers on the right like Top brokers,
     the largest first; per side the broker, its two values, the average prices and its share of the period's value.
     The CSV keeps every column. ---- */
  const COLS: [SumKey, string, string][] = [['b', 'Broker', ''], ['bl', 'Buy lot', 'Lots bought'], ['bv', 'Buy value', 'Value bought (Rp)'],
    ['ba', 'Buy avg', 'Average buy price = buy value ÷ (buy lots × 100)'], ['sl', 'Sell lot', 'Lots sold'], ['sv', 'Sell value', 'Value sold (Rp)'],
    ['sa', 'Sell avg', 'Average sell price = sell value ÷ (sell lots × 100)'], ['nv', 'Net value', 'Buy value − sell value'],
    ['nl', 'Net lot', 'Buy lots − sell lots'], ['share', '% of value', "The broker's buy + sell value ÷ the period's buy + sell value"]];
  const colOf = (k: SumKey) => COLS.find(c => c[0] === k)!;
  let bsTable: ReturnType<typeof sidesTable> | null = null;
  function renderBS(w: Win) {
    const st = state.bs, msg = blocked(), net = st.mode !== 'gross', scope = [st.inv === 'All' ? 'all investors' : st.inv, st.board === 'All' ? 'all boards' : st.board].join(' · ');
    const head = `<div class="pw-ctl">${periodCtl('bs')}${select('inv', st.inv, INVESTORS, 'All investors', 'Investor type')}${select('board', st.board, BOARDS, 'All boards', 'Board')}
      ${seg('mode', net ? 'net' : 'gross', [['net', 'Net'], ['gross', 'Gross']], 'Net or gross')}
      ${seg('limit', st.limit, [['10', 'Top 10'], ['20', 'Top 20'], ['all', 'All']], 'Rows')}
      <input class="rp-sel pw-search" type="search" placeholder="Search broker…" aria-label="Search broker" value="${esc(st.q)}" autocomplete="off"></div>`;
    const span = msg ? null : resolve(st.p);
    if (msg || !span) {
      w.body.innerHTML = head + `<div class="rp-empty">${msg || (st.p.n === 'view' ? 'No broker session in the chart’s view' : noSession(st.p))}</div>`;
      w.setSub(B().label + ' · ' + scope + tf); bsTable = null; wire(); return;
    }
    const [f, t] = span;
    bsTable = sidesTable(aggregate(B().rows, f, t, st.inv, st.board), { mode:net ? 'net' : 'gross', limit:st.limit === 'all' ? null : +st.limit, search:st.q });
    const { left, right } = bsTable, sel = S.selected();
    // the left side reads outward from its broker; the right side is its mirror, its broker on the far right
    const noIdx = (k: string) => !(IDX && ['nl', 'bl', 'sl', 'ba', 'sa'].includes(k));      // S-03: Rupiah only on an index
    const L: SumKey[] = (net ? ['b', 'nv', 'nl', 'ba', 'sa', 'share'] : ['b', 'bv', 'bl', 'ba', 'sa', 'share']).filter(noIdx) as SumKey[];
    const R: SumKey[] = (net ? ['b', 'nv', 'nl', 'ba', 'sa', 'share'] : ['b', 'sv', 'sl', 'ba', 'sa', 'share']).filter(noIdx).reverse() as SumKey[];
    const cell = (r: SumRow | undefined, k: SumKey, edge = '') => {
      if (!r) return `<td${edge}></td>`;
      const tot = r.b === 'Total', on = !tot && r.b === sel ? ' sel' : '', at = tot ? '' : ` data-b="${r.b}"`;
      // EXEC-QA5-FIX (S-04): the Total names how many brokers it sums (all of its side, not only the rows shown)
      // re-test N-3: with a search the Total sums the matching brokers only, and says so
      const totText = (side: SumSide) => st.q ? `Total · ${side.count} matching` : `Total · all ${side.count}`;
      const cls = (k === 'nv' || k === 'nl' ? (r[k] >= 0 ? 'up' : 'down') : '') + on;
      const v = k === 'b' ? (tot ? totText(r === left.total ? left : right) : bkTag(r.b)) : k === 'ba' || k === 'sa' ? price(r[k]) : k === 'share' ? r.share.toFixed(1) + '%'
        : k === 'nv' || k === 'nl' ? sgn(r[k]) : cv(r[k]);
      return `<td class="${cls.trim()}${edge}"${at}>${v}</td>`;
    };
    const half = (r: SumRow | undefined, keys: SumKey[], right: boolean) => keys.map((k, j) => cell(r, k, right && j === 0 ? ' pw-mid' : '')).join('');
    const th = (k: SumKey, right: boolean, j: number) => { const [, label0, tip0] = colOf(k), mid = right && j === 0 ? ' pw-mid' : '';
      // S-05: in Gross each side's share is of its own side
      const [label, tip] = k === 'share' && !net ? (right ? ['% of sell', "The broker's sell value ÷ the period's sell value"] : ['% of buy', "The broker's buy value ÷ the period's buy value"]) : [label0, tip0];
      if (k === 'b') return `<th class="${right ? 'r' : 'l'}">${right ? `${net ? 'Net sellers' : 'Sellers'}<i class="down"></i>` : `<i class="up"></i>${net ? 'Net buyers' : 'Buyers'}`}</th>`;
      return `<th class="${mid.trim()}"${tip ? ` data-tip="${label}|${tip}"` : ''}>${label}</th>` };
    const n = Math.max(left.rows.length, right.rows.length);
    const rows = Array.from({ length:n }, (_, i) => `<tr><td class="pw-rank">${i + 1}</td>${half(left.rows[i], L, false)}${half(right.rows[i], R, true)}</tr>`).join('');
    const word = net ? ['net buyers', 'net sellers'] : ['buyers', 'sellers'];
    w.body.innerHTML = head + (n ? `<div class="pw-scroll"><table class="pw-t pw-acc pw-bs"><thead><tr><th></th>${L.map((k, j) => th(k, false, j)).join('')}${R.map((k, j) => th(k, true, j)).join('')}</tr></thead>
      <tbody>${rows}</tbody><tfoot><tr><td class="pw-rank"></td>${half(left.total, L, false)}${half(right.total, R, true)}</tr></tfoot></table></div>
      <div class="pw-foot">${left.rows.length} of ${left.count} ${word[0]} · ${right.rows.length} of ${right.count} ${word[1]} · largest first${net ? '' : ' (buy value, sell value)'} · ${st.q ? 'each Total sums the matching brokers of its side' : 'each Total sums every broker of its side'} · click a broker to add it to Broker inventory${st.board === 'Nego' || st.board === 'All' ? ' · Nego trades are priced by negotiation, so an average can sit outside the market range' : ''}</div>`
      : `<div class="rp-empty">${st.q ? 'No broker matches the search' : net && bsTable.total.bv > 0 ? 'Trades exist, but every broker nets to 0 (crossing)' : `No ${word[0]} or ${word[1]} in this period`}</div>`);
    w.setSub(`${B().label} · ${spanText(f, t)}${st.p.n === 'view' ? ' · follows chart' : ''} · ${scope}${tf}`);
    wire();
    function wire() {
      wireCtl('bs', w, () => renderBS(w));
      const q = w.body.querySelector('.pw-search') as HTMLInputElement | null;
      if (q) q.oninput = () => { st.q = q.value; renderBS(w); const n = w.body.querySelector('.pw-search') as HTMLInputElement; n.focus(); n.setSelectionRange(n.value.length, n.value.length) };
    }
  }
  const csvBS = () => {
    if (!bsTable) return '';
    const num = (side: string) => (r: SumRow) => [side, r.b, r.bl, r.bv, r.ba == null ? '' : +r.ba.toFixed(2), r.sl, r.sv, r.sa == null ? '' : +r.sa.toFixed(2), r.nv, r.nl, +r.share.toFixed(4)];
    const st = state.bs, net = st.mode !== 'gross', [lw, rw] = net ? ['Net buyer', 'Net seller'] : ['Buyer', 'Seller'];
    // S-07: what the table is, on the first line; S-03: no lots or averages for an index
    const span = resolve(st.p), keep = (r: any[]) => IDX ? r.filter((_, j) => ![2, 4, 5, 7, 9].includes(j)) : r;
    const context = `${B().label} · ${span ? spanText(span[0], span[1]) : ''} · ${st.inv === 'All' ? 'all investors' : st.inv} · ${st.board === 'All' ? 'all boards' : st.board} · ${net ? 'Net' : 'Gross'}`;
    // re-test N-1: in Gross the share is of the row's own side, as the table's "% of buy" / "% of sell"
    return toCsv(keep(['Side', ...COLS.map(c => c[0] === 'share' && !net ? '% of own side (buy for buyers, sell for sellers)' : c[1])]), [...bsTable.left.rows.map(num(lw)), num(lw)(bsTable.left.total), ...bsTable.right.rows.map(num(rw)), num(rw)(bsTable.right.total), num('All')(bsTable.total)].map(keep), context);
  };

  /* ---- Top brokers: the period's largest net buyers beside its largest net sellers ---- */
  function renderAcc(w: Win) {
    const st = state.acc, msg = blocked();
    const head = `<div class="pw-ctl">${periodCtl('acc')}${select('inv', st.inv, INVESTORS, 'All investors', 'Investor type')}${select('board', st.board, BOARDS, 'All boards', 'Board')}
      ${IDX ? '' : seg('unit', st.unit, [['value', 'Value'], ['lot', 'Lot']], 'Unit')}${seg('limit', st.limit, [['10', 'Top 10'], ['20', 'Top 20']], 'Rows')}</div>`;
    const span = msg ? null : resolve(st.p);
    if (msg || !span) { w.body.innerHTML = head + `<div class="rp-empty">${msg || (st.p.n === 'view' ? 'No broker session in the chart’s view' : noSession(st.p))}</div>`; w.setSub(B().label + tf); wireCtl('acc', w, () => renderAcc(w)); return }
    const [f, t] = span, lot = !IDX && st.unit === 'lot', N = +st.limit;
    // EXEC-TERMINAL-TOPSPLIT: with All investors each bar is split into Domestic (solid) and Foreign (faded)
    const split = st.inv === 'All', part = (inv: string) => new Map(split ? aggregate(B().rows, f, t, inv, st.board).map(o => [o.b, lot ? o.bl - o.sl : o.bv - o.sv] as [string, number]) : []);
    const fm = part('Foreign'), dm = part('Domestic');
    const all = aggregate(B().rows, f, t, st.inv, st.board).map(o => ({ b:o.b, net:lot ? o.bl - o.sl : o.bv - o.sv, ba:avgPrice(o.bv, o.bl), sa:avgPrice(o.sv, o.sl), f:fm.get(o.b) || 0, d:dm.get(o.b) || 0 }));
    // QA F12: ties by code A-Z, as the panel
    const byCode = (a: any, b: any) => a.b < b.b ? -1 : a.b > b.b ? 1 : 0;
    const buy = all.filter(x => x.net > 0).sort((a, b) => b.net - a.net || byCode(a, b)).slice(0, N), sell = all.filter(x => x.net < 0).sort((a, b) => a.net - b.net || byCode(a, b)).slice(0, N);
    const mx = Math.max(1, ...buy.map(x => x.net), ...sell.map(x => -x.net)), sel = S.selected();
    const bar = (x: any, side: 'buy' | 'sell') => `<td class="pw-bar"><div class="trk ${side}">${!x ? '' : split ? splitFill(Math.abs(x.net) / mx * 100, x.f, x.d, side) : `<div class="fill" style="width:${(Math.abs(x.net) / mx * 100).toFixed(1)}%"></div>`}</div></td>`;
    const rows = Array.from({ length:Math.max(buy.length, sell.length) }, (_, i) => { const b = buy[i], s = sell[i];
      return `<tr><td class="pw-rank">${i + 1}</td><td>${b ? `<span class="pa-b${b.b === sel ? ' sel' : ''}" data-b="${b.b}">${bkTag(b.b)}</span>` : ''}</td><td class="up">${b ? sgn(b.net) : ''}</td>${IDX ? '' : `<td>${b ? price(b.ba) : ''}</td>`}${bar(b, 'buy')}${bar(s, 'sell')}
        ${IDX ? '' : `<td>${s ? price(s.sa) : ''}</td>`}<td class="down">${s ? sgn(s.net) : ''}</td><td>${s ? `<span class="pa-b${s.b === sel ? ' sel' : ''}" data-b="${s.b}">${bkTag(s.b)}</span>` : ''}</td></tr>` }).join('');
    w.body.innerHTML = head + (rows ? `<div class="pw-scroll"><table class="pw-t pw-acc"><thead><tr><th></th><th class="l"><i class="up"></i>Top accumulators</th><th>Net ${lot ? 'lot' : 'value'}</th>${IDX ? '' : '<th data-tip="Avg buy|Buy value ÷ (buy lots × 100)">Avg buy</th>'}<th></th>
        <th></th>${IDX ? '' : '<th data-tip="Avg sell|Sell value ÷ (sell lots × 100)">Avg sell</th>'}<th>Net ${lot ? 'lot' : 'value'}</th><th class="r">Top distributors<i class="down"></i></th></tr></thead><tbody>${rows}</tbody></table></div>
      <div class="pw-foot">Both bars share one scale · click a broker to add it to Broker inventory${split ? ' · ' + SPLIT_LEGEND : ''}</div>` : `<div class="rp-empty">No net buyer or seller in this period</div>`);
    w.setSub(`${B().label} · ${spanText(f, t)}${st.p.n === 'view' ? ' · follows chart' : ''}${tf}`);
    wireCtl('acc', w, () => renderAcc(w));
  }

  /* ---- Broker inventory: the chosen brokers over the chart's visible sessions, larger, with a table ----
     EXEC-TERMINAL-REFINE R5 (the user 2026-12-15: "di subpanel broker inventory di terminal ... saya minta untuk ditambahkan
     price line. Dan juga apply smooth dr MD page interaction"): two panes of one chart over the broker sessions, the close
     above the brokers' net buying, as the Institutional vs Retail window draws its price pane; CHART_INTERACTIONS.md through
     shared/chart-zoom.ts: the axes' chips under the pointer (C1), the wheel zooms the dates in a glide (C2, C15), a drag moves
     a zoomed view (C3), a drag on a value axis stretches it and a double-click gives it back (C4, C5), Reset zoom gives every
     axis back (C5), the two panes share their dates and one hover line (C7). Not zoomed, the window follows the chart's view
     (C8); zoomed or stretched it keeps its own view, says so, and Reset zoom follows the chart again. The lines add up from
     the first session drawn, as the panel's. The brokers' colours are theirs (R4), and pointing at a chip, a row or a line
     spotlights its broker (R3, C16). The table sums the sessions drawn, once the view rests (PAGE_PERFORMANCE.md rule 3). */
  let invCross: ((d: string | null) => void) | null = null, invFilter: any = null;
  type IPane = { host: HTMLElement; P: Plot; X: (k: number) => number; H: number; lo: number; hi: number; ax: AxLayer | null; fmt: (v: number) => string };
  const IW: { z: DWin[] | null; follow: boolean; dates: string[] | null; key: string; all: { daily: number[][]; cum: number[][] } | null;
    home: DWin | null; F: DWin | null; panes: IPane[]; f: number; t: number; picks: string[]; hv: [number, number, number] | null; tKey: string; ch: number[]; ci: number } =
    { z:null, follow:true, dates:null, key:'', all:null, home:null, F:null, panes:[], f:0, t:-1, picks:[], hv:null, tKey:'', ch:[0, 0], ci:-1 };
  const XB = 18, YL = 58;                               // the date axis band under the lower pane; the value axes' width
  /* the daily close of a broker session (the chart's candles may be weeks, months or minutes: the daily closes behind them) */
  let closeMemo: { src: unknown; m: Map<string, number> } | null = null;
  const closeOf = (d: string): number | null => {
    const M = ctx.M as any, src = M.intraday || M.dailyClose || ctx.closes;
    if (closeMemo?.src !== src) { const s = M.intraday ? { d:M.intraday.days as string[], c:M.intraday.daily.map((r: any) => r.c) as number[] } : M.dailyClose || { d:ctx.dates.map(x => String(x).slice(0, 10)), c:ctx.closes };
      closeMemo = { src, m:new Map(s.d.map((x: string, k: number) => [String(x).slice(0, 10), s.c[k]] as [string, number])) } }
    const v = closeMemo.m.get(d); return v !== undefined && Number.isFinite(v) && v > 0 ? v : null;
  };
  const invDay = (k: number) => dateFormat('en-GB', { day:'2-digit', month:'short', year:'2-digit', timeZone:'UTC' }).format(new Date(B().dates[k] + 'T00:00:00Z')).replace('Sept', 'Sep');
  const atHomeInv = () => !!IW.z && !!IW.home && IW.z.every(q => Math.abs(q.x0 - IW.home!.x0) < 1e-6 && Math.abs(q.x1 - IW.home!.x1) < 1e-6 && Math.abs(q.y0 + 1) < 1e-9 && Math.abs(q.y1 - 1) < 1e-9);
  function renderInv(w: Win) {
    const st = state.inv, msg = blocked();
    if (!w.body.querySelector('.pw-invctl')) {          // the controls are built once, so the broker list stays open while it changes
      w.body.innerHTML = `<div class="pw-ctl pw-invctl"><div class="fl rp-fl pw-fl"></div>${select('inv', st.inv, INVESTORS, 'All investors', 'Investor type')}${select('board', st.board, BOARDS, 'All boards', 'Board')}
        ${IDX ? '' : seg('unit', st.unit, [['lot', 'Lot'], ['value', 'Value']], 'Unit')}${seg('view', st.view, [['cum', 'Cumulative'], ['day', 'Daily']], 'Cumulative or daily')}</div>
        <div class="rp-legend pw-legend"></div><div class="pw-inv"></div>`;
      invFilter = ctx.makeFilter(w.body.querySelector('.pw-fl') as HTMLElement, { title:'Broker', searchable:true, placeholder:'Search broker code…', grid:true, mono:true, max:S.max,
        getOptions:() => S.brokers().map(b => ({ id:b, label:b })), state:S.invSel,
        summary:(s: Set<string>) => s.size ? [...s].slice(0, 5).join(', ') : 'None', onChange:() => S.changed() });
      w.body.querySelectorAll('select[data-k]').forEach((s: any) => s.onchange = () => { st[s.dataset.k] = s.value; keep('inv'); renderInv(w) });
      w.body.querySelectorAll('button[data-k]').forEach((b: any) => b.onclick = () => {
        st[b.dataset.k] = b.dataset.v; keep('inv');
        w.body.querySelectorAll(`button[data-k=${b.dataset.k}]`).forEach((x: any) => { x.classList.toggle('active', x === b); x.setAttribute('aria-pressed', String(x === b)) });
        renderInv(w);
      });
      spotByPointer(w.body);
    }
    invFilter?.refresh();
    const box = w.body.querySelector('.pw-inv') as HTMLElement, legend = w.body.querySelector('.pw-legend') as HTMLElement;
    invCross = null;
    const picks = [...S.invSel] as string[], d = B().dates, N = d.length, span = msg ? null : visibleSpan();
    const lot = !IDX && st.unit === 'lot';
    /* a new broker answer (the whole history after the recent years) or no session: the window follows the chart again */
    if (IW.dates !== d) { IW.dates = d; IW.z = null; IW.follow = true }
    IW.home = span ? { x0:span[0] - 0.5, x1:span[1] + 0.5, y0:-1, y1:1 } : IW.home;
    IW.F = { x0:-0.5, x1:N - 0.5, y0:-7, y1:7 };      // the dates of the data; a value axis three spans beyond its fit either way
    if (IW.follow || !IW.z) IW.z = IW.home ? [{ ...IW.home }, { ...IW.home }] : null;
    const shown = IW.z ? [Math.max(0, Math.ceil(IW.z[0].x0 - 1e-9)), Math.min(N - 1, Math.floor(IW.z[0].x1 + 1e-9))] : null;
    subInv(w, shown);
    const empty = (t: string) => { box.innerHTML = `<div class="rp-empty">${t}</div>`; IW.panes = [] };
    if (msg) { legend.innerHTML = ''; empty(msg); return }
    /* the chips: built for the list, their figures written in place as the pointer moves (the last session drawn, or the
       hovered one) */
    legend.innerHTML = picks.map(b => {
      const am = S.isAuto(b) ? `<button type="button" class="rp-am" data-keep="${b}" aria-label="${b} was added automatically: keep it" title="Added automatically. Click to keep it on your list">${A_MARK}</button>`
        : S.isKept?.(b) ? `<button type="button" class="rp-am is-kept" data-unkeep="${b}" aria-label="${b} was kept: give it back to Auto-pick" title="Kept from Auto-pick (faded A). Click to give it back to Auto-pick">${A_MARK}</button>` : '';
      return `<span class="rp-chip${am ? ' is-auto' : ''}" data-b="${b}" style="--c:${S.color(b)}"><i></i>${b}${am}<b>0</b><button type="button" data-rm="${b}" aria-label="Remove ${b}">×</button></span>` }).join('') + '<span class="pw-at"></span>';
    legend.querySelectorAll('[data-rm]').forEach((x: any) => x.onclick = () => { S.invSel.delete(x.dataset.rm); S.changed() });
    legend.querySelectorAll('[data-keep]').forEach((x: any) => x.onclick = () => S.keep(x.dataset.keep));
    legend.querySelectorAll('[data-unkeep]').forEach((x: any) => x.onclick = () => S.unkeep?.(x.dataset.unkeep));
    if (!picks.length) { empty(`Choose 1–${S.max} brokers to see their net buying.`); return }
    if (!IW.z || !shown) { empty(`The chart’s view has no broker session; broker data covers ${longDay(d[0])} – ${longDay(d.at(-1)!)}.`); return }
    if (shown[1] - shown[0] + 1 < 2 && IW.follow) { empty('Zoom the chart out to at least 2 sessions with broker data.'); return }
    /* every session's net per broker, once per list and choice (a zoom or a move only reads it) */
    const key = `${N}|${picks.join(',')}|${st.inv}|${st.board}|${lot}`;
    if (IW.key !== key || !IW.all) { const s = inventory(B().rows, 0, N - 1, picks, st.inv, st.board, lot ? 'lot' : 'value'); IW.all = { daily:s.map(x => x.daily), cum:s.map(x => x.cum) }; IW.key = key }
    IW.picks = picks;
    if (!box.querySelector(':scope > .pw-chart')) {
      box.innerHTML = `<div class="pw-chart"><div class="pw-pane own-tip" data-p="1"></div><div class="pw-pane own-tip" data-p="2"></div></div><div class="pw-znote"></div>`
        + `<table class="rp-t pw-t pw-invt"></table><div class="pw-foot"></div>`;
      bindInv(w);
    }
    IW.tKey = '';
    paintInv(w); invTable(w);
    invCross = day => { if (IW.hv) return; const k = day ? d.indexOf(day.slice(0, 10)) : -1; crossInv(w, k >= IW.f && k <= IW.t ? k : null) };
  }
  /* the window's line under its title: the sessions drawn, whether it follows the chart, the choices in force */
  const subInv = (w: Win, shown: number[] | null) => { const st = state.inv, scope = [st.inv, st.board].filter((v: string) => v !== 'All').join(' · ');
    w.setSub(`${B().label}${shown && shown[0] <= shown[1] ? ' · ' + spanText(shown[0], shown[1]) : ''} · ${IW.follow ? 'follows chart' : 'own view'}${scope ? ' · ' + scope : ''}${IDX ? ' · Rupiah' : ''}${tf}`) };
  /* the value of broker k on session i as drawn: its net since the first session drawn (f), or that session's net */
  const invVal = (k: number, i: number) => { const a = IW.all!; return state.inv.view === 'day' ? a.daily[k][i] : a.cum[k][i] - (IW.f > 0 ? a.cum[k][IW.f - 1] : 0) };
  function paintInv(w: Win) {
    const z = IW.z!, d = B().dates, N = d.length, wb = w.body, chart = wb.querySelector('.pw-chart') as HTMLElement | null; if (!chart || !IW.all) return;
    const hosts = [...chart.querySelectorAll(':scope > .pw-pane')] as HTMLElement[];
    const f = Math.max(0, Math.ceil(z[0].x0 - 1e-9)), t = Math.min(N - 1, Math.floor(z[0].x1 + 1e-9)); IW.f = f; IW.t = t;
    const W = Math.max(280, chart.clientWidth || 640), L = YL, R = W - 8;
    /* the chart takes the window's height the controls, the legend, the table and its note leave (its box, terminal.css
       .pw-chart; at least 220 px, the body scrolling below that; C13): 34 % the close, the rest the brokers */
    const Hc = Math.max(220, Math.floor(chart.clientHeight || 300)), hh = [Math.round(Hc * .34)]; hh.push(Hc - hh[0]);
    IW.ch = [chart.clientWidth, chart.clientHeight];
    const k0 = f, k1 = t, picks = IW.picks;
    const cl = (k: number) => closeOf(d[k]);
    const vis = (get: (k: number) => number | null) => { const o: number[] = []; for (let k = k0; k <= k1; k++) { const v = get(k); if (v !== null && Number.isFinite(v)) o.push(v) } return o };
    const cv = vis(cl), c0 = cv.length ? Math.min(...cv) : 0, c1 = cv.length ? Math.max(...cv) : 1, cp = (c1 - c0) * .08 || Math.max(1, c1 * .01);
    const nv = picks.flatMap((_, k) => vis(i => invVal(k, i))), n0 = Math.min(0, ...nv), n1 = Math.max(0, ...nv), np = (n1 - n0) * .06 || 1;
    const fit: [number, number][] = [[(c0 + c1) / 2, (c1 - c0) / 2 + cp], [(n0 + n1) / 2, (n1 - n0) / 2 + np]];
    const fmts = [(v: number) => price(v), (v: number) => v === 0 ? '0' : tickCompact(v)];
    IW.panes = hosts.map((host, j) => {
      const H = hh[j], bottom = j === 1, T = j === 0 ? 20 : 6, B2 = bottom ? H - XB : H, zz = z[j], sp = zz.x1 - zz.x0, X = (k: number) => L + (k - zz.x0) / sp * (R - L);
      const [cc, half] = fit[j], lo = cc + zz.y0 * half, hi = cc + zz.y1 * half, Y = (v: number) => T + (1 - (v - lo) / (hi - lo)) * (B2 - T);
      const id = 'pwinv' + (j + 1);
      let s = `<defs><clipPath id="${id}"><rect x="${L}" y="${T}" width="${R - L}" height="${B2 - T}"/></clipPath></defs>`;
      /* a tick label stays inside its pane (the panes touch: one past the upper pane's foot would be hidden by the lower pane) */
      for (const tk of winTicks(lo, hi, j === 0 ? 3 : 4).out) { const y = Y(tk); if (y < T + 2 || y > B2 - (bottom ? 0 : 5)) continue;
        s += `<line x1="${L}" x2="${R}" y1="${y.toFixed(1)}" y2="${y.toFixed(1)}" stroke="${tk === 0 && j ? '#d4d4d4' : '#f0f0f0'}"${tk === 0 && j ? ' stroke-dasharray="3 3"' : ''}/><text x="${L - 6}" y="${(y + 3.5).toFixed(1)}" text-anchor="end" data-ax="yl">${fmts[j](tk)}</text>` }
      s += `<line x1="${L}" x2="${L}" y1="0" y2="${B2}" stroke="#d4d4d4"/><g clip-path="url(#${id})">`;
      const a = Math.max(0, k0 - 1), b = Math.min(N - 1, k1 + 1);
      if (j === 0) { let p = '', pen = false; for (let k = a; k <= b; k++) { const v = cl(k); if (v === null) { pen = false; continue } p += `${pen ? 'L' : 'M'}${X(k).toFixed(1)} ${Y(v).toFixed(1)}`; pen = true }
        s += `<path class="pw-close" d="${p}" fill="none" stroke="var(--text)" stroke-width="1.3"/>` }
      else picks.forEach((bk, k) => { let p = ''; for (let i = k0; i <= k1; i++) p += `${i > k0 ? 'L' : 'M'}${X(i).toFixed(1)} ${Y(invVal(k, i)).toFixed(1)}`;
        s += `<path class="inv-ln" data-b="${bk}" d="${p}" fill="none" stroke="${S.color(bk)}" stroke-width="1.8"/>` });
      s += '</g>';
      if (bottom) { const xs = winTicks(zz.x0, zz.x1, Math.max(2, Math.floor((R - L) / 110))).out.map(Math.round).filter((k, i, arr) => k >= 0 && k < N && arr.indexOf(k) === i && X(k) >= L + 30 && X(k) <= R - 30);   // a label is never cut at the plot's ends
        for (const k of xs) s += `<text x="${X(k).toFixed(1)}" y="${H - 5}" text-anchor="middle" data-ax="x">${invDay(k)}</text>` }
      if (j === 0) s += `<text class="pw-pt" x="${L}" y="13"></text>`;
      host.querySelector(':scope > svg')?.remove();
      host.insertAdjacentHTML('afterbegin', `<svg class="pw-svg" width="${W}" height="${H}" role="img" aria-label="${j === 0 ? 'The close' : `Net buying of the chosen brokers${state.inv.view === 'day' ? ', per session' : ' from the first session drawn'}`}">${s}</svg>`);
      return { host, P:{ L, R, T, B:B2 }, X, H, lo, hi, ax:axHover(host.querySelector(':scope > svg') as SVGSVGElement, [L, R]), fmt:fmts[j] };
    });
    chipsAt(w, null); applySpot(wb);
    (wb.querySelector('.pw-znote') as HTMLElement).textContent = IW.follow ? '' : 'Zoomed: this window keeps its own view while the chart moves · Reset zoom follows the chart again';
    IW.panes.forEach(q => zoomSync(q.host));
  }
  /* the chips' figures and the close's title on session i (null: the last session drawn) */
  function chipsAt(w: Win, i: number | null) {
    const wb = w.body, k = i ?? IW.t; if (!IW.all || k < IW.f) return;
    wb.querySelectorAll('.pw-legend .rp-chip[data-b]').forEach((c: any) => { const j = IW.picks.indexOf(c.dataset.b), el = c.querySelector(':scope > b'); if (j < 0 || !el) return;
      const v = invVal(j, k), t = sgn(v), cl = v > 0 ? 'up' : v < 0 ? 'down' : ''; if (el.textContent !== t) el.textContent = t; if (el.className !== cl) el.className = cl });
    const at = wb.querySelector('.pw-legend .pw-at') as HTMLElement | null, tx = i === null ? '' : longDay(B().dates[k]); if (at && at.textContent !== tx) at.textContent = tx;
    const pt = wb.querySelector('.pw-pane[data-p="1"] .pw-pt'), c = closeOf(B().dates[k]);
    if (pt) pt.innerHTML = `Close <tspan class="pw-pv">${c === null ? '—' : price(c)}</tspan>`;
  }
  /* the crosshair on session i: one line through both panes (C7), the date's chip on the lower pane's axis; `on` the pane
     under the pointer, with its horizontal line and value chip at my */
  function crossInv(w: Win, i: number | null, on = -1, my = 0) {
    if (i === null) { IW.panes.forEach(q => q.ax?.hide()); chipsAt(w, null); return }
    IW.panes.forEach((q, j) => {
      const cx = q.X(i), lines: [number, number, number, number][] = [[cx, 0, cx, q.P.B]], chips: Chip[] = [];
      if (j === on) { const yy = Math.max(q.P.T, Math.min(q.P.B, my)); lines.push([q.P.L, yy, q.P.R, yy]); chips.push({ ax:'yl', x:q.P.L - 6, y:yy + 3.5, a:'end', t:q.fmt(q.lo + (1 - (yy - q.P.T) / (q.P.B - q.P.T)) * (q.hi - q.lo)) }) }
      if (j === 1) chips.push({ ax:'x', x:cx, y:q.H - 5, a:'middle', t:invDay(i) });
      q.ax?.show({ lines, chips });
    });
    chipsAt(w, i);
  }
  function hoverInv(w: Win, j: number, mx: number, my: number) {
    const q = IW.panes[j]; if (!q || !IW.z) return; IW.hv = [j, mx, my];
    const z = IW.z[j], i = Math.max(IW.f, Math.min(IW.t, Math.round(z.x0 + (mx - q.P.L) / (q.P.R - q.P.L) * (z.x1 - z.x0)))), day = B().dates[i];
    /* the main chart's crosshair (and the panels that follow it) on the same day: once per day pointed, and not on every frame
       of a glide or a drag of this window (PAGE_PERFORMANCE.md rule 3: a frame moves the picture only; the chart follows
       when the view rests) */
    const ci = ctx.idxByTime.get(ctx.M.barOf ? ctx.M.barOf(day) ?? day : day);
    if (ci !== undefined && ci !== IW.ci && !viewMoving(q.host)) { IW.ci = ci; ctx.crosshairAt(ci) }   // EXEC-TERMINAL-LAG: a code-set chart crosshair fires no event back here
    crossInv(w, i, j, my);
    /* R3: on the brokers' pane, the line within 6 px of the pointer is spotlit */
    if (j === 1) { const k = nearestLine(IW.picks.map((_, k) => { const v = invVal(k, i); const y = q.P.T + (1 - (v - q.lo) / (q.hi - q.lo)) * (q.P.B - q.P.T); return y }), my); setSpot(w.body, k < 0 ? null : IW.picks[k]) }
    else setSpot(w.body, null);
  }
  function leaveInv(w: Win) { IW.hv = null; IW.ci = -1; ctx.crosshairAt(null); crossInv(w, null); setSpot(w.body, null) }
  /* the table: each broker over the sessions drawn (its line's last value, high and low; bought, sold, averages), drawn again
     only when those sessions change and the view rests */
  function invTable(w: Win) {
    const wb = w.body, host = wb.querySelector('.pw-pane[data-p="2"]') as HTMLElement | null; if (!host || !IW.all) return;
    atRest(host, () => {
      const st = state.inv, lot = !IDX && st.unit === 'lot', cum = st.view === 'cum', f = IW.f, t = IW.t, key = `${IW.key}|${f}|${t}|${st.view}`;
      if (IW.tKey === key) return; IW.tKey = key;
      const tb = wb.querySelector('.pw-invt') as HTMLTableElement | null, foot = wb.querySelector('.pw-foot') as HTMLElement | null; if (!tb || !foot) return;
      const sums = inventory(B().rows, f, t, IW.picks, st.inv, st.board, lot ? 'lot' : 'value'), u = lot ? 'lot' : 'Rp';
      const rows = sums.map((s, k) => { const vals: number[] = []; for (let i = f; i <= t; i++) vals.push(invVal(k, i)); const v = invStats(vals), a = s.agg;
        return `<tr data-b="${s.b}"><td><span class="rp-dot" style="background:${S.color(s.b)}"></span><b class="pw-code">${s.b}</b></td><td class="${v.end > 0 ? 'up' : v.end < 0 ? 'down' : ''}">${sgn(v.end)}</td><td>${sgn(v.hi)}</td><td>${sgn(v.lo)}</td>
          <td>${cv(lot ? a.bl : a.bv)}</td><td>${cv(lot ? a.sl : a.sv)}</td>${IDX ? '' : `<td>${price(avgPrice(a.bv, a.bl))}</td><td>${price(avgPrice(a.sv, a.sl))}</td>`}</tr>` }).join('');
      /* EXEC-QA5-FIX H2 (QA 2026-11-07, S-02): a cumulative line is net buying added up from the first session drawn, not the
         shares held; it changes with the zoom, so the start date is said and the word "position" is not used */
      const from = longDay(B().dates[f]), word = cum ? `net since ${from}` : 'daily net';
      tb.innerHTML = `<thead><tr><th>Broker</th><th data-tip="End|The ${word} on the last session drawn (${u})">End</th><th data-tip="High|The highest ${word} (${u})">High</th><th data-tip="Low|The lowest ${word} (${u})">Low</th>
        <th>Bought (${u})</th><th>Sold (${u})</th>${IDX ? '' : '<th data-tip="Avg buy|Buy value ÷ (buy lots × 100)">Avg buy</th><th data-tip="Avg sell|Sell value ÷ (sell lots × 100)">Avg sell</th>'}</tr></thead><tbody>${rows}</tbody>`;
      foot.textContent = cum ? `Each line adds up the broker's net ${lot ? 'lots' : 'value'} bought since ${from}, the first session drawn${viewStart() < B().dates[0] && IW.follow ? ', where the broker data starts' : ''}. It is net buying since then, not the shares held; zooming moves the start. The close is the daily close.` : `Each point is the broker's net ${lot ? 'lots' : 'value'} on that session. The close is the daily close.`;
      tb.querySelectorAll('tr[data-b]').forEach((tr: any) => tr.onclick = () => S.pick(tr.dataset.b));
      applySpot(wb);
    });
  }
  /* the gestures of the two panes, bound once per pane (the drawing they read is IW's) */
  function bindInv(w: Win) {
    const hosts = [...w.body.querySelectorAll('.pw-chart > .pw-pane')] as HTMLElement[];
    hosts.forEach((host, j) => dateZoom(host, { view:() => IW.z && IW.F ? { z:IW.z[j], F:IW.F } : null, svg:() => host.querySelector(':scope > svg'),
      plot:() => IW.panes[j]?.P || { L:0, R:0, T:0, B:0 }, min:{ x:4 }, reset:j === 0 ? 'Reset zoom' : '',
      home:() => ({ ...(IW.home || IW.z![j]) }), atDefault:atHomeInv,
      toDefault:() => { IW.follow = true; IW.z = null; renders.inv?.() },
      commit:() => { IW.follow = atHomeInv() },
      paint:() => { const me = IW.z![j]; IW.z!.forEach((q, k) => { if (k !== j) { q.x0 = me.x0; q.x1 = me.x1 } }); IW.follow = atHomeInv(); paintInv(w); invTable(w);
        if (IW.hv) hoverInv(w, ...IW.hv); subInv(w, [IW.f, IW.t]) },
      hover:(mx, my) => hoverInv(w, j, mx, my), leave:() => leaveInv(w) }));
    /* C13: the chart's box changes with the table under it (a broker added or taken off) and the window's size: drawn again */
    const chart = w.body.querySelector('.pw-chart') as HTMLElement;
    if (typeof ResizeObserver !== 'undefined') new ResizeObserver(() => { if (chart.isConnected && IW.panes.length && (chart.clientWidth !== IW.ch[0] || chart.clientHeight !== IW.ch[1])) paintInv(w) }).observe(chart);
  }

  /* ---- Foreign × Domestic map (EXEC-FD-WINDOW, user 2026-11-07: "Peta + jejak 20 sesi (opsi 2) dan ada toggle untuk switch
     it ke Tabel penggerak per sesi (opsi A)"; "pake seperti HTML terlampir"): the map with one point per session for the
     last 5, 10 or 20 sessions, each the chosen period (1D, 5D, 20D or the custom number of sessions) ending that session,
     beside a table of those points (Level) or of each session's change and the side that drove it (Change (Δ)). The
     Top N, the board and every figure are the panel's formula (fdAt). ---- */
  const pt = (v: number) => { const r = +v.toFixed(FD_DP); return `${r > 0 ? '+' : r < 0 ? '−' : ''}${Math.abs(r).toFixed(FD_DP)} pt` };
  const FW: { key: string; z: MapWin | null; sel: number } = { key:'', z:null, sel:-1 };
  function renderFD(w: Win) {
    const st = state.fd, msg = blocked(), N = +st.top || 3, span = +st.span || 20;
    const head = `<div class="pw-ctl">${seg('p', st.p.n, [['1', '1D'], ['5', '5D'], ['20', '20D'], ['custom', 'Custom']], 'Period')}
      ${seg('top', st.top, [['3', 'Top 3'], ['5', 'Top 5'], ['10', 'Top 10']], 'Top N brokers')}
      ${seg('span', st.span, [['5', '5'], ['10', '10'], ['20', '20 sessions']], 'Sessions on the map')}
      ${seg('view', st.view, [['level', 'Level'], ['delta', 'Change (Δ)'], ['nominal', 'Nominal (Rp)']], 'Table view')}${select('board', st.board, BOARDS, 'All boards', 'Board')}</div>`;
    const pr = msg ? null : resolve(st.p.n === 'view' ? { n:'5' } : st.p);
    if (msg || !pr) { w.body.innerHTML = head + `<div class="rp-empty">${msg || noSession(st.p)}</div>`; w.setSub(B().label + tf); wireCtl('fd', w, () => renderFD(w)); return }
    const d = B().dates, len = pr[1] - pr[0] + 1, board = st.board;
    /* EXEC-QA5-FIX (QA F4): every session stays in the list; one without buy value shows "—", has no point on the map and
       no change, so a change is never taken across it */
    const T: TrailPoint[] = fdTrail((f, t, inv) => aggregate(B().rows, f, t, inv, board), pr[1], len, span, N)
      .map(p => ({ d:d[p.t], x:p.x, y:p.y, r:p.r, empty:!(p.total > 0), nf:p.nf, nd:p.nd, total:p.total }));
    w.setSub(`${B().label} · ${T.length ? `${trailDay(T[0].d)} – ${trailDay(T.at(-1)!.d)} · ` : ''}rolling ${len}D · Top ${N} · ${board === 'All' ? 'all boards' : board}${tf}`);
    const nEmpty = T.filter(p => p.empty).length;
    if (!T.length || nEmpty === T.length) { w.body.innerHTML = head + `<div class="rp-empty">No buy value in these sessions</div>`; wireCtl('fd', w, () => renderFD(w)); return }
    const lim = mapLimit(T.filter(p => !p.empty).flatMap(p => [p.x, p.y])), nom = st.view === 'nominal', lv = st.view === 'level', to = `${len}D to`;
    /* EXEC-RP-LOOK-2 A1: the same parts in Rupiah, one unit for the table; the map stays in % */
    const unit = fdNomUnit(T.filter(p => !p.empty).flatMap(p => [p.nf!, p.nd!, p.nf! + p.nd!])), cls = (v: number) => v > 0 ? 'up' : v < 0 ? 'down' : '';
    const tag = (k: 'fx' | 'dm' | null) => k ? `<span class="tag fdw-${k}">${k === 'fx' ? 'Foreign' : 'Domestic'}</span>` : '<span class="fdw-none" data-tip="Driver|The verdict did not change">—</span>';
    const dash = (n: number) => '<td>—</td>'.repeat(n);
    // EXEC-QA5-FIX (QA F1-F3, F10): two decimals as Top brokers, the parts adding up on screen, colours and driver from them
    const table = nom
      ? `<thead><tr><th>${to}</th><th class="fdw-fx">Foreign</th><th class="fdw-dm">Domestic</th><th>Verdict (net)</th><th>Total buy</th></tr></thead><tbody>${T.map((p, i) => ({ p, i })).reverse().map(({ p, i }) => {
          if (p.empty) return `<tr data-i="${i}" class="fdw-gap" data-tip="${trailDay(p.d)}|No buy value in this period: no point and no change"><td>${trailDay(p.d)}</td>${dash(4)}</tr>`;
          const v = fdNomShown(p.nf!, p.nd!, unit);
          return `<tr data-i="${i}"><td>${trailDay(p.d)}</td><td class="${cls(v.f)}">${v.text.f}</td><td class="${cls(v.d)}">${v.text.d}</td><td class="${cls(v.v)}">${v.text.v}</td><td>${fdNomText(p.total!, unit)}</td></tr>` }).join('')}</tbody>`
      : lv
      ? `<thead><tr><th>${to}</th><th class="fdw-fx">Foreign</th><th class="fdw-dm">Domestic</th><th>Verdict</th></tr></thead><tbody>${T.map((p, i) => ({ p, i })).reverse().map(({ p, i }) => {
          if (p.empty) return `<tr data-i="${i}" class="fdw-gap" data-tip="${trailDay(p.d)}|No buy value in this period: no point and no change">${'<td>' + trailDay(p.d) + '</td>'}${dash(3)}</tr>`;
          const v = fdShown(p.x, p.y, p.r);
          return `<tr data-i="${i}"><td>${trailDay(p.d)}</td><td class="${fdCls(v.x)}">${fdPct(v.x)}</td><td class="${fdCls(v.y)}">${fdPct(v.y)}</td><td class="${fdCls(v.r)}">${fdPct(v.r)}</td></tr>` }).join('')}</tbody>`
      : `<thead><tr><th>${to}</th><th>Verdict</th><th>Δ Verdict</th><th class="fdw-fx">Δ Foreign</th><th class="fdw-dm">Δ Domestic</th><th data-tip="Driver|The side whose change is larger: Δ Verdict = Δ Foreign + Δ Domestic; Foreign on a tie, none when the verdict did not move">Driver</th></tr></thead><tbody>${trailDeltas(T).map((s, k) =>
        s.dr === null ? `<tr data-i="${s.i}" class="fdw-gap${k ? '' : ' cur'}"><td>${trailDay(s.d)}</td>${s.r === null ? '<td>—</td>' : `<td class="${fdCls(s.r)}">${fdPct(s.r)}</td>`}<td colspan="4" class="fdw-why">${s.r === null ? 'No buy value' : 'Session before has no buy value'}</td></tr>`
        : `<tr data-i="${s.i}"${k ? '' : ' class="cur"'}><td>${trailDay(s.d)}</td><td class="${fdCls(s.r!)}">${fdPct(s.r!)}</td><td class="${fdCls(s.dr)}">${pt(s.dr)}</td><td class="${fdCls(s.dx!)}">${pt(s.dx!)}</td><td class="${fdCls(s.dy!)}">${pt(s.dy!)}</td><td>${tag(s.driver)}</td></tr>`).join('')}</tbody>`;
    // re-test N2: whole sentences; the changes counted are the ones with a value
    const nChg = trailDeltas(T).filter(x => x.dr !== null).length, noChg = T.length - 1 - nChg;
    const cap = nom ? `${T.length} session${T.length > 1 ? 's' : ''}. The net of the Top ${N} buyers and sellers in Rupiah, split by investor type; Verdict (net) = Foreign + Domestic, in ${({ B:'billions', M:'millions' } as Record<string, string>)[unit[1]] ?? 'Rupiah'} with ${FD_DP} decimals. Total buy: every broker's buy value. The map stays in %.`
      : lv ? `${T.length} session${T.length > 1 ? 's' : ''}${nEmpty ? `, ${nEmpty} without buy value (—)` : ''}. The list scrolls, newest first.`
      : T.length > 1 ? `${nChg} change${nChg === 1 ? '' : 's'}${noChg ? ` (${noChg} row${noChg === 1 ? '' : 's'} without one: no buy value that session or the one before)` : ''}. The list scrolls. Δ = change from the session before, in percentage points. Δ Verdict = Δ Foreign + Δ Domestic.` : 'One session: no change to show yet.';
    w.body.innerHTML = head + `<div class="pw-fdw"><div class="pw-fd"><div class="pw-fd-map own-tip"></div>
      <div class="pw-fd-side"><div class="pw-scroll"><table class="pw-t pw-fdt">${table}</table></div><p class="pw-foot">${cap}</p></div></div></div>`;
    wireCtl('fd', w, () => renderFD(w));
    /* EXEC-UD188-PANELS (CHART_INTERACTIONS.md, UI_TABLES_LAYOUT.md): the map fills the window's height (a square), the table
       beside it is as tall as the map (whole rows, equal gaps); the map zooms at the pointer, moves, stretches an axis and
       gives it back (Reset zoom); a click on a point selects its row (scrolled into view), a click on a row marks its point
       with the crosshair and the axis chips; a row under the pointer marks its point as before */
    const box = w.body.querySelector('.pw-fd-map') as HTMLElement, side = w.body.querySelector('.pw-fd-side') as HTMLElement, sc = side.querySelector('.pw-scroll') as HTMLElement;
    const key = `${B().label}|${pr[0]}|${pr[1]}|${span}|${N}|${board}|${lim}`;
    if (FW.key !== key) { FW.key = key; FW.z = { x0:-lim, x1:lim, y0:-lim, y1:lim }; FW.sel = -1 }
    const home = { x0:-lim, x1:lim, y0:-lim, y1:lim }, Fw = { x0:-3 * lim, x1:3 * lim, y0:-3 * lim, y1:3 * lim };
    const ctl = w.body.querySelector('.pw-ctl') as HTMLElement, cs = getComputedStyle(w.body), stacked = w.body.clientWidth < 620;
    const availH = w.body.clientHeight - parseFloat(cs.paddingTop) - parseFloat(cs.paddingBottom) - ctl.offsetHeight - 18;
    const S = Math.max(200, Math.min(stacked ? 320 : availH - 60, stacked ? w.body.clientWidth - 80 : w.body.clientWidth * .55 - 70));
    let geo: ReturnType<typeof trailPlot> | null = null, ax: AxLayer | null = null, hov = -1;
    const pts = T.map(p => ({ x:p.x, y:p.y, empty:p.empty }));
    /* a row under the pointer marks its point lightly (the crosshair); the selected point as opsi 2 (C6a): filled in ink,
       the guides stopping at it, its values held on the axes */
    const mark = () => {
      const sv = box.querySelector(':scope > svg') as SVGSVGElement | null; sv?.querySelector('.fdsel')?.remove();
      const i = hov >= 0 ? hov : FW.sel; if (i < 0 || T[i].empty) return;
      const px = geo!.X(T[i].x), py = geo!.Y(T[i].y), P = geo!.P; fdCross(geo!, ax!, pts, px, py, hov < 0);
      if (hov < 0 && sv && px >= P.L - .5 && px <= P.R + .5 && py >= P.T - .5 && py <= P.B + .5) {
        const c = document.createElementNS('http://www.w3.org/2000/svg', 'circle');
        Object.entries({ class:'fdsel', cx:px, cy:py, r:5, fill:'var(--text)', stroke:'var(--surface)', 'stroke-width':1.5, 'pointer-events':'none' }).forEach(([k, v]) => c.setAttribute(k, String(v)));
        sv.appendChild(c);
      }
    };
    // only the drawing goes: the host keeps the module's Reset zoom (a wipe of the whole box took it away for good, UD188)
    const paint = () => { box.querySelector(':scope > svg')?.remove(); box.querySelector(':scope > .fdm-ytl')?.remove(); geo = trailPlot(T, lim, hov >= 0 ? hov : FW.sel, { S, z:FW.z!, id:'fdw-z' }); box.insertAdjacentHTML('afterbegin', geo.html);
      // EXEC-SMOOTH-SCATTER (opsi B): the picture on a canvas under the svg (the grid moves, the numbers fade, the points grow)
      const sv = box.querySelector(':scope > svg') as SVGSVGElement; smoothDraw(box, sv, geo.W!, geo.H!, geo.P, FW.z!, home, geo.ink!);
      ax = axHover(sv, [geo.P.L, geo.P.R]); mark() };
    paint();
    scatterZoom(box, { z:FW.z!, F:Fw, home, svg:() => box.querySelector(':scope > svg'), plot:() => geo!.P, paint, reset:'Reset zoom', resetAbove:true, ease:EASE_MS,
      hover:(mx, my) => fdCross(geo!, ax!, pts, mx, my), leave:() => { ax?.hide(); mark() } });
    const rows = [...w.body.querySelectorAll('.pw-fdt tbody tr[data-i]')] as HTMLElement[];
    const pickRow = (i: number, scroll: boolean) => { FW.sel = FW.sel === i ? -1 : i; rows.forEach(r => r.classList.toggle('sel', +r.dataset.i! === FW.sel)); paint();
      if (scroll && FW.sel >= 0) { const k = rows.findIndex(r => +r.dataset.i! === FW.sel); if (k >= 0) scrollToRow(sc, k) } };
    box.onclick = (e: MouseEvent) => { if ((box as any).__noClick) return; const t = (e.target as Element).closest('.fdw-pt[data-i]') as HTMLElement | null;
      if (t) { pickRow(+t.dataset.i!, true); return }
      const r = (box.querySelector(':scope > svg') as SVGSVGElement).getBoundingClientRect(); let best = -1, bd = 12;
      T.forEach((p, i) => { if (p.empty) return; const d = Math.hypot(geo!.X(p.x) - (e.clientX - r.left), geo!.Y(p.y) - (e.clientY - r.top)); if (d < bd) { bd = d; best = i } });
      if (best >= 0) pickRow(best, true) };
    rows.forEach(tr => {
      tr.onpointerenter = () => { hov = +tr.dataset.i!; paint(); tr.classList.add('hl') };
      tr.onpointerleave = () => { hov = -1; paint(); tr.classList.remove('hl') };
      tr.onclick = () => pickRow(+tr.dataset.i!, false);
    });
    rows.forEach(r => r.classList.toggle('sel', +r.dataset.i! === FW.sel));
    /* the table as tall as the map, whole rows; equal gaps between its columns */
    equalGaps(w.body.querySelector('.pw-fdt') as HTMLTableElement);
    if (!stacked) { const h = box.offsetHeight; side.style.height = h + 'px'; sc.style.flex = 'none'; const foot = side.querySelector('.pw-foot') as HTMLElement | null; fillList(sc, h - (foot ? foot.offsetHeight + 6 : 0)) }
    else { side.style.height = ''; sc.style.flex = 'none'; capList(sc, 8) }
  }

  /* ---- opening, closing, docking ---- */
  const host: Record<Key, () => HTMLElement> = { bs:() => $('bsBody'), acc:() => $('accBody'), inv:() => $('invBody'), fd:() => $('fdBody') };
  const dock = (k: Key) => {
    if ($('workspace').classList.contains('right-collapsed')) $('rpExpand').click();
    const sec = host[k]().closest('.st') as HTMLElement;
    if (sec.classList.contains('collapsed')) (sec.querySelector('.st-head') as HTMLElement).click();
    sec.scrollIntoView({ block:'nearest', behavior:'smooth' });
    sec.classList.add('st-flash'); setTimeout(() => sec.classList.remove('st-flash'), 900);
  };
  function openKey(k: Key) {
    if (isWinOpen(k)) { getWin(k)!.front(); return }
    const n = KEYS.indexOf(k), rp = $('brokerPanel').getBoundingClientRect();
    // a cascade from the widest window's place left of the panel: each later window starts 36 px left of and below the
    // one before, so a part of every window stays in view to be clicked
    const s = SIZE[k], x = Math.max(16, (rp.left > 400 ? rp.left : innerWidth) - SIZE.bs.w - 24 - n * 36), y = 64 + n * 36;
    /* R5 (KNOWN SLOP probe, KS-04): a first window is as tall as the screen leaves under its place (the Broker inventory
       window's 620 px ran 36 px past a 720 px screen); a place and size the user gave are kept (floatwin) */
    const h = Math.max(280, Math.min(s.h, innerHeight - y - 16));
    const w = openWin({ id:k, title:TITLE[k], w:s.w, h, x, y, minW:k === 'bs' ? 520 : 420, minH:280,
      tools:k === 'bs' ? [{ act:'csv', label:'Copy the table as CSV', icon:ICON.csv }] : [],
      onTool:async (act, btn) => {
        if (act !== 'csv') return;
        const text = csvBS(); if (!text) return;
        try { await navigator.clipboard.writeText(text); btn.title = 'Copied'; btn.classList.add('ok') }
        catch { btn.title = 'The browser did not allow copying'; btn.classList.add('err') }
        setTimeout(() => { btn.title = 'Copy the table as CSV'; btn.classList.remove('ok', 'err') }, 1500);
      },
      onDock:() => dock(k), onClose:() => { delete renders[k]; if (k === 'inv') { invCross = null; invFilter = null; Object.assign(IW, { z:null, follow:true, hv:null, panes:[], tKey:'' }) } remember() },   // R5: a window opened again follows the chart
      // the windows whose drawing is sized in code draw again at the new size, once a frame (UI_TABLES_LAYOUT.md L3: the
      // map and its table kept their first size when the window was resized, UD188); the others follow their CSS
      onResize:() => { if ((k === 'inv' || k === 'fd') && !rzf[k]) rzf[k] = requestAnimationFrame(() => { rzf[k] = 0; renders[k]?.() }) } });
    w.el.addEventListener('pointermove', e => { const t = (e.target as HTMLElement).closest('[data-tip]') as HTMLElement | null; t ? ctx.showStTip(e.clientX, e.clientY, ctx.tipHtml(t.dataset.tip!)) : ctx.hideStTip() });
    w.el.addEventListener('pointerleave', ctx.hideStTip);
    renders[k] = k === 'bs' ? () => renderBS(w) : k === 'acc' ? () => renderAcc(w) : k === 'fd' ? () => renderFD(w) : () => renderInv(w);
    if (k === 'inv') S.ensureDefaults();
    renders[k]!(); remember();
  }

  /* the ⤢ button in each panel's header (a sibling of the header button: a button cannot hold another) */
  KEYS.forEach(k => {
    const sec = host[k]()?.closest('.st') as HTMLElement;
    if (!sec || sec.querySelector('.st-pop')) return;
    const b = document.createElement('button');
    b.type = 'button'; b.className = 'icon-btn st-pop'; b.innerHTML = ICON.pop;
    b.title = `Open ${TITLE[k]} in a window`; b.setAttribute('aria-label', b.title);
    b.onclick = () => openKey(k);
    sec.classList.add('has-pop'); sec.appendChild(b);
  });

  /* every window redraws on new data, on a broker change, and (raf) on the chart's range */
  const all = () => Object.values(renders).forEach(r => r!());
  S.listen(all);
  let raf = 0;
  ctx.chart.timeScale().subscribeVisibleLogicalRangeChange(() => {
    if (raf) return;
    raf = requestAnimationFrame(() => { raf = 0; renders.inv?.(); if (state.bs.p.n === 'view') renders.bs?.(); if (state.acc.p.n === 'view') renders.acc?.() });
  });
  ctx.onCross(i => invCross?.(i === null ? null : String(ctx.dates[i])));
  let reopen: Key[] = [];
  try { reopen = JSON.parse(store.get(OPEN_KEY) || '[]') || [] } catch { /* none */ }
  reopen.filter(k => k in TITLE).forEach(openKey);
}
