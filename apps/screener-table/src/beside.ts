/* The chart that stands above an answer of one stock (UD1032, the user 2026-12-29: "Chart otomatis"; "Chart di atas"): every answer that is of one stock and of its price or an indicator has the stock's candles over its details, with what the
   answer is told by on them and under them (panes.ts draws, as for a question about figures); where nothing of it can be drawn, its averages of 20 and 50. An answer that has a chart of its own keeps that one, and one about something else has
   none: which brokers bought it, through which filters it comes. A list of stocks has none. The caller of the connector is told figures, not pictures: only the page's own answers carry it (ask.ts). */
import { DAY } from './keys.ts';
import { log } from '../../screener-worker/src/log.ts';
import { Away } from './one.ts';
import { MOST_DRAWN, draw, drawable, fetchFor, type Drawing, type Read } from './panes.ts';
import type { Ask, Cond, Screener } from './screen.ts';

/** the averages a chart has where nothing else is asked */
export const USUAL = ['20', '50'];
export const usualOf = (S: Screener, tf: string): Cond[] => { const sma = S.ind('I01') as any, p = sma.p[0]; return USUAL.map((t, k) => ({ id: `c${k + 1}`, i: 'I01', f: 'n1', op: 'gt', v: 0, v2: null, n: 1, p: { [p.k]: p.o.findIndex((o: any) => o.t === t) }, sh: 0, br: '', two: 0, pick: '', tf })) };
/** A condition as the figure it is drawn by: the figure itself where it is read against its past, its industry or as a change; the number of the same indicator where it is an event of it ("MACD crossed up") */
export function pictured(S: Screener, c: Cond, k: number): Read | null { const r = readOf(S, c, k); return r && repeats(r) ? null : r }
function readOf(S: Screener, c: Cond, k: number): Read | null {
  const ind = S.ind(c.i) as any, f = ind?.f.find((x: any) => x.k === c.f); if (!f || c.with || c.dates) return null; const own = f.kind === 'signal' ? ind.f.find((x: any) => x.kind === 'number') : f; if (!own) return null;
  return drawable(S, { id: `c${k + 1}`, i: c.i, f: own.k, op: 'gt', v: 0, v2: null, n: 1, p: c.p, sh: 0, br: c.br, two: c.two, pick: '', tf: c.tf });
}
/** what is worked out from the price and nothing else, its change (I17) or its distance from a high, the candles show already: a pane of it says nothing more */
const repeats = (r: Read): boolean => r.def.group === 'tech' && r.def.kind === 'num' && (r.reg ? r.reg.id === 'I17' : !/"(?:volume|vs_index)"/.test(JSON.stringify(r.def.ref)));
/** which stock an answer is of, and by what it is told; null where it is of several, of none, or not about its price */
export function oneOfThem(S: Screener, x: any): { t: string; cs: Cond[]; /** told by a topic, whose chip has one colour: its figures take theirs from the first on, and two panes of them are enough, for all of them stand under the chart */ topic?: true } | null {
  const a = x.ask as Ask | undefined, of = (b: Ask): Cond[] => b.topics ? b.topics.flatMap(t => S.made1.get(t.t)!.map(m => m.cs[0])) : [...b.conds, ...(b.rank ? [b.rank.c as Cond] : [])];
  if (x.facts) return x.facts.chart || x.facts.brokers ? null : { t: x.stock, cs: [] }; if (a?.as_of) return null /* its candles run on to today */;
  if (x.kind === 'days') return { t: x.stock, cs: of(a!) }; if (x.data) return x.data.shape === 'time' && x.data.rows.length === 1 ? { t: x.data.rows[0].t, cs: x.table.figures } : null;
  return x.answer?.rows.length === 1 && !a!.like ? { t: x.answer.rows[0].t, cs: of(a!), ...(a!.topics ? { topic: true as const } : {}) } : null;
}
/** The answer with its chart. A chart that cannot be made leaves the answer as it is: it was asked for by nobody, and what the person asked is told */
export async function withChart<T extends object>(S: Screener, x: T): Promise<T & { beside?: Drawing }> {
  const one = oneOfThem(S, x); if (!one) return x; const all = one.cs.flatMap((c, k) => pictured(S, c, k) ?? []).map((r, k) => one.topic ? { ...r, c: { ...r.c, id: `c${k + 1}` } } : r), tf = all[0]?.c.tf ?? DAY /* one chart is on one timeframe: that of the first */, usual = (f: string) => usualOf(S, f).flatMap(c => drawable(S, c) ?? []);
  for (const [f, rs] of [[tf, all.filter(r => r.c.tf === tf).slice(0, MOST_DRAWN)], [tf, usual(tf)], ...(tf === DAY ? [] : [[DAY, usual(DAY)]])] as [string, Read[]][]) {
    if (!rs.length) continue; try { const got = await fetchFor(S, one.t, rs, f), { drawing } = draw(S, one.t, rs, f, got.bars, got.traded); if (drawing) { const { left: _, blank: _1, ...d } = drawing; return { ...x, beside: { ...d, ...(one.topic ? { panes: d.panes.slice(0, 2) } : {}) } } } }
    catch (e) { if (!(e instanceof Away)) log('error', 'CHART_FAILED', { ticker: one.t, reason: (e as Error).message.slice(0, 200) }) } }
  return x;
}
