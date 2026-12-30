/* What the chat has drawn on the chart, as a bar over the conversation (EXEC UD1057; the user 2026-12-30: "mungkin disetiap chat terminal harus ada semacam menu terpisah kecil saja yang intinya ada drawing apa saja di overlay beserta opsi show atau
   hide"): how many of them are shown, an eye for all of them, and opened one line for each answer that drew something and for each it was asked to keep, with an eye and a cross of its own. And how the drawings of a conversation were left, for the
   next time it is opened ("buka lagi > bisa buka latest chat di INDY"). */
import type { Shape } from '../../shared/chart-chat.ts';
import type { Reply } from './api.ts';
import { clock, dayOf, esc, svg } from './view.ts';

const EYE = 'M1.5 8S4 3.6 8 3.6 14.5 8 14.5 8 12 12.4 8 12.4 1.5 8 1.5 8zM9.9 8a1.9 1.9 0 1 1-3.8 0 1.9 1.9 0 0 1 3.8 0z';
/** shown, or hidden: the same eye with a line through it */
export const eye = (on: boolean) => svg(on ? EYE : `${EYE}M2.5 13.5l11-11`);

/* ---- its name ---- */
const STATE: Record<string, string> = { extreme: 'extreme', extreme_high: 'unusually high', extreme_low: 'unusually low', normal: 'as usual', positive: 'positive', negative: 'negative', rising: 'rising', falling: 'falling', turns: 'turns', turns_up: 'turns up', turns_down: 'turns down', back_to_normal: 'back to normal', highest: 'at its highest', lowest: 'at its lowest' };
/** what an answer drew, in the names of the Terminal */
export function titleOf(r: Reply, xs: readonly Shape[]): string {
  if (r.kind === 'measure') return r.parts.filter(p => p.k !== 'of' && p.k !== 'span').map(p => p.text).join(', ');
  const t = xs.find(x => x.kind === 'trend'), line = t && xs.length === 1 ? t.tone === 'up' ? 'Uptrend line' : 'Downtrend line' : '', levels = line || `Support and resistance${t ? ', trend line' : ''}`; if (r.kind !== 'days' || r.seek?.levels) return levels; if (r.alike) return 'Similar periods';
  const of = r.words.conds.map(w => { const st = (r.ask.conds.find(c => c.id === w.id) as { st?: string } | undefined)?.st; return st ? `${w.head}, ${STATE[st] ?? st}` : w.text }).join(r.ask.logic === 'any' ? ' or ' : ' and '), who = r.seek?.who;
  return who ? /^(?:Foreign|Domestic)$/.test(who) ? `${who} investors, buying and selling` : `Broker ${who}, buying and selling` : r.seek?.big ? 'Big moves' : r.seek?.test ? `Test: ${of}` : of || levels;
}
const say = (n: number, w: string) => `${n} ${w}${n === 1 ? '' : 's'}`;
/** and how much of it: "3 lines", "31 periods"; `candle`: of candles shorter than a day */
export function muchOf(xs: readonly Shape[], candle: boolean): string {
  const n = (...ks: Shape['kind'][]) => xs.filter(x => ks.includes(x.kind)).length, d = n('day', 'note'), p = n('band', 'span'); if (n('box')) return say(n('box'), 'trade'); if (p || xs.some(x => x.kind === 'day' && x.to)) return say(p + d, 'period'); return d ? say(d, candle ? 'candle' : 'day') : say(n('level', 'trend'), 'line');
}
const MON = 'Jan Feb Mar Apr May Jun Jul Aug Sep Oct Nov Dec'.split(' '), on1 = (d: string) => `${Number(d.slice(8, 10))} ${MON[Number(d.slice(5, 7)) - 1]}`;
/** "14:42" of today, "28 Dec 14:42" of another day */
export const askedAt = (iso: string, now = new Date()): string => dayOf(iso) === dayOf(now.toISOString()) ? clock(iso) : `${on1(dayOf(iso))} ${clock(iso)}`;
export const lastSaid = (name: string, iso: string): string => `Your last chat on ${esc(name)}, ${on1(dayOf(iso))} ${clock(iso)} · <button type="button" class="lk" data-a="new">New chat</button>`;

