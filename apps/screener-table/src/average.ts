/* At what average price somebody bought and sold a stock (UD1013; the user 2026-12-29: "ini kenapa ya? apa karena di data kita blm ada" of a question for each broker's average price, then "Ok sure"): the rupiah of the trades over the shares
   of them, in the regular market, over the last so many broker days or between two days. The table has the rupiah alone, so it is worked out of the stock's own broker file (one.ts), whose lots stand on the prices' basis: a split in the
   stretch changes nothing once the publisher has decided its footing. Until then no price is told across it: lots of before and after are different shares (PRDA, 1 for 5 on 18 Dec 2026, "876" beside a price of 535; ERRORS M1814).

   It is told in a table of figures (figures.ts) and nowhere else: it is no condition of a screen, for that would need the files of every stock. No route of the connector has it (the user 2026-12-28: "Saya tidak mau data raw broker summary
   bisa ditarik melalui konektor."; tests/figures.test.ts holds that). */
import type { BrokerColumns } from '../../edge-bff/backtest/src/core/datafile.ts';
import type { Range } from './flows.ts';
import { usualDays } from './usual.ts';
import { MOST_TOGETHER, codesOf } from './sums.ts';
import { Refused, type Screener } from './screen.ts';

/** the id the model writes it by, in the figures of a table */
export const AVERAGE = 'avg_price';
export const CLASS: Record<string, string> = { Institutions: 'Institutional-heavy', Retail: 'Retail-heavy', Mixed: 'Mixed', Niche: 'Niche' };
/** whose average price: the clients of every broker, a type of broker, or one */
export const EACH = 'Every broker', WHO = ['Foreign', 'Domestic', ...Object.keys(CLASS), 'One broker', EACH] as const /* the last one is of a table by broker alone */;
/** the most days there are (without a word on them: usual.ts), and stocks told at once (each has a file of its own) */
export const MOST = 250, MOST_STOCKS = 150 /* a whole sector (137 the largest): 46 banks took 3.2 s and 25 MB for the moment, measured on 2026-12-30 (ERRORS M1771) */, AT_ONCE = 12;
/** what the rows of a table with average prices go by, where the question says so (ERRORS M1815): a column of the first of them, `farthest` the last price from the average buy on either side; `first`, the first figure */
export const SORTS = ['last_vs_buy', 'farthest', 'avg_buy', 'avg_sell', 'net', 'first'] as const;
export interface Average { who: (typeof WHO)[number]; /** of a type of broker or of one: whose clients */ clients?: 'Foreign' | 'Domestic'; br?: string; days?: number; dates?: { from: string; to: string } }

const show = (x: unknown) => JSON.stringify(x)?.slice(0, 60) ?? 'nothing', same = (a: unknown, b: string) => String(a).trim().toLowerCase() === b.toLowerCase();
/** checked as it comes from the model, a page or a history. `at`: the field a refusal names */
export function averageOf(x: any, S: Screener, at: string, /** of a table by broker */ by = false): Average {
  const no = (f: string, m: string): never => { throw new Refused(at + f, m) }, who = WHO.find(w => same(x?.who ?? 'Foreign', w)) ?? no('who', `who is ${show(x?.who)}. Whose average price: ${WHO.filter(w => w !== EACH).join(', ')}.`) as never, out: Average = { who }, whole = who === 'Foreign' || who === 'Domestic';
  if (who === EACH && !by) no('who', `The average price of every broker is told of one stock, with by "broker". Of all of them together write ${WHO.slice(0, 2).join(' or ')}.`);
  if (x.clients != null) { const c = (['Foreign', 'Domestic'] as const).find(y => String(x.clients).trim().toLowerCase().startsWith(y.toLowerCase())); if (!c && !/^all/i.test(String(x.clients))) no('clients', `clients is ${show(x.clients)}. Send "Foreign" or "Domestic", or leave it out for all of them.`); if (c && whole) { if (c !== who) no('clients', `${who} are the clients already. Leave clients out.`) } else if (c) out.clients = c }
  if (who === 'One broker') { const br = String(x.br ?? '').trim().toUpperCase().replace(/\s*\+\s*/g, '+'), codes = codesOf(br), known = new Set(((S.table.file.meta as any).brokers ?? []).map((b: any) => b.code)); if (!codes.length || codes.length > MOST_TOGETHER || new Set(codes).size < codes.length || !codes.every(b => known.has(b))) no('broker', `broker is ${show(x.br)}. One broker needs its two letters, for example "YP"; up to ${MOST_TOGETHER} put together as one are "AK+BK".`); out.br = br }
  if (x.dates != null) { rangeOf({ who, dates: x.dates }, S, at); out.dates = { from: x.dates.from, to: x.dates.to } } else { const n = x.days ?? usualDays(S); if (!Number.isInteger(n) || n < 1 || n > MOST) no('days', `The average price is told over 1 to ${MOST} trading days, and ${show(n)} are asked for.`); out.days = n } return out;
}
/** the broker days it is of */
export function rangeOf(a: Average, S: Screener, at = ''): Range {
  const W = S.flows; if (!W) throw new Refused(`${at}days`, 'The broker data is being prepared here. Ask again in a few minutes.'); const y = a.dates, iso = (d: unknown) => typeof d === 'string' && /^\d{4}-\d\d-\d\d$/.test(d);
  if (y) { if (!iso(y.from) || !iso(y.to) || y.from > y.to) throw new Refused(`${at}dates`, `dates is ${show(y)}. Send two days, the earlier first.`); const r = W.range(y.from < W.first ? W.first : y.from, y.to); if (!r) throw new Refused(`${at}dates`, `There is no trading day with broker data from ${y.from} to ${y.to}: the newest is ${W.last}.`); if (reach(r, S) > MOST) throw new Refused(`${at}dates`, `The average price goes back ${MOST} trading days. Take a later first day.`); return r }
  const r = W.ending(0, a.days!); if (!r) throw new Refused(`${at}days`, `The broker data starts on ${W.first}. Take fewer days.`); return r;
}
const ACTION: Record<string, string> = { STOCK_SPLIT: 'stock split', REVERSE_SPLIT: 'reverse split', BONUS_SHARE: 'bonus share issue', RIGHT_ISSUE: 'rights issue', STOCK_DIVIDEND: 'stock dividend' };
/** a corporate action between the first of these days and the newest price that the lots are not yet known to be on the right side of */
export function openIn(open: readonly { ex: string; type: string }[] | undefined, r: Range, now: string): { ex: string; name: string } | null { const a = open?.find(x => x.ex > r.from && x.ex <= (now > r.to ? now : r.to)); return a ? { ex: a.ex, name: ACTION[a.type] ?? a.type.toLowerCase().replaceAll('_', ' ') } : null }
/** how many broker days back its first day is */
export const reach = (r: Range, S: Screener): number => S.flows!.places({ from: r.from, to: S.flows!.last }).length;

