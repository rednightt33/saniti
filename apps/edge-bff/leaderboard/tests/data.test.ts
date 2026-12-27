/* EXEC-LEADERBOARD: the data module (src/data.ts) reads the contract's wire shapes (verification/leaderboard/CONTRACT.md)
   into the page's shapes, keeps a missing figure null (decision 7, CONTRACT 0 row 14), asks the files with their sha256
   and once, and the worker with the contract's group key. The fixtures are tests/fixture/make.mjs's made-up files. */
import { describe, expect, it } from 'vitest';
import { groupKey, readBase, readCustom, readGroup, readNonReg, source, type Transport } from '../src/data.ts';
// @ts-ignore: a plain module of the tests
import { build, fakeSha } from './fixture/make.mjs';

const B = build({ stocks: 60 });
describe('the readers', () => {
  it('reads leaderboard-day by its own tickers, at the broker date, with names and sectors from overview-meta', () => {
    const b = readBase(B.files['overview-meta'], B.files['overview-series'], B.files['leaderboard-day']);
    expect(b.brokerDate).toBe('2026-11-09'); expect(b.pricesThrough).toBe('2026-12-04');
    expect(b.stocks).toHaveLength(60);
    const s = b.stocks[0], day = B.files['leaderboard-day'];
    expect(s.t).toBe(day.stocks.t[0]); expect(s.fn5).toBe(day.stocks.fnet_5d[0]); expect(s.v20).toBe(day.stocks.value_1m[0]);
    expect(s.top3['5'].b).toEqual(day.stocks.top3_buyers_5d[0]); expect(s.conc['20'].k).toBe(day.concentration['20'].k[0]);
    expect(s.inst['20'].t).toBe(day.stocks.inst_top_broker_20d[0]);
    expect(s.v10).toBe(day.stocks.value_10d[0]); expect(s.industry).toBe(day.stocks.industry[0]);   // p5 10D, the Industry group
    expect(b.stocks[8].industry).toBeNull();                            // no industry (Undefined): null, never a made-up name
    expect(b.stocks[2].name.startsWith('PT ')).toBe(true);              // UD71: "Pt …" shown as "PT …"
    expect(b.lists.map(l => l.code)).toEqual(['LQ45', 'IDX30']);
    expect(b.brokers!.cls).toContain('niche');                          // decision 5: the four classes
    expect(b.flow.dates.length).toBe(281);
  });
  it('a missing field is null, never 0', () => {
    const day = JSON.parse(JSON.stringify(B.files['leaderboard-day']));
    delete day.stocks.dbuy_1d; day.stocks.fnet_1d[0] = null;
    const b = readBase(B.files['overview-meta'], B.files['overview-series'], day);
    expect(b.stocks[0].db1).toBeNull(); expect(b.stocks[0].fn1).toBeNull();
  });
  it('reads the non-regular columns: sides with their client type, the single crossing, the premium of that day', () => {
    const nr = readNonReg({ sessions: ['2026-11-09'], columns: ['d', 't', 'board', 'value', 'lots', 'price', 'close', 'prem_pct', 'fbuy', 'fsell', 'tx_buy', 'tx_sell', 'single', 'buyers', 'sellers'],
      rows: [['2026-11-09', 'SMMA', 'nego', 71.2e9, 61655, 11548, 21400, -46.04, 0, 0, 1, 1, true, [['DH', 'D', 71.2e9]], [['DH', 'D', 71.2e9]]], ['2026-11-09', 'MPRO', 'nego', 4e11, 1, 1, null, null, 0, 0, null, null, null, [['AK', 'F', 2e11], ['YP', 'D', 2e11]], [['CC', 'D', 4e11]]], ['2026-11-09', 'XX', 'odd', 1, 1, 1, 1, 1, 0, 0, 1, 1, true, [], []]] });
    expect(nr.rows).toHaveLength(2);
    const m = nr.rows.find(r => r.t === 'MPRO')!;
    expect(m.prem).toBeNull(); expect(m.close).toBeNull(); expect(m.single).toBeNull(); expect(m.buyers.map(x => x.f)).toEqual(['F', 'D']);
    expect(nr.rows.find(r => r.t === 'SMMA')!.prem).toBe(-46.04);
  });
  it('reads a group answer and a Custom answer', () => {
    const g = readGroup('f|all|||inst', B.group('f|all|||inst'));
    expect(g.market.dates.length).toBe(300); expect(g.stocks.size).toBe(60); expect(g.daily!.byT.size).toBe(60);    // the worker's own 300 dates
    const c = readCustom(B.custom('2026-10-27', '2026-11-09', 'f|all|||inst'), '2026-10-27', '2026-11-09');
    expect(c.sessions).toBe(10); expect(c.byT.get(B.tickers[0])!.gn).not.toBeNull(); expect(c.byT.get(B.tickers[0])!.top3b).toHaveLength(3);
  });
  it('the worker\'s group key (CONTRACT 5.1)', () => {
    // UD162: chosen brokers are broker-sides, each broker with its own investor types; one type for all is the plain key
    expect(groupKey({ inv: 'D', brokers: ['YP-F', 'AK-F'], cls: 'all' })).toBe('f|sel||AKYP|all');
    expect(groupKey({ inv: 'all', brokers: [], cls: 'inst' })).toBe('all|all|||inst');
    expect(groupKey({ inv: 'F', brokers: [], cls: 'ret' })).toBe('f|all|||ret');
    expect(groupKey({ inv: 'F', brokers: ['ZP-D', 'ZP-F'], cls: 'all' })).toBe('all|sel||ZP|all');
    expect(groupKey({ inv: 'F', brokers: ['DX-D', 'BK-F', 'AK-D', 'AK-F'], cls: 'all' })).toBe('mix|sel||AKDAKFBKFDXD|all');
  });
});

