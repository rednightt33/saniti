/* The AI Trader tab (EXEC-AI-TRADER stage 3; the agreed mockup verification/strategy_monitor/mockup/ai_trader v1): the account value of each AI trader beside holding BTC, and what each does and why. It asks
   edge-bff while it is seen, on its own: the Setups and Trades tabs do not wait for it nor it for them. */
import { MINUS, num } from '../../shared/fmt.ts';
import { niceStep } from '../../shared/chart-zoom.ts';
import type { AiApi, AiDecision, AiOne, AiRecord, AiState, AiTrade } from './ai-types.ts';
import { Said } from './api.ts';
import { day, hhmm, left, sg, stamp, ud, usd, usdSigned } from './model.ts';
import { esc } from './tables.ts';

export const AI_POLL_MS = 10_000;
const LATE_S = 180, SHOWN = 20, HOLD = 'Buy and hold BTC', COL = ['var(--c1)', 'var(--c2)', 'var(--c4)', 'var(--c3)'], DAY = 86400;
/** 'claude-1' as a name: "Claude 1" */
export const nice = (s: string) => s.split('-').map(w => w[0]?.toUpperCase() + w.slice(1)).join(' ');
/** a price as its size needs it: 48,512.37, 69.812, 0.003243 */
export const px = (v: number | null) => v === null ? '—' : num(v, v >= 1000 ? 2 : v >= 1 ? 3 : Math.min(10, 3 - Math.floor(Math.log10(v || 1))));
const coin = (t: string) => t.split(':').pop()!;
/** the engine's words for the AI, as the page writes a coin */
const short = (s: string) => esc(s.replace(/\b[A-Z][A-Z0-9]+:([A-Z0-9]+)/g, '$1'));
/** how far the newest value of a condition is from its level, in percent of the level; null for a level or a value that has none */
export const away = (value: number | null, level: number): number | null => value === null || !level ? null : Math.abs(value / level - 1) * 100;
/** the account's curve in a period: its points from the last one before it, and the value now; the same for holding BTC from the account's first day */
export function curve(t: AiOne, btcNow: number | null, now: number, span: number): { t: number[]; own: number[]; btc: (number | null)[] } {
  const all = [...t.points.filter(p => p[0] < now), [now, t.value, btcNow] as [number, number, number | null]], from = span ? now - span : 0, i = Math.max(0, all.findLastIndex(p => p[0] <= from)), cut = all.slice(i), first = all.find(p => p[2])?.[2] ?? null;
  return { t: cut.map(p => p[0]), own: cut.map(p => p[1]), btc: cut.map(p => p[2] && first ? t.limits.start_balance * p[2] / first : null) };
}
/** the deepest fall from a high, in percent */
export function drop(v: readonly number[]): number { let h = -Infinity, m = 0; for (const x of v) { h = Math.max(h, x); m = Math.min(m, x / h - 1) } return m * 100 }
/** the address of a session of the AI's own account, and of nothing else */
export const isSession = (u: string | null): boolean => { try { const x = new URL(u ?? ''); return x.protocol === 'https:' && x.hostname === 'claude.ai' } catch { return false } };
const cutName = (s: string) => s.length > 13 ? s.slice(0, 12).trimEnd() + '…' : s;
type Tab = 'dec' | 'pos' | 'wait' | 'done' | 'idea';

