/* Sector Analysis's figures for the Screener (pages.ts; SECTOR_FORMULAS.md sections 4, 5, 7 and 8): the sector or the industry a stock is in, given to each of its stocks. `sector-series` holds the last 300 market days of
   the sectors' indices, the industries' levels, IHSG and the counts of stocks, so every figure has its last days as a price has; `sector-day-<date>` the stocks' own gains, of its day alone. Which stock is in which sector
   is `sector-meta`'s, today's list for every day, as on the page. */
import { DataError } from '../../edge-bff/backtest/src/core/datafile.ts';
import * as M from '../../edge-bff/sector/src/model.ts';
import { KEEP } from './calc.ts';
import { seriesKey } from './keys.ts';
import { choicesOf, type Page, type Series } from './page.ts';

type N = M.N; const DAY = /^sector-day-\d{4}-\d\d-\d\d$/, META = 'sector-meta', SERIES = 'sector-series', n0 = (x: N | undefined) => typeof x === 'number' && Number.isFinite(x) ? x : NaN;
/** the stock's own gain in the day file, by the page's name of the period */
const OWN: Record<string, 'r5d' | 'r1m' | 'r3m'> = { '1W': 'r5d', '1M': 'r1m', '3M': 'r3m' };
const HAS: Record<string, [string, (x: any) => boolean][]> = {
  [META]: [['sectors', x => Array.isArray(x.sectors)], ['stocks', x => Array.isArray(x.stocks?.ticker) && Array.isArray(x.stocks.sector) && Array.isArray(x.stocks.industry)], ['periods', x => !!x.periods]],
  [SERIES]: [['dates', x => Array.isArray(x.dates) && x.dates.length > KEEP], ['index', x => Array.isArray(x.index?.IHSG)], ['sector', x => !!x.sector], ['breadth', x => !!x.breadth], ['industry', x => !!x.industry]],
  day: [['date', x => typeof x.date === 'string'], ['stocks', x => Array.isArray(x.stocks?.i) && Object.values(OWN).every(k => Array.isArray(x.stocks[k]))]] };

