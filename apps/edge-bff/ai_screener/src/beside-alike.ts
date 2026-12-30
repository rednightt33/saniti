/* What the chat beside a chart says of "cari kondisi serupa seperti ini" (EXEC UD1034, mockup of 2026-12-29): the other times of the stock that were like the days picked, with the shown indicators of the picked ones beside the period looked at; or
   the stocks whose newest candles are so. The finding is shared/alike.ts, on the chart for the first and in the service for the second. */
import { int, num, pct, price } from '../../shared/fmt.ts';
import { esc } from './view.ts';
import type { Reply, Row } from './api.ts';
import type { Likeness, Went } from '../../shared/chart-chat.ts';
import { d1, span } from './beside-chart.ts';

type Of<K extends Reply['kind']> = Extract<Reply, { kind: K }>;
const ID = (t: string, id: boolean) => id ? t.replace(/[.,]/g, c => c === '.' ? ',' : '.') : t, WORD: Record<number, [string, string]> = { 5: ['Lima', 'Five'] }, ARROW = { '-1': '↘', 0: '→', 1: '↗' } as Record<string, string>, SAID = { '-1': 'went down', 0: 'stayed level', 1: 'went up' } as Record<string, string>;
const median = (xs: number[]) => { const y = [...xs].sort((a, b) => a - b), n = y.length; return n % 2 ? y[n >> 1] : (y[n / 2 - 1] + y[n / 2]) / 2 }, tone = (v: number | null) => v === null || !v ? '' : v < 0 ? 'dn' : 'up';
const went = (x: Went) => `${esc(x.v)}<span class="ar" role="img" aria-label="${SAID[x.w]}">${ARROW[x.w]}</span>`, dot = (c: string, name: string) => `<span class="uc"><i class="rd" style="background:${esc(c)}"></i>${esc(name)}</span>`;
export const SHOWN = 6;
/** a day of a stock's chart, a candle with its time where candles were picked by it (a coin) */
const cut = (x: Likeness) => (k: string) => x.times ? k : k.slice(0, 10);

