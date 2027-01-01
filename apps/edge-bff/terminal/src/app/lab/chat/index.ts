/* The AI chat beside the chart (EXEC UD1034; the user 2026-12-29: "Next-nya adalah kita membangun fitur di terminal ... Fungsinya sama seperti screener pada mobile, tapi in this case, ticker", "possible kita pakai seperti yang saat ini ada di AI
   screen ... di embed aja ke bagian terminal", "Mulai tahap 1"): a fourth view of the right rail. The chat is the AI Screener's own page in a frame (ai_screener/, ?chart=1), so there is one reading of a question for both; this module gives it
   the chart in front (shared/chart-chat.ts ChatHost) and draws what its answers name. It adds no indicator and changes no timeframe and no ticker by itself. The alias '@edge-lab-chat' of the lab build only (vite.config.ts).

   The frame lives outside <body> (as the frames of the multi-chart grid do), over the panel's place: a build of the page on another ticker or timeframe replaces <body>, and the conversation goes on. */
import './chat.css';
import { CHAT_HOST, type ChatChart, type ChatHost, type Kept, type Shape } from '../../../../../shared/chart-chat';
import { allLogos, labelOf, logoVersion, onLogos, type Ctx } from '../../context';
import { gridHooks, inCell } from '../../gridHooks';
import { onDispose, onEveryDispose } from '../../life';
import { pickTicker } from '../../pick';
import { railHooks, type RailPlace } from '../../railHooks';
import { askLocked } from '../../locked';
import { bucketKey, isIntraday, tfText, type Timeframe } from '../../../data/timeframe';
import { contractOf, SECONDS, startOf } from '../../../data/derivatives';
import { longer } from './frames';
import { NONE, alike, wayOf, type Figure, type Two } from '../../../../../shared/alike';
import { MOST_MARKS, inOrder, type DayMark } from '../../../../../shared/day-marks';
import { typingIn } from '../../../ui/typing';
import { level, trend, turns, type Bars } from './geometry';
import { overlay, type Overlay } from './overlay';

const SCREENER_TF: Record<string, string> = { D:'daily', W:'weekly', M:'monthly' }, MON = 'Jan Feb Mar Apr May Jun Jul Aug Sep Oct Nov Dec'.split(' ');
const SV = (d: string) => `<svg class="rl-ic" viewBox="0 0 16 16" width="16" height="16" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${d}</svg>`;
const day = (key: string) => key.slice(0, 10), words = (key: string) => `${Number(key.slice(8, 10))} ${MON[Number(key.slice(5, 7)) - 1]}`, long = (key: string) => `${words(key)} ${key.slice(0, 4)}`;

/* ---- the chart in front ---- */
/** candles an indicator takes to begin that are not worth a word */
const BEFORE_LATE = 70;
let main: Ctx | null = null, place: RailPlace | null = null, frame: HTMLIFrameElement | null = null, shapes: readonly Shape[] = [], picked: { t: string; from: string; to: string } | null = null, lit: string | null = null; const hearers = new Set<() => void>(), over = new WeakMap<Ctx, Overlay>();
let drawnOn: Ctx | null = null; const front = (): Ctx | null => gridHooks.front?.() ?? main, tf = (c: Ctx) => String((c.M as { tf?: string }).tf || 'D') as Timeframe, tell = () => hearers.forEach(f => f());
/** the candle that holds a key of any timeframe: a day on weekly candles is its week's, a day on candles of an hour the last of that day, or the first (`first`: where something begins). A day without a candle of its own is the nearest one inside what it bounds */
function candleOf(c: Ctx, key: string, first = false): number {
  const own = c.idxByTime.get(key); if (own !== undefined) return own; const t = tf(c), d = day(key); if (!isIntraday(t) && t !== 'D') { const k = bucketKey(d, t); for (let i = c.N - 1; i >= 0; i--) if (bucketKey(day(c.dates[i]), t) === k) return i; return -1 }
  if (t === 'D') { const near = (i: number) => i >= 0 && i < c.N && Math.abs(Date.parse(day(c.dates[i])) - Date.parse(d)) <= 12 * 864e5 ? i : -1; if (first) return near(c.dates.findIndex(k => day(k) >= d)); let i = c.N - 1; while (i >= 0 && day(c.dates[i]) > d) i--; return near(i) }
  if (first && key.length <= 10) return c.dates.findIndex(k => day(k) === d); for (let i = c.N - 1; i >= 0; i--) if (key.length > 10 ? c.dates[i] <= key && day(c.dates[i]) === d : day(c.dates[i]) === d) return i; return -1;
}
const layerOf = (c: Ctx): Overlay => { let o = over.get(c); if (!o) over.set(c, o = overlay(c, (k, first) => candleOf(c, k, first), (id, pane) => seenOn(c).some(x => x.id === id && x.pane === pane), (id, pane) => lineOf(c, id, pane))); return o };
/** The height of an indicator's main line, candle by candle: of the series in its pane the one that draws that line, by what it says on its newest candles */
function lineOf(c: Ctx, id: string, pane: any): ((i: number) => number | null) | null {
  const x = seenOn(c).find(y => y.id === id && y.pane === pane), v = (x?.lines.find(l => l.role === 'center_line') ?? x?.lines[0])?.v; if (!v) return null; const at = (s: any, i: number) => { const z = (s.dataByIndex(i) as { value?: number } | null)?.value; return typeof z === 'number' ? z : null };
  let some = 0, best: { d: number; s: any } | null = null; const near = v.flatMap((y, i) => typeof y === 'number' && i >= v.length - 400 && some++ % 20 === 0 ? [i] : []); for (const s of pane.getSeries()) { const ds = near.map(i => at(s, i)).map((z, k) => z === null ? null : Math.abs(z - v[near[k]]!)).filter((d): d is number => d !== null), d = ds.length ? ds.reduce((a, b) => a + b, 0) / ds.length : Infinity; if (ds.length && (!best || d < best.d)) best = { d, s } }
  return best && (i => { const z = at(best!.s, i); return z === null ? null : best!.s.priceToCoordinate(z) as number | null });
}
const bars = (c: Ctx): Bars => ({ keys:c.dates, H:c.ohlc.map(k => k.high), L:c.ohlc.map(k => k.low), C:c.ohlc.map(k => k.close) }), at = (c: Ctx, i: number) => (isIntraday(tf(c)) ? `${words(c.dates[i])}, ${c.dates[i].slice(11, 16)}` : words(c.dates[i]));
/** the charts there are beside the one in front; the page's own only as it is built now */
const beside = (c: Ctx | null): Ctx[] => [...new Set([...(main ? [main] : []), ...(gridHooks.all?.() ?? [])])].filter(x => x !== c && (x === main || x.container.ownerDocument !== document) && x.container.isConnected);
const markedOn = (c: Ctx) => marksOf(c.SYMBOL).map(m => ({ ...m, date:dateOf(m.from) }));
/** What is on the charts now: the drawings of an answer and the days picked on the one in front, and on no other; the days marked with Alt+S on every chart of their ticker, whichever is in front and with the chat folded too: they are the person's own */
function paint(): void {
  const c = front(), others = beside(c); if (drawnOn && drawnOn !== c && !others.includes(drawnOn)) { over.get(drawnOn)?.off(); over.delete(drawnOn) } drawnOn = c;
  for (const x of others) { const ms = markedOn(x), had = over.get(x); if (ms.length) { const o = layerOf(x); if (had) { o.set([]); o.light(null); o.days(null) } o.marks(ms) } else if (had) { had.off(); over.delete(x) } }
  if (!c) return; const on = !!place?.shown(); layerOf(c).set(shapes); layerOf(c).light(lit); layerOf(c).days(on && picked && picked.t === c.SYMBOL ? picked : null); layerOf(c).marks(markedOn(c));
}

