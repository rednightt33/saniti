/* UD306, UD308, UD311 (the user 2026-12-16: "306 307 308 setuju", "Ok setuju"; ERRORS M796, EXEC-FL-SD-REF): the
   Backtest reads the whole history, the Screener holds the last 60 sessions and its catalog fits a Flow condition to them
   (K1). On this page a Flow condition has the Backtest's window (grammar.ts withBacktestDefaults, from the Backtest
   catalog's flow_indicators[]): its numbers open at the Backtest's (`defaults`: FL08, FL09, FL21's baseline 250 where the
   Screener opens 59, FL37's 250 for 40, a Reference line's SD look-back 120 for 59), nothing is refused, left out or opened
   smaller for the 60 sessions ("Within", an operator's length, a line), and a number the window lowers (`filled`) is stated
   unless the run fills in exactly it. The run fills a left-out number as the worker's validation does
   (apps/backtest-worker/src/grammar.ts checkTest: resolveFlowParams at the core's design window, FLOW_DESIGN_SESSIONS) and
   computes the filled request: so the number a card shows must survive that fill. Every Flow condition the window offers
   is walked (derived from the catalogs, never a list of ids). The worker's own path is apps/backtest-worker/tests/
   flow-defaults.test.ts. */
import { beforeAll, describe, expect, it } from 'vitest';
import type { CatalogResponse } from '../../screener/src/core/contract.ts';
import { FLOW_BY_ID, FLOW_DESIGN_SESSIONS, resolveFlowParams } from '../../screener/src/core/flowmetrics.ts';
import { optOff, shownParams, type Entry } from '../../screener/src/entries.ts';
import { cardErrors } from '../../screener/src/forms.ts';
import { canonicalRequest, lineageKey, variantHash } from '../src/core/hash.ts';
import type { BacktestRequest, Catalog, Condition } from '../src/core/contract.ts';
import { PROVISIONAL, setEnv } from '../src/env.ts';
import { SC, backtestCatalogArrived, mkTest, refusalOf, setScreenerCatalog, testWire, withBacktestDefaults } from '../src/grammar.ts';
import type { TestCard } from '../src/api/types.ts';
import { grammarCatalog, screenerCatalog } from './screener-catalog.ts';

type Obj = Record<string, any>;
let raw: CatalogResponse;
const backtestCatalog: Catalog = { ...PROVISIONAL, ...grammarCatalog(true) };
const strip = (keys: string[]): Catalog => ({ ...backtestCatalog, flow_indicators: backtestCatalog.flow_indicators!.map(f => {
  const out: Obj = { id: f.id, name: f.name, access: f.access, available: f.available, reason: f.reason, date_param: f.date_param };
  for (const k of ['defaults', 'filled']) if (!keys.includes(k) && (f as Obj)[k] !== undefined) out[k] = (f as Obj)[k];
  return out as NonNullable<Catalog['flow_indicators']>[number];
}) });
/** the Backtest catalog of a worker before UD306/UD308 (neither): the page as it was before wave 3 */
const older = strip(['defaults', 'filled']);
/** the page of commit 1840c73b4 (`defaults` without `filled`): it showed 250 and left the baseline out, so the run filled 59 */
const firstTry = strip(['filled']);
/** the page on a Backtest catalog (the Screener's answered too; a card's wire reads the page's entries, grammar.ts SC) */
const on = (cat: Catalog) => { setEnv({} as never, cat); setScreenerCatalog(raw) };
beforeAll(async () => { raw = await screenerCatalog() as CatalogResponse; on(backtestCatalog) });

