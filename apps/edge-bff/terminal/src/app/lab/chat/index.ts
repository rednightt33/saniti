/* The AI chat beside the chart (EXEC UD1034; the user 2026-12-29: "Next-nya adalah kita membangun fitur di terminal ... Fungsinya sama seperti screener pada mobile, tapi in this case, ticker", "possible kita pakai seperti yang saat ini ada di AI
   screen ... di embed aja ke bagian terminal", "Mulai tahap 1"): a fourth view of the right rail. The chat is the AI Screener's own page in a frame (ai_screener/, ?chart=1), so there is one reading of a question for both; this module gives it
   the chart in front (shared/chart-chat.ts ChatHost) and draws what its answers name. It adds no indicator and changes no timeframe and no ticker by itself. The alias '@edge-lab-chat' of the lab build only (vite.config.ts).

   The frame lives outside <body> (as the frames of the multi-chart grid do), over the panel's place: a build of the page on another ticker or timeframe replaces <body>, and the conversation goes on. */
import './chat.css';
import { CHAT_HOST, type ChatChart, type ChatHost, type Shape } from '../../../../../shared/chart-chat';
import { labelOf, type Ctx } from '../../context';
import { gridHooks, inCell } from '../../gridHooks';
import { onDispose, onEveryDispose } from '../../life';
import { pickTicker } from '../../pick';
import { railHooks, type RailPlace } from '../../railHooks';
import { askLocked } from '../../locked';
import { bucketKey, isIntraday, tfText, type Timeframe } from '../../../data/timeframe';
import { level, trend, turns, type Bars } from './geometry';
import { overlay, type Overlay } from './overlay';

const SCREENER_TF: Record<string, string> = { D:'daily', W:'weekly', M:'monthly' }, MON = 'Jan Feb Mar Apr May Jun Jul Aug Sep Oct Nov Dec'.split(' ');
const SV = (d: string) => `<svg class="rl-ic" viewBox="0 0 16 16" width="16" height="16" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${d}</svg>`;
const day = (key: string) => key.slice(0, 10), words = (key: string) => `${Number(key.slice(8, 10))} ${MON[Number(key.slice(5, 7)) - 1]}`, long = (key: string) => `${words(key)} ${key.slice(0, 4)}`;

/* ---- the chart in front ---- */
let main: Ctx | null = null, place: RailPlace | null = null, frame: HTMLIFrameElement | null = null, shapes: readonly Shape[] = [], picked: { t: string; from: string; to: string } | null = null, lit: string | null = null; const hearers = new Set<() => void>(), over = new WeakMap<Ctx, Overlay>();
let drawnOn: Ctx | null = null; const front = (): Ctx | null => gridHooks.front?.() ?? main, tf = (c: Ctx) => String((c.M as { tf?: string }).tf || 'D') as Timeframe, tell = () => hearers.forEach(f => f());
/** the candle that holds a key of any timeframe: a day on weekly candles is its week's, a day on candles of an hour the last of that day */
function candleOf(c: Ctx, key: string): number {
  const own = c.idxByTime.get(key); if (own !== undefined) return own; const t = tf(c), d = day(key); if (!isIntraday(t) && t !== 'D') { const k = bucketKey(d, t); for (let i = c.N - 1; i >= 0; i--) if (bucketKey(day(c.dates[i]), t) === k) return i; return -1 }
  if (t === 'D') return c.idxByTime.get(d) ?? -1; for (let i = c.N - 1; i >= 0; i--) if (key.length > 10 ? c.dates[i] <= key && day(c.dates[i]) === d : day(c.dates[i]) === d) return i; return -1;
}
const layerOf = (c: Ctx): Overlay => { let o = over.get(c); if (!o) over.set(c, o = overlay(c, k => candleOf(c, k))); return o };
const bars = (c: Ctx): Bars => ({ keys:c.dates, H:c.ohlc.map(k => k.high), L:c.ohlc.map(k => k.low), C:c.ohlc.map(k => k.close) }), at = (c: Ctx, i: number) => (isIntraday(tf(c)) ? `${words(c.dates[i])}, ${c.dates[i].slice(11, 16)}` : words(c.dates[i]));
/** what is on the chart now: on the one in front, and on no other */
function paint(): void {
  const c = front(); if (drawnOn && drawnOn !== c) { over.get(drawnOn)?.off(); over.delete(drawnOn) } drawnOn = c; if (!c) return; const on = !!place?.shown(); layerOf(c).set(shapes); layerOf(c).light(lit); layerOf(c).days(on && picked && picked.t === c.SYMBOL ? picked : null);
}