/* ---- the days: Alt+B is Broker activity's own (app/broker.ts); the chat hears what it picked ---- */
/** the drawings of a chart that are the person's own; those kept from the chat carry its tag */
const drawer = (c: Ctx): { manager: any; drop(ids: string[]): unknown } | null => (c.container.ownerDocument.defaultView as any)?.marketLabDrawings ?? null;
const ofKept = (g: string, f: (d: NonNullable<ReturnType<typeof drawer>>, ids: string[]) => void) => { const c = front(), d = c && drawer(c); if (d) f(d, d.manager.drawings().filter((x: any) => x.chat?.g === g).map((x: any) => x.id)) };
let mine = false; const heard = new WeakSet<Ctx>();
function hear(c: Ctx): void {
  if (heard.has(c)) return; heard.add(c); let was = '', soon = 0; const told = () => { soon = 0; const now = JSON.stringify(host.kept!()); if (front() === c && now !== was) { was = now; tell() } }; drawer(c)?.manager.on('change', () => { soon ||= requestAnimationFrame(told) }) /* one kept was moved away, or came back */; const select = c.selectRangeOnChart, doc = c.container.ownerDocument;
  c.selectRangeOnChart = (done, cancelled) => { const own = mine; mine = false; select((from, to, candles) => { if (own) { picked = { t:c.SYMBOL, ...(c.M.market && isIntraday(tf(c)) ? { from:candles[0].slice(0, 16), to:candles[1].slice(0, 16) } /* a coin trades through the day: its candles, not their days */ : { from:day(from), to:day(to) }) }; paint(); tell() } done(from, to, candles) }, cancelled) };
  doc.addEventListener('keydown', e => { if (e.altKey && !e.ctrlKey && !e.metaKey && e.code === 'KeyB' && !e.repeat && !coinOf(c)) { mine = true; setTimeout(() => { mine = false }) } }, true);
  c.container.addEventListener('pointermove', e => pointer.set(c, { x:e.clientX, y:e.clientY })); c.container.addEventListener('pointerleave', () => pointer.delete(c));
  doc.addEventListener('keydown', e => { if (!e.altKey || e.ctrlKey || e.metaKey || e.shiftKey || e.code !== 'KeyS' || e.repeat || typingIn(e.target) || front() !== c) return; e.preventDefault(); markDay(c) });
}

