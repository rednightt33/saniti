/* The brokers that bought, or sold, each of some stocks most, by name (EXEC UD1089, the user 2026-12-30 of "Top 3 broker loadersnya untuk setiap ticker, investor type domestic": "harusnya ada nama broker X Y Z"; ERRORS M1816). A row a stock, a column for
   the first, the second and the third with its code and what it bought on balance, and the three together; in the regular market, of everybody, of foreigners or of domestic clients, through every broker or through one type of them.

   Beside it stand the brokers of one stock with their average prices (figures.ts) and those of several stocks added together (by-broker.ts). It is read off the sums on the disk (flows.ts), no stock's own file, so a whole sector costs what one stock does. The
   AI Screener and the Terminal's chat have it; the connector too since 2026-12-30 ("Konektor oke juga sih"), within the limits of given.ts: three names at most, and no stretch shorter than LEAST_DAYS. */
import { B, and, dayT } from './sheet-words.ts';
import { CLASS, rangeOf } from './average.ts';
import type { Range } from './flows.ts';
import { Refused, type Screener } from './screen.ts';
import { sideOf, type Side } from './sums.ts';
import { shortSpan } from './words.ts';
import { spoken } from '../../edge-bff/ai_screener/src/table-words.ts';

/** the id the model writes it by, in the figures of a table or the columns of a list */
export const TOPS = 'top_brokers';
export const USUAL_NAMES = 3, MOST_NAMES = 5, USUAL_DAYS = 5, MOST_DAYS = 250, MOST_TOPS = 2;
const TYPES = Object.keys(CLASS), BN = 1e9;
export interface Top { n: number; /** the largest net sellers, not the buyers */ low?: 1; clients?: 'Foreign' | 'Domestic'; /** one type of broker alone */ who?: string; days?: number; dates?: { from: string; to: string } }

const show = (x: unknown) => JSON.stringify(x)?.slice(0, 60) ?? 'nothing', same = (a: unknown, b: string) => String(a).trim().toLowerCase() === b.toLowerCase();
/** checked as it comes from the model, a page, a history or the connector. `at`: the field a refusal names */
export function topOf(x: any, S: Screener, at: string): Top {
  const no = (f: string, m: string): never => { throw new Refused(at + f, m) }, n = x?.n ?? USUAL_NAMES; if (!Number.isInteger(n) || n < 1 || n > MOST_NAMES) no('set', `count is ${show(n)}: how many brokers of each stock are named, 1 to ${MOST_NAMES}.`);
  const clients = x.clients == null || /^(all|every|semua)/i.test(String(x.clients)) ? undefined : (['Foreign', 'Domestic'] as const).find(y => String(x.clients).trim().toLowerCase().startsWith(y.toLowerCase())) ?? no('set', `clients is ${show(x.clients)}. Send "Foreign" or "Domestic", or leave it out for everybody.`) as never;
  const who = x.who == null || /^(all|every|semua)/i.test(String(x.who)) ? undefined : TYPES.find(w => same(x.who, w)) ?? no('set', `who is ${show(x.who)}. One type of broker: ${TYPES.join(', ')}; or leave it out for every broker. Foreigners and domestic investors are clients.`) as never;
  const out: Top = { n, ...(x.low ? { low: 1 } : {}), ...(clients ? { clients } : {}), ...(who ? { who } : {}) }; if (x.dates != null) { rangeOf({ who: 'Foreign', dates: x.dates }, S, at); return { ...out, dates: { from: x.dates.from, to: x.dates.to } } }
  const days = x.days ?? USUAL_DAYS; if (!Number.isInteger(days) || days < 1 || days > MOST_DAYS) no('set', `The brokers are told over 1 to ${MOST_DAYS} trading days, and ${show(days)} are asked for.`); rangeOf({ who: 'Foreign', days }, S, at); return { ...out, days };
}
/** as the model writes one, in set: "count=3", "side=buyers", "clients=Domestic", "who=Retail", "window=5 days" */
export function saidTop(x: { set?: string[] | null; broker?: string | null; dates?: string | null }, at: string): Record<string, unknown> {
  const out: Record<string, unknown> = {}; if (x.broker) throw new Refused(`${at}broker`, `${TOPS} names the brokers itself: write broker null. For ${x.broker} alone take FL23, or ${'avg_price'} with "who=One broker".`);
  for (const [k, y] of (Array.isArray(x.set) ? x.set : []).entries()) { const [, key, word] = /^\s*(\w+)\s*=\s*(.*?)\s*\*?\s*$/.exec(String(y)) ?? [], num = /^(\d+)\b/.exec(word ?? '')?.[1];
    if (key === 'count' && num) out.n = Number(num); else if (key === 'side' && /^(buy|sell)/i.test(word)) { if (/^sell/i.test(word)) out.low = 1 } else if (key === 'clients' || key === 'investor') out.clients = word; else if (key === 'who' || key === 'group' || key === 'type') { if (/^(foreign|domestic)/i.test(word)) out.clients = word; else out.who = word }
    else if ((key === 'window' || key === 'period') && num) out.days = Number(num) * (/month|bulan/i.test(word) ? 21 : /week|minggu/i.test(word) ? 5 : /year|tahun/i.test(word) ? 245 : 1); else if (key !== 'board') throw new Refused(`${at}set[${k}]`, `${TOPS} has count, side, clients, who and window: "count=3", "side=buyers" or "side=sellers", "clients=Domestic", "who=Retail", "window=5 days". ${show(y)} is none of them.`) }
  if (x.dates) { const [, from, to] = /^\s*(\d{4}-\d\d-\d\d)\s*(?:\.\.|to|until)\s*(\d{4}-\d\d-\d\d)\s*$/.exec(String(x.dates)) ?? []; if (!from) throw new Refused(`${at}dates`, `dates is ${show(x.dates)}. Write two days, the earlier first: "2026-12-01..2026-12-23".`); out.dates = { from, to }; delete out.days } return out;
}
/** the settings as the model wrote them, for the next question */
export const tellTop = (t: Top) => ({ i: TOPS, f: 'n1', set: [`count=${t.n}`, `side=${t.low ? 'sellers' : 'buyers'}`, ...(t.clients ? [`clients=${t.clients}`] : []), ...(t.who ? [`who=${t.who}`] : []), ...(t.days ? [`window=${t.days} days`] : [])], broker: null, dates: t.dates ? `${t.dates.from}..${t.dates.to}` : null });
export const spanOfTop = (t: Top, S: Screener): Range => rangeOf({ who: 'Foreign', ...(t.dates ? { dates: t.dates } : { days: t.days! }) }, S);

