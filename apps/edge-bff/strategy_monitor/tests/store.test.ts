/* EXEC-INDICATOR-BOARD stage 4: the table a person made comes back as it was, from any device, and nothing of it is dropped in silence */
import { describe, expect, it } from 'vitest';
import { mergeById } from '../../shared/edge-session.ts';
import { COLUMNS, defaultsOf, figuresOf } from '../../terminal/src/app/lab/board/columns.ts';
import { FIRST_TICKERS } from '../src/board/ctx.ts';
import { column, FIRST, ownOf, ruleOf, setParam } from '../src/board/model.ts';
import { type Kept, MOST_BYTES, pack, unpack } from '../src/board/store.ts';

const kept = (x: Partial<Kept> = {}): Kept => ({ tickers: ['CRYPTO:BTC', 'CRYPTO:HYPE'], columns: FIRST(), keys: [], last: false, aside: [], ...x }), text = (s: Kept) => JSON.stringify(pack(s)), back = (s: Kept) => unpack(text(s))!, bytes = (t: string) => new TextEncoder().encode(JSON.stringify(t)).length;

describe('a table that is kept', () => {
  it('comes back as it was: every indicator, every figure of it, and settings of every kind', () => {
    const s = kept({ keys: [{ k: 'c', dir: -1 }, { k: 'x:f3', dir: 1 }], last: true, columns: COLUMNS.flatMap(key => figuresOf(key, defaultsOf(key)).map(f => column(key, f.k, '4h'))) }), c = s.columns.find(q => q.key === 'dv_trap')!, y = s.columns.find(q => q.key === 'alpha_volatile')!;
    setParam(c, 'show', 'Long %'); c.also = [{ key: 'rsi', k: 'rsi', tf: '4h', side: 'low', n: 97.5 }]; c.up = 'a'; c.only = ['CRYPTO:HYPE']; c.own['CRYPTO:HYPE'] = ownOf(c); c.own['CRYPTO:HYPE'].p.ref_pct = 98; c.own['CRYPTO:HYPE'].also = []; y.keep = 0; y.own['CRYPTO:BTC'] = { ...ownOf(y), keep: 10, side: 'high' };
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