/* ---- the days marked with Alt+S (EXEC UD1164; the user 2027-01-01: "seperti fungsi ALT H ... yang mana meremark hanya 1 tanggal"): S1, S2 ... of each ticker, kept in this browser until they are taken off ---- */
const MARKS = 'aiscrn.marks', MOST_TICKERS = 60; let readAs: string | null = null, held: [string, DayMark[]][] = [];
function allMarks(): [string, DayMark[]][] {
  let raw: string | null = null; try { raw = localStorage.getItem(MARKS) } catch { /* storage off: they last as long as the page */ return held } if (raw === readAs) return held; readAs = raw; held = [];
  try { const at = /^\d{4}-\d\d-\d\d(T\d\d:\d\d)?$/, xs: unknown = JSON.parse(raw ?? '[]'); if (Array.isArray(xs)) held = xs.flatMap((x): [string, DayMark[]][] => Array.isArray(x) && typeof x[0] === 'string' && Array.isArray(x[1]) ? [[x[0], x[1].filter((m: any) => m && /^S\d{1,2}$/.test(m.n) && at.test(m.from) && at.test(m.to) && m.from <= m.to).map(({ n, from, to }: DayMark) => ({ n, from, to })).slice(0, MOST_MARKS)]] : []) } catch { /* written by something else */ } return held;
}
const marksOf = (t: string): DayMark[] => allMarks().find(x => x[0] === t)?.[1] ?? [];
function putMarks(t: string, xs: DayMark[]): void { held = [...allMarks().filter(x => x[0] !== t), ...(xs.length ? [[t, inOrder(xs)] as [string, DayMark[]]] : [])].slice(-MOST_TICKERS); try { localStorage.setItem(MARKS, readAs = JSON.stringify(held)) } catch { /* storage off */ } paint(); tell() }
addEventListener('storage', e => { if (e.key === MARKS) { paint(); tell() } }) /* marked in another tab */;
/** its date as the time axis says it: "10 Nov '26", a candle of a coin with its time */
const dateOf = (key: string) => key.length > 10 ? `${words(key)} ${key.slice(11, 16)}` : `${words(key)} '${key.slice(2, 4)}`;
/** where the pointer stands over each chart */
const pointer = new WeakMap<Ctx, { x: number; y: number }>();
/** the candle under the pointer, where nothing stands over the chart there; -1 for none */
function candleAt(c: Ctx): number { const p = pointer.get(c), el = p && c.container.ownerDocument.elementFromPoint(p.x, p.y); if (!p || !el || !c.container.contains(el)) return -1; const i = Math.round((c.chart.timeScale().coordinateToLogical(p.x - c.container.getBoundingClientRect().left - c.chart.priceScale('left').width()) as number | null) ?? NaN); return i >= 0 && i < c.N ? i : -1 }
/** a word over the chart that goes by itself */
function hint(c: Ctx, text: string): void { const wrap = c.container.parentElement, doc = c.container.ownerDocument; if (!wrap) return; wrap.querySelector('.rs-hint.said')?.remove(); const h = doc.createElement('div'); h.className = 'rs-hint said'; h.setAttribute('role', 'status'); h.textContent = text; wrap.append(h); setTimeout(() => h.remove(), 3500) }
/** Alt+S: the day of the candle under the pointer is marked at once, as Alt+H places its line; on a marked one the mark goes. A week's candle is its week, a candle of 5 minutes its whole day (what brokers did is told by the day), a coin's its own time.
    One press takes off one mark: that of the very candle, else of those whose line stands on it (a month holds several days) the one made last. One that is longer than a candle here is a band over others too, and a candle within it is marked by itself */
function markDay(c: Ctx): void {
  const coin = coinOf(c), M = c.M as any; if (!coin && !(M.mode === 'live' && !M.market && !M.fixedIncome && !M.index)) return; const i = candleAt(c); if (i < 0) return; const key = c.dates[i], m = coin && isIntraday(tf(c)) ? { from:key.slice(0, 16), to:key.slice(0, 16) } : { from:day(key), to:day(isIntraday(tf(c)) ? key : c.endDates?.[i] ?? key) };
  const xs = marksOf(c.SYMBOL), last = (ys: DayMark[]) => ys.reduce<DayMark | undefined>((a, y) => !a || Number(y.n.slice(1)) > Number(a.n.slice(1)) ? y : a, undefined), off = xs.find(x => x.from === m.from && x.to === m.to) ?? last(xs.filter(x => { const at = candleOf(c, x.from, true); return at === i && (x.to === x.from || candleOf(c, x.to) === i) })); if (off) return putMarks(c.SYMBOL, xs.filter(x => x !== off));
  if (xs.length >= MOST_MARKS) return hint(c, `${MOST_MARKS} days are marked. Take one off first: Alt+S on its line.`); const top = Math.max(0, ...xs.map(x => Number(x.n.slice(1)))), free = top < 99 ? top + 1 : Array.from({ length:99 }, (_, k) => k + 1).find(k => !xs.some(x => x.n === `S${k}`)) /* a name has two figures at most */; putMarks(c.SYMBOL, [...xs, { n:`S${free}`, ...m }]);
}

/* ---- the indicators shown on it, and the times that were like some of its candles (alike.ts) ---- */
interface Seen { /** the pane it stands in, where that is not the prices' */ pane?: unknown; id: string; params: Record<string, unknown>; title: string; seen: boolean; zone: string; unit: string; say(v: number): string; /** the indicator has words of its own for what it draws, and its unit alone does not say it: a share drawn from its middle (50) was told 50 too low (ERRORS M1965) */ own?: boolean; lines: { k: string; role: string; color: string; v: (number | null)[] }[] }
const seenOn = (c: Ctx): Seen[] => (c.container.ownerDocument.defaultView as any)?.marketLabIndicators?.figures?.() ?? [];
/** "RSI (14, close)" is "RSI 14", "Trade Flow · Net Ratio (1D)" "Net Ratio 1D": its name with the settings that are lengths */
const short = (title: string): string => { const m = /^(.*?)(?: \((.*)\))?$/.exec(title)!, name = m[1].split(' · '), ns = (m[2] ?? '').split(', ').filter(x => /^\d+(\.\d+)?[DWM]?$/.test(x)); return [name[0].length < 14 && name.length > 1 && !/^(Trade Flow|Top Brokers|Transaction Size|Share|Activity Spike)$/.test(name[0]) ? name.join(' ') : name.at(-1), ...ns].join(' ') };
/** the figure an indicator is compared by, its main line: a line on the prices by how far the price stands from it, one in rupiah of the price in percent of it, a running total by its way alone; none where it has no number to compare (a mark, a colour, one line for each broker) */
function figureOf(x: Seen, C: ArrayLike<number>): (Figure & { say(v: number): string }) | null {
  const l = x.lines.find(y => y.role === 'center_line') ?? x.lines[0]; if (!l || /^b\d+$/.test(l.k) || /^(quadrant|flag)$/.test(x.unit)) return null; const name = short(x.title), few = (u: string, d = 1) => (v: number) => `${v < 0 ? '−' : ''}${Math.abs(v).toFixed(Math.abs(v) >= 10 ? 0 : d).replace(/\.0$/, '')}${u}`, over = (f: (y: number, k: number) => number) => l.v.map((y, k) => typeof y === 'number' && C[k] ? f(y, k) : null);
  if (x.unit === 'price') return { name:`Price vs ${name}`, v:over((y, k) => (C[k] / y - 1) * 100), say:few('%') }; if (x.unit.startsWith('price_difference')) return { name, v:over((y, k) => y / C[k] * 100), say:few('%') }; if (/cumulative/.test(x.unit)) return { name, v:l.v, way:true, say:() => '' }; if (x.unit === 'raw_volume') return { name, v:l.v, own:'volume', say:few('×', 2) };
  return { name, v:l.v, say:x.own ? x.say : /^%$|^percent/.test(x.unit) ? few('%') : x.unit === 'x' ? few('×', 2) : /^(index_|oscillator|0-100|days|sd)/.test(x.unit) ? few('') : x.say };
}
const spanOf = (c: Ctx, d: { from: string; to: string } | null): [number, number] => { if (!d) return [Math.max(0, c.N - NONE), c.N - 1]; const t = tf(c), a = isIntraday(t) ? c.dates.findIndex(k => k.slice(0, d.from.length) >= d.from) : candleOf(c, d.from); return [a, candleOf(c, d.to)] };

