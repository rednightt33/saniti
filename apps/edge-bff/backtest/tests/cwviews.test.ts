/* EXEC-ALPHA-GROUP (the user 2026-12-06: "kita buat satu grouping indikator, isinya adalah indikator alpha", answered "10
   indikator Alpha" and "Muncul di keduanya"): the condition window's EDGE view lists the catalog entries whose registry
   `collections` name it, each still in its own category. Over the Screener catalog the window lists (the public build:
   the released EDGE indicators; I61, I62, FL53 and FL54 are lab and absent) and over made-up rows. */
import { beforeAll, describe, expect, it } from 'vitest';
import type { CatalogResponse } from '../../screener/src/core/contract.ts';
import { entriesOf, type Entry } from '../../screener/src/entries.ts';
import { collectionsOf, inView, type ViewRow } from '../src/cwviews.ts';
import { screenerCatalog } from './screener-catalog.ts';
// @ts-expect-error: the page's tsconfig has no Node types; vitest runs in Node
import { readFileSync } from 'node:fs';

const ORD = ['Backtest', 'Trend', 'Momentum', 'Volatility', 'Volume', 'PriceVolume', 'Technical', 'Candlestick', 'Flow', 'Fundamental'];
/* the release stages (catalog/releases.json): the public build keeps the released ids only */
const STAGE = new Map((JSON.parse(readFileSync(new URL('../../catalog/releases.json', import.meta.url), 'utf8')).items as { id: string; stage: string }[]).map(x => [x.id, x.stage]));
/* the registries themselves (the page tests read the public build, which leaves the lab entries out) */
const IND = JSON.parse(readFileSync(new URL('../../terminal/src/data/indRegistry.json', import.meta.url), 'utf8')) as { id: string; collections?: string[] }[];
const FLOW = JSON.parse(readFileSync(new URL('../../terminal/src/data/flowRegistry.json', import.meta.url), 'utf8')).indicators as { id: string; collections?: string[] }[];
const ALPHA = [...IND, ...FLOW].filter(r => r.collections?.includes('EDGE')).map(r => r.id);

let es: Entry[];
beforeAll(async () => { es = entriesOf(await screenerCatalog() as CatalogResponse) });

describe('the EDGE collection of the registries', () => {
  // EXEC-ALPHA-STOCHASTIC (2026-12-14): I63-I66 join the group (the plan's "collections: [\"Alpha\"]", the user's go);
  // EXEC-ALPHA-SMI-MTF (2026-12-14): I67 EDGE SMI Multitimeframe, the same series' fifth indicator
  // EXEC UD1160 (2027-01-01): I69 EDGE Price Structure V3, on the beta alone
  it('is the sixteen EDGE indicators: I54, I56 to I67, I69, FL53 and FL54 (FL55 and FL56 are not in it)', () => {
    expect(ALPHA.sort()).toEqual(['FL53', 'FL54', 'I54', 'I56', 'I57', 'I58', 'I59', 'I60', 'I61', 'I62', 'I63', 'I64', 'I65', 'I66', 'I67', 'I69']);
  });
});

describe('the condition window\'s EDGE view over the public catalog', () => {
  it('is one view, and lists exactly the released EDGE indicators, each still in its own category', () => {
    const R: ViewRow[] = es.map(e => ({ g: e.group, e }));
    expect(collectionsOf(R, ORD)).toEqual(['EDGE']);
    const shown = es.filter(e => inView({ g: e.group, e }, 'EDGE')).map(e => e.key).sort();
    expect(shown).toEqual(ALPHA.filter(id => STAGE.get(id) === 'released').sort());
    expect(shown.length).toBeGreaterThan(0);
    for (const e of es.filter(x => shown.includes(x.key))) expect(inView({ g: e.group, e }, e.group), e.key).toBe(true);
  });
  it('a lab EDGE indicator is in neither view of the public build', () => {
    // none is lab since 2026-12-27 (EXEC-LIVE-PARITY stage 3): the next one is held here, and a planted one in every page's build by
    // tests/test_3f_public_bundles.py
    const lab = ALPHA.filter(id => STAGE.get(id) !== 'released');
    expect(es.filter(e => lab.includes(e.key))).toEqual([]);
  });
});

describe('collections are derived from the rows', () => {
  const rows: ViewRow[] = [
    { g: 'Trend', e: { collections: ['EDGE'] } }, { g: 'Flow', e: { collections: ['EDGE', 'Bandar'] } },
    { g: 'Momentum' }, { g: 'Flow', e: { collections: ['Flow', 'all'] } },
  ];
  it('in the order the rows first name them; a category or a fixed view is never a collection', () => {
    expect(collectionsOf(rows, ORD)).toEqual(['EDGE', 'Bandar']);
    expect(collectionsOf([{ g: 'Trend' }], ORD)).toEqual([]);
  });
  it('a row is in its category and in each collection that names it, nowhere else', () => {
    expect(rows.map(r => inView(r, 'EDGE'))).toEqual([true, true, false, false]);
    expect(rows.map(r => inView(r, 'Flow'))).toEqual([false, true, false, true]);
    expect(rows.map(r => inView(r, 'Bandar'))).toEqual([false, true, false, false]);
  });
});
