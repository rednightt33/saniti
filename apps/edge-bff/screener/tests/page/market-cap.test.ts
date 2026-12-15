/* EXEC-MCAP M5-4 (user 2026-12-14, MC1 "1A", MC7 "pakai batas prototipe"): market cap in the Screener, outside the DOM.
   The filter is one metric filter on the catalog's cap entry (cap-filter.ts): its range round-trips through the wire
   definition (definitionOf, stateOfDefinition), the core's universe applies it (a stock without a market cap fails),
   the buckets are the prototype's bounds; the page follows the catalog's availability (a publication without the mcap
   file: the quick filter, the group and the column are off with the catalog's reason); the result rows carry the
   worker's market cap and the tie-break is market cap, then ADV20 (core screen.ts and the page's sortRows); the CSV
   writes it. */
import { afterEach, beforeAll, describe, expect, it } from 'vitest';
import type { CatalogResponse, UniverseDef, UniverseRow } from '../../src/core/contract.ts';
import { UNIVERSE_DEFAULTS } from '../../src/core/contract.ts';
import { applyUniverse } from '../../src/core/universe.ts';
import { entriesOf } from '../../src/entries.ts';
import { ctx, definitionOf, freshUniverse, S, stateOfDefinition, type Row } from '../../src/state.ts';
import { bucketOf, CAP_BUCKETS, capIndex, capOn, capRangeOf, capRangeText, capVal, toggleBucket, withCapRange } from '../../src/cap-filter.ts';
import { fsum, naCount, shownFKeys } from '../../src/layout/filters.ts';
import { csvText, metaOf } from '../../src/csv.ts';
import { sortRows } from '../../src/results.ts';
import { chosenColumns, LOCAL_COLUMNS, setColumns, shownLocal } from '../../src/extra-columns.ts';
import { fixtureApi } from '../fixture/api.ts';

let without: CatalogResponse, withCap: CatalogResponse;
beforeAll(async () => {
  const c = await fixtureApi().catalog(null);
  if (c.status !== 200) throw new Error('fixture');
  without = c.body;
  // the same catalog as a publication with the mcap file reads it (validate.ts availabilityMap: the file indexed and read)
  // (market cap is listed with the fundamentals, the prototype's group)
  const on = (list: CatalogResponse['metrics']) => list.map(m => m.id === 'cap' ? { ...m, availability:'AVAILABLE', reason:null } : m);
  withCap = { ...without, metrics:on(without.metrics), fundamentals:on(without.fundamentals) } as CatalogResponse;
});
const useCatalog = (c: CatalogResponse) => { ctx.catalog = c; ctx.entries = entriesOf(c); ctx.byKey = new Map(ctx.entries.map(e => [e.key, e])) };
afterEach(() => { ctx.catalog = null; ctx.entries = []; ctx.byKey = new Map(); S.universe = freshUniverse() });

const T = 1e12;
const urow = (ticker: string, cap: number | null | undefined): UniverseRow => ({ ticker, name:ticker, sector:'Financials', industry:'Banks', last:1000, chg_1d_pct:0, adv20_idr:5e9,
  ...(cap === undefined ? {} : { cap }), first_bar:'2018-01-02', last_bar:'2026-12-12', bars:2000, stale:false, remarks:[] });

