/* Mockup of the Strategy Monitor page (the user 2026-12-27: "Setuju, buat mockup"). Every price, signal and result is made up; only
   the backtest row of each strategy is HYPEUSDT_STRATEGIES.md section 8.1. Built by build.mjs into one HTML file. */
import { capList, evenTable, type Side } from '../../../apps/edge-bff/shared/table-fit.ts';
import { cmpValue, orderRows, sortClick, sortMark, sortNote, type SortKey } from '../../../apps/edge-bff/shared/table-sort.ts';
import { trackFocusModality } from '../../../apps/edge-bff/shared/focus-modality.ts';
import { trackTableRove } from '../../../apps/edge-bff/shared/table-rove.ts';
trackFocusModality(window); trackTableRove(window);
const $ = <T extends HTMLElement>(s: string, r: ParentNode = document) => r.querySelector(s) as T;
const ic = (n: string) => `<svg class="ic ic-sm" aria-hidden="true"><use href="#i-${n}"/></svg>`;
const M = '\u2212', num = (v: number, d = 2) => (v < 0 ? M : '') + Math.abs(v).toLocaleString('en-US', { minimumFractionDigits: d, maximumFractionDigits: d });
const sgn = (v: number, d = 2) => (v > 0 ? '+' : '') + num(v, d), cls = (v: number) => v > 0 ? 'up' : v < 0 ? 'down' : '';
type S = 'A' | 'C' | 'D' | 'E'; const STR: S[] = ['A', 'C', 'D', 'E'];
const RULE: Record<S, { dots: number; hold: number; standby: number; target: string }> = {
  A: { dots: 2, hold: 24, standby: 12, target: '4 ATR' }, C: { dots: 1, hold: 48, standby: 24, target: '6R' },
  D: { dots: 1, hold: 72, standby: 12, target: 'None' }, E: { dots: 2, hold: 48, standby: 12, target: '6R' } };
const BT: Record<S, number[]> = { A: [50, 52.0, 4.03, -1.74, 1.26, 2.51], C: [99, 38.4, 4.75, -1.81, .71, 1.63], D: [73, 30.1, 8.72, -1.78, 1.38, 2.11], E: [31, 54.8, 4.71, -1.77, 1.78, 3.23] };
const LOSS_R = 1.75, STOP_MIN = 1, EMERGENCY = 2.5;                       // average loss in R (section 8.7); smallest stop; proposal: the exchange stop at 2.5R

/* ---- state ---- */
type Demo = 'standby' | 'buy' | 'idle' | 'down';
const st = { demo: 'standby' as Demo, many: false, sel: 'HYPE|A', tab: 'signals', filter: 'all', trade: -1, open: false,
  keys: { now: [] as SortKey[], pos: [] as SortKey[], signals: [] as SortKey[], orders: [] as SortKey[] },
  mode: { A: 'Paper', C: 'Signals', D: 'Signals', E: 'Paper' } as Record<S, string>, risk: { A: 2, C: 1, D: 1, E: 2 } as Record<S, number>, lev: { A: 3, C: 3, D: 3, E: 3 } as Record<S, number>, bal: 1000, paused: false, tg: [true, true, true] };

/* ---- the made-up HYPE candles: 5 minutes, i = 0 at 12:45 WIB ---- */
const WAY: [number, number][] = [[0, 69.42], [14, 69.1], [22, 68.2], [31, 67.35], [37, 67.02], [46, 67.35], [56, 67.72], [64, 67.38], [72, 67.62], [77, 67.98], [84, 68.42], [95, 68.2], [108, 68.02], [119, 67.92], [126, 67.55], [132, 67.44], [133, 67.68], [140, 67.9]];
let seed = 7; const rnd = () => (seed = (seed * 16807) % 2147483647) / 2147483647 - .5;
const at = (i: number) => { const k = Math.max(0, WAY.findIndex(w => w[0] >= i) - 1), [a, p] = WAY[k], [b, q] = WAY[Math.min(k + 1, WAY.length - 1)]; return b === a ? p : p + (q - p) * (i - a) / (b - a) };
const C5 = (() => { let o = 69.45; return Array.from({ length: 141 }, (_, i) => { const c = +(at(i) + (i === 133 || i === 132 ? 0 : rnd() * .13)).toFixed(3), h = Math.max(o, c) + Math.abs(rnd()) * .11, l = Math.min(o, c) - Math.abs(rnd()) * .11, r = { o, h, l, c }; o = c; return r }) })();
const clock = (i: number) => { const m = 12 * 60 + 45 + i * 5; return `${String(Math.floor(m / 60) % 24).padStart(2, '0')}:${String(m % 60).padStart(2, '0')}` };
const DOTS = [21, 33];                                                  // middles of the 14:00 and 15:00 hours, both below the band
const endBar = () => st.demo === 'buy' ? 133 : 119;
const lowOf = () => Math.min(...C5.slice(15, endBar() + 1).map(x => x.l));
const price = () => C5[endBar()].c;

