/* Broker inventory: what each broker built up or let go of in one stock, a line a broker under the candles (EXEC UD1151, the user 2026-12-31: "di bawahnya [...] adalah indikator flow-nya. Misalkan broker inventory kah [...] value-nya sudah ada
   di terminal, kita tinggal display saja"). The lines are the Terminal's own indicator (FL23): its formula and its market. Where no broker is named they are those that bought and sold most since that day, for that is what is asked: the Terminal's own pick is those that move the
   price, and left out the second largest buyer. Its number in a list ("Position") adds up the three largest over some days and
   is another thing, so the question is known here by its word and not from the model's choice of a filter. Asked for remarks, the days on which one of them traded most are marked. */
import { computeFlow, flowRows } from '../../edge-bff/terminal/src/calc/flow.ts';
import { spanT } from '../../edge-bff/ai_screener/src/measure-words.ts';
import { price } from '../../edge-bff/shared/fmt.ts';
import { codesIn } from './gives.ts';
import { DAY } from './keys.ts';
import { inDigits } from './said-in.ts';
import { afterwards, bare, wentT, type Mark1 } from './remarks.ts';
import { DAYS_BACK, draw, drawable, fetchFor, type Drawing, type Line } from './panes.ts';
import { Refused, type Cond, type Screener } from './screen.ts';

/** the Terminal's indicator */
const ID = 'FL23';
/** without a day in the question: three months, as what brokers hold is told (held-period.ts); lines one panel can hold apart; days marked */
const USUAL = 60, EACH_SIDE = 3, MOST_LINES = 2 * EACH_SIDE, MARKED = 3, FARTHEST = 250;
export interface Inventory { /** the first day it is added up from */ from?: string; /** the brokers named */ codes?: string[] }
const WORD = /\binvent(?:or(?:y|ies|i|inya)|aris(?:nya)?)\b/i, MONTHS: Record<string, number> = { jan: 1, feb: 2, mar: 3, apr: 4, mei: 5, may: 5, jun: 6, jul: 7, agu: 8, ags: 8, aug: 8, sep: 9, okt: 10, oct: 10, nov: 11, des: 12, dec: 12 };
const SINCE = /\b(?:sejak|dari|mulai|since|from)\s+(?:(?:tgl|tanggal|awal|bulan)\.?\s+)*(?:(\d{1,2})\s+)?(jan|feb|mar|apr|mei|may|jun|jul|agu|ags|aug|sep|okt|oct|nov|des|dec)[a-z]*(?:\s+(\d{4}))?/i, BACK = /\b(\d{1,3})\s*(hari|hr|days?|minggu|weeks?|bulan|bln|months?)\b/i;
/** whether brokers' inventory is asked for */
export const inventoryIn = (q: string): boolean => WORD.test(q);
/** the day a question counts from ("dari 1 Okt", "sejak November", "20 hari terakhir"), as a day there are prices of */
export function sinceIn(q: string, days: readonly string[]): string | undefined {
  const t = inDigits(q), now = days.at(-1) ?? '', pad = (n: number) => String(n).padStart(2, '0'), at = (d: string) => days.find(x => x >= d), m = SINCE.exec(t);
  if (m) { const mo = MONTHS[m[2].toLowerCase()], day = pad(Math.min(31, Math.max(1, Number(m[1] ?? 1)))), y = Number(now.slice(0, 4)), of = (yy: number) => `${yy}-${pad(mo)}-${day}`; return at(m[3] ? of(Number(m[3])) : of(y) > now ? of(y - 1) : of(y)) }
  const n = BACK.exec(t); if (!n) return undefined; const k = Number(n[1]) * (/^(?:hari|hr|day)/i.test(n[2]) ? 1 : /^(?:minggu|week)/i.test(n[2]) ? 5 : 21); return k > 1 ? days[Math.max(0, days.length - k)] : undefined;
}
/** the request of a question for it, of the day the model wrote or the question says */
export function inventoryOf(q: string, S: Screener, written?: string | null): Inventory { const days = S.bars?.days ?? [], from = /^\d{4}-\d\d-\d\d$/.test(written ?? '') && days.length && written! <= days.at(-1)! ? days.find(d => d >= written!) : sinceIn(q, days), codes = [...new Set(codesIn(q, S))].slice(0, MOST_LINES); return { ...(from ? { from } : {}), ...(codes.length ? { codes } : {}) } }
/** The inventory above gone on from with other brokers or from another day, and nothing else said: "highlight ZP", "kalau dari 1 Nov?" */
export function goneOn(q: string, S: Screener, was: Inventory): Inventory | null { const x = inventoryOf(q, S); if (!x.from && !x.codes) return null; const rest = q.replace(/\b[A-Z]{2}\b/g, ' ').replace(new RegExp(SINCE.source, 'gi'), ' ').replace(new RegExp(BACK.source, 'gi'), ' ').replace(WORD, ' ').replace(/\b(?:terakhir|last|and|dan|only|for)\b/gi, ' '); return bare(rest) ? { ...was, ...x } : null }
/** a request checked */
export function checked(x: any, S: Screener): Inventory { const no = (m: string): never => { throw new Refused('table.inventory', m) }; if (!x || typeof x !== 'object') no('inventory is {"from": a day, "codes": broker codes}.'); if (x.from !== undefined && !/^\d{4}-\d\d-\d\d$/.test(String(x.from))) no('from is a day, "2026-10-01".'); const known = S.classes() as Record<string, string>, codes = Array.isArray(x.codes) ? x.codes.map(String) : []; if (codes.length > MOST_LINES || codes.some((b: string) => !Object.hasOwn(known, b))) no(`codes are at most ${MOST_LINES} brokers there are.`); return { ...(x.from ? { from: x.from } : {}), ...(codes.length ? { codes } : {}) } }
/** the figure it stands as in a request */
export const figureOf = (S: Screener): Cond => { const i = S.ind(ID) as any; return { ...S.ask({ lone: 1, conds: [{ id: 'f1', i: ID, f: i.d, op: 'gt', v: 0, v2: null, n: 1, p: Object.fromEntries(i.p.map((p: any) => [p.k, p.d])) }], uni: {} }).conds[0], id: 'f1' } };