/** the sentence: how many times, and where the price stood after; or that there is none, and what parts the closest from it */
export function alikeSaid(x: Likeness | null, t: string, id: boolean): string {
  if (!x) return id ? `Hari yang dipilih belum punya semua angka dari indikator di chart ini, jadi tidak ada yang bisa dibandingkan.` : `The days picked have not every figure of the indicators on this chart, so nothing can be compared.`; const daily = x.from.length <= 10, K = cut(x), me = span(K(x.from), K(x.to), id), n = x.near.length, unit = (k: number) => daily ? id ? 'hari' : k === 1 ? 'day' : 'days' : id || k === 1 ? 'candle' : 'candles';
  if (!n) { const y = x.next; if (!y) return id ? `Chart ini terlalu pendek untuk mencari periode lain seperti ${me}.` : `This chart is too short to look for other times like ${me}.`; const k = x.by.findIndex(b => b.name === y.at), when = span(K(y.from), K(y.to), id), a = y.figs[k], b = x.figs[k], W = id ? { '-1': 'turun', 0: 'mendatar', 1: 'naik' } as Record<string, string> : { '-1': 'fell', 0: 'stayed level', 1: 'rose' } as Record<string, string>;
    return `<b>${id ? 'Tidak ada periode lain' : 'No other time'}</b> ${id ? `${esc(t)} yang serupa dengan ${me}. Yang paling dekat ${when}, tetapi ` : `of ${esc(t)} was like ${me}. The closest is ${when}, but `}${y.went && a.w !== b.w ? id ? `${esc(y.at)} ${W[a.w]}, bukan ${W[b.w]}.` : `${esc(y.at)} ${W[a.w]} there and ${W[b.w]} here.` : y.went ? id ? `${esc(y.at)} bergerak jauh berbeda.` : `${esc(y.at)} moved much more or less.` : id ? `rata-rata ${esc(y.at)} ${ID(esc(a.v), true)}, bukan ${ID(esc(b.v), true)}.` : `the average of ${esc(y.at)} was ${esc(a.v)}, not ${esc(b.v)}.`}` }
  const xs = x.near.map(p => p.later).filter((v): v is number => v !== null), up = xs.filter(v => v > 0).length, N = x.after, w = WORD[N]; return `<b>${int(n)} ${id ? 'periode' : n === 1 ? 'time' : 'times'}</b> ${id ? `${esc(t)} serupa dengan ${me}.` : `${esc(t)} was like ${me}.`}${xs.length ? id ? ` ${w?.[0] ?? N} ${unit(N)} sesudahnya harganya naik di ${up} dari ${xs.length}, median ${ID(pct(median(xs), 1), true)}.${xs.length < 30 ? ' Kasusnya sedikit, jadi belum bisa jadi patokan.' : ''}` : ` ${w?.[1] ?? N} ${unit(N)} later the price was up in ${up} of ${xs.length}, median ${pct(median(xs), 1)}.${xs.length < 30 ? ' These are few, so no yardstick yet.' : ''}` : ''}`;
}
/** what is compared, each in its colour on the chart */
export const comparedBy = (x: Likeness, more = ''): string => `<div class="un lk"><span>Compared by</span>${x.by.map(b => dot(b.color, b.name)).join('')}${more}</div>`;
/** the periods, the closest first; under them the figures of the picked one beside those of the period looked at, or of the closest where none is alike */
export function periods(x: Likeness, sel: number, all: boolean, more: (t: string) => string): string {
  const now = x.until, K = cut(x), when = (p: { from: string; to: string }) => span(K(p.from), K(p.to)) + (p.to.slice(0, 4) !== now.slice(0, 4) ? ` ${p.to.slice(0, 4)}` : ''), rows = all ? x.near : x.near.slice(0, SHOWN), at = x.near[sel] ?? x.next, unit = x.from.length <= 10 ? 'days' : 'candles';
  const one = x.near.length ? `<table class="t dy pd"><thead><tr><th>Period</th><th>In it</th><th>${x.after} ${unit} later</th></tr></thead><tbody>${rows.map((p, k) => `<tr data-k="p${k + 1}" tabindex="0"${k === sel ? ' class="lk-on" aria-current="true"' : ''}><td><i class="dot">${k + 1}</i><b>${when(p)}</b></td><td class="${tone(p.chg)}">${pct(p.chg, 1)}</td><td class="${tone(p.later)}">${p.later === null ? 'not yet' : pct(p.later, 1)}</td></tr>`).join('')}</tbody></table>${x.near.length > SHOWN ? more(all ? 'Show less' : `Show all ${int(x.near.length)}`) : ''}` : '';
  return `${one}${at ? `<table class="t why2${one ? '' : ' one'}"><thead><tr><th title="The average over the days, and where it went from their first quarter to their last">Average, where it went</th><th>Picked</th><th${one ? ' class="nth"' : ''}>${one ? sel + 1 : when(at)}</th></tr></thead><tbody>${x.by.map((b, k) => `<tr><td title="${esc(b.name)}"><b>${esc(b.name)}</b></td><td>${went(x.figs[k])}</td><td>${went(at.figs[k])}</td></tr>`).join('')}</tbody></table>` : ''}`;
}
/** how it was compared, and what was left out */
export function alikeNote(x: Likeness): string {
  const out = [...x.hidden.map(n => `${n} (hidden)`), ...x.bare.map(n => `${n} (no figure to compare)`)], short = out.length > 4 ? [...out.slice(0, 3), `${out.length - 3} more`] : out;
  return `${x.near.length ? 'Alike: every indicator shown on the chart was close.' : x.by.length > 1 ? 'Hide one of them on the chart and ask again to compare by the other' + (x.by.length > 2 ? 's' : '') + ' alone.' : ''}${short.length ? ` Left out: ${esc(short.join(', '))}.` : ''} Looked through ${d1(x.since.slice(0, 10), false, x.until)} – ${d1(x.until.slice(0, 10))}${x.late ? `, where ${esc(x.late)} has data` : ''}.`.trim();
}

