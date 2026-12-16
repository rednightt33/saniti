/* UD306, UD308 (the user 2026-12-16: "306 307 308 setuju"; ERRORS M796, EXEC-FL-SD-REF): the catalog's
   flow_indicators[].defaults are the numbers a run computes for each Flow parameter a request leaves out, over the whole
   history this worker reads, so the page can open a condition at them (apps/edge-bff/backtest/src/grammar.ts
   withBacktestDefaults; its side: apps/edge-bff/backtest/tests/flow-defaults.test.ts). Through the run's own path
   (grammar.ts seriesOfRef on a ticker's whole broker history, synthetic market, no database), for every Flow indicator
   with defaults, each output and each Reference line choice: the series with the numbers left out equals the series with
   the catalog's numbers stated. Where the Screener's catalog caps a number to the 60 sessions it holds (K1), the series
   with the Screener's number stated is another one somewhere: the number the page showed before (M796) was not the
   number the run computed. Derived from the catalog and the registry, never a list of ids. */
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { Calc } from '../../edge-bff/backtest/src/core/conditions.ts';
import { ValidationError } from '../../edge-bff/backtest/src/core/registry.ts';
import { FLOW_BY_ID, catalogParams } from '../../edge-bff/screener/src/core/flowmetrics.ts';
import { brokerColumns, market } from './lookahead/fixture.ts';
import type { Row } from './lookahead/fixture.ts';
import { flowIndicators } from '../src/catalog.ts';
import { installBacktestGrammar, seriesOfRef } from '../src/grammar.ts';

installBacktestGrammar();
const M = market(), A = M.stocks[0];
const CLS = { AA: 'Institutional-heavy', BK: 'Retail-heavy', SQ: 'Institutional-heavy', YP: 'Retail-heavy', XL: 'Mixed' };
/** the fixture's rows with its sessions without broker data filled by the session before (the gate's fixture leaves one in
    29 empty, and a look-back of 120 sessions restarts at each: the SD band would have no value to compare) */
function filled(rows: readonly Row[], dates: readonly string[]): Row[] {
  const by = new Map<string, Row[]>();
  for (const r of rows) by.set(r.d, [...(by.get(r.d) ?? []), r]);
  let last: Row[] = [];
  return dates.flatMap(d => { const day = by.get(d); if (day) last = day; return day ?? last.map(r => ({ ...r, d })) });
}
const calc = new Calc(A.bars as never, undefined, { ticker: A.ticker, dates: A.dates, index: { dates: M.ihsg.dates, bars: M.ihsg.bars as never },
  broker: { columns: brokerColumns(filled(M.rows[A.ticker], A.dates)), classification: CLS } });
/** the Screener's window (K1: the broker sessions its catalog caps a number to) */
const SCREENER_SESSIONS = 60;

/** a series as the run reads it, or null where the Screener's validation refuses the setup */
function series(id: string, output: string, params: Record<string, unknown>): (number | null)[] | null {
  try { return Array.from(seriesOfRef(calc, { kind: 'flow', metric: id, output, params }, 'f'), x => x ?? null) }
  catch (e) { if (e instanceof ValidationError) return null; throw e }
}
const sameSeries = (a: (number | null)[], b: (number | null)[]) => a.length === b.length && a.every((x, i) => Object.is(x, b[i]));

test('a Flow parameter left out is run at the catalog\'s number (the number the page shows), not at the Screener\'s', () => {
  const withDefaults = flowIndicators(true).filter(f => f.defaults);
  assert.ok(withDefaults.length > 30, `${withDefaults.length} indicators with defaults`);
  let compared = 0, capped = 0, differs = 0, empty = 0;
  const bad: string[] = [];
  for (const f of withDefaults) {
    const e = FLOW_BY_ID[f.id], d = f.defaults!, line = e.params.find(p => p.key === 'ref' && p.condition);
    // each Reference line choice: its numbers (the parameters shown with it) left out, or stated at the catalog's
    const choices: (string | undefined)[] = [undefined, ...(line?.options ?? []).map(o => String(Array.isArray(o) ? o[0] : o)).filter(v => v !== String(line?.default))];
    for (const v of choices) {
      const own = e.params.filter(p => p.condition && (v === undefined ? !p.when : p.when?.ref?.includes(v) || !p.when)).map(p => p.key).filter(k => k !== 'ref' && k in d);
      const left = v === undefined ? {} : { ref: v };
      const stated = { ...left, ...Object.fromEntries(own.map(k => [k, d[k]])) };
      // the Screener's numbers where its window caps one (the page before UD306/UD308 showed these)
      const win = catalogParams(e, SCREENER_SESSIONS), cappedKeys = own.filter(k => JSON.stringify(win[k]) !== JSON.stringify(d[k]));
      for (const o of e.outputs.filter(x => v === undefined ? !x.ref : x.ref).map(x => x.key)) {
        const a = series(f.id, o, left), b = series(f.id, o, stated);
        if (a === null || b === null) { if ((a === null) !== (b === null)) bad.push(`${f.id}.${o} ${v ?? '-'}: refused one way only`); continue }
        if (!a.some(x => x !== null)) { empty++; continue }       // no value on the fixture: nothing to compare
        compared++;
        if (!sameSeries(a, b)) bad.push(`${f.id}.${o} ${v ?? '-'}: left out differs from ${JSON.stringify(stated)}`);
        if (cappedKeys.length) {
          capped++;
          const c = series(f.id, o, { ...stated, ...Object.fromEntries(cappedKeys.map(k => [k, win[k]])) });
          if (c && !sameSeries(a, c)) differs++;
        }
      }
    }
  }
  assert.deepEqual(bad, []);
  assert.ok(compared > 200 && empty < compared / 10, `${compared} series compared, ${empty} without a value`);
  // the check sees the defect: at the Screener's capped numbers the run computes another series (M796: 59 shown, 250 run)
  assert.ok(capped > 50 && differs > 0.9 * capped, `${capped} series with a capped number, ${differs} differ at the Screener's`);
  console.log(`flow defaults: ${compared} series equal left out and stated at the catalog's numbers (${empty} without a value); ${differs} of ${capped} differ at the Screener's capped numbers`);
});
