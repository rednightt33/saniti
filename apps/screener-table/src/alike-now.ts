/* "Saham apa yang sekarang seperti ini?" over the Terminal's chart (EXEC UD1034; the user 2026-12-29: "B juga bisa kalau ditanyakan"): the stocks whose newest candles are like those picked on the chart in front, told by the indicators shown on it
   alone ("Kalau nggak, kita bisa filter semua indikator di terminal, which is not good"). The rule is the one the chart itself is searched by (apps/edge-bff/shared/alike.ts): of each figure its average over the candles and where it went, each no
   further than NEAR of what is usual for it on the stock the picked candles are of. */
import { two, type Span, type Two, type Was } from '../../edge-bff/shared/alike.ts';
import { settingOf, type Exact } from './exact.ts';
import { DAY } from './keys.ts';
import { kept, paramsOf } from './marks.ts';
import { drawable, valuesOf } from './panes.ts';
import { Refused, type Cond, type Screener } from './screen.ts';
import { CLIENTS, LONG } from './sums.ts';

/** an indicator of the Terminal's chart, with its settings there */
export interface Shown { id: string; params: Record<string, unknown> }
const list = (v: unknown): string => (Array.isArray(v) ? [...v].map(String).sort().join(',') : String(v ?? '').split(',').map(x => x.trim()).sort().join(','));
/** by what the same people's trades are ranked, or counted in: a choice with another one is further, and still the nearest. "Top gross buyers" became the foreigners' net buying (ERRORS M1744) */
const HOW = /^(?:rank|unit|measure|ranking)$/;
/** how far a choice of the catalog is from the settings on the chart: 0 the same, by how many times a length differs, or null where it is another thing (other people, another market) */
function away(set: Record<string, unknown>, p: Record<string, unknown>): number | null {
  let s = 0; for (const [k, v] of Object.entries(set)) { const have = p[k]; if (have === undefined) continue; if (typeof v === 'number' && typeof have === 'number') s += v > 0 && have > 0 ? Math.abs(Math.log(have / v)) : v === have ? 0 : 1; else if (list(v) !== list(have)) { if (!HOW.test(k)) return null; s += 3 } } return s;
}
/** the choices of an indicator of the catalog nearest to its settings on the chart; `off`: one of them is another there; `many`: a line for each of several brokers, which is no one figure */
export function settingsOf(i: any, params: Shown['params']): { p: Record<string, number>; br: string; off: boolean; many: boolean } {
  const p: Record<string, number> = {}, hits = (s: object) => Object.keys(s).filter(k => params[k] !== undefined).length; let br = '', off = false, many = false;
  for (const q of i.p) { const by = q.o.map((o: any, k: number) => ({ k, o, d: away(o.s, params) })).filter((y: any) => y.d !== null).sort((a: any, b: any) => a.d - b.d || hits(b.o.s) - hits(a.o.s) || +(b.k === q.d) - +(a.k === q.d)); if (!by.length) { off = true; continue } p[q.k] = by[0].k; if (by[0].d > 1e-9) off = true; if (by[0].o.b) { const b = [params.brokers ?? []].flat().map(String); if (b.length !== 1) many = true; br = b[0] ?? '' } }
  return { p, br, off, many };
}
/** A figure of brokers' trades with the settings it has on a chart, `as` those that are another than its choices `c`: a length by its number, the rest by the Terminal's names. Null where a list of stocks cannot have it so (Screener.takes); its choices alone where nothing of the figure is another */
export function chartOwn(S: Screener, i: any, c: Pick<Cond, 'f' | 'p' | 'br' | 'x' | 'dates'>, as: Record<string, unknown>, tf: string): { p: Record<string, number>; x?: Exact; as?: Record<string, unknown> } | null {
  const p = { ...c.p }, x: Exact = { ...c.x }, over: Record<string, unknown> = {}, usual = paramsOf(i, { ...c, x: undefined } as Cond); for (const [k, v] of Object.entries(as)) { if (JSON.stringify(usual[k]) === JSON.stringify(v)) continue; const q = i.p.find((q: any) => Object.keys(q.o[0].s).join() === k), one = q && settingOf(q, v); if (!one) over[k] = v; else { p[q.k] = one.p; if (one.x) x[q.k] = one.x; else delete x[q.k] } }
  const c1 = { i: i.id, f: c.f, p, br: c.br, tf, two: 0, pick: '', ...(c.dates ? { dates: c.dates } : {}), ...(Object.keys(x).length ? { x } : {}) } as unknown as Cond, its = S.matters(c1, over), all = { ...c1, ...(its ? { as: its } : {}) } as Cond; return !all.x && !its || S.takes(all) ? { p, ...(all.x ? { x: all.x } : {}), ...(its ? { as: its } : {}) } : null;
}
/** The indicators as figures of the table, each with the settings nearest to those on the chart, all on the same candles: the chart's, or the day's where one of them has no others (`daily`: which). `other`: whose settings are others; `bare`: those that are no number here (a mark, a line alone, one the table has not) */
export function figuresOf(S: Screener, shown: readonly Shown[], tf: string): { of: Cond[]; other: string[]; bare: string[]; daily?: string[] } {
  const of: Cond[] = [], other: string[] = [], bare: string[] = [];
  for (const x of shown) {
    let i: any; try { i = S.ind(x.id) } catch { i = undefined } const f = i?.f.find((y: any) => y.kind === 'number'); if (!i || !f || of.length >= 12) { bare.push(x.id); continue }
    const { p, br, off: far, many } = settingsOf(i, x.params), free = S.priced(i.id, f.k); let off = far && !free;
    // a figure of prices is read with every setting it has on the chart, for all stocks (history.ts ownSeries); its candles of less than a day have the choices of the catalog alone
    const usual = paramsOf(i, { p, br } as Cond), as = free ? Object.fromEntries(Object.entries(kept(i.id, x.params)).filter(([k, v]) => JSON.stringify(usual[k]) !== JSON.stringify(v))) : {}, own = (t: string): Partial<Pick<Cond, 'p' | 'x' | 'as'>> => net ? t === DAY ? net : {} : Object.keys(as).length && (t === DAY || t in LONG) ? { as } : {}; let net: ReturnType<typeof chartOwn> = null;
    if (many) { bare.push(x.id); continue } /* a line for each of several brokers is no one figure */
    // whose clients: a setting of its own here, beside a broker or a class of brokers; where the buyer is "Foreign" it is said already
    if (CLIENTS in p) p[CLIENTS] = i.p.some((q: any) => q.k !== CLIENTS && q.o[p[q.k]]?.s.investors) ? 0 : Math.max(0, ['', 'Foreign', 'Domestic'].indexOf(list(x.params.investors)));
    // of net buying the settings the broker sums give (net.ts): beside a choice of whose clients, else with them as the chart names them
    if (!free && far) { const on = kept(i.id, x.params), { investors: _, ...less } = on; net = p[CLIENTS] && chartOwn(S, i, { f: f.k, p, br }, less, DAY) || chartOwn(S, i, { f: f.k, p: { ...p, ...(CLIENTS in p ? { [CLIENTS]: 0 } : {}) }, br }, on, DAY) }
    const one = (t: string) => S.ask({ conds: [], uni: {}, like: { t: S.stocks()[0][0], d: 0, n: 1, of: [{ i: i.id, f: f.k, p, br, tf: t, ...own(t) }] } }).like!.of[0]; let c: Cond | null = null; for (const t of [tf, DAY]) try { c = one(t); break } catch (e) { if (!(e instanceof Refused)) throw e }
    if (!c || !drawable(S, c)) { bare.push(x.id); continue } if (off && !(net && c.tf === DAY) || free && far && !own(c.tf).as) other.push(x.id); of.push({ ...c, id: `f${of.length + 1}` });
  }
  const daily = of.filter(c => c.tf !== tf); return daily.length ? { ...daily.length < of.length ? figuresOf(S, shown, DAY) : { of, other, bare }, daily: daily.map(c => c.i) } : { of, other, bare };
}
/** What the picked candles were, figure by figure, from the stock's own files, and `given`: what the page read off its chart, whose broker data go further back (ERRORS M1722). `gone`: the figures the stock has not on them here */
export async function wasOf(S: Screener, t: string, of: readonly Cond[], span: { from: string; to: string } | null, given: Record<string, Was> = {}): Promise<{ of: Cond[]; span: Span; was: Was[]; gone: Cond[] }> {
  const lag = S.together(of, S.at(t)).lag, xs = await Promise.all(of.map(c => given[c.id] ? null : valuesOf(S, t, c))), kept: Cond[] = [], was: Was[] = [], gone: Cond[] = []; let n = Math.min(...of.map((c, k) => S.kept(c) - lag[k])), at: Span | null = null;
  // the figures are compared on the same candles: up to the newest one all of them have, the broker data being some days behind the prices (ERRORS M1707)
  const day = (d: string) => d.slice(0, 10), ends = xs.map(x => { if (!x) return ''; let z = x.d.length - 1; while (z >= 0 && (x.v[z] === null || span && day(x.d[z]) > span.to)) z--; return z < 0 || span && day(x.d[z]) < span.from ? '' : day(x.d[z]) }), end = ends.filter(Boolean).sort()[0] ?? span?.to ?? '';
  xs.forEach((x, k) => { if (!x || !ends[k] || !span) return; const m = x.d.filter(d => day(d) >= span.from && day(d) <= end).length; if (m) n = Math.min(n, m) }); if (!span) n = Math.min(n, 10); else if (!ends.some(Boolean)) { const m = (S.bars?.days ?? []).filter(d => d >= span.from && d <= end).length; if (m) n = Math.min(n, m) }
  const put = (c: Cond, w: Was) => { kept.push({ ...c, id: `f${kept.length + 1}` }); was.push(w) };
  of.forEach((c, k) => { if (given[c.id]) return put(c, given[c.id]); const x = xs[k]; if (!x || !ends[k]) return void gone.push(c); const z = x.d.findLastIndex(d => day(d) <= end), a = z - n + 1; if (a < 0) return void gone.push(c); const mine = two(x.v, a, n); if (!mine) return void gone.push(c); const all: Two[] = []; for (let i = 0; i + n <= x.v.length; i++) { const y = two(x.v, i, n); if (y) all.push(y) }
    const usual = [0, 1].map(j => { const m = all.reduce((s, y) => s + y[j], 0) / all.length; return Math.sqrt(all.reduce((s, y) => s + (y[j] - m) ** 2, 0) / all.length) }); put(c, [mine[0], mine[1], usual[0], usual[1]].map(y => Number(y.toPrecision(6))) as Was); at ??= { from: span?.from ?? x.d[a].slice(0, 10), to: x.d[z].slice(0, 10), n } });
  if (!at && !span) throw new Refused('like', `${t} has none of these figures on the days picked.`); return { of: kept, span: at ?? { from: span!.from, to: end || span!.to, n }, was, gone };
}
