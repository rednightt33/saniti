/* What is marked on the chart of one stock, and the remarks under it (EXEC UD1151). The user, 2026-12-31, of ten ways to bring something out on the chart: "kita pakai opsi 4 saja. Kalau AI disuruh remark, dia tinggal tambahin komennya sama
   seperti opsi 10". So there is one way: a band over the day, or the days, through the candles and the panel, with a number; where a remark was asked for, a line under the chart for each number.
   Which days are marked comes from the answer itself: the rows of its table, in its order (`marksOf`). A chart that answers with no days ("detail net asing AMRT") is marked only where the question asks for it, on the days its figure turned and stood
   furthest out (`notable`). The remarks are written by the program from the figures of the chart: no model, no cost, and no figure that does not stand there. They tell what was, never why, and advise nothing. */
import { spanT, tableM, type Name, type Pack } from '../../edge-bff/ai_screener/src/measure-words.ts';
import { inTurn } from '../../edge-bff/shared/measure.ts';
import { price } from '../../edge-bff/shared/fmt.ts';
import type { Cat, Result, Said } from './chat.ts';
export type { Mark as Mark1 } from './panes.ts';
import { drawable, told, type Drawing, type Mark, type Pane } from './panes.ts';
import type { Screener } from './screen.ts';

/** the largest days carry three numbers, days on which something was so five: as many rows as the table shows at first */
export const LARGEST = 3, MOST_MARKS = 5;
/** candles later a remark tells the price of, as the table does */
const LATER = 5;
/** a side that is left again within so many candles is no turn */
const HOLDS = 3;

const MARKS = String.raw`(?:di|me(?:n|ng)?)?(?:tandai|tandain|highlight|sorot)(?:in|kan|s)?|(?:kasih|beri|kasi|pasang|tambah(?:kan|in)?)\s+tanda|annotate|point out`, NOTES = String.raw`(?:di)?re-?mark(?:s|in|kan)?|catat(?:an|kan)|koment?ar(?:i|in|nya|kan)?|kom+en(?:tarin|nya|in)?|(?:di|meng)?analis[ai](?:s|nya|in|kan)?|analy[sz](?:e|is)|insight|ulas(?:an|in|kan)?|menurut\s*(?:mu|kamu|anda|lo|lu|elo|elu|ai)|pendapat(?:mu|\s+(?:kamu|anda))|what do you think|comments?\s+on`;
const word = (x: string) => new RegExp(String.raw`\b(?:${x})\b`, 'i'), NOTE = word(NOTES), ASKED = word(`${MARKS}|${NOTES}`);
/** whether the question asks for remarks, or for something to be marked: "kasih remark", "tandai", "menurutmu gimana" */
export const remarkIn = (q: string, /** in as many words, and no opinion asked for */ plainly = false): boolean => (plainly ? MARK : ASKED).test(q);
const MARK = word(String.raw`(?:di)?re-?mark(?:s|in|kan)?|${MARKS}`);
const FILLS = /\b(?:coba|tolong|dong|donk|ya|yah|deh|aja|saja|bisa|kasih|kasi|beri|berikan|tambah(?:kan|in)?|pasang|buat(?:kan|in)?|minta|mau|kan|nya|itu|ini|yang|yg|kalau|kalo|broker|di|ke|pada|untuk|chart|grafik(?:nya)?|chartnya|tadi|atas|gambar(?:nya)?|sekarang|juga|please|add|give|me|some|the|a|to|on|it|this|that|can|you|lagi|gimana|bagaimana)\b/gi;
/** whether it asks for nothing but that: then it is of the chart right above, and no model is asked ("kasih remark dong") */
export const onlyRemark = (q: string): boolean => remarkIn(q) && bare(q);
/** whether nothing is left of it but words that say how */
export const bare = (q: string): boolean => !/[\p{L}\p{N}]/u.test(q.replace(new RegExp(ASKED.source, 'gi'), ' ').replace(FILLS, ' '));