export const sector: Page = {
  day: 'price', kind: 'market',
  files: (inds, there) => inds.length ? [META, SERIES, ...there.filter(n => DAY.test(n)).sort().slice(-1)] : [],
  read(name, x) { const none = (HAS[name] ?? HAS.day).filter(([, ok]) => !x || !ok(x)).map(([k]) => k); if (none.length) throw new DataError('DATA_INTEGRITY', `${name} lacks ${none.join(', ')}.`, name); return x },
  series(inds, docs, tickers) {
    const day = Object.keys(docs).find(n => DAY.test(n)), empty = !docs[META] || !docs[SERIES] || !day, D = empty ? null : M.makeData(docs[META] as any, docs[SERIES] as any, docs[day!] as any), out: Series[] = [], days = Array.from({ length: KEEP }, (_, d) => d);
    // the sectors and the industries as the page lists them, each with its line over the days
    const lines: Record<string, Map<string, N[]>> = { sector: new Map(D?.names.map(n => [n, D.sec(n)])), industry: new Map(D?.names.flatMap(s => D.industries(s)).filter(n => D!.series.industry?.[n]).map(n => [n, D!.indLevel(n)])) };
    const mine = new Map(D?.rows.map(r => [r.t, r])), of = (g: string, t: string) => { const r = mine.get(t); return (g === 'sector' ? r?.sec : r?.ind) ?? '' }, gain = (a: N[], i: number, p: string): N => p === 'YTD' ? M.retAt(a, D!.ytd(i), i) : M.ret(a, i, D!.P(p)), beside = (a: N[], i: number, p: string) => M.minus(gain(a, i, p), gain(D!.IH, i, p));
    const memo = new Map<string, unknown>(), once = <T>(k: string, f: () => T): T => { if (!memo.has(k)) memo.set(k, f()); return memo.get(k) as T };
    /** each group's figure on a day: the groups without one are not counted among the ranked */
    const ranked = (g: string, p: string, i: number) => once(`${g} ${p} ${i}`, () => { const xs = [...lines[g]].map(([n, a]) => ({ n, ex: beside(a, i, p), rt: null as N })).filter(x => x.ex !== null), rank = M.rankOf(xs.map(x => x.n), n => xs.find(x => x.n === n)!.ex); M.rate(xs, 'ex'); return new Map(xs.map(x => [x.n, { rank: rank[x.n], rate: x.rt }])) });
    const map = (g: string, n: string) => once(`map ${g} ${n}`, () => { const r = M.rotation(lines[g].get(n)!, D!.IH); return { ...r, q: r.rs.map((x, i) => M.quad(x, r.mom[i])) } });
    const FIG: Record<string, (g: string, n: string, i: number, p: string) => N> = {
      gain_vs: (g, n, i, p) => beside(lines[g].get(n)!, i, p), gain: (g, n, i, p) => gain(lines[g].get(n)!, i, p), rank: (g, n, i, p) => ranked(g, p, i).get(n)?.rank ?? null, rate: (g, n, i, p) => ranked(g, p, i).get(n)?.rate ?? null,
      strength: (g, n, i) => map(g, n).rs[i], momentum: (g, n, i) => map(g, n).mom[i], above50: (_, n, i) => M.breadthLine(D!.breadth(n), 50)[i], above200: (_, n, i) => M.breadthLine(D!.breadth(n), 200)[i], up: (_, n, i) => { const c = M.aud1d(D!.breadth(n), i); return c && M.share(c.u, c.N) } };
    /** the days a group's figure is kept of, the newest first; `ago`: how many days ago it stood in a quadrant, or came into it */
    const kept = (f: (n: string, i: number) => N, n: string) => days.map(d => n0(f(n, D!.E - d))), ago = (n: string, g: string, ok: (q: M.Quad | null, was: M.Quad | null) => boolean) => { const { q } = map(g, n), d = days.find(d => ok(q[D!.E - d], q[D!.E - d - 1])); return d ?? NaN };
    for (const i of inds) for (const p of i.p.reduce((xs: Record<string, number>[], q) => xs.flatMap(x => q.o.map((_, n) => ({ ...x, [q.k]: n }))), [{}])) {
      const set = Object.assign({}, ...i.p.map(q => q.o[p[q.k]].s)) as Record<string, string>, g = set.group ?? 'sector', at = set.period;
      for (const f of i.f) for (const pick of f.pick ?? [undefined]) {
        const key = seriesKey(i, { f: f.k, p, ...(pick ? { pick: pick.v } : {}) }), fig = f.o!.fig! + (set.ema ?? ''); if (!D) { out.push([key, KEEP, new Map()]); continue }
        if (fig === 'own_vs') { const line = (n: string) => gain(lines[g].get(n)!, D.E, at); out.push([key, 1, new Map(tickers.flatMap((t, k) => { const n = of(g, t), v = lines[g].has(n) ? n0(M.minus(mine.get(t)![OWN[at]], line(n))) : NaN; return Number.isNaN(v) ? [] : [[k, [v]] as [number, number[]]] }))]); continue }
        const each = new Map([...lines[g].keys()].map(n => [n, fig === 'is' ? [ago(n, g, q => q === pick!.v), NaN] : fig === 'came' ? [NaN, ago(n, g, (q, was) => q === pick!.v && was !== null && was !== q)] : kept((x, d) => FIG[fig](g, x, d, at), n)]));
        out.push([key, pick ? 2 : KEEP, new Map(tickers.flatMap((t, k) => { const v = each.get(of(g, t)); return v?.some(x => !Number.isNaN(x)) ? [[k, v] as [number, number[]]] : [] }))]);
      } }
    return out;
  },
};
