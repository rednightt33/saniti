/* The user 2026-12-26 ("B, bangun keduanya"): f3 and f6 count every investor and broker, or the toolbar's group ("Follow
   toolbar"); the rank chart keeps its picked range marked. The figures of a group are never another group's, and the two
   groups every reader starts from ask the broker-pnl-worker nothing. */
import { beforeEach, describe, expect, it } from 'vitest';
import { S, SCOPE0, W0, hooks } from '../src/state.ts';
import * as C from '../src/ctx.ts';
import * as P from '../src/panels.ts';
import { pillsAt } from '../src/charts.ts';
import { readBase, readInvestor, source, type Transport } from '../src/data.ts';
// @ts-ignore: a plain module of the tests
import { build, fakeSha } from './fixture/make.mjs';

const B = build({ stocks: 60 }), DAY = B.files['leaderboard-day'], INV = B.files['leaderboard-investor'];
let files: string[] = [], posts: any[] = [], skip: (k: string) => boolean = () => false, strip = false;
const t: Transport = {
  async get<T>(url: string) {
    const fam = url.includes('/overview/') ? 'overview' : 'leaderboard';
    if (url.endsWith('/index')) return { files: Object.fromEntries(Object.keys(B.files).filter(k => k.startsWith(fam) && !skip(k)).map(k => [k, { sha256: fakeSha(k) }])) } as T;
    const name = url.match(/file\/([a-z0-9-]+)/)![1]; files.push(name); return B.files[name] as T;
  },
  async post<T>(url: string, body: any) {
    posts.push([url.split('/').pop(), body]);
    const a = url.endsWith('/group') ? B.group(body.group) : B.custom(body.from, body.to, body.group);
    if (body.daily === false) delete a.daily;
    if (strip) { if (a.stocks) for (const k of Object.keys(a.stocks)) if (/^(top3|k_|cr3)/.test(k)) delete a.stocks[k]; if (a.columns) { a.columns = a.columns.slice(0, 18); a.rows = a.rows.map((r: any[]) => r.slice(0, 18)) } }
    return a as T;
  },
};
const settle = () => new Promise(r => setTimeout(r, 5));
const items = async (id: string) => { P.PANELS[id].rank!.items(S.w[id]); await settle(); return P.PANELS[id].rank!.items(S.w[id]) };
const val = (xs: P.Items, tk: string) => (typeof xs === 'string' ? xs : xs.find(x => x.s.t === tk)?.v);
beforeEach(() => {
  files = []; posts = []; skip = () => false; strip = false; hooks.redraw = () => {};
  S.src = source(t); C.retryAll();
  S.base = { ok: readBase(B.files['overview-meta'], B.files['overview-series'], DAY) }; S.gate = 0; S.uni = { sec: [], ind: [], idx: [] };
  S.who = { inv: 'F', brk: 'all', sel: [], cls: 'all', bcl: '' }; Object.assign(S.w, W0); S.cust = { from: '', to: '', fixed: false };
  S.scope = { ...SCOPE0 }; S.tab = 'flow';
});
const T0 = DAY.stocks.t[0], at = 0;