/** Rp of both sides, and the average of each; null on a side nobody traded */
export interface Paid { bought: number; sold: number; buy: number | null; sell: number | null }
/** the shares of a lot */
const LOT = 100;
const paid = (s: Float64Array): Paid => ({ bought: s[0], sold: s[1], buy: s[2] ? s[0] / (s[2] * LOT) : null, sell: s[3] ? s[1] / (s[3] * LOT) : null });
/** each broker's rupiah and lots over the stretch, in the regular market, of the clients asked for */
function byBroker(R: BrokerColumns, r: { from: string; to: string }, clients?: string): Map<string, Float64Array> {
  const out = new Map<string, Float64Array>(), reg = R.boards.indexOf('Regular'), inv = clients ? R.investor_types.indexOf(clients) : -1;
  for (let k = 0; k < R.rows; k++) { const d = R.dates[R.D[k]]; if (d < r.from || d > r.to || R.M[k] !== reg || clients && R.I[k] !== inv) continue; const b = R.brokers[R.B[k]]; let s = out.get(b); if (!s) out.set(b, s = new Float64Array(4)); s[0] += R.BV[k]; s[1] += R.SV[k]; s[2] += R.BL[k]; s[3] += R.SL[k] } return out;
}
const sum = (xs: Iterable<Float64Array>): Float64Array => { const t = new Float64Array(4); for (const x of xs) x.forEach((y, k) => { t[k] += y }); return t };
export const averaged = (R: BrokerColumns, a: Average, r: { from: string; to: string }, classes: Record<string, string>): Paid => { const whole = a.who === 'Foreign' || a.who === 'Domestic', m = byBroker(R, r, whole ? a.who : a.clients); return paid(sum([...m].filter(([b]) => whole || (a.br ? codesOf(a.br).includes(b) : classes[b] === CLASS[a.who])).map(x => x[1]))) };
/** every broker of a stock, those that bought most on balance first */
export const everyBroker = (R: BrokerColumns, r: { from: string; to: string }, clients?: string, /** of one type alone, by its name in WHO */ type?: { who: string; classes: Record<string, string> }): { code: string; p: Paid; share: number }[] => { const m = byBroker(R, r, clients), all = sum(m.values())[0] + sum(m.values())[1]; return [...m].filter(([b]) => !type || !(type.who in CLASS) || type.classes[b] === CLASS[type.who]).map(([code, s]) => ({ code, p: paid(s), share: all ? 100 * (s[0] + s[1]) / all : 0 })).sort((a, b) => b.p.bought - b.p.sold - (a.p.bought - a.p.sold) || (a.code < b.code ? -1 : 1)) };

/* ---- its words ---- */
/** "Foreign", "Foreign via institutional brokers", "Broker YP" */
export function whoseT(a: Average): string { const of = a.br ? `${a.br.includes('+') ? 'brokers' : 'broker'} ${a.br}` : ({ Institutions: 'institutional brokers', Retail: 'retail brokers', Mixed: 'mixed brokers', Niche: 'niche brokers' } as Record<string, string>)[a.who]; return !of ? a.who : a.clients ? `${a.clients} via ${of}` : of[0].toUpperCase() + of.slice(1) }
/** as the subject of a sentence */
export function whose(a: Average, id: boolean): string { if (!id) { const t = whoseT(a); return a.who === 'Foreign' ? 'foreigners' : a.who === 'Domestic' ? 'domestic investors' : a.clients ? `${a.clients === 'Foreign' ? 'foreigners' : 'domestic investors'}${t.slice(a.clients.length)}` : a.br ? `broker ${a.br}` : t.toLowerCase() }
  const of = a.br ? `broker ${a.br}` : ({ Institutions: 'broker institusi', Retail: 'broker ritel', Mixed: 'broker campuran', Niche: 'broker niche' } as Record<string, string>)[a.who], who = (x: string) => x === 'Foreign' ? 'asing' : 'investor domestik'; return !of ? who(a.who) : a.clients ? `${who(a.clients)} lewat ${of}` : of }