describe('the Market cap filter is one metric filter on the cap entry (cap-filter.ts)', () => {
  it('Min and Max make one between test in Rp, Min alone gt, Max alone lt; an open range removes it', () => {
    useCatalog(withCap);
    expect(capOn()).toBe(true);
    S.universe.filters = withCapRange([], { min:10, max:50 });
    expect(S.universe.filters).toHaveLength(1);
    expect(definitionOf().universe.metric_filters).toEqual([{ kind:'value', metric:{ kind:'universe', attr:'cap' }, op:'between', value:10 * T, value2:50 * T }]);
    S.universe.filters = withCapRange(S.universe.filters, { min:200, max:null });
    expect(definitionOf().universe.metric_filters).toEqual([{ kind:'value', metric:{ kind:'universe', attr:'cap' }, op:'gt', value:200 * T }]);
    S.universe.filters = withCapRange(S.universe.filters, { min:null, max:1.5 });
    expect(definitionOf().universe.metric_filters).toEqual([{ kind:'value', metric:{ kind:'universe', attr:'cap' }, op:'lt', value:1.5 * T }]);
    expect(S.universe.filters).toHaveLength(1);                                      // the same card, edited
    S.universe.filters = withCapRange(S.universe.filters, { min:null, max:null });
    expect(S.universe.filters).toEqual([]);
  });
  it('a saved screen with a market-cap filter opens with its range (stateOfDefinition), as a card of the filter', () => {
    useCatalog(withCap);
    S.universe.filters = withCapRange([], { min:1, max:10 });
    const def = definitionOf();
    S.universe = freshUniverse();
    const st = stateOfDefinition(JSON.parse(JSON.stringify(def)));
    expect(capRangeOf(st.universe.filters)).toEqual({ min:1, max:10 });
    expect(bucketOf(capRangeOf(st.universe.filters))).toBe('Small');
  });
  it('the buckets are the prototype\'s bounds; a click sets one, the same click clears it', () => {
    useCatalog(withCap);
    expect(CAP_BUCKETS.map(b => `${b.name} ${capRangeText(b)}`)).toEqual(['Mega > 200T', 'Big 50–200T', 'Mid 10–50T', 'Small 1–10T', 'Micro < 1T']);
    let f = toggleBucket([], 'Mid');
    expect(capVal(f)).toBe('Mid');
    f = toggleBucket(f, 'Mega');
    expect(capRangeOf(f)).toEqual({ min:200, max:null });
    expect(toggleBucket(f, 'Mega')).toEqual([]);
    expect(capVal(withCapRange([], { min:2.5, max:7 }))).toBe('2.5–7T');            // not a bucket: its range
  });
  it('the core keeps a stock inside the range and drops one without a market cap (universe.ts, a null fails)', () => {
    const def: UniverseDef = { ...UNIVERSE_DEFAULTS, adv20_min_idr:null, price_min:null, metric_filters:[{ kind:'value', metric:{ kind:'universe', attr:'cap' }, op:'between', value:10 * T, value2:50 * T }] };
    const rows = [urow('MIDX', 20 * T), urow('BIGX', 120 * T), urow('NONE', null), urow('EDGE', 50 * T)];
    const r = applyUniverse(rows, def);
    expect(r.eligible.map(x => x.ticker)).toEqual(['MIDX', 'EDGE']);                // between is inclusive
    expect(r.pending).toEqual([]);                                                   // the page counts it itself
    // a worker before the mcap file sends rows without cap: the filter is left to the worker (pending), never passed
    expect(applyUniverse([urow('OLD', undefined)], def).pending).toEqual([0]);
  });
});

describe('the page follows the catalog\'s availability of market cap', () => {
  it('with the file: the Market cap group is shown and counts the filter; Not available yet does not list it', () => {
    useCatalog(withCap);
    expect(shownFKeys()).toContain('cap');
    const n = naCount();
    S.universe.filters = toggleBucket([], 'Big');
    expect(fsum('cap')).toEqual({ l:'Market cap', n:1, d:'50–200T' });
    expect(fsum('metric').n).toBe(0);                                                // counted in its own group only
    useCatalog(without);
    expect(naCount()).toBe(n + 1);                                                   // listed once, as a universe filter
  });
  it('without the file: the group is hidden unless a market-cap filter is set (a saved screen\'s, to be removed)', () => {
    useCatalog(without);
    expect(capOn()).toBe(false);
    expect(shownFKeys()).not.toContain('cap');
    useCatalog(withCap); S.universe.filters = toggleBucket([], 'Micro'); useCatalog(without);
    expect(shownFKeys()).toContain('cap');
    expect(capIndex(S.universe.filters)).toBe(0);
  });
  it('the Market cap column is offered with the file and greyed with the catalog\'s reason without it', () => {
    const col = LOCAL_COLUMNS.find(c => c.id === 'local:cap')!;
    useCatalog(withCap);
    expect(col.unavailable!()).toBeNull();
    setColumns(['local:cap']);
    expect(shownLocal()).toEqual(['local:cap']);
    useCatalog(without);
    expect(col.unavailable!()).toBeTruthy();
    expect(shownLocal()).toEqual([]);                                                 // kept in the browser, not shown
    expect(chosenColumns()).toEqual([]);
    setColumns([]);
  });
});

