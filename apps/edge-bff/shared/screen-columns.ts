/* The columns a person chooses beside the stocks of a screen (UD1033, UD1031, the user 2026-12-29: "sepertinya kita perlu tambah kolom more", "Bangun dengan menu A"): one list and one way to name and write a column, for the
   Screener's service (apps/screener-table src/screen.ts `cols`), the Screener's page and the AI Screener's. A column filters nothing. It is one of the row's own (OWN: every row has it) or a figure of the catalog with its settings, or one of its indicators without a number, told in words (EXEC UD1173).
   MENU is what the Columns menus offer beside a search of every indicator; an indicator the catalog does not hold is left out of it. Settings are named by the words of their choices, never by their place in a list, so a new catalog moves none. */
import { cls, int, millions, num, pct, rp } from './fmt.ts';

/** the row's own: [as the menu and a chip say it, the head of its column] */
export const OWN = { last: ['Last price', 'Last'], d1: ['Change over 1 day', '1 day'], d5: ['Change over 5 days', '5 days'], line: ['Price line, 30 days', '30 days'], vol: ['Volume against its usual', 'Volume'], adv: ['Value traded a day', 'Value a day'],
  sector: ['Sector', 'Sector'], industry: ['Industry', 'Industry'], cap: ['Market capitalisation', 'Market cap'] } as const;
export type Own = keyof typeof OWN;

type Param = { k: string; l: string; d: number; o: { t: string; b?: unknown }[] };
export interface Indicator { id: string; n: string; h: string; f: { k: string; kind: string; l: string; u?: string; /** it compares two lengths: a column holds one */ two?: unknown }[]; p: Param[] }
export interface Figure { i: string; f: string; p: Record<string, number>; br?: string; tf?: string; sh?: number; /** a setting by a number none of its choices has, beside the nearest of them */ x?: Record<string, number>; dates?: unknown; with?: unknown }
/** the figures every row has already, by their indicator: asked for as a column they are that one */
const SAME: Record<string, Own> = { last: 'last', chg_1d_pct: 'd1', adv20_idr: 'adv', cap: 'cap', vol_ratio: 'vol' }, DAYS: Record<string, Own> = { 1: 'd1', 5: 'd5' };
export function ownOf(c: Figure, i: Indicator): Own | null {
  if (c.sh || c.x || c.dates || c.with || (c.tf ?? 'daily') !== 'daily') return null; if (SAME[c.i]) return SAME[c.i];
  return c.i === 'I17' ? DAYS[i.p[0].o[c.p[i.p[0].k] ?? i.p[0].d].t] ?? null : null;
}

