/* Tables in place of a list of stocks (UD989 phase 2, UD1001; the user 2026-12-28: "A dan B --> AI screener phase 2", "Ya, desain wise sudah oke"): figures put together by sector, industry or investor, a figure of some stocks through time
   (days, weeks, months), the months of the year, and what is out of the ordinary. The model writes which (chat.ts `readTable`); what works them out is what the connector asks too (groups.ts, said.ts, seasons.ts, unusual.ts), so
   both say the same. A page gets the figures and the words of their heads, and writes the sentence above them itself. */
import { SHAPES, type TableAsk, type TableFigure } from './chat.ts';
import { TRADED } from './after.ts';
import { DAY } from './keys.ts';
import { grouped, type GroupBy, type Groups } from './groups.ts';
import { figures } from './said.ts';
import { seasons, type Seasons } from './seasons.ts';
import { DAYS_KEPT, Refused, type Ask, type Screener } from './screen.ts';
import { unusual, type Mark } from './unusual.ts';
import { brieflyOf, headOf, titleOf, unitIn, type Head } from './words.ts';

/** the most stocks of a table through time, the most traded first; and of a list of what is unusual */
export const MOST_GRID = 40, MOST_ODD = 100;
/** a figure in words: whole for its chip, in two lines for its head */
export interface Figure extends Head { i: string; text: string; unit: string }
export interface Grid { every: 'day' | 'week' | 'month'; spans: { from: string; to: string }[]; rows: { t: string; name: string; sector: string | null; v: (number | null)[]; end: number | null }[]; /** what the last column is: the days past a number, or the whole stretch */ end: 'count' | 'total' | null; /** the stocks there are, where not all are shown */ of: number; few?: 1 }
export interface Odd { of: number; count: number; stocks: { t: string; name: string; last: number | null; chg: number | null; marks: Mark[] }[]; /** stocks with a signal few others gave, the rarest first */ rare: { t: string; name: string; last: number | null; chg: number | null; signals: { n: string; what: string; count: number }[] }[] }
export type Tabled = { figures: Figure[]; ask: Ask } & (({ shape: 'groups'; /** each week or month of the figure a column, the oldest first, with the whole stretch beside them */ sheet?: { every: 'week' | 'month'; spans: { from: string; to: string }[]; rows: { name: string; v: (number | null)[]; end: number | null }[]; end: 'total' } } & Omit<Groups, 'rows'> & { rows: (Groups['rows'][number] & { /** the name a request has for it, where it is another */ key?: string })[] }) | ({ shape: 'time' } & Grid) | ({ shape: 'months'; /** the stocks whose months stand beside IHSG's */ stocksOf?: { t: string; name: string }[] } & Omit<Seasons, 'ask'>) | ({ shape: 'unusual' } & Odd));

/** a table's request as a page or a history sends it back, checked as when it was made */
export function tableOf(x: any, S: Screener): TableAsk {
  const no = (f: string, m: string): never => { throw new Refused(`table.${f}`, m) }; if (!x || typeof x !== 'object' || !SHAPES.includes(x.shape)) return no('shape', `shape is ${JSON.stringify(x?.shape)?.slice(0, 40)}. Send ${SHAPES.map(s => `"${s}"`).join(', ')}.`);
  const fs: any[] = Array.isArray(x.figures) ? x.figures : no('figures', 'figures must be a list.'), of = fs.length ? S.ask({ conds: [], uni: {}, like: { t: S.stocks()[0][0], d: 0, of: fs, n: 1 } as any }).like!.of : [];
  if (x.shape === 'time' && of.length !== 1) no('figures', 'A table through time is of one figure.'); const c = x.count; if (c != null && (c.op !== 'above' && c.op !== 'below' || typeof c.v !== 'number' || !Number.isFinite(c.v))) no('count', 'count is {"op": "above" or "below", "v": a number}.');
  return { shape: x.shape, figures: of.map((f, k): TableFigure => ({ ...f, ...(fs[k].last != null ? { last: fs[k].last } : {}), ...(fs[k].every != null ? { every: fs[k].every } : {}), ...(fs[k].how != null ? { how: fs[k].how } : {}) })), ...(x.by != null ? { by: x.by } : {}), ...(x.first != null ? { first: x.first } : {}), ...(x.order === 'lowest' ? { order: 'lowest' as const } : {}), ...(x.month != null ? { month: x.month } : {}), ...(c != null ? { count: { op: c.op, v: c.v } } : {}) };
}