describe('a publication with the mcap file, through the fixture\'s worker core (fixtureApi mcap)', () => {
  it('the catalog offers cap; a run filters by it, its rows carry the market cap and are ordered by it on ties', async () => {
    const fx = fixtureApi({ mcap:true }), c = await fx.catalog(null);
    if (c.status !== 200) throw new Error('fixture');
    const cat = c.body;
    expect([...cat.metrics, ...cat.fundamentals].find(m => m.id === 'cap')!.availability).toBe('AVAILABLE');
    const U0 = { ...UNIVERSE_DEFAULTS, adv20_min_idr:null, price_min:null };
    const all = (await fx.run({ schema_version:1, definition:{ universe:U0, conditions:[{ id:'a', enabled:true, test:{ kind:'value', metric:{ kind:'universe', attr:'bars' }, op:'gt', value:0 } }], logic:'all' }, options:{ exhaustive:true } } as any)).body as any;
    const caps = all.rows.map((r: any) => r.market_cap);
    expect(caps.some((v: unknown) => v === null) && caps.some((v: unknown) => typeof v === 'number')).toBe(true);
    // every row matches the one condition: the order is market cap descending, a missing one last (core screen.ts)
    const known = caps.filter((v: number | null) => v != null);
    expect(known).toEqual([...known].sort((x: number, y: number) => y - x));
    expect(caps.slice(known.length).every((v: unknown) => v === null)).toBe(true);
    const lo = known[Math.floor(known.length / 2)];
    const big = (await fx.run({ schema_version:1, definition:{ universe:{ ...U0, metric_filters:[{ kind:'value', metric:{ kind:'universe', attr:'cap' }, op:'gt', value:lo }] }, conditions:[{ id:'a', enabled:true, test:{ kind:'value', metric:{ kind:'universe', attr:'bars' }, op:'gt', value:0 } }], logic:'all' }, options:{ exhaustive:true } } as any)).body as any;
    expect(big.rows.length).toBe(known.filter((v: number) => v > lo).length);
    expect(big.rows.every((r: any) => r.market_cap > lo)).toBe(true);
  });
  it('without the file the same filter is refused with the catalog\'s reason (METRIC_UNAVAILABLE)', async () => {
    const e = await fixtureApi().run({ schema_version:1, definition:{ universe:{ ...UNIVERSE_DEFAULTS, metric_filters:[{ kind:'value', metric:{ kind:'universe', attr:'cap' }, op:'gt', value:1e12 }] }, conditions:[], logic:'all' }, options:{} } as any).catch(x => x);
    expect(e).toMatchObject({ code:'METRIC_UNAVAILABLE', field:'definition.universe.metric_filters[0].metric' });
    expect(String(e.message)).toMatch(/Market cap is published with the daily prices/);
  });
});

