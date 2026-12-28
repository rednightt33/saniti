/* The figures taken from the files of Broker P&L, Sector Analysis and the Leaderboard (src/pages.ts) against what those pages show of the same files, by the pages' own code. PNL_DIR names a folder of published files (<name>.json.gz): the same
   comparison then runs on them, every stock and every broker of the four periods. */
import assert from 'node:assert/strict';
import fs from 'node:fs'; import path from 'node:path'; import zlib from 'node:zlib';
import { test } from 'node:test';
import { readCatalog } from '../src/build.ts';
import { brokerKey, seriesKey } from '../src/keys.ts';
import { BKEYS } from '../../edge-bff/broker_pnl/src/model.ts';
import { KEEP } from '../src/calc.ts';
import { PAGES, pageInds, pageSeries } from '../src/pages.ts';
import { BROKERS } from './market.ts';
import { pnlFiles, shown, sidesOf, type Shown } from './pnl.ts';
import { M, calc, drillRows, sectorFiles } from './sector.ts';
import { leaderboardFiles } from './leaderboard.ts';
import { nrFNet, nrPerStock, nrPrem, nrPx, ownAvgRatio } from '../../edge-bff/leaderboard/src/model.ts';

const cat = readCatalog(), pageFile = (n: string, x: any) => PAGES.broker_pnl.read(n, x), pageFiles = () => PAGES.broker_pnl.files(pageInds(cat, 'broker_pnl'), []), ind = (id: string) => pageInds(cat).find(i => i.id === id)!, codes = BROKERS.map(b => b[0] as string), WHO = [['All brokers', undefined], ['Foreign', 'F'], ['Domestic', 'D']] as const;
/** the page's figure of each filter: a share there is a percent here */
const PAGE: Record<string, (x: Shown) => number> = {
  'pnl_held.n1': x => x.gDist * 100, 'pnl_held.n2': x => x.hInv ? x.unr : NaN, 'pnl_held.n3': x => x.gCost, 'pnl_sides.n1': x => x.held ? x.nUW / x.held * 100 : NaN, 'pnl_sides.n2': x => x.held ? x.nUW : NaN, 'pnl_gain.n3': x => x.held ? x.nPF : NaN,
  'pnl_loss.n1': x => x.depth * 100, 'pnl_loss.n2': x => x.nUW ? x.uwLoss : NaN, 'pnl_gain.n1': x => x.gainPct * 100, 'pnl_gain.n2': x => x.nPF ? x.pfGain : NaN, 'pnl_near.n1': x => x.near * 100, 'pnl_near.n2': x => Number.isFinite(x.nearest) ? x.nearest : NaN,
  'pnl_taken.n1': x => x.realized, 'pnl_net.n1': x => x.netF * 100, 'pnl_net.n2': x => x.netV, 'pnl_corr.n1': x => x.corr };