export const GROUPS = ['Price & volume', 'Technical', 'Foreign & brokers', 'Company'] as const;
/** `t` and `h`: the name in the menu and the head, where {setting} is the choice it stands on, {setting!} that choice as the catalog writes it; `set`: the choices it starts with, where these are not the indicator's own */
export type Entry = { g: (typeof GROUPS)[number] } & ({ own: Own } | { i: string; f: string; set?: Record<string, string>; t: string; h: string; sub?: string; w: string });
export const MENU: readonly Entry[] = [
  { g: 'Price & volume', own: 'd5' },
  { g: 'Price & volume', i: 'I17', f: 'n1', set: { period: '21' }, t: 'Change over {period}', h: '{period}', w: 'The change of the price over these trading days' },
  { g: 'Price & volume', i: 'I17', f: 'n1', set: { period: '63' }, t: 'Change over {period}', h: '{period}', w: 'The change of the price over these trading days' },
  { g: 'Price & volume', i: 'hi52', f: 'n1', set: { period: '52 weeks' }, t: 'From the {period} high', h: 'From high', sub: '{period!}', w: 'How far the price is below its highest price: 0% is at the high' },
  { g: 'Price & volume', own: 'line' }, { g: 'Price & volume', own: 'vol' },
  { g: 'Technical', i: 'I13', f: 'n1', t: 'RSI {period}', h: 'RSI {period}', w: 'Under 30 is often called oversold, over 70 overbought' },
  { g: 'Technical', i: 'I01', f: 'n1', set: { period: '50' }, t: 'Price vs SMA {period}', h: 'vs SMA {period}', w: 'How far the price is above or below its average of these days' },
  { g: 'Technical', i: 'I01', f: 'n1', set: { period: '200' }, t: 'Price vs SMA {period}', h: 'vs SMA {period}', w: 'How far the price is above or below its average of these days' },
  { g: 'Technical', i: 'I31', f: 'n1', t: 'Daily range (ATR %)', h: 'Daily range', w: 'How far the price usually moves in a day, in % of the price' },
  { g: 'Technical', i: 'rs', f: 'n1', set: { period: '1 month' }, t: 'Gain vs IHSG, {period}', h: 'vs IHSG', sub: '{period}', w: 'The gain less that of IHSG, in points' },
  { g: 'Foreign & brokers', i: 'fnet', f: 'n1', set: { window: '5 days' }, t: 'Foreign net buying, {window}', h: 'Foreign net', sub: '{window}', w: 'What foreign investors bought less what they sold, in rupiah' },
  { g: 'Foreign & brokers', i: 'FL26', f: 'n1', t: '{who} days in a row', h: '{who} streak', w: 'On how many days in a row they bought more than they sold; below 0 they sold more' },
  { g: 'Foreign & brokers', i: 'FL24', f: 'n1', set: { top: 'Top 3', window: '5 days' }, t: '{top} buyers less sellers', h: '{top} net', sub: '{window}', w: 'What the biggest buyers took less what the biggest sellers gave, in % of the value traded' },
  { g: 'Company', own: 'sector' }, { g: 'Company', own: 'industry' }, { g: 'Company', own: 'cap' },
];
/** a stretch of trading days as a person says it */
const SPAN: Record<string, string> = { 21: '1 month', 63: '3 months', 126: '6 months', 252: '1 year' };
const said = (c: Figure, p: Param): string => { const o = p.o[c.p[p.k] ?? p.d]; return o.b ? c.br || o.t : c.i === 'I17' ? SPAN[o.t] ?? `${o.t} day${o.t === '1' ? '' : 's'}` : c.i === 'hi52' ? o.t.replace(/^(\d+) (day|week|month)s?$/, '$1-$2') : o.t };
export interface Named { t: string; h: string; sub: string }
/** the names of a figure the menu has, on whatever choices it stands; null for any other, and on other candles: the service names it by the catalog's own words */
export function named(c: Figure, i: Indicator): Named | null {
  const e = MENU.find((x): x is Extract<Entry, { i: string }> => 'i' in x && x.i === c.i && x.f === c.f); if (!e || c.sh || c.dates || c.with || (c.tf ?? 'daily') !== 'daily') return null;
  const used = new Set<string>(), fill = (t: string) => t.replace(/\{(\w+)(!?)\}/g, (_, k, raw) => { const p = i.p.find(p => p.k === k); used.add(k); return p ? raw ? p.o[c.p[k] ?? p.d].t : said(c, p) : '' }), t = fill(e.t), h = fill(e.h), sub = e.sub ? fill(e.sub) : '';
  // a choice the names do not hold is told where it is not the usual one
  const own = i.p.filter(p => p.k in c.p && !used.has(p.k) && p.o[c.p[p.k]].t !== (e.set?.[p.k] ?? p.o[p.d].t)).map(p => said(c, p));
  return { t: [t, ...own].join(', '), h, sub: [sub, ...own].filter(Boolean).join(', ') };
}

