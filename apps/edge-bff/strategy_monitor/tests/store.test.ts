/* EXEC-INDICATOR-BOARD stage 4: the table a person made comes back as it was, from any device, and nothing of it is dropped in silence */
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { mergeById } from '../../shared/edge-session.ts';
import { COLUMNS, defaultsOf, figuresOf } from '../../terminal/src/app/lab/board/columns.ts';
import { FIRST_TICKERS } from '../src/board/ctx.ts';
import { column, FIRST, ownOf, ruleOf, setParam } from '../src/board/model.ts';
import { BOARD_KEY, boardStore, type Kept, LAYOUTS_KEY, MOST_BYTES, OPEN_KEY, pack, unpack } from '../src/board/store.ts';

const kept = (x: Partial<Kept> = {}): Kept => ({ tickers: ['CRYPTO:BTC', 'CRYPTO:HYPE'], columns: FIRST(), keys: [], last: false, aside: [], ...x }), text = (s: Kept) => JSON.stringify(pack(s)), back = (s: Kept) => unpack(text(s))!, bytes = (t: string) => new TextEncoder().encode(JSON.stringify(t)).length;

describe('a table that is kept', () => {
  it('comes back as it was: every indicator, every figure of it, and settings of every kind', () => {
    const s = kept({ keys: [{ k: 'c', dir: -1 }, { k: 'x:f3', dir: 1 }], last: true, columns: COLUMNS.flatMap(key => figuresOf(key, defaultsOf(key)).map(f => column(key, f.k, '4h'))) }), c = s.columns.find(q => q.key === 'dv_trap')!, y = s.columns.find(q => q.key === 'alpha_volatile')!;
    setParam(c, 'show', 'Long %'); c.also = [{ key: 'rsi', k: 'rsi', tf: '4h', side: 'low', n: 97.5 }]; c.up = 'a'; c.only = ['CRYPTO:HYPE']; c.own['CRYPTO:HYPE'] = ownOf(c); c.own['CRYPTO:HYPE'].p.ref_pct = 98; c.own['CRYPTO:HYPE'].also = []; y.keep = 0; y.own['CRYPTO:BTC'] = { ...ownOf(y), keep: 10, side: 'high' }; c.as = 'sd'; c.own['CRYPTO:HYPE'].as = 'pct';
    expect(back(s)).toEqual(s); expect(ruleOf(back(s).columns.find(q => q.key === 'dv_trap')!, 'CRYPTO:HYPE').p.ref_pct).toBe(98);
  });
  it('keeps of a ticker\'s own settings what is not the column\'s, and gives them back whole', () => {
    const s = kept(), c = s.columns[4]; c.own['CRYPTO:BTC'] = ownOf(c); c.own['CRYPTO:BTC'].p.ref_pct = 99; const item = pack(s).find(i => i.id === c.u)!; expect(item.own).toEqual({ 'CRYPTO:BTC': { p: { ref_pct: 99 } } }); expect(back(s).columns[4].own).toEqual(c.own);
  });
  it('fits the account by far: 60 columns, 50 tickers, and one cell in five with settings of its own', () => {
    const tickers = Array.from({ length: 50 }, (_, i) => `CRYPTO:COIN${i}`), columns = Array.from({ length: 60 }, (_, i) => { const c = column(COLUMNS[i % COLUMNS.length], '', '1h'); tickers.forEach((t, j) => { if ((i + j) % 5 === 0) c.own[t] = { ...ownOf(c), keep: 9 } }); return c }); expect(bytes(text(kept({ tickers, columns })))).toBeLessThan(MOST_BYTES * .9);
    expect(bytes(text(kept({ tickers: FIRST_TICKERS })))).toBeLessThan(6000);
  });
  it('a setting out of its bounds, or of another kind, is the indicator\'s first one', () => {
    const L = pack(kept()), f = L.find(i => i.key === 'dv_short_interest')!; Object.assign(f, { p: { ...f.p, ref_pct: 400, ref: 'Sideways', ref_len: 2.5, evil: 1 }, side: 'up', keep: -3, up: 'url(x)' }); const c = unpack(JSON.stringify(L))!.columns.find(q => q.key === 'dv_short_interest')!, d = defaultsOf('dv_short_interest'); expect([c.p.ref_pct, c.p.ref, c.p.ref_len, 'evil' in c.p, c.side, c.keep, c.up]).toEqual([d.ref_pct, d.ref, d.ref_len, false, 'both', 3, 'g']);
  });
  it('what this page cannot read is kept aside and written back; what is no table is none', () => {
    const L = [...pack(kept()), { id: 'cz', key: 'dv_later', k: 'x', tf: '1h', p: {} }, { id: 'cy', key: 'rsi', k: 'rsi', tf: '2h', p: {} }, { id: 'cx', key: 'rsi', k: 'rsi', tf: '1h', p: {}, also: [{ key: 'dv_later', k: 'x', tf: '1h', side: 'low', n: 95 }] }], s = unpack(JSON.stringify(L))!;
    expect(s.columns).toHaveLength(17); expect(s.aside.map((a: any) => a.id)).toEqual(['cz', 'cy', 'cx']); expect(pack(s).slice(-3)).toEqual(L.slice(-3)); for (const t of [null, '', '{', '{}', '"x"', '3']) expect(unpack(t), String(t)).toBeNull(); expect(unpack('[1,null,{"id":5}]')).toMatchObject({ tickers: [], columns: [] });
    expect(unpack(JSON.stringify([{ id: 't:<img src=x>' }, { id: 't:CRYPTO:BTC' }, { id: 't:BBCA' }]))!.tickers).toEqual(['CRYPTO:BTC', 'BBCA']);
  });
  it('two devices that changed it apart: both changes stay (the shell\'s mergeById)', () => {
    const base = kept(), one = structuredClone(base), two = structuredClone(base); one.columns.splice(2, 1); one.tickers.push('CRYPTO:SOL'); two.columns[0].keep = 7; two.columns.push(column('rsi', 'rsi', '1D')); const s = unpack(mergeById(text(base), text(one), text(two)))!;
    expect(s.columns).toHaveLength(17); expect(s.columns.some(c => c.u === 'f3')).toBe(false); expect(s.columns.find(c => c.u === 'f1')!.keep).toBe(7); expect(s.columns.at(-1)!.tf).toBe('1D'); expect(s.tickers).toEqual(['CRYPTO:BTC', 'CRYPTO:HYPE', 'CRYPTO:SOL']);
    /* two devices of an account that kept nothing yet begin with the same 17, not with 34 */ const x = structuredClone(base), y = structuredClone(base); x.last = true; y.tickers.push('CRYPTO:SOL'); expect(unpack(mergeById(null, text(x), text(y)))!.columns).toHaveLength(17);
  });
});

