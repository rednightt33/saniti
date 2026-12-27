/* The figures taken from the Broker P&L page's files (src/pages.ts) against what that page shows of the same files, by the page's own code. PNL_DIR names a folder of published files (<name>.json.gz): the same
   comparison then runs on them, every stock and every broker of the four periods. */
import assert from 'node:assert/strict';
import fs from 'node:fs'; import path from 'node:path'; import zlib from 'node:zlib';
import { test } from 'node:test';
import { readCatalog } from '../src/build.ts';
import { brokerKey, seriesKey } from '../src/keys.ts';
import { BKEYS } from '../../edge-bff/broker_pnl/src/model.ts';
import { pageFile, pageFiles, pageInds, pageSeries } from '../src/pages.ts';
import { BROKERS } from './market.ts';
import { pnlFiles, shown, sidesOf, type Shown } from './pnl.ts';

const cat = readCatalog(), ind = (id: string) => pageInds(cat).find(i => i.id === id)!, codes = BROKERS.map(b => b[0] as string), WHO = [['All brokers', undefined], ['Foreign', 'F'], ['Domestic', 'D']] as const;
/** the page's figure of each filter: a share there is a percent here */
const PAGE: Record<string, (x: Shown) => number> = {
  'pnl_held.n1': x => x.gDist * 100, 'pnl_held.n2': x => x.hInv ? x.unr : NaN, 'pnl_held.n3': x => x.gCost, 'pnl_sides.n1': x => x.held ? x.nUW / x.held * 100 : NaN, 'pnl_sides.n2': x => x.held ? x.nUW : NaN, 'pnl_gain.n3': x => x.held ? x.nPF : NaN,
  'pnl_loss.n1': x => x.depth * 100, 'pnl_loss.n2': x => x.nUW ? x.uwLoss : NaN, 'pnl_gain.n1': x => x.gainPct * 100, 'pnl_gain.n2': x => x.nPF ? x.pfGain : NaN, 'pnl_near.n1': x => x.near * 100, 'pnl_near.n2': x => Number.isFinite(x.nearest) ? x.nearest : NaN,
  'pnl_taken.n1': x => x.realized, 'pnl_net.n1': x => x.netF * 100, 'pnl_net.n2': x => x.netV, 'pnl_corr.n1': x => x.corr };