/* ---- what the chat asks of it ---- */
/** whether a candle still runs: a feed that stands still leaves the newest one behind, and nothing of it is told as of now */
const runs = (began: string | undefined, t: Timeframe): boolean => !!began && (t === 'M' ? Date.UTC(+began.slice(0, 4), +began.slice(5, 7), 1) / 1000 : startOf(began.slice(0, 16)) + (SECONDS[t] ?? (t === 'W' ? 7 : 1) * 86400)) > Date.now() / 1000;
/** a coin, or another instrument of the asset door, as the chat is told of it */
const coinOf = (c: Ctx): ChatChart['coin'] => { const M = c.M as any, m = M.market; return M.mode === 'live' && m ? { name:m.unit || m.label, pair:m.label, contract:!!M.perpetual, spot:!!M.perpetual?.spot, clock:m.timezone || 'UTC', live:runs(c.dates[c.N - 1], tf(c)), ...(logoVersion(c.SYMBOL) ? { logo:logoVersion(c.SYMBOL) } : {}) } : undefined };
const chartNow = (): ChatChart | null => { const c = front(); if (!c) return null; const t = tf(c), M = c.M as any; return { t:c.SYMBOL, name:labelOf(c.SYMBOL), tf:SCREENER_TF[t] ?? t, tfName:SCREENER_TF[t] ? `1${t}` : tfText(t), to:day(c.endDates?.[c.N - 1] ?? c.dates[c.N - 1] ?? ''), chg:c.N > 1 ? (c.closes[c.N - 1] / c.closes[c.N - 2] - 1) * 100 : 0, idx:M.mode === 'live' && !M.market && !M.fixedIncome && !M.index, stamp:[c.N, c.dates[c.N - 1], c.closes[c.N - 1], c.volume.at(-1)?.value, M.perpetual && coinOf(c) && place?.shown() ? contractOf(c.SYMBOL, t).version : '' /* read for a chat that is seen: a chart alone asks nothing for it */].join(' '), ...(coinOf(c) ? { coin:coinOf(c) } : {}), ...(picked && picked.t === c.SYMBOL ? { days:{ from:picked.from, to:picked.to } } : {}), ...((ms => ms.length ? { marks:ms } : {})(marksOf(c.SYMBOL))) } };
const host: ChatHost = {
  chart:chartNow, go:route => { try { window.parent.postMessage({ type:'edge-nav', route }, location.origin) } catch { /* not in EDGE's frame */ } }, watch:fn => { hearers.add(fn) }, fold:() => place?.fold(), key:e => { const d = front()?.container.ownerDocument; if (e.key === 'Escape' && !d?.querySelector('.rs-layer')) return /* the chat's own: a menu of it that closes */; if (e.key !== 'Escape' && e.code !== 'KeyS' /* a day marked while a question is being typed: its field keeps the focus */ && document.activeElement === frame) { frame?.blur(); window.focus() } /* what it begins hears the keys that follow */ d?.dispatchEvent(new KeyboardEvent('keydown', { key:e.key, code:e.code, altKey:e.altKey, ctrlKey:e.ctrlKey, metaKey:e.metaKey, shiftKey:e.shiftKey, bubbles:true, cancelable:true })) },
  pick:() => { const c = front(); if (!c) return; const d = c.container.ownerDocument, ask = () => { mine = true; c.selectRangeOnChart(() => { /* heard above */ }) }; frame?.blur(); window.focus(); if (coinOf(c)) return ask() /* Alt+B there is Futures & Spot Loaders' own, which adds itself to the chart */; d.dispatchEvent(new KeyboardEvent('keydown', { key:'b', code:'KeyB', altKey:true, bubbles:true })); if (!d.querySelector('.rs-layer')) ask() /* Broker activity is not ready, or holds no broker data */ },
  unpick:() => { picked = null; paint(); tell() },
  unmark:n => { const c = front(); if (c) putMarks(c.SYMBOL, marksOf(c.SYMBOL).filter(m => m.n !== n)) }, hovers:() => { const c = front(); return !!c && candleAt(c) >= 0 },
  open:t => { const c = front(); if (!c || c.SYMBOL === t) return; const w = c.container.ownerDocument.defaultView as any; if (c === main) pickTicker(t, c.SYMBOL); else w?.__mcChart?.pick(t) },
  levels:xs => { const c = front(); if (!c) return []; const b = bars(c), ss = turns(b); return xs.map((x): Shape => { const l = level(b, x.v, x.tone === 'down', ss); return { id:x.id, kind:'level', v:x.v, tone:x.tone, label:x.label, note:l.touches > 1 ? `turned ${l.touches} times` : l.at < 0 ? '' : `${l.high ? 'peak' : 'bottom'} of ${at(c, l.at)}`, ...(l.lo !== undefined ? { lo:l.lo, hi:l.hi, at:c.dates[l.from!] } : {}) } }) },
  trend:() => { const c = front(); if (!c) return null; const x = trend(bars(c)); return x && { id:'trend', kind:'trend', tone:x.up ? 'up' : 'down', label:x.up ? 'Uptrend, now at' : 'Downtrend, now at', note:`${x.up ? 'bottoms' : 'peaks'} of ${at(c, x.a.i)} and ${at(c, x.b.i)}`, a:{ at:c.dates[x.a.i], v:x.a.v }, b:{ at:c.dates[x.b.i], v:x.b.v }, now:x.now } },
  marks:keys => keys.map((k, j): Shape => typeof k === 'string' ? { id:k, kind:'day', tone:'ink', label:'', note:'', at:k, n:j + 1 } : { id:k.from, kind:'day', tone:'ink', label:'', note:'', at:k.from, ...(k.to === k.from ? {} : { to:k.to }), n:j + 1 }),
  view:() => { const c = front(), r = c?.chart.timeScale().getVisibleLogicalRange(); if (!c || !r || !c.N) return null; const i = Math.min(c.N - 1, Math.max(0, Math.ceil(r.from))), j = Math.max(i, Math.min(c.N - 1, Math.floor(r.to))); return { from:c.dates[i], to:c.dates[j] } },
  shown:() => { const c = front(); return c ? seenOn(c).filter(x => x.seen).map(x => ({ id:x.id, params:x.params, name:short(x.title) })) : [] },
  others:() => { const c = front(); return (gridHooks.all?.() ?? []).filter(x => x !== c).map(x => ({ t:x.SYMBOL, shown:seenOn(x).filter(y => y.seen).map(y => ({ id:y.id, params:y.params })) })).filter(x => x.shown.length) },
  alike:(d, after, ids) => {
    const c = front(); if (!c) return null; const all = seenOn(c), on = all.filter(x => x.seen), some = ids?.length ? on.filter(x => ids.includes(x.id)) : [], use = some.length ? some : on, C = c.ohlc.map(k => k.close), read = use.flatMap(x => { const f = figureOf(x, C); return f ? [{ x, f }] : [] });
    const bare = read.length ? null : [{ name:'Price', v:C, own:'price' as const, say:(v: number) => `${v < 0 ? '−' : '+'}${Math.abs(v).toFixed(1)}%` }, { name:'Volume', v:c.volume.map((v: any) => v.none ? null : v.value ?? null) as (number | null)[], own:'volume' as const, say:(v: number) => `${v.toFixed(1)}×` }], figs = bare ?? read.map(r => r.f), last = (v: ArrayLike<number | null>) => { let i = c.N - 1; while (i > 0 && typeof v[i] !== 'number') i--; return i }, [a, z] = d ? spanOf(c, d) : (z => [Math.max(0, z - NONE + 1), z])(Math.min(...figs.map(f => last(f.v)))) /* nothing picked: the newest candles on which every one of them has a figure, for broker data ends days before the prices (ERRORS M1753) */, r = alike(figs, a, z, c.N); if (!r) return null;
    const told = (xs: readonly Two[]) => xs.map(([v, w], k) => ({ v:figs[k].say(v), w:wayOf(w, r.sd[k][1]) })), key = (i: number) => c.dates[i], one = (p: { from: number; to: number; figs: Two[] }) => ({ from:key(p.from), to:key(p.to), chg:p.from ? (C[p.to] / C[p.from - 1] - 1) * 100 : 0, later:p.to + after < c.N ? (C[p.to + after] / C[p.to] - 1) * 100 : null, figs:told(p.figs) });
    return { from:key(a), to:key(z), n:z - a + 1, by:figs.map((f, k) => ({ id:read[k]?.x.id ?? f.name, name:f.name, color:(read[k] && (read[k].x.lines.find(y => y.role === 'center_line') ?? read[k].x.lines[0]).color) || '#171717' })), figs:told(r.figs), hidden:all.filter(x => !x.seen).map(x => short(x.title)), bare:use.filter(x => !read.some(y => y.x === x)).map(x => short(x.title)),
      near:r.near.map(one), next:r.next && { ...one(r.next), at:figs[r.next.at[0]].name, went:r.next.at[1] === 1 }, since:key(r.since), until:key(r.until), late:r.since > BEFORE_LATE ? figs[r.late].name : null, after, times:!!c.M.market && isIntraday(tf(c)) } },
  show:xs => { shapes = xs; lit = null; paint() },
  keep:(xs, as) => {
    const c = front(), dm = c && drawer(c)?.manager; if (!c || !dm) return false; if ((c.M as any).locks?.feature?.('terminal.drawings')) { askLocked({ kind:'feature', id:'terminal.drawings', name:'Chart drawings' }); return false }
    const ink = { up:'#087f5b', down:'#d62839', ink:'#171717' }, end = c.dates[c.N - 1], stood: { x: number; y: number }[] = [], spot = layerOf(c).spot, point = (key: string, price: number) => ({ time:toTime(c, key), price }), tag = as && { chat:{ ...as, day:new Date(Date.now() + 7 * 36e5).toISOString().slice(0, 10) } }, put = (d: object) => dm.add({ ...d, ...tag });
    for (const s of xs) { if (s.kind === 'point') continue /* its band is what is kept: a drawing stands on the prices */; const color = ink[s.tone], text = { color, textColor:color, fontSize:12, bold:true };
      if (s.kind === 'level' && s.lo !== undefined && s.hi !== undefined) put({ kind:'rectangle', points:[point(s.at ?? end, s.hi), point(end, s.lo)], style:{ ...text, width:1, lineStyle:0, fillBackground:true, backgroundColor:color, transparency:85, extendRight:true, text:`${s.label} ${c.priceText(s.lo)} – ${c.priceText(s.hi)}`, horzLabelsAlign:'left', vertLabelsAlign:'top' }, text:`${s.label} ${c.priceText(s.lo)} – ${c.priceText(s.hi)}` });
      else if (s.kind === 'level' && s.from) put({ kind:'horizontal-ray', points:[point(s.from, s.v)], style:{ ...text, width:1, lineStyle:0, text:s.label, horzLabelsAlign:'right', vertLabelsAlign:'bottom' }, text:s.label });
      else if (s.kind === 'level') put({ kind:'horizontal-line', points:[point(end, s.v)], style:{ ...text, width:1, lineStyle:0, text:[s.label, s.note].filter(Boolean).join(' · '), horzLabelsAlign:spot(s.id)?.right ? 'right' : 'left', vertLabelsAlign:(spot(s.id)?.over ?? s.tone === 'down') ? 'bottom' : 'top' } });
      else if (s.kind === 'trend') put({ kind:'ray', points:[point(s.a.at, s.a.v), point(s.b.at, s.b.v)], style:{ color, width:2, lineStyle:0 } });
      else if (s.kind === 'box') { const i = candleOf(c, s.from, true), j = Math.max(candleOf(c, s.to), i + 1) /* one that ended on its first day is a candle wide */, a1 = j < c.N ? i : i - 1; if (i < 1) continue; const over = (a: number, z: number, ink0: string, deep: boolean, said = '') => put({ kind:'rectangle', points:[point(c.dates[a1], Math.max(a, z)), point(c.dates[Math.min(j, c.N - 1)], Math.min(a, z))], style:{ ...text, color:ink0, textColor:color, width:1, lineStyle:0, fillBackground:true, backgroundColor:ink0, transparency:deep ? 80 : 92, text:said, horzLabelsAlign:'center', vertLabelsAlign:s.tone === 'up' ? 'bottom' /* the text stands over the box */ : 'top' }, text:said }), said = `${s.n}  ${s.label}`, b = layerOf(c).card(s.id), at1 = b && c.chart.timeScale().coordinateToLogical(b.x) as number | null, v = b && c.candle.coordinateToPrice(b.y + b.h / 2) as number | null, own = b && at1 !== null && v !== null, goal = s.goal !== undefined && s.stop !== undefined ? s.sold >= s.goal * .999999 ? s.goal : s.sold <= s.stop * 1.000001 ? s.stop : s.sold : s.sold;
        // its words where they stood, clear of the candles; of a target and a stop the side it ended on alone, or a test would leave three drawings for each case
        over(s.buy, goal!, color, true, own ? '' : said); if (own) put({ kind:'text', text:said, points:[point(c.dates[Math.max(0, Math.min(c.N - 1, Math.round(at1!)))], v!)], style:{ ...text, text:said } }) }
      else if (s.kind === 'band') { const ks = c.ohlc.slice(Math.max(0, candleOf(c, s.from, true)), candleOf(c, s.to) + 1); if (ks.length) put({ kind:'rectangle', points:[point(s.from, Math.max(...ks.map(k => k.high))), point(s.to, Math.min(...ks.map(k => k.low)))], style:{ ...text, width:1, lineStyle:0, fillBackground:true, backgroundColor:color, transparency:90, text:s.label, horzLabelsAlign:'center', vertLabelsAlign:s.tone === 'up' ? 'bottom' : 'top' }, text:s.label }) }
      else if (s.kind === 'note') { /* its card as it stood, a balloon that points at the day; one without room for a card, an arrow with its words */
        const i = candleOf(c, s.at), k = c.ohlc[i]; if (!k) continue; const b = layerOf(c).card(s.id), up = s.tone === 'up', said = [s.label, s.note].filter(Boolean).join('\n'), at1 = b && c.chart.timeScale().coordinateToLogical(b.x + b.w / 2) as number | null, v = b && c.candle.coordinateToPrice(b.y + b.h / 2) as number | null;
        if (b && at1 !== null && v !== null) put({ kind:'callout', text:said, points:[point(c.dates[i], up ? k.high : k.low), point(c.dates[Math.max(0, Math.min(c.N - 1, Math.round(at1)))], v)], style:{ ...text, bold:false, width:1, text:said, fillBackground:true, backgroundColor:'#ffffff', transparency:0 } }); else put({ kind:up ? 'arrow-mark-down' : 'arrow-mark-up', text:layerOf(c).told(s.id) ? s.label.split(' ').pop()! : '', points:[point(c.dates[i], up ? k.high : k.low)], style:{ ...text, width:1, lineStyle:0 } }) }
      else if (s.kind === 'span' || s.kind === 'day' && s.to) { const from = s.kind === 'span' ? s.from : s.at, i = candleOf(c, from, true), j = candleOf(c, s.to!), ks = c.ohlc.slice(i, j + 1); if (i >= 0 && ks.length) put({ kind:'rectangle', points:[point(from, Math.max(...ks.map(k => k.high))), point(s.to!, Math.min(...ks.map(k => k.low)))], style:{ ...text, color:s.tone === 'ink' ? '#0070f3' : color, textColor:s.tone === 'ink' ? '#0070f3' : color, width:1, lineStyle:0, fillBackground:true, backgroundColor:s.tone === 'ink' ? '#0070f3' : color, transparency:90, text:String(s.n), horzLabelsAlign:'center', vertLabelsAlign:'top' }, text:String(s.n) }) }
      else { /* an arrow on its candle with its number, true at every zoom; of two days side by side the later stands over the other, at the scale of now */
        const i = candleOf(c, s.at), k = c.ohlc[i], x = i < 0 ? null : c.chart.timeScale().logicalToCoordinate(i as any) as number | null, y = k ? c.candle.priceToCoordinate(k.high) as number | null : null; if (!k) continue; let tip = y === null ? null : y - 2; if (tip !== null && x !== null) { for (const p of stood) if (Math.abs(p.x - x) < 18 && Math.abs(p.y - tip) < 34) tip = p.y - 34; if (tip >= 70) stood.push({ x, y:tip }) }
        const top = tip !== null && tip < 70;                // no room over it: under its candle, pointing up
        put({ kind:top ? 'arrow-mark-up' : 'arrow-mark-down', text:String(s.n), points:[point(c.dates[i], top ? k.low : (tip === null ? null : c.candle.coordinateToPrice(tip) as number | null) ?? k.high)], style:{ color:s.tone === 'ink' ? '#0070f3' : color, textColor:s.tone === 'ink' ? '#0070f3' : color, fontSize:12, bold:true, width:1, lineStyle:0 } }) } }
    return true },
  kept:() => { const c = front(), by = new Map<string, Kept>(); if (c) for (const d of drawer(c)?.manager.drawings() ?? []) { const t = d.chat; if (!t?.g) continue; const x = by.get(t.g); if (x) x.hidden &&= !!d.hidden; else by.set(t.g, { g:t.g, name:t.name, much:t.much, day:t.day, hidden:!!d.hidden }) } return [...by.values()].reverse() },
  veil:(g, hidden) => ofKept(g, (d, ids) => ids.forEach(id => d.manager.setHidden(id, hidden))),
  drop:g => ofKept(g, (d, ids) => d.drop(ids)),
  opened:() => times,
  light:(id, go) => { lit = id; const c = front(); if (!c) return; layerOf(c).light(id); const s = go ? shapes.find(x => x.id === id) : null; if (!s || s.kind === 'level' || s.kind === 'trend') return; const i = candleOf(c, s.kind === 'day' || s.kind === 'note' || s.kind === 'point' ? s.at : s.from), ts = c.chart.timeScale(), r = ts.getVisibleLogicalRange(); if (i < 0 || !r || i > r.from + 2 && i < r.to - 2) return; const n = r.to - r.from; ts.setVisibleLogicalRange({ from:i - n / 2, to:i + n / 2 }) },
  logos:allLogos, price:v => front()?.priceText(v) ?? String(v),
  now:() => { const m = (front()?.M as any)?.market; return new Date(Date.now() + (m ? m.utcOffsetSeconds ?? 0 : 7 * 3600) * 1000).toISOString().slice(0, 16) },
  data:async want => {
    const c = front(); if (!c) return null; if (coinOf(c)) return ofCoin(c, want); if (want && (DATA_TF[want] ?? want) !== tf(c)) return ofOther(c, DATA_TF[want] ?? want as Timeframe); const M = c.M as any, w = c.container.ownerDocument.defaultView as any, col = (f: (k: any) => number) => c.ohlc.map(f), daily = tf(c) === 'D'; if (daily && !c.brokerFailed && c.M.mode === 'live') for (let n = 0; n < 75 && !w.__flowAll && !c.brokerFailed; n++) await new Promise(r => setTimeout(r, 200)) /* the whole broker history comes after the recent years */;
    const [trade, ihsg] = daily ? await Promise.all([M.loadTradeFlow ? M.loadTradeFlow().catch(() => null) : null, M.loadIhsg ? M.loadIhsg().catch(() => null) : null]) : [null, null], x = (ihsg as { time: string; value: number }[] | null)?.map(p => p.value);
    return { dates:c.dates, o:col(k => k.open), h:col(k => k.high), l:col(k => k.low), c:col(k => k.close), v:c.volume.map((v: any) => v.none ? null : v.value ?? null), ...(daily && c.flowRows ? { rows:c.flowRows } : {}), ...(trade?.length ? { trade } : {}), ...(x?.length ? { index:{ dates:(ihsg as any[]).map(p => p.time), o:x, h:x, l:x, c:x, v:x.map(() => null) } } : {}) } },
};
/** A coin's candles as they stand, or longer ones put together from them, and its contract on them: what the chart has loaded, or loads for its own indicators, and no more (the user 2026-12-30: "pakai saja yang uda ada di DB kita"). Nothing is waited
    for beyond the first reading of the contract's file, and the newest live figures, which come in a tenth of a second and are asked for as the question goes out; without them it is answered from what is there */