describe('the result rows: market cap value, tie-break and CSV', () => {
  const row = (ticker: string, over: Partial<Row> = {}): Row => ({ ticker, name:ticker, sector:null, industry:null, last:100, chg_1d_pct:0, adv20_idr:1e9, market_cap:null,
    status:'match', met:1, need:1, remarks:[], cells:[], stale:false, last_bar_date:'2026-12-12', ...over });
  it('ties are ordered by market cap, then ADV20, then ticker (a missing market cap last)', () => {
    const rows = [row('AAAA', { market_cap:null, adv20_idr:9e9 }), row('BBBB', { market_cap:5 * T }), row('CCCC', { market_cap:80 * T, adv20_idr:1e8 }), row('DDDD', { market_cap:null, adv20_idr:2e9 })];
    expect(sortRows(rows, []).map(r => r.ticker)).toEqual(['CCCC', 'BBBB', 'AAAA', 'DDDD']);
    expect(sortRows(rows, [{ k:'cap', dir:1 }]).map(r => r.ticker)).toEqual(['BBBB', 'CCCC', 'AAAA', 'DDDD']);
  });
  it('the CSV has a Market cap (Rp B) column after the average value', () => {
    const text = csvText([row('XMPL', { market_cap:715.25 * T })], [], metaOf('s', null, { evaluation_date:'2026-12-12', published_at:null, versions:null }));
    const lines = text.trim().split('\n'), head = lines.find(l => l.startsWith('Symbol'))!.split(','), body = lines[lines.length - 1].split(',');
    expect(text).not.toContain('# market cap');
    expect(head.slice(6, 8)).toEqual(['Avg value 20D (Rp B)', 'Market cap (Rp B)']);
    expect(body[7]).toBe('715250');
  });
});

describe('EXEC-MCAP check D-06: the numbers the filter and the column write', () => {
  it('compact() picks its unit and decimals from the rounded value', async () => {
    const { compact } = await import('../../src/format.ts');
    expect([compact(999.6e9), compact(9.996e12), compact(999_999), compact(99.996e9), compact(715e12), compact(3.4e9)]).toEqual(['1.00T', '10.0T', '1.00M', '100B', '715T', '3.40B']);
  });
  it('a small bound is written with the decimals it needs, and a bound just under a bucket\'s does not light it', () => {
    useCatalog(withCap);
    expect(capRangeText({ min:0.0005, max:null })).toBe('> 0.0005T');
    expect(capRangeText({ min:0.25, max:7 })).toBe('0.25–7T');
    const f = withCapRange([], { min:199.9999999, max:null });
    expect(capRangeOf(f).min).toBe(199.9999999);
    expect(bucketOf(capRangeOf(f))).toBeNull();
    expect(capRangeOf(withCapRange([], { min:1.1, max:0.3 + 0.6 }))).toEqual({ min:1.1, max:0.9 });   // float noise (1.1 x 1000, 0.3 + 0.6) undone
    expect(bucketOf(capRangeOf(withCapRange([], { min:1, max:10 })))).toBe('Small');
  });
});

describe('re-check agents_20261215-mcap-r1 R2-N2 and MC22 c', () => {
  it('compact() prints the value it rounded; xfmt() picks its unit after rounding', async () => {
    const { compact, xfmt } = await import('../../src/format.ts');
    // 9.995 is stored as 9.99499…: the value rounded once reads 9.99, never the "10.00" a second rounding wrote
    expect([compact(9.995e12), compact(9.9951e12), compact(99.95e9), compact(-9.9951e12)]).toEqual(['9.99T', '10.0T', '100B', '−10.0T']);
    expect([xfmt(999_999_000), xfmt(999_994_000), xfmt(999_995_000_000), xfmt(994_000_000), xfmt(1_234_567)]).toEqual(['1.00B', '1.00B', '1.00T', '994.00M', '1.23M']);
  });
  it('a market cap is written as the design system writes rupiah (shared rp), as the Sector and Overview pages do', async () => {
    const { capText } = await import('../../src/format.ts');
    const { rp } = await import('../../../shared/fmt.ts');
    for (const v of [714.995e12, 63.6e12, 4.6e12, 999.6e9, 3.2e9, null]) expect(capText(v)).toBe(rp(v));
    expect([capText(714.995e12), capText(999.6e9), capText(63.6e9)]).toEqual(['Rp 715.00T', 'Rp 1.00T', 'Rp 63.6B']);
  });
});