/** a figure as a word a browser keeps: "I01.n1?period=50"; with a broker, on other candles, with a number of its own or between two days "&br=YP", "&tf=4h", "&x.top=6", "&dates=2026-11-02..2026-11-27". A choice that is the indicator's own first one is written too: that one may change */
export const keyOf = (c: Figure, i: Indicator): string => `${c.i}.${c.f}?${[...i.p.map(p => [p.k, p.o[c.p[p.k] ?? p.d].t]), ...(c.br ? [['br', c.br]] : []), ...(c.tf && c.tf !== 'daily' ? [['tf', c.tf]] : []), ...Object.entries(c.x ?? {}).map(([k, v]) => [`x.${k}`, String(v)]), ...(c.dates ? [['dates', Object.values(c.dates).slice(0, 2).join('..')]] : [])].map(([k, v]) => `${k}=${encodeURIComponent(v)}`).join('&')}`;
/** the figure such a word is; null where the catalog has no such indicator, filter or choice any more */
export function figureOf(key: string, by: Map<string, Indicator>): Figure | null {
  const m = /^(\w+)\.(\w+)\?(.*)$/.exec(key), i = m && by.get(m[1]), f = i && i.f.find(f => f.k === m![2]); if (!m || !i || !f || f.two) return null; const q = new Map(m[3].split('&').filter(Boolean).map(x => { const [k, v] = x.split('='); return [k, decodeURIComponent(v ?? '')] as const })), p: Record<string, number> = {};
  for (const x of i.p) { const t = q.get(x.k), n = t === undefined ? x.d : x.o.findIndex(o => o.t === t); if (n < 0) return null; p[x.k] = n }
  const own = [...q].flatMap(([k, v]) => k.startsWith('x.') && k.slice(2) in p && Number(v) > 0 ? [[k.slice(2), Number(v)]] : []), at = /^(\d{4}-\d\d-\d\d)\.\.(\d{4}-\d\d-\d\d)$/.exec(q.get('dates') ?? '');
  return { i: i.id, f: m[2], p, ...(q.get('br') ? { br: q.get('br')! } : {}), ...(q.get('tf') ? { tf: q.get('tf')! } : {}), ...(own.length ? { x: Object.fromEntries(own) } : {}), ...(at ? { dates: { from: at[1], to: at[2] } } : {}) };
}
/** an entry of the menu as the figure it starts with; null where the catalog does not hold it */
export function startOf(e: Extract<Entry, { i: string }>, by: Map<string, Indicator>): Figure | null { const i = by.get(e.i); return i ? figureOf(`${e.i}.${e.f}?${Object.entries(e.set ?? {}).map(([k, v]) => `${k}=${encodeURIComponent(v)}`).join('&')}`, by) : null }
/** any indicator as a column: its own first number on its usual choices; none where it has no number. A broker's figure starts with the choice that needs no broker, where there is one */
export function firstOf(i: Indicator & { d?: string }): Figure | null { const f = i.f.find(f => f.kind === 'number' && f.k === i.d) ?? i.f.find(f => f.kind === 'number'); return f ? { i: i.id, f: f.k, p: Object.fromEntries(i.p.map(p => [p.k, p.o[p.d].b ? Math.max(0, p.o.findIndex(o => !o.b)) : p.d])) } : null }

const RUPIAH: Record<string, number> = { 'Rp T': 1e12, 'Rp B': 1e9, 'Rp M': 1e6 };
/** what the service tells of a column beside the answer: its names, its unit, and whether its figure can be below nothing, which then takes a sign and the colours of up and down */
export interface ColTold { id: string; /** of the condition it stands beside, with the same settings: that one's chip tells it and changes it */ of?: string; own?: Own; off?: 1; text: string; head: string; sub: string; unit: string; whole?: 1; signed?: 1; /** its cells are words, not figures (apps/screener-table src/word-cells.ts) */ word?: 1 }
/** a figure of a column as text, in its unit */
export function told(v: number | null | undefined, c: Pick<ColTold, 'unit' | 'whole' | 'signed'>): string {
  if (v == null || !Number.isFinite(v)) return '—'; const u = c.unit, a = Math.abs(v), up = c.signed && v > 0 ? '+' : '';
  if (RUPIAH[u]) return rp(v * RUPIAH[u]); if (u === 'Rp') return a >= 1e6 ? rp(v) : num(v, a < 10 && !Number.isInteger(v) ? 1 : 0) /* "2.7": a usual move of a stock of Rp 50 */; if (!u && a >= 1e6) return up + millions(v); if (u === '%') return c.signed ? pct(v) : `${num(v, 1)}%`; if (u === 'pts') return up + num(v, 1); if (u === '×') return `${num(v, 2)}×`;
  if (u === 'days') return `${up}${int(v)} ${Math.round(a) === 1 ? 'day' : 'days'}`; if (c.whole || /^(brokers|lots|shares)$/.test(u)) return up + int(v); return up + num(v, a >= 1000 ? 0 : a >= 10 ? 1 : a >= 1 ? 2 : 3);
}
export const toneOf = (v: number | null | undefined, c: Pick<ColTold, 'signed'>): string => c.signed ? cls(v) : '';