/* ---- the days: Alt+B is Broker activity's own (app/broker.ts); the chat hears what it picked ---- */
let mine = false; const heard = new WeakSet<Ctx>();
function hear(c: Ctx): void {
  if (heard.has(c)) return; heard.add(c); const select = c.selectRangeOnChart, doc = c.container.ownerDocument;
  c.selectRangeOnChart = (done, cancelled) => { const own = mine; mine = false; select((from, to, candles) => { if (own) { picked = { t:c.SYMBOL, from:day(from), to:day(to) }; paint(); tell() } done(from, to, candles) }, cancelled) };
  doc.addEventListener('keydown', e => { if (e.altKey && !e.ctrlKey && !e.metaKey && e.code === 'KeyB' && !e.repeat) { mine = true; setTimeout(() => { mine = false }) } }, true);
}

/* ---- what the chat asks of it ---- */
const chartNow = (): ChatChart | null => { const c = front(); if (!c) return null; const t = tf(c), M = c.M as any; return { t:c.SYMBOL, name:labelOf(c.SYMBOL), tf:SCREENER_TF[t] ?? t, tfName:SCREENER_TF[t] ? `1${t}` : tfText(t), to:day(c.endDates?.[c.N - 1] ?? c.dates[c.N - 1] ?? ''), chg:c.N > 1 ? (c.closes[c.N - 1] / c.closes[c.N - 2] - 1) * 100 : 0, idx:M.mode === 'live' && !M.market && !M.fixedIncome && !M.index, ...(picked && picked.t === c.SYMBOL ? { days:{ from:picked.from, to:picked.to } } : {}) } };
const host: ChatHost = {
  chart:chartNow, go:route => { try { window.parent.postMessage({ type:'edge-nav', route }, location.origin) } catch { /* not in EDGE's frame */ } }, watch:fn => { hearers.add(fn) }, fold:() => place?.fold(), key:e => { const d = front()?.container.ownerDocument; if (e.key === 'Escape' && !d?.querySelector('.rs-layer')) return /* the chat's own: a menu of it that closes */; if (e.key !== 'Escape' && document.activeElement === frame) { frame?.blur(); window.focus() } /* what it begins hears the keys that follow */ d?.dispatchEvent(new KeyboardEvent('keydown', { key:e.key, code:e.code, altKey:e.altKey, ctrlKey:e.ctrlKey, metaKey:e.metaKey, shiftKey:e.shiftKey, bubbles:true, cancelable:true })) },
  pick:() => { const c = front(); if (!c) return; const d = c.container.ownerDocument, ask = () => { mine = true; c.selectRangeOnChart(() => { /* heard above */ }) }; frame?.blur(); window.focus(); d.dispatchEvent(new KeyboardEvent('keydown', { key:'b', code:'KeyB', altKey:true, bubbles:true })); if (!d.querySelector('.rs-layer')) ask() /* Broker activity is not ready, or holds no broker data */ },
  unpick:() => { picked = null; paint(); tell() },
  open:t => { const c = front(); if (!c || c.SYMBOL === t) return; const w = c.container.ownerDocument.defaultView as any; if (c === main) pickTicker(t, c.SYMBOL); else w?.__mcChart?.pick(t) },
  levels:xs => { const c = front(); if (!c) return []; const b = bars(c), ss = turns(b); return xs.map((x): Shape => { const l = level(b, x.v, x.tone === 'down', ss); return { id:x.id, kind:'level', v:x.v, tone:x.tone, label:x.label, note:l.touches > 1 ? `turned ${l.touches} times` : l.at < 0 ? '' : `${l.high ? 'peak' : 'bottom'} of ${at(c, l.at)}`, ...(l.lo !== undefined ? { lo:l.lo, hi:l.hi, at:c.dates[l.from!] } : {}) } }) },
  trend:() => { const c = front(); if (!c) return null; const x = trend(bars(c)); return x && { id:'trend', kind:'trend', tone:x.up ? 'up' : 'down', label:x.up ? 'Uptrend, now at' : 'Downtrend, now at', note:`${x.up ? 'bottoms' : 'peaks'} of ${at(c, x.a.i)} and ${at(c, x.b.i)}`, a:{ at:c.dates[x.a.i], v:x.a.v }, b:{ at:c.dates[x.b.i], v:x.b.v }, now:x.now } },
  marks:keys => keys.map((k, j): Shape => ({ id:k, kind:'day', tone:'ink', label:'', note:'', at:k, n:j + 1 })),
  show:xs => { shapes = xs; lit = null; paint() },
  keep:xs => {
    const c = front(), w = c?.container.ownerDocument.defaultView as any, dm = w?.marketLabDrawings?.manager; if (!c || !dm) return false; if ((c.M as any).locks?.feature?.('terminal.drawings')) { askLocked({ kind:'feature', id:'terminal.drawings', name:'Chart drawings' }); return false }
    const ink = { up:'#087f5b', down:'#d62839', ink:'#171717' }, end = c.dates[c.N - 1], stood: { x: number; y: number }[] = [], spot = layerOf(c).spot, point = (key: string, price: number) => ({ time:toTime(c, key), price });
    for (const s of xs) { const color = ink[s.tone], text = { color, textColor:color, fontSize:12, bold:true };
      if (s.kind === 'level' && s.lo !== undefined && s.hi !== undefined) dm.add({ kind:'rectangle', points:[point(s.at ?? end, s.hi), point(end, s.lo)], style:{ ...text, width:1, lineStyle:0, fillBackground:true, backgroundColor:color, transparency:85, extendRight:true, text:`${s.label} ${c.priceText(s.lo)} – ${c.priceText(s.hi)}`, horzLabelsAlign:'left', vertLabelsAlign:'top' }, text:`${s.label} ${c.priceText(s.lo)} – ${c.priceText(s.hi)}` });
      else if (s.kind === 'level') dm.add({ kind:'horizontal-line', points:[point(end, s.v)], style:{ ...text, width:1, lineStyle:0, text:[s.label, s.note].filter(Boolean).join(' · '), horzLabelsAlign:spot(s.id)?.right ? 'right' : 'left', vertLabelsAlign:(spot(s.id)?.over ?? s.tone === 'down') ? 'bottom' : 'top' } });
      else if (s.kind === 'trend') dm.add({ kind:'ray', points:[point(s.a.at, s.a.v), point(s.b.at, s.b.v)], style:{ color, width:2, lineStyle:0 } });
      else { /* an arrow on its candle with its number, true at every zoom; of two days side by side the later stands over the other, at the scale of now */
        const i = candleOf(c, s.at), k = c.ohlc[i], x = i < 0 ? null : c.chart.timeScale().logicalToCoordinate(i as any) as number | null, y = k ? c.candle.priceToCoordinate(k.high) as number | null : null; if (!k) continue; let tip = y === null ? null : y - 2; if (tip !== null && x !== null) { for (const p of stood) if (Math.abs(p.x - x) < 18 && Math.abs(p.y - tip) < 34) tip = p.y - 34; if (tip >= 70) stood.push({ x, y:tip }) }
        const top = tip !== null && tip < 70;                // no room over it: under its candle, pointing up
        dm.add({ kind:top ? 'arrow-mark-up' : 'arrow-mark-down', text:String(s.n), points:[point(c.dates[i], top ? k.low : (tip === null ? null : c.candle.coordinateToPrice(tip) as number | null) ?? k.high)], style:{ color:'#0070f3', textColor:'#0070f3', fontSize:12, bold:true, width:1, lineStyle:0 } }) } }
    return true },
  light:(id, go) => { lit = id; const c = front(); if (!c) return; layerOf(c).light(id); const s = go ? shapes.find(x => x.id === id) : null; if (s?.kind !== 'day') return; const i = candleOf(c, s.at), ts = c.chart.timeScale(), r = ts.getVisibleLogicalRange(); if (i < 0 || !r || i > r.from + 2 && i < r.to - 2) return; const n = r.to - r.from; ts.setVisibleLogicalRange({ from:i - n / 2, to:i + n / 2 }) },
  data:async () => {
    const c = front(); if (!c) return null; const M = c.M as any, w = c.container.ownerDocument.defaultView as any, col = (f: (k: any) => number) => c.ohlc.map(f), daily = tf(c) === 'D'; if (daily && !c.brokerFailed && c.M.mode === 'live') for (let n = 0; n < 75 && !w.__flowAll && !c.brokerFailed; n++) await new Promise(r => setTimeout(r, 200)) /* the whole broker history comes after the recent years */;
    const [trade, ihsg] = daily ? await Promise.all([M.loadTradeFlow ? M.loadTradeFlow().catch(() => null) : null, M.loadIhsg ? M.loadIhsg().catch(() => null) : null]) : [null, null], x = (ihsg as { time: string; value: number }[] | null)?.map(p => p.value);
    return { dates:c.dates, o:col(k => k.open), h:col(k => k.high), l:col(k => k.low), c:col(k => k.close), v:c.volume.map((v: any) => v.none ? null : v.value ?? null), ...(daily && c.flowRows ? { rows:c.flowRows } : {}), ...(trade?.length ? { trade } : {}), ...(x?.length ? { index:{ dates:(ihsg as any[]).map(p => p.time), o:x, h:x, l:x, c:x, v:x.map(() => null) } } : {}) } },
};
/** a candle's key as the drawings store a time (data/chartTime.ts) */
const toTime = (c: Ctx, key: string) => { const i = candleOf(c, key), k = i < 0 ? key : c.dates[i]; return k.length > 10 ? Date.parse(`${k}:00Z`) / 1000 : k };