export function makeAi(api: AiApi, toast: (s: string) => void) {
  const $ = <T extends HTMLElement = HTMLElement>(s: string) => document.querySelector(s) as T, box = $('#tabAi');
  const st = { on: false, tab: 'dec' as Tab, unit: 'usd', span: 604800, show: 'trades', who: 'all', dec: 0, most: SHOWN }; let S: AiState | null = null, refused = '', timer = 0, asking = false, drawnOf = '';
  const all = () => S?.traders ?? [], mine = () => all().filter(t => st.who === 'all' || t.trader === st.who), btcNow = () => S?.coins.find(c => c.ticker === 'CRYPTO:BTC')?.price ?? null;
  const color = (t: AiOne) => COL[all().indexOf(t) % COL.length], sw = (t: AiOne | null) => t ? all().length > 1 || st.tab === 'dec' ? `<i class="sw" style="background:${color(t)}"></i>` : '' : '<i class="sw ds"></i>';
  const late = (t: AiOne) => S!.now - (t.read_at ?? 0) > LATE_S;

  /* ---- the head: whether it works, and the pause ---- */
  function head() {
    const p = $('#aiPill'), b = $('#aiPause'), n = $('#aiNote'), T = all(), still = T.filter(late), paused = T.length > 0 && T.every(t => t.paused), think = T.filter(t => t.calls.thinking), off = T.filter(t => !t.connected), held = T.filter(t => t.trouble && (t.hold_until ?? 0) > S!.now);
    if (!S && !refused) { p.className = 'pill'; p.hidden = b.hidden = n.hidden = true; return } p.hidden = false;
    const [cls, words] = refused || still.length ? ['neg', refused ? 'No answer' : 'Engine stopped'] : paused ? ['warn', 'AI paused, stops still active'] : think.length ? ['info', `${think.map(t => nice(t.trader)).join(', ')} is thinking`] : ['pos', `Live, prices ${hhmm(S!.coins_at || S!.now)} WIB`];
    p.className = `pill ${cls}`; p.innerHTML = `<span class="dot"></span>${words}`;
    b.hidden = !T.length; b.innerHTML = `<svg class="ic ic-sm" aria-hidden="true"><use href="#i-${paused ? 'play' : 'pause'}"/></svg>${paused ? 'Resume AI' : 'Pause AI'}`;
    const said = refused ? S ? esc(refused) : '' : still.length ? `<b>The engine stopped.</b> Nothing is followed since ${stamp(Math.min(...still.map(t => t.read_at ?? 0)))}; stops and targets are caught up when it is back.` : held.length ? `<b>${held.map(t => nice(t.trader)).join(', ')} cannot be called now.</b> ${esc(held[0].trouble!)}. It is tried again at ${hhmm(held[0].hold_until!)}; open trades keep their stop and target.`
      : off.length ? `<b>${off.map(t => nice(t.trader)).join(', ')} is not connected yet.</b> Its trades are followed, but nobody calls it.` : '';
    n.hidden = !said; n.innerHTML = said; n.className = `banner${refused || still.length ? '' : ' soft'}`; $('#cntA').textContent = T.length ? String(T.reduce((a, t) => a + t.open.length, 0)) : '';
  }
  /* ---- the curves ---- */
  function chart() {
    const el = $('#aiEq'), W = el.clientWidth - 32, H = Math.max(150, el.clientHeight - 8); if (!S || W < 100 || !all().length) { el.innerHTML = ''; return }
    const nar = W < 560, R = nar ? 72 : 172, L = 52, T = 10, B = 22, now = S.now, first = all()[0], usdOf = st.unit === 'usd';
    const rel = (v: (number | null)[]) => { const z = v.find(x => x !== null) ?? null; return usdOf ? v : v.map(x => x === null || !z ? null : (x / z - 1) * 100) }, hold = curve(first, btcNow(), now, st.span);
    const lines: { x: AiOne | null; t: number[]; y: (number | null)[] }[] = [{ x: null, t: hold.t, y: rel(hold.btc) }, ...all().map(x => { const c = curve(x, btcNow(), now, st.span); return { x, t: c.t, y: rel(c.own) } })];
    const ys = lines.flatMap(l => l.y).filter((v): v is number => v !== null), a = Math.min(...lines.map(l => l.t[0])), z = now;
    let lo = Math.min(...ys), hi = Math.max(...ys); const pad = Math.max((hi - lo) * .08, usdOf ? first.limits.start_balance * .002 : .2); lo -= pad; hi += pad;
    const X = (t: number) => L + (z > a ? (t - a) / (z - a) : 1) * (W - L - R), Y = (v: number) => T + (hi - v) / (hi - lo) * (H - T - B), stp = niceStep(hi - lo, 5), f = (v: number) => usdOf ? usd(v, 0) : sg(v, stp < 1 ? 1 : 0) + '%'; let g = '';
    for (let v = Math.ceil(lo / stp) * stp; v < hi; v += stp) g += `<line class="gl" x1="${L}" x2="${W - R}" y1="${Y(v)}" y2="${Y(v)}"/><text x="${L - 8}" y="${Y(v) + 4}" text-anchor="end">${f(v)}</text>`;
    const st_ = [3600, 3 * 3600, 6 * 3600, 12 * 3600, DAY, 2 * DAY, 7 * DAY, 14 * DAY, 30 * DAY].find(s => (z - a) / s <= (nar ? 4 : 8)) ?? 30 * DAY; for (let q = Math.ceil((a + 25200) / st_) * st_ - 25200; q <= z; q += st_) if (X(q) > L + 14 && X(q) < W - R - 14) g += `<text x="${X(q)}" y="${H - 5}" text-anchor="middle">${st_ < DAY && (q + 25200) % DAY ? hhmm(q) : day(q)}</text>`;
    const hot = st.who !== 'all'; g += lines.map(l => `<polyline class="ln${hot && l.x && l.x.trader !== st.who ? ' dim' : ''}" stroke="${l.x ? color(l.x) : 'var(--text)'}"${l.x ? '' : ' stroke-dasharray="5 4"'} points="${l.y.map((v, i) => v === null ? '' : X(l.t[i]).toFixed(1) + ',' + Y(v).toFixed(1)).filter(Boolean).join(' ')}"/>`).join('');
    const ends = lines.map(l => ({ l, v: l.y[l.y.length - 1] })).filter((e): e is { l: typeof lines[0]; v: number } => e.v !== null).sort((p, q) => q.v - p.v); let y0 = -99; const at = ends.map(e => { const y = Math.max(Y(e.v), y0 + 17); y0 = y; return y }); let y1 = H - B + 4; for (let i = at.length - 1; i >= 0; i--) { at[i] = Math.min(at[i], y1); y1 = at[i] - 17 }
    g += ends.map((e, i) => { const c = e.l.x ? color(e.l.x) : 'var(--text)', w = usdOf ? usd(e.v, 0) : sg(e.v, 1) + '%'; return `<circle cx="${X(z)}" cy="${Y(e.v)}" r="3" style="fill:${c}"/><line x1="${W - R + 5}" x2="${W - R + 13}" y1="${Y(e.v)}" y2="${at[i]}" style="stroke:${c}"/>${nar ? `<text class="ev" x="${W - R + 16}" y="${at[i] + 4}">${w}</text>` : `<text class="en" x="${W - R + 17}" y="${at[i] + 4}">${e.l.x ? esc(cutName(nice(e.l.x.trader))) : 'Hold BTC'}</text><text class="ev" x="${W}" y="${at[i] + 4}" text-anchor="end">${w}</text>`}` }).join('');
    const D = st.dec ? all().flatMap(t => t.decisions.map(d => ({ t, d }))).find(q => q.d.decision_id === st.dec) : null; if (D && D.d.at >= a) g += `<line class="xh" x1="${X(D.d.at)}" x2="${X(D.d.at)}" y1="${T}" y2="${H - B}"/>`;
    el.innerHTML = `<svg width="${W}" height="${H}" role="img" aria-label="Account value of each AI trader and of holding BTC">${g}<g id="aiHv"></g></svg>`; const v = el.firstElementChild as SVGSVGElement, hv = v.querySelector('#aiHv')!;
    v.onpointerleave = () => { hv.innerHTML = ''; note() };
    v.onpointermove = m => { const b = v.getBoundingClientRect(), x = m.clientX - b.left, y = m.clientY - b.top; if (x < L || x > W - R || y < T || y > H - B) { hv.innerHTML = ''; note(); return }
      const q = a + (x - L) / (W - L - R) * (z - a), near = lines.map(l => { let k = 0; l.t.forEach((t, i) => { if (Math.abs(t - q) < Math.abs(l.t[k] - q)) k = i }); return { l, k } }), t = near[1].l.t[near[1].k], cx = Math.min(W - R - 42, Math.max(L + 42, X(t))), val = hi - (y - T) / (H - T - B) * (hi - lo);
      hv.innerHTML = `<line class="xh" x1="${X(t)}" x2="${X(t)}" y1="${T}" y2="${H - B}"/><line class="xh" x1="${L}" x2="${W - R}" y1="${y}" y2="${y}"/>${near.map(n => n.l.y[n.k] === null ? '' : `<circle cx="${X(n.l.t[n.k])}" cy="${Y(n.l.y[n.k]!)}" r="3" style="fill:${n.l.x ? color(n.l.x) : 'var(--text)'}"/>`).join('')}<g class="chp"><rect x="${cx - 42}" y="${H - 18}" width="84" height="16" rx="3"/><text x="${cx}" y="${H - 6}" text-anchor="middle">${stamp(t)}</text><rect x="${L - 50}" y="${y - 8}" width="48" height="16" rx="3"/><text x="${L - 8}" y="${y + 4}" text-anchor="end">${f(val)}</text></g>`;
      note(near.map(n => n.l.y[n.k] === null ? '' : `${n.l.x ? nice(n.l.x.trader) : 'Hold BTC'} ${usdOf ? usd(n.l.y[n.k]!, 0) : sg(n.l.y[n.k]!, 1) + '%'}`).filter(Boolean).join('  ·  ')) };
  }
  const note = (t = '') => { $('#aiEN').textContent = t };
  /* ---- the board ---- */
  const winRate = (r: AiRecord) => r.trades ? Math.round(r.won / r.trades * 100) + '%' : '—';
  function board() {
    const rows = all().map(t => ({ t, v: t.value, start: t.limits.start_balance, today: t.today_usd, low: drop([...t.points.map(p => p[1]), t.value]) })).sort((a, b) => b.v / b.start - a.v / a.start), h = all()[0] && curve(all()[0], btcNow(), S!.now, 0).btc.filter((v): v is number => v !== null), start = all()[0]?.limits.start_balance ?? 0;
    const ret = (v: number, s: number) => `<td class="${ud(v - s)}">${sg((v / s - 1) * 100, 1)}%</td>`; $('#aiLN').textContent = start ? `${usd(start, 0)} each at the start, after fees` : '';
    $('#aiLb').innerHTML = `<table><thead><tr><th class="l">Trader</th><th>Value</th><th>Return</th><th class="hx">Closed today</th><th class="hx">Max drop</th><th>Win rate</th><th class="hx">Closed</th><th class="hx">Open</th></tr></thead><tbody>${rows.map(({ t, v, start, today, low }) => `<tr${all().length > 1 ? ` tabindex="0" data-w="${esc(t.trader)}" class="${st.who === t.trader ? 'on' : ''}"` : ''}><td class="l"><i class="sw" style="background:${color(t)}"></i><b>${esc(nice(t.trader))}</b></td><td>${usd(v)}</td>${ret(v, start)}<td class="hx ${ud(today)}">${usdSigned(today)}</td><td class="hx">${sg(low, 1)}%</td><td>${winRate(t.record)}</td><td class="hx">${t.record.trades}</td><td class="hx">${t.open.length} of ${t.limits.max_open}</td></tr>`).join('')}${h?.length ? `<tr class="bm"><td class="l"><i class="sw ds"></i>${HOLD}</td><td>${usd(h[h.length - 1])}</td>${ret(h[h.length - 1], start)}<td class="hx">—</td><td class="hx">${sg(drop(h), 1)}%</td><td>—</td><td class="hx">—</td><td class="hx">—</td></tr>` : ''}</tbody></table>`;
  }
  /* ---- what they do ---- */
  const TAG: Record<AiDecision['action'], string> = { open: '', close: 'CLOSE', adjust: 'ADJUST', wait: 'WAIT' }, WHY = { stop: 'Stop', target: 'Target', ai: 'By the AI', gap: 'Past the stop' };
  const act = (d: AiDecision) => d.action === 'open' ? `<span class="act ${d.done === false ? '' : d.side === 'long' ? 'buy' : 'sell'}">${d.side === 'long' ? 'LONG' : 'SHORT'} ${esc(coin(d.ticker!))}</span>` : `<span class="act">${TAG[d.action]}${d.ticker ? ' ' + esc(coin(d.ticker)) : ''}</span>`;
  const feed = () => mine().flatMap(t => t.decisions.map(d => ({ t, d }))).sort((a, b) => b.d.at - a.d.at || b.d.decision_id - a.d.decision_id).filter(q => st.show === 'all' || q.d.action !== 'wait');
  const dl = (rows: [string, string][]) => `<dl>${rows.map(([a, b]) => `<dt>${a}</dt><dd>${b}</dd>`).join('')}</dl>`, list = (v: readonly string[]) => `<ul>${v.map(x => `<li>${short(x)}</li>`).join('')}</ul>`;
  function detail(t: AiOne, d: AiDecision) {
    const x = [...t.open, ...t.closed].find(q => q.decision_id === d.decision_id), lv = d.action === 'open' ? [['Entry', px(x?.entry ?? d.price)], ['Stop', px(d.stop)], ['Target', px(d.target)], x?.status === 'closed' ? ['Result', `<span class="${ud(x.result_usd!)}">${usdSigned(x.result_usd!)}</span>`] : ['Risk', `${num(d.risk_pct, 2)}%`]] : [];
    const safe = isSession(d.session_url) ? `<a class="lnk" href="${esc(d.session_url)}" target="_blank" rel="noopener noreferrer">Open its session</a>` : '';
    return `<div class="dd1">${lv.length ? `<div class="lvls">${lv.map(([a, b]) => `<div><span>${a}</span><b>${b}</b></div>`).join('')}</div>` : ''}${d.strategy ? `<h4>Strategy</h4><p class="t">${esc(d.strategy)}${x && !x.tested ? ', not tested' : ''}</p>` : ''}${d.words && d.action !== 'wait' ? `<h4>What the engine did</h4><p class="t">${short(d.words)}</p>` : ''}${d.woke?.length ? `<h4>Called because</h4>${list(d.woke)}` : ''}<h4>Asked to be called when</h4>${list([...d.wake, `${left((d.next_check_minutes ?? t.limits.rest_minutes) * 60)} have passed`])}${safe}</div>`;
  }
  const none = (a: string, b: string) => `<div class="emp"><strong>${a}</strong>${b}</div>`, table = (h: string, rows: string[]) => `<div class="tw"><table><thead><tr>${h}</tr></thead><tbody>${rows.join('')}</tbody></table></div>`, tested = (x: AiTrade) => x.tested ? 'tested' : 'not tested';
  const trades = () => ({ open: mine().flatMap(t => t.open.map(x => ({ t, x }))), closed: mine().flatMap(t => t.closed.map(x => ({ t, x }))).sort((a, b) => b.x.ended_at! - a.x.ended_at!) });
  function body(): string {
    const { open, closed } = trades(), side = (x: AiTrade) => `<b>${esc(coin(x.ticker))}</b> <span class="${x.side === 'long' ? 'up' : 'dn'}">${x.side === 'long' ? 'Long' : 'Short'}</span>`, res = (x: AiTrade) => `<td><b class="${ud(x.result_usd ?? 0)}">${usdSigned(x.result_usd ?? 0)}</b><small>${sg(x.result_r ?? 0)}R</small></td>`;
    if (st.tab === 'dec') { const F = feed(); return F.length ? F.slice(0, st.most).map(({ t, d }) => { const on = st.dec === d.decision_id; return `<article class="dc${on ? ' on' : ''}"><button type="button" data-d="${d.decision_id}" aria-expanded="${on}"><span class="dh">${all().length > 1 ? sw(t) : ''}<b>${esc(nice(t.trader))}</b>${act(d)}<time>${stamp(d.at)}</time></span><p>${esc(d.reasons)}</p>${d.done === false ? `<span class="wk0 no">${short(d.words ?? '')}</span>` : d.woke?.length ? `<span class="wk0">Called because: ${short(d.woke[0])}${d.woke.length > 1 ? ` and ${d.woke.length - 1} more` : ''}</span>` : ''}</button>${on ? detail(t, d) : ''}</article>` }).join('') + (F.length > st.most ? `<div class="more"><button class="lnk" type="button" data-more>Show ${Math.min(SHOWN, F.length - st.most)} more</button></div>` : '') : none(st.show === 'all' || !mine().some(t => t.decisions.length) ? 'No decision yet' : 'No trade decision yet', st.show === 'all' || !mine().some(t => t.decisions.length) ? 'The first one shows here as soon as the AI has been called.' : 'The AI has only waited so far; choose With waiting to read why.') }
    if (st.tab === 'pos') return open.length ? table('<th class="l">Coin</th><th>Entry</th><th class="hx">Now</th><th>Stop, target</th><th>Result</th>', open.map(({ t, x }) => x.status === 'entering' ? `<tr><td class="l">${side(x)}<small>${esc(x.strategy ?? '')}</small></td><td colspan="4" class="l">Goes in at the next 5-minute candle</td></tr>` : `<tr><td class="l">${side(x)}<small>${all().length > 1 ? esc(nice(t.trader)) + ', ' : ''}${num(x.leverage, 1)}x, ${tested(x)}</small></td><td>${px(x.entry)}<small>${stamp(x.entry_at!)}</small></td><td class="hx">${px(x.price)}</td><td>${px(x.stop)}<small>${px(x.target)}</small></td>${res(x)}</tr>`)) : none('No open position', 'A trade the AI decides on shows here within seconds.');
    if (st.tab === 'done') return closed.length ? table('<th class="l">Coin</th><th>Entry</th><th>Exit</th><th>Result</th>', closed.map(({ x }) => `<tr><td class="l">${side(x)}<small>${esc(x.strategy ?? '')}, ${tested(x)}</small></td><td>${px(x.entry)}<small>${stamp(x.entry_at!)}</small></td><td>${px(x.exit)}<small>${WHY[x.ended_by!]}, ${stamp(x.ended_at!)}</small></td>${res(x)}</tr>`)) : none('No closed trade yet', 'A trade moves here once its stop, its target or the AI ends it.');
    if (st.tab === 'wait') return mine().map(t => `<div class="wgp"><div class="wg">${sw(t)}<b>${esc(nice(t.trader))}</b><span class="n">${t.paused ? 'Paused' : t.calls.thinking ? 'Thinking now' : t.next_check && t.connected ? `Called again at ${stamp(Math.max(t.next_check, S!.now))} at the latest` : 'Not called'}</span></div>${t.waiting.map(w => { const far = away(w.value, w.level); return `<div class="wr"><span>${esc(w.words)}<small>${w.value === null ? 'Not read yet' : 'Now ' + (Math.abs(w.value) < 1 && w.value !== 0 ? px(Math.abs(w.value)).replace(/^/, w.value < 0 ? MINUS : '') : num(w.value))}</small></span><span class="br"><i style="width:${w.met ? 100 : far === null ? 0 : Math.max(4, 100 - far * 14)}%"></i></span><span class="r">${w.met ? 'Met' : far === null ? '—' : num(far, 1) + '% away'}</span></div>` }).join('') || '<p class="t0">It waits for no price or indicator, only for the time.</p>'}<p class="t0">${t.calls.hour} of ${t.limits.calls_per_hour} calls used in the last hour, ${t.calls.day} in the last 24 hours.</p></div>`).join('');
    const rec = (n: string, r: AiRecord) => [n, r.trades ? `${r.trades} trades, ${winRate(r)} won, ${sg(r.average_r!)}R a trade` : 'no trade ended yet'] as [string, string];
    return mine().map(t => `<div class="wgp idea"><div class="wg">${sw(t)}<b>${esc(nice(t.trader))}</b></div><div class="dd1"><h4>Does testing help?</h4>${dl([rec('Tested strategies', t.record_tested), rec('Not tested', t.record_untested)])}<h4>Strategies</h4>${t.strategies.length ? t.strategies.map(s => `<details><summary><b>${esc(s.name.replace(/_/g, ' '))}</b> v${s.version}<span class="act">${s.status === 'active' ? 'In use' : 'Retired'}</span></summary><p class="t pre">${esc(s.rules)}</p><p class="t mut pre">${esc(s.reason)}</p></details>`).join('') : '<p class="t">None yet.</p>'}<h4>Ideas it tested on the past</h4>${t.experiments.length ? t.experiments.map(e => `<details><summary>${esc(e.hypothesis)}<span class="act ${e.verdict === 'supported' ? 'buy' : e.verdict === 'rejected' ? 'sell' : ''}">${e.verdict === null ? 'Open' : e.verdict[0].toUpperCase() + e.verdict.slice(1)}</span></summary><p class="t mut">${e.tickers.map(coin).join(', ')}, ${e.timeframe}${e.trades === null ? '' : `, ${e.trades} trades`}${e.win_rate_pct === null ? '' : `, ${num(e.win_rate_pct, 0)}% won`}${e.average_net_pct === null ? '' : `, ${sg(e.average_net_pct)}% a trade after costs`}</p>${e.note ? `<p class="t pre">${esc(e.note)}</p>` : ''}</details>`).join('') : '<p class="t">None yet.</p>'}</div></div>`).join('');
  }
  function side() {
    const { open, closed } = trades(), W = mine().reduce((a, t) => a + t.waiting.length, 0), sum = (v: { x: AiTrade }[]) => v.reduce((a, q) => a + (q.x.result_usd ?? 0), 0), money = (v: number) => `<span class="${ud(v)}">${usdSigned(v)}</span>`;
    $('#aiFt').innerHTML = ([['dec', 'Decisions'], ['pos', 'Positions', open.length], ['wait', 'Waiting for', W], ['done', 'Closed', closed.length], ['idea', 'Strategies']] as [Tab, string, number?][]).map(([k, n, c]) => `<button role="tab" type="button" data-f="${k}" aria-selected="${st.tab === k}">${n}${c === undefined ? '' : `<span class="cnt">${c}</span>`}</button>`).join('');
    const who = $<HTMLSelectElement>('#aiWho'); who.hidden = all().length < 2; who.innerHTML = `<option value="all">All AI traders</option>${all().map(t => `<option value="${esc(t.trader)}"${st.who === t.trader ? ' selected' : ''}>${esc(nice(t.trader))}</option>`).join('')}`;
    $('#aiFN').innerHTML = st.tab === 'dec' ? `<span class="seg sm" role="group" aria-label="Which decisions"><button type="button" data-h="show:trades" class="${st.show === 'trades' ? 'on' : ''}" aria-pressed="${st.show === 'trades'}">Trades</button><button type="button" data-h="show:all" class="${st.show === 'all' ? 'on' : ''}" aria-pressed="${st.show === 'all'}">With waiting</button></span>` : st.tab === 'pos' ? `Running result ${money(sum(open))}` : st.tab === 'done' ? `Total ${money(sum(closed))}` : '';
    $('#tabAi .fbar').hidden = who.hidden && !$('#aiFN').innerHTML; const b = $('#aiFb'), y = b.scrollTop, a = document.activeElement, had = a instanceof HTMLElement && b.contains(a) ? a.dataset.d : '', open_ = [...b.querySelectorAll('details')].map(q => q.open); b.innerHTML = body(); if (drawnOf === st.tab + st.who) { b.scrollTop = y; b.querySelectorAll('details').forEach((q, i) => { q.open = !!open_[i] }) } else b.scrollTop = 0; drawnOf = st.tab + st.who; if (had) b.querySelector<HTMLElement>(`[data-d="${had}"]`)?.focus({ preventScroll: true });
  }
  function draw() {
    if (!st.on) return; head(); document.querySelectorAll<HTMLElement>('#tabAi [data-h]').forEach(q => { const [k, v] = q.dataset.h!.split(':'), on = String((st as any)[k]) === v; q.classList.toggle('on', on); q.setAttribute('aria-pressed', String(on)) });
    if (!S || !all().length) { $('#aiPx').innerHTML = $('#aiLb').innerHTML = $('#aiFt').innerHTML = ''; $('#aiEq').innerHTML = ''; $('#aiFb').innerHTML = refused ? none('The AI Trader could not open', esc(refused)) : S ? none('No AI trader yet', 'The engine runs, but no trader is set up in it.') : none('Loading…', ''); return }
    $('#aiPx').innerHTML = S.coins.map(c => `<div><span>${esc(coin(c.ticker))}<i class="${ud(c.change ?? 0)}">${c.change === null ? '' : sg(c.change, 1) + '%'}</i></span><b>${px(c.price)}</b></div>`).join(''); note(); board(); side(); chart();
  }
  const seen = () => st.on && document.visibilityState === 'visible';
  async function poll(): Promise<void> {
    clearTimeout(timer); if (!seen() || asking) return; asking = true; const was = JSON.stringify(S && { ...S, now: 0, coins_at: 0 }), had = refused;
    try { S = await api.ai(); refused = '' } catch (e) { refused = e instanceof Said || e instanceof Error ? e.message : 'No answer' } finally { asking = false }
    // nothing but the clock moved: the head alone, so that a text being read or selected stays as it is
    if (seen()) { if (had === refused && was === JSON.stringify(S && { ...S, now: 0, coins_at: 0 }) && drawnOf) head(); else draw() } timer = window.setTimeout(poll, AI_POLL_MS);
  }
  box.addEventListener('click', e => { const q = (e.target as HTMLElement).closest<HTMLElement>('[data-h],[data-f],[data-d],[data-w],[data-more]'); if (!q || !S) return; const d = q.dataset;
    if (d.h) { const [k, v] = d.h.split(':'); (st as any)[k] = k === 'span' ? +v : v; draw() } else if (d.more !== undefined) { st.most += SHOWN; side() } else if (d.f) { st.most = SHOWN; st.tab = d.f as Tab; side(); $(`#aiFt [data-f=${st.tab}]`).focus({ preventScroll: true }) } else if (d.d) { st.dec = st.dec === +d.d ? 0 : +d.d; side(); chart() } else if (d.w) { st.who = st.who === d.w ? 'all' : d.w; st.dec = 0; draw() } });
  box.addEventListener('keydown', e => { const q = e.target as HTMLElement; if ((e.key === 'Enter' || e.key === ' ') && q.matches('tr[data-w]')) { e.preventDefault(); q.click() } });
  $<HTMLSelectElement>('#aiWho').onchange = e => { st.who = (e.target as HTMLSelectElement).value; st.dec = 0; draw() };
  $('#aiPause').onclick = async () => { const b = $<HTMLButtonElement>('#aiPause'), to = !all().every(t => t.paused); b.disabled = true; try { for (const t of all()) if (t.paused !== to) { await api.aiPause(t.trader, to); t.paused = to } toast(to ? 'The AI is not called and opens nothing. Open trades keep their stop and target.' : 'The AI is called again.') } catch (x) { toast((x as Error).message) } finally { b.disabled = false; draw() } };
  document.addEventListener('visibilitychange', () => void poll());
  return { show(on: boolean) { if (on === st.on) return; st.on = on; if (on) { draw(); void poll() } else clearTimeout(timer) }, redraw: draw };
}
