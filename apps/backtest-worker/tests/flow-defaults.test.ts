/* UD306, UD308, UD310, UD311 (the user 2026-12-16: "306 307 308 setuju", "Ok setuju"; ERRORS M796, EXEC-FL-SD-REF): the
   catalog's flow_indicators[].defaults are the numbers a Backtest card opens at (the registry's, whole history) and
   `filled` the numbers a run takes for a parameter the request leaves out where the Screener's window lowers it. Through
   the run's own path: the worker fills a left-out number as its validation does (grammar.ts checkTest: the core's design
   window) and binds the filled request on the ticker's whole broker history (grammarEvaluator signal), so:
   - a request that leaves such a number out runs at `filled` (FL08's baseline at 59, not at 250: a request saved before
     computes as it did; the premise of M796, "the run computes 250", was measured on another path, seriesOfRef with the
     raw parameters, which no run takes);
   - a card at the Backtest's numbers, sent as the page sends it (a `filled` number stated where it differs, a Reference
     line's numbers with their line), runs the series of every number it shows;
   - UD310: the hash form (canonical.ts) names the numbers the run computes: two requests with one hash form run one
     series, and the card at 250 and a request at 59 are two trials.
   Synthetic market (tests/lookahead/fixture.ts; its broker and trade flow gaps filled so a 120-session band has values), no database.
   Derived from the catalog and the registry, never a list of ids. The page's side: apps/edge-bff/backtest/tests/
   flow-defaults.test.ts. */
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { Calc } from '../../edge-bff/backtest/src/core/conditions.ts';
import { canonicalJson } from '../../edge-bff/backtest/src/core/hash.ts';
import { ValidationError } from '../../edge-bff/backtest/src/core/registry.ts';
import { FLOW_BY_ID } from '../../edge-bff/screener/src/core/flowmetrics.ts';
import { brokerColumns, market, tradeRows } from './lookahead/fixture.ts';
import type { Row, TradeRow } from './lookahead/fixture.ts';
import { canonicalCondition } from '../src/canonical.ts';
import { flowIndicators } from '../src/catalog.ts';
import { checkTest, grammarEvaluator, installBacktestGrammar, seriesOfRef } from '../src/grammar.ts';

installBacktestGrammar();
const M = market(), A = M.stocks[0];
const CLS = { AA: 'Institutional-heavy', BK: 'Retail-heavy', SQ: 'Institutional-heavy', YP: 'Retail-heavy', XL: 'Mixed' };
/** the fixture's rows with its sessions without broker data filled by the session before (the gate's fixture leaves one in
    29 empty, and a look-back of 120 sessions restarts at each: the SD band would have no value to compare) */
function filledRows(rows: readonly Row[], dates: readonly string[]): Row[] {
  const by = new Map<string, Row[]>();
  for (const r of rows) by.set(r.d, [...(by.get(r.d) ?? []), r]);
  let last: Row[] = [];
  return dates.flatMap(d => { const day = by.get(d); if (day) last = day; return day ?? last.map(r => ({ ...r, d })) });
}
/** the same for the trade flow, whose fixture has the holes of the published data (a later start, a session without a row, a
    side without a count): each takes the session before it */
function filledTrade(rows: readonly TradeRow[], dates: readonly string[]) {
  const by = new Map(rows.map(r => [r.d, r]));
  let last: TradeRow | null = null;
  return dates.flatMap(d => { const r = by.get(d) ?? last; if (!r) return []; const bf: number = r.bf ?? last?.bf ?? 1, sf: number = r.sf ?? last?.sf ?? 1; last = { ...r, d, bf, sf }; return [{ ...r, d, bf, sf }] });
}
const calc = new Calc(A.bars as never, undefined, { ticker: A.ticker, dates: A.dates, index: { dates: M.ihsg.dates, bars: M.ihsg.bars as never },
  broker: { columns: brokerColumns(filledRows(M.rows[A.ticker], A.dates)), classification: CLS,
    // EXEC-TRADE-FLOW-IND: and the stock's trade flow, so the cards of FL58-FL62 have their numbers to run
    trade: (rows => { const f = (k: 'bv' | 'sv' | 'bl' | 'sl' | 'bf' | 'sf') => Float64Array.from(rows, r => r[k]); return { dates: rows.map(r => r.d), bv: f('bv'), sv: f('sv'), bl: f('bl'), sl: f('sl'), bf: f('bf'), sf: f('sf') } })(filledTrade(tradeRows(A, 41), A.dates)) } });