/* ---- the bar ---- */
/** a line of it. `k`: whose it is: an answer's key, or "g" with what was kept */
export interface Row { k: string; name: string; sub: string; on: boolean; mark: string }
/** the small mark before a name: lines, periods in their colours, blue days, or a line of the person's own */
export function markOf(xs: readonly Shape[]): string {
  const up = xs.some(x => x.tone === 'up'), dn = xs.some(x => x.tone === 'down'); if (xs.every(x => x.kind === 'level' || x.kind === 'trend')) return xs.length === 1 && xs[0].kind === 'trend' ? 'own' : 'lines'; return up && dn ? 'both' : up ? 'up' : dn ? 'dn' : 'ink';
}
const LINES = '<svg viewBox="0 0 16 16" width="14" height="14" fill="none" stroke-width="1.4" stroke-dasharray="3 2" aria-hidden="true"><path d="M1 5h14" stroke="#d62839"/><path d="M1 11h14" stroke="#087f5b"/></svg>', OWN = '<svg viewBox="0 0 16 16" width="14" height="14" fill="none" stroke="#171717" stroke-width="1.4" stroke-linecap="round" aria-hidden="true"><path d="M2 13L14 4"/></svg>';
const STACK = svg('M8 2l6 3-6 3-6-3zM2.5 8.2L8 11l5.5-2.8M2.5 11L8 13.8 13.5 11'), X = svg('M4.5 4.5l7 7M11.5 4.5l-7 7');
export function barHtml(rows: readonly Row[], open: boolean): string {
  if (!rows.length) return ''; const n = rows.filter(r => r.on).length, all = n ? 'Hide all' : 'Show all';
  return `<div class="dw-h" data-c="dw">${STACK}<b>Drawings</b><span>${n} of ${rows.length} shown</span><button type="button" class="ib${n ? '' : ' off'}" data-c="dw-all" title="${all}" aria-label="${all} drawings">${eye(!!n)}</button><button type="button" class="ib" data-c="dw" aria-expanded="${open}" aria-label="${open ? 'Close' : 'Open'} the list of drawings">${svg(open ? 'M4 10l4-4 4 4' : 'M4 6l4 4 4-4')}</button></div>${!open ? '' : `<div class="dw-l" role="group" aria-label="Drawings of the chat"><div class="dw-b">${rows.map(r => { const own = r.k[0] === 'g', name = esc(r.name), off = own ? 'Remove from the chart' : 'Clear'; return `<div class="dw-r${r.on ? '' : ' off'}"><i class="sw2 ${r.mark}">${r.mark === 'lines' ? LINES : r.mark === 'own' ? OWN : ''}</i><div><b title="${name}">${name}</b><span>${esc(r.sub)}</span></div><button type="button" class="ib${r.on ? '' : ' off'}" data-c="dw-eye" data-k="${esc(r.k)}" aria-pressed="${r.on}" title="${r.on ? 'Hide' : 'Show'}" aria-label="${r.on ? 'Hide' : 'Show'} ${name}">${eye(r.on)}</button><button type="button" class="ib" data-c="dw-x" data-k="${esc(r.k)}" title="${off}" aria-label="${off}: ${name}">${X}</button></div>` }).join('')}</div><div class="dw-f"><button type="button" data-c="dw-all">${all}</button><button type="button" data-c="dw-clear"${rows.some(r => r.k[0] !== 'g') ? '' : ' disabled'}>Clear all</button></div></div>`}`;
}
export const BAR_LOOK = `
.dw{flex:0 0 auto;position:relative;background:#fff;z-index:5}.dw:empty{display:none}.dw svg,.kp .bt.eye svg{stroke-width:1.4}.dw-h{display:flex;align-items:center;gap:8px;height:37px;box-sizing:border-box;padding:0 6px 0 14px;border-bottom:1px solid var(--bd);font-size:12px;line-height:18px;color:var(--t2);cursor:pointer}.dw-h>svg{width:16px;height:16px;flex:none}.dw-h b{font-weight:600;color:#171717}.dw-h span{flex:1;white-space:nowrap}
.ib{all:unset;box-sizing:border-box;flex:none;display:grid;place-items:center;width:28px;height:28px;border-radius:6px;color:var(--t2);cursor:pointer}.ib svg{width:16px;height:16px}.ib.off{color:#8f8f8f}.ib:hover{background:var(--hv);color:var(--text)}.ib:focus-visible,.dw-f button:focus-visible{outline:2px solid var(--focus-ring,var(--t3));outline-offset:-2px}
.dw-l{position:absolute;left:8px;right:8px;top:34px;box-sizing:border-box;background:#fff;border:1px solid var(--bd);border-radius:6px;box-shadow:0 8px 24px rgba(0,0,0,.12);padding:4px;font-size:12px}.dw-b{max-height:min(320px,55vh);overflow-y:auto;scrollbar-width:thin}
.dw-r{display:flex;align-items:center;gap:8px;min-height:40px;box-sizing:border-box;padding:4px 2px 4px 8px;border-radius:4px}.dw-r>div{flex:1;min-width:0}.dw-r b{display:block;font-weight:500;color:#171717;line-height:1.3;overflow-wrap:anywhere}.dw-r span{display:block;color:var(--t3);font-size:11px;line-height:18px}.dw-r.off :is(b,span){color:#8f8f8f}
.sw2{flex:0 0 14px;height:14px;border-radius:3px;display:grid;place-items:center}.sw2 svg{width:14px;height:14px}.sw2.both{background:linear-gradient(90deg,#cfe6dd 50%,#f8d7da 50%)}.sw2.up{background:#cfe6dd}.sw2.dn{background:#f8d7da}.sw2.ink{background:#cce2fd}
.dw-f{display:flex;justify-content:space-between;border-top:1px solid var(--bd);margin-top:4px;padding:3px 0 1px}.dw-f button{all:unset;box-sizing:border-box;cursor:pointer;height:28px;padding:0 8px;border-radius:4px;color:var(--t2);line-height:28px}.dw-f button:hover{background:var(--hv);color:var(--text)}.dw-f button:disabled{opacity:.45;cursor:default;background:none}
.bt.eye{display:inline-grid;place-items:center;width:32px;padding:0}.kp .bt.eye svg{width:16px;height:16px;color:#444}[data-chart] .lc{text-align:center;color:var(--t3);font-size:11px;line-height:18px;padding:8px 14px 2px;margin:0}.lc .lk{all:unset;cursor:pointer;color:#0068d6;font-weight:500}.lc .lk:hover{text-decoration:underline}.lc .lk:focus-visible{outline:2px solid var(--focus-ring,var(--t3));outline-offset:1px;border-radius:2px}
`;