function compare(files: Record<string, { as_of: string; columns: string[]; rows: any[][] }>, tickers: string[], brokers: string[], slack: number): { figures: number; of: Set<string> } {
  const docs = Object.fromEntries(Object.entries(files).map(([n, x]) => [n, pageFile(n, x)])), S = new Map(pageSeries(cat, docs, tickers).map(([k, w, m]) => [k, { w, m }])), seen = new Set<string>(); let figures = 0;
  for (const at of ['1m', '3m', '6m', 'ytd']) { const sides = sidesOf(files[`broker_pnl-sides-${at}`]), f = files[`broker_pnl-stocks-${at}`], c = (x: string) => f.columns.indexOf(x), row = new Map(f.rows.filter(r => r[c('show_key')] === 'all').map(r => [`${r[0]} ${r[1]}`, r]));
    const say = (key: string, id: string, k: number, want: number, width: number, last = NaN) => { const s = S.get(key), got = s?.m.get(k)?.[0] ?? NaN; assert.ok(Number.isNaN(want) ? Number.isNaN(got) : Math.abs(got - want) <= slack * Math.max(1, Math.abs(want)) + (slack < 1e-6 ? 0 : id.startsWith('pnl_near') ? id.endsWith('n1') ? .51 / last : .0051 : /^pnl_(taken|net|held|loss|gain)\.n2|^pnl_taken/.test(id) ? 100 : .005), `${key} ${tickers[k]}: ${got}, the page ${want}`); if (s?.m.size) { assert.equal(s.w, width); seen.add(id) } figures += +!Number.isNaN(want) };
    tickers.forEach((t, k) => { const mine = sides.get(t) ?? [], all = row.get(`${t} all`), last = all?.[c('last_close')] ?? NaN, tv = all?.[c('traded_value')] ?? NaN;
      for (const [id, fig] of Object.entries(PAGE)) { const [i, fl] = id.split('.'), I = ind(i), who = I.p.find(p => p.k === 'who')!.o, n = I.p.find(p => p.k === 'period')!.o.findIndex(o => o.s.period === at); if (n < 0) continue;
        for (const [w, typ] of WHO) { const o = who.findIndex(x => x.t === w); if (o < 0) continue; const r = row.get(`${t} ${typ ?? 'all'}`); say(seriesKey(I, { f: fl, p: { who: o, period: n } }), id, k, r ? fig(shown(mine, { t, last, tv, corr: r[c('corr')] ?? NaN }, { typ })) : NaN, 1, last) }
        const one = who.findIndex(x => x.b); if (one >= 0) for (const b of brokers) { const own = mine.filter(x => x.key.startsWith(b)); say(brokerKey(seriesKey(I, { f: fl, p: { who: one, period: n } }), b), id, k, own.length ? fig(shown(mine, { t, last, tv, corr: NaN }, { broker: b })) : NaN, 1) } }
      // a broker with one kind of client in the stock did there what the page writes on its row
      for (const b of brokers) { const own = mine.filter(x => x.key.startsWith(b)); for (const v of BKEYS) { const key = brokerKey(seriesKey(ind('pnl_style'), { f: 's1', p: { who: 0, period: ['1m', '3m', '6m', 'ytd'].indexOf(at) }, pick: v }), b), on = S.get(key)?.m.has(k) ?? false; if (own.length === 1) say(key, 'pnl_style.s1', k, own[0].beh === v && (own[0].buyL || own[0].sellL) ? 0 : NaN, 2); else if (!own.length) assert.ok(!on) } } }) }
  return { figures, of: seen };
}
test('every figure is the one the Broker P&L page shows of the same files: the brokers together, foreign, domestic and one broker', () => {
  const stocks = ['T000', 'T001', 'T002', 'T003', 'T004', 'T005'], r = compare(pnlFiles('2026-10-27', stocks, codes), [...stocks, 'NEWS'], codes, 1e-9); assert.ok(r.figures > 3500, `${r.figures}`);
  assert.deepEqual([...r.of].sort(), pageInds(cat, 'broker_pnl').flatMap(i => i.f.map(f => `${i.id}.${f.k}`)).sort(), 'a filter of the catalog no comparison reached');
});
test('a file that lacks a column is refused by its name, one that is not there leaves its figures out', () => {
  const files = pnlFiles('2026-10-27', ['T000'], codes), n = 'broker_pnl-stocks-3m', x = files[n]; assert.throws(() => pageFile(n, { ...x, columns: x.columns.map(c => c === 'uw_loss' ? 'loss' : c) }), /broker_pnl-stocks-3m lacks the columns uw_loss/); assert.throws(() => pageFile(n, { rows: [] }), /no columns or rows/);
  assert.deepEqual(pageFiles().sort(), Object.keys(files).sort()); const { [n]: _, ...rest } = files, S = new Map(pageSeries(cat, Object.fromEntries(Object.entries(rest).map(([k, d]) => [k, pageFile(k, d)])), ['T000']).map(([k, , m]) => [k, m.size]));
  assert.equal(S.get('pnl_sides.n1:0:1'), 0); assert.equal(S.get('pnl_sides.n1:0:0'), 1); // one broker of that period needs the stocks' file as well (its close and the value traded); the other periods stay
  const n1 = (p: number) => [...S].filter(([k]) => k.startsWith(`pnl_held.n1:3:${p}@`)).reduce((a, [, m]) => a + m, 0); assert.equal(n1(1), 0); assert.ok(n1(0) > 10);
});
/** Sector Analysis: the newest day beside the page's own drill-down, rotation and breadth; the days before it beside the same page opened on files that end there */
function compareSectors(files: Record<string, any>, back: number[]): { figures: number; of: Set<string> } {
  const inds = pageInds(cat, 'sector'), day = Object.keys(files).find(n => n.startsWith('sector-day-'))!, T = files['sector-meta'].stocks.ticker as string[], S = new Map(PAGES.sector.series(inds, Object.fromEntries(Object.entries(files).map(([n, x]) => [n, PAGES.sector.read(n, x)])), T).map(([k, w, m]) => [k, { w, m }])), seen = new Set<string>(); let figures = 0;
  const say = (id: string, p: Record<string, number>, k: number, d: number, want: number | null | undefined, pick?: string) => { const [i, f] = id.split('.'), key = seriesKey(ind(i), { f, p, ...(pick ? { pick } : {}) }), s = S.get(key)!, got = s.m.get(k)?.[d] ?? NaN, w = want ?? NaN; assert.ok(Number.isNaN(w) ? Number.isNaN(got) : Math.abs(got - w) < 1e-9 * Math.max(1, Math.abs(w)), `${key} ${T[k]} ${d} days ago: ${got}, the page ${w}`); if (s.m.size) seen.add(id); figures += +!Number.isNaN(w) };
  for (const d of back) {
    // the page as it stood `d` days ago: its files cut there
    const n = files['sector-series'].dates.length - d, cut = (x: any): any => Array.isArray(x) ? x.slice(0, n) : x && typeof x === 'object' ? Object.fromEntries(Object.entries(x).map(([k, y]) => [k, cut(y)])) : x, series = cut(files['sector-series']), D = M.makeData(files['sector-meta'], series, { ...files[day], date: series.dates.at(-1) }), { SEC, IND } = drillRows({ D } as any), K = calc(D), E = D.E;
    const rank = (rows: any[], v: (x: any) => number | null) => { const xs = rows.filter(x => v(x) !== null); return M.rankOf(xs.map(x => x.nm), nm => v(xs.find(x => x.nm === nm))) }, by = [{ rows: SEC, of: (r: any) => r.sec }, { rows: IND, of: (r: any) => r.ind }];
    for (const [group, { rows, of }] of by.entries()) { const VS: ((x: any) => number | null)[] = [x => x.e1, x => x.eM, x => x.e3, x => M.minus(x.ry, M.retAt(D.IH, D.ytd(), E))], OWN: ((x: any) => number | null)[] = [x => x.r1, x => x.rM, x => x.r3, x => x.ry], ranks = VS.map(v => rank(rows, v)), named = new Map(rows.map(x => [x.nm, x]));
      for (const r of D.rows) { const k = T.indexOf(r.t), x = named.get(of(r) ?? ''); for (let period = 0; period < 4; period++) { say('sec_gain.n1', { group, period }, k, d, x && VS[period](x)); say('sec_gain.n2', { group, period }, k, d, x && OWN[period](x)); say('sec_rank.n1', { group, period }, k, d, x && VS[period](x) !== null ? ranks[period][x.nm] : null) }
        say('sec_rank.n2', { group, period: 1 }, k, d, x?.rt); const g = x && M.rotation(group ? D.indLevel(x.nm) : D.sec(x.nm), D.IH); say('sec_map.n1', { group }, k, d, g?.rs[E]); say('sec_map.n2', { group }, k, d, g?.mom[E]);
        if (!d) { for (const q of M.QUADS) { const now = S.get(seriesKey(ind('sec_map'), { f: 's1', p: { group }, pick: q }))!.m.get(k)?.[0]; assert.equal(now === 0, !!x && x.quad === q, `${r.t} ${q}`); seen.add('sec_map.s1').add('sec_map.s2') } for (const [period, own] of [r.r5d, r.r1m, r.r3m].entries()) say('vs_sector.n1', { group, period }, k, 0, x && M.minus(own, OWN[period](x))) }
        if (!group) { say('sec_breadth.n1', { against: 0 }, k, d, x?.ema); const b = D.breadth(r.sec), u = M.aud1d(b, E); say('sec_breadth.n1', { against: 1 }, k, d, x && b ? M.share(b.a200[E], b.n200[E]) : null); say('sec_up.n1', {}, k, d, x && u ? M.share(u.u, u.N) : null); if (x) assert.equal(x.quad, K.q[x.nm][E]) } } } }
  // the last day a group came into a quadrant, by hand
  for (const group of [0, 1]) for (const q of M.QUADS) { const c = S.get(seriesKey(ind('sec_map'), { f: 's2', p: { group }, pick: q }))!, D = M.makeData(files['sector-meta'], files['sector-series'], files[day]); for (const r of D.rows) { const n = (group ? r.ind : r.sec) ?? '', a = group ? D.indLevel(n) : D.sec(n), g = M.rotation(a, D.IH), at = (d: number) => M.quad(g.rs[D.E - d], g.mom[D.E - d]); let d = 0; while (d < KEEP && !(at(d) === q && at(d + 1) !== null && at(d + 1) !== q)) d++; assert.deepEqual(c.m.get(T.indexOf(r.t)), a.length && d < KEEP ? [NaN, d] : undefined, `${r.t} ${q}`) } }
  return { figures, of: seen };
}
test('every figure of a sector or an industry is the one Sector Analysis shows, on its newest day and on the days before', () => {
  const dates = Array.from({ length: 300 }, (_, k) => new Date(Date.UTC(2025, 11, 1 + k)).toISOString().slice(0, 10)), r = compareSectors(sectorFiles(dates, Array.from({ length: 13 }, (_, k) => `T${String(k).padStart(3, '0')}`)), [0, 1, 7, 20]); assert.ok(r.figures > 1500, `${r.figures}`);
  assert.deepEqual([...r.of].sort(), pageInds(cat, 'sector').flatMap(i => i.f.map(f => `${i.id}.${f.k}`)).sort(), 'a filter of the catalog no comparison reached');
  for (const [n, x, re] of [['sector-series', { dates: [] }, /sector-series lacks dates, index, sector, breadth, industry/], ['sector-day-2026-01-02', { date: 'x', stocks: { i: [] } }, /lacks stocks/], ['sector-meta', null, /lacks sectors, stocks, periods/]] as const) assert.throws(() => PAGES.sector.read(n, x), re);
  const files = sectorFiles(dates, ['T000']); delete files['sector-series']; assert.ok(PAGES.sector.series(pageInds(cat, 'sector'), files, ['T000']).every(x => !x[2].size));
});
/** the Leaderboard: the figures of `leaderboard-day` as the page reads them, and the deals of a window beside the page's own sums of the same rows; the value and the price once more by hand */
function compareDeals(files: Record<string, any>, back: number[]): { figures: number; of: Set<string> } {
  const inds = pageInds(cat, 'leaderboard'), day = files['leaderboard-day'], R = files['leaderboard-nonreg-recent'], T = [...day.stocks.t, 'NEWS'] as string[], S = new Map(PAGES.leaderboard.series(inds, Object.fromEntries(Object.entries(files).map(([n, x]) => [n, PAGES.leaderboard.read(n, x)])), T).map(([k, w, m]) => [k, { w, m }])), seen = new Set<string>(), E = R.sessions.length - 1, c = (k: string) => R.columns.indexOf(k); let figures = 0;
  const say = (id: string, p: Record<string, number>, k: number, d: number, want: number | null | undefined) => { const [i, f] = id.split('.'), key = seriesKey(ind(i), { f, p }), s = S.get(key)!, got = s.m.get(k)?.[d] ?? NaN, w = want ?? NaN; assert.ok(Number.isNaN(w) ? Number.isNaN(got) : Math.abs(got - w) <= 1e-9 * Math.max(1, Math.abs(w)), `${key} ${T[k]} ${d} days ago: ${got}, the page ${w}`); if (s.m.size) seen.add(id); figures += +!Number.isNaN(w) };
  const rows = R.rows.map((r: any[]) => ({ d: r[c('d')], t: r[c('t')], board: r[c('board')], v: r[c('value')], px: r[c('price')], close: r[c('close')], prem: r[c('prem_pct')], fb: r[c('fbuy')], fs: r[c('fsell')], buyers: [], sellers: [] }));
  T.forEach((t, k) => { const j = day.stocks.t.indexOf(t), z = day.stocks.foreign_z5[j]; say('lb_unusual.n1', { who: 0 }, k, 0, z); say('lb_unusual.n1', { who: 1 }, k, 0, z == null ? null : -z); say('lb_unusual.n2', { who: 0 }, k, 0, day.stocks.foreign_pctl5[j]); say('lb_unusual.n2', { who: 1 }, k, 0, day.stocks.domestic_pctl5[j]) });
  for (const [board, b] of ['nego', 'cash'].entries()) for (const [window, n] of [1, 5, 10, 20].entries()) for (const d of back) { const on = new Set(R.sessions.slice(E - d - n + 1, E - d + 1)), mine = rows.filter((r: any) => r.board === b && on.has(r.d)), page = nrPerStock(mine);
    T.forEach((t, k) => { const known = t !== 'NEWS', o = page.get(t), own = mine.filter((r: any) => r.t === t), per = R.sessions.map(() => 0) as number[]; for (const [i, v] of R.daily[b][t] ?? []) per[i] = v; const p = { window, board }, sum = own.reduce((a: number, r: any) => a + r.v, 0);
      say('nego_value.n1', p, k, d, known ? sum : null); if (o) assert.ok(Math.abs(o.v - sum) < 1); say('nego_value.n3', p, k, d, !known ? null : o ? nrFNet(o) : 0); say('nego_value.n2', p, k, d, known ? ownAvgRatio(per, E - d, n, 0) : null); say('nego_price.n1', p, k, d, o && nrPrem(o)); say('nego_price.n2', p, k, d, o && nrPx(o));
      if (own.length && own.every((r: any) => typeof r.prem === 'number')) assert.ok(Math.abs(own.reduce((a: number, r: any) => a + r.prem * r.v, 0) / sum - S.get(seriesKey(ind('nego_price'), { f: 'n1', p }))!.m.get(k)![d]) < 1e-6) }) }
  return { figures, of: seen };
}
test('every figure of the Leaderboard is the one that page shows: the past year, the deals outside the market and their price, today and on the days before', () => {
  const dates = Array.from({ length: 312 }, (_, k) => new Date(Date.UTC(2025, 11, 1 + k)).toISOString().slice(0, 10)), T = Array.from({ length: 13 }, (_, k) => `T${String(k).padStart(3, '0')}`), files = leaderboardFiles(dates, T), r = compareDeals(files, [0, 1, 7, 20]); assert.ok(r.figures > 1500, `${r.figures}`);
  assert.deepEqual([...r.of].sort(), pageInds(cat, 'leaderboard').flatMap(i => i.f.map(f => `${i.id}.${f.k}`)).sort(), 'a filter of the catalog no comparison reached');
  assert.throws(() => PAGES.leaderboard.read('leaderboard-day', { stocks: { t: [] } }), /leaderboard-day lacks foreign_z5, foreign_pctl5, domestic_pctl5/); assert.throws(() => PAGES.leaderboard.read('leaderboard-nonreg-recent', { rows: [] }), /lacks sessions, nego, cash/); assert.throws(() => PAGES.leaderboard.read('leaderboard-nonreg-recent', { ...files['leaderboard-nonreg-recent'], columns: ['d', 't'] }), /lacks the columns board, value/);
});
test('the published Leaderboard files of PNL_DIR', { skip: !process.env.PNL_DIR && 'PNL_DIR names no folder' }, () => {
  const files = Object.fromEntries(PAGES.leaderboard.files(pageInds(cat, 'leaderboard'), []).map(n => [n, JSON.parse(zlib.gunzipSync(fs.readFileSync(path.join(process.env.PNL_DIR!, `${n}.json.gz`))).toString('utf8'))])); console.log(JSON.stringify({ files: Object.keys(files), figures: compareDeals(files, [0, 1, 5, 10, 20]).figures }));
});
test('the published sector files of PNL_DIR', { skip: !process.env.PNL_DIR && 'PNL_DIR names no folder' }, () => {
  const all = fs.readdirSync(process.env.PNL_DIR!).filter(f => /^sector-(meta|series|day-.*)\.json\.gz$/.test(f)).map(f => f.replace('.json.gz', '')), files = Object.fromEntries(PAGES.sector.files(pageInds(cat, 'sector'), all).map(n => [n, JSON.parse(zlib.gunzipSync(fs.readFileSync(path.join(process.env.PNL_DIR!, `${n}.json.gz`))).toString('utf8'))]));
  console.log(JSON.stringify({ files: Object.keys(files), ...compareSectors(files, [0, 1, 5, 10, 20]), of: undefined }));
});
test('the published files of PNL_DIR', { skip: !process.env.PNL_DIR && 'PNL_DIR names no folder' }, () => {
  const files = Object.fromEntries(pageFiles().map(n => [n, JSON.parse(zlib.gunzipSync(fs.readFileSync(path.join(process.env.PNL_DIR!, `${n}.json.gz`))).toString('utf8'))])), T = [...new Set(Object.values(files).flatMap((f: any) => f.rows.map((r: any[]) => r[f.columns.indexOf('ticker')] as string)))].sort(), B = [...new Set(files['broker_pnl-sides-ytd'].rows.map((r: any[]) => r[2] as string))].sort() as string[];
  // the file's stock rows are rounded (rupiah whole, the nearest cost to a cent); the sides added up differ by as much
  const r = compare(files, T, B, 2e-4); console.log(JSON.stringify({ stocks: T.length, brokers: B.length, figures: r.figures }));
});