const DATA_TF: Record<string, Timeframe> = { daily:'D', weekly:'W', monthly:'M' }, FIRST_MS = 6000, FRESH_MS = 1500;
/** A stock's candles of another length than the chart's (EXEC UD1141): days, weeks and months of the daily sessions the page holds for every chart, shorter ones of the ticker's own file, read when a question names them. Prices alone: what brokers did is of whole days */
async function ofOther(c: Ctx, to: Timeframe) {
  const M = c.M as any, of = (xs: readonly { d: string; o: number; h: number; l: number; c: number; v: number | null }[]) => ({ dates:xs.map(x => x.d), o:xs.map(x => x.o), h:xs.map(x => x.h), l:xs.map(x => x.l), c:xs.map(x => x.c), v:xs.map(x => x.v ?? null) });
  if (isIntraday(to)) { const xs = M.loadBars && (M.timeframes ?? []).includes(to) ? await M.loadBars(to).catch(() => null) : null; return xs?.length ? of(xs) : null }
  const D = M.dailyClose as { d: string[]; o: number[]; h: number[]; l: number[]; c: number[] } | undefined, rows = M.intraday?.daily ?? M.live?.daily, days = rows ? of(rows) : D ? { dates:D.d, o:D.o, h:D.h, l:D.l, c:D.c, v:D.d.map(() => null) } : null; return !days?.dates.length ? null : to === 'D' ? days : longer(days, 'D', to);
}
async function ofCoin(c: Ctx, want?: string) {
  const own = tf(c), to = want ? DATA_TF[want] ?? want as Timeframe : own, v = c.volume.map((x: any) => x.none ? null : x.value ?? null) as (number | null)[], raw = { dates:c.dates, o:c.ohlc.map(k => k.open), h:c.ohlc.map(k => k.high), l:c.ohlc.map(k => k.low), c:c.ohlc.map(k => k.close), v };
  const x = to === own ? raw : longer(raw, own, to); if (!x || !x.dates.length) return null; const M = c.M as any;
  let contract = null; if (M.perpetual) { const k = contractOf(c.SYMBOL, to); if (k.state === 'loading') await Promise.race([k.first, new Promise(r => setTimeout(r, FIRST_MS))]); else if (k.state === 'ready') await Promise.race([k.fresh(), new Promise(r => setTimeout(r, FRESH_MS))]); if (k.state === 'ready') contract = k.on(x.dates) as unknown as Record<string, unknown> }
  return { ...x, contract, running:runs(x.dates[x.dates.length - 1], to) };
}
/** the contract's file begins to load with the chat, so that it is there before the first question is read */
const ready = () => { const c = front(); if (c && place?.shown() && (c.M as any).perpetual && coinOf(c)) contractOf(c.SYMBOL, tf(c)) };
/** a candle's key as the drawings store a time (data/chartTime.ts) */
const toTime = (c: Ctx, key: string) => { const i = candleOf(c, key), k = i < 0 ? key : c.dates[i]; return k.length > 10 ? Date.parse(`${k}:00Z`) / 1000 : k };