/* ---- the frame over the panel's place ---- */
let moving = 0;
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

gridHooks.onFront = () => { const c = front(); if (c) hear(c); paint(); tell(); head() };
function head(): void { const x = chartNow(); if (place && x) place.sub.textContent = [x.name, x.tfName, `data to ${long(x.to)}`].join(' · ') }

railHooks.more.push({ key:'chat', title:'AI chat', icon:'<path d="M12.5 7H9a3 3 0 0 0-3 3v6a3 3 0 0 0 3 3h.5v3l3.5-3H19a3 3 0 0 0 3-3v-1.5"/><path d="M19.5 5.5l1 2.5 2.5 1-2.5 1-1 2.5-1-2.5-2.5-1 2.5-1z"/>',
  mount(at, ctx) {
    if (inCell()) return; main = ctx; place = at; if (picked && picked.t !== ctx.SYMBOL && front() === ctx) picked = null;
    at.acts.innerHTML = `<button type="button" class="icon-btn rl-act" data-c="hist" title="History" aria-label="History">${SV('<path d="M2.5 8a5.5 5.5 0 1 0 1.7-4M2.5 2.5V5H5M8 5v3l2 1.3"/>')}</button><button type="button" class="icon-btn rl-act" data-c="new" title="New chat" aria-label="New chat">${SV('<path d="M8 3v10M3 8h10"/>')}</button>`;
    at.acts.addEventListener('click', e => { const b = (e.target as Element).closest<HTMLElement>('[data-c]'); if (b) inFrame(b.dataset.c!) });
    head(); const seen = () => { if (at.shown()) open(); follow(); paint() }; new ResizeObserver(fit).observe(at.body); addEventListener('resize', follow); ctx.displayHooks.push(() => paint());
    onDispose(() => { if (drawnOn === ctx) drawnOn = null; over.delete(ctx) }); queueMicrotask(() => { hear(ctx) /* once every part of the build has begun */; seen(); tell() }); return seen;
  } });