/* ---- rows ---- */
interface Now { id: string; asset: string; s: S; stage: number; dots: number; wait: string; ends: string; endsN: number; stop: number | null; mode: string }
const WAIT = ['Red dots on 1h', 'Break swing high', 'Oversold', 'Bullish engulfing', 'Buys at next open'], NAME = ['Idle', 'Standby', 'Broke out', 'Oversold', 'Buy signal'];
const hm = (m: number) => m >= 60 ? `${Math.floor(m / 60)}h ${String(m % 60).padStart(2, '0')}m` : `${m}m`;
function nowRows(): Now[] {
  const buy = st.demo === 'buy', idle = st.demo === 'idle', d = Math.max(STOP_MIN, (price() - lowOf()) / price() * 100), mins = (buy ? 23 * 60 + 55 : 22 * 60 + 45);
  const mk = (asset: string, s: S, stage: number, left: number, stop: number | null, dots = RULE[s].dots, mode = st.mode[s]): Now => ({ id: asset + '|' + s, asset, s, stage, dots, mode,
    wait: stage ? WAIT[stage] : dots ? `Red dots on 1h (${dots} of ${RULE[s].dots})` : WAIT[0], ends: stage && stage < 4 ? hm(left) : '—', endsN: stage && stage < 4 ? left : -1, stop: stage ? stop : null });
  const r = idle ? STR.map(s => mk('HYPE', s, 0, 0, null, 0)) : [
    mk('HYPE', 'A', buy ? 4 : 2, 28 * 60 - mins, d), mk('HYPE', 'C', buy ? 4 : 2, 40 * 60 - mins, d), mk('HYPE', 'D', 2, 28 * 60 - mins, d), mk('HYPE', 'E', 0, 0, null, 1)];
  if (st.many) for (const [a, x] of Object.entries({ BTC: [0, 1, 1, 0], ETH: [0, 0, 0, 0], SOL: [3, 3, 1, 3], BNB: [0, 0, 0, 0], XRP: [0, 2, 0, 0], DOGE: [1, 1, 2, 0], AVAX: [0, 0, 0, 0] }))
    STR.forEach((s, i) => r.push(mk(a, s, x[i], 200 + a.charCodeAt(0) * 3 + i * 55, 1 + (a.charCodeAt(1) % 9) / 8, x[i] ? RULE[s].dots : 0, 'Signals')));
  return r;
}
interface Pos { id: string; asset: string; s: S; when: string; buy: number; now: number; pl: number; r: number; stop: number; target: number | null; ends: string; size: number }
function posRows(): Pos[] {
  const now = price(), mk = (s: S, when: string, buy: number, stop: number, ends: string, size: number, target: number | null): Pos => ({ id: 'HYPE|' + s + '|' + when, asset: 'HYPE', s, when, buy, now, pl: (now / buy - 1) * 100, r: (now / buy - 1) / (1 - stop / buy), stop, target, ends, size });
  if (st.demo === 'idle') return [];
  return [mk('D', '26 Dec 09:15', 66.84, 65.92, '29 Dec 09:15', 408, null)];
}
interface Sig { id: string; t: number; when: string; asset: string; s: S; buy: number; exit: number | null; why: string; held: string; ret: number | null; r: number | null }
const SIG: Sig[] = ([['26 Dec 09:15', 'D', 66.84, null, 'Open', '', 1.38], ['24 Dec 03:20', 'A', 64.12, 66.79, 'Target', '9h 40m', 1.12], ['24 Dec 03:20', 'C', 64.12, 63.21, 'Stop loss', '31h 40m', 1.12], ['24 Dec 03:20', 'E', 64.12, 63.21, 'Stop loss', '31h 40m', 1.12],
  ['22 Dec 21:15', 'A', 65.9, null, 'Skipped: stop 2.6% away', '', 2.6], ['22 Dec 08:35', 'C', 66.48, 65.11, 'Stop loss', '5h 25m', 1.16], ['22 Dec 08:35', 'D', 66.48, 65.11, 'Stop loss', '5h 25m', 1.16], ['19 Dec 17:45', 'A', 68.3, 71.02, 'Target', '14h 10m', 1], ['19 Dec 17:45', 'C', 68.3, 72.4, 'Target', '20h 05m', 1], ['19 Dec 17:45', 'E', 68.3, 72.4, 'Target', '20h 05m', 1],
  ['17 Dec 05:10', 'D', 70.15, 74.9, 'Time limit', '72h 00m', 1.44], ['16 Dec 13:55', 'C', 71.22, 70.04, 'Stop loss', '3h 05m', 1.05], ['15 Dec 22:30', 'A', 72.6, 71.3, 'Stop loss', '7h 30m', 1.22], ['15 Dec 22:30', 'C', 72.6, 71.3, 'Stop loss', '7h 30m', 1.22]] as [string, S, number, number | null, string, string, number][])
  .map(([when, s, buy, exit, why, held, dist], i) => { const ret = exit === null ? null : (exit / buy - 1) * 100 - .2; return { id: 's' + i, t: -i, when, asset: 'HYPE', s, buy, exit, why, held: held || '—', ret, r: ret === null ? null : ret / dist } });
interface Ord { id: string; t: number; when: string; s: S; order: string; type: string; price: number; size: number; status: string }
function ordRows(): Ord[] {
  const o: [string, S, string, string, number, number, string][] = [];
  if (st.demo === 'buy') { const d = plan('A'); o.push(['27 Dec 23:55', 'A', 'Take profit', 'Limit, reduce only', d.target!, d.size, 'Waiting'], ['27 Dec 23:55', 'A', 'Emergency stop', 'Stop market, reduce only', d.emergency, d.size, 'Waiting'], ['27 Dec 23:55', 'A', 'Buy', 'Market', d.entry, d.size, 'Sending']) }
  o.push(['24 Dec 13:00', 'A', 'Emergency stop', 'Stop market, reduce only', 62.33, 1020, 'Cancelled'], ['24 Dec 13:00', 'A', 'Take profit', 'Limit, reduce only', 66.79, 1020, 'Filled'], ['24 Dec 03:20', 'A', 'Buy', 'Market', 64.12, 1020, 'Filled'],
    ['25 Dec 11:00', 'E', 'Close: 1h close under stop', 'Market, reduce only', 63.21, 1020, 'Filled'], ['24 Dec 03:20', 'E', 'Buy', 'Market', 64.12, 1020, 'Filled']);
  return o.map((x, i) => ({ id: 'o' + i, t: -i, when: x[0], s: x[1], order: x[2], type: x[3], price: x[4], size: x[5], status: x[6] }));
}
/** the order as it would be sent now: size = risk / (stop distance x average loss in R), section 8.7 */
function plan(s: S, entry = price(), low = lowOf()) {
  const stop = Math.min(low, entry * (1 - STOP_MIN / 100)), dist = 1 - stop / entry, risk = st.bal * st.risk[s] / 100, want = risk / (dist * LOSS_R), size = Math.min(want, st.bal * st.lev[s]);
  return { entry, stop, dist: dist * 100, risk, size, capped: want > size, lev: size / st.bal, emergency: entry * (1 - dist * EMERGENCY), target: s === 'A' ? entry * 1.0335 : s === 'D' ? null : entry * (1 + 6 * dist) };
}

