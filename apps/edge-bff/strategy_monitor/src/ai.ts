/* The AI Trader tab (EXEC-AI-TRADER stage 3; the agreed mockup verification/strategy_monitor/mockup/ai_trader v1): the account value of each AI trader beside holding BTC (ai-curve.ts), the chart of a coin it decided on
   (ai-view.ts), what each does and why, and the window of each one (ai-panel.ts). It asks
   edge-bff while it is seen, on its own: the Setups and Trades tabs do not wait for it nor it for them. */
import { MINUS, num } from '../../shared/fmt.ts';
import { niceStep } from '../../shared/chart-zoom.ts';
import { btcOf, curves, held, stack, versus, type Price } from './ai-curve.ts';
import { openPanel, type Panel } from './ai-panel.ts';
import type { AiAlarm, AiApi, AiDecision, AiOne, AiRecord, AiState, AiTrade } from './ai-types.ts';
import { add, aiView, shownDecision, shownTrade, type Shown } from './ai-view.ts';
import { Said } from './api.ts';
import { makeChart } from './chart.ts';
import { day, hhmm, left, sg, stamp, ud, usd, usdSigned } from './model.ts';
import { aiLogo, logo, sideTag } from './logo.ts';
import { esc } from './tables.ts';
import type { BarsAnswer, Forming } from './types.ts';

export const AI_POLL_MS = 10_000, BARS_AGAIN_MS = 15_000;
const LATE_S = 180, SHOWN = 20, HOLD = 'Buy and hold BTC', COL = ['var(--c1)', 'var(--c2)', 'var(--c4)', 'var(--c3)', 'var(--c5)', 'var(--c6)', 'var(--a7)', 'var(--a8)', 'var(--a9)', 'var(--a10)'], DAY = 86400;
/** 'claude-1' as a name: "Claude 1" */
export const nice = (s: string) => s.split('-').map(w => w[0]?.toUpperCase() + w.slice(1)).join(' ');
/** a price as its size needs it: 48,512.37, 69.812, 0.003243 */
export const px = (v: number | null) => v === null ? '—' : num(v, v >= 1000 ? 2 : v >= 1 ? 3 : Math.min(10, 3 - Math.floor(Math.log10(v || 1))));
const coin = (t: string) => t.split(':').pop()!;
const MONTHS = 'Jan Feb Mar Apr May Jun Jul Aug Sep Oct Nov Dec'.split(' ');
/** the engine tells the AI a candle's close in UTC; the page's clock is Jakarta's: '30 Dec 16:00 UTC' */
export const wib = (s: string, now: number): string => s.replace(/\b(\d\d?) ([A-Z][a-z]{2}) (\d\d):(\d\d) UTC/g, (all, d, m, h, min) => { const k = MONTHS.indexOf(m), of = (y: number) => Date.UTC(y, k, +d, +h, +min) / 1000, y = new Date(now * 1000).getUTCFullYear(), t = of(y) > now + DAY ? of(y - 1) : of(y); return k < 0 ? all : stamp(t) + ' WIB' });
/** the engine's words for the AI, as the page writes a coin and a time */
const short = (s: string) => esc(wib(s, clock).replace(/\b[A-Z][A-Z0-9]+:([A-Z0-9]+)/g, '$1')); let clock = 0;
/** how far the newest value of a condition is from its level, in percent of the level; null for a level or a value that has none */
export const away = (value: number | null, level: number): number | null => value === null || !level ? null : Math.abs(value / level - 1) * 100;
/** the deepest fall from a high, in percent */
export function drop(v: readonly number[]): number { let h = -Infinity, m = 0; for (const x of v) { h = Math.max(h, x); m = Math.min(m, x / h - 1) } return m * 100 }
/** the address of a session of the AI's own account, and of nothing else */
export const isSession = (u: string | null): boolean => { try { const x = new URL(u ?? ''); return x.protocol === 'https:' && x.hostname === 'claude.ai' } catch { return false } };
const cutName = (s: string) => s.length > 13 ? s.slice(0, 12).trimEnd() + '…' : s;
/** the small line of a price card, as the Overview's (overview/src/app.ts spark); '' with fewer than two points */
export function spark(v: readonly number[], w = 64, h = 26): string { if (v.length < 2) return ''; const a = Math.min(...v), z = Math.max(...v); return v.map((x, i) => `${(i * w / (v.length - 1)).toFixed(1)},${(h - 2 - (z > a ? (x - a) / (z - a) : .5) * (h - 4)).toFixed(1)}`).join(' ') }
/** how near a condition is, in the steps and colours of the Setups' "How near": h0 far, h5 met */
type Tab = 'dec' | 'pos' | 'wait' | 'done' | 'idea';

const icon = (i: string) => `<svg class="ic ic-sm" aria-hidden="true"><use href="#i-${i}"/></svg>`;

