/* EXEC-ADD-BROKER (UD651, the user 2026-12-25: "opsi nambah broker disini (di loaders juga)", "opsi tuk add broker"; mockup mk25,
   "Bangun sesuai mockup"): the rules behind the Add broker list of the legend rows and boxes of Broker Inventory and Loaders.
   What a search shows, what a tick does to Broker Inventory's list, and the rows Loaders gives the user's own brokers. */
import { describe, expect, it } from 'vitest';
import { brokerMatches } from '../../src/ui/brokerAdd';
import { NO_AUTO, drawnList, holdsBroker, tickBroker, type GrowList } from '../../src/data/invPick';
import { EXTRA_MAX, extraOf, extraSet, withExtraRows } from '../../src/app/flowIndicators';
import { flowRows, loadersTable, type FlowContext } from '../../src/calc/flow';

describe('the search of the Add broker list', () => {
  const names = { AK:{ name:'UBS Sekuritas' }, BK:{ name:'J.P. Morgan' }, KK:{ name:'Phillip' }, YP:{ name:'Mirae Asset' }, AI:{ name:'UOB Kay Hian' } };
  const codes = ['AI', 'AK', 'BK', 'KK', 'YP'];
  it('nothing typed: every broker, in the order given', () => expect(brokerMatches(codes, names, '  ')).toEqual(codes));
  it('a code\'s start first, then a code that holds the text, then a name that does; each broker once', () => {
    expect(brokerMatches(codes, names, 'k')).toEqual(['KK', 'AK', 'BK', 'AI']);   // AI by its name "UOB Kay Hian"
    expect(brokerMatches(codes, names, 'MIRAE')).toEqual(['YP']);
    expect(brokerMatches(codes, names, 'zz')).toEqual([]);
  });
  it('a name is found by the start of a word, never inside one: BK is not "... Tbk" (check round 2026-12-26, B2-F3)', () => {
    expect(brokerMatches(['BK', 'GR', 'LG'], { BK:{ name:'J.P. Morgan' }, GR:{ name:'PT Panin Sekuritas Tbk' }, LG:{ name:'PT Trimegah Sekuritas Indonesia Tbk' } } as any, 'bk')).toEqual(['BK']);
    expect(brokerMatches(['GR', 'LG'], { GR:{ name:'PT Panin Sekuritas Tbk' }, LG:{ name:'PT Trimegah Sekuritas Indonesia Tbk' } } as any, 'panin sek')).toEqual(['GR']);
  });
  it('a broker without a name is found by its code', () => expect(brokerMatches(['ZP'], {}, 'z')).toEqual(['ZP']));
});

describe('a tick on Broker Inventory\'s list', () => {
  const CAP = 10, auto: GrowList = { saved:['YP'], auto:{ add:['AK', 'BK'], off:[] } };
  it('the list holds its saved brokers and the rule\'s; a broker listed with one type of its clients counts', () => {
    expect(['YP', 'AK', 'ZP'].map(b => holdsBroker(auto, b, CAP))).toEqual([true, true, false]);
    expect(holdsBroker({ saved:['AK:F'], auto:NO_AUTO }, 'AK', CAP)).toBe(true);
  });
  it('ticked: the broker is one of the user\'s, so the rule never takes it off; the others stay', () => {
    const l = tickBroker(auto, 'ZP', true, CAP);
    expect(l.saved).toEqual(['YP', 'ZP']); expect(drawnList(l, CAP)).toEqual(['YP', 'ZP', 'AK', 'BK']);
    expect(tickBroker(l, 'ZP', true, CAP)).toBe(l);                          // ticked again: nothing
  });
  it('a broker the rule added, ticked by the user: it becomes the user\'s (no longer one the rule may drop)', () => {
    const l = tickBroker(auto, 'AK', true, CAP);
    expect(l.saved).toContain('AK'); expect(l.auto.add).not.toContain('AK');
  });
  it('unticked: the broker leaves as by its ×, and the rule does not add it again', () => {
    const l = tickBroker(auto, 'AK', false, CAP);
    expect(drawnList(l, CAP)).toEqual(['YP', 'BK']); expect(l.auto.off).toContain('AK');
    const typed = tickBroker({ saved:['AK:F', 'YP'], auto:NO_AUTO }, 'AK', false, CAP);
    expect(drawnList(typed, CAP)).toEqual(['YP']);                           // the entry of that broker, whatever its type
  });
  it('unticking a broker that is not on the list changes nothing', () => expect(drawnList(tickBroker(auto, 'ZP', false, CAP), CAP)).toEqual(drawnList(auto, CAP)));
});