/* ---- tables ---- */
interface Col<T> { k: string; h: string; side: Side; text?: boolean; cell: (r: T) => string; v?: (r: T) => unknown; hide?: number }
function table<T extends { id: string }>(el: HTMLElement, name: keyof typeof st.keys, cols0: Col<T>[], rows: T[], o: { on?: string; cap?: number; plain?: boolean; row?: (r: T) => string; pick?: (r: T) => void } = {}) {
  const W = el.clientWidth, cols = cols0.filter(c => !c.hide || W >= c.hide), keys = st.keys[name].filter(k => cols.some(c => c.k === k.k)), val = (r: T, k: string) => { const c = cols.find(x => x.k === k)!; return c.v ? c.v(r) : (r as Record<string, unknown>)[k] };
  const list = orderRows(rows, keys, (a, b, key) => { const x = val(a, key.k), y = val(b, key.k); return x == null || y == null ? (x == null ? 1 : 0) - (y == null ? 1 : 0) : cmpValue({ [key.k]: x }, { [key.k]: y }, key) });
  el.innerHTML = `<table class="tbl${o.plain ? ' plain' : ''}"><thead><tr>${cols.map(c => `<th class="sort${c.side === 'l' ? ' l' : ''}" data-k="${c.k}" tabindex="0" aria-sort="${{ '1': 'ascending', '-1': 'descending', '0': 'none' }[String(keys.find(k => k.k === c.k)?.dir ?? 0)]}"><span class="thb">${c.h}</span><span class="arr">${sortMark(keys, c.k)}</span></th>`).join('')}</tr></thead><tbody>${list.map(r => `<tr data-id="${r.id}" ${o.plain ? '' : `tabindex="0" aria-selected="${r.id === o.on}"`} class="${r.id === o.on ? 'on ' : ''}${o.row?.(r) ?? ''}">${cols.map(c => `<td class="${c.side === 'l' ? 'l' : ''}">${c.cell(r)}</td>`).join('')}</tr>`).join('')}</tbody></table>`;
  const t = el.querySelector('table')!; evenTable(t, W, { sides: cols.map(c => c.side), lead: 16, tail: 24, headMin: 22, solid: 'svg,img,.bar,.pill' });
  el.style.height = ''; if (o.cap && rows.length > o.cap) capList(el, o.cap);
  const sort = (th: HTMLElement) => { const c = cols.find(x => x.k === th.dataset.k)!; st.keys[name] = sortClick(st.keys[name], c.k, !!c.text); draw(); (document.querySelector(`#${el.id} th[data-k="${c.k}"]`) as HTMLElement)?.focus({ preventScroll: true }) };
  el.querySelectorAll<HTMLElement>('th').forEach(th => { th.onclick = () => sort(th); th.onkeydown = e => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); sort(th) } } });
  if (o.pick) el.querySelectorAll<HTMLElement>('tbody tr').forEach(tr => { const f = () => { const sc = el.scrollTop; o.pick!(rows.find(r => r.id === tr.dataset.id)!); draw(); el.scrollTop = sc; (document.querySelector(`#${el.id} tr[data-id="${tr.dataset.id}"]`) as HTMLElement)?.focus({ preventScroll: true }) }; tr.onclick = f; tr.onkeydown = e => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); f() } } });
  return sortNote(keys, k => cols.find(c => c.k === k)!.h);
}
const who = (a: string, s: S) => `<span class="sym">${a}</span><span class="sub">Merah ${s}</span>`;
const stage = (r: Now) => `<span class="stg${r.stage === 4 ? ' buy' : r.stage ? '' : ' idle'}"><span class="bar" aria-hidden="true">${[1, 2, 3, 4].map(i => `<i class="${i <= r.stage ? 'f' : ''}"></i>`).join('')}</span>${r.stage === 4 ? '<span class="pill pos">Buy signal</span>' : `<span>${NAME[r.stage]}</span>`}</span>`;
const modeCell = (m: string) => m === 'Paper' ? '<span class="pill info">Paper</span>' : '<span class="muted">Signals only</span>';

