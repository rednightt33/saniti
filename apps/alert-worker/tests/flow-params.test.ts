/* The check of 2026-12-23 (agents_20261223-refine-r1, area 5 F1, F8): the settings of a Flow indicator that an alert takes, as the
   Terminal's dialog reads them (`flow_params` of shared/alert-output-kinds.json), are the worker's own: asked of its check,
   one unknown setting at a time, whose refusal names the ones it takes. The dialog sent every setting of the chart, those that
   only draw included (Plot, a reference line's colour, Deviation bands), and the worker refused the alert.
   A changed Flow setting: ALERT_WRITE_FLOW_PARAMS=1 npm test (tests/flow-params.test.ts) writes the list. */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, writeFileSync } from 'node:fs';
import { AlertError, checkConditions } from '../src/conditions.ts';
import { alertParams } from '../../edge-bff/terminal/src/app/alertModel.ts';

const FILE = new URL('../../edge-bff/shared/alert-output-kinds.json', import.meta.url);
const KINDS = JSON.parse(readFileSync(FILE, 'utf8')) as { flows: Record<string, Record<string, string>>; flow_params?: Record<string, string[]> };
const REG = JSON.parse(readFileSync(new URL('../../edge-bff/terminal/src/data/flowRegistry.json', import.meta.url), 'utf8')) as { indicators: { id: string; params: { key: string; default?: unknown }[] }[] };
const cond = (id: string, output: string, params: Record<string, unknown>) => {
  const lhs = { kind: 'flow', metric: id, output, params };
  return [{ kind: 'test', test: KINDS.flows[id][output] === 'value' ? { kind: 'event', within: 1, signal: { lhs, op: 'crosses', rhs: { value: 1 } } } : { kind: 'value', metric: lhs, op: 'gt', value: 0.5 } }];
};
const readable = (id: string) => Object.entries(KINDS.flows[id]).filter(([, k]) => k !== 'none').map(([k]) => k);
/** the settings the worker's refusal of an unknown one names */
function taken(id: string): string[] {
  try { checkConditions(cond(id, readable(id)[0], { not_a_setting: 1 })) } catch (e) {
    // the Screener's rule lists them; the point-in-time version's (FL18-FL20, FL23, FL44, FL45) says them in its words
    const a = (e as AlertError).details?.allowed as string[] | undefined ?? /; use only ([\w, ]+)\./.exec((e as Error).message)?.[1].split(', ');
    assert.ok(a?.length, `${id}: the refusal of an unknown setting names no allowed ones: ${(e as Error).message}`);
    return a!;
  }
  throw new Error(`${id}: an unknown setting was taken`);
}

test('flow_params holds the settings the worker takes, for every Flow indicator an alert reads', () => {
  const now = Object.fromEntries(Object.keys(KINDS.flows).filter(id => readable(id).length).map(id => [id, taken(id)]));
  if (process.env.ALERT_WRITE_FLOW_PARAMS) writeFileSync(FILE, readFileSync(FILE, 'utf8').replace(/,\s*"flow_params": \{[\s\S]*?\n \}|(?=\n\}\s*$)/, () => `,\n "flow_params": {\n${Object.entries(now).map(([k, v]) => `  "${k}": ${JSON.stringify(v)}`).join(',\n')}\n }`));
  else assert.deepEqual(KINDS.flow_params, now, 'run ALERT_WRITE_FLOW_PARAMS=1 on this test');
});

test('an alert on any Flow indicator as the chart holds it is taken: its default settings with the drawing ones', () => {
  for (const r of REG.indicators.filter(r => KINDS.flows[r.id] && readable(r.id).length)) {
    const chart = { ...Object.fromEntries(r.params.map(p => [p.key, p.default])), bands: true, band_length: 20, band_sd: 2 } as Record<string, unknown>;
    // a line anchored at the first candle in view has no date of its own: the alert asks for one (the dialog shows the refusal)
    for (const k of ['anchor', 'start']) if (k in chart) chart[k] = '2024-06-03';
    if ('brokers' in chart && !(Array.isArray(chart.brokers) && chart.brokers.length)) chart.brokers = ['YP'];
    for (const p of ['num_', 'den_']) if (Array.isArray(chart[`${p}brokers`]) && !(chart[`${p}brokers`] as string[]).length) chart[`${p}brokers`] = ['YP'];
    const sent = alertParams(r.id, chart);
    for (const k of ['bands', 'band_length', 'plot', 'ref_color', 'bar_color', 'style', 'total']) assert.ok(!(k in sent) , `${r.id} sends ${k}`);
    let n = 0;
    for (const out of readable(r.id)) {
      try { checkConditions(cond(r.id, out, sent)); n++ } catch (e) {
        // an output the chart does not draw at these settings (the sell side while it shows the buy side): the dialog offers it not
        assert.match((e as Error).message, /gives no .+ at these parameters/, `${r.id}.${out}`);
      }
    }
    assert.ok(n > 0, `${r.id}: no output taken`);
  }
});