/** every card the condition window can make on a Flow entry: each condition it offers, and its operator */
const cardsOf = (e: Entry) => [...e.opts.filter(o => !optOff(e, o)).map(o => o.key), ...(e.ops ? [undefined] : [])];
const flowEntries = (entries: Entry[]) => entries.filter(e => e.flow && !refusalOf(e));
/** the Flow references a wire condition names, with their params */
function flowRefs(x: unknown, out: Obj[] = []): Obj[] {
  if (Array.isArray(x)) x.forEach(v => flowRefs(v, out));
  else if (x && typeof x === 'object') { if ((x as Obj).kind === 'flow') out.push(x as Obj); Object.values(x).forEach(v => flowRefs(v, out)) }
  return out;
}
/** the numbers a card shows and the numbers the run computes from its wire: the worker fills a left-out number at the
    core's design window (grammar.ts checkTest -> validateTest -> resolveFlowParams at FLOW_DESIGN_SESSIONS) and binds the
    filled request (a stated number is kept) */
function shownAndRun(t: TestCard, e: Entry) {
  const w = testWire(t) as unknown as Obj, out: [string, number, number][] = [];
  for (const ref of flowRefs(w.test).filter(r => r.metric === e.key)) {
    const run = resolveFlowParams(FLOW_BY_ID[e.key], ref.params, 'f', FLOW_DESIGN_SESSIONS, ref.output);
    for (const p of shownParams(e, t.sc.params)) {
      const v = t.sc.params[p.key];
      if (typeof v === 'number' && typeof run[p.key] === 'number') out.push([p.key, v, run[p.key] as number]);
    }
  }
  return { wire: w, numbers: out };
}
const mismatches = (cards: [Entry, TestCard, string][]) => cards.flatMap(([e, t, what]) =>
  shownAndRun(t, e).numbers.filter(([, s, r]) => s !== r).map(([k, s, r]) => `${e.key} ${what} ${k}: shown ${s}, run ${r}`));
const cardsAt = (entries: Entry[]) => entries.flatMap(e => cardsOf(e).map(opt => [e, mkTest(e, 'd1', opt), opt ?? 'operator'] as [Entry, TestCard, string]));