/** Several figures of brokers, foreigners or trades of one stock are no chart but a table, a row a day (the user: "maksimal satu saja. Lebih dari satu, sudah pakai table"): written so before anything reads the answer */
export function byTheDay(said: Said, S: Screener, cat: Cat): Said {
  const t = said.table; if (said.answer !== 'table' || !t || t.shape !== 'figures' || t.by || said.stocks?.only?.length !== 1 || said.conditions?.length) return said;
  const flow = (id: unknown): boolean => { const i = cat.indicators.find(x => x.id === String(id ?? '').trim()), f = i && S.has(i.id) ? (i.f as any[]).find(y => y.kind === 'number') : null; if (!i || !f) return false; const c = S.ask({ lone: 1, conds: [{ id: 'c1', i: i.id, f: f.k, op: 'gt', v: 0, v2: null, n: 1, p: Object.fromEntries((i as any).p.map((p: any) => [p.k, p.d])) }], uni: {} }).conds[0]; const r = drawable(S, c); return !!r && r.def.group !== 'tech' };
  if (t.figures.filter(f => flow(f.i)).length < 2) return said; return { ...said, table: { ...t, shape: 'groups', by: 'day', figures: t.figures.map(f => ({ ...f, last: null, every: null, how: null })), first: DAYS_SHOWN, order: 'highest', sort: null, month: null, above: null, below: null } as Said['table'] };
}
const DAYS_SHOWN = 10;

/** an answer read from a question that asks for remarks: its chart carries them */
export const withRemark = (r: Result, q: string): Result => r.kind === 'table' && r.table.shape === 'figures' ? { ...r, table: { ...r.table, remark: 1 } } : r.kind === 'measure' && (NOTE.test(q) || onlyRemark(q)) /* its days are marked by themselves: "tandai" asks for nothing more */ ? { ...r, measure: { ...r.measure, remark: 1 } } : r;
/** where nothing can be marked, for there is no chart of one stock */
export const NO_CHART = { id: 'Catatan di chart hanya untuk satu saham dengan satu indikator flow.', en: 'Remarks stand on the chart of one stock with one flow indicator.' };
/** the days of the calculator's answer that a chart can have on it, in the order of its table: `key` is the row's. A stretch that was named is one of them; days of the week are no stretch of a chart */
function daysOf(p: Pack, names: readonly Name[]): { key: string; from: string; to: string }[] {
  const n = names[0], m = n?.m; if (names.length !== 1 || !m || p.against || n.stand) return []; if (p.moved) { const a = m.way?.[0].at, z = m.way?.at(-1)!.at; return a && z ? [{ key: a, from: a, to: z }] : [] }
  if (!p.per) return (n.top ?? []).slice(0, LARGEST).map(x => ({ key: x.at, from: x.at, to: x.at })); if (p.per !== 'period' && !inTurn(p.per)) return [];
  const own = new Map(m.groups.map(g => [p.per === 'period' ? g.from : g.k, g])), rows = tableM(p, names)?.rows.filter(r => p.per === 'period' || r.hi).slice(0, MOST_MARKS) ?? []; return rows.flatMap(r => { const g = own.get(r.key); return g ? [{ key: r.key, from: g.from, to: g.to }] : [] });
}
/** their first days, for a chart that has to reach them */
export const markedDays = (p: Pack, names: readonly Name[]): string[] => daysOf(p, names).map(x => x.from);
/** those of them the chart holds, each with its number */
export const marksOf = (D: Drawing, p: Pack, names: readonly Name[]): Mark[] => within(D, daysOf(p, names));
/** those the chart reaches, numbered by their place in the table */
function within(D: Drawing, xs: readonly { key: string; from: string; to: string }[]): Mark[] { const last = D.d.at(-1)!; return xs.flatMap((x, k) => { const from = D.d.find(d => d >= x.from), to = D.d.findLast(d => d.slice(0, x.to.length) <= x.to); return !from || !to || to < from || x.from > last || x.to < D.d[0] ? [] : [{ n: k + 1, key: x.key, from, to }] }) }