const lots = (v: number, id: boolean): string => { const a = Math.abs(v), [k, w, d] = a >= 999500 ? [1e6, id ? 'juta lot' : 'million lots', 2] : a >= 1e4 ? [1e3, id ? 'ribu lot' : 'thousand lots', 0] : [1, id ? 'lot' : 'lots', 0] as [number, string, number], t = k === 1 ? price(Math.round(a)) : (a / (k as number)).toFixed(d as number); return `${id ? t.replace(/[.,]/g, c => c === '.' ? ',' : '.') : t} ${w}` }, B = (t: string) => `<b>${t}</b>`;
/** The chart of it with its sentence; null where its broker data is not there */
export async function inventory(S: Screener, t: string, x: Inventory, remark: boolean): Promise<{ drawing: Drawing; says: Record<'id' | 'en', string>; from: string } | null> {
  const c = figureOf(S), r = drawable(S, c); if (!r || !S.bars) return null; const D = S.bars.bars(t, undefined, true).dates, N = D.length, first = x.from ? D.findIndex(d => d >= x.from!) : Math.max(0, N - USUAL); if (first < 0) return null;
  const back = Math.min(FARTHEST, Math.max(DAYS_BACK, N - first + 5)), { bars, traded } = await fetchFor(S, t, [r], DAY, back), { drawing } = draw(S, t, [r], DAY, bars, traded, false, N - first + 5 > DAYS_BACK ? D[Math.max(first, N - FARTHEST)] : undefined), R = traded?.rows as any; if (!drawing || !R?.dates.length) return null;
  // the Terminal's formula on the candles shown, from the day it is asked from or the first there is broker data of
  const days = drawing.d, from = [days[0], R.dates[0], D[first]].sort().at(-1)!, at = new Map(days.map((d, k) => [d, k])), rows = flowRows(Array.from({ length: R.D.length }, (_, j) => ({ d: R.dates[R.D[j]], b: R.brokers[R.B[j]], i: R.investor_types[R.I[j]], m: R.boards[R.M[j]], bv: R.BV[j], sv: R.SV[j], bl: R.BL[j], sl: R.SL[j] })), days.length, d => at.get(d) ?? -1);
  const net = new Map<string, number>(), regular = R.boards.indexOf('Regular'); if (!x.codes) for (let j = 0; j < R.D.length; j++) if (R.M[j] === regular && R.dates[R.D[j]] >= from && at.has(R.dates[R.D[j]])) net.set(R.brokers[R.B[j]], (net.get(R.brokers[R.B[j]]) ?? 0) + R.BL[j] - R.SL[j]);
  const order = [...net].sort((p, q) => q[1] - p[1] || (p[0] < q[0] ? -1 : 1)), codes = x.codes ?? [...order.filter(y => y[1] > 0).slice(0, EACH_SIDE), ...order.filter(y => y[1] < 0).slice(-EACH_SIDE)].map(y => y[0]); if (!codes.length) return null;
  const out = computeFlow(ID, { rows, dates: days, close: drawing.c, volume: days.map(() => null), insider: [], classification: S.classes() as any } as any, { brokers: codes, start: from } as any), end = Math.max(...Object.values(out).map(v => (v as (number | null)[]).findLastIndex(y => y !== null)), 0);
  const all = Object.entries(out).map(([b, v]) => ({ b, v: (v as (number | null)[]).map((y, k) => k > end ? null : y) })).filter(l => l.v.some(y => y !== null)).slice(0, MOST_LINES).sort((p, q) => q.v[end]! - p.v[end]!); if (!all.length) return null;
  const pane = { k: 0, i: ID, n: 'Broker inventory', s: `net lots since ${spanT(from, from, false, days.at(-1)!)}`, tf: DAY, u: 'lots', lines: all.map((l): Line => ({ n: l.b, r: 'line', v: l.v })), guides: [0], ...(end < days.length - 1 ? { to: days[end] } : {}) }, shown: Drawing = { ...drawing, over: [], panes: [pane] };
  const say = (id: boolean): string => { const up = all.filter(l => l.v[end]! > 0), down = all.filter(l => l.v[end]! < 0).reverse(), list = (xs: typeof all) => xs.map((l, k) => `${k ? `${l.b} ${lots(l.v[end]!, id)}` : B(`${l.b} ${lots(l.v[end]!, id)}`)}`).join(', '); return `${B(t)}, ${id ? 'sejak' : 'since'} ${spanT(from, from, id, days.at(-1)!)}: ${[up.length ? `${id ? x.codes ? 'menumpuk' : 'paling banyak menumpuk' : x.codes ? 'built up' : 'built up most'} ${list(up)}` : '', down.length ? `${id ? x.codes ? 'melepas' : 'paling banyak melepas' : x.codes ? 'let go of' : 'let go of most'} ${list(down)}` : ''].filter(Boolean).join('; ') || (id ? 'tidak ada yang berubah' : 'nothing changed')}.` };
  return { drawing: remark ? withDays(shown, all) : shown, says: { id: say(true), en: say(false) }, from };
}
/** the days on which one of these brokers bought or sold most, the largest first, each day once */
function withDays(D: Drawing, all: { b: string; v: (number | null)[] }[]): Drawing {
  const moves = all.flatMap(l => l.v.flatMap((y, i) => y === null || i === 0 && !y ? [] : [{ b: l.b, i, v: y - (l.v[i - 1] ?? 0) }])).sort((p, q) => Math.abs(q.v) - Math.abs(p.v)), top: typeof moves = []; for (const m of moves) if (m.v && top.length < MARKED && !top.some(t => t.i === m.i)) top.push(m); if (!top.length) return D;
  const say = (m: (typeof top)[number], id: boolean) => { const d = spanT(D.d[m.i], D.d[m.i], id, D.d.at(-1)!), w = m.i ? (D.c[m.i] / D.c[m.i - 1] - 1) * 100 : null, p = id ? price(D.c[m.i]).replace(/,/g, '.') : price(D.c[m.i]); return `${B(id ? `${d}: ${m.b} ${m.v > 0 ? 'beli' : 'jual'} bersih ${lots(m.v, true)}.` : `${d}: ${m.b} ${m.v > 0 ? 'bought' : 'sold'} net ${lots(m.v, false)}.`)} ${w === null ? id ? `Harga ${p}` : `The price was ${p}` : id ? `Harga ${wentT(w, true)} hari itu ${Math.abs(w) < .05 ? 'di' : 'ke'} ${p}` : `The price ${wentT(w, false)} that day ${Math.abs(w) < .05 ? 'at' : 'to'} ${p}`}.${afterwards(D, m.i, id)}` };
  return { ...D, marks: top.map((m, k): Mark1 => ({ n: k + 1, key: D.d[m.i], from: D.d[m.i], to: D.d[m.i] })), remarks: { id: top.map(m => say(m, true)), en: top.map(m => say(m, false)) } };
}
