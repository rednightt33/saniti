/* A list of stocks asked for over a chart (EXEC UD1052 step 2; the user 2026-12-30: "bagaimana kalau menggunakan settingan yang diatur oleh user, dia minta untuk screen saham. Ini dilakukan di terminal AI", "Kalau ada beberapa gimana?", "bagaimana AI tahu kapan dia harus
   menggunakan server, kapan dia tinggal mengambil data dari table"). The model writes which indicator is meant and what of it; the settings are the program's, in this order: what the question names, the chart in front, the one other chart that has the indicator, the usual ones.

   A figure of prices takes any setting: it is worked out for every stock where the table has no such choice (history.ts ownSeries); one of net buying takes any the broker sums give (step 3, net.ts). The others (lots, numbers of transactions, aggressive trades) and those on candles shorter than a day have the choices of the catalog: the nearest is taken, and told, never in silence. */
import { isState } from '../../edge-bff/shared/state-names.ts';
import { chartOwn, settingsOf } from './alike-now.ts';
import type { Said, SaidCond, SaidFigure } from './chat.ts';
import type { Exact } from './exact.ts';
import { DAY, type Ind } from './keys.ts';
import { WhichOne, apartBy, nameOf, namedKeys, onOne, paramsOf, plainState, type OnChart, type Words } from './marks.ts';
import { numbered, type On } from './on-chart.ts';
import type { Cond, Screener } from './screen.ts';
import { defaultsOf } from './states.ts';
import { ownNumbers } from './numbers-asked.ts';
import { LONG } from './sums.ts';

type Params = Record<string, unknown>;
/** the settings of its own a written condition carries to the request (chat.ts `read`): the program's to put there, for no answer of a model has a symbol in it */
export const OWN = Symbol('settings of its own'); export interface Own { x?: Exact; as?: Params }
export const ownOf = (c: unknown): Own => (c as { [OWN]?: Own } | null)?.[OWN] ?? {};
/** the places of the choices written in `set`, the usual one where nothing is */
const placed = (i: Ind, set: readonly string[]): Record<string, number> => Object.fromEntries(i.p.map(q => { const w = set.map(x => String(x).split('=')).find(([k]) => [q.k, q.l].some(n => String(n).toLowerCase() === k.trim().toLowerCase()))?.slice(1).join('=').trim().toLowerCase(), n = w === undefined ? -1 : q.o.findIndex(o => o.t.toLowerCase() === w); return [q.k, n < 0 ? q.d : n] }));
const same = (a: unknown, b: unknown) => JSON.stringify(a) === JSON.stringify(b);

/** The chart an indicator's settings are taken from: the one in front, else the one other that has it; several others that differ are asked about. Null where none has it */
export function chartOf(i: Ind, c: Pick<Cond, 'f' | 'p' | 'x' | 'br'>, set: readonly string[], on: On, q: string, words: Words): { as: Params; all: Params; from?: string } | null {
  const here = onOne(i as never, c as Cond, set, on.shown ?? [], q, words); if (here) return here; if (on.shown?.some(x => x.id === i.id)) return null /* the question names settings none of them has */;
  const far = (on.others ?? []).flatMap(o => o.shown.filter(x => x.id === i.id).map(x => ({ ...x, t: o.t }))), kinds = far.filter((x, k) => far.findIndex(y => same(y.params, x.params)) === k); if (!kinds.length) return null;
  const called = (x: OnChart) => nameOf(i as never, { ...defaultsOf(i.id), ...x.params }), plain = (t: string) => ` ${t.toLowerCase().replace(/[^\p{L}\p{N}]+/gu, ' ').trim()} `, one = kinds.length === 1 ? kinds[0] : kinds.find(x => plain(q).includes(plain(called(x)))); if (!one) { const xs = kinds.filter((x, k) => kinds.findIndex(y => called(y) === called(x)) === k); throw new WhichOne(xs.map(called), xs.map(x => x.t)) }
  const got = onOne(i as never, c as Cond, set, [one], q, words); return got ? { ...got, from: one.t } : null;
}