/** the figure a chart is asked about: its first panel, or the first line on the price */
const mainOf = (D: Drawing): { p: Pane; on: boolean } | null => D.panes.length ? { p: D.panes[0], on: false } : D.over.length ? { p: D.over[0], on: true } : null;
type Kind = 'up' | 'down' | 'high' | 'low'; type Found = { i: number; kind: Kind; at?: number };
/** Days worth a remark on a chart nobody asked days of: the last times its figure changed sides (nothing, the limits of its indicator, or the price against its line) and stayed there, and how far it went since; where it never changed sides, where it stood highest and lowest */
export function notable(D: Drawing, from = '', most = 4): Found[] {
  const x = mainOf(D); if (!x) return []; const v = x.p.lines[0].v, gs = x.p.guides ?? [], ok = (i: number) => v[i] !== null && v[i] !== undefined, n = v.length, is = Array.from({ length: n }, (_, i) => i).filter(i => ok(i) && D.d[i] >= from); if (is.length < 2 * HOLDS) return [];
  const lims = !x.on && gs.length === 2 ? gs : null, level = (i: number) => x.on ? v[i]! : 0, y = (i: number) => x.on ? D.c[i] : v[i]!, side = (i: number): number => lims ? y(i) > lims[1] ? 1 : y(i) < lims[0] ? -1 : 0 : Math.sign(y(i) - level(i)), sided = lims || x.on || is.some(i => v[i]! < 0) && is.some(i => v[i]! > 0);
  const turns: Found[] = []; if (sided) { let was = side(is[0]); for (let k = 1; k < is.length; k++) { const s = side(is[k]); if (s === was || !s && !lims) continue; const next = is.slice(k, k + (lims ? 1 : HOLDS)); if (s && next.length === (lims ? 1 : HOLDS) && next.every(j => side(j) === s)) { turns.push({ i: is[k], kind: s > 0 ? 'up' : 'down', ...(lims ? { at: s > 0 ? lims[1] : lims[0] } : {}) }); was = s } else if (lims) was = s } }
  const far = (js: number[], low: boolean) => js.reduce((b, i) => (low ? y(i) < y(b) : y(i) > y(b)) ? i : b), out = turns.slice(-(most - 1)), t = out.at(-1);
  if (t) { const js = is.filter(i => i >= t.i), i = far(js, t.kind === 'down'); if (i !== t.i && i !== is.at(-1)) out.push({ i, kind: t.kind === 'down' ? 'low' : 'high' }) }
  if (out.length < 2) for (const low of [false, true]) { const i = far(is, low); if (!out.some(o => o.i === i)) out.push({ i, kind: low ? 'low' : 'high' }) }
  return out.sort((a, b) => a.i - b.i);
}
/** a chart with those days marked and told */
export function remarked(D: Drawing, from?: string): Drawing { const xs = notable(D, from); if (!xs.length) return D; const marks = xs.map((x, k): Mark => ({ n: k + 1, key: D.d[x.i], from: D.d[x.i], to: D.d[x.i] })); return { ...D, marks, remarks: { id: xs.map(x => ofFound(D, x, true)), en: xs.map(x => ofFound(D, x, false)) } } }
/** the remark of each mark of an answer about days */
export const remarksOf = (D: Drawing, marks: readonly Mark[]): { id: string[]; en: string[] } => ({ id: marks.map(m => ofMark(D, m, true)), en: marks.map(m => ofMark(D, m, false)) });