export function makeAi(api: AiApi, toast: (s: string) => void) {
  const $ = <T extends HTMLElement = HTMLElement>(s: string) => document.querySelector(s) as T, box = $('#tabAi');
  const st = { on: false, tab: 'dec' as Tab, unit: 'usd', span: 604800, show: 'trades', who: 'all', dec: 0, most: SHOWN, card: 'acc', ctf: 1 }; let S: AiState | null = null, refused = '', timer = 0, asking = false, drawnOf = '';
  const all = () => S?.traders ?? [], mine = () => all().filter(t => st.who === 'all' || t.trader === st.who), base = () => all().find(t => t.trader === st.who) ?? all()[0], btcNow = () => S?.coins.find(c => c.ticker === 'CRYPTO:BTC')?.price ?? null;
  const color = (t: AiOne) => COL[all().indexOf(t) % COL.length], sw = (t: AiOne | null) => t ? all().length > 1 || st.tab === 'dec' ? `<i class="sw" style="background:${color(t)}"></i>` : '' : '<i class="sw ds"></i>';
  /* ---- candles: a coin's for the chart, BTC's by the hour beside the accounts; asked again when a new one has closed ---- */
  const kept = new Map<string, { at: number; a: BarsAnswer | null; words: string; asking: boolean; /** not before: an answer that failed is asked for again after a while */ next: number }>(); let shown: Shown | null = null, chosen = false, panel: Panel | null = null;
  function bars(ticker: string, tf: '5m' | '1h'): { a: BarsAnswer | null; words: string } {
    const key = ticker + tf, k = kept.get(key) ?? { at: 0, a: null, words: '', asking: false, next: 0 }, step = tf === '5m' ? 300 : 3600, slot = Math.floor(((S?.now ?? 0) - 40) / step); kept.set(key, k);
    if (S && seen() && !k.asking && slot > k.at && Date.now() >= k.next) { k.asking = true; void api.aiBars(ticker, tf).then(a => { k.a = a; k.words = ''; k.at = slot }, e => { k.words = (e as Error).message; k.next = Date.now() + BARS_AGAIN_MS }).finally(() => { k.asking = false; if (seen()) { board(); chart() } }) } return k;
  }
  const btc = (): Price[] => btcOf(bars('CRYPTO:BTC', '1h').a, all(), btcNow(), S!.now), pick = (s: Shown | null) => { shown = s; chosen = !!s; if (s) st.card = 'cv' };
  const late = (t: AiOne) => S!.now - (t.read_at ?? 0) > LATE_S;

  /* ---- the price of the coin on the chart, as it moves (the user 2026-12-28: "yang harga harus update real time, bukan statis"): the Terminal's own stream of its 5-minute candles (edge-bff app/live_prices.py), open only
     while that chart is seen. Without it (refused, away) the price is the engine's, as everywhere on the tab ---- */
  let es: EventSource | null = null, fed = '', runs: Forming[] = [], again = 0;
  /** its price now and what it moved in 24 hours: the engine's figure, carried on to the price of this moment */
  const last = (ticker: string, v?: number) => { const c = S!.coins.find(q => q.ticker === ticker), p = v ?? c?.price ?? null, d = c && c.change !== null && p !== null ? (p / c.price * (1 + c.change / 100) - 1) * 100 : null; return px(p) + (d === null ? '' : ` <i class="${ud(Number(d.toFixed(1)))}">${sg(d, 1)}%</i> <small>24h</small>`) };
  function follow(ticker: string) {
    if (ticker !== fed) runs = []; else if (es || Date.now() < again) return;
    es?.close(); es = null; fed = ticker; if (!ticker) return;
    const f = es = new EventSource(`/api/v1/live/bars?tf=5m&tickers=${encodeURIComponent(ticker)}&since=${S!.now - 900}`), take = (bars: { b: number; o: number; h: number; l: number; c: number }[]) => {
      if (f !== es || !bars.length) return; const was = runs.at(-1)?.t; for (const x of bars) runs = [...runs.filter(q => q.t !== x.b), { t: x.b, o: x.o, h: x.h, l: x.l, c: x.c }]; runs = runs.sort((a, b) => a.t - b.t).slice(-4);
      if (runs.at(-1)!.t !== was) coinChart(); else { cv.tick(runs.at(-1)!); $('#aiLp').innerHTML = last(ticker, runs.at(-1)!.c) } };
    f.addEventListener('snapshot', e => take(JSON.parse(e.data).bars)); f.addEventListener('bars', e => take(JSON.parse(e.data))); f.onerror = () => { if (f === es && f.readyState === 2) { es = null; again = Date.now() + 60_000 } };
  }

  /* ---- the head: whether it works, and the pause ---- */
  function head() {
    const p = $('#aiPill'), b = $('#aiPause'), n = $('#aiNote'), T = all(), still = T.filter(late), dry = T.filter(t => t.prices_late), paused = T.length > 0 && T.every(t => t.paused), think = T.filter(t => t.calls.thinking), off = T.filter(t => !t.connected), held = T.filter(t => t.trouble && (t.hold_until ?? 0) > S!.now), mute = T.filter(t => t.trouble && t.silent > 1);
    if (!S && !refused) { p.className = 'pill'; p.hidden = b.hidden = n.hidden = true; return } p.hidden = false;
    const [cls, words] = refused || still.length || dry.length ? ['neg', refused ? 'No answer' : still.length ? 'Engine stopped' : 'Prices stopped'] : paused ? ['warn', 'AI paused, stops still active'] : think.length ? ['info', `${think.map(t => nice(t.trader)).join(', ')} is thinking`] : ['pos', `Live, prices ${hhmm(S!.coins_at || S!.now)} WIB`];
    p.className = `pill ${cls}`; p.innerHTML = `<span class="dot"></span>${words}`;
    b.hidden = !T.length; b.innerHTML = `<svg class="ic ic-sm" aria-hidden="true"><use href="#i-${paused ? 'play' : 'pause'}"/></svg>${paused ? T.length > 1 ? 'Continue all' : 'Resume AI' : T.length > 1 ? 'Pause all' : 'Pause AI'}`;
    const said = refused ? S ? esc(refused) : '' : still.length ? `<b>The engine stopped.</b> Nothing is followed since ${stamp(Math.min(...still.map(t => t.read_at ?? 0)))}; stops and targets are caught up when it is back.` : dry.length ? `<b>No new prices${dry.some(t => !t.prices_late!.tickers.length) ? '' : ` of ${[...new Set(dry.flatMap(t => t.prices_late!.tickers))].map(t => esc(coin(t))).join(', ')}`} since ${stamp(Math.min(...dry.map(t => t.prices_late!.since)))}.</b> Stops and targets are not followed until prices are back; then every candle missed is read.` : held.length ? `<b>${held.map(t => nice(t.trader)).join(', ')} cannot be called now.</b> ${esc(held[0].trouble!)}. It is tried again at ${hhmm(held[0].hold_until!)}; open trades keep their stop and target.`
      : mute.length ? `<b>${mute.map(t => nice(t.trader)).join(', ')} gives no answer.</b> ${mute.map(t => `The last ${t.silent} calls`).slice(0, 1)} ended without a decision; what they were for is told again at the next one. Open trades keep their stop and target.`
      : off.length ? `<b>${off.map(t => nice(t.trader)).join(', ')} is not connected yet.</b> Its trades are followed, but nobody calls it.` : '';
    n.hidden = !said; n.innerHTML = said; n.className = `banner${refused || still.length || dry.length ? '' : ' soft'}`; $('#cntA').textContent = T.length ? String(T.reduce((a, t) => a + t.open.length, 0)) : '';
  }
  /* ---- the curves ---- */
  function chart() {
    const cv = st.card === 'cv'; for (const [q, on] of [['#aiEq', !cv], ['#aiAccA', !cv], ['#aiCv', cv], ['#aiCvA', cv], ['#aiOhw', cv], ['#aiCvH', cv]] as const) $(q).hidden = !on; if (cv) coinChart(); else accounts(); follow(cv && shown && seen() ? shown.ticker : '');
  }
  function accounts() {
    const el = $('#aiEq'), W = el.clientWidth - 32, H = Math.max(150, el.clientHeight - 8); if (!S || W < 100 || !all().length) { el.innerHTML = ''; return }
    const nar = W < 620, R = nar ? 72 : 226, L = 52, T = 10, B = 22, now = S.now, own = base(), usdOf = st.unit === 'usd', bal = own.limits.start_balance, prices = btc(), y = (v: number) => usdOf ? v : (v / bal - 1) * 100;
    const lines = curves(all(), own, prices, now, st.span), ys = lines.flatMap(l => l.y.map(y)), a = Math.min(...lines.map(l => l.t[0])), z = now;
    let lo = Math.min(...ys), hi = Math.max(...ys); const pad = Math.max((hi - lo) * .08, usdOf ? bal * .002 : .2); lo -= pad; hi += pad;
    const X = (t: number) => L + (z > a ? (t - a) / (z - a) : 1) * (W - L - R), Y = (v: number) => T + (hi - v) / (hi - lo) * (H - T - B), stp = niceStep(hi - lo, 5), f = (v: number) => usdOf ? usd(v, 0) : sg(v, stp < 1 ? 1 : 0) + '%'; let g = '';
    for (let v = Math.ceil(lo / stp) * stp; v < hi; v += stp) g += `<line class="gl" x1="${L}" x2="${W - R}" y1="${Y(v)}" y2="${Y(v)}"/><text x="${L - 8}" y="${Y(v) + 4}" text-anchor="end">${f(v)}</text>`;
    const st_ = [3600, 3 * 3600, 6 * 3600, 12 * 3600, DAY, 2 * DAY, 7 * DAY, 14 * DAY, 30 * DAY].find(s => (z - a) / s <= (nar ? 4 : 8)) ?? 30 * DAY; for (let q = Math.ceil((a + 25200) / st_) * st_ - 25200; q <= z; q += st_) if (X(q) > L + 14 && X(q) < W - R - 14) g += `<text x="${X(q)}" y="${H - 5}" text-anchor="middle">${st_ < DAY && (q + 25200) % DAY ? hhmm(q) : day(q)}</text>`;
    const dim = (t: AiOne | null) => st.who !== 'all' && t !== null && t.trader !== st.who; g += lines.map(l => `<polyline class="ln${dim(l.who) ? ' dim' : ''}" stroke="${l.who ? color(l.who) : 'var(--text)'}"${l.who ? '' : ' stroke-dasharray="5 4"'} points="${l.y.map((v, i) => X(l.t[i]).toFixed(1) + ',' + Y(y(v)).toFixed(1)).join(' ')}"/>`).join('');
    // where an AI left the line of BTC
    g += lines.map(l => l.who && l.from ? `<circle class="fk${dim(l.who) ? ' dim' : ''}" cx="${X(l.from.t).toFixed(1)}" cy="${Y(y(l.from.y)).toFixed(1)}" r="4" style="stroke:${color(l.who)}"/>` : '').join('');
    // beside its end each says what it is worth and what it holds; with many of them fewer positions, then the coins alone
    const money = (t: AiOne) => usdOf ? usd(t.value, 0) : sg((t.value / t.limits.start_balance - 1) * 100, 1) + '%', ends = lines.map(l => ({ l, v: y(l.y.at(-1)!) })).sort((p, q) => q.v - p.v), open = (t: AiOne | null) => t ? t.open : [], room = H - B + 8, GAP = 8; let rows = nar ? 0 : 3, ROW = 18;
    const tall = () => ends.map(e => ROW + (e.l.who ? ROW * Math.min(rows, Math.max(1, open(e.l.who).length)) : 0)); while (rows > 0 && tall().reduce((p, q) => p + q + GAP, 0) > room) rows--; if (!nar && !rows) ROW = Math.min(18, Math.max(12, Math.floor(room / ends.length))); const gap = Math.max(0, Math.min(GAP, (room - tall().reduce((p, q) => p + q, 0)) / Math.max(1, ends.length - 1))), top = stack(ends.map(e => Y(e.v) - ROW / 2), tall(), 0, room, gap);
    const pnl = (o: AiTrade) => { if (o.status !== 'open') return '<span>soon</span>'; const p = o.result_usd! / (o.quantity! * o.entry!) * 100; return `<span class="${ud(o.result_usd!)}" title="${usdSigned(o.result_usd!)} after costs, in % of the position">${sg(p, 1)}%</span>` };
    const side = nar ? '' : ends.map((e, i) => { const t = e.l.who, H_ = open(t); return `<div class="el${dim(t) ? ' dim' : ''}" style="--rh:${ROW}px;top:${top[i].toFixed(1)}px;left:${W - R + 33}px;width:${R - 17}px"><div class="e1">${t ? aiLogo(t.trader) : logo('CRYPTO:BTC', 16)}<b>${t ? esc(cutName(nice(t.trader))) : 'Hold BTC'}</b>${rows || !t ? '' : H_.map(o => logo(o.ticker, 14)).join('')}<span>${t ? money(t) : usdOf ? usd(e.l.y.at(-1)!, 0) : sg(e.v, 1) + '%'}</span></div>${!t || !rows ? '' : !H_.length ? '<div class="e2 no">No position</div>' : H_.slice(0, rows).map((o, k) => `<button type="button" class="e2" data-x="${o.trade_id}" title="Show its chart">${logo(o.ticker, 14)}<em>${esc(coin(o.ticker))}</em>${sideTag(o.side)}${k === rows - 1 && H_.length > rows ? `<i>+${H_.length - rows}</i>` : ''}${pnl(o)}</button>`).join('')}</div>` }).join('');
    g += ends.map((e, i) => { const c = e.l.who ? color(e.l.who) : 'var(--text)', q = top[i] + ROW / 2; return `<circle cx="${X(z)}" cy="${Y(e.v)}" r="3" style="fill:${c}"/><line x1="${W - R + 5}" x2="${W - R + 13}" y1="${Y(e.v)}" y2="${q}" style="stroke:${c}"/>${nar ? `<text class="ev" x="${W - R + 16}" y="${q + 4}">${e.l.who ? money(e.l.who) : usdOf ? usd(e.l.y.at(-1)!, 0) : sg(e.v, 1) + '%'}</text>` : ''}` }).join('');
    const D = st.dec ? all().flatMap(t => t.decisions).find(d => d.decision_id === st.dec) : null; if (D && D.at >= a) g += `<line class="xh" x1="${X(D.at)}" x2="${X(D.at)}" y1="${T}" y2="${H - B}"/>`;
    el.innerHTML = `<svg width="${W}" height="${H}" role="img" aria-label="Account value of each AI trader and of holding BTC">${g}<g id="aiHv"></g></svg>${side}`; const v = el.firstElementChild as SVGSVGElement, hv = v.querySelector('#aiHv')!;
    v.onpointerleave = () => { hv.innerHTML = ''; note() };
    v.onpointermove = m => { const b = v.getBoundingClientRect(), x = m.clientX - b.left, my = m.clientY - b.top; if (x < L || x > W - R || my < T || my > H - B) { hv.innerHTML = ''; note(); return }
      const q = a + (x - L) / (W - L - R) * (z - a), near = lines.filter(l => q >= l.t[0]).map(l => { let k = 0; l.t.forEach((t, i) => { if (Math.abs(t - q) < Math.abs(l.t[k] - q)) k = i }); return { l, k } }), t = near[0]?.l.t[near[0].k] ?? q, cx = Math.min(W - R - 42, Math.max(L + 42, X(t))), val = hi - (my - T) / (H - T - B) * (hi - lo);
      hv.innerHTML = `<line class="xh" x1="${X(t)}" x2="${X(t)}" y1="${T}" y2="${H - B}"/><line class="xh" x1="${L}" x2="${W - R}" y1="${my}" y2="${my}"/>${near.map(n => `<circle cx="${X(n.l.t[n.k])}" cy="${Y(y(n.l.y[n.k]))}" r="3" style="fill:${n.l.who ? color(n.l.who) : 'var(--text)'}"/>`).join('')}<g class="chp"><rect x="${cx - 42}" y="${H - 18}" width="84" height="16" rx="3"/><text x="${cx}" y="${H - 6}" text-anchor="middle">${stamp(t)}</text><rect x="${L - 50}" y="${my - 8}" width="48" height="16" rx="3"/><text x="${L - 8}" y="${my + 4}" text-anchor="end">${f(val)}</text></g>`;
      // an AI's own balance then, not where its line stands
      const was = (w: AiOne, at: number) => { let k = 0; w.points.forEach((p, i) => { if (p[0] <= at) k = i }); return at >= now || !w.points.length ? w.value : w.points[k][1] };
      note(near.map(n => { const w = n.l.who, m_ = w ? was(w, n.l.t[n.k]) : n.l.y[n.k], z_ = w ? w.limits.start_balance : bal; return `${w ? nice(w.trader) : 'Hold BTC'} ${usdOf ? usd(m_, 0) : sg((m_ / z_ - 1) * 100, 1) + '%'}` }).slice(0, 4).join('  ·  ')) };
  }
  /* ---- the chart of a coin: of the decision or the trade that was chosen, else of the newest decision about one ---- */
  const cv = makeChart($('#aiCv'), $('#aiOhlc'), $('#aiCtx'), num);
  /** what is shown, as it stands in the newest answer: a trade goes in, its stop moves, it ends. Nothing chosen: the newest decision about a coin */
  function renew() {
    if (!chosen) { shown = null; return } const [, kind, n] = /^([a-z]+)(-?\d+)$/.exec(shown!.id)!;
    for (const t of all()) { const x = kind === 'trade' ? [...t.open, ...t.closed].find(q => q.trade_id === +n) : undefined, d = kind === 'decision' ? t.decisions.find(q => q.decision_id === +n) : undefined; if (x || d) { shown = (x ? shownTrade(x) : shownDecision(d!, t, S!.now)) ?? shown; return } }
  }
  function coinChart() {
    const h = $('#aiCvH'), host = $('#aiCv'), say = (t: string) => { cv.clear(); host.querySelector('.emp')?.remove(); if (t) host.insertAdjacentHTML('beforeend', `<div class="emp">${t}</div>`) }; if (!S) return;
    renew(); if (!shown) for (const { t, d } of all().flatMap(t => t.decisions.map(d => ({ t, d }))).sort((a, b) => b.d.at - a.d.at)) if (shown = shownDecision(d, t, S.now)) break;
    if (!shown) { h.innerHTML = ''; return say('<strong>No coin chosen</strong>Choose a decision or a position to see its chart.') }
    const s = shown, t = s.trade, R = fed === s.ticker ? runs : []; h.innerHTML = `${logo(s.ticker, 18)}<b>${esc(coin(s.ticker))}</b><b class="lp" id="aiLp">${last(s.ticker, R.at(-1)?.c)}</b>${t ? sideTag(t.side) : ''}${t && t.opened !== 'yes' ? `<span class="act no0">${t.opened === 'no' ? 'Not opened' : 'Goes in at the next candle'}</span>` : `<span class="n">${t?.out ? 'closed ' + stamp(t.out.t) : (t ? 'decided ' : 'looked at ') + stamp(s.at)}</span>`}`;
    const k = bars(s.ticker, '5m'); if (!k.a) return say(k.words ? `<strong>No candles</strong>${esc(k.words)}` : 'Loading the candles…'); const view = aiView(s, R.reduce(add, k.a), st.ctf); if (!view) return say('<strong>Too long ago</strong>The 5-minute candles of that day are not held any more.');
    host.querySelector('.emp')?.remove(); cv.tf(st.ctf); cv.show(view);
  }
  const note = (t = '') => { $('#aiEN').textContent = t };
  /* ---- the board ---- */
  const winRate = (r: AiRecord) => r.trades ? Math.round(r.won / r.trades * 100) + '%' : '—';
  function board() {
    if (!S || !all().length) return; const P = btc(), own = base(), hold = held(own, P, S.now), from = own.points[0]?.[0] ?? S.now, start = own.limits.start_balance, H = P.filter(p => p[0] >= from).map(p => p[1]);
    const rows = all().map(t => ({ t, v: t.value, start: t.limits.start_balance, low: drop([...t.points.map(p => p[1]), t.value]), beat: versus(t, P, S!.now) })).sort((a, b) => b.v / b.start - a.v / a.start), many = all().length > 1;
    const ret = (v: number, s: number) => `<td class="${ud(Number(((v / s - 1) * 100).toFixed(1)))}">${sg((v / s - 1) * 100, 1)}%</td>`, act = (t: AiOne) => { const n = esc(nice(t.trader)), b = (a: string, i: string, l: string, off = false) => `<button type="button" data-${a}="${esc(t.trader)}" title="${l}" aria-label="${l}: ${n}"${off ? ' disabled' : ''}>${icon(i)}</button>`; return `<span class="acx">${b('call', 'bolt', 'Call now', t.paused || !t.connected)}${b('pz', t.paused ? 'play' : 'pause', t.paused ? 'Continue' : 'Pause')}${b('set', 'gear', 'Settings')}</span>` };
    $('#aiLN').textContent = `${usd(start, 0)} each at the start, after fees`;
    const html = `<table><thead><tr><th class="l">Trader</th><th>Value</th><th>Return</th><th title="How much more it has than BTC would have given since it began">vs BTC</th><th class="hx">Closed today</th><th class="hz" title="The deepest fall from a high, last 90 days">Max drop</th><th class="hy">Win rate</th><th class="hz">Closed</th><th class="hx">Open</th><th class="ac"><span class="vh">Actions</span></th></tr></thead><tbody>${rows.map(({ t, v, start, low, beat }) => `<tr${many ? ` tabindex="0" data-w="${esc(t.trader)}" class="${st.who === t.trader ? 'on' : ''}"` : ''}><td class="l"><span class="who"><i class="sw" style="background:${color(t)}"></i>${aiLogo(t.trader, 18)}<b>${esc(nice(t.trader))}</b>${t.paused ? '<span class="act">Paused</span>' : ''}</span></td><td>${usd(v)}</td>${ret(v, start)}<td class="${ud(Number((beat ?? 0).toFixed(1)))}">${beat === null ? '—' : sg(beat, 1) + '%'}</td><td class="hx ${ud(t.today_usd)}">${usdSigned(t.today_usd)}</td><td class="hz">${sg(low, 1)}%</td><td class="hy">${winRate(t.record)}</td><td class="hz">${t.record.trades}</td><td class="hx">${t.open.length} of ${t.limits.max_open}</td><td class="ac">${act(t)}</td></tr>`).join('')}${hold === null ? '' : `<tr class="bm"><td class="l"><span class="who"><i class="sw ds"></i>${logo('CRYPTO:BTC', 18)}<span class="hb">${HOLD}</span><span class="hs">Hold BTC</span></span></td><td>${usd(hold)}</td>${ret(hold, start)}<td>—</td><td class="hx">—</td><td class="hz">${sg(drop(H), 1)}%</td><td class="hy">—</td><td class="hz">—</td><td class="hx">—</td><td class="ac"></td></tr>`}</tbody></table>`;
    const el = $('#aiLb'); if (el.dataset.h === html) return; el.dataset.h = html; const a = document.activeElement as HTMLElement | null, was = a && el.contains(a) ? Object.entries(a.dataset).find(([k]) => ['w', 'call', 'pz', 'set'].includes(k)) : null; el.innerHTML = html; if (was) el.querySelector<HTMLElement>(`[data-${was[0]}="${was[1]}"]`)?.focus({ preventScroll: true });
  }
  /* ---- what they do ---- */
  const TAG: Record<AiDecision['action'], string> = { open: '', close: 'CLOSE', adjust: 'ADJUST', handoff: 'HANDOFF', wait: 'WAIT' }, rests = (d: AiDecision) => d.action === 'handoff' || d.action === 'wait', WHY = { stop: 'Stop', target: 'Target', ai: 'By the AI', gap: 'Past the stop' };
  const lost = (t: AiOne, d: AiDecision) => d.action === 'open' && d.done !== false && shownDecision(d, t, S!.now)?.trade?.opened === 'no' ? '<span class="act no0">Not opened</span>' : '';
  const act = (d: AiDecision) => d.action === 'open' ? `${d.done === false ? `<span class="act">${d.side === 'long' ? 'LONG' : 'SHORT'}, not done</span>` : sideTag(d.side!)}<span class="lgn">${logo(d.ticker!, 18)}<b>${esc(coin(d.ticker!))}</b></span>` : `<span class="act">${TAG[d.action]}</span>${d.ticker ? `<span class="lgn">${logo(d.ticker, 18)}<b>${esc(coin(d.ticker))}</b></span>` : ''}`;
  const feed = () => mine().flatMap(t => t.decisions.map(d => ({ t, d }))).sort((a, b) => b.d.at - a.d.at || b.d.decision_id - a.d.decision_id).filter(q => st.show === 'all' || !rests(q.d));
  const dl = (rows: [string, string][]) => `<dl>${rows.map(([a, b]) => `<dt>${a}</dt><dd>${b}</dd>`).join('')}</dl>`, list = (v: readonly string[]) => `<ul>${v.map(x => `<li>${short(x)}</li>`).join('')}</ul>`;
  /** a stop or a target as it was decided, and where it was moved to */
  const moved = (was: number | null, now: number | null | undefined) => px(was) + (now !== undefined && now !== was ? `<small>moved to ${px(now)}</small>` : '');
  function detail(t: AiOne, d: AiDecision) {
    const x = [...t.open, ...t.closed].find(q => q.decision_id === d.decision_id), lv = d.action === 'open' ? [[x?.entry ? 'Entry' : 'Price then', px(x?.entry ?? d.price)], ['Stop', moved(d.stop, x?.stop)], ['Target', moved(d.target, x?.target)], x?.status === 'closed' ? ['Result', `<span class="${ud(x.result_usd!)}">${usdSigned(x.result_usd!)}</span>`] : ['Risk', `${num(d.risk_pct, 2)}%`]] : [];
    const safe = isSession(d.session_url) ? `<a class="lnk" href="${esc(d.session_url)}" target="_blank" rel="noopener noreferrer">Open its session</a>` : '';
    return `<div class="dd1">${lv.length ? `<div class="lvls">${lv.map(([a, b]) => `<div><span>${a}</span><b>${b}</b></div>`).join('')}</div>` : ''}${d.strategy ? `<h4>Strategy</h4><p class="t">${esc(d.strategy)}${x && !x.tested ? ', not tested' : ''}</p>` : ''}${d.words && !rests(d) ? `<h4>What the engine did</h4><p class="t">${short(d.words)}</p>` : ''}${d.woke?.length ? `<h4>Called because</h4>${list(d.woke)}` : ''}${rests(d) || d.next_check_minutes ? `<h4>Asked to be called</h4>${list([`when one of its alarms rings, or after ${left((d.next_check_minutes ?? t.limits.rest_minutes) * 60)} at the latest`])}` : ''}${safe}</div>`;
  }
  const none = (a: string, b: string) => `<div class="emp"><strong>${a}</strong>${b}</div>`, table = (h: string, rows: string[]) => `<div class="tw"><table><thead><tr>${h}</tr></thead><tbody>${rows.join('')}</tbody></table></div>`, tested = (x: AiTrade) => x.tested ? 'tested' : 'not tested';
  const trades = () => ({ open: mine().flatMap(t => t.open.map(x => ({ t, x }))), closed: mine().flatMap(t => t.closed.map(x => ({ t, x }))).sort((a, b) => b.x.ended_at! - a.x.ended_at!) });
  /** what an AI wants to be called for */
  function alarms(t: AiOne): string {
    const next = t.paused ? 'Paused' : t.calls.thinking ? 'Thinking now' : t.connected && (t.calls.free ?? 0) > S!.now ? `${(t.hold_until ?? 0) > S!.now ? 'Cannot be called' : 'Its calls are used up'} until <b>${day(t.calls.free!) === day(S!.now) ? hhmm(t.calls.free!) : stamp(t.calls.free!)}</b>` : t.next_check && t.connected ? `<span title="By ${stamp(Math.max(t.next_check, S!.now))}">Next call in <b>${left(Math.max(60, t.next_check - S!.now))}</b> or sooner</span>` : 'Not called', short_ = (v: string[]) => v.map(coin).join(', ');
    const one = (a: AiAlarm) => { const per = a.past.per_day ?? null; return `<div class="alm"><div class="t1"><b>${esc(a.name)}</b><span class="act">${a.coins ? esc(short_(a.coins.slice(0, 4))) + (a.coins.length > 4 ? ` +${a.coins.length - 4}` : '') : 'All coins'}, ${esc(a.timeframe)}</span><span class="n">${a.once ? 'Rings once' : `Quiet for ${left(a.quiet_minutes * 60)} after a ring`}</span></div>`
      + (a.error ? `<p class="no">This alarm cannot be read any more: ${esc(a.error)}</p>` : `<div class="cap">Calls it when ${a.conditions.length === 1 ? 'this is true' : a.match === 'all' ? 'all of these are true' : 'any of these is true'}${a.met ? `; true now for ${a.met} coin${a.met > 1 ? 's' : ''}` : ''}</div>${a.conditions.map(c => `<div class="c"><i class="k${c.met ? ' y' : ''}"></i><span>${esc(c.words)}<span class="vh">${c.met ? ', true now' : ', not true now'}</span></span><span class="v">${c.now === null ? 'Not read yet' : `${c.coin || a.coin && !(a.coins?.length === 1) ? esc(coin(c.coin ?? a.coin!)) + ' ' : ''}${esc(c.now)}`}</span></div>`).join('')}`)
      + `<p>${esc(a.reason)}</p><div class="ft1">${per === null ? '' : `On ${a.past.days} past days <b>${num(per, per < 10 ? 1 : 0)} times a day</b>. `}${a.rings ? `Rang <b>${a.rings} time${a.rings > 1 ? 's' : ''}</b> since ${day(a.at)}, <b>${a.trades}</b> led to a trade. Last ${stamp(a.last!)}, ${esc(short_(a.last_coins.slice(0, 4)))}.` : `Set ${stamp(a.at)}. Has not rung yet.`}</div></div>` };
    const L = t.limits; return `<div class="wgp"><div class="wg">${sw(t)}<span class="who">${aiLogo(t.trader)}<b>${esc(nice(t.trader))}</b></span><span class="n">${next}</span></div>${t.alarms.map(one).join('')}${t.alarms.length ? '' : '<p class="t0">It has set no alarm. Only the time and a trade that ends call it.</p>'}<div class="cu"><span>Calls this hour</span><span class="cs" aria-hidden="true">${Array.from({ length: L.calls_per_hour }, (_, i) => `<i class="${i < t.calls.hour ? 'on' : ''}"></i>`).join('')}</span><b>${t.calls.hour} of ${L.calls_per_hour}</b><span class="n">Today <b>${t.calls.day} of ${L.calls_per_day}</b>${t.calls.owner ? `, ${t.calls.owner} more by you` : ''}</span></div></div>`;
  }
  function body(): string {
    const { open, closed } = trades(), side = (x: AiTrade, under: string) => `<span class="tkc">${logo(x.ticker)}<span><b>${esc(coin(x.ticker))}</b> ${sideTag(x.side)}<small>${under}</small></span></span>`, res = (x: AiTrade) => `<td><b class="${ud(x.result_usd ?? 0)}">${usdSigned(x.result_usd ?? 0)}</b><small>${sg(x.result_r ?? 0)}R</small></td>`;
    if (st.tab === 'dec') { const F = feed(); return F.length ? F.slice(0, st.most).map(({ t, d }) => { const on = st.dec === d.decision_id; return `<article class="dc${on ? ' on' : ''}"><button type="button" data-d="${d.decision_id}" aria-expanded="${on}"><span class="dh">${all().length > 1 ? sw(t) : ''}<span class="who">${aiLogo(t.trader)}<b>${esc(nice(t.trader))}</b></span>${act(d)}${lost(t, d)}<time>${stamp(d.at)}</time></span><p>${esc(d.reasons)}</p>${d.done === false ? `<span class="wk0 no">${short(d.words ?? '')}</span>` : d.woke?.length ? `<span class="wk0">Called because: ${short(d.woke[0])}${d.woke.length > 1 ? ` and ${d.woke.length - 1} more` : ''}</span>` : ''}</button>${on ? detail(t, d) : ''}</article>` }).join('') + (F.length > st.most ? `<div class="more"><button class="lnk" type="button" data-more>Show ${Math.min(SHOWN, F.length - st.most)} more</button></div>` : '') : none(st.show === 'all' || !mine().some(t => t.decisions.length) ? 'No decision yet' : 'No trade decision yet', st.show === 'all' || !mine().some(t => t.decisions.length) ? 'The first one shows here as soon as the AI has been called.' : 'The AI has not traded yet; choose With handoffs to read why.') }
    if (st.tab === 'pos') return open.length ? table('<th class="l">Coin</th><th>Entry</th><th class="hx">Now</th><th>Stop, target</th><th>Result</th>', open.map(({ t, x }) => x.status === 'entering' ? `<tr data-x="${x.trade_id}" tabindex="0"><td class="l">${side(x, esc(x.strategy ?? ''))}</td><td colspan="4" class="l">Goes in at the next 5-minute candle</td></tr>` : `<tr data-x="${x.trade_id}" tabindex="0"${shown?.id === 'trade' + x.trade_id && st.card === 'cv' ? ' class="on"' : ''}><td class="l">${side(x, `${all().length > 1 ? esc(nice(t.trader)) + ', ' : ''}${num(x.leverage, 1)}x, ${tested(x)}`)}</td><td>${px(x.entry)}<small>${stamp(x.entry_at!)}</small></td><td class="hx">${px(x.price)}</td><td>${px(x.stop)}<small>${px(x.target)}</small></td>${res(x)}</tr>`)) : none('No open position', 'A trade the AI decides on shows here within seconds.');
    if (st.tab === 'done') return closed.length ? table('<th class="l">Coin</th><th>Entry</th><th>Exit</th><th>Result</th>', closed.map(({ x }) => `<tr data-x="${x.trade_id}" tabindex="0"${shown?.id === 'trade' + x.trade_id && st.card === 'cv' ? ' class="on"' : ''}><td class="l">${side(x, `${tested(x)}, ${esc(x.strategy ?? '')}`)}</td><td>${px(x.entry)}<small>${stamp(x.entry_at!)}</small></td><td>${px(x.exit)}<small>${WHY[x.ended_by!]}<span class="nw">, ${stamp(x.ended_at!)}</span></small></td>${res(x)}</tr>`)) + (mine().some(t => t.record.trades > t.closed.length) ? `<p class="t0">The newest ${closed.length} are listed; the total counts all.</p>` : '') : none('No closed trade yet', 'A trade moves here once its stop, its target or the AI ends it.');
    if (st.tab === 'wait') return mine().map(alarms).join('');
    const rec = (n: string, r: AiRecord) => [n, r.trades ? `${r.trades} trades, ${winRate(r)} won, ${sg(r.average_r!)}R a trade` : 'no trade ended yet'] as [string, string];
    return mine().map(t => `<div class="wgp idea"><div class="wg">${sw(t)}<b>${esc(nice(t.trader))}</b></div><div class="dd1"><h4>Does testing help?</h4>${dl([rec('Tested strategies', t.record_tested), rec('Not tested', t.record_untested)])}<h4>Strategies</h4>${t.strategies.length ? t.strategies.map(s => `<details><summary><b>${esc(s.name.replace(/_/g, ' '))}</b> v${s.version}<span class="act">${s.status === 'active' ? 'In use' : 'Retired'}</span></summary><p class="t pre">${esc(s.rules)}</p><p class="t mut pre">${esc(s.reason)}</p></details>`).join('') : '<p class="t">None yet.</p>'}<h4>Ideas it tested on the past</h4>${t.experiments.length ? t.experiments.map(e => `<details><summary>${esc(e.hypothesis)}<span class="act ${e.verdict === 'supported' ? 'buy' : e.verdict === 'rejected' ? 'sell' : ''}">${e.verdict === null ? 'Open' : e.verdict[0].toUpperCase() + e.verdict.slice(1)}</span></summary><p class="t mut">${e.tickers.map(coin).join(', ')}, ${e.timeframe}${e.trades === null ? '' : `, ${e.trades} trades`}${e.win_rate_pct === null ? '' : `, ${num(e.win_rate_pct, 0)}% won`}${e.average_net_pct === null ? '' : `, ${sg(e.average_net_pct)}% a trade after costs`}</p>${e.note ? `<p class="t pre">${esc(e.note)}</p>` : ''}</details>`).join('') : '<p class="t">None yet.</p>'}</div></div>`).join('');
  }
  function side() {
    const { open, closed } = trades(), W = mine().reduce((a, t) => a + t.alarms.length, 0), ended = mine().reduce((a, t) => a + t.record.trades, 0), made = mine().reduce((a, t) => a + t.balance - t.limits.start_balance, 0), sum = (v: { x: AiTrade }[]) => v.reduce((a, q) => a + (q.x.result_usd ?? 0), 0), money = (v: number) => `<span class="${ud(v)}">${usdSigned(v)}</span>`;
    $('#aiFt').innerHTML = ([['dec', 'Decisions'], ['pos', 'Positions', open.length], ['wait', 'Alarms', W], ['done', 'Closed', ended], ['idea', 'Strategies']] as [Tab, string, number?][]).map(([k, n, c]) => `<button role="tab" type="button" data-f="${k}" aria-selected="${st.tab === k}">${n}${c === undefined ? '' : `<span class="cnt">${c}</span>`}</button>`).join('');
    const pickWho = $<HTMLSelectElement>('#aiWho'); pickWho.hidden = all().length < 2; pickWho.innerHTML = `<option value="all">All AI traders</option>${all().map(t => `<option value="${esc(t.trader)}"${st.who === t.trader ? ' selected' : ''}>${esc(nice(t.trader))}</option>`).join('')}`;
    $('#aiFN').innerHTML = st.tab === 'dec' ? `<span class="seg sm" role="group" aria-label="Which decisions"><button type="button" data-h="show:trades" class="${st.show === 'trades' ? 'on' : ''}" aria-pressed="${st.show === 'trades'}">Trades</button><button type="button" data-h="show:all" class="${st.show === 'all' ? 'on' : ''}" aria-pressed="${st.show === 'all'}">With handoffs</button></span>` : st.tab === 'pos' ? `Running result ${money(sum(open))}` : st.tab === 'done' ? `Total ${money(made)}` : '';
    $('#tabAi .fbar').hidden = pickWho.hidden; const b = $('#aiFb'), y = b.scrollTop, a = document.activeElement, had = a instanceof HTMLElement && b.contains(a) ? a.dataset.d : '', open_ = [...b.querySelectorAll('details')].map(q => q.open); b.innerHTML = body(); if (drawnOf === st.tab + st.who) { b.scrollTop = y; b.querySelectorAll('details').forEach((q, i) => { q.open = !!open_[i] }) } else b.scrollTop = 0; drawnOf = st.tab + st.who; if (had) b.querySelector<HTMLElement>(`[data-d="${had}"]`)?.focus({ preventScroll: true });
  }
  function draw() {
    if (!st.on) return; head(); document.querySelectorAll<HTMLElement>('#tabAi [data-h]').forEach(q => { const [k, v] = q.dataset.h!.split(':'), on = String((st as any)[k]) === v; q.classList.toggle('on', on); q.setAttribute('aria-pressed', String(on)) });
    if (!S || !all().length) { $('#aiPx').innerHTML = $('#aiLb').innerHTML = $('#aiFt').innerHTML = $('#aiFN').innerHTML = ''; delete $('#aiLb').dataset.h; $('#aiEq').innerHTML = ''; $('#aiFb').innerHTML = refused ? none('The AI Trader could not open', esc(refused)) : S ? none('No AI trader yet', 'The engine runs, but no trader is set up in it.') : none('Loading…', ''); return }
    $('#aiPx').innerHTML = S.coins.map(c => `<div class="pc"><div class="pt">${logo(c.ticker, 18)}<b>${esc(coin(c.ticker))}</b><svg viewBox="0 0 64 26" preserveAspectRatio="none" aria-hidden="true"><polyline class="${ud(c.change ?? 0)}" points="${spark(c.trend)}"/></svg></div><div class="pv${px(c.price).length > 9 ? ' lo' : ''}">${px(c.price)}</div><div class="ps">${c.change === null ? 'No day yet' : `<b class="${ud(c.change)}">${sg(c.change, 1)}%</b> 24h`}</div></div>`).join(''); note(); board(); side(); chart();
  }
  function seen() { return st.on && document.visibilityState === 'visible' }
  async function poll(): Promise<void> {
    clearTimeout(timer); if (!seen() || asking) return; asking = true; const was = JSON.stringify(S && { ...S, now: 0, coins_at: 0 }), had = refused;
    try { S = await api.ai(); clock = S.now; refused = '' } catch (e) { refused = e instanceof Said || e instanceof Error ? e.message : 'No answer' } finally { asking = false }
    // nothing but the clock moved: the head alone, so that a text being read or selected stays as it is
    if (seen()) { if (had === refused && was === JSON.stringify(S && { ...S, now: 0, coins_at: 0 }) && drawnOf) { head(); if ([...kept.values()].some(k => k.words)) { board(); chart() } } else draw(); panel?.refresh() } timer = window.setTimeout(poll, AI_POLL_MS);
  }
  /** the engine is asked now, not at the next turn */
  const now_ = async () => { while (asking) await new Promise(ok => setTimeout(ok, 50)); await poll() };
  const find = (id: number) => all().flatMap(t => [...t.open, ...t.closed]).find(x => x.trade_id === id), open_ = (trader: string, focus: 'call' | 'all') => { panel = openPanel($('#modal'), api, () => all().find(t => t.trader === trader) ?? null, () => S!.now, now_, () => { panel = null; if (!box.contains(document.activeElement)) box.querySelector<HTMLElement>(`#aiLb [data-set="${CSS.escape(trader)}"]`)?.focus({ preventScroll: true }) }, focus) };
  async function pauseOne(t: AiOne, b: HTMLButtonElement) { b.disabled = true; try { await api.aiPause(t.trader, !t.paused); toast(t.paused ? `${nice(t.trader)} is called again.` : `${nice(t.trader)} is not called and opens nothing. Open trades keep their stop and target.`); await now_() } catch (e) { toast((e as Error).message) } finally { b.disabled = false } }
  box.addEventListener('click', e => { const q = (e.target as HTMLElement).closest<HTMLElement>('[data-call],[data-pz],[data-set],[data-x],[data-h],[data-f],[data-d],[data-w],[data-more]'); if (!q || !S) return; const d = q.dataset;
    if (d.call) open_(d.call, 'call'); else if (d.set) open_(d.set, 'all'); else if (d.pz) void pauseOne(all().find(t => t.trader === d.pz)!, q as HTMLButtonElement);
    else if (d.x) { const x = find(+d.x); if (!x) return; st.dec = 0; pick(shownTrade(x)); draw() }
    else if (d.h) { const [k, v] = d.h.split(':'); (st as any)[k] = k === 'span' || k === 'ctf' ? +v : v; draw() } else if (d.more !== undefined) { st.most += SHOWN; side() } else if (d.f) { st.most = SHOWN; st.tab = d.f as Tab; side(); $(`#aiFt [data-f=${st.tab}]`).focus({ preventScroll: true }) }
    // a decision opens with the chart of its coin; one about no coin leaves the card as it is
    else if (d.d) { st.dec = st.dec === +d.d ? 0 : +d.d; for (const t of all()) for (const x of t.decisions) if (x.decision_id === st.dec) { const s = shownDecision(x, t, S.now); if (s) pick(s) } draw() }
    else if (d.w) { st.who = st.who === d.w ? 'all' : d.w; st.dec = 0; pick(null); draw() } });
  box.addEventListener('keydown', e => { const q = e.target as HTMLElement; if ((e.key === 'Enter' || e.key === ' ') && q.matches('tr[data-w],tr[data-x]')) { e.preventDefault(); q.click() } });
  $<HTMLSelectElement>('#aiWho').onchange = e => { st.who = (e.target as HTMLSelectElement).value; st.dec = 0; pick(null); draw() };
  $('#aiPause').onclick = async () => { const b = $<HTMLButtonElement>('#aiPause'), to = !all().every(t => t.paused); b.disabled = true; try { for (const t of all()) if (t.paused !== to) { await api.aiPause(t.trader, to); t.paused = to } toast(to ? 'The AI is not called and opens nothing. Open trades keep their stop and target.' : 'The AI is called again.') } catch (x) { toast((x as Error).message) } finally { b.disabled = false; draw() } };
  document.addEventListener('visibilitychange', () => { if (!seen()) follow(''); void poll() });
  return { show(on: boolean) { if (on === st.on) return; st.on = on; if (on) { draw(); void poll() } else { clearTimeout(timer); follow('') } }, redraw: draw };
}