/** An answer that asks for stocks, a table or a test of the market, with the settings of the charts in place: what was taken from where stands in its note */
export function listedOn(said: Said, on: On, q: string, words: Words, S: Screener): void {
  const id = said.language !== 'en', notes: string[] = [], here: string[] = [], tell = (t: string) => { if (!notes.includes(t)) notes.push(t) };
  const of = <T extends SaidFigure>(y0: T, at: string): T => {
    let i: any; try { i = S.ind(y0.i) } catch { return y0 } if (!i || !Array.isArray(y0.set)) return y0; let y = { ...y0 } as T & Partial<SaidCond>; for (const k of ['minus', 'per'] as const) if (y[k]) (y as any)[k] = of({ tf: y.tf, ...y[k]! } as SaidFigure, `${at}${k}.`);
    const tf = y.tf || DAY, base = (c: { set: string[] }, x?: Exact) => ({ f: y.f, p: placed(i, c.set), ...(x ? { x } : {}), br: String(y.broker ?? ''), v: y.v ?? null, v2: y.v2 ?? null, ...(y.within ? { w: y.within } : {}), ...(y.times ? { times: y.times } : {}), sh: Number(y.change) || 0 }), n0 = numbered([y], S), num = y.second ? null : ownNumbers(i, q), src0 = y.second ? null : chartOf(i, base(n0.of[0], n0.x[0]), y.set, on, q, words), src = num ? { ...src0, as: { ...src0?.as, ...num }, all: { ...defaultsOf(i.id), ...src0?.all, ...num } } : src0;
    // a state in numbers, by the levels and the line of the chart it is taken from
    if (isState(y.op) && !((y.op === 'highest' || y.op === 'lowest') && y.v)) y = { ...y, ...plainState(i, y as SaidCond, at, { priced: S.priced(i.id, y.f), range: S.range(i.id, y.f), ...(src ? { params: src.all } : {}) }) };
    const n = numbered([y], S), x = n.x[0], b = base(n.of[0], x), free = S.priced(i.id, y.f) && (tf === DAY || tf in LONG), usual = paramsOf(i, b as Cond), as = src && Object.fromEntries(Object.entries(src.as).filter(([k, v]) => !same(usual[k], v))), whole = nameOf(i, { ...usual, ...as });
    if (free) { if (x) for (const s of i.p) if (x[s.k] !== undefined && as && Object.keys(s.o[0].s).every(k => as[k] === x[s.k])) delete x[s.k]; const own: Own = { ...(x && Object.keys(x).length ? { x } : {}), ...(as && Object.keys(as).length ? { as } : {}) }; y = { ...n.of[0], [OWN]: own } as typeof y; if (own.as) num ? tell(id ? `${whole} seperti yang Anda tulis.` : `${whole}, as you wrote it.`) : src!.from ? tell(id ? `${whole} mengikuti chart ${src!.from} Anda.` : `${whole} is as on your ${src!.from} chart.`) : here.push(whole); return y }
    // else the choices of the catalog nearest to the chart's, but for what the question names; and beside them what the chart has other than those, where the broker sums give it (screen.ts takes)
    y = n.of[0] as typeof y; if (src) { const near = settingsOf(i, src.all), not = namedKeys(i, b as Cond, y0.set, src.all, words), p = { ...b.p }; let moved = false;
      for (const s of i.p) { const k = near.p[s.k]; if (k === undefined || k === p[s.k] || s.o[k].b || s.o.some((o: any) => Object.keys(o.s).some(z => not.has(z)))) continue; p[s.k] = k; moved = true; y = { ...y, set: [...(y.set ?? []).filter(z => ![s.k, s.l].some(w => String(w).toLowerCase() === String(z).split('=')[0].trim().toLowerCase())), `${s.k}=${s.o[k].t}`] } }
      const gotP = paramsOf(i, { ...b, p, x: undefined } as Cond), wantP = { ...defaultsOf(i.id), ...src.all, ...Object.fromEntries([...not].map(k => [k, usual[k]])) }, apart = apartBy(i, wantP, gotP), by = new Set(Object.keys(apart).length ? Object.keys(S.matters({ ...b, i: i.id, p, x: undefined, tf, two: 0, pick: '' } as unknown as Cond, apart) ?? {}) : []);
      // told apart by the settings the figure differs by, never by the two names: "HHI" in lots stood under "Mengikuti chart Anda" over a chart in rupiah, for no name says the unit (ERRORS M1747)
      const got = nameOf(i, gotP, by), want = nameOf(i, wantP, by), where = src.from ? id ? `chart ${src.from} Anda` : `your ${src.from} chart` : id ? 'chart Anda' : 'your chart';
      const its = chartOwn(S, i, { ...b, p, x, ...(y.dates ? { dates: {} as never } : {}) }, src.as, tf); if (its && (its.x || its.as || by.size)) { const name = its.x || its.as ? nameOf(i, { ...paramsOf(i, { ...b, p: its.p, x: its.x } as Cond), ...its.as }, by) : want, { p: _, ...own } = its; for (const s of i.p) if (its.p[s.k] !== p[s.k]) { const t = s.o[its.p[s.k]].t; y = { ...y, set: [...(y.set ?? []).filter(z => ![s.k, s.l].some(w => String(w).toLowerCase() === String(z).split('=')[0].trim().toLowerCase())), `${s.k}=${t}`] } } if (own.x || own.as) y = { ...y, [OWN]: own } as typeof y; src.from ? tell(id ? `${name} mengikuti chart ${src.from} Anda.` : `${name} is as on your ${src.from} chart.`) : here.push(name); return y }
      if (by.size) { const candles = tf === DAY ? '' : id ? ` di candle ${tf}` : ` on ${tf} candles`; tell(id ? `${want} di ${where} tidak ada untuk daftar saham${candles}, jadi dipakai ${got}.` : `${want} of ${where} is not there for a list of stocks${candles}, so ${got} is used.`); return y } if (moved) { src.from ? tell(id ? `${got} mengikuti ${where}.` : `${got} is as on ${where}.`) : here.push(got) } }
    if (x && !src && chartOwn(S, i, { ...b, x, ...(y.dates ? { dates: {} as never } : {}) }, {}, tf)) return { ...y, [OWN]: { x } } as typeof y;
    for (const g of n.said) tell(id ? `${g.name} ${g.asked} tidak ada untuk daftar saham, jadi dipakai ${g.near}.` : `${g.name} ${g.asked} is not there for a list of stocks, so ${g.near} is used.`); return y;
  };
  if (said.conditions?.length) said.conditions = said.conditions.map((c, k) => of(c, `conditions[${k}].`)); if (said.rank) said.rank = of(said.rank, 'rank.'); if (said.columns) said.columns = said.columns.map((c, k) => of(c as never, `columns[${k}].`)); if (said.like?.figures?.length) said.like = { ...said.like, figures: said.like.figures.map((c, k) => of(c, `like.figures[${k}].`)) };
  if (said.table?.figures?.length) said.table = { ...said.table, figures: said.table.figures.map((c, k) => of(c, `table.figures[${k}].`)) };
  if (here.length) { const xs = [...new Set(here)]; notes.unshift(id ? `Mengikuti chart Anda: ${xs.join(', ')}.` : `As on your chart: ${xs.join(', ')}.`) } 
  // what the model says of the settings the program has just told of goes, the rest of its note stays: what "likuid" was read as, and what is not in the data, were lost with it (ERRORS M1750)
  if (notes.length) { const told = [...new Set([said.conditions, said.columns, said.rank ? [said.rank] : [], said.like?.figures, said.table?.figures].flatMap(xs => (xs ?? []) as { i: string }[]).flatMap(y => { try { const i = S.ind(y.i) as any; return [i.s, i.h] } catch { return [] } }).filter(n => n && notes.some(t => t.toLowerCase().includes(String(n).toLowerCase()))).map(n => String(n).toLowerCase()))];
    const own = String(said.note ?? '').split(/(?<=[.!?;])\s+/).filter(t => t && !/\b(?:chart|grafik|setelan|pengaturan|settings?|jendela|window)\b/i.test(t) && !(told.some(n => t.toLowerCase().includes(n)) && /\b(?:panjang|standar|default|usual|biasa|pilihan|length|dipakai|used|tersedia|available)\b|\d/i.test(t))).join(' ').replace(/;$/, '.'); said.note = [own && own[0].toUpperCase() + own.slice(1), ...notes].filter(Boolean).join(' ') }
}