const B = (t: string) => `<b>${t}</b>`, day = (D: Drawing, a: string, b: string, id: boolean) => spanT(a, b, id, D.d.at(-1)!), pc = (v: number, id: boolean) => { const t = `${Math.abs(v).toFixed(1)}%`; return id ? t.replace('.', ',') : t }, rp = (v: number, id: boolean) => id ? price(v).replace(/,/g, '.') : price(v);
/** "naik 4,3%", "tetap" */
export const wentT = (v: number, id: boolean) => Math.abs(v) < .05 ? id ? 'tetap' : 'was unchanged' : v < 0 ? `${id ? 'turun' : 'fell'} ${pc(v, id)}` : `${id ? 'naik' : 'rose'} ${pc(v, id)}`;
const over = (D: Drawing, i: number, j: number): number | null => i < 0 || j >= D.c.length ? null : (D.c[j] / D.c[i] - 1) * 100;
const fig = (D: Drawing, i: number, id: boolean): string | null => { const x = mainOf(D), v = x?.p.lines[0].v[i]; return v === null || v === undefined || !x ? null : told(v, x.p.u, id) };
/** what the price did in the candles after it */
export const afterwards = (D: Drawing, j: number, id: boolean): string => { const v = over(D, j, j + LATER), w = D.tf === 'daily' ? id ? 'hari' : 'days' : id ? 'candle' : 'candles'; return v === null ? '' : id ? ` ${LATER} ${w} kemudian ${wentT(v, true)}.` : ` ${LATER} ${w} later it ${wentT(v, false).replace(/^was unchanged$/, 'stood where it was')}.` };
function ofMark(D: Drawing, m: Mark, id: boolean): string {
  const i = D.d.indexOf(m.from), j = D.d.indexOf(m.to), head = day(D, m.from, m.to, id);
  if (i === j) { const f = fig(D, i, id), v = over(D, i - 1, i); return `${B(`${head}${f ? `: ${f}` : ''}.`)}${v === null ? ` ${id ? 'Harga' : 'The price was'} ${rp(D.c[i], id)}.` : id ? ` Harga ${wentT(v, true)} hari itu ${Math.abs(v) < .05 ? 'di' : 'ke'} ${rp(D.c[i], true)}.` : ` The price ${wentT(v, false)} that day${Math.abs(v) < .05 ? ' at' : ' to'} ${rp(D.c[i], false)}.`}${afterwards(D, j, id)}` }
  const a = Math.max(0, i - 1), v = over(D, a, j)!, n = j - i + 1, f = [fig(D, i, id), fig(D, j, id)], w = D.tf === 'daily' ? id ? 'hari' : 'days' : id ? 'candle' : 'candles', x = mainOf(D);
  return `${B(`${head}, ${n} ${w}.`)}${id ? ` Harga ${wentT(v, true)}, dari ${rp(D.c[a], true)} ke ${rp(D.c[j], true)}.` : ` The price ${wentT(v, false)}, from ${rp(D.c[a], false)} to ${rp(D.c[j], false)}.`}${x && f[0] && f[1] ? ` ${x.p.n}: ${f[0]} ${id ? 'menjadi' : 'to'} ${f[1]}.` : ''}${afterwards(D, j, id)}`;
}
function ofFound(D: Drawing, x: Found, id: boolean): string {
  const m = mainOf(D)!, i = x.i, head = day(D, D.d[i], D.d[i], id), f = fig(D, i, id)!, v = m.p.lines[0].v, last = v.findLastIndex(y => y !== null), before = v.slice(0, i).findLastIndex(y => y !== null), moved = over(D, i - 1, i), cl = `${id ? 'harga' : 'the price'} ${moved === null ? id ? '' : 'was ' : `${wentT(moved, id)} ${Math.abs(moved) < .05 ? id ? 'di ' : 'at ' : id ? 'ke ' : 'to '}`}${rp(D.c[i], id)}`, up1 = (t: string) => t[0].toUpperCase() + t.slice(1);
  if (x.kind === 'up' || x.kind === 'down') { const up = x.kind === 'up', lim = x.at === undefined ? id ? 'nol' : 'zero' : Number.isInteger(x.at) ? `${x.at}${m.p.u === '%' ? '%' : ''}`.replace('-', '−') : told(x.at, m.p.u, id); if (m.on) return `${B(id ? `${head}, harga ${up ? 'naik ke atas' : 'turun ke bawah'} ${m.p.n}.` : `${head}, the price went ${up ? 'above' : 'below'} ${m.p.n}.`)} ${id ? `Harga ${rp(D.c[i], true)}, garisnya ${f}` : `The price was ${rp(D.c[i], false)}, the line ${f}`}.${afterwards(D, i, id)}`;
    return `${B(id ? `${head}, ${up ? 'naik ke atas' : 'turun ke bawah'} ${lim}.` : `${head}, ${up ? 'rose above' : 'fell below'} ${lim}.`)} ${before < 0 ? up1(f) : id ? `Dari ${fig(D, before, true)} menjadi ${f}` : `From ${fig(D, before, false)} to ${f}`}, ${id ? 'saat ' : 'while '}${cl}.${afterwards(D, i, id)}` }
  const lo = x.kind === 'low'; if (m.on) return `${B(id ? `${head}, harga ${lo ? 'terendah' : 'tertinggi'}: ${rp(D.c[i], true)}.` : `${head}, the price at its ${lo ? 'lowest' : 'highest'}: ${rp(D.c[i], false)}.`)} ${id ? `${m.p.n} hari itu ${f}` : `${m.p.n} that day: ${f}`}.${afterwards(D, i, id)}`;
  return `${B(id ? `${head}, ${lo ? 'terendah' : 'tertinggi'}: ${f}.` : `${head}, the ${lo ? 'lowest' : 'highest'}: ${f}.`)} ${up1(cl)}.${last > i ? id ? ` Sekarang ${fig(D, last, true)} (${day(D, D.d[last], D.d[last], true)}).` : ` Now ${fig(D, last, false)} (${day(D, D.d[last], D.d[last], false)}).` : ''}`;
}
