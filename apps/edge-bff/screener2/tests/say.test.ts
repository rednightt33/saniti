/* What a condition looks for, as a sentence (say.ts): every filter of the catalog has one, with every number and choice in it. */
import { describe, expect, it } from 'vitest';
import { sayOf } from '../src/say.ts';
import SAY from '../../../screener-table/src/say.json';
import { withPatterns } from '../../../screener-table/src/patterns.ts';
import raw from '../../../screener-table/catalog.json';
import type { Catalog, Cond } from '../src/api.ts';
const cat = { ...withPatterns(structuredClone(raw) as any), say: SAY } as unknown as Catalog;
const ind = (id: string) => cat.indicators.find(x => x.id === id)!, bare = (t: string) => t.replace(/<\/?b>/g, '').replace(/&#39;/g, "'").replace(/&quot;/g, '"');
const say = (id: string, o: Partial<Cond> = {}) => { const i = ind(id), c = { id: 'a', i: id, f: i.f[0].k, op: 'gt', v: 0, v2: null, n: 1, sh: 0, br: 'YP', two: 0, pick: '', tf: 'daily', on: true, ...o, p: { ...Object.fromEntries(i.p.map(p => [p.k, p.d])), ...o.p } } as Cond; return sayOf(c, i, cat, 'YP') };
const text = (id: string, o: Partial<Cond> = {}) => bare(say(id, o));
describe('the sentence of a condition', () => {
  it('there is one for every filter, and no phrase of a filter that is gone', () => {
    const want = cat.indicators.filter(i => !i.id.startsWith('cp_')).flatMap(i => i.f.filter(f => !f.beside /* a column: no card offers it */).map(f => `${i.id}.${f.k}`)), all = cat.indicators.flatMap(i => i.f.map(f => `${i.id}.${f.k}`)) /* one that is no longer offered still stands in a screen saved with it */; expect(want.filter(k => !SAY.f[k as 'last.n1'])).toEqual([]);
    expect(Object.keys(SAY.f).filter(k => !k.startsWith('cp') && !all.includes(k))).toEqual([]); expect(Object.keys(SAY.past).sort()).toEqual(cat.indicators.flatMap(i => i.f.filter(f => f.past).map(f => `${i.id}.${f.k}`)).sort());
  });
  it('is whole for every operator and every choice of every filter', () => {
    let n = 0; const odd: string[] = [];
    for (const i of cat.indicators) for (const f of i.f.filter(f => !f.beside || SAY.f[`${i.id}.${f.k}` as 'last.n1'])) { const ops = f.kind === 'number' ? ['gt', 'lt', 'bt', 'no', 'top', 'bot', ...(f.x ? ['xu', 'xd'] : [])] : f.kind === 'line' ? ['ab', 'be', 'xu', 'xd'] : ['in', 'out'], ps = [{}, ...i.p.flatMap(p => p.o.map((_, k) => ({ [p.k]: k })))];
      const as: Partial<Cond>[] = [...ops.flatMap(op => ps.flatMap(p => (f.pick ?? [{ v: '' }]).map(q => ({ op, p, pick: q.v, n: 5 }) as Partial<Cond>))), ...Object.entries(f.past ?? {}).flatMap(([past, [v]]) => (past === 'sd' ? ['gt', 'lt', 'no', 'top', 'bot'] : past === 'pct' ? ['gt', 'lt', 'top', 'bot'] : ['gt', 'lt']).map(op => ({ past, op, v, n: 3 }) as Partial<Cond>)), ...(f.ch ? ['gt', 'lt', 'bt', 'no', 'top', 'bot'].map(op => ({ op, sh: 5 }) as Partial<Cond>) : [])];
      for (const a of as) { const t = text(i.id, { f: f.k, v: 7, v2: 9, two: i.p[0] ? i.p[0].o.length - 1 : 0, ...a }); n++; if (!/^(Stocks|Every stock but|The one stock|The \d+ stocks) .+\.$/.test(t) || /undefined|NaN|[{}[\]~|]|\s\s|\(\)|\(,|,,|, ?\.|\s,/.test(t)) odd.push(`${i.id}.${f.k} ${JSON.stringify(a)}: ${t}`) } }
    expect(odd).toEqual([]); expect(n).toBeGreaterThan(3000);
  });
  it('says the number that was typed, and by any amount where it is 0', () => {
    expect(text('FL57', { v: 5000 })).toBe('Stocks that foreigners bought more of than they sold today, by more than 5,000 lots.'); expect(text('FL57', { v: 0 })).toBe('Stocks that foreigners bought more of than they sold today, by any amount.');
    expect(text('FL57', { op: 'lt', v: -5000 })).toBe('Stocks that foreigners sold more of than they bought today, by more than 5,000 lots.'); expect(say('FL57', { v: 5000 })).toContain('<b>more than 5,000 lots</b>');
    expect(text('sec_rank', { op: 'lt', v: 4 })).toContain('is 1, 2 or 3.'); expect(text('hi52', { v: -5 })).toBe('Stocks priced at most 5% below their highest of the last 52 weeks.'); expect(text('I13', { op: 'lt', v: 30, tf: '1h' })).toBe('Stocks whose RSI of 14 candles (0 to 100, low: it fell fast) is below 30, on 1h candles.');
  });
  it('says that it held on one of the last days, where a question asked that of a number or a line (ERRORS M1555)', () => {
    expect(text('I13', { op: 'lt', v: 30, w: 5 })).toBe('Stocks whose RSI of 14 days (0 to 100, low: it fell fast) is below 30, on any of the last 5 days.'); expect(text('I01', { f: 'l1', op: 'ab', w: 3, tf: '1h' })).toMatch(/, on any of the last 3 candles, on 1h candles\.$/);
    // now, a crossing and a ranking say their own time
    for (const o of [{ op: 'lt', v: 30, w: 1 }, { op: 'xu', v: 30, w: 5, n: 2 }, { op: 'top', v: 3, w: 5 }]) expect(text('I13', o)).not.toMatch(/on any of the last/);
  });
  it('says how far from an average a figure must be (UD986)', () => {
    const avg = { k: 'ind', n: 'Banks' }; expect(text('I13', { op: 'lt', avg, by: { v: 10, u: '' } })).toMatch(/ is at least 10 below the average of Banks\.$/); expect(text('vol_ratio', { avg: { k: 'own_sec', n: '' }, by: { v: 2, u: 'x' } })).toMatch(/ is at least 2× the average of its own sector\.$/);
    expect(text('vol_ratio', { op: 'lt', avg, by: { v: 20, u: '%' } })).toMatch(/ is at least 20% below the average of Banks\.$/); expect(text('I13', { op: 'lt', avg })).toMatch(/ is below the average of Banks\.$/);
    // a percent of a percent and points of it are two things
    expect(text('FL11', { past: 'avg', by: { v: 5, u: '' } })).toMatch(/usual: at least 5 points above its average of the last 20 days\.$/);
  });
  it('says a ranking: how many, by what, and among which stocks (UD972)', () => {
    expect(text('FL11', { op: 'top', v: 10, p: { window: 1 } })).toBe('The 10 stocks whose net buying by foreigners over the last 5 days is highest compared with all trading, among those that pass the rest.'); expect(text('I13', { op: 'bot', v: 1, among: 'all' })).toBe('The one stock whose RSI of 14 days (0 to 100, low: it fell fast) is lowest, among all stocks.');
    expect(text('FL11', { op: 'bot', v: 5, sh: 5, g: 'g1' })).toBe('The 5 stocks whose net buying by foreigners over the last 5 days fell the most against 5 days ago, among all stocks.'); expect(text('vol_ratio', { op: 'top', v: 20 })).toBe('The 20 stocks whose volume today is highest compared with the average of the 20 days before, among those that pass the rest.'); expect(text('FL58', { op: 'top', v: 3, past: 'sd' })).toMatch(/^The 3 stocks whose .+ is furthest above its usual of the last 120 days, among/); expect(say('I13', { op: 'top', v: null })).toContain('<b>… stocks</b>');
  });
  it('says a comparison with its own past', () => {
    expect(text('FL58', { past: 'sd', op: 'lt', v: 1, n: 5 })).toBe('Stocks where sellers were in more of a hurry over the last 5 days than usual: over 1 SD below the average of the last 120 days, on any of the last 5 days.');
    expect(text('FL24', { past: 'pct', op: 'lt', v: 10, p: { window: 2 } })).toBe('Stocks whose 3 biggest sellers were stronger against the 3 biggest buyers over the last 10 days than on 90% of the last 40 days.');
    expect(text('FL14', { past: 'avg', v: null, p: { window: 0 } })).toContain('than usual: above its average of the last 10 days.');
  });
  it('says whose price it is, of a figure of what brokers paid, with the settings none of its choices has (EXEC UD1175)', () => {
    const p = (id: string, x: Record<string, string>) => Object.fromEntries(Object.entries(x).map(([k, t]) => { const n = ind(id).p.find(q => q.k === k)!.o.findIndex(o => o.t === t); if (n < 0) throw new Error(`${id} ${k} ${t}`); return [k, n] }));
    expect(text('FL39', { op: 'lt', v: 2 })).toBe('Stocks whose price against what the 3 biggest buyers paid over the last 20 days is below 2%.');
    expect(text('FL51', { op: 'lt', v: 2, p: p('FL51', { brokers: 'Institutions', top: 'Top 5' }) })).toBe('Stocks whose price against the one line of what the 5 biggest buyers among institutional brokers paid over the last 20 days is below 2%.');
    expect(text('FL51', { op: 'lt', v: 2, p: p('FL51', { brokers: 'Institutions + Individual' }), x: { top: 6 }, dates: { from: '2026-11-02', to: '2026-11-27' } })).toContain('what the 6 biggest buyers among institutional and retail (individual) brokers paid from 2 Nov to 27 Nov is');
    expect(text('FL39', { op: 'lt', v: 2, br: 'AK:F+BK', p: p('FL39', { brokers: 'Choose brokers', who: 'All of them', investor: 'All investors' }), x: { window: 13 } })).toContain('what brokers AK foreign + BK paid over the last 13 days is');
    expect(text('FL39', { op: 'lt', v: 2, p: p('FL39', { who: 'All of them', investor: 'Foreign' }) })).toContain('what all brokers taken together (foreign clients only) paid'); expect(text('FL45', { op: 'lt', v: 2, x: { since: 33 } })).toContain('(since 33 days ago)'); expect(text('FL43', { op: 'be', p: p('FL43', { who: 'Top 1 seller' }), f: 'l1' })).toBe('Stocks whose price is below the average price the biggest seller sold at over the last 20 days.');
  });
  it('names a setting no phrase holds, a broker by its code, a class of brokers in words', () => { expect(text('FL11', { v: 5, p: { who: 3, board: 1 } })).toBe('Stocks that broker YP bought more of than they sold over the last 5 days, by more than 5% of all trading, in all markets.'); expect(text('FL11', { p: { who: 4 } })).toContain('institutional brokers') });
});