function compare(files: Record<string, { as_of: string; columns: string[]; rows: any[][] }>, tickers: string[], brokers: string[], slack: number): { figures: number; of: Set<string> } {
  const docs = Object.fromEntries(Object.entries(files).map(([n, x]) => [n, pageFile(n, x)])), S = new Map(pageSeries(cat, docs, tickers).map(([k, w, m]) => [k, { w, m }])), seen = new Set<string>(); let figures = 0;
  for (const [n, at] of ['1m', '3m', '6m', 'ytd'].entries()) { const sides = sidesOf(files[`broker_pnl-sides-${at}`]), f = files[`broker_pnl-stocks-${at}`], c = (x: string) => f.columns.indexOf(x), row = new Map(f.rows.filter(r => r[c('show_key')] === 'all').map(r => [`${r[0]} ${r[1]}`, r]));
    const say = (key: string, id: string, k: number, want: number, width: number, last = NaN) => { const s = S.get(key), got = s?.m.get(k)?.[0] ?? NaN; assert.ok(Number.isNaN(want) ? Number.isNaN(got) : Math.abs(got - want) <= slack * Math.max(1, Math.abs(want)) + (slack < 1e-6 ? 0 : id.startsWith('pnl_near') ? id.endsWith('n1') ? .51 / last : .0051 : /^pnl_(taken|net|held|loss|gain)\.n2|^pnl_taken/.test(id) ? 100 : .005), `${key} ${tickers[k]}: ${got}, the page ${want}`); if (s?.m.size) { assert.equal(s.w, width); seen.add(id) } figures += +!Number.isNaN(want) };
    tickers.forEach((t, k) => { const mine = sides.get(t) ?? [], all = row.get(`${t} all`), last = all?.[c('last_close')] ?? NaN, tv = all?.[c('traded_value')] ?? NaN;
      for (const [id, fig] of Object.entries(PAGE)) { const [i, fl] = id.split('.'), I = ind(i), who = I.p.find(p => p.k === 'who')!.o;
        for (const [w, typ] of WHO) { const o = who.findIndex(x => x.t === w); if (o < 0) continue; const r = row.get(`${t} ${typ ?? 'all'}`); say(seriesKey(I, { f: fl, p: { who: o, period: n } }), id, k, r ? fig(shown(mine, { t, last, tv, corr: r[c('corr')] ?? NaN }, { typ })) : NaN, 1, last) }
        const one = who.findIndex(x => x.b); if (one >= 0) for (const b of brokers) { const own = mine.filter(x => x.key.startsWith(b)); say(brokerKey(seriesKey(I, { f: fl, p: { who: one, period: n } }), b), id, k, own.length ? fig(shown(mine, { t, last, tv, corr: NaN }, { broker: b })) : NaN, 1) } }
      // a broker with one kind of client in the stock did there what the page writes on its row
      for (const b of brokers) { const own = mine.filter(x => x.key.startsWith(b)); for (const v of BKEYS) { const key = brokerKey(seriesKey(ind('pnl_style'), { f: 's1', p: { who: 0, period: n }, pick: v }), b), on = S.get(key)?.m.has(k) ?? false; if (own.length === 1) say(key, 'pnl_style.s1', k, own[0].beh === v && (own[0].buyL || own[0].sellL) ? 0 : NaN, 2); else if (!own.length) assert.ok(!on) } } }) }
  return { figures, of: seen };
}
test('every figure is the one the Broker P&L page shows of the same files: the brokers together, foreign, domestic and one broker', () => {
  const stocks = ['T000', 'T001', 'T002', 'T003', 'T004', 'T005'], r = compare(pnlFiles('2026-10-27', stocks, codes), [...stocks, 'NEWS'], codes, 1e-9); assert.ok(r.figures > 3500, `${r.figures}`);
  assert.deepEqual([...r.of].sort(), pageInds(cat).flatMap(i => i.f.map(f => `${i.id}.${f.k}`)).sort(), 'a filter of the catalog no comparison reached');
});
test('a file that lacks a column is refused by its name, one that is not there leaves its figures out', () => {
  const files = pnlFiles('2026-10-27', ['T000'], codes), n = 'broker_pnl-stocks-3m', x = files[n]; assert.throws(() => pageFile(n, { ...x, columns: x.columns.map(c => c === 'uw_loss' ? 'loss' : c) }), /broker_pnl-stocks-3m lacks the columns uw_loss/); assert.throws(() => pageFile(n, { rows: [] }), /no columns, rows or as_of/);
  assert.deepEqual(pageFiles(cat).sort(), Object.keys(files).sort()); const { [n]: _, ...rest } = files, S = new Map(pageSeries(cat, Object.fromEntries(Object.entries(rest).map(([k, d]) => [k, pageFile(k, d)])), ['T000']).map(([k, , m]) => [k, m.size]));
  assert.equal(S.get('pnl_sides.n1:0:1'), 0); assert.equal(S.get('pnl_sides.n1:0:0'), 1); // one broker of that period needs the stocks' file as well (its close and the value traded); the other periods stay
  const n1 = (p: number) => [...S].filter(([k]) => k.startsWith(`pnl_held.n1:3:${p}@`)).reduce((a, [, m]) => a + m, 0); assert.equal(n1(1), 0); assert.ok(n1(0) > 10);
});
test('the published files of PNL_DIR', { skip: !process.env.PNL_DIR && 'PNL_DIR names no folder' }, () => {
  const files = Object.fromEntries(pageFiles(cat).map(n => [n, JSON.parse(zlib.gunzipSync(fs.readFileSync(path.join(process.env.PNL_DIR!, `${n}.json.gz`))).toString('utf8'))])), T = [...new Set(Object.values(files).flatMap((f: any) => f.rows.map((r: any[]) => r[f.columns.indexOf('ticker')] as string)))].sort(), B = [...new Set(files['broker_pnl-sides-ytd'].rows.map((r: any[]) => r[2] as string))].sort() as string[];
  // the file's stock rows are rounded (rupiah whole, the nearest cost to a cent); the sides added up differ by as much
  const r = compare(files, T, B, 2e-4); console.log(JSON.stringify({ stocks: T.length, brokers: B.length, figures: r.figures }));
});