describe('a Backtest Flow condition shows the numbers its run computes', () => {
  it('every Flow condition the window offers, at its defaults and at another setup: each number shown is the number run', () => {
    on(backtestCatalog);
    const entries = flowEntries(SC.entries), cards = cardsAt(entries);
    // another setup: each card with its first other whole-number field moved (the fill-in follows the setup)
    const moved = cards.flatMap(([e, t, what]) => {
      const q = shownParams(e, t.sc.params).find(p => p.filled === undefined && p.type === 'integer' && typeof p.max === 'number' && Number(t.sc.params[p.key]) < p.max);
      return q ? [[e, { ...t, sc: { ...t.sc, params: { ...t.sc.params, [q.key]: Number(t.sc.params[q.key]) + 1 } } }, `${what} ${q.key}+1`] as [Entry, TestCard, string]] : [];
    });
    expect(entries.length).toBeGreaterThan(30);
    expect(cards.length + moved.length).toBeGreaterThan(300);
    expect(mismatches(cards)).toEqual([]);
    expect(mismatches(moved)).toEqual([]);
  });

  it('the check holds what it claims: it finds the cards of commit 1840c73b4, which showed 250 while the run filled 59', () => {
    on(firstTry);
    const bad = mismatches(cardsAt(flowEntries(SC.entries)));
    on(backtestCatalog);
    expect(new Set(bad.filter(x => /baseline: shown 250, run (59|40)$/.test(x)).map(x => x.split(' ')[0])).size).toBeGreaterThanOrEqual(4);
  });

  it('the Backtest\'s own numbers are where the Screener caps one; an older worker keeps the Screener\'s catalog', () => {
    const at = (cat: CatalogResponse) => new Map(cat.metrics.filter(m => m.flow).map(m => [m.id, Object.fromEntries(m.flow!.params.map(p => [p.key, p.default]))]));
    const was = at(raw), now = at(withBacktestDefaults(raw, backtestCatalog.flow_indicators)), moved: string[] = [];
    for (const [id, d] of now) for (const [k, v] of Object.entries(d)) if (JSON.stringify(v) !== JSON.stringify(was.get(id)![k])) {
      moved.push(k);
      expect([id, k, typeof v, (v as number) > (was.get(id)![k] as number)]).toEqual([id, k, 'number', true]);   // only up
    }
    expect(moved.length).toBeGreaterThan(20);
    expect([...new Set(moved)].sort()).toEqual(expect.arrayContaining(['baseline', 'ref_sd_len']));
    expect(withBacktestDefaults(raw, older.flow_indicators)).toBe(raw);
  });

  it('a request made before computes and hashes as it did, unless the card now shows another number (listed)', async () => {
    // the wire of every card the window offers on the page as it was (before wave 3) and as it is
    const wires = (cat: Catalog) => {
      on(cat);
      return new Map(cardsAt(flowEntries(SC.entries)).map(([e, t, what]) => [`${e.key} ${what}`, { w: testWire(t), shown: shownNumbers(e, t) }]));
    };
    const before = wires(older), now = wires(backtestCatalog), changed: string[] = [], unexplained: string[] = [];
    let same = 0;
    // every card of before is still offered; the new ones are the conditions the Screener's window held back (UD311)
    const added = [...now.keys()].filter(k => !before.has(k));
    expect([...before.keys()].filter(k => !now.has(k))).toEqual([]);
    for (const [k, b] of now) {
      const a = before.get(k);
      if (!a) continue;
      if (JSON.stringify(a.w) === JSON.stringify(b.w)) { same++; continue }
      const diff = Object.keys({ ...a.shown, ...b.shown }).filter(f => a.shown[f] !== b.shown[f]);
      changed.push(`${k}: ${diff.map(f => `${f} ${a.shown[f]} -> ${b.shown[f]}`).join(', ')}`);
      if (!diff.length) unexplained.push(k);
      // the same trial only when the same numbers: a changed card is another variant
      const q = (c: Condition) => canonicalRequest(request(c));
      // (a card not ready to send, "Between" without its second value, is not hashed: the page sends no such card)
      if (JSON.stringify([a.w, b.w], (_k, v) => typeof v === 'number' && !Number.isFinite(v) ? 'x' : v).includes('"x"')) continue;
      expect([k, await variantHash(q(a.w))]).not.toEqual([k, await variantHash(q(b.w))]);
    }
    console.log(`flow wires: ${same} the same, ${changed.length} changed (the number shown changed), ${added.length} newly offered:\n  ${changed.join('\n  ')}\n  new: ${added.join('; ')}`);
    expect(unexplained).toEqual([]);
    expect(same).toBeGreaterThan(100);
    for (const k of [...before.keys()].slice(0, 5)) if (JSON.stringify(before.get(k)!.w) === JSON.stringify(now.get(k)!.w)) {
      const c = now.get(k)!.w;
      expect([k, await variantHash(canonicalRequest(request(c))), await lineageKey(canonicalRequest(request(c)))])
        .toEqual([k, await variantHash(canonicalRequest(request(before.get(k)!.w))), await lineageKey(canonicalRequest(request(before.get(k)!.w)))]);
    }
  });

  it('a Reference line condition states its line\'s numbers, the Backtest\'s (UD306: the SD look-back opens at 120); every line is offered', () => {
    on(older);
    const was = flowEntries(SC.entries).flatMap(e => e.opts.filter(o => o.pin && optOff(e, o)).map(o => `${e.key} ${o.key}`));
    on(backtestCatalog);
    let n = 0;
    for (const e of flowEntries(SC.entries)) for (const o of e.opts.filter(x => x.pin)) {
      expect([e.key, o.key, optOff(e, o) ?? null]).toEqual([e.key, o.key, null]);
      const t = mkTest(e, 'r1', o.key), m = flowRefs((testWire(t) as unknown as Obj).test)[0];
      for (const p of shownParams(e, t.sc.params).filter(p => p.when)) { expect([e.key, o.key, p.key, m.params[p.key]]).toEqual([e.key, o.key, p.key, t.sc.params[p.key]]); n++ }
      if (t.sc.params.ref === 'sd') expect([e.key, t.sc.params.ref_sd_len]).toEqual([e.key, FLOW_BY_ID[e.key].params.find(p => p.key === 'ref_sd_len')!.default]);
    }
    expect(was.length).toBeGreaterThan(0);
    expect(n).toBeGreaterThan(50);
  });

  it('UD311: no Flow card is refused or opened smaller for the Screener\'s 60 sessions; the Screener\'s catalog still is', () => {
    const probe = (cat: Catalog) => {
      on(cat);
      const out = { within: [] as string[], short: [] as string[] };
      for (const e of flowEntries(SC.entries)) {
        for (const o of e.opts.filter(x => x.within && !optOff(e, x))) {
          const t = mkTest(e, 'w1', o.key);
          if (cardErrors(e, { ...t.sc, within: 61 }).within) out.within.push(`${e.key} ${o.key}`);
        }
        const op = e.ops ? mkTest(e, 'o1').sc.op : undefined;
        for (const [k, v] of Object.entries(op?.margs ?? {})) {
          const d = e.ops!.measures.find(m => m.fn === op!.measure)?.args.find(a => a.key === k)?.default;
          if (typeof d === 'number' && typeof v === 'number' && v < d) out.short.push(`${e.key} ${op!.measure}.${k} ${v} < ${d}`);
        }
      }
      return out;
    };
    const was = probe(older), now = probe(backtestCatalog);
    expect(was.within.length).toBeGreaterThan(0);          // the Screener's window refused a "Within" of 61
    expect(was.short.length).toBeGreaterThan(0);           // and opened an operator within half of what it leaves (29)
    expect(now).toEqual({ within: [], short: [] });
  });

  it('the Backtest catalog answering after the Screener\'s gives the entries its numbers', () => {
    setEnv({} as never, PROVISIONAL);
    setScreenerCatalog(raw);
    const e0 = flowEntries(SC.entries).length;                      // before it: no Flow row can be added (refusalOf)
    setEnv({} as never, backtestCatalog);
    backtestCatalogArrived();
    expect(e0).toBe(0);
    const e = SC.entries.find(x => x.flow && x.params.some(p => p.filled !== undefined && p.default !== p.filled) && !refusalOf(x))!;
    expect(mismatches([[e, mkTest(e, 'l1'), 'late']])).toEqual([]);
    expect(e.flow!.sessions).toBe(Number.POSITIVE_INFINITY);
  });
});