/* ---- the stocks that look so now ---- */
export type LikeScreen = Of<'screen'> & { chart?: { other?: string[]; bare?: string[]; daily?: string[] } };
export const isLike = (r: Reply): r is LikeScreen => r.kind === 'screen' && !!r.ask.like?.span;
const amount = (v: number, u: string): string => { const m = /^Rp ?(\w*)$/.exec(u), a = Math.abs(v), n = num(a, u === '×' ? 2 : a >= 10 ? 0 : 1).replace(/\.0$/, ''); return m ? `${v < 0 ? '−' : ''}Rp ${n}${m[1]}` : `${v < 0 ? '−' : ''}${n}${u === '%' || u === '×' ? u : ''}` };
export function stocksSaid(r: LikeScreen, id: boolean): string {
  const l = r.ask.like!, S = l.span!, n = r.answer.match, days = l.of[0]?.tf === 'daily', end = r.answer.like?.until ?? r.dates?.price, to = end ? id ? ` (sampai ${d1(end, true)})` : ` (to ${d1(end)})` : '', me = span(S.from, S.to, id); if (!n) return id ? `<b>Tidak ada saham</b> yang ${S.n} ${days ? 'hari' : 'candle'} terakhirnya${to} seperti ${esc(l.t)} pada ${me}.` : `<b>No stock</b> looks over its last ${S.n} ${days ? 'days' : 'candles'}${to} as ${esc(l.t)} did ${me}.`;
  return id ? `<b>${int(n)} saham</b> dalam ${S.n} ${days ? 'hari' : 'candle'} terakhir${to} seperti ${esc(l.t)} pada ${me}.` : `<b>${int(n)} ${n === 1 ? 'stock looks' : 'stocks look'}</b> over the last ${S.n} ${days ? 'days' : 'candles'}${to} as ${esc(l.t)} did ${me}.`;
}
/** the names the figures have on the chart, where they are read with the chart's own settings */
export const nameOf = (r: LikeScreen, k: number, names: Map<string, string>): string => { const c = r.ask.like!.of[k], w = r.words.like?.figures[k]; return (!r.chart?.other?.includes(c.i) && names.get(c.i)) || w?.text || w?.head || c.i };
export function stocks(r: LikeScreen, names: Map<string, string>, face: (t: string) => string, all: boolean, more: (t: string) => string): string {
  const l = r.ask.like!, F = l.of.slice(0, 4), wide = F.length < 3, last = F.length < 4, units = l.of.map((_, k) => r.words.like?.figures[k]?.unit ?? ''), cell = (x: Row, k: number) => { const c = x.cells[l.of[k].id]; return c?.v == null ? '' : went({ v: amount(c.v, units[k]), w: c.went ?? 0 }) }, rows = all ? r.answer.rows : r.answer.rows.slice(0, SHOWN), own = r.answer.like?.row, when = span(l.span!.from, l.span!.to);
  const head = (k: number) => { const n = nameOf(r, k, names); return `<th title="${esc(n)}">${esc(n.replace(/^Price vs /, 'vs '))}</th>` }, figs = (x: Row) => F.map((_, k) => `<td>${cell(x, k)}</td>`).join('');
  return `<table class="t sk"><thead><tr><th>Stock</th>${last ? '<th>Last</th>' : ''}${wide ? '<th>1 day</th>' : ''}${F.map((_, k) => head(k)).join('')}</tr></thead><tbody>${own ? `<tr class="ref"><td>${face(l.t)}<b>${esc(l.t)}</b>${last ? '' : `<em>${when}</em>`}</td>${last ? `<td colspan="${wide ? 2 : 1}">${when}</td>` : ''}${figs(own)}</tr>` : ''}${rows.map(x => `<tr data-c="go" data-t="${esc(x.t)}" tabindex="0" title="${esc(x.name ?? '')}"><td>${face(x.t)}<b>${esc(x.t)}</b></td>${last ? `<td>${price(x.last)}</td>` : ''}${wide ? `<td class="${tone(x.chg)}">${pct(x.chg)}</td>` : ''}${figs(x)}</tr>`).join('')}</tbody></table>${r.answer.rows.length > SHOWN ? more(all ? 'Show less' : `Show all ${int(r.answer.rows.length)}`) : ''}`;
}
export function stocksNote(r: LikeScreen, names: Map<string, string>, picked: number | null): string {
  const l = r.ask.like!, other = (r.chart?.other ?? []).map(i => { const k = l.of.findIndex(c => c.i === i); return `${names.get(i) ?? i} is read here as ${r.words.like?.figures[k]?.text ?? i}` }), bare = (r.chart?.bare ?? []).map(i => names.get(i) ?? i);
  return ['Closest first. A press on a stock opens it in this chart.', l.of.length > 4 ? `${l.of.length - 4} more figures were compared and are close too.` : '', picked && picked > l.span!.n ? `Only the newest ${l.span!.n} of the ${picked} picked are compared.` : '', other.length ? `${esc(other.join('; '))}.` : '', r.chart?.daily?.length ? `Compared by the day: ${esc(r.chart.daily.map(i => names.get(i) ?? i).join(', '))} ${r.chart.daily.length > 1 ? 'have' : 'has'} no other candles.` : '', bare.length ? `Left out, for the Screener has no number of ${bare.length > 1 ? 'them' : 'it'}: ${esc(bare.join(', '))}.` : ''].filter(Boolean).join(' ');
}