type P = Record<string, unknown>;
const cond = (id: string, output: string, params: P) => ({ id: 'c1', kind: 'test', enabled: true,
  test: { kind: 'value', metric: { kind: 'flow', metric: id, output, ...(Object.keys(params).length ? { params } : {}) }, op: 'gt', value: 0 } });
/** a Flow series as a run computes it: the condition filled by the validation (checkTest), then bound on the whole
    history (seriesOfRef on the filled reference, as grammarEvaluator signal binds the filled test); null where refused */
function run(id: string, output: string, params: P): (number | null)[] | null {
  try { const t = checkTest(cond(id, output, params), 'f') as unknown as { metric: P }; return Array.from(seriesOfRef(calc, t.metric, 'f'), x => x ?? null) }
  catch (e) { if (e instanceof ValidationError) return null; throw e }
}
/** the hash form's parameters of the same condition (canonical.ts, what the variant hash and the lineage key read) */
function hashParams(id: string, output: string, params: P): P | null {
  try { return (canonicalCondition(cond(id, output, params) as never, null, 'f') as unknown as { test: { metric: { params: P } } }).test.metric.params }
  catch (e) { if (e instanceof ValidationError) return null; throw e }
}
const same = (a: (number | null)[], b: (number | null)[]) => a.length === b.length && a.every((x, i) => Object.is(x, b[i]));

/** every clean Flow indicator with its Reference line choices: [id, output, the choice's params as the page sends them at
    the Backtest's numbers, every number stated, the left-out request at that choice] */
function cases() {
  const out: { id: string; output: string; page: P; all: P; left: P; capped: string[] }[] = [];
  for (const f of flowIndicators(true, true).filter(x => x.defaults)) {
    const e = FLOW_BY_ID[f.id], d = f.defaults!, filled = f.filled ?? {}, line = e.params.find(p => p.key === 'ref' && p.condition);
    const choices: (string | undefined)[] = [undefined, ...(line?.options ?? []).map(o => String(Array.isArray(o) ? o[0] : o)).filter(v => v !== String(line?.default))];
    for (const v of choices) {
      const left: P = v === undefined ? {} : { ref: v };
      const shown = e.params.filter(p => p.condition && p.key !== 'ref' && p.key in d && (v === undefined ? !p.when : !p.when || p.when.ref?.includes(v))).map(p => p.key);
      // as the page sends it (forms.ts flowRef): a `filled` number stated where it differs, a line's numbers with their line
      const page: P = { ...left, ...Object.fromEntries(shown.filter(k => (k in filled && canonicalJson(filled[k]) !== canonicalJson(d[k])) || e.params.find(p => p.key === k)?.when).map(k => [k, d[k]])) };
      const all: P = { ...left, ...Object.fromEntries(shown.map(k => [k, d[k]])) };
      const capped = shown.filter(k => k in filled && canonicalJson(filled[k]) !== canonicalJson(d[k]));
      for (const o of e.outputs.filter(x => v === undefined ? !x.ref : x.ref).map(x => x.key)) out.push({ id: f.id, output: o, page, all, left, capped });
    }
  }
  return out;
}