/** the numbers and choices a card shows (its fields, its within, its operator) */
function shownNumbers(e: Entry, t: TestCard): Record<string, unknown> {
  const s: Record<string, unknown> = Object.fromEntries(shownParams(e, t.sc.params).map(p => [p.key, t.sc.params[p.key]]));
  if (e.opts.find(o => o.key === t.sc.opt)?.within) s.within = t.sc.within;
  if (t.sc.op) { s['op.n'] = t.sc.op.n; for (const [k, v] of Object.entries(t.sc.op.margs ?? {})) s[`op.${k}`] = v }
  return s;
}
function request(c: Condition): BacktestRequest {
  return { schema_version: 1, mode: 'single', single: { ticker: 'BBCA', benchmark: 'buy_and_hold' },
    period: { from: '2024-01-02', to: '2026-10-23', oos_fraction: 0.3 }, entry: { logic: 'all', at_least: 1, window_bars: 1, conditions: [c] },
    exit: { atr_length: 14, stop: { mode: 'pct', pct: 0.07 }, take_profit: { mode: 'pct', pct: 0.15 }, trailing: { mode: 'none' }, max_hold_bars: 20, signals: { logic: 'any', conditions: [] } },
    sizing: { capital_idr: 100e6, allocation_fraction: 1 }, costs: { buy_fee: 0.0015, sell_fee: 0.0025, slippage: 0.0005, skip_ara_open_gap: true, ara_gap_fraction: 0.2 },
    robustness: { monte_carlo_runs: 1000, seed: 7, sensitivity: false } } as unknown as BacktestRequest;
}
