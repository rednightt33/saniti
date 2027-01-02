/* The catalog is the registries': a new indicator is in the sheet by itself, and one whose outputs nobody said how to read fails here. */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import IND from '../../edge-bff/terminal/src/data/indRegistry.json' with { type: 'json' };
import DERIV from '../../edge-bff/terminal/src/app/lab/deriv/registry.json' with { type: 'json' };
import { Rows } from '../../edge-bff/terminal/src/data/derivativeRows.ts';
import { TF_S } from '../src/bars.ts';
import { itemOf, ITEMS, LEFT_OUT, paramsFor, said } from '../src/catalog.ts';
import { MEANS } from '../src/means.ts';
import { compute, yearBarsOf } from '../src/compute.ts';
import { contractOf, fold, walk } from './fakes.ts';

const deriv: any[] = (DERIV as any).indicators ?? DERIV;
test('every indicator of both registries is in the catalog, once, but the families left out on purpose', () => {
  const out = (IND as any[]).filter(r => LEFT_OUT.has(r.cat)).map(r => r.key); assert.deepEqual(out, ['chart_patterns'], 'the user took the pattern scan out, and nothing else'); assert.equal(itemOf('chart_patterns'), undefined);
  assert.deepEqual(ITEMS.map(x => x.key), [...(IND as any[]).filter(r => !out.includes(r.key)), ...deriv].map(r => r.key)); assert.equal(new Set(ITEMS.map(x => x.id)).size, ITEMS.length);
});
test('every output of a contract\'s indicator is described or left out on purpose', () => {
  const unsaid = deriv.flatMap(r => r.outs.filter((o: any) => !['dv_entry', 'dv_bubbles', 'dv_inventory', 'dv_inventory_price', 'dv_exhaustion', 'dv_breakout', 'dv_liq_levels'].includes(r.key) && said(r.key, o.k) === undefined).map((o: any) => `${r.key}.${o.k}`));
  assert.deepEqual(unsaid, [], 'say in src/catalog.ts CONTRACT how to read them');
});
test('every indicator of a contract says what it measures, what high and low mean, and what it is counted from', () => {
  for (const r of deriv) { const m = itemOf(r.key)!.means; assert.ok(m && [m.what, m.high, m.low].every(s => s.length > 5) && m.data.length, `${r.key}: say it in src/means.ts`) } assert.deepEqual(Object.keys(MEANS).filter(k => !itemOf(k)), []);
});
const five = walk(7, 80 * 288), rows = new Rows(3600); rows.addLive(contractOf(five, 8), { t: [five.t[0]], rate: [.0001] });
const bars = fold(five, '1h'), whole = compute({ tf: '1h', bars, contract: { ...rows.on(bars.t, false), step: 3600, lsBefore: [] } as any, frames: { '4h': fold(five, '4h'), '1D': fold(five, '1D') }, yearBars: yearBarsOf(3600) });
test('every formula answers, and every output has the values its kind promises', () => {
  assert.deepEqual(whole.failed, []); const wrong: string[] = [], missing: string[] = [];
  for (const x of ITEMS) for (const o of x.outs) {
    if (x.dailyOnly) continue; const v = whole.values.get(x.key)?.[o.k]; if (!v) { missing.push(`${x.key}.${o.k}`); continue }
    const seen = new Set(v.filter((y): y is number => y !== null && y !== undefined));
    if (o.kind === 'flag' && [...seen].some(y => y !== 0 && y !== 1)) wrong.push(`${x.key}.${o.k} is a flag and says ${[...seen].slice(0, 4)}`);
    if (o.kind === 'state' && [...seen].some(y => !Number.isInteger(y))) wrong.push(`${x.key}.${o.k} is a state and says ${[...seen].slice(0, 4)}: a measured number belongs in FIGURES`);
    if (o.kind === 'line' && [...seen].some(y => y <= 0)) wrong.push(`${x.key}.${o.k} is a price level and says ${[...seen].find(y => y <= 0)}`);
  }
  assert.deepEqual(wrong, []); assert.deepEqual(missing, []);
});
test('the defaults that follow the candles are the Terminal\'s', () => {
  const at = (key: string, tf: string, k: string) => paramsFor(itemOf(key)!, tf, yearBarsOf(TF_S[tf]))[k];
  assert.deepEqual(['5m', '15m', '1h', '4h', '1D'].map(tf => at('vwap', tf, 'anchor')), ['Session', 'Session', 'Session', 'Week', 'Month']);
  assert.equal(at('hist_vol', '1h', 'annualization_periods'), 8760); assert.equal(at('hist_vol', '1D', 'annualization_periods'), 365); assert.equal(at('rsi', '1h', 'length'), 14);
});
test('each indicator has figures of its own, and what is drawn beside them is told apart', () => {
  // by the registry's order and its word for an output: nothing is listed by hand (2026-12-28: a band crept to its highest of 30 days and was told as unusual on 60 % of the candles)
  const own = (key: string) => itemOf(key)!.outs.filter(o => !o.aside && !['state', 'flag'].includes(o.kind)).map(o => o.k);
  for (const x of ITEMS) { const m = x.outs.filter(o => !['state', 'flag'].includes(o.kind)); if (m.length) assert.ok(own(x.key).length, x.key); if (x.source === 'price') assert.ok(own(x.key).length <= 1, x.key); else assert.deepEqual(own(x.key), m.map(o => o.k)) }
  assert.deepEqual(['alpha_extract', 'alpha_volatile', 'alpha_block_money', 'alpha_smi_mtf', 'bollinger', 'keltner', 'macd', 'vwap'].map(k => own(k)[0]), ['bdo', 'distance', 'fa', 'smi1', 'basis', 'basis', 'macd', 'vwap']);
});
test('Open Interest Flow is read by who was aggressive, as it is described here, whatever the Terminal opens with', () => {
  assert.equal(ITEMS.find(x => x.key === 'dv_oi_flow')!.params.by, 'Aggressive side');
});
test('the settings that follow the timeframe are named, and no output is known only later without saying so', () => {
  assert.deepEqual(ITEMS.filter(x => x.follows.length).map(x => [x.key, ...x.follows]).sort(), [['hist_vol', 'annualization_periods'], ['vwap', 'anchor']]);
  assert.deepEqual(ITEMS.flatMap(x => x.outs.filter(o => o.late).map(o => `${x.key}.${o.k}`)), ['dv_ls_top.top']);
});