/* ---- the frame over the panel's place ---- */
let moving = 0, /** the panel stood open, and how many times it was opened: a build of the page on another ticker is none of them */ stood = false, times = 0;
function fit(): void {
  if (!frame || !place) return /* between two builds it stands as it stood */; const r = place.shown() ? place.body.getBoundingClientRect() : null, on = !!r && r.width > 40 && r.height > 40; frame.classList.toggle('on', on); if (!on) return;
  const z = parseInt(getComputedStyle(document.getElementById('brokerPanel')!).zIndex) || 0; frame.style.cssText = `left:${r!.left}px;top:${r!.top}px;width:${r!.width}px;height:${r!.height}px;z-index:${z + 1}`;
}
onEveryDispose(() => { place = null });
/** while a panel opens or folds its place moves for a moment */
const follow = () => { cancelAnimationFrame(moving); const until = performance.now() + 450, go = () => { fit(); if (performance.now() < until) moving = requestAnimationFrame(go) }; go() };
function open(): void {
  if (frame) return; frame = document.createElement('iframe'); frame.className = 'chat-frame'; frame.title = 'AI chat'; (window as any)[CHAT_HOST] = host; frame.src = '/ai_screener-app/?chart=1'; document.documentElement.append(frame);
}
const inFrame = (what: string) => (frame?.contentDocument?.querySelector(`[data-a="${what}"]`) as HTMLElement | null)?.click();