test('a run fills a left-out number at the Screener\'s window (`filled`), as before: a request saved before computes as it did', () => {
  let n = 0, empty = 0;
  const bad: string[] = [];
  for (const f of flowIndicators(true).filter(x => x.filled && Object.keys(x.filled).length)) for (const o of FLOW_BY_ID[f.id].outputs.filter(x => !x.ref)) {
    const a = run(f.id, o.key, {}), b = run(f.id, o.key, { ...f.filled });
    if (!a || !b) { if (!a !== !b) bad.push(`${f.id}.${o.key}: refused one way only`); continue }
    if (!a.some(x => x !== null)) { empty++; continue }
    n++;
    if (!same(a, b)) bad.push(`${f.id}.${o.key}: left out differs from ${JSON.stringify(f.filled)} stated`);
  }
  assert.deepEqual(bad, []);
  assert.ok(n >= 8, `${n} series compared (${empty} without a value)`);
});

test('a card at the Backtest\'s numbers, as the page sends it, runs every number it shows; leaving them out ran the Screener\'s', () => {
  let n = 0, empty = 0, differs = 0, capped = 0;
  const bad: string[] = [];
  for (const c of cases()) {
    const a = run(c.id, c.output, c.page), b = run(c.id, c.output, c.all);
    if (!a || !b) { if (!a !== !b) bad.push(`${c.id}.${c.output}: refused one way only`); continue }
    if (!a.some(x => x !== null)) { empty++; continue }
    n++;
    if (!same(a, b)) bad.push(`${c.id}.${c.output} ${JSON.stringify(c.page)}: differs from every number stated`);
    if (c.capped.length) { capped++; const l = run(c.id, c.output, c.left); if (l && !same(a, l)) differs++ }
  }
  assert.deepEqual(bad, []);
  assert.ok(n > 200 && empty < n / 10, `${n} series compared, ${empty} without a value`);
  // the baselines the window lowers: the card's 250 is another series than the left-out 59 (M796 had it the other way)
  assert.ok(capped >= 4 && differs === capped, `${differs} of ${capped} capped series differ from the left-out request`);
  // and through the signal itself (grammarEvaluator, as the engine calls it): left out = the filled number
  const f = flowIndicators(true).find(x => x.filled && Object.entries(x.filled).some(([k, v]) => canonicalJson(v) !== canonicalJson(x.defaults![k])))!;
  const [k] = Object.keys(f.filled!), out = FLOW_BY_ID[f.id].default_output, ev = grammarEvaluator();
  const sig = (p: P) => Array.from(ev.signal(calc, cond(f.id, out, p) as never, 'entry.conditions[0]'));
  assert.ok(same(sig({}), sig({ [k]: f.filled![k] })), `${f.id}: the signal left out is not the one at ${k} ${f.filled![k]}`);
  assert.ok(!same(sig({}), sig({ [k]: f.defaults![k] })), `${f.id}: the signal left out is the one at ${k} ${f.defaults![k]}`);
});

test('UD310: the hash form names the numbers the run computes; the card at 250 and a request at 59 are two trials', () => {
  let n = 0, twoTrials = 0;
  const bad: string[] = [];
  for (const c of cases()) for (const req of [c.left, c.page]) {
    const h = hashParams(c.id, c.output, req), a = run(c.id, c.output, req), b = h && run(c.id, c.output, h);
    if (!a || !b || !h) { if (!a !== !h) bad.push(`${c.id}.${c.output}: hashed and run one way only`); continue }
    n++;
    if (!same(a, b)) bad.push(`${c.id}.${c.output} ${JSON.stringify(req)}: hash form ${JSON.stringify(h)} runs another series`);
    if (req === c.page && c.capped.length && canonicalJson(hashParams(c.id, c.output, c.left)) !== canonicalJson(h)) twoTrials++;
  }
  assert.deepEqual(bad, []);
  assert.ok(n > 400, `${n} requests`);
  assert.ok(twoTrials >= 4, `${twoTrials} capped cards hash apart from the left-out request`);
});