/* ---- as a conversation was left ---- */
const KEY = 'aiscrn.drawn', MOST = 40;
/** by the question and how many times it was asked again after: shown "o", cleared "c", kept "k" with what it is known by; one of none of these is hidden */
export type Left = Record<string, string>;
const all = (): [string, Left][] => { try { const x = JSON.parse(localStorage.getItem(KEY) ?? '[]'); return Array.isArray(x) ? x : [] } catch { return [] } };
export const leftOf = (chat: string): Left | null => all().find(x => x[0] === chat)?.[1] ?? null;
export const leave = (chat: string, how: Left): void => { try { const xs = all(), was = xs.find(x => x[0] === chat); if (was && JSON.stringify(was[1]) === JSON.stringify(how)) return; localStorage.setItem(KEY, JSON.stringify([[chat, how], ...xs.filter(x => x[0] !== chat)].slice(0, MOST))) } catch { /* storage off: for this page */ } };
/** the names of the answers of a conversation in it, from its questions in their order */
export const namesIn = (qs: readonly string[]): string[] => qs.map((q, k) => `${q.replace(/\s+/g, ' ').trim().slice(0, 80)}#${qs.slice(k + 1).filter(y => y.replace(/\s+/g, ' ').trim() === q.replace(/\s+/g, ' ').trim()).length}`);
