/* The Strategy Monitor (EXEC-STRATEGY-ENGINE S2; the agreed mockup v4): two tabs beside one chart. The state is asked every POLL_MS while the page is
   seen; a new closed candle redraws what it changed and reads the candles again, a price alone moves the figures of the open trades and the
   last candle. Every figure and word of a condition is the engine's (src/types.ts). */
import { capList, evenTable, fitList } from '../../shared/table-fit.ts';
import { sortMark, sortNote, type SortKey } from '../../shared/table-sort.ts';
import { axHover } from '../../shared/chart-zoom.ts';
import { num } from '../../shared/fmt.ts';
import { legendHtml, wireLegend } from '../../shared/legend.ts';
import { headRow, watchHeadRow } from '../../pattern_scan/src/headrow.ts';
import { makeSplit } from '../../pattern_scan/src/split.ts';
import { makeAi } from './ai.ts';
import { makeBoard } from '@edge-lab-board';
import { aiLogo, logo, watchLogos } from './logo.ts';
import type { OnTable } from './ai-add.ts';
import type { AiApi } from './ai-types.ts';
import { Said } from './api.ts';
import { makeChart, type View } from './chart.ts';
import { bandOf, ended, health, hhmm, howNear, left, ordersOf, overFar, SCORE_BANDS, ratio, sg, stamp, ud, usd, usdShort, usdSigned, waits, whyNot, type Order } from './model.ts';
import { openSettings } from './settings.ts';
import { ownHead } from '../../shared/phone-own-head.ts';
import { openLink, telegramRow } from './telegram.ts';
import { esc, markRow, sorted, table, wireHeads, wireRows, type Col } from './tables.ts';
import type { Api, BarsAnswer, ChartAnswer, CondRow, Past, Row, Side, State, Switched, Telegram, Ticker, Trade } from './types.ts';
import { grid, LINES, setupView, tradeView } from './view.ts';
import { reportView } from './report.ts';
import { thesisHtml, type Levels } from './thesis.ts';
import { adjustCard, at as worth, wrong, type Put } from './adjust.ts';
import { actives, bar, bare, fitNames, list, stepCard, summary, triggers, waiting } from './steps.ts';

export const POLL_MS = 5000;
const SPLIT = 'edge.pattern_split.sm', NARROW = '(max-width:1010px)', FEW = 6, SCORE_H = 132;
const ic = (n: string) => `<svg class="ic ic-sm" aria-hidden="true"><use href="#i-${n}"/></svg>`, clamp = (v: number) => Math.max(0, Math.min(1, v));
/** the direction as a mark, where the table has no column for it */
const way = (t: Trade) => `<i class="wy ${t.side === 'long' ? 'up' : 'dn'}" title="${t.side === 'long' ? 'Long' : 'Short'}" aria-label="${t.side === 'long' ? 'Long' : 'Short'}">${t.side === 'long' ? '▲' : '▼'}</i>`;
const dirc = (s: Side) => `<span class="dirc ${s === 'long' ? 'up' : 'dn'}"><i aria-hidden="true">${s === 'long' ? '▲' : '▼'}</i><span class="dw">${s === 'long' ? 'Long' : 'Short'}</span></span>`;
/** the Setups table's columns, the widest set first */
interface Cols { wait: boolean; left: boolean; /** the switch; else it stands over the setup's list */ sw: boolean; edge: number; gap: number; /** the least a name and the steps keep */ name: number; steps: number }
const COLS: readonly Cols[] = [{ wait: true, left: true, sw: true, edge: 16, gap: 14, name: 152, steps: 186 }, { wait: false, left: true, sw: true, edge: 16, gap: 12, name: 152, steps: 150 }, { wait: false, left: false, sw: false, edge: 10, gap: 8, name: 118, steps: 88 }];
/** the candles a chart can show, in 5-minute ones */
const CANDLES: Readonly<Record<string, number>> = { '5m': 1, '15m': 3, '1h': 12, '4h': 48, '1D': 288 };
const SIDES: readonly Side[] = ['long', 'short'];
const rowId = (r: Row) => `${r.ticker}|${r.setup}`;
type Tab = 'setups' | 'trades' | 'ai' | 'ind'; type Low = 'closed' | 'orders' | 'record'; type Sorted_ = 'setups' | 'open' | 'closed' | 'orders';

