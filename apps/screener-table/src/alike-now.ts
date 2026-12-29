/* "Saham apa yang sekarang seperti ini?" over the Terminal's chart (EXEC UD1034; the user 2026-12-29: "B juga bisa kalau ditanyakan"): the stocks whose newest candles are like those picked on the chart in front, told by the indicators shown on it
   alone ("Kalau nggak, kita bisa filter semua indikator di terminal, which is not good"). The rule is the one the chart itself is searched by (apps/edge-bff/shared/alike.ts): of each figure its average over the candles and where it went, each no
   further than NEAR of what is usual for it on the stock the picked candles are of. */
import { two, type Span, type Two, type Was } from '../../edge-bff/shared/alike.ts';
import { DAY } from './keys.ts';
import { drawable, valuesOf } from './panes.ts';
import { Refused, type Cond, type Screener } from './screen.ts';
import { CLIENTS } from './sums.ts';

/** an indicator of the Terminal's chart, with its settings there */
export interface Shown { id: string; params: Record<string, unknown> }
const list = (v: unknown): string => (Array.isArray(v) ? [...v].map(String).sort().join(',') : String(v ?? '').split(',').map(x => x.trim()).sort().join(','));
/** how far a choice of the catalog is from the settings on the chart: 0 the same, by how many times a length differs, or null where it is another thing (other people, another market) */
function away(set: Record<string, unknown>, p: Record<string, unknown>): number | null {
  let s = 0; for (const [k, v] of Object.entries(set)) { const have = p[k]; if (have === undefined) continue; if (typeof v === 'number' && typeof have === 'number') s += v > 0 && have > 0 ? Math.abs(Math.log(have / v)) : v === have ? 0 : 1; else if (list(v) !== list(have)) return null } return s;
}
/** the choices of an indicator of the catalog nearest to its settings on the chart; `off`: one of them is another there; `many`: a line for each of several brokers, which is no one figure */
export function settingsOf(i: any, params: Shown['params']): { p: Record<string, number>; br: string; off: boolean; many: boolean } {
  const p: Record<string, number> = {}, hits = (s: object) => Object.keys(s).filter(k => params[k] !== undefined).length; let br = '', off = false, many = false;
  for (const q of i.p) { const by = q.o.map((o: any, k: number) => ({ k, o, d: away(o.s, params) })).filter((y: any) => y.d !== null).sort((a: any, b: any) => a.d - b.d || hits(b.o.s) - hits(a.o.s) || +(b.k === q.d) - +(a.k === q.d)); if (!by.length) { off = true; continue } p[q.k] = by[0].k; if (by[0].d > 1e-9) off = true; if (by[0].o.b) { const b = [params.brokers ?? []].flat().map(String); if (b.length !== 1) many = true; br = b[0] ?? '' } }
  return { p, br, off, many };
}
/** The indicators as figures of the table, each with the settings nearest to those on the chart. `other`: whose settings are others; `bare`: those that are no number here (a mark, a line alone, one the table has not) */
export function figuresOf(S: Screener, shown: readonly Shown[], tf: string): { of: Cond[]; other: string[]; bare: string[] } {
  const of: Cond[] = [], other: string[] = [], bare: string[] = [];
  for (const x of shown) {
    let i: any; try { i = S.ind(x.id) } catch { i = undefined } const f = i?.f.find((y: any) => y.kind === 'number'); if (!i || !f || of.length >= 12) { bare.push(x.id); continue }
    const { p, br, off: far, many } = settingsOf(i, x.params); let off = far;
    if (many) { bare.push(x.id); continue } /* a line for each of several brokers is no one figure */
    // whose clients: a setting of its own here, beside a broker or a class of brokers; where the buyer is "Foreign" it is said already
    if (CLIENTS in p) p[CLIENTS] = i.p.some((q: any) => q.k !== CLIENTS && q.o[p[q.k]]?.s.investors) ? 0 : Math.max(0, ['', 'Foreign', 'Domestic'].indexOf(list(x.params.investors)));
    const one = (t: string) => S.ask({ conds: [], uni: {}, like: { t: S.stocks()[0][0], d: 0, n: 1, of: [{ i: i.id, f: f.k, p, br, tf: t }] } }).like!.of[0]; let c: Cond | null = null; for (const t of [tf, DAY]) try { c = one(t); break } catch (e) { if (!(e instanceof Refused)) throw e }
    if (!c || !drawable(S, c)) { bare.push(x.id); continue } if (c.tf !== tf) off = true; if (off) other.push(x.id); of.push({ ...c, id: `f${of.length + 1}` });
  }
  return { of, other, bare };
}
/** What the picked candles were, figure by figure, from the stock's own files; a figure the stock has not on them is left out */
export async function wasOf(S: Screener, t: string, of: readonly Cond[], span: { from: string; to: string } | null): Promise<{ of: Cond[]; span: Span; was: Was[] }> {
  const xs = await Promise.all(of.map(c => valuesOf(S, t, c))), kept: Cond[] = [], was: Was[] = []; let n = Math.min(...of.map(c => S.kept(c))), at: Span | null = null;
  for (const x of xs) if (x && span) { const k = x.d.filter(d => d.slice(0, 10) >= span.from && d.slice(0, 10) <= span.to).length; if (k) n = Math.min(n, k) } if (!span) n = Math.min(n, 10);
  of.forEach((c, k) => { const x = xs[k]; if (!x) return; const z = span ? x.d.findLastIndex(d => d.slice(0, 10) <= span.to) : x.d.length - 1, a = z - n + 1; if (a < 0 || span && x.d[z].slice(0, 10) < span.from) return; const mine = two(x.v, a, n); if (!mine) return; const all: Two[] = []; for (let i = 0; i + n <= x.v.length; i++) { const y = two(x.v, i, n); if (y) all.push(y) }
    const usual = [0, 1].map(j => { const m = all.reduce((s, y) => s + y[j], 0) / all.length; return Math.sqrt(all.reduce((s, y) => s + (y[j] - m) ** 2, 0) / all.length) }); kept.push({ ...c, id: `f${kept.length + 1}` }); was.push([mine[0], mine[1], usual[0], usual[1]].map(y => Number(y.toPrecision(6))) as Was); at ??= { from: span?.from ?? x.d[a].slice(0, 10), to: x.d[z].slice(0, 10), n } });
  if (!at) throw new Refused('like', `${t} has none of these figures on the days picked.`); return { of: kept, span: at, was };
}
