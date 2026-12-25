/* ERRORS M1420: a number typed in one field can refuse the card's condition, which is another field ("Percentile over the last
   (sessions)" 60 with Sessions 20 reads 79 sessions, the Screener holds 60). The Screen button then goes dead, so the card must
   be drawn again whole, with the reason on it; the light refresh, which leaves the card as it is, is for an edit without one.
   Read over every flow indicator of the fixture catalog that offers a Percentile line, never by an id. */
import { afterEach, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';
import type { CatalogResponse } from '../../src/core/contract.ts';
import { entriesOf, type Entry } from '../../src/entries.ts';
import { newCard, type Card } from '../../src/forms.ts';
import { onBuilderField } from '../../src/builder.ts';
import { ctx, freshUniverse, S, ui } from '../../src/state.ts';
import { resetRules } from '../../src/add-condition.ts';
import { fixtureApi } from '../fixture/api.ts';

let catalog: CatalogResponse; const levels: string[] = [], was = { ...ui };
beforeAll(async () => { const c = await fixtureApi().catalog(null); if (c.status !== 200) throw new Error('fixture catalog'); catalog = c.body });
beforeEach(() => {
  ctx.catalog = catalog; ctx.entries = entriesOf(catalog); ctx.byKey = new Map(ctx.entries.map(e => [e.key, e]));
  ctx.metrics = []; S.universe = freshUniverse(); S.cards = []; S.errors = {}; resetRules(); levels.length = 0;
  Object.assign(ui, { refresh:(l: string) => { levels.push(l) }, markDirty:() => {}, schedule:() => {}, renderConds:() => { levels.push('conds') } });
  vi.stubGlobal('document', { querySelector:() => null, getElementById:() => null });
});
afterEach(() => { Object.assign(ui, was); vi.unstubAllGlobals() });
const type = (c: Card, key: string, value: number) => { levels.length = 0;
  onBuilderField({ dataset:{ c:c.id, p:key }, value:String(value), type:'number', tagName:'INPUT', validity:{ badInput:false }, setCustomValidity:() => {} } as unknown as HTMLInputElement); return levels.at(-1) };
const pctl = (e: Entry) => e.flow && e.available && e.opts.find(o => o.label === 'Above the Percentile line' && !o.disabled);

describe('a refusal set by another field', () => {
  it('is drawn at once, and taken away at once', () => {
    let seen = 0;
    for (const e of ctx.entries.filter(pctl)) {
      const p = e.params.find(x => x.key === 'ref_window'); if (!p || typeof p.max !== 'number') continue;
      const c = newCard(e, [], { opt:(pctl(e) as { key: string }).key }); S.cards = [c]; S.errors = {};
      const small = Number(c.params.ref_window); type(c, 'ref_window', small - 1); type(c, 'ref_window', small);
      if (S.errors[c.id]) continue;                                              // more than the Screener holds at its defaults already
      const level = type(c, 'ref_window', p.max);
      if (!S.errors[c.id] || S.errors[c.id].ref_window) continue;                 // the catalog holds enough for it, or the field itself refuses
      seen++; expect([e.key, level]).toEqual([e.key, 'conds']);
      expect([e.key, type(c, 'ref_window', small), S.errors[c.id]]).toEqual([e.key, 'conds-light', undefined]);
    }
    expect(seen).toBeGreaterThan(5);
  });
  it('an edit without one keeps the light refresh', () => {
    const e = ctx.entries.find(pctl)!, c = newCard(e, [], { opt:(pctl(e) as { key: string }).key }); S.cards = [c];
    expect(type(c, 'ref_window', Number(c.params.ref_window) - 1)).toBe('conds-light'); expect(S.errors[c.id]).toBeUndefined();
  });
});
