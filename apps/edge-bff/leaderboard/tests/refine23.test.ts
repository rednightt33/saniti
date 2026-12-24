/* EXEC-REFINE-23DEC D15, D16, D18 (the user 2026-12-23): the rank bars' one sentence, the terms behind ⓘ in place of the
   Nego + Cash formula paragraphs, the plain Foreign table with its Total, and the equal gaps of a table whose last column is
   a text after a figure. */
import { beforeAll, describe, expect, it } from 'vitest';
import { gapSpread, gapExtrasLR } from '../../shared/table-fit.ts';
import * as P from '../src/panels.ts';
import { b4Cols, b5Cols, b6Cols, b6Rows, B6_BASE } from '../src/cards.ts';
import { S } from '../src/state.ts';
import { W } from '../src/words.ts';
import { rp, rpCol } from '../src/fmt.ts';
import { boot } from './boot.ts';

beforeAll(boot);
const one = (t: string) => (t.replace(/ (÷|vs\.) /g, ' ').match(/[.!?](\s|$)/g) ?? []).length;

describe('D15: what the bar is', () => {
  it('every ranked panel names its bar in one sentence, in the tooltip of each of its rows', () => {
    const ranks = Object.values(P.PANELS).filter(p => p.rank); expect(ranks.map(p => p.id).sort()).toEqual(['b2', 'f1', 'f2', 'f3', 'f5', 'f6', 'p4']);
    for (const p of ranks) {
      const t = p.rank!.bar(); expect(t, p.id).toMatch(/^Bar: .+ in this list\.$/); expect(one(t), p.id).toBe(1);
      S.tab = p.tab; const items = p.rank!.items(P.wOf(p.id)); if (typeof items === 'string' || !items.length) continue;
      expect(P.toListRow(p, items[0], 0).tip, p.id).toContain(`<div class="tipb">${t}</div>`);
    }
    const f1 = P.PANELS.f1, it0 = f1.rank!.items(P.wOf('f1')) as P.Item[];
    expect(P.toListRow(f1, it0[0], 0, true).tip).toContain('Tile: ');                       // the map draws tiles, no bars
  });
});
describe('D16: no formula paragraph on Nego + Cash, each term one sentence', () => {
  it('the six panels have an empty foot; their terms stand beside the title or on a column', () => {
    S.tab = 'blk';
    for (const id of P.ORDER.blk) {
      const p = P.PANELS[id]; expect(p.foot(), id).toBe('');
      const heads = id === 'b4' ? [...b4Cols(true), ...b4Cols(false)] : id === 'b5' ? [...b5Cols(true), ...b5Cols(false)] : id === 'b6' ? [...b6Cols(true), ...b6Cols(false)] : [];
      const terms = [...(p.info?.() ?? []).map(x => x[1]), ...heads.map(c => c.info).filter((x): x is string => !!x)];
      expect(terms.length, id).toBeGreaterThan(0);
      for (const t of terms) { expect(one(t), t).toBe(1); expect(t).not.toMatch(/[÷=]/) }
    }
  });
});
describe('D18: the Foreign table', () => {
  it('Total is the two nets together, empty when the Regular net is missing; the columns are the user\'s', () => {
    S.tab = 'blk'; S.w.b6 = '5'; const rows = b6Rows(); if (typeof rows === 'string') throw new Error(rows);
    expect(rows.length).toBeGreaterThan(3);
    for (const r of rows) expect(r.tot).toBe(r.reg === null || r.reg === undefined || !Number.isFinite(r.reg) ? null : r.nr + r.reg);
    expect(b6Cols(true).filter(c => !c.hid).map(c => c.label.replace('\u2011', '-'))).toEqual(['Stock', 'Foreign net (Off-board)', 'Foreign net (Regular)', 'Total', 'Direction']);
    expect(B6_BASE).toEqual([{ k: 'abs', dir: -1 }]);
    const d = b6Cols(true).find(c => c.k === 'dir')!, x = rows.find(r => r.reg && Math.sign(r.reg) !== Math.sign(r.nr));
    if (x) { expect(d.html(x)).toContain(W.b6.opp); expect(d.html(x)).toContain('opp') }
  });
  it('gapSpread: every gap of the typical row is equal, a text after a figure widened on its left', () => {
    const w = [64, 104, 104, 96, 76], med = [36, 70, 66, 68, 34], left = [true, false, false, false, true], pl = [8, 8, 8, 8, 8], pr = [8, 8, 8, 8, 8], free = 200;
    const { extra, pad } = gapSpread(w, med, left, free, pl, pr); expect(extra.reduce((a, b) => a + b, 0)).toBeCloseTo(free, 6);
    let x = 0; const at = w.map((v, i) => { const l = x, W1 = v + extra[i]; x += W1; return left[i] ? [l + pl[i] + pad[i], l + pl[i] + pad[i] + med[i]] : [l + W1 - pr[i] - med[i], l + W1 - pr[i]] });
    const gaps = at.slice(1).map((a, i) => a[0] - at[i][1]); expect(Math.max(...gaps) - Math.min(...gaps)).toBeLessThan(0.01);
    expect(gapExtrasLR(w, med, left, free, pl, pr)[4]).toBeCloseTo(0, 6);                       // the other pages' rule is unchanged
  });
});
describe('the check of 2026-12-23 (agents_20261223-refine-r1, area 1)', () => {
  it('a rank panel with one order in two columns has one scale: rank 11 is drawn against rank 1', () => {
    S.tab = 'blk'; const p = P.PANELS.b2, items = p.rank!.items(P.wOf('b2')); if (typeof items === 'string') throw new Error(items);
    const n = Math.min(3, items.length >> 1), html = P.rankLists(p, items, n), w = [...html.matchAll(/<i class="nv" style="width:([\d.]+)%/g)].map(m => +m[1]);
    const [a, b] = P.splitItems(p, items, n), v = [...a, ...b].map(x => Math.abs(x.v)); expect(w.length).toBe(v.length); expect(w[0]).toBe(100);
    w.forEach((x, i) => expect(x).toBeCloseTo(Math.max(2, (v[i] / v[0]) * 100), 1)); expect(w[n]).toBeLessThan(100);
  });
  it('an amount under Rp 1 million is written in thousands in the Foreign table, never wider than the others', () => {
    expect(rpCol(691_325)).toBe('+Rp 691.3K'); expect(rpCol(-691_325)).toBe('\u2212Rp 691.3K'); expect(rpCol(999_949)).toBe('+Rp 999.9K');
    for (const v of [null, 0, 512, 999_960, 1.2e6, -9.75e10]) expect(rpCol(v)).toBe(rp(v, true));
  });
  it('the sector bars say what they are', () => { expect(W.p3.bar).toMatch(/^Bar: .+ in this list;/); expect(one(W.p3.bar)).toBe(1) });
});