describe('the source', () => {
  function fake() {
    const asked: string[] = [], posted: any[] = [];
    const idx = (fam: string) => ({ files: Object.fromEntries(Object.keys(B.files).filter(k => k.startsWith(fam)).map(k => [k, { sha256: fakeSha(k) }])) });
    const t: Transport = {
      async get<T>(url: string) { asked.push(url); const m = url.match(/\/api\/v1\/leaderboard(\/overview)?\/(index|file\/([a-z0-9-]+))/)!; return (m[2] === 'index' ? idx(m[1] ? 'overview-' : 'leaderboard-') : B.files[m[3]]) as T },
      async post<T>(url: string, body: any) { posted.push([url, body]); return (url.endsWith('/group') ? B.group(body.group) : B.custom(body.from, body.to, body.group)) as T },
    };
    return { t, asked, posted };
  }
  it('reads every file once, by its sha256, from edge-bff\'s Leaderboard routes', async () => {
    const f = fake(), s = source(f.t);
    const b = await s.base(); await s.base(); await s.daily(); await s.nonreg();
    expect('stocks' in (b as object)).toBe(true);
    const files = f.asked.filter(u => u.includes('/file/'));
    expect(files.every(u => /\?sha=[0-9a-f]{64}$/.test(u))).toBe(true);
    expect(new Set(files).size).toBe(files.length);
    expect(files.some(u => u.startsWith('/api/v1/leaderboard/overview/file/overview-meta'))).toBe(true);
    expect(files.some(u => u.startsWith('/api/v1/leaderboard/file/leaderboard-day'))).toBe(true);
  });
  it('asks the worker with the group key once per group, and the Custom range with its group', async () => {
    const f = fake(), s = source(f.t);
    await s.group({ inv: 'F', brokers: ['YP-F'], cls: 'all' }); await s.group({ inv: 'F', brokers: ['YP-F'], cls: 'all' });
    await s.custom('2026-10-27', '2026-11-09', { inv: 'all', brokers: [], cls: 'inst' });
    expect(f.posted).toEqual([['/api/v1/leaderboard/group', { group: 'f|sel||YP|all' }], ['/api/v1/leaderboard/custom', { from: '2026-10-27', to: '2026-11-09', group: 'all|all|||inst' }]]);
  });
  it('ERRORS M651 (UD196 A): the day file is asked while the Overview files are still on their way, not after them', async () => {
    const f = fake(), get = f.t.get, held: (() => void)[] = [];
    // the Overview files answer only when released: the day file must already have been asked by then
    f.t.get = <T>(url: string) => (/overview\/file\//.test(url) ? new Promise<T>(r => held.push(() => r(get<T>(url)))) : get<T>(url));
    const b = source(f.t).base();
    for (let k = 0; k < 20 && !f.asked.some(u => u.includes('/file/leaderboard-day')); k++) await Promise.resolve();
    expect(f.asked.some(u => u.includes('/file/leaderboard-day'))).toBe(true);
    held.forEach(r => r()); await b;
  });
  it('ERRORS M1088 (UD607): a tab read ahead is read once, the tab takes that answer, and a failure is asked again by the tab', async () => {
    const f = fake(), s = source(f.t); await s.base();
    const files = () => f.asked.filter(u => u.includes('/file/')), n = files().length;
    s.ahead('flow'); s.ahead('who'); s.ahead('who'); s.ahead('blk');
    const [d, r] = [await s.daily(), await s.nonregRecent()];
    expect('fnet' in d && 'wait' in r).toBe(false); expect('fnet' in d).toBe(true);
    expect(files().slice(n).map(u => (u.match(/file\/([a-z0-9-]+)/) as RegExpMatchArray)[1]).sort()).toEqual(['leaderboard-nonreg-recent', 'overview-stocks']);
    const g = fake(), get = g.t.get, t = source(g.t); let down = true;
    g.t.get = <T>(url: string) => (down && url.includes('overview-stocks') ? Promise.reject(new Error('down')) : get<T>(url));
    await t.base(); t.ahead('who'); await new Promise(ok => setTimeout(ok, 5));   // no unhandled rejection
    down = false; expect('fnet' in await t.daily()).toBe(true);
  });
  it('a file that is not published is a wait that names it, never made-up data', async () => {
    const f = fake(), get = f.t.get;
    f.t.get = async <T>(url: string) => (url.endsWith('/leaderboard/index') ? ({ files: {} } as T) : get<T>(url));
    const b = await source(f.t).base();
    expect(b).toEqual({ wait: expect.stringMatching(/not published/) });
  });
});