describe('f3, f5 and f6: whose trades they count', () => {
  it('start on every investor and broker, whatever the toolbar says, with nothing read for it', async () => {
    expect(S.scope).toEqual({ f3: 'all', f5: 'all', f6: 'all' });               // UD950: f5 has the switch too
    const before = [await items('f3'), await items('f5'), await items('f6')];
    S.who = { ...S.who, inv: 'D', cls: 'inst' };
    expect([await items('f3'), await items('f5'), await items('f6')]).toEqual(before);
    expect(val(before[0], T0)).toBe(DAY.stocks.top3_score_5d[at]); expect(files).toEqual([]); expect(posts).toEqual([]);
    for (const id of ['f3', 'f5', 'f6']) expect(P.PANELS[id].sub()).toMatch(/· all investors, all brokers · to 9 Nov$/);
    expect(P.PANELS.f3.foot()).toMatch(/\(FL24\)$/); expect(P.PANELS.f3.readNow!()).toBe(P.PANELS.f3.read);
  });
  it('Foreign and Domestic through every broker come from leaderboard-investor, read once, never from the worker', async () => {
    S.scope.f3 = S.scope.f6 = 'bar';
    expect(val(await items('f3'), T0)).toBe(INV.F.top3_score_5d[at]); expect(val(await items('f6'), T0)).toBe(INV.F.inst_retail_20d[at]);
    S.who = { ...S.who, inv: 'D' }; S.w.f3 = '10'; S.w.f6 = '5';
    expect(val(await items('f3'), T0)).toBe(INV.D.top3_score_10d[at]); expect(val(await items('f6'), T0)).toBe(INV.D.inst_retail_5d[at]);
    expect(files).toEqual(['leaderboard-investor']); expect(posts).toEqual([]);
    expect(P.PANELS.f3.sub()).toMatch(/· Domestic investors, all brokers · to 9 Nov$/); expect(P.PANELS.f3.foot()).not.toMatch(/FL24/);
    const x = (await items('f3') as P.Item[]).find(i => i.s.t === T0)!;
    expect(x.x.b3).toBe(INV.D.top3_buyers_10d[at].join(', ')); expect(x.tag).toBeUndefined();     // no FL24 level on a part of the trades
    expect(P.PANELS.f3.readNow!()).toMatch(/no tag shows here/);
  });
  it('a class or chosen brokers read the group answer the other panels ask for: one request for all', async () => {
    S.scope.f3 = 'bar'; S.who = { ...S.who, cls: 'inst' };
    const g = B.group('f|all|||inst');
    P.PANELS.f1.rank!.items('1'); P.PANELS.f3.rank!.items('5'); await settle();
    expect(val(await items('f3'), T0)).toBe(g.stocks.top3_score_5d[at]); S.w.f3 = '1'; expect(val(await items('f3'), T0)).toBe(g.stocks.top3_score_1d[at]);
    expect(posts).toEqual([['group', { group: 'f|all|||inst', daily: false }]]); expect(files).toEqual([]);
  });
  it('f6 takes the investor type alone: a class is said not to be used, chosen brokers have no figure (never another group\'s)', async () => {
    S.scope.f6 = 'bar'; S.who = { ...S.who, cls: 'inst' };
    expect(val(await items('f6'), T0)).toBe(INV.F.inst_retail_20d[at]); expect(P.PANELS.f6.sub()).toMatch(/· Foreign investors, Broker class not used · to 9 Nov$/); expect(posts).toEqual([]);
    S.who = { ...S.who, cls: 'all', brk: 'sel', sel: ['AK-D', 'AK-F'] };
    const x = await items('f6'); expect(x).toMatch(/only one side of this comparison\. Pick All investors/); expect(C.isFinal(x as string)).toBe(true); expect(posts).toEqual([]);
    S.w.f6 = 'c'; expect(await items('f6')).toBe(x);
  });
  it('a Custom range asks the worker once per range and group, and reads the group\'s own figures', async () => {
    S.scope.f3 = S.scope.f6 = 'bar'; S.w.f3 = S.w.f6 = 'c';
    await items('f3'); await items('f6');
    expect(posts).toHaveLength(1); expect(posts[0][1].group).toBe('f|all|||all');
    const c = B.custom(posts[0][1].from, posts[0][1].to, 'f|all|||all'), row = c.rows.find((r: any[]) => r[0] === T0), v = (k: string) => row[c.columns.indexOf(k)];
    expect(val(await items('f3'), T0)).toBe(v('gtop3_score')); expect(val(await items('f6'), T0)).toBe(v('ginst_retail'));
    expect(v('gtop3_score')).not.toBe(v('top3_score'));
  });
  it('f5: fewer than ten chosen brokers are refused in words before anything is asked', async () => {
    S.scope.f5 = 'bar'; S.who = { ...S.who, brk: 'sel', sel: ['AK-D', 'AK-F'] };
    const x = await items('f5'); expect(x).toMatch(/at least 10 net buyers in a stock, and 1 broker is chosen/); expect(posts).toEqual([]);
    S.who = { ...S.who, brk: 'all', sel: [], inv: 'D' };
    const got = await items('f5') as P.Item[]; for (const i of got) expect(i.x.k).toBe(INV.D.k_1d[DAY.stocks.t.indexOf(i.s.t)]);
    expect(got.length).toBe(INV.D.k_1d.filter((k: number) => k >= 10).length);
  });
  it('f5: a group that leaves fewer stocks than the card shows says how many, one that leaves none says so with the way out', async () => {
    S.scope.f5 = 'bar'; const F = INV.F, k0 = F.k_1d.slice(), two = [3, 7];
    try {
      F.k_1d = k0.map((_: number, i: number) => (two.includes(i) ? 12 : 9)); S.src = source(t); C.retryAll();
      const got = await items('f5') as P.Item[]; expect(got.map(i => i.s.t).sort()).toEqual(two.map(i => DAY.stocks.t[i]).sort());
      expect(P.PANELS.f5.notes!()).toEqual(['Only 2 of 60 stocks have 10 net buyers here']); expect(P.rangeNotes('f5')).toEqual(P.PANELS.f5.notes!());
      const html = P.rankLists(P.PANELS.f5, got, 10); expect(html).toContain('No more stocks.'); expect(html).not.toContain('No stock in this window.');
      expect(P.rankLists(P.PANELS.f5, [], 10).match(/No stock in this window\./g)).toHaveLength(2);
      for (const i of got) { expect(i.tag).toBeUndefined(); expect(i.x.p).toBeNull() }      // a rank among two says nothing
      F.k_1d = k0.map(() => 9); S.src = source(t); C.retryAll();
      const none = await items('f5'); expect(none).toMatch(/^No stock has 10 net buyers among the toolbar's investors and brokers over 1D\. Pick a longer window/); expect(C.isFinal(none as string)).toBe(true); expect(P.PANELS.f5.notes!()).toEqual([]);
    } finally { F.k_1d = k0 }
    S.scope.f5 = 'all'; expect((await items('f5') as P.Item[]).length).toBeGreaterThan(20); expect(P.PANELS.f5.notes!()).toEqual([]);
    S.uni = { sec: [], ind: [], idx: [] }; S.gate = 1e30; expect(await items('f5')).toEqual([]);      // no stock in the universe: the lists' own words
  });
  it('before the publisher or the worker carries the figures the panel says what it waits for, never every investor\'s figures', async () => {
    S.scope.f3 = 'bar'; skip = k => k === 'leaderboard-investor';
    expect(await items('f3')).toMatch(/foreign and domestic investors apart is not published yet/);
    strip = true; S.who = { ...S.who, cls: 'ret' }; expect(await items('f3')).toMatch(/not in the published file/);
    S.w.f3 = 'c'; expect(await items('f3')).toMatch(/not in the published file/);
  });
  it('a stock whose group traded nothing has no score and is left out, not ranked at 0', () => {
    const f = readInvestor({ t: ['AAAA'], F: { top3_score_5d: [null], top3_buyers_5d: [null], k_5d: [0], cr3_5d: [null] }, D: {} });
    expect(f.F.get('AAAA')!.tb['5']).toBeNull(); expect(f.F.get('AAAA')!.top3['5']).toEqual({ b: [], s: [] }); expect(f.D.get('AAAA')!.ir['20']).toBeNull();
  });
});

describe('UD951: the daily nets of a group are asked for by what reads them', () => {
  const cls = () => { S.who = { ...S.who, cls: 'ret' } }, asks = () => posts.filter(p => p[0] === 'group').map(p => p[1].daily === false ? 'short' : 'whole');
  it('Flow asks the short answer once for all its panels; f1 over a Custom range asks the whole one, and the short goes on serving', async () => {
    cls(); S.scope.f3 = S.scope.f5 = 'bar';
    for (const id of ['f1', 'f2', 'f3', 'f5']) await items(id);
    expect(asks()).toEqual(['short']); const net = await items('f1');
    S.w.f1 = 'c'; expect(P.PANELS.f1.rank!.items('c')).toMatch(/Asking the worker/);             // never an empty list while the series come
    S.w.f2 = '1'; expect(typeof P.PANELS.f2.rank!.items('1')).not.toBe('string');                // the others do not wait again
    const c = await items('f1') as P.Item[]; expect(asks()).toEqual(['short', 'whole']); expect(c.length).toBeGreaterThan(10);
    S.w.f1 = '1'; expect(await items('f1')).toEqual(net); expect(asks()).toEqual(['short', 'whole']);
  });
  it('Participants asks the whole answer alone, and Flow then reads it: one request for both tabs', async () => {
    cls(); S.tab = 'who'; await items('p4'); const d = C.group().daily(); expect(typeof d).toBe('object'); expect(asks()).toEqual(['whole']);
    S.tab = 'flow'; S.scope.f3 = 'bar'; expect(typeof await items('f1')).toBe('object'); expect(typeof await items('f3')).toBe('object'); expect(asks()).toEqual(['whole']);
  });
  it('the pointer on the Participants tab starts the group\'s whole answer with the file it reads; the press takes the same request', async () => {
    cls(); await items('f1'); S.src.ahead('who', C.askOf(S.who)); S.src.ahead('who', C.askOf(S.who)); await settle();
    expect(asks()).toEqual(['short', 'whole']); expect(files).toEqual(['overview-stocks']);
    S.tab = 'who'; await items('p4'); expect(asks()).toEqual(['short', 'whole']);
  });
  it('a refused whole answer is said by what needs it and leaves the rest', async () => {
    cls(); await items('f1'); const post = t.post; t.post = async () => { throw new Error('down') };
    try { S.w.f1 = 'c'; expect(await items('f1')).toMatch(/could not be read/); S.w.f1 = '1'; expect(typeof await items('f1')).toBe('object') } finally { t.post = post }
  });
});

describe('the pills of a picked range', () => {
  const lo = 58, hi = 953, w = [77, 74];
  const ok = (a: number[]) => { expect(a[0]).toBeGreaterThanOrEqual(lo); expect(a[a.length - 1] + w[a.length - 1]).toBeLessThanOrEqual(hi + 1e-9); if (a.length > 1) expect(a[1] - a[0] - w[0]).toBeGreaterThanOrEqual(4 - 1e-9) };
  it('stand centred on the range\'s edges when there is room', () => { expect(pillsAt(300, 600, w, lo, hi)).toEqual([300 - 38.5, 600 - 37]) });
  it('never touch and never leave the chart, wherever the range is and however narrow', () => { for (let x = 62; x <= 945; x += 7) for (const d of [3, 20, 90, 200]) ok(pillsAt(x, Math.min(945, x + d), w, lo, hi)) });
  it('a range of one stock has one pill', () => { expect(pillsAt(62, 65, [77], lo, hi)).toEqual([lo]) });
});