gridHooks.onCharts = () => paint();
gridHooks.onFront = () => { const c = front(); if (c) hear(c); paint(); tell(); head(); ready() };
function head(): void { const x = chartNow(); if (place && x) place.sub.textContent = [x.coin?.pair ?? x.name, x.tfName, x.coin?.live ? 'Live' : `data to ${long(x.to)}`].join(' · ') }

railHooks.more.push({ key:'chat', title:'AI chat', icon:'<path d="M12.5 7H9a3 3 0 0 0-3 3v6a3 3 0 0 0 3 3h.5v3l3.5-3H19a3 3 0 0 0 3-3v-1.5"/><path d="M19.5 5.5l1 2.5 2.5 1-2.5 1-1 2.5-1-2.5-2.5-1 2.5-1z"/>',
  mount(at, ctx) {
    if (inCell()) return; main = ctx; place = at; if (picked && picked.t !== ctx.SYMBOL && front() === ctx) picked = null;
    at.acts.innerHTML = `<button type="button" class="icon-btn rl-act" data-c="hist" title="History" aria-label="History">${SV('<path d="M2.5 8a5.5 5.5 0 1 0 1.7-4M2.5 2.5V5H5M8 5v3l2 1.3"/>')}</button><button type="button" class="icon-btn rl-act" data-c="new" title="New chat" aria-label="New chat">${SV('<path d="M8 3v10M3 8h10"/>')}</button>`;
    at.acts.addEventListener('click', e => { const b = (e.target as Element).closest<HTMLElement>('[data-c]'); if (b) inFrame(b.dataset.c!) });
    head(); const seen = () => { const on = at.shown(); if (on && !stood) { times++; tell() } stood = on; if (on) { open(); ready() } follow(); paint() }; new ResizeObserver(fit).observe(at.body); addEventListener('resize', follow); ctx.displayHooks.push(() => paint());
    onDispose(() => { if (drawnOn === ctx) drawnOn = null; over.delete(ctx) }); ((ctx.Ind as { saved?: (() => void)[] }).saved ||= []).push(() => { if (at.shown()) tell() }) /* another setting of an indicator: an answer marked with the old one says so */; queueMicrotask(() => { hear(ctx) /* once every part of the build has begun */; seen(); tell() }); onLogos(tell); return seen;
  } });