export function start(api: Api & AiApi) {
  const $ = <T extends HTMLElement = HTMLElement>(s: string, r: ParentNode = document) => r.querySelector(s) as T;
  const st = { tab: 'setups' as Tab, sel: '', trade: '', low: 'closed' as Low, dir: 'all', show: 'all', q: '', set: 'all', fam: '5m', tf: 1, skipped: false, keys: { setups: [{ k: 'score', dir: -1 }], open: [], closed: [], orders: [] } as Record<Sorted_, SortKey[]> };
  let S: State | null = null, past: Past | null = null, pastOf = '', refused = '', misses = 0, signedOut = false;
  /* ---- the engine's answers, by what the page shows ---- */
  const tick = (t: string): Ticker | undefined => S!.tickers.find(q => q.ticker === t), sym = (t: string) => tick(t)?.symbol ?? t.split(':').pop()!, setupName = (id: string) => S!.setups.find(s => s.id === id)?.name ?? S!.rows.find(r => r.setup === id)?.name ?? allTrades().find(t => t.setup === id && t.name)?.name ?? id;
  /** the strategy in one sentence */
  const about = (r: Row) => S!.setups.find(s => s.id === r.setup)?.about ?? '';
  const decOf = (t: string) => tick(t)?.decimals ?? allTrades().find(q => q.ticker === t)?.decimals ?? 2, pr = (v: number | null, t: string) => num(v, decOf(t)), open = () => S!.running.filter(t => t.status === 'open'), over = () => past?.trades ?? [], real = () => over().filter(t => t.status === 'closed');
  const allTrades = () => [...S!.running, ...over()];
  /** the trades that are over, of this state, are read: until then a trade that just ended is in neither list */
  const pastRead = () => past !== null && pastOf === S!.over;
  /** draws a list again and gives the keyboard its row or its head back */
  function holding(el: HTMLElement, draw: () => void) {
    const a = document.activeElement, q = a instanceof HTMLElement && el.contains(a) ? a.closest<HTMLElement>('tr[data-id],th[data-k]') : null, sw = a instanceof HTMLInputElement && !!q?.dataset.id ? ' .tsw input' : '', at = !q ? '' : q.dataset.id ? `tr[data-id="${CSS.escape(q.dataset.id)}"]${sw}` : `th[data-k="${q.dataset.k}"]`; draw(); if (!at) return;
    const to = el.querySelector<HTMLElement>(at); if (to) to.focus({ preventScroll: true }); else if (q!.dataset.id) { moved = q!.dataset.id; if (el.id === 'tw') el.querySelector<HTMLElement>('tr.on')?.focus({ preventScroll: true }) }       // a signal that left its list gives the keyboard to the row chosen now
  }
  /** the row the keyboard was on left its list: a trade that ended stands in the other one, once that is read */
  let moved = '';
  function follow() { if (!moved || document.activeElement !== document.body) { moved = ''; return } const to = $(`#lt tr[data-id="${CSS.escape(moved)}"]`); if (to) { moved = ''; to.focus({ preventScroll: true }) } }

  /* ---- Setups ---- */
  /** a row's switch (UD1005): in the table's last column, or over the setup's list where the table has no room for it */
  const on = (r: Row) => r.trade !== false, held = (r: Row) => !S!.sides[r.side], turn_ = (r: Row) => { const words = held(r) ? `${r.side === 'long' ? 'Long' : 'Short'} trades are paused` : on(r) ? 'On: a signal opens a trade' : 'Off: a signal is told, no trade is opened'; return `<label class="swl" title="${words}"><span class="toggle${held(r) ? ' held' : ''}"><input type="checkbox" role="switch" aria-label="${esc(`Open trades of ${r.name} on ${sym(r.ticker)}${held(r) ? `. ${words}` : ''}`)}"${on(r) ? ' checked' : ''}><span class="track"></span><span class="thumb"></span></span></label>` };
  /** the table as it was laid out last: its rows by id, and what its columns were measured on. A search, a filter or another order changes none of that: the rows are put in their order and nothing is measured again (PAGE_PERFORMANCE: a view change in 100 ms, ERRORS M1923) */
  let laid: { of: Row[]; how: string; rows: Map<string, HTMLElement> } | null = null;
  function drawSetups() {
    const all = S!.rows, q = st.q.trim().toLowerCase(), list = all.filter(r => (st.dir === 'all' || st.dir === r.side) && (st.show === 'all' || (st.show === 'buy' ? r.signal : r.stage > 0)) && (st.set === 'all' || (st.set === 'ai' ? !!r.ai : st.set === 'own' ? !!r.own : r.setup === st.set)) && (!q || `${sym(r.ticker)} ${tick(r.ticker)?.name ?? ''} ${r.name}`.toLowerCase().includes(q)));
    const value = (r: Row, k: string): unknown => k === 'score' ? r.score : k === 'left' ? r.left_s : k === 'asset' ? sym(r.ticker) : k === 'set' ? r.name : null, keys = st.keys.setups, L = sorted(list, keys, value, (a, b) => b.score - a.score || rowId(a).localeCompare(rowId(b)));
    if (!L.some(r => rowId(r) === st.sel) && L.length) st.sel = rowId(L[0]);
    const how = () => JSON.stringify([W, S!.settings, S!.sides]), whole = sorted(all, keys, value, (a, b) => b.score - a.score || rowId(a).localeCompare(rowId(b)));
    const hd = (k: string, h: string, c: string) => `<th class="${c}${keys.some(x => x.k === k) ? ' on' : ''}" data-k="${k}" tabindex="0">${h}<span class="ar arr">${sortMark(keys, k)}</span></th>`, el = $('#tw'), W = el.clientWidth;
    const go = (r: Row) => `<span class="pill go${r.side === 'long' ? '' : ' sl'}">${r.side === 'long' ? 'Buy' : 'Sell'}</span>`;
    const line = (r: Row, c: Cols) => { const id = rowId(r), s = sym(r.ticker), m = r.left_s === null ? null : r.left_s / 60; return `<tr data-id="${id}" tabindex="0" aria-selected="${id === st.sel}" class="${id === st.sel ? 'on' : ''}${r.signal ? ' buy' : ''}${on(r) && !held(r) ? '' : ' poff'}"><td class="l ct"><span class="tkc">${logo(r.ticker)}<b>${esc(s)}</b></span></td><td class="l cs">${dirc(r.side)}<span title="${esc(about(r) ? `${r.name}: ${about(r)}` : r.name)}${r.ai ? `, of ${niceAi(r.ai.trader)}` : r.own ? ', private research' : ''}">${esc(r.name)}</span></td><td class="r cv">${r.signal && !c.left ? go(r) : `<span class="pv">${r.score}</span>`}</td><td class="l stp1">${bar(r)}</td>${c.wait ? `<td class="l cw">${waiting(r)}</td>` : ''}${c.left ? `<td class="r cl0">${r.signal ? go(r) : `<span class="${m !== null && m < 60 ? 'soon' : m === null ? 'mut' : ''}">${left(r.left_s)}</span>`}</td>` : ''}${c.sw ? `<td class="r tsw">${turn_(r)}</td>` : ''}</tr>` };
    let again = L.length > 0 && laid !== null && laid.of === all && laid.how === how() && el.querySelector('table') !== null;
    if (again) { const H = [...el.querySelectorAll<HTMLElement>('th[data-k]')]; for (const h of H) { const k = h.dataset.k!; h.classList.toggle('on', keys.some(x => x.k === k)); h.querySelector('.ar')!.innerHTML = sortMark(keys, k) } again = !H.some(h => h.scrollWidth > h.clientWidth) }      // a second key makes a mark wider: laid out anew where its head has no room for it
    if (!again) laid = null; if (again) { /* the rows below */ }
    else if (!L.length) el.innerHTML = all.length ? `<div class="empty"><strong>No setup matches</strong>${st.show === 'buy' && list.length === 0 && !q && st.dir === 'all' ? 'No signal at this candle.' : 'Change the search or the filters.'} <button class="lnk" type="button" data-clear="1">Show all</button></div>` : '<div class="empty"><strong>The engine is reading the candles</strong>The setups show here in a few seconds.</div>';
    // as many columns as stand whole in the room, whatever the names: the last set stays whole by itself. A second sort key makes the mark after a head wider
    else for (let k = W < 400 ? 2 : W < 560 ? 1 : 0; k < COLS.length; k++) {
      const c = COLS[k], two = keys.length > 1; el.innerHTML = `<table class="su"><thead><tr>${hd('asset', 'Ticker', 'l ct') + hd('set', 'Signal', 'l cs') + hd('score', 'Score', 'r cv')}<th class="l stp1">Steps</th>${c.wait ? '<th class="l cw">Waiting for</th>' : ''}${c.left ? hd('left', 'Time left', 'r cl0') : ''}${c.sw ? '<th class="r tsw">Trade</th>' : ''}</tr></thead><tbody>${whole.map(r => line(r, c)).join('')}</tbody></table>`;
      const t = el.querySelector('table')!; evenTable(t, W, { sides: ['l', 'l', 'r', 'l', ...(c.wait ? ['l' as const] : []), ...(c.left ? ['r' as const] : []), ...(c.sw ? ['r' as const] : [])], lead: c.edge, tail: c.edge, headMin: two ? 26 : 18, solid: 'svg,.slg,.dirc,.pill,.toggle', cap: { col: 1, min: c.name - (two && !c.wait ? 16 : 0), max: Math.max(160, W * .25) }, fill: { col: 3, gap: c.gap, min: c.steps, want: W * .38 } });
      if (parseFloat(t.style.width) <= W + .5) break;
    }
    $('#tabSetups').classList.toggle('swh', L.length > 0 && !el.querySelector('td.tsw')); $('#tabSetups').classList.toggle('slim', L.length > 0 && !el.querySelector('.cl0'));
    if (L.length && !again) { fitNames(el); laid = { of: all, how: how(), rows: new Map([...el.querySelectorAll<HTMLElement>('tbody tr')].map(q => [q.dataset.id!, q])) } }
    if (laid) { el.querySelector('tbody')!.replaceChildren(...L.map(r => laid!.rows.get(rowId(r))!)); markRow(el, st.sel) }
    steps.drawn(); wireHeads(el, k => ['asset', 'set'].includes(k), () => st.keys.setups, k => { st.keys.setups = k; drawSetups() }); wireRows(el, id => { st.sel = id; markRow(el, id); void chosen() }); el.querySelectorAll<HTMLElement>('td.tsw').forEach(q => { q.onclick = e => e.stopPropagation() });       // a switch turned chooses no row
    $('#tS').textContent = `${L.length} of ${all.length}`; $('#tabSetups .hl').classList.toggle('nosign', !el.querySelector('.sl :is(svg,.adot)')); const nt = sortNote(keys, k => ({ score: 'Score', left: 'Time left', asset: 'Ticker', set: 'Signal' } as Record<string, string>)[k]); $('#tN').textContent = nt; $('#tN').hidden = !nt;
    rowsShown = L.length; fitSetups();
  }
  const niceAi = (t: string) => t.replace(/^claude-/, 'Claude '), months = (t: number) => new Date(t * 1000).toLocaleString('en-GB', { month: 'short', year: 'numeric', timeZone: 'UTC' });
  /** the strategies of the AI traders on the table, for their own tab; null: this server adds none */
  const table_ = (): ReadonlyMap<string, OnTable> | null => !S?.adds ? null : new Map(S.setups.filter(q => q.ai).map(q => [`${q.ai!.trader}|${q.ai!.key}`, { setup: q.id, title: q.name, version: q.ai!.version, coins: S!.rows.filter(r => r.setup === q.id).map(r => r.ticker) }]));
  /** whose strategy it is, and what its rule made on this coin on past candles */
  function drawPast(r: Row) {
    const el = $('#dA'), p = r.ai || r.own ? r.past ?? null : null; el.hidden = !p; if (!p) { el.innerHTML = ''; return } const a = p.all, k = (h: string, v: string, c = '') => `<div><span>${h}</span><b class="${c}">${v}</b></div>`, pc = (v: number | null) => v === null ? '—' : `${sg(v, 1)}%`;
    el.innerHTML = `<div class="fr">${r.ai ? `<button type="button" class="lnk" data-ai="${esc(r.ai.trader)}|s|${esc(r.ai.key)}">${aiLogo(r.ai.trader, 14)}${niceAi(r.ai.trader)}, version ${r.ai.version}</button>` : `<b title="${esc(r.own!.remark ?? '')}">Private research, version ${r.own!.version}</b>`}<span>${esc(sym(r.ticker))}${r.own ? '' : ' on past candles'} since ${p.since ? months(p.since) : '—'}, after costs</span>${r.own?.remark ? `<span class="rmk" title="${esc(r.own.remark)}">${esc(r.own.remark)}</span>` : ''}</div><div class="pg6">${k('Trades', String(a[0])) + k('Won', a[1] === null ? '—' : num(a[1], 0) + '%') + k('Avg win', pc(a[2]), 'up') + k('Avg loss', pc(a[3]), 'dn') + k('Win / loss', ratio(a) === null ? '—' : num(ratio(a)!, 1) + 'x') + k('Expectancy', pc(a[4]), ud(a[4] ?? 0)) + k('Profit factor', a[7] === null ? '—' : num(a[7], 2))}</div>`;
  }
  /** the height of the figures of the past, the same whichever row is chosen: a click on a row without them must not move the rows either */
  function strip(): number { const el = $('#dA'), r = S!.rows.find(q => q.past), on = S!.rows.find(q => rowId(q) === st.sel); if (!r) return 0; if (!el.hidden) return el.offsetHeight; drawPast(r); const h = el.offsetHeight; if (on) drawPast(on); return h }
  let rowsShown = 0; const steps = stepCard($('#tw'), id => S?.rows.find(r => rowId(r) === id), () => st.sel);
  /** whole rows in a room that does not depend on the row chosen, so that a click never moves the rows under the pointer: up to six rows stand whole and the conditions take the rest; of a longer list, or in a low window, the
      card under it has the height its conditions (up to six) and the score need, less where four rows would not stand; its one sentence is taken from that, and from no row of the table (UD1177). What a setup needs more of it takes from the score, then its conditions scroll */
  function fitSetups() {
    const el = $('#tw'), tab = $('#tabSetups'), card = $('.tabc', tab), c = $('.cond', tab), at = el.scrollTop, narrow = matchMedia(NARROW).matches; el.style.height = el.style.flex = c.style.height = ''; tab.classList.toggle('few', rowsShown <= FEW); if (!el.querySelector('table')) return;
    for (const q of el.querySelectorAll<HTMLElement>('tbody tr')) q.style.height = ''; el.scrollTop = 0;
    if (narrow) { if (rowsShown > FEW) capList(el, 8) } else {
      const all = S!.rows, li = c.querySelector<HTMLElement>('.cdl li:not(.hd)'), pn = $('#scw').parentElement!, hid = pn.classList.contains('nosc'), one = (pn.classList.remove('nosc'), (li && parseFloat(getComputedStyle(li).minHeight)) || 36),      // the height of a condition as it is beside the score, also where the last row left that no room
         two = all.some(q => triggers(q).length && actives(q).length), most = Math.max(...all.map(q => q.conditions.length)), need = (n: number) => $('.ph', c).offsetHeight + $('#dD').offsetHeight + strip() + (n + 1) * one + (two ? one : 0); pn.classList.toggle('nosc', hid);
      const own = 5 + [...card.children].reduce((q, e) => q + (e === el ? 0 : (e as HTMLElement).offsetHeight), 0) + el.querySelector('thead')!.offsetHeight, row = tall(), room = tab.clientHeight - 12;
      if (rowsShown > FEW || own + rowsShown * row + need(most) > room) { tab.classList.remove('few'); c.style.height = Math.max(need(1), Math.min(need(Math.min(most, 6)) - (rowsShown > FEW ? $('#dD').offsetHeight : 0), room - own - Math.min(4, rowsShown) * row)) + 'px'; fitList(el) }
    }
    // after a resize the list stands on whole rows again, on the row it stood on
    el.scrollTop = topRow === null ? at : topRow * tall();
  }
  /** the first row in sight while everything is laid out again in another size */
  let topRow: number | null = null;
  const tall = () => $('#tw tbody tr')?.getBoundingClientRect().height ?? 0, resized = (f: () => void) => { const h = tall(); topRow = h ? Math.round($('#tw').scrollTop / h) : null; try { f() } finally { topRow = null } };
  /** the candles offered: a rule judged on 1h or 4h is read on those */
  function frames(r: Row | null) { const fam = r?.tf ?? '5m'; if (fam === st.fam) return; st.fam = fam; const K = Object.keys(CANDLES), a = Math.max(0, Math.min(K.length - 3, K.indexOf(fam) - 1)); st.tf = CANDLES[fam] ?? 1; $('#tfs').innerHTML = K.slice(a, a + 3).map(w => `<button type="button" data-g="tf:${CANDLES[w]}">${w}</button>`).join(''); controls(); chart.tf(st.tf) }
  /** the strategy in one sentence, in a room that holds the longest one there is, so that a click moves nothing under it */
  let roomFor = ''; function oneLine(r: Row) { const el = $('#dD'), W = el.clientWidth, say = about, all = [...new Set(S!.rows.map(say))], k = W + '|' + all.length; if (k !== roomFor) { roomFor = k; el.style.minHeight = ''; el.style.minHeight = Math.max(...all.map(w => { el.textContent = w; return el.offsetHeight })) + 'px' } el.textContent = say(r) }
  function drawConds(r: Row) {
    const s = sym(r.ticker), t = tick(r.ticker)?.candle_t ?? null, until = r.left_s === null || t === null ? null : t + 300 + r.left_s;
    $('#dT').innerHTML = `${logo(r.ticker, 18)}${esc(s)} · ${esc(r.name)}`; $('#dS').textContent = summary(r, until); $('#dSw').innerHTML = `Trade${turn_(r)}`;
    const long = (f: (c: CondRow) => string) => { const n = Math.max(...r.conditions.map(c => f(c).length)); return n > 13 ? Math.ceil(n * 7.7) + 'px' : '0px' }; $('#dl').style.setProperty('--nv', long(c => c.met ? '' : c.now + '   ')); $('#dl').style.setProperty('--nd', long(c => c.needs));
    oneLine(r); drawPast(r); $('#dl').innerHTML = list(r); steps.drawn();
  }
  $('#scL').innerHTML = SCORE_BANDS.map((q, k) => `<span><i style="background:var(${q.c})"></i>${k ? k < SCORE_BANDS.length - 1 ? `${q.from} to ${SCORE_BANDS[k + 1].from}` : `${q.from} and over` : `Under ${SCORE_BANDS[1].from}`}</span>`).join('');
  /** the score of the chosen setup over the last 24 hours, every 15 minutes */
  function drawScore(r: Row) { $('#dl').style.maxHeight = ''; scoreOf(r); wholeConds() }
  /** a list of conditions that scrolls ends on a whole row, and not on a heading with nothing under it (KNOWN SLOP KS-03, ERRORS M2059) */
  function wholeConds() {
    const el = $('#dl'), room = el.clientHeight; if (!room || el.scrollHeight <= room + 1) return; const at = el.scrollTop; el.scrollTop = 0; const top = el.getBoundingClientRect().top; let h = 0;
    for (const li of el.children) { const b = li.getBoundingClientRect().bottom - top; if (b > room + .5) break; if (!li.classList.contains('hd')) h = b } if (h) el.style.maxHeight = h + 'px'; el.scrollTop = at;
  }
  function scoreOf(r: Row) {
    const el = $('#sc'), box = $('#scw'), pn = box.parentElement!; el.innerHTML = ''; pn.classList.remove('nosc'); if (!box.offsetParent) return; if (el.clientHeight < 64) { pn.classList.add('nosc'); return }
    const v = r.scores; if (v.length < 2) return; const a = v[0].t, z = v[v.length - 1].t, W = el.clientWidth, H = el.clientHeight, L = 28, R = W - 8, T = 6, B = H - 20, X = (t: number) => L + (t - a) / (z - a) * (R - L), Y = (q: number) => T + (100 - q) / 100 * (B - T); let g = '';
    for (const q of [0, 50, 100]) g += `<line class="grid" x1="${L}" x2="${R}" y1="${Y(q)}" y2="${Y(q)}"/><text class="ax" data-ax="yl" x="${L - 8}" y="${Y(q) + 3.5}" text-anchor="end">${q}</text>`;
    const n = (W > 460 ? 4 : 8) * 3600; for (let q = Math.ceil((a + 25200) / n) * n - 25200; q <= z; q += n) if (X(q) > L + 14 && X(q) < R - 14) g += `<text class="ax" data-ax="x" x="${X(q)}" y="${B + 16}" text-anchor="middle">${hhmm(q)}</text>`;
    const d = v.map((q, k) => k ? `H${X(q.t).toFixed(1)}V${Y(q.v).toFixed(1)}` : `M${X(q.t).toFixed(1)} ${Y(q.v).toFixed(1)}`).join('');
    /* each piece in the colour of its own value (UD990, the user 2026-12-28: "spt conditional formatting kalau di excel"): the ground under it, and the line, whose
       colour changes where it passes a limit (a hair under it, so a line that lies on the limit is whole in the colour above it) */
    const now = v[v.length - 1].v, runs: { k: number; d: string }[] = [];   // pieces of one colour are one shape, and two shapes meet on a whole pixel: no seam between them
    v.slice(0, -1).forEach((q, i) => { const k = bandOf(q.v), x1 = Math.round(X(v[i + 1].t)), on = runs[runs.length - 1], step = `V${Y(q.v).toFixed(1)}H${x1}`; if (on?.k === k) on.d += step; else runs.push({ k, d: `M${Math.round(X(q.t))} ${B}${step}` }) });
    const fill = runs.map(q => `<path class="sgr" d="${q.d}V${B}Z" fill="var(${SCORE_BANDS[q.k].c})" opacity=".17"/>`).join('');
    const at = (q: number) => ((Y(q) + 1.2 - T) / (B - T)).toFixed(4), stops = [...SCORE_BANDS].reverse().map((q, i, l) => { const c = `stop-color="var(${q.c})"`; return `<stop offset="${i ? at(l[i - 1].from) : 0}" ${c}/><stop offset="${i < l.length - 1 ? at(q.from) : 1}" ${c}/>` }).join('');
    $('#scN').innerHTML = `<b style="color:var(${SCORE_BANDS[bandOf(now)].c}t)">${now}</b> now`;
    el.innerHTML = `<svg width="${W}" height="${H}" role="img" aria-label="Score over the last 24 hours, now ${r.score}"><defs><linearGradient id="scg" gradientUnits="userSpaceOnUse" x1="0" x2="0" y1="${T}" y2="${B}">${stops}</linearGradient></defs>${g}${fill}<path class="sln" d="${d}" fill="none" stroke="url(#scg)" stroke-width="2" stroke-linejoin="round"/><circle cx="${X(z)}" cy="${Y(now)}" r="4" fill="var(${SCORE_BANDS[bandOf(now)].c})" stroke="var(--surface)" stroke-width="1.5"/></svg>`;
    const ax = axHover(el.querySelector('svg') as SVGSVGElement, [L, R]); el.onpointerleave = () => ax.hide(); el.onpointermove = e => { const t = a + (e.clientX - el.getBoundingClientRect().left - L) / (R - L) * (z - a); let k = 0; while (k < v.length - 1 && Math.abs(v[k + 1].t - t) <= Math.abs(v[k].t - t)) k++; const p = v[k]; ax.show({ lines: [[X(p.t), T, X(p.t), B], [L, Y(p.v), R, Y(p.v)]], chips: [{ ax: 'yl', x: L - 8, y: Y(p.v) + 3.5, a: 'end', t: String(p.v) }, { ax: 'x', x: X(p.t), y: B + 16, a: 'middle', t: hhmm(p.t) }] }) };
  }

  /* ---- Trades ---- */
  const tk = (t: Trade) => `${logo(t.ticker, 18)}<b>${esc(sym(t.ticker))}</b> ${way(t)}<span class="mut sn">${esc(setupName(t.setup))}</span>`, when = (t: number) => stamp(t).replace(/ (\d\d:\d\d)$/, ' <span class="tm">$1</span>'), narrow = (el: HTMLElement) => el.classList.toggle('nar', el.clientWidth < 430), sortOf = (k: Sorted_) => ({ get: () => st.keys[k], set: (v: SortKey[]) => { st.keys[k] = v; drawTrades() } });
  /** where the price is between the stop and the target, the entry marked */
  function track(t: Trade) {
    const q = t.side === 'long' ? 1 : -1, last = t.price ?? t.entry!, far = 3 * Math.abs(t.entry! - (t.rule?.stop ?? t.stop!)), top = t.target ?? (q > 0 ? Math.max(t.entry! + far, last) : Math.min(t.entry! - far, last)), w = (v: number) => clamp((v - t.stop!) / (top - t.stop!)) * 100, e = w(t.entry!), p = (v: number | null) => pr(v, t.ticker);
    return `<span class="trk" title="Stop ${p(t.stop)}, entry ${p(t.entry)}, now ${p(last)}, ${t.target ? 'take profit ' + p(t.target) : 'no take profit'}"><i class="z1" style="width:${e}%"></i><i class="z2${t.target ? '' : ' nt'}" style="left:${e}%"></i><i class="e" style="left:${e}%"></i><i class="p ${ud(q * (last - t.entry!))}" style="left:${w(last)}%"></i></span><span class="trl"><span><i>Stop </i>${p(t.stop)}</span><span>${t.target ? '<i>Target </i>' + p(t.target) : 'No target'}</span></span>`;
  }
  /** the two prices under the bar never touch: the words go first (the head says them), then the bar grows, one width for all rows */
  function roomy(el: HTMLElement) {
    const L = [...el.querySelectorAll<HTMLElement>('.trl')]; if (!L.length) return; el.classList.remove('bare', 'two'); el.style.removeProperty('--trk'); const base = L[0].getBoundingClientRect().width, need = () => Math.ceil(Math.max(...L.map(l => [...l.children].reduce((n, c) => n + c.getBoundingClientRect().width, 0)))) + 12;
    if (need() > base && el.clientWidth < 430) el.classList.add('two', ...(el.clientWidth < 345 ? ['bare'] : []));      // a phone: one under the other, with their words where it has the room
    else if (need() > base) { el.classList.add('bare'); const n = need(); if (n > base) el.style.setProperty('--trk', n + 'px') }
  }
  function drawKpis() {
    const t = S!.totals, s = S!.settings, waiting = t.open - open().length, k = (a: string, v: string, b: string, q = '', about = '') => `<div class="kc"${about ? ` title="${esc(about)}"` : ''}><span>${a}</span><b class="${q}">${v}</b><small>${b}</small></div>`;
    $('#kp').innerHTML = k('Running result', usdSigned(t.result_usd), `${sg(t.result_usd / s.balance * 100)}% of balance`, ud(t.result_usd)) + k('In the market', usd(t.size_usd, 0), waiting ? `${open().length} open, ${waiting} to open` : `${t.open} of ${s.max_open} trades`) + k('If all stops hit', usd(-t.risk_usd, 0), `${num(t.risk_usd / s.balance * 100, 1)}% of balance`, '', STOPS) + k('Closed today', usdSigned(t.closed_today), `limit ${usd(-s.balance * s.day_loss_pct / 100, 0)} a day`, ud(t.closed_today)) + k('Paper balance', usd(t.balance, 0), `started at ${usd(s.balance, 0)}`);
  }
  const WAITS = 'about 1.75 times the distance of its stop, as its backtest had it, for that stop waits until its candle closes', TOUCHED = 'the distance of its stop and both fees', STOPS = `What the open trades lose when each reaches its stop. A trade of Merah: ${WAITS}. One of an AI trader’s strategy: ${TOUCHED}.`, stopOf = (t: Trade) => `What it loses at its stop: ${t.close_tf === 'touch' ? TOUCHED : WAITS}.`, dueAt = (t: Trade) => hhmm(t.due ?? t.signal_t + 300);
  const pick = (id: string) => { st.trade = id; markRow($('#ot'), id); markRow($('#lt'), id); void chosen() };
  function drawOpen() {
    const o = open(), now = Math.max(0, ...S!.tickers.map(t => (t.candle_t ?? 0) + 300)), waiting = S!.running.length - o.length;
    if (o.length) table<Trade>($('#ot'), [{ k: 'dir', h: 'Direction', side: 'l', text: true, cell: t => dirc(t.side), v: t => t.side === 'long' ? 1 : -1, hide: 600 }, { k: 'key', h: 'Ticker', side: 'l', text: true, cell: t => `<span class="tkc">${logo(t.ticker)}<span><b>${esc(sym(t.ticker))}</b><small>${way(t)}${esc(setupName(t.setup))}${t.rule ? ', <b class="adt">adjusted</b>' : ''}</small></span></span>`, v: t => sym(t.ticker) + setupName(t.setup) }, { k: 'p', h: 'Entry', side: 'r', cell: t => `${pr(t.entry, t.ticker)}<small>${stamp(t.entry_t!)}</small>`, v: t => t.entry, hide: 430 }, { k: 'last', h: 'Now', side: 'r', cell: t => pr(t.price ?? null, t.ticker), v: t => t.price ?? null, hide: 520 },
      { k: 'ret', h: 'Result', side: 'r', cell: t => `<b class="${ud(t.result_pct ?? 0)}">${sg(t.result_pct ?? 0)}%</b><small class="${ud(t.result_usd ?? 0)}">${usdSigned(t.result_usd ?? 0)}</small>`, v: t => t.result_pct }, { k: 'pos', h: 'Stop to target', side: 'l', cell: track, v: t => ((t.price ?? t.entry!) - t.stop!) / ((t.target ?? t.entry! + 8 * (t.entry! - t.stop!)) - t.stop!) }, { k: 'until', h: 'Time left', side: 'r', cell: t => left(t.until! - now), v: t => t.until, hide: 640 }], o, st.trade, sortOf('open'), pick, roomy);
    else $('#ot').innerHTML = `<div class="empty"><strong>${waiting ? `Opens at ${hhmm(Math.min(...S!.running.map(t => t.due ?? t.signal_t + 300)))} WIB` : 'No open trade'}</strong>${waiting ? 'A signal was taken. Its trade opens with the first price from then on.' : 'A signal opens one here.'}</div>`; $('#oS').textContent = o.length ? `${o.length} running` : '';
  }
  function drawLow() {
    const c = over(), cl = real(), nsk = c.length - cl.length, sk = $('#bSk'), el = $('#lt'); document.querySelectorAll<HTMLElement>('#ltabs [role=tab]').forEach(q => q.setAttribute('aria-selected', String(q.dataset.l === st.low)));
    sk.hidden = st.low !== 'closed' || !nsk; sk.textContent = `${st.skipped ? 'Hide' : 'Show'} skipped (${nsk})`; sk.setAttribute('aria-pressed', String(st.skipped)); el.style.height = ''; let note = '';
    if (!past) { el.innerHTML = '<div class="empty">Loading…</div>'; $('#lF').textContent = ''; return }
    if (st.low === 'closed') {
      const cols: Col<Trade>[] = [{ k: 'i', h: st.skipped ? 'Signal' : 'Opened', side: 'l', cell: t => when(t.entry_t ?? t.signal_t + 300), v: t => t.entry_t ?? t.signal_t + 300 }, { k: 'key', h: 'Ticker', side: 'l', text: true, cell: tk, v: t => sym(t.ticker) + setupName(t.setup) }, { k: 'p', h: 'Entry', side: 'r', cell: t => t.entry === null ? '—' : pr(t.entry, t.ticker), v: t => t.entry, hide: 560 }, { k: 'x', h: 'Exit', side: 'r', cell: t => t.exit === null ? '—' : pr(t.exit, t.ticker), v: t => t.exit, hide: 560 }, { k: 'why', h: 'Ended by', side: 'l', text: true, cell: t => t.status === 'skipped' ? `<span class="mut">${ended(t)}</span>` : ended(t), v: ended, hide: 400 },
        { k: 'held', h: 'Held', side: 'r', cell: t => t.ended_t === null ? '—' : left(t.ended_t - t.entry_t!), v: t => t.ended_t === null ? null : t.ended_t - t.entry_t!, hide: 660 }, { k: 'ret', h: 'Result', side: 'r', cell: t => t.result_pct === null ? '—' : `<span class="${ud(t.result_pct)}">${sg(t.result_pct)}%</span>`, v: t => t.result_pct }, { k: 'r', h: 'In R', side: 'r', cell: t => t.result_r === null ? '—' : `<span class="${ud(t.result_r)}">${sg(t.result_r)}R</span>`, v: t => t.result_r }], list = st.skipped ? c : cl;
      if (list.length) note = table(el, cols, list, st.trade, sortOf('closed'), pick, narrow) || `Results are after a ${num(S!.fee_pct, 2)}% fee.`; else el.innerHTML = `<div class="empty"><strong>No closed trade yet</strong>${nsk ? 'Signals were skipped; show them with the button above.' : 'A trade moves here once it ends.'}</div>`;
    } else if (st.low === 'orders') {
      const O = ordersOf(allTrades()), pill: Record<string, string> = { Filled: 'pos', Waiting: 'warn', Sending: 'info' };
      if (O.length) note = table<Order>(el, [{ k: 't', h: 'Time', side: 'l', cell: r => when(r.at), v: r => r.t }, { k: 'key', h: 'Ticker', side: 'l', text: true, cell: r => tk(r.trade), v: r => sym(r.trade.ticker) + setupName(r.trade.setup), hide: 480 }, { k: 'order', h: 'Order', side: 'l', text: true, cell: r => r.order, v: r => r.order }, { k: 'type', h: 'Type', side: 'l', text: true, cell: r => r.type, v: r => r.type, hide: 760 }, { k: 'price', h: 'Price', side: 'r', cell: r => pr(r.price, r.trade.ticker), v: r => r.price }, { k: 'size', h: 'Size', side: 'r', cell: r => r.trade.size_usd === null ? '—' : usdShort(r.trade.size_usd), v: r => r.trade.size_usd, hide: 600 }, { k: 'status', h: 'Status', side: 'l', text: true, cell: r => `<span class="pill ${pill[r.status] ?? ''}">${r.status}</span>`, v: r => r.status }], O, '', sortOf('orders'), null, narrow) || 'Paper orders: filled at the market price, nothing is sent to an exchange.';
      else el.innerHTML = '<div class="empty"><strong>No order yet</strong>A paper trade writes its orders here.</div>';
    } else {
      const f = (v: (number | null)[]) => [v[0] === null ? '—' : String(v[0]), v[1] === null ? '—' : num(v[1], 1) + '%', ...[v[2], v[3], v[4]].map(q => q === null ? '—' : sg(q) + 'R'), num(v[5])], six = (r: { trades: number; win_rate: number | null; avg_win: number | null; avg_loss: number | null; expectancy: number | null; profit_factor: number | null } | null | undefined) => r ? [r.trades, r.win_rate, r.avg_win, r.avg_loss, r.expectancy, r.profit_factor] : Array<null>(6).fill(null);
      el.innerHTML = `<table class="rec"><thead><tr>${['Signal', 'Trades', 'Win rate', 'Avg win', 'Avg loss', 'Expectancy', 'Profit factor'].map((h, i) => `<th class="${i ? 'r' : 'l'}">${h}</th>`).join('')}</tr></thead><tbody>${[...S!.setups, ...Object.keys(past!.record).filter(id => !S!.setups.some(q => q.id === id)).map(id => ({ id, name: `${setupName(id)}, taken off`, backtest: null }))].map(q => { const v = six(past!.record[q.id]), a = f(v), z = f(six(q.backtest)); return `<tr><td class="l"><b>${esc(q.name)}</b><small>Backtest</small></td>${a.map((s, i) => `<td class="r"><span class="${i === 4 && v[4] !== null ? ud(v[4]) : ''}">${s}</span><small>${z[i]}</small></td>`).join('')}</tr>` }).join('')}</tbody></table>`; evenTable($('table', el) as unknown as HTMLTableElement, el.clientWidth, { sides: ['l', 'r', 'r', 'r', 'r', 'r', 'r'], lead: 16, tail: 16, headMin: 12 });
      note = 'Top line: trades since the engine started. Grey line: the backtest, or what EDGE counted of an AI trader’s strategy on past candles. Too few to judge before 30 trades.';
    }
    $('#lF').textContent = note; if (matchMedia(NARROW).matches) { if (st.low !== 'record') capList(el, 8) } else fitList(el);
  }
  function drawTrades() {
    const shown = [...open(), ...(st.skipped ? over() : real())]; if (!shown.some(t => String(t.id) === st.trade) && (pastRead() || !st.trade)) st.trade = String(shown[0]?.id ?? '');
    drawKpis(); holding($('#ot'), drawOpen); holding($('#lt'), drawLow); follow();
  }

  /* ---- the chart of the setup or the trade chosen ---- */
  const openTrade = () => st.tab === 'trades' ? S!.running.find(q => String(q.id) === st.trade && q.status === 'open' && q.entry !== null) ?? null : null;
  const chart = makeChart($('#cvw'), $('#ohlc'), $('#ctx'), num, { move: (k, v) => { const t = openTrade(); if (t) redraw(adjust.drag(t, k, v)) }, end: () => {}, press: k => { const t = openTrade(); if (t) { if (adjust.of() !== t.id) adjust.open(t); adjust.focus(k) } } });
  /* a trade that is open: its stop and its target are moved at their badges (UD1179, mockup v17) */
  let drawnTrade: ((t: Trade) => View) | null = null;
  const adjust = adjustCard($('#adj'), { price: (v, t) => pr(v, t.ticker), fee: () => S!.fee_pct, put: p => redraw(p), done: () => stand(),
    from: t => { const c = tick(t.ticker)?.candle_t; return c ? `${hhmm(c + 600)} WIB` : 'the next candle' }, save: async (t, p) => { const a = await api.adjust(t.id, p.stop, p.target); toast(`${sym(t.ticker)} ${setupName(t.setup)}: stop ${pr(p.stop, t.ticker)}${p.target === null ? '' : `, take profit ${pr(p.target, t.ticker)}`}${a.since ? `, from ${hhmm(a.since)} WIB` : ''}.`); turns++; const s = await api.state().catch(() => null); if (s) { take(s); drawTrades(); void chosen() } } });
  /** the levels of the trade that is shown, as they stand, or as the open card has them */
  function stand() { const t = openTrade(); if (!t || !drawnTrade) return; if (adjust.of() === t.id) { adjust.see(t); redraw(adjust.put()); return } const V = drawnTrade(t); chart.levels(V.levels, V.zone) }
  function redraw(p: Put) { const t = openTrade(); if (!t || !drawnTrade) return; const rule = t.rule ?? { stop: t.stop!, target: t.target, since: 0 }, V = drawnTrade({ ...t, stop: p.stop, target: p.target, rule }); for (const l of V.levels) if (l.grip && pr(l.v, t.ticker) !== pr(t[l.grip], t.ticker) && !wrong(t, p, v => pr(v, t.ticker))) l.note = usdSigned(worth(t, l.v, S!.fee_pct)); chart.levels(V.levels, V.zone) }
  let asked = 0, shownKey = '', drawn = '', broken = false; const kept = new Map<string, Promise<unknown>>();
  /** an answer kept while the engine's candle is the same; a failed one is asked again */
  function once<T>(key: string, ask: () => Promise<T>): Promise<T> { let p = kept.get(key) as Promise<T> | undefined; if (!p) { p = ask(); kept.set(key, p); p.catch(() => kept.delete(key)); while (kept.size > 40) kept.delete(kept.keys().next().value!) } return p }
  const fact = (a: string, b: string, c = '') => `<span>${a} <b class="${c}">${b}</b></span>`, step = (s: string, w = false) => `<span class="s${w ? ' w' : ''}">${s}</span>`;
  function head(ticker: string, side: Side, name: string, tag: string) { const s = sym(ticker); $('#cT').innerHTML = `${logo(ticker)}<span>${esc(s)}</span><span class="sep">·</span>${dirc(side)}<span class="sep">·</span><span>${esc(name)}</span>`; $('#cS').textContent = tag; headRow($('#cH')) }
  watchHeadRow($('#cH'));
  /** the last `n` entries of the legend break to the next line together, never one alone (UI_TABLES_LAYOUT L9) */
  function tailOf(el: HTMLElement, n: number) { const q = [...el.querySelectorAll<HTMLElement>('[data-k]')].slice(-n), g = document.createElement('span'); g.className = 'lgt'; q[0]?.before(g); g.append(...q) }
  /** the legend stands beside the switches while it needs at most two lines there */
  const lgRow = $('#lg').parentElement!; let lgW = 0; function legendRow() { lgRow.classList.remove('stack'); lgRow.classList.toggle('stack', $('#lg').clientHeight > 66) }
  new ResizeObserver(() => { if (lgRow.clientWidth !== lgW) { lgW = lgRow.clientWidth; legendRow() } }).observe(lgRow);
  function legend(V: View, a: ChartAnswer, names: Record<number, string>) {
    const seg = V.seg[0]?.n ?? String(a.levels.find(l => !l.active && l.word.startsWith('Break'))?.n ?? ''), items = [...V.panes.map((p, i) => ({ key: p.k, label: `${p.n} ${p.short}`.trim(), color: a.panes[i].kind === 'dots' ? 'var(--red)' : 'var(--blue)', on: true })), ...a.lines.map((l, n) => ({ key: 'line' + n, label: l.name, color: LINES[n % LINES.length], on: true })), ...(seg ? [{ key: 'swing', label: `${seg} ${names[Number(seg)] ?? 'Swing'}`, color: 'var(--text)', on: true, dash: true }] : []),
      { key: 'levels', label: 'Levels', color: 'var(--text-3)', on: true, dash: true }, { key: 'met', label: 'Met', color: 'var(--strip)', on: true }, ];
    items.forEach(k => { k.on = !chart.hidden().has(k.key) }); $('#lg').innerHTML = legendHtml(items, 'Chart series'); tailOf($('#lg'), 2); wireLegend($('#lg'), (k, on) => chart.toggle(k, on)); legendRow(); standby(V.from !== null);
  }
  /** the standby's switch, the Terminal's own (UD990, the user 2026-12-28, with its picture): beside the timeframes, always in its place */
  function standby(has: boolean) { const b = $<HTMLInputElement>('#bStand'); b.disabled = !has; b.checked = has && !chart.hidden().has('standby'); $('#lStand').title = has ? 'The time the setup waits for its other conditions' : 'Not on standby' }
  $('#bStand').onchange = e => chart.toggle('standby', (e.target as HTMLInputElement).checked);
  /** when a row that signals goes in: Merah at the open that has just come, a strategy of an AI trader five minutes later */
  const goesIn = (r: Row) => S!.setups.find(q => q.id === r.setup)?.enters_after && r.enters_t ? `${hhmm(r.enters_t)} WIB` : 'the next open';
  function facts(r: Row | null, t: Trade | null) {
    const lv = $('#lv'), steps = $('#steps'), s = S!.settings;
    if (r) { const p = r.plan, q = r.side === 'long' ? 1 : -1; steps.innerHTML = '';
      lv.innerHTML = p ? `${r.signal && r.skipped_for ? `<span class="dn">${esc(whyNot(r.skipped_for, p.dist_pct, r.side))}</span>` : `<span>${r.signal ? `${q > 0 ? 'Buys' : 'Sells'} at ${goesIn(r)}` : q > 0 ? 'If it buys now' : 'If it sells now'}</span>`}` + fact('Stop', `${pr(p.stop, r.ticker)} <span class="dn">${p.too_far ? (q > 0 ? '−' : '+') + overFar(p.dist_pct) : sg(-q * p.dist_pct, 1)}%</span>`) + (p.too_far ? r.skipped_for ? '' : '<span class="dn">Too far away, so it would be skipped</span>' : fact('Take profit', p.target !== null ? `${pr(p.target, r.ticker)} <span class="up">${sg((p.target / p.price - 1) * 100, 1)}%</span>` : 'none') + (p.size_usd && !r.skipped_for ? fact('Size', `${usdShort(p.size_usd)}, ${num(p.size_usd / s.balance, 1)}x`) : '') + (r.hours ? fact('Time limit', r.hours >= 72 && r.hours % 24 === 0 ? `${r.hours / 24} days` : `${r.hours} hours`) : '')) : `<span>${r.order === 'sequence' ? `No stop yet: it comes from the ${q > 0 ? 'lowest' : 'highest'} price since the first trigger` : 'Stop and size follow this setup’s own rule'}</span>` }
    else if (t) { const skip = t.status === 'skipped', last = t.exit ?? t.price ?? null;
      lv.innerHTML = fact(skip || t.entry === null ? 'Signal at' : 'Entry', pr(t.entry ?? t.close, t.ticker)) + (skip ? `<span class="dn">${esc(whyNot(t.skipped_for!, t.dist_pct, t.side))}</span>` : t.entry === null ? `<span>${t.side === 'long' ? 'Buys' : 'Sells'} with the first price from ${dueAt(t)} WIB on</span>` : fact(t.exit === null ? 'Now' : 'Exit', pr(last, t.ticker)) + fact('Return', `${sg(t.result_pct ?? 0)}%, ${sg(t.result_r ?? 0)}R`, ud(t.result_pct ?? 0)) + fact('Size', `${usdShort(t.size_usd!)}${t.leverage === null ? '' : `, ${num(t.leverage, 1)}x`}`) + `<span title="${esc(stopOf(t))}">Risk <b>${usdShort(t.risk_usd!)}</b></span>`) + (t.gone ? '<span>The candles were corrected since: they no longer give this signal</span>' : '');
      steps.innerHTML = t.facts.met.slice(0, skip || t.entry_t === null || t.facts.active ? undefined : -1).map((m, k) => step(`<b>${esc(bare(t.facts.met.map(q => q.name))[k])}</b> ${hhmm(m.t)}`)).join('') + (t.facts.active ? step(`<b>Active</b> ${esc(bare(t.facts.active).join(', '))}`) : '') + (skip || t.entry_t === null ? '' : step(`<b>${t.side === 'long' ? 'Bought' : 'Sold'}</b> ${hhmm(t.entry_t)}`) + (t.ended_t === null ? step(`until ${stamp(t.until!)}`, true) : step(`<b>${ended(t)}</b> ${stamp(t.ended_t)}`))) }
    else { lv.innerHTML = ''; steps.innerHTML = '' }
  }
  function blank(text: string) { standby(false); chart.clear(); shownKey = drawn = ''; let e = $('#cvE'); if (!e) { e = document.createElement('div'); e.id = 'cvE'; e.className = 'empty cve'; $('#cvw').append(e) } e.innerHTML = text; $('#lg').innerHTML = '' }
  /* the views of the chosen strategy, or of the strategy of the chosen trade (the user 2027-01-02: "dibagian trades, maybe bisa duplicate thesis stats and pinenya"), in the chart's card (UD1177, mockups v15 A and v16): its chart, why it should work (only one of the user's own research has it written down), what it made, and its Pine */
  type Face = 'chart' | 'thesis' | 'stats' | 'pine'; let thesisOf = '', thesisNow = ''; const rep = reportView($('#cR')), faces: Record<'setups' | 'trades', Face> = { setups: 'chart', trades: 'chart' }, side_ = () => st.tab === 'trades' ? 'trades' : 'setups';       // each tab keeps its own
  /** the row whose views stand there: of a trade whose strategy has left the table there is none, and its chart stands alone */
  const trade_ = () => st.tab === 'trades' ? allTrades().find(q => String(q.id) === st.trade) ?? null : null, shown = (): Row | undefined => { const t = trade_(); return S!.rows.find(q => st.tab === 'setups' ? rowId(q) === st.sel : !!t && q.ticker === t.ticker && q.setup === t.setup) }, stands = (f: Face, id: string) => { const r = apart(st.tab) ? undefined : shown(); return !!r && faces[side_()] === f && rowId(r) === id };
  /** what the strategy made: read anew when a trade of it ended, and the one that is open now as the page knows it */
  async function stats(r: Row): Promise<void> {
    const id = rowId(r), mine = S!.running.filter(t => t.setup === r.setup && t.ticker === r.ticker && t.status === 'open'), open_ = () => mine.map(t => ({ t: t.entry_t!, pct: t.result_pct ?? 0, over: !!t.rule_over }));
    try { const d = await once(`s|${id}|${S!.over}`, () => api.stats(r.ticker, r.setup)); if (stands('stats', id)) rep.show(id, d, open_(), (tick(r.ticker)?.candle_t ?? 0) + 300) } catch (e) { if (stands('stats', id)) rep.failed(id, e instanceof Error ? e.message : '') }
  }
  /** why the strategy should work, when it goes in and when it gets out; what its trades made stands beside the ways out where it can be read */
  async function thesis(r: Row): Promise<void> {
    const id = rowId(r), here = () => stands('thesis', id), put = (h: string) => { const el = $('#cW'); if (thesisOf !== id) el.scrollTop = 0; thesisOf = id; if (thesisNow !== h) el.innerHTML = thesisNow = h }; if (thesisOf !== id) put('<p class="nt">Loading…</p>');
    try {
      const [t, a] = await Promise.all([once(`h|${r.setup}`, () => api.thesis(r.setup)), once(`s|${id}|${S!.over}`, () => api.stats(r.ticker, r.setup)).catch(() => null)]); if (!here()) return;
      const mine = trade_(), o = mine && mine.entry !== null ? mine : S!.running.find(q => q.setup === r.setup && q.ticker === r.ticker && q.status === 'open'), lv: Levels | null = o ? { open: true, entry: o.entry!, entry_t: o.entry_t, .../* where its rule gets out, also of one a person moved */(o.rule ? { stop: o.rule.stop, target: o.rule.target, moved: pr(o.stop, o.ticker) !== pr(o.rule.stop, o.ticker) || pr(o.target, o.ticker) !== pr(o.rule.target, o.ticker) } : { stop: o.stop!, target: o.target }), until: o.until } : r.plan ? { open: false, entry: r.plan.price, entry_t: null, stop: r.plan.stop, target: r.plan.target, until: null } : null;
      put(thesisHtml(t, r.side === 'long', lv, a, v => pr(v, r.ticker)));
    } catch (e) { if (here()) put(`<div class="empty"><strong>The thesis could not be read</strong>${esc(e instanceof Error ? e.message : '')}</div>`) }
  }
  function views() {
    const r = shown(), face = faces[side_()], has = st.tab === 'setups' ? !!S!.rows.length : !!r, told = !!r && !!S!.setups.find(q => q.id === r.setup)?.thesis, v: Face = !has || face === 'thesis' && !told ? 'chart' : face, c = $('.chartc'); $('#cV [data-w=thesis]').hidden = !told; $('#cV').hidden = !has; c.classList.toggle('noch', v !== 'chart'); $('#cR').hidden = v !== 'stats'; $('#cP').hidden = v !== 'pine'; $('#cW').hidden = v !== 'thesis';
    c.querySelectorAll<HTMLElement>('[data-w]').forEach(b => b.setAttribute('aria-selected', String(b.dataset.w === v))); if (r && v === 'stats') void stats(r); if (r && v === 'thesis') void thesis(r)
  }
  $('#cV').addEventListener('click', e => { const b = (e.target as HTMLElement).closest<HTMLElement>('[data-w]'); if (!b) return; faces[side_()] = b.dataset.w as Face; views(); if (b.dataset.w === 'chart') void chosen() });
  async function chosen(): Promise<void> {
    const n = ++asked, r = st.tab === 'setups' ? S!.rows.find(q => rowId(q) === st.sel) ?? S!.rows[0] ?? null : null, t = st.tab === 'trades' ? allTrades().find(q => String(q.id) === st.trade) ?? null : null, what = r ?? t; frames(r);
    if (r) { drawConds(r); fitSetups(); drawScore(r); head(r.ticker, r.side, r.name, `${r.tf ? `${r.tf} rule · ` : ''}Score ${r.score}`) } else if (t) head(t.ticker, t.side, setupName(t.setup), t.status === 'skipped' ? 'Skipped' : t.status === 'closed' ? `Closed: ${ended(t).toLowerCase()}` : t.status === 'open' ? 'Open' : t.side === 'long' ? 'Buying' : 'Selling'); facts(r, t); views();
    if (!what) { if (st.tab !== 'trades' || pastRead() || !st.trade) { $('#cT').innerHTML = ''; $('#cS').textContent = '' } if (st.tab === 'trades' && !pastRead()) return st.trade ? undefined : blank('Loading…'); return blank(st.tab === 'trades' ? '<strong>No trade yet</strong>The first signal shows its chart here.' : '') }
    const T = tick(what.ticker), candle = T?.candle_t ?? 0, id = t ? t.id : null, tag = t ? `t${t.id}` : what.ticker, ask = <X,>(k: string, f: () => Promise<X>) => once(`${k}|${candle}`, f), slow = window.setTimeout(() => { if (n === asked && drawn && drawn !== what.ticker) blank('Loading…') }, 150);   // never another coin's candles under this one's name
    try {
      const [b, a] = await Promise.all([ask<BarsAnswer>(`b|${t ? 't' + t.id : what.ticker}`, () => api.bars(what.ticker, id)), ask<ChartAnswer>(`c|${tag}|${what.setup}`, () => api.chart(what.ticker, what.setup, id))]); if (n !== asked) return;
      const now = tick(what.ticker), live = now?.forming && a.candle_t === now.candle_t ? now.forming : null, G = grid(b, live), V = r ? setupView(S!.rows.find(q => rowId(q) === rowId(r)) ?? r, sym(r.ticker), decOf(r.ticker), G, a) : tradeView(allTrades().find(q => q.id === t!.id) ?? t!, sym(t!.ticker), setupName(t!.setup), decOf(t!.ticker), G, a);
      drawnTrade = t ? q => tradeView(q, sym(t.ticker), setupName(t.setup), decOf(t.ticker), G, a) : null; if (!t || t.status !== 'open' || adjust.of() !== t.id) adjust.close();
      $('#cvE')?.remove(); shownKey = live ? what.ticker : ''; drawn = what.ticker; broken = false; legend(V, a, Object.fromEntries((r?.conditions ?? []).map(c => [c.n, c.ind ?? c.name]))); chart.show(V); if (t && adjust.of() === t.id) stand();
    } catch (e) { if (n === asked) { broken = true; blank(`<strong>The candles could not be read</strong>${esc(e instanceof Error ? e.message : '')}`) } } finally { clearTimeout(slow) }
  }

  /* ---- the page ---- */
  function drawSets() { const q = $<HTMLSelectElement>('#bySet'), n = (f: (r: Row) => boolean) => S!.rows.filter(f).length, ai_ = S!.setups.filter(s => S!.rows.some(r => r.setup === s.id && r.ai)), html = `<option value="all">Every strategy (${S!.rows.length})</option>${ai_.length ? `<option value="ai">From AI traders (${n(r => !!r.ai)})</option>` : ''}${n(r => !!r.own) ? `<option value="own">Private research (${n(r => !!r.own)})</option>` : ''}${S!.setups.filter(s => n(r => r.setup === s.id)).map(s => `<option value="${s.id}">${esc(s.name)} (${n(r => r.setup === s.id)})</option>`).join('')}`; if (!html.includes(`value="${st.set}"`)) st.set = 'all'; if (q.dataset.h !== html) { q.dataset.h = html; q.innerHTML = html } q.value = st.set }
  $<HTMLSelectElement>('#bySet').onchange = e => { st.set = (e.target as HTMLSelectElement).value; const had = st.sel; drawSetups(); if (had !== st.sel) void chosen() };
  $('#dA').addEventListener('click', e => { const b = (e.target as HTMLElement).closest<HTMLElement>('[data-ai]'); if (b) { st.tab = 'ai'; draw(); setTimeout(() => ai.open(b.dataset.ai!), 60) } });
  function head_() {
    const h = health(S!), ok = h.ok && !refused, p = $('#pill'); p.className = `pill ${ok ? h.late ? 'warn' : 'pos' : 'neg'}`; p.title = refused || (ok ? h.late : ''); p.innerHTML = `<span class="dot"></span>${refused ? signedOut ? 'Signed out, last candle' : 'No answer, last candle' : ok ? h.futures ? 'Futures late, candle' : h.late ? 'Waiting, last candle' : 'Live, candle' : h.candle === null ? 'Starting' : 'Stopped, last candle'}${h.candle === null ? '' : ` ${hhmm(h.candle)} WIB`}`;
    // one answer that fails is not told; a session that ended, or a page without an answer for 15 seconds, is
    const cut = signedOut || misses > 2, b = $('#banner'); b.hidden = apart(st.tab) || !cut && (h.ok || h.candle === null); b.innerHTML = cut ? esc(refused) : S!.behind?.length && S!.tickers.every(t => !t.stopped) ? `<b>The engine of ${esc(S!.behind.join(', '))} stopped.</b> Their rows are from its last candle, and their new signals are missed until it is back. The others go on.` : '<b>The engine stopped.</b> What you see is from its last candle, and new signals are missed until it is back.'; const shut = SIDES.filter(q => !S!.sides[q]); $('#pz').hidden = !shut.length; $('#pzT').textContent = shut.length > 1 ? 'Trades paused' : shut[0] === 'long' ? 'Long paused' : 'Short paused'; $('#pmenu').querySelectorAll<HTMLInputElement>('input').forEach(q => { if (!busy.has(q)) q.checked = S!.sides[q.dataset.side as Side] }); const lost = S!.telegram_missed ?? 0; $('#tgm').hidden = !lost; $('#tgm').textContent = `${lost} message${lost > 1 ? 's' : ''} not sent`; $('#tgn').hidden = !(S!.telegram === 'none' || S!.telegram === 'blocked') || !Object.values(S!.settings.telegram).some(Boolean);
    drawSets(); const nb = S!.rows.filter(r => r.signal).length; $('#cntS').textContent = nb ? `${nb} signal${nb > 1 ? 's' : ''}` : String(S!.rows.filter(r => r.stage > 0).length); $('#cntS').classList.toggle('go', nb > 0); $('#cntT').textContent = String(S!.running.length);
  }
  function controls() {
    document.querySelectorAll<HTMLElement>('#tabs button').forEach(q => q.setAttribute('aria-selected', String(q.dataset.t === st.tab))); $('#tabSetups').hidden = st.tab !== 'setups'; $('#tabTrades').hidden = st.tab !== 'trades';
    document.querySelectorAll<HTMLElement>('[data-g]').forEach(q => { const [k, v] = q.dataset.g!.split(':'), on = String((st as any)[k]) === v; q.classList.toggle('on', on); q.setAttribute('aria-pressed', String(on)) });
  }
  /** the AI Trader tab (ai.ts) and the lab's Indicators tab (board/) are pages of their own: they stand while the engine of the setups is not there, and the other way round */
  const apart = (t: Tab) => t === 'ai' || t === 'ind';
  function view_() { const on = st.tab === 'ai', own = apart(st.tab); $('#tabAi').hidden = $('#actAi').hidden = !on; $('#wk').hidden = $('#actSt').hidden = own; if (own) $('#banner').hidden = true; ai.show(on); board?.show(st.tab === 'ind') }
  function draw() { view_(); if (apart(st.tab)) { controls(); if (S) head_(); return } if (!S) { controls(); return } head_(); controls(); if (st.tab === 'setups') drawSetups(); else { drawTrades(); void history() } void chosen() }
  let reading = false;
  /** the trades that are over, when their number moved on; a read that fails is asked again with the next state (take) */
  async function history(): Promise<void> { const of = S!.over; if (reading || pastRead()) return; reading = true; try { const p = await api.past(); past = p; pastOf = of; if (st.tab === 'trades') { drawTrades(); void chosen() } } catch { /* the next state */ } finally { reading = false } }

  watchLogos(document); let toastAt = 0; const ai = makeAi(api, s => toast(s), table_, () => api.state().then(take, () => undefined)), toast = (s: string, undo?: () => void) => { const t = $('#toast'); t.hidden = false; t.textContent = s; if (undo) { const b = document.createElement('button'); b.type = 'button'; b.textContent = 'Undo'; b.onclick = () => { t.hidden = true; undo() }; t.append(b) } clearTimeout(toastAt); toastAt = window.setTimeout(() => { t.hidden = true }, 5000) }, board = makeBoard?.(api, toast);
  /** a new state: what changed is drawn again, the rest stays as it is (a row under the keyboard, a scroll, the chart's view) */
  function take(next: State) {
    const was = S; S = next; $('#view').dataset.state = 'ready'; if (!was) return draw(); head_(); if (apart(st.tab)) { const T = (x: State) => JSON.stringify([x.adds, x.setups, x.rows.map(rowId)]); if (st.tab === 'ai' && T(was) !== T(next)) ai.redraw(); return }
    const began = (x: State) => x.tickers.map(t => t.forming?.t ?? 0).join(), same = <K extends keyof State>(k: K) => JSON.stringify(was[k]) === JSON.stringify(next[k]), candle = next.tickers.some(t => was.tickers.find(q => q.ticker === t.ticker)?.candle_t !== t.candle_t) || began(was) !== began(next), rows = !same('rows') || !same('settings') || !same('sides'), trades = JSON.stringify(was.running.map(t => [t.id, t.status])) !== JSON.stringify(next.running.map(t => [t.id, t.status])) || was.over !== next.over;
    const fresh = next.rows.filter(r => r.signal && !was.rows.some(q => rowId(q) === rowId(r) && q.signal)); if (fresh.length) toast([...new Set(fresh.map(r => `${r.side}|${r.ticker}`))].map(k => { const mine = fresh.filter(r => `${r.side}|${r.ticker}` === k); return `${mine[0].side === 'long' ? 'Buy' : 'Sell'} signal: ${sym(mine[0].ticker)}, ${mine.map(r => r.name).join(', ')}` }).join('. '));      // one line of words: a second toast takes the first away
    if (st.tab === 'setups') { if (rows) holding($('#tw'), drawSetups); if (rows || candle || broken) void chosen(); else if (trades || !same('running')) views() }      // a trade that ended, or the one that runs, is in its Stats
    else { void history(); if (trades || !same('settings')) drawTrades(); else { if (!same('totals')) drawKpis(); if (!same('running')) { holding($('#ot'), drawOpen); const t = allTrades().find(q => String(q.id) === st.trade); if (t?.status === 'open') { facts(null, t); const at = (x: State) => { const q = x.running.find(y => y.id === t.id); return String([q?.stop, q?.target]) }; if (adjust.of() === t.id || at(was) !== at(next)) stand() } } if (faces.trades !== 'chart') views() } if (trades || candle || broken) void chosen() }
    if (!candle && shownKey) { const f = tick(shownKey)?.forming; if (f) chart.tick(f) }
  }
  /* a list drawn anew under a finger or a pressed button takes the press with it (KS-10, ERRORS M1922): a state that comes meanwhile waits until it is let go, at most PRESS_MS */
  const PRESS_MS = 8000; let pressed = 0, letGo: (() => void) | null = null;
  document.addEventListener('pointerdown', e => { if ((e.target as HTMLElement).closest?.('#tabSetups,#tabTrades,#cond')) pressed = Date.now() }, true); for (const k of ['pointerup', 'pointercancel', 'dragend']) document.addEventListener(k, () => { if (pressed) setTimeout(() => { pressed = 0; letGo?.(); letGo = null }, 0) }, true);
  const released = () => !pressed ? Promise.resolve() : new Promise<void>(ok => { const t = window.setTimeout(ok, Math.max(0, PRESS_MS - (Date.now() - pressed))); letGo = () => { clearTimeout(t); ok() } });
  let timer = 0, asking = false; const seen = () => document.visibilityState === 'visible' && innerWidth > 0;
  async function poll(): Promise<void> {
    clearTimeout(timer); if (asking) return; if (seen()) { asking = true;
      try { const at = turns, s = await api.state(); await released(); if (at !== turns || busy.size) { asking = false; timer = window.setTimeout(poll, POLL_MS); return } refused = ''; misses = 0; signedOut = false; take(s) } catch (e) { const x = e as Said; refused = x.message || 'No answer'; misses++; signedOut = x.code === 'SIGNED_OUT'; if (S) head_(); else { $('#view').dataset.state = 'refused'; $('#tw').innerHTML = `<div class="empty"><strong>${x.code === 'STRATEGY_NOT_READY' ? 'The engine is starting' : 'The Strategy Monitor could not open'}</strong>${esc(refused)}<p style="margin:12px 0 0"><button class="btn sm" type="button">Try again</button></p></div>`; $('#tw .empty button').onclick = () => void poll() } }
      asking = false } timer = window.setTimeout(poll, S ? POLL_MS : 2000);
  }
  let back: HTMLElement | null = null;
  /* ---- the switches (UD1005, the user 2026-12-28: "Setuju, bangun & pasang"): of a row, and of every long or short setup. The server's answer is the truth; an answer asked for before a switch was turned is not taken ---- */
  let turns = 0; const busy = new Set<HTMLInputElement>();        // never `disabled`: that takes the keyboard off it
  async function turned(q: HTMLInputElement, ask: () => Promise<Switched>, words: string) {
    if (busy.has(q)) { q.checked = !q.checked; return } const to = q.checked; let a: Switched | null = null, s: State | null, at: number; busy.add(q); turns++;
    try { a = await ask(); toast(words) } catch (x) { q.checked = !to; toast((x as Error).message) } turns++;
    do { at = turns; s = await api.state().catch(() => null) } while (s && at !== turns);        // another switch was turned meanwhile: this answer is older than it
    busy.delete(q); if (busy.size) return; if (s) take(s); else if (a) { S = { ...S!, ...a }; draw() }       // the last of several shows them all
  }
  const still = (is: (t: Trade) => boolean) => S!.running.some(t => t.status === 'entering' && is(t)) ? ' The signal taken already still opens.' : '';
  $('#tabSetups').addEventListener('change', e => { const q = e.target as HTMLInputElement, r = q.closest('.tsw') && S?.rows.find(x => rowId(x) === (q.closest('tr')?.dataset.id ?? st.sel)); if (!r) return;
    void turned(q, () => api.trade(r.ticker, r.setup, q.checked), q.checked ? `${r.name} opens trades again, from its next signal.` : `${r.name}: signals only, no trade is opened.${still(t => t.ticker === r.ticker && t.setup === r.setup)}`) });
  $('#pmenu').addEventListener('change', e => { const q = e.target as HTMLInputElement, side = q.dataset.side as Side; if (!S) return; void turned(q, () => api.pause(side, !q.checked), q.checked ? `New ${side} trades are opened again.` : `No new ${side} trade is opened. Open trades keep their stop and target.${still(t => t.side === side)}`) });
  function menu(open: boolean) { $('#pmenu').hidden = !open; $('#pause').setAttribute('aria-expanded', String(open)); if (open) $('#pmenu input').focus(); else if ($('#pmenu').contains(document.activeElement)) $('#pause').focus() }
  document.addEventListener('pointerdown', e => { if (!$('#pmenu').hidden && !(e.target as HTMLElement).closest('.pwrap')) menu(false) }); $('.pwrap').addEventListener('keydown', e => { if ((e as KeyboardEvent).key === 'Escape' && !$('#pmenu').hidden) { e.stopPropagation(); menu(false); $('#pause').focus() } });
  const chat = (t: Telegram) => { if (!S) return; S = { ...S, telegram: !t.available ? 'off' : t.link ? t.link.status : 'none' }; head_() };
  document.addEventListener('click', e => { const q = (e.target as HTMLElement).closest<HTMLElement>('button'); if (!q || $('#modal').contains(q) || q.closest('#tabAi,#tabInd,.ind-menu')) return; const d = q.dataset; if (d.t && (!S || apart(d.t as Tab))) { st.tab = d.t as Tab; draw(); return } if (!S) return;
    if (d.t) { st.tab = d.t as Tab; draw() } else if (d.l) { st.low = d.l as Low; drawLow() } else if (q.id === 'bSk') { st.skipped = !st.skipped; const had = st.trade; drawTrades(); if (had !== st.trade) void chosen() } else if (d.clear) { st.show = st.dir = 'all'; st.set = 'all'; $<HTMLSelectElement>('#bySet').value = 'all'; st.q = ''; $<HTMLInputElement>('#q').value = ''; draw() }
    else if (d.g) { const [k, v] = d.g.split(':'); if (k === 'tf') { st.tf = +v; controls(); chart.tf(st.tf) } else { (st as any)[k] = v; controls(); const had = st.sel; drawSetups(); if (had !== st.sel) void chosen() } }
    else if (q.id === 'pause') menu($('#pmenu').hidden)
    else if (q.id === 'set') { back = q; const at = S.revision; openSettings($('#modal'), S.setups, S.settings, async s => { const a = await api.save(s, at); S = { ...S!, ...a }; draw(); toast('Settings saved') }, () => back?.focus(), at_ => telegramRow(at_, api, chat, toast)) }
    else if (q.id === 'tgn') { q.toggleAttribute('disabled', true); api.telegram().then(t => { chat(t); if (S!.telegram !== 'linked') openLink(api, t.bot, n => { chat(n); toast('Telegram is linked') }, toast) }, (x: Error) => toast(x.message)).finally(() => q.toggleAttribute('disabled', false)) }
    else if (q.id === 'bOpen') { const r = st.tab === 'setups' ? S.rows.find(x => rowId(x) === st.sel) : allTrades().find(x => String(x.id) === st.trade); if (r) api.terminal(r.ticker) } });
  $<HTMLInputElement>('#q').oninput = e => { if (!S) return; st.q = (e.target as HTMLInputElement).value; const had = st.sel; drawSetups(); if (had !== st.sel) void chosen() };
  makeSplit($('#wk'), $('#dummy'), $('#splV'), $('#dummyS'), (_, rests) => { if (rests && S) { if (st.tab === 'setups') resized(() => { drawSetups(); const r = S!.rows.find(q => rowId(q) === st.sel); if (r) drawScore(r) }); else drawTrades() } }, SPLIT);
  let size = ''; new ResizeObserver(() => rep.again()).observe($('.chartc')); new ResizeObserver(() => { const w = innerWidth + 'x' + innerHeight; if (w !== size) { size = w; resized(() => holding($(st.tab === 'trades' ? '#tabTrades' : '#tw'), draw)) } }).observe(document.documentElement); void document.fonts.ready.then(draw);
  document.addEventListener('visibilitychange', () => { if (seen()) void poll() }); controls(); void poll();
  /* on a phone EDGE's bar draws the title, whether it is live and that it is paper (EXEC-MOBILE-LOOK stage 5) */
  ownHead({ watch: $('.head'), about: () => 'The setups that are watched, how far each one is, and its paper trades.', pills: () => [$('#pmode'), $('#pill'), $('#aiPill')] });
  return { redraw: draw };
}