/* ---- the chart: fixed window, hover with crosshair and axis chips (CHART_INTERACTIONS C1); zoom and pan stay in the Terminal ---- */
function chart(el: HTMLElement, s: S, stageN: number, dots: number, pos?: Pos) {
  const W = el.clientWidth, H = el.clientHeight, R = 52, T = 10, B = H - 20, e = endBar(), a = e - 119, d = C5.slice(a, e + 1), P = plan(s), lv = pos ? { stop: pos.stop, target: null, buy: pos.buy } : stageN ? { stop: P.stop, target: P.target, buy: null } : null;
  const lo0 = Math.min(...d.map(x => x.l), lv?.stop ?? 1e9, pos?.buy ?? 1e9), hi0 = Math.max(...d.map(x => x.h)), pad = (hi0 - lo0) * .07, lo = lo0 - pad * 1.6, hi = hi0 + pad, n = d.length + 6, x = (i: number) => (i - a + .5) / n * (W - R), y = (v: number) => T + (hi - v) / (hi - lo) * (B - T), w = Math.max(1.5, (W - R) / n * .62);
  const step = [.1, .2, .25, .5, 1, 2].find(q => (hi - lo) / q <= 7)!; let g = '';
  const L = [...(lv ? [['Stop', lv.stop, '--red']] : []), ...(lv?.buy ? [['Bought', lv.buy, '--text']] : []), ['', price(), '--text']] as [string, number, string][];
  for (let v = Math.ceil(lo / step) * step; v < hi; v += step) { g += `<line x1="0" x2="${W - R}" y1="${y(v)}" y2="${y(v)}" stroke="var(--chart-grid)"/>`; if (y(v) > 12 && y(v) < B - 4 && L.every(q => Math.abs(y(q[1]) - y(v)) > 16)) g += `<text class="ax" x="${W - R + 6}" y="${y(v) + 3.5}">${num(v)}</text>` }
  for (let i = a; i <= e; i++) { const m = 45 + i * 5; if (m % 120 === 60 - 0 && x(i) > 14 && x(i) < W - R - 14) g += `<text class="ax" text-anchor="middle" x="${x(i)}" y="${H - 5}">${clock(i)}</text>` }
  const from = dots >= RULE[s].dots && stageN ? (RULE[s].dots === 1 ? 27 : 39) : -1; if (from >= 0) g += `<rect x="${Math.max(0, x(from))}" y="${T}" width="${W - R - Math.max(0, x(from))}" height="${B - T}" fill="var(--red)" opacity=".06"/>`;
  d.forEach((c, k) => { const i = k + a, up = c.c >= c.o, f = up ? 'var(--up)' : 'var(--down)'; g += `<line x1="${x(i)}" x2="${x(i)}" y1="${y(c.h)}" y2="${y(c.l)}" stroke="${f}"/><rect x="${x(i) - w / 2}" y="${y(Math.max(c.o, c.c))}" width="${w}" height="${Math.max(1, Math.abs(y(c.o) - y(c.c)))}" fill="${f}"/>` });
  const mark = (i: number, t: string, below: boolean, anchor = 'middle') => { const c = C5[i], yy = below ? y(c.l) + 18 : y(c.h) - 10; g += `<text x="${x(i)}" y="${yy}" text-anchor="${anchor}" class="mk">${t}</text>` };
  if (dots) (dots === 1 && RULE[s].dots === 2 ? [DOTS[1]] : DOTS).forEach(i => { if (i >= a) g += `<circle cx="${x(i)}" cy="${y(Math.min(...C5.slice(i - 6, i + 6).map(q => q.l))) + 9}" r="3.5" fill="var(--red)"/>` });
  if (stageN >= 2) { g += `<line x1="${x(56)}" x2="${x(77)}" y1="${y(C5[56].h)}" y2="${y(C5[56].h)}" stroke="var(--text)" stroke-dasharray="3 3"/>`; mark(78, 'Break', false) }
  if (stageN >= 3) mark(127, 'Oversold', true, 'end');
  if (stageN >= 4) mark(133, 'Buy', true);
  for (const [t, v, c] of L) { g += `<line x1="0" x2="${W - R}" y1="${y(v)}" y2="${y(v)}" stroke="var(${c})" stroke-width="1" ${t ? 'stroke-dasharray="5 4"' : 'stroke-dasharray="1 3"'}/><rect x="${W - R + 1}" y="${y(v) - 8}" width="${R - 2}" height="16" rx="3" fill="var(${c})"/><text class="ax" style="fill:var(--surface)" x="${W - R + 6}" y="${y(v) + 3.5}">${num(v)}</text>`; if (t) g += `<text class="mk" x="${W - R - 5}" text-anchor="end" y="${y(v) + (t === 'Stop' ? 13 : -5)}" style="fill:var(${c === '--red' ? '--red-tag' : c})">${t}</text>` }
  if (lv?.target) g += `<text class="mk" x="4" y="${T + 10}" style="fill:var(--green-tag)">Target ${num(lv.target)} ↑</text>`;
  el.innerHTML = `<svg role="img" aria-label="HYPE, 5-minute candles, made-up data"><style>.mk{font-size:11px;font-weight:600;fill:var(--text);paint-order:stroke;stroke:var(--surface);stroke-width:3px}</style>${g}<g class="hv" visibility="hidden"><line class="xh" stroke-dasharray="3 3" y1="${T}" y2="${B}"/><line class="xh" stroke-dasharray="3 3" x1="0" x2="${W - R}"/></g></svg><span class="chip" hidden></span><span class="chip" hidden></span><div class="ctip" hidden></div>`;
  const hv = el.querySelector('.hv')!, [v1, h1] = [...hv.querySelectorAll('line')], [cx, cy] = [...el.querySelectorAll<HTMLElement>('.chip')], tip = $('.ctip', el);
  const off = () => { hv.setAttribute('visibility', 'hidden'); cx.hidden = cy.hidden = tip.hidden = true };
  el.onpointerleave = off;
  el.onpointermove = ev => { const b = el.getBoundingClientRect(), px = ev.clientX - b.left, py = ev.clientY - b.top, i = Math.round(px / (W - R) * n - .5) + a; if (i < a || i > e || px > W - R || py < T || py > B) return off();
    hv.setAttribute('visibility', 'visible'); v1.setAttribute('x1', String(x(i))); v1.setAttribute('x2', String(x(i))); h1.setAttribute('y1', String(py)); h1.setAttribute('y2', String(py)); cx.hidden = cy.hidden = tip.hidden = false;
    cx.textContent = clock(i); cx.style.left = Math.min(W - R - 34, Math.max(0, x(i) - 17)) + 'px'; cx.style.top = B + 2 + 'px'; cy.textContent = num(hi - (py - T) / (B - T) * (hi - lo)); cy.style.left = W - R + 1 + 'px'; cy.style.top = py - 8 + 'px';
    const c = C5[i]; tip.innerHTML = `<span class="d">27 Dec ${clock(i)} WIB</span>` + (['o', 'h', 'l', 'c'] as const).map((k, j) => `<div class="r"><span>${['Open', 'High', 'Low', 'Close'][j]}</span><b>${num(c[k])}</b></div>`).join(''); tip.style.top = T + 4 + 'px'; tip.style.left = x(i) > (W - R) / 2 ? '4px' : W - R - 160 + 'px' };
}

