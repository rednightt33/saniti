/* ERRORS M1407: what a Flow indicator needs, and whether a reading of the whole market is one constant, asked from its own
   formula on a made-up history, never from a list of ids or from this stock's days. */
import { describe, expect, it } from 'vitest';
// @ts-expect-error: the Terminal's tsconfig has no Node types; vitest runs in Node
import { readFileSync } from 'node:fs';
import { allBrokersBothSides, alwaysConstant, historyNeed, oneSecurity, rankWho, ratioSideText, SINGLE_SECURITY } from '../../src/app/flowIndicators';
import { menuItems } from '../../src/app/indMenu';
import '../../src/lab/index';

/* the registry as it is in Git: the page tests run the public build, which leaves the lab entries out */
const FLOW = JSON.parse(readFileSync(new URL('../../src/data/flowRegistry.json', import.meta.url), 'utf8'));
const R = (id: string) => (FLOW as any).indicators.find((x: any) => x.id === id), D = (id: string, o = {}) => ({ ...Object.fromEntries(R(id).params.map((q: any) => [q.key, q.default])), ...o });

describe('the history an indicator needs', () => {
  it('Unexplained Move: its sum plus its baseline', () => {
    const n = historyNeed('FL61', D('FL61')); expect(n).toBeGreaterThanOrEqual(64); expect(n).toBeLessThanOrEqual(67);
    expect(historyNeed('FL61', D('FL61', { baseline:120 })) - n).toBe(60);
  });
  it('every trade flow indicator answers its window', () => {
    for (const r of (FLOW as any).indicators.filter((x: any) => x.needs === 'trade_flow')) { const n = historyNeed(r.id, D(r.id)); expect(n, r.id).toBeGreaterThan(0); expect(n, r.id).toBeLessThanOrEqual(70) }
  });
});
describe('the longest settings the dialog allows', () => {
  it('every indicator computed without broker rows still answers how much it needs (FL27 at a baseline of 1,000)', () => {
    expect(historyNeed('FL27', D('FL27', { baseline:1000 }))).toBeGreaterThan(1000);
    for (const r of (FLOW as any).indicators.filter((x: any) => x.needs === 'trade_flow' || x.id === 'FL27' || x.id === 'FL28')) {
      const max = Object.fromEntries(r.params.filter((q: any) => typeof q.default === 'number' && Number.isFinite(q.max) && !/^ref/.test(q.key)).map((q: any) => [q.key, q.max]));
      expect(historyNeed(r.id, D(r.id, max)), `${r.id} ${JSON.stringify(max)}`).toBeGreaterThan(0);
    }
  });
});
describe('a reading that is constant by its formula', () => {
  const whole = { scope:'all', investors:['Foreign', 'Domestic'] };
  it('a net or a share of every broker and both investor types is constant; a size, a concentration, the top buyer\'s days are not', () => {
    for (const id of ['FL03', 'FL11', 'FL12', 'FL26', 'FL37', 'FL41']) expect(alwaysConstant(id, D(id, whole)), id).toBe(true);
    for (const id of ['FL01', 'FL13', 'FL17', 'FL33', 'FL35']) expect(alwaysConstant(id, D(id, whole)), id).toBe(false);
  });
});
describe('titles and the menu', () => {
  it('a Flow Ratio side names its rank', () => {
    expect(ratioSideText({ num_measure:'gross_buy', num_scope:'topn', num_top:3, num_rank:'gross_sell' }, 'num_')).toBe('Gross buy · Top 3 gross sellers');
    expect(new Set(['net_buy', 'net_sell', 'gross_buy', 'gross_sell'].map(rankWho)).size).toBe(4);
  });
  it('an index is offered no indicator of a dataset published per stock', () => {
    const idx = menuItems([], FLOW as any, new Set(['O', 'H', 'L', 'C', 'V', 'flow'] as any)).map(i => i.id);
    for (const r of (FLOW as any).indicators) if (oneSecurity(r)) expect(idx, r.id).not.toContain(r.id);
    expect((FLOW as any).indicators.filter((r: any) => r.needs && !SINGLE_SECURITY.has(r.id)).length).toBe(5);
  });
});