/** the figure of some stocks on each day, or in each week or month, the oldest first */
function grid(S: Screener, cat: any, a: Ask, t: TableAsk): Grid {
  const f = t.figures[0], { hit } = S.matching(a), ks = Array.from(hit.keys()).filter(k => hit[k]); if (!ks.length) throw new Refused('conds', 'No stock is left to tell the figure of.');
  if (f.tf !== DAY) throw new Refused('figures[0].tf', 'A table through time is read on the days.'); if (f.last === undefined && !f.every) throw new Refused('figures[0].last', `Which columns: last (2 to ${DAYS_KEPT} days), or every ("week" or "month") with dates.`);
  // the stocks named keep their order; else the most traded come first, and only so many
  const named = a.uni.only.length && !a.conds.length, by = (k: number) => S.stock(k) as any, ordered = named ? a.uni.only.map(x => S.at(x)).filter(k => hit[k]) : ks.sort((x, y) => (by(y).adv20_idr ?? 0) - (by(x).adv20_idr ?? 0)), some = ordered.slice(0, MOST_GRID), stocks = some.map(k => S.stock(k).ticker), told = figures({ stocks, of: [f] }, cat, S), of = told.of[0];
  const spans = f.every ? S.periods(f, f.every)!.map(r => ({ from: r.from, to: r.to })) : (of.days ?? []).map(d => ({ from: d, to: d })), n = spans.length, whole = f.every ? S.column({ ...f, op: 'gt', v: 0 }).v : null, c = t.count, short = (x: number) => Number.isFinite(x) ? Number(x.toPrecision(7)) : null;
  const rows = some.map(k => { const r = S.stock(k), v = (told.rows[r.ticker][0] as (number | null)[]).slice(0, n).reverse(); return { t: r.ticker, name: r.name, sector: r.sector, v, end: c ? v.filter(x => x !== null && (c.op === 'above' ? x > c.v : x < c.v)).length : whole ? short(whole[k]) : null } }), end = c ? 'count' as const : whole ? 'total' as const : null, low = t.order === 'lowest' ? 1 : -1;
  // stocks a person named stay in their own order, but for a count, which says which come first
  if (end && (!named || c)) rows.sort((x, y) => (x.end === null ? 1 : 0) - (y.end === null ? 1 : 0) || (x.end! - y.end!) * low); return { every: f.every ?? 'day', spans: spans.reverse(), rows, end, of: ks.length, ...(of.few ? { few: 1 as const } : {}) };
}

/** A table worked out. What it refuses names a field of `t`, or of the conditions and stocks. */
export async function tabled(S: Screener, cat: any, a: Ask, t: TableAsk, now = ''): Promise<Tabled> {
  const inds = new Map<string, any>(cat.indicators.map((i: any) => [i.id, i])), called = S.called(), names = new Map(called.map(l => [l.code, l.name])), figs = t.figures.map((c): Figure => { const i = inds.get(c.i), f = i.f.find((x: any) => x.k === c.f); return { i: c.i, text: brieflyOf(titleOf(c.last || c.every ? { ...c, back: 1 } : c, i, names, inds), c, now), unit: unitIn(i, f, c), ...(c.with ? { head: 'Difference', sub: '' } : headOf(c, i, now)) } }).map(f => t.by === 'investor' ? { ...f, text: `Net buying (${f.sub})`, head: 'Net buying' } /* everybody's, whoever the figure is named after */ : f);
  if (t.shape === 'months') { if (!S.bars) throw new Refused('shape', 'The prices since 2018 are being prepared here. Ask again in a few minutes.'); const { ask, ...x } = await seasons(S, a, t.month, t.order === 'lowest'), order = x.names ? a.uni.only.filter(n => x.names!.includes(n)) : []; if (x.names) { const at = order.map(n => x.names!.indexOf(n)); x.names = order; x.months = x.months!.map(m => ({ ...m, each: at.map(k => m.each![k]) })) } return { shape: 'months', figures: [], ask, ...x, ...(x.names ? { stocksOf: x.names.map(n => ({ t: n, name: S.name(n) })) } : {}) } }
  if (t.shape === 'unusual') { if (a.conds.length) throw new Refused('conds', 'What is unusual is told of stocks, not of conditions.'); const x = await unusual(a, cat, S), rare = new Map<string, Odd['rare'][number]>();
    for (const s of x.signals) for (const k of s.stocks) { const r = S.stock(S.at(k)), y = rare.get(k) ?? { t: k, name: r.name, last: r.last, chg: r.chg_1d_pct, signals: [] }; y.signals.push({ n: s.n, what: s.what, count: s.count }); rare.set(k, y) }
    return { shape: 'unusual', figures: [], ask: x.ask, of: x.of, count: x.count, stocks: x.stocks.slice(0, MOST_ODD).map(({ t: k, name, last, chg, marks }) => ({ t: k, name, last, chg, marks })), rare: [...rare.values()].sort((p, q) => p.signals[0].count - q.signals[0].count || q.signals.length - p.signals.length) } }
  // without a word on size, those that hardly trade are left out, as of the months and of what is unusual: one trade is all of their day
  if (t.shape === 'time') { const u = a.uni, big = !a.conds.length && u.adv === null && u.price === null && !u.only.length ? S.ask({ ...a, uni: { ...u, ...TRADED } }) : a, b = big !== a && !S.count(big) ? a /* a sector whose stocks all trade little is still told */ : big; return { shape: 'time', figures: figs, ask: b, ...grid(S, cat, b, t) } }
  // each week or month is told beside the whole stretch, which says which rows come first
  const every = t.figures[0]?.every, ask1 = (figures: TableFigure[]) => grouped({ ask: a, by: [t.by as GroupBy], figures, first: t.first, order: t.order }, cat, S), x = ask1(t.figures.map(f => ({ ...f, every: undefined }))), parts = every ? ask1(t.figures) : null, at = new Map(parts?.rows.map(r => [r.name, r.v]));
  const sheet = parts && { every: every!, end: 'total' as const, spans: S.periods(t.figures[0], every!)!.map(r => ({ from: r.from, to: r.to })).reverse(), rows: x.rows.map(r => ({ name: r.name, v: [...at.get(r.name) ?? []].reverse(), end: r.v[0] })) }, codes = t.by === 'group' ? new Map(called.map(l => [l.name, l.code])) : null;
  return { shape: 'groups', figures: figs, ask: a, ...x, ...(sheet ? { sheet } : {}), ...(parts?.few ? { few: 1 as const } : {}), rows: x.rows.map(r => ({ ...r, ...(codes?.has(r.name) ? { key: codes.get(r.name)! } : {}) })) };
}