/** the first of each stock by its place: the code and the rupiah on balance, the largest first; fewer where fewer stand on that side */
export function topsOf(S: Screener, t: Top, ks: readonly number[]): Map<number, [string, number][]> {
  const W = S.flows; if (!W) throw new Refused('brokers', 'The broker data is being prepared here. Ask again in a few minutes.'); const r = spanOfTop(t, S), sides: Side[] = t.clients ? [t.clients === 'Foreign' ? 'F' : 'D'] : ['F', 'D'], classes = t.who ? S.classes() : {}, way = t.low ? -1 : 1, out = new Map<number, [string, number][]>(ks.map(k => [k, []]));
  for (const code of W.codes()) { if (t.who && classes[code] !== CLASS[t.who]) continue; const net = S.netOf(sides.map(x => sideOf(code, x)), r, t.dates ? 0 : t.days!); for (const k of ks) { const v = net[k] * way; if (!(v > 0)) continue; const xs = out.get(k)!; let j = xs.length; while (j > 0 && (xs[j - 1][1] * way < v || xs[j - 1][1] * way === v && xs[j - 1][0] > code)) j--; if (j < t.n) { xs.splice(j, 0, [code, net[k]]); if (xs.length > t.n) xs.pop() } } }
  return out;
}

/* ---- its words ---- */
const TYPE_ID: Record<string, string> = { Institutions: 'institusi', Retail: 'ritel', Mixed: 'campuran', Niche: 'niche' }, TYPE_EN: Record<string, string> = { Institutions: 'institutional', Retail: 'retail', Mixed: 'mixed', Niche: 'niche' }, cap = (t: string) => t[0].toUpperCase() + t.slice(1);
const lasts = (t: Top, r: Range, now: string) => t.dates ? shortSpan(r, now) : `${r.sessions} ${r.sessions === 1 ? 'day' : 'days'}`;
/** over its columns: "Domestic buyers, 5 days" */
export const headT = (t: Top, r: Range, now: string): string => `${cap(`${t.clients ? `${t.clients.toLowerCase()} ` : ''}${t.low ? 'sellers' : 'buyers'}`)}${t.who ? ` via ${TYPE_EN[t.who]} brokers` : ''}, ${lasts(t, r, now)}`;
/** its chip: "Top 3 buying brokers, domestic clients (5 days)" */
export const topT = (t: Top, S: Screener): string => `Top ${t.n} ${t.low ? 'selling' : 'buying'} ${t.who ? `${TYPE_EN[t.who]} ` : ''}${t.n === 1 ? 'broker' : 'brokers'}${t.clients ? `, ${t.clients.toLowerCase()} clients` : ''} (${lasts(t, spanOfTop(t, S), (S.table.file.meta.price ?? '') as string)})`;
export const noteT = (t: Top, r: Range, now: string): string => `${t.low ? 'Sold minus bought' : 'Bought minus sold'} through each ${t.who ? `${TYPE_EN[t.who]} ` : ''}broker${t.clients ? ` for ${t.clients.toLowerCase()} clients` : ''}, regular market, ${shortSpan(r, now)}. A broker trades for its clients: it does not say who they are.`;
/** "Rp 164.3M", "−Rp 1.7B", of billions */
export const amountT = (v: number): string => { const a = Math.abs(v); return `${v < 0 ? '−' : ''}Rp ${a >= 1 ? `${a.toFixed(1)}B` : a >= 1e-3 ? `${(a * 1e3).toFixed(1)}M` : Math.round(a * 1e9).toLocaleString('en-US')}` };
export const PLACE = ['1st', '2nd', '3rd', '4th', '5th'];
/** what the table says of all its stocks: the names that come back, and the largest of them */
export function saysTops(t: Top, r: Range, rows: readonly { t: string; xs: readonly [string, number][] }[], now: string, id: boolean): string {
  const over = r.sessions === 1 ? id ? `Pada ${dayT(r.to, true, now)}` : `On ${dayT(r.to, false, now)}` : id ? `Dalam ${r.sessions} hari sampai ${dayT(r.to, true, now)}` : `Over the ${r.sessions} days to ${dayT(r.to, false, now)}`, side = id ? `${t.low ? 'penjual' : 'pembeli'}${t.clients ? t.clients === 'Foreign' ? ' asing' : ' domestik' : ''}` : `${t.clients ? `${t.clients.toLowerCase()} ` : ''}${t.low ? 'sellers' : 'buyers'}`;
  const broker = `broker${t.who ? ` ${(id ? TYPE_ID : TYPE_EN)[t.who]}` : ''}`, sum = (v: number) => spoken(Math.abs(v) / BN, 'Rp B', id, false), had = rows.filter(x => x.xs.length); if (!had.length) return id ? `${over}, tidak ada ${broker} yang ${t.low ? 'menjual' : 'membeli'} bersih${rows.length === 1 ? ` ${rows[0].t}` : ''}.` : `${over}, no ${t.who ? `${TYPE_EN[t.who]} ` : ''}broker was a net ${t.low ? 'seller' : 'buyer'}${rows.length === 1 ? ` of ${rows[0].t}` : ''}.`;
  if (rows.length < 3) return `${over}, ${had.map(x => id ? `${broker} ${side} terbesar ${B(x.t)}: ${and(x.xs.map(([c, v]) => `${B(c)} (${sum(v)})`), id)}` : `the largest ${side} of ${B(x.t)}: ${and(x.xs.map(([c, v]) => `${B(c)} (${sum(v)})`), id)}`).join('; ')}.`;
  const many = new Map<string, number>(); for (const x of had) for (const [c] of x.xs) many.set(c, (many.get(c) ?? 0) + 1); const often = [...many].filter(x => x[1] > 1).sort((x, y) => y[1] - x[1] || (x[0] < y[0] ? -1 : 1)).slice(0, 2), first = had.map(x => [x.t, ...x.xs[0]] as const).sort((x, y) => Math.abs(y[2]) - Math.abs(x[2]))[0];
  const largest = id ? `${t.low ? 'Jual' : 'Beli'} bersih terbesar: ${B(`${first[0]} lewat ${first[1]}`)}, ${sum(first[2])}.` : `The largest net ${t.low ? 'selling' : 'buying'}: ${B(`${first[0]} through ${first[1]}`)}, ${sum(first[2])}.`; if (!often.length) return `${over}, ${largest[0].toLowerCase()}${largest.slice(1)}`;
  const names = often.map(([c, n], k) => `${B(c)} (${k ? `${n} ${id ? 'saham' : 'stocks'}` : `${n} ${id ? 'dari' : 'of'} ${rows.length} ${id ? 'saham' : 'stocks'}`})`); return id ? `${over}, ${broker} yang paling sering masuk ${t.n} ${side} terbesar: ${and(names, id)}. ${largest}` : `${over}, the ${broker} most often among the ${t.n} largest ${side}: ${and(names, id)}. ${largest}`;
}