/** the paper account: the strategies set to Paper, each trade at its fixed risk (section 8.7: not enlarged as the balance grows) */
function account() {
  const pts: [string, number][] = [['Start', st.bal]];
  for (const x of [...SIG].reverse()) if (x.r !== null && st.mode[x.s] === 'Paper') pts.push([x.when, pts[pts.length - 1][1] + st.bal * st.risk[x.s] / 100 / LOSS_R * x.r]);
  const v = pts.map(p => p[1]), end = v[v.length - 1], tot = (end / st.bal - 1) * 100, k = (a: string, b: string, c = '') => `<div class="kpi"><span>${a}</span><b class="${c}">${b}</b></div>`;
  $('#kpis').innerHTML = k('Balance', '$' + num(end, 0)) + k('Since the start', sgn(tot, 1) + '%', cls(tot)) + k('Closed trades', String(v.length - 1)) + k('Loss today', '0.0% of 5%');
  const el = $('#eq'), W = el.clientWidth, H = el.clientHeight, R = 52, T = 8, B = H - 8, lo0 = Math.min(...v), hi0 = Math.max(...v), pad = (hi0 - lo0) * .12 || 10, lo = lo0 - pad, hi = hi0 + pad, x = (i: number) => 4 + (v.length === 1 ? 0 : i / (v.length - 1)) * (W - R - 12), y = (q: number) => T + (hi - q) / (hi - lo) * (B - T);
  const step = [5, 10, 20, 25, 50, 100, 200, 500].find(q => (hi - lo) / q <= 4) ?? 1000; let g = '';
  for (let q = Math.ceil(lo / step) * step; q < hi; q += step) g += `<line x1="0" x2="${W - R}" y1="${y(q)}" y2="${y(q)}" stroke="var(--chart-grid)"/>` + (y(q) > 8 && y(q) < H - 6 ? `<text class="ax" x="${W - R + 6}" y="${y(q) + 3.5}">$${num(q, 0)}</text>` : '');
  el.innerHTML = `<svg role="img" aria-label="Paper balance after each closed trade, made-up data">${g}<path d="${v.map((q, i) => (i ? `H${x(i)}V${y(q)}` : `M${x(0)} ${y(q)}`)).join('')}h6" fill="none" stroke="var(--c1)" stroke-width="1.8"/><line class="xh" stroke-dasharray="3 3" y1="${T}" y2="${B}" visibility="hidden"/></svg><div class="ctip" hidden></div>`;
  const l = el.querySelector('line.xh')!, tip = $('.ctip', el); el.onpointerleave = () => { l.setAttribute('visibility', 'hidden'); tip.hidden = true };
  el.onpointermove = e => { const px = e.clientX - el.getBoundingClientRect().left; let i = 0; v.forEach((_, j) => { if (Math.abs(x(j) - px) < Math.abs(x(i) - px)) i = j }); l.setAttribute('visibility', 'visible'); l.setAttribute('x1', String(x(i))); l.setAttribute('x2', String(x(i))); tip.hidden = false; tip.innerHTML = `<span class="d">${pts[i][0]}</span><div class="r"><span>Balance</span><b>$${num(v[i], 0)}</b></div>`; tip.style.top = '4px'; tip.style.left = x(i) > W / 2 ? Math.max(0, x(i) - 170) + 'px' : x(i) + 12 + 'px' };
}
function detail(rows: Now[]) {
  const r = rows.find(x => x.id === st.sel) ?? rows[0], pos = undefined, hype = r.asset === 'HYPE', s = r.s, P = plan(s), el = $('#detail'), dist = `${num(P.dist, 1)}% away`;
  const when = ['15:00 and 16:00', `Above ${num(C5[56].h)} · ${clock(78)}`, clock(127), clock(134)];
  const lab = [`Red dots on 1h, at least ${RULE[s].dots}`, s === 'D' ? 'Break swing high, or bull divergence then Buy A' : 'Break swing high on 5m', 'Oversold on 5m', 'Bullish engulfing on 5m'];
  $('.ttl', el).innerHTML = `<h3>${r.asset} · Merah ${s}</h3><span class="ttl-s">${r.stage === 4 ? 'Buy signal on the 23:50 candle' : r.stage ? `${NAME[r.stage]}, waiting for ${r.wait.toLowerCase()} · ${r.ends} left` : `Idle, waiting for ${r.wait.charAt(0).toLowerCase() + r.wait.slice(1)}`}</span>`;
  $('.steps', el).innerHTML = lab.map((l, i) => { const done = i < r.stage, now = i === r.stage; return `<li class="${done ? 'done' : now ? 'now' : 'todo'}"><span class="b">${done ? ic('check') : ''}</span><span>${l}</span><span>${done ? (hype ? when[i] : 'Done') : now ? (i === 0 && r.dots ? `${r.dots} of ${RULE[s].dots}` : 'Waiting') : ''}</span></li>` }).join('');
  const kv = (a: string, b: string) => `<div class="kv"><span>${a}</span><b>${b}</b></div>`;
  $('.plan', el).innerHTML = r.stage && hype ? `<h4>${r.stage === 4 ? 'Order plan' : 'Order plan if it signals now'}<small>${st.mode[s] === 'Paper' ? 'Paper: no real money' : 'Signals only: nothing is sent'}</small></h4><div class="g">` +
    kv('Buy', 'Next 5m open') + kv('Position', `$${num(P.size, 0)} · ${num(P.lev, 1)}x`) + kv('Stop loss', `${num(P.stop)} · ${dist}`) + kv('Risk', `$${num(P.risk, 0)} · ${st.risk[s]}%`) + kv('Take profit', P.target ? `${num(P.target)} · +${num((P.target / P.entry - 1) * 100, 1)}%` : 'None') + kv('Emergency stop', num(P.emergency)) + '</div>'
    : `<h4>Order plan</h4><p class="note">${hype ? 'Shown once the strategy is on standby: the stop loss comes from the lowest price since the first red dot.' : 'The chart and order plan of other assets are not drawn in this mockup.'}</p>`;
  const cv = $('.cv', el); if (hype) chart(cv, s, r.stage, r.dots, pos); else cv.innerHTML = '<div class="empty"><strong>' + r.asset + '</strong>Same chart as HYPE, with its own candles.</div>';
}