/* the user 2026-12-30: "minta opsi untuk save layout. Layout isinya table-table saja" */
describe('layouts', () => {
  let box: Map<string, string>, heard: ((e: any) => void)[], full: boolean; const first = () => kept(), names = (s: ReturnType<typeof boardStore>) => s.list().map(l => l.name);
  beforeEach(() => { box = new Map(); heard = []; full = false; vi.stubGlobal('localStorage', { getItem: (k: string) => box.get(k) ?? null, setItem: (k: string, v: string) => { if (full) throw new Error('full'); box.set(k, v) } }); vi.stubGlobal('addEventListener', (k: string, f: any) => { if (k === 'storage') heard.push(f) }); return () => vi.unstubAllGlobals() });
  const other = (key: string | null, value?: string) => { if (key === null) box.clear(); else box.set(key, value!); for (const f of heard) f({ key }) }, start = (changed: (gone: string) => void = () => {}) => boardStore(first, changed), rsi = (tf: string) => kept({ columns: [column('rsi', 'rsi', tf)], tickers: ['CRYPTO:RAY'] });

  it('the table of before is Main, in the place it was, and nothing is written by looking', () => {
    const t = text(rsi('4h')); box.set(BOARD_KEY, t); const s = start(); expect(s.list()).toEqual([{ id: 'main', name: 'Main', columns: 1, tickers: 1 }]); expect(s.get().columns[0].tf).toBe('4h'); expect([...box.keys()]).toEqual([BOARD_KEY]); expect(boardStore(first, () => {}).name).toBe('Main');
  });
  it('one saved beside is open, keeps its own changes and leaves Main alone; it is open again on the next opening', () => {
    box.set(BOARD_KEY, text(rsi('4h'))); const s = start(), main = box.get(BOARD_KEY); expect(s.add('Liquidations', s.get())).toBe(true); expect([s.name, names(s)]).toEqual(['Liquidations', ['Main', 'Liquidations']]); const t = s.get(); t.columns[0].tf = '1D'; t.columns.push(column('dv_liquidations', 'long', '1h')); t.columns[1].as = 'sd'; expect(s.put(t)).toBe('');
    expect(box.get(BOARD_KEY)).toBe(main); const again = start(); expect(again.name).toBe('Liquidations'); expect(again.get()).toEqual(t); again.go('main'); expect(again.get().columns).toHaveLength(1); expect(again.get().columns[0].tf).toBe('4h'); expect(start().name).toBe('Main');
  });
  it('a new name, also Main\'s; deleted, also Main, and back again where it was', () => {
    const s = start(); s.put(rsi('4h')); s.add('B', rsi('1h')); s.add('C', rsi('5m')); expect(s.rename('Fast')).toBe(true); expect(names(s)).toEqual(['Main', 'B', 'Fast']); s.go(s.list()[1].id); const back = s.remove(); expect([names(s), s.name]).toEqual([['Main', 'Fast'], 'Main']); expect(box.get(LAYOUTS_KEY)).not.toContain('"B"'); back(); expect([names(s), s.name, s.get().columns[0].tf]).toEqual([['Main', 'B', 'Fast'], 'B', '1h']);
    s.go('main'); s.rename('Daily'); expect(names(s)).toEqual(['Daily', 'B', 'Fast']); const main = s.remove(); expect([names(s), s.name]).toEqual([['B', 'Fast'], 'B']); expect(names(start())).toEqual(['B', 'Fast']); main(); expect([names(s), s.name, s.get().columns[0].tf]).toEqual([['Daily', 'B', 'Fast'], 'Daily', '4h']);
  });
  it('two devices that changed the layouts apart: both changes stay, and what one deleted is gone whole', () => {
    const s = start(); s.add('A', rsi('1h')); const a = s.open; s.add('B', rsi('5m')); const base = box.get(LAYOUTS_KEY)!, B = s.open; const two = JSON.parse(base).map((i: any) => i.key ? { ...i, keep: 9 } : i); s.go(a); s.remove(); s.go(B); const t = s.get(); t.tickers.push('CRYPTO:BTC'); s.put(t); const both = mergeById(base, box.get(LAYOUTS_KEY)!, JSON.stringify(two))!; other(LAYOUTS_KEY, both);
    expect(names(s)).toEqual(['Main', 'B']); expect(s.get().columns[0].keep).toBe(9); expect(s.get().tickers).toEqual(['CRYPTO:RAY', 'CRYPTO:BTC']); expect(both).toContain(`${a}/`); s.rename('B2'); expect(box.get(LAYOUTS_KEY)).not.toContain(`${a}/`);
    /* given another name here while it is deleted there: deleted, not an empty table with a name */ const was = box.get(LAYOUTS_KEY)!; s.rename('B3'); other(LAYOUTS_KEY, mergeById(was, box.get(LAYOUTS_KEY)!, '[]')!); expect([names(s), s.name]).toEqual([['Main'], 'Main']);
  });
  it('a change elsewhere is told only when it is of the open one; deleted elsewhere it is told with its name', () => {
    const told: string[] = [], s = start(g => told.push(g)); s.add('A', rsi('1h')); const of = (f: (L: any[]) => any[]) => JSON.stringify(f(JSON.parse(box.get(LAYOUTS_KEY)!))); other(BOARD_KEY, text(rsi('1D'))); other(LAYOUTS_KEY, of(L => [...L, { id: 'lzzz', name: 'Z' }, { id: 'lzzz/table' }])); expect(told).toEqual([]); other(LAYOUTS_KEY, of(L => L.map(i => i.name === 'A' ? { ...i, name: 'A2' } : i))); expect([told, s.name]).toEqual([[''], 'A2']);
    other(LAYOUTS_KEY, of(L => L.filter(i => i.id.startsWith('lzzz')))); expect([told, s.name, s.get().columns[0].tf]).toEqual([['', 'A2'], 'Main', '1D']); other(null); expect(told.at(-1)).toBe(''); expect(s.get().columns).toHaveLength(17);
  });
  it('a browser that keeps nothing says so, and so do layouts too large for the account', () => {
    const s = start(); full = true; expect(s.add('A', rsi('1h'))).toBe(false); expect([s.name, s.put(rsi('5m'))]).toEqual(['Main', expect.stringMatching(/^This browser keeps no settings/)]); full = false; let n = 0; while (n < 40 && !s.put(s.get())) { s.add(`L${++n}`, kept({ tickers: FIRST_TICKERS })) } expect(n).toBeGreaterThanOrEqual(8); expect(n).toBeLessThan(40); expect(s.put(s.get())).toMatch(/^Your layouts are larger together/); console.log(`     layouts of the first 17 columns that the account keeps beside Main: ${n - 1}`);
  });
  it('what is broken or of a later version is no layout, and is kept', () => {
    box.set(LAYOUTS_KEY, JSON.stringify([1, null, { id: 'x-later', x: 1 }, { id: 'l1', name: 5 }, { id: 'l2', name: 'Good' }, { id: 'l2/table', last: false, keys: [] }, { id: 'l2/cz', key: 'dv_later', k: 'x', tf: '1h', p: {} }])); box.set(OPEN_KEY, 'l2'); const s = start(); expect(names(s)).toEqual(['Main', 'Good']); expect(s.get().aside).toHaveLength(1); s.put({ ...s.get(), last: true }); expect(box.get(LAYOUTS_KEY)).toContain('dv_later'); expect(box.get(LAYOUTS_KEY)).toContain('"x-later"'); box.set(LAYOUTS_KEY, '{broken'); expect(names(start())).toEqual(['Main']);
  });
});