describe('the brokers the user added to Loaders', () => {
  it('kept as a list of codes, each once, at most five; anything else is no broker', () => {
    expect(EXTRA_MAX).toBe(5);
    expect(extraOf({ extra:['MM', 'MM', '', 7, null, 'AA'] })).toEqual(['MM', 'AA']);
    expect([extraOf(null), extraOf({}), extraOf({ extra:'MM' })]).toEqual([[], [], []]);
    expect(extraOf({ extra:['A', 'B', 'C', 'D', 'E', 'F'] })).toEqual(['A', 'B', 'C', 'D', 'E']);
  });
  it('a tick adds the broker last, a second tick of it moves nothing twice; a tick taken away removes it', () => {
    expect(extraSet({ extra:['MM'] }, 'AA', true)).toEqual(['MM', 'AA']);
    expect(extraSet({ extra:['MM', 'AA'] }, 'MM', true)).toEqual(['AA', 'MM']);
    expect(extraSet({ extra:['MM', 'AA'] }, 'MM', false)).toEqual(['AA']);
    expect(extraSet({}, 'ZZ', false)).toEqual([]);
  });

  type Row = { d: string; b: string; i: string; m: string; bv: number; sv: number; bl: number; sl: number; bf: number; sf: number };
  const r = (d: string, b: string, bv: number, sv: number, bl: number, sl: number): Row => ({ d, b, i:'Domestic', m:'Regular', bv, sv, bl, sl, bf:1, sf:1 });
  const D = ['2026-01-05', '2026-01-06', '2026-01-07'];
  const ctx = (rows: Row[], close = [100, 120, 132]): FlowContext => { const at = new Map(D.map((d, k) => [d, k]));
    return { rows:flowRows(rows, D.length, d => at.get(d) ?? -1), dates:D, close, volume:D.map(() => 1000), insider:[], classification:{} } };
  /* four net buyers (AA 10, CC 15, EE 4, FF 1 lots), two net sellers (BB 15, DD 15), and GG who bought and sold the same */
  const c = ctx([r(D[0], 'AA', 1e5, 0, 10, 0), r(D[0], 'BB', 0, 1e5, 0, 10), r(D[1], 'BB', 0, 5e4, 0, 5), r(D[1], 'CC', 5e4, 0, 5, 0), r(D[2], 'CC', 1.3e5, 0, 10, 0),
    r(D[0], 'EE', 4e4, 0, 4, 0), r(D[1], 'FF', 1.2e4, 0, 1, 0), r(D[1], 'DD', 0, 1.8e5, 0, 15), r(D[2], 'GG', 2.6e4, 2.6e4, 2, 2)]);
  const q = { boards:['Regular'], start:D[0], end:D[2], cost:'avg', side:'both', top:'1' };
  const ranked = (side: 'load' | 'sell') => loadersTable(c, { ...q, side, top:'9999' }).rows;
  const add = (extra: string[]) => withExtraRows(loadersTable(c, q), extra, ranked, D.length);

  it('the rule lists Top 1 of each side; the user\'s brokers follow, each with the row the rule gives that broker', () => {
    const T = add(['EE', 'DD']);
    expect(T.rows.map(x => x.b)).toEqual(['CC', 'BB', 'EE', 'DD']);
    expect([T.nl, T.ns]).toEqual([1, 1]);                                     // the rule's own counts are as they were
    const whole = [...ranked('load'), ...ranked('sell')];
    for (const b of ['EE', 'DD']) expect(T.rows.find(x => x.b === b)).toEqual(whole.find(x => x.b === b));
    // by hand: EE bought 4 lots for Rp 40,000 on the first day: cost 100, the last close 132 is 32% above it, 1 buy day of 3
    const ee = T.rows.find(x => x.b === 'EE')!;
    expect([ee.lots, ee.cost, ee.buyDays, ee.days]).toEqual([4, 100, 1, 3]); expect(ee.dist).toBeCloseTo(32, 9); expect(ee.line).toEqual([100, 100, 100]);
    const dd = T.rows.find(x => x.b === 'DD')!; expect([dd.lots, dd.cost]).toEqual([-15, null]);   // a seller that never bought has no buy cost
  });
  it('a broker the rule already lists is not listed twice; no broker added: the table itself', () => {
    const base = loadersTable(c, q);
    expect(withExtraRows(base, [], ranked, D.length)).toBe(base); expect(withExtraRows(base, ['CC', 'BB'], ranked, D.length)).toBe(base);
    expect(add(['CC', 'FF']).rows.map(x => x.b)).toEqual(['CC', 'BB', 'FF']);
  });
  it('a broker whose net is exactly 0, or that never traded: a row of 0 lots without a cost and an empty line', () => {
    const T = add(['GG', 'ZZ']);
    for (const b of ['GG', 'ZZ']) { const x = T.rows.find(y => y.b === b)!; expect([x.lots, x.cost, x.dist, x.buyDays, x.days]).toEqual([0, null, null, 0, 3]); expect(x.line).toEqual([null, null, null]) }
  });
  it('the order the user added them in is the order of the rows', () => expect(add(['FF', 'EE', 'AA']).rows.slice(2).map(x => x.b)).toEqual(['FF', 'EE', 'AA']));
});