function record(el: HTMLElement) {
  const head = ['Strategy', 'Trades', 'Win rate', 'Avg win', 'Avg loss', 'Expectancy', 'Profit factor', 'Reading'], f = (v: number[]) => [String(v[0]), num(v[1], 1) + '%', sgn(v[2]) + 'R', sgn(v[3]) + 'R', sgn(v[4]) + 'R', num(v[5])];
  el.style.height = '';
  el.innerHTML = `<table class="tbl plain two"><thead><tr>${head.map((h, i) => `<th class="${i === 0 || i === 7 ? 'l' : ''}">${h}</th>`).join('')}</tr></thead><tbody>${STR.map(s => {
    const x = SIG.filter(q => q.s === s && q.r !== null).map(q => q.r!), w = x.filter(v => v > 0), l = x.filter(v => v <= 0), sum = (q: number[]) => q.reduce((p, v) => p + v, 0);
    const live = [x.length, w.length / x.length * 100, w.length ? sum(w) / w.length : 0, l.length ? sum(l) / l.length : 0, sum(x) / x.length, l.length ? sum(w) / -sum(l) : 0], a = f(live), b = f(BT[s]);
    return `<tr><td><span class="sym">Merah ${s}</span><small>Backtest</small></td>${a.map((v, i) => `<td><span class="${i === 4 ? cls(live[4]) : ''}">${v}</span><small>${b[i]}</small></td>`).join('')}<td class="l">Too early to judge<small>${x.length} of 30 trades</small></td></tr>` }).join('')}</tbody></table>`;
  evenTable(el.querySelector('table')!, el.clientWidth, { sides: ['l', 'r', 'r', 'r', 'r', 'r', 'r', 'l'], lead: 16, tail: 16, headMin: 16 });
}

/* ---- the page ---- */
function draw() {
  const rows = nowRows(), down = st.demo === 'down', live = rows.filter(r => r.stage > 0), T = st.demo === 'buy' ? '23:50' : '22:40';
  $('#pause').textContent = st.paused ? 'Resume orders' : 'Pause orders'; $('#pause').setAttribute('aria-pressed', String(st.paused));
  $('#pills').innerHTML = (st.paused ? '<span class="pill warn"><span class="dot"></span>New orders paused</span> ' : '') + (down ? `<span class="pill neg"><span class="dot"></span>Stopped · last candle 21:55 WIB</span>` : `<span class="pill pos"><span class="dot"></span>Live · ${T} WIB candle read</span>`);
  $('#banner').hidden = !down;
  const F: [string, string, number][] = [['all', 'All', rows.length], ['on', 'In progress', live.length], ['buy', 'Buy signal', rows.filter(r => r.stage === 4).length]];
  $('#filter').innerHTML = F.map(([k, l, n]) => `<button type="button" data-f="${k}" class="${st.filter === k ? 'on' : ''}" aria-pressed="${st.filter === k}">${l} ${n}</button>`).join('');
  const shown = rows.filter(r => st.filter === 'all' || (st.filter === 'on' ? r.stage > 0 : r.stage === 4)), now = $('#now');
  const n1 = shown.length ? table<Now>(now, 'now', [
    { k: 'asset', h: 'Asset and strategy', side: 'l', text: true, cell: r => who(r.asset, r.s), v: r => r.asset + r.s }, { k: 'stage', h: 'Stage', side: 'l', cell: stage }, { k: 'wait', h: 'Waiting for', side: 'l', text: true, cell: r => r.wait, hide: 520 },
    { k: 'ends', h: 'Standby ends in', side: 'r', cell: r => r.ends, v: r => r.endsN < 0 ? null : r.endsN, hide: 640 }, { k: 'stop', h: 'Stop distance', side: 'r', cell: r => r.stop === null ? '—' : num(r.stop, 1) + '%', hide: 700 }, { k: 'mode', h: 'Orders', side: 'r', text: true, cell: r => modeCell(r.mode), hide: 760 }],
    shown, { on: st.sel, cap: 8, row: r => r.stage === 4 ? 'sig' : '', pick: r => { st.sel = r.id } }) : (now.style.height = '', now.innerHTML = '<div class="empty"><strong>No buy signal now</strong>The last one was on 26 Dec 09:15 (HYPE, Merah D).</div>', '');
  $('#now-s').innerHTML = n1 ? `${n1} · <button type="button" class="lk" data-clear="now">Clear sort</button>` : `${st.many ? '8 assets' : 'HYPE'} × 4 strategies`;
  const p = posRows(), pe = $('#pos');
  if (p.length) table<Pos>(pe, 'pos', [{ k: 'asset', h: 'Position', side: 'l', text: true, cell: r => who(r.asset, r.s), v: r => r.asset + r.s }, { k: 'when', h: 'Bought', side: 'l', text: true, cell: r => r.when, hide: 760 }, { k: 'buy', h: 'Buy price', side: 'r', cell: r => num(r.buy), hide: 640 }, { k: 'now', h: 'Now', side: 'r', cell: r => num(r.now), hide: 480 },
    { k: 'pl', h: 'Return', side: 'r', cell: r => `<span class="${cls(r.pl)}">${sgn(r.pl)}%</span>` }, { k: 'r', h: 'In R', side: 'r', cell: r => `<span class="${cls(r.r)}">${sgn(r.r)}R</span>` }, { k: 'stop', h: 'Stop loss', side: 'r', cell: r => num(r.stop), hide: 480 }, { k: 'target', h: 'Take profit', side: 'r', cell: r => r.target ? num(r.target) : 'None', hide: 700 }, { k: 'ends', h: 'Closes by', side: 'r', text: true, cell: r => r.ends, hide: 700 }], p, { plain: true });
  else { pe.style.height = ''; pe.innerHTML = '<div class="empty"><strong>No open position</strong>A buy signal opens one here, simulated until the strategy is set to live.</div>' }
  account(); detail(rows);
  document.querySelectorAll<HTMLElement>('#tabs button').forEach(b => b.setAttribute('aria-selected', String(b.dataset.t === st.tab)));
  const b = $('#foot'); let note = '';
  if (st.tab === 'signals') { const s = table<Sig>(b, 'signals', [{ k: 't', h: 'Time (WIB)', side: 'l', cell: r => r.when }, { k: 's', h: 'Strategy', side: 'l', text: true, cell: r => who(r.asset, r.s) }, { k: 'buy', h: 'Buy price', side: 'r', cell: r => num(r.buy), hide: 560 }, { k: 'exit', h: 'Exit price', side: 'r', cell: r => r.exit ? num(r.exit) : '—', hide: 640 }, { k: 'why', h: 'Ended by', side: 'l', text: true, cell: r => r.why, hide: 520 }, { k: 'held', h: 'Held', side: 'r', cell: r => r.held, v: r => r.held === '—' ? null : parseInt(r.held), hide: 760 },
      { k: 'ret', h: 'Return', side: 'r', cell: r => r.ret === null ? '—' : `<span class="${cls(r.ret)}">${sgn(r.ret)}%</span>` }, { k: 'r', h: 'In R', side: 'r', cell: r => r.r === null ? '—' : `<span class="${cls(r.r)}">${sgn(r.r)}R</span>` }], SIG, { cap: 8, plain: true });
    note = (s ? s + '. ' : '') + 'Returns are after a 0.20% fee. Signals are never rewritten.' }
  else if (st.tab === 'orders') { const s = table<Ord>(b, 'orders', [{ k: 't', h: 'Time (WIB)', side: 'l', cell: r => r.when }, { k: 's', h: 'Strategy', side: 'l', text: true, cell: r => who('HYPE', r.s), hide: 480 }, { k: 'order', h: 'Order', side: 'l', text: true, cell: r => r.order }, { k: 'type', h: 'Type', side: 'l', text: true, cell: r => r.type, hide: 760 }, { k: 'price', h: 'Price', side: 'r', cell: r => num(r.price), hide: 560 }, { k: 'size', h: 'Size', side: 'r', cell: r => '$' + num(r.size, 0), hide: 640 },
      { k: 'status', h: 'Status', side: 'l', text: true, cell: r => `<span class="pill ${{ Filled: 'pos', Sending: 'info', Waiting: 'warn' }[r.status] ?? ''}">${r.status}</span>` }], ordRows(), { cap: 8, plain: true });
    note = (s ? s + '. ' : '') + 'Paper orders: filled at the market price, nothing is sent to an exchange.' }
  else { record(b); note = 'Top line: signals since the engine started. Grey line: the backtest, January 2025 to December 2026.' }
  $('#foot-n').textContent = note;
  document.querySelectorAll<HTMLElement>('.mockbar button').forEach(q => { const on = q.dataset.demo ? q.dataset.demo === st.demo : q.dataset.many ? (q.dataset.many === '1') === st.many : (q.dataset.theme === 'dark') === document.documentElement.classList.contains('dark'); q.classList.toggle('on', on); q.setAttribute('aria-pressed', String(on)) });
}
let last: HTMLElement | null = null;
function settings() {
  const host = $('#modal'); host.innerHTML = `<div class="backdrop"><div class="dialog" role="dialog" aria-modal="true" aria-label="Trading settings"><div class="dialog-head"><strong>Trading settings</strong><span class="note">What the engine does with each buy signal</span></div><div class="dialog-body">
  <div class="conn"><div><b>Exchange: not connected</b><p>Live orders need an API key that can trade but not withdraw.</p></div><button class="btn" type="button" disabled>Connect exchange</button></div>
  <div class="sec"><div class="srow h"><span>Strategy</span><span>Orders</span><span class="out">Risk, %</span><span class="out">Max leverage</span><span class="out">At a 1% stop</span></div>${STR.map(s => `<div class="srow" data-s="${s}"><b>Merah ${s}</b><div class="seg" role="group" aria-label="Merah ${s} orders">${['Signals', 'Paper', 'Live'].map(m => `<button type="button" data-m="${m}" ${m === 'Live' ? 'disabled title="Connect an exchange first"' : ''}>${m === 'Signals' ? 'Signals only' : m}</button>`).join('')}</div><input class="inp" inputmode="decimal" aria-label="Merah ${s} risk per trade, %" data-i="risk" value="${st.risk[s]}"><input class="inp" inputmode="decimal" aria-label="Merah ${s} max leverage" data-i="lev" value="${st.lev[s]}"><span class="out"></span></div>`).join('')}</div>
  <div class="lims"><label class="field"><span>Paper balance at the start, $</span><input class="inp" id="bal" inputmode="decimal" value="${st.bal}"></label><label class="field"><span>Open positions, at most</span><input class="inp" value="2"></label><label class="field"><span>Stop for the day at a loss of, %</span><input class="inp" value="5"></label></div>
  <div class="sec"><h4>Telegram</h4><div class="tgl">${['Buy signal', 'Position closed', 'Engine stopped'].map((l, i) => `<label><button class="switch${st.tg[i] ? ' on' : ''}" role="switch" aria-checked="${st.tg[i]}" aria-label="${l}" type="button" data-g="${i}"></button>${l}</label>`).join('')}</div></div>
  </div><div class="dialog-foot"><button class="btn primary" type="button" id="done">Done</button></div></div></div>`;
  const paint = () => STR.forEach(s => { const r = $(`.srow[data-s="${s}"]`, host); r.querySelectorAll<HTMLElement>('.seg button').forEach(b => { const on = b.dataset.m === st.mode[s]; b.classList.toggle('on', on); b.setAttribute('aria-pressed', String(on)) }); const want = st.risk[s] / 100 / (.01 * LOSS_R), lev = Math.min(want, st.lev[s]); $('.out', r).textContent = Number.isFinite(lev) ? `$${num(st.bal * lev, 0)} · ${num(lev, 1)}x` : '—' });
  paint();
  host.oninput = e => { const i = e.target as HTMLInputElement, v = Number(i.value), s = i.closest<HTMLElement>('.srow')?.dataset.s as S; if (!(v > 0)) return; if (i.id === 'bal') st.bal = v; else if (s) (st as any)[i.dataset.i!][s] = v; paint(); draw() };
  host.onclick = e => { const b = (e.target as HTMLElement).closest<HTMLElement>('button'); if ((e.target as HTMLElement).classList.contains('backdrop') || b?.id === 'done') return close(); if (b?.dataset.m) { st.mode[b.closest<HTMLElement>('.srow')!.dataset.s as S] = b.dataset.m; paint(); draw() } if (b?.dataset.g) { const i = +b.dataset.g; st.tg[i] = !st.tg[i]; b.classList.toggle('on', st.tg[i]); b.setAttribute('aria-checked', String(st.tg[i])) } };
  host.onkeydown = e => { if (e.key === 'Escape') close(); if (e.key === 'Tab') { const f = [...host.querySelectorAll<HTMLElement>('button:not(:disabled),input')], a = f[0], z = f[f.length - 1]; if (e.shiftKey && document.activeElement === a) { e.preventDefault(); z.focus() } else if (!e.shiftKey && document.activeElement === z) { e.preventDefault(); a.focus() } } };
  $('#done', host).focus();
}
const close = () => { $('#modal').innerHTML = ''; last?.focus() };
let toastT = 0; const toast = (t: string) => { const h = $('#toast'); h.innerHTML = `<div class="toast" role="status">${t}</div>`; clearTimeout(toastT); toastT = window.setTimeout(() => { h.innerHTML = '' }, 6000) };
document.addEventListener('click', e => {
  const b = (e.target as HTMLElement).closest<HTMLElement>('button'); if (!b) return; const d = b.dataset;
  if (d.demo) { st.demo = d.demo as Demo; st.filter = 'all'; st.sel = 'HYPE|A'; if (d.demo === 'buy') toast('Buy signal: HYPE, Merah A and C') } else if (d.many) { st.many = d.many === '1'; st.sel = 'HYPE|A' } else if (d.theme) { document.documentElement.classList.toggle('dark', d.theme === 'dark'); document.documentElement.dataset.theme = d.theme }
  else if (d.f) st.filter = d.f; else if (d.t) st.tab = d.t; else if (d.clear) st.keys.now = []; else if (b.id === 'pause') { st.paused = !st.paused; toast(st.paused ? 'No new orders are sent. Open positions keep their stop loss and take profit.' : 'Orders are sent again') } else if (b.id === 'set') { last = b; return settings() } else if (b.id === 'term') return toast('Opens HYPE 5m in the Terminal with the same marks'); else return;
  draw(); if (d.f) $(`[data-f="${d.f}"]`).focus();
});
let W0 = 0; new ResizeObserver(() => { if (innerWidth !== W0) { W0 = innerWidth; draw() } }).observe(document.documentElement);
document.fonts.ready.then(draw);
