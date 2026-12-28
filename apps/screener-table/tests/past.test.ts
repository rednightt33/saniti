/* A figure against the stock's own past (src/past.ts, UD948): the Terminal's Reference line itself for any number of deviations and any percentile, what can be asked of it, and the four groups of brokers. On an invented market. */
import assert from 'node:assert/strict';
import fs from 'node:fs'; import os from 'node:os'; import path from 'node:path';
import { after, before, test } from 'node:test';
import '@edge-lab';
import { percentileOfLast, refRead } from '../../edge-bff/terminal/src/calc/flow.ts';
import { setLogSink } from '../../screener-worker/src/log.ts';
import { buildTable, readCatalog, readPast, readSeries } from '../src/build.ts';
import { loadConfig } from '../src/config.ts';
import { PAST_WHEN, pastKey, seriesKey } from '../src/keys.ts';
import { PAST_DAYS, lined, pastInto } from '../src/past.ts'; import { placeOf } from '../src/place.ts';
import { Publication, type Docs } from '../src/publication.ts';
import { Refused, Screener } from '../src/screen.ts';
import { Table } from '../src/table.ts';
import { tellWords } from '../src/words.ts';
import { market } from './market.ts';
import { envFor, startTerminal } from './terminal.ts';

setLogSink(() => {}); const cat = readCatalog() as any, by = new Map<string, any>(cat.indicators.map((i: any) => [i.id, i])), M = market({ brokerDays: 170, tradeDays: 160 }), dir = fs.mkdtempSync(path.join(os.tmpdir(), 'screener-past-')); let S: Screener, term: Awaited<ReturnType<typeof startTerminal>>;
before(async () => { term = await startTerminal(M.files); const pub = new Publication(loadConfig(envFor(term.url, dir)), readSeries().series), docs = await pub.read(await pub.state(), null) as Docs, b = await buildTable(docs, { dir, threads: 2 }); S = new Screener(new Table(b.file), cat) });
after(async () => { S?.table.close(); await term?.close(); fs.rmSync(dir, { recursive: true, force: true }) });
const rnd = (() => { let s = 7; return () => { s = (s * 1103515245 + 12345) % 2147483648; return s / 2147483648 } })();

test('every indicator the Terminal draws a reference line for has the three comparisons, or stands in the list of those left out with its reason', () => {
  const has = (id: string) => by.get(id).f.some((f: any) => f.past), ids = cat.indicators.filter((i: any) => !i.from && lined(i.id)).map((i: any) => i.id) as string[]; assert.equal(ids.length, 31);
  for (const id of ids) assert.ok(has(id) !== id in cat.past.out, `${id}: give it a place in catalog.json past.out, with the reason, or none`); assert.equal(ids.filter(has).length, 23);
  const of = (id: string) => by.get(id).f[0]; assert.deepEqual(of('FL58').past, { sd: [1, 120], pct: [90, 40], avg: [null, 20] }); assert.deepEqual(of('FL14').past.avg, [null, 10]); assert.deepEqual(Object.keys(of('FL34').past), ['sd']); assert.deepEqual(of('FL24').start, { window: 2 }); assert.deepEqual(of('FL11').start, { who: 2, window: 0 }); assert.equal(by.get('FL59').f[1].past, undefined);
});
test('what is kept says for any deviation and any percentile what the Terminal\'s own line says', () => {
  for (let run = 0; run < 60; run++) { const n = [5, 20, 40, 120][run % 4], step = [0, .5, 1][run % 3], x: (number | null)[] = Array.from({ length: n + 25 }, (_, k) => rnd() < .01 && run % 5 === 0 ? null : step ? Math.round(rnd() * 6) * step : run % 7 === 0 ? 3 : (rnd() - .4) * 50), at = x.length - 1 - run % 3, out = new Float32Array(PAST_WHEN * 3).fill(NaN);
    pastInto(x, ['sd', n], at, out, 0); pastInto(x, ['pct', n], at, out, PAST_WHEN); pastInto(x, ['avg', n], at, out, 2 * PAST_WHEN); const avg = refRead(x, { kind: 'avg', n, q: 0 });
    for (const k of [.4, 1, 1.7, 2.5]) { const r = refRead(x, { kind: 'sd', n, q: 0, k }); for (let d = 0; d < PAST_WHEN; d++) { const t = at - d, z = out[d], want = r.above[t]; if (want === null || want === undefined) { assert.ok(Number.isNaN(z), `${run} ${d}`); continue } if (Math.abs(Math.abs(z) - k) > 1e-5) assert.deepEqual([+(z > k), +(z < -k), +(Math.abs(z) > k)], [r.above[t], r.below[t], r.out![t]], `run ${run}, ${k} SD, day ${d}: ${z}`) } }
    for (const q of [3, 10, 37.5, 50, 90, 98]) { const l = percentileOfLast(x, n, q); for (let d = 0; d < PAST_WHEN; d++) { const t = at - d, c = out[PAST_WHEN + d]; if (l[t] === null || l[t] === undefined) { assert.ok(Number.isNaN(c)); continue } const [lo, hi] = placeOf(c, n), v = x[t]!, e = 1e-9 * Math.max(1, Math.abs(l[t]!)); assert.deepEqual([lo > q + 1e-9, hi < q - 1e-9], [v > l[t]! + e, v < l[t]! - e], `run ${run}, percentile ${q}, day ${d}`) } }
    for (let d = 0; d < PAST_WHEN; d++) { const t = at - d, g = out[2 * PAST_WHEN + d]; if (avg.above[t] === null || avg.above[t] === undefined) assert.ok(Number.isNaN(g)); else assert.deepEqual([+(g > 0), +(g < 0)], [avg.above[t], avg.below[t]]) } }
});
const ask = (c: any, uni = {}) => S.ask({ conds: [{ id: 'a', i: 'FL11', f: 'n1', op: 'gt', v: 1, past: 'sd', ...c }], uni }), col = (c: any) => S.column(ask(c).conds[0]), key = (c: any) => { const q = ask(c).conds[0], i = by.get(q.i); return seriesKey(i, { f: q.f, p: q.p }) };
test('the stocks found are those whose kept figures say so, on any of the days asked, the nearest day told', () => {
  for (const [c, hit] of [[{ op: 'gt', v: .5 }, (x: number) => x > .5], [{ op: 'lt', v: .5 }, (x: number) => x < -.5], [{ op: 'no', v: .8, p: { window: 0 } }, (x: number) => Math.abs(x) > Math.fround(.8)], [{ i: 'FL58', op: 'lt', v: .5 }, (x: number) => x < -.5]] as [any, (x: number) => boolean][]) for (const n of [1, 4, 10]) {
    const r = col({ ...c, n }), b = S.table.read(pastKey(key(c), 'sd'), 10); assert.ok(b!.n > 3); for (let k = 0; k < b!.n; k++) { const days = Array.from({ length: n }, (_, d) => b!.v[d * b!.n + k]), at = days.findIndex(hit), s = b!.t[k]; assert.equal(r.ok[s], +(at >= 0)); assert.equal(r.ago[s], at >= 0 && n > 1 ? at : -1); assert.ok(Math.abs(r.v[s] - days[Math.max(0, at)]) < 1e-6) } }
  const a = col({ past: 'avg', op: 'gt', v: null }), now = col({ past: undefined, v: 0 }); let n = 0; a.v.forEach((v, k) => { if (Number.isNaN(v)) return; n++; assert.equal(v, now.v[k]); assert.equal(a.ok[k], +(v > a.lim![k])) }); assert.ok(n > 3);
  // so far from its own average, in the figure's own unit (UD986)
  for (const op of ['gt', 'lt'] as const) { const plain = col({ past: 'avg', op, v: null }), ds = Array.from(plain.v).map((v, k) => Math.abs(v - plain.lim![k])).filter(d => d > 0).sort((x, y) => x - y), v = ds[ds.length >> 1], b = col({ past: 'avg', op, v: null, by: { v, u: '' } }); let some = 0; b.v.forEach((x, k) => { if (Number.isNaN(x)) return; const d = (x - b.lim![k]) * (op === 'gt' ? 1 : -1); if (Math.abs(d - v) > 1e-6) assert.equal(b.ok[k], +(d >= v)); some += b.ok[k] }); assert.ok(some > 0 && some < plain.ok.reduce((x, y) => x + y, 0)) }
  const p = col({ past: 'pct', op: 'lt', v: 50 }); p.v.forEach((v, k) => { if (!Number.isNaN(v)) assert.ok(v >= 0 && v <= 100 && (!p.ok[k] || v < 50)) }); const rows = S.screen(ask({ past: 'avg', op: 'lt', v: null })).rows; assert.ok(rows.length && rows.every(r => r.cells.a.v! < r.cells.a.lim!));
  const top = S.screen(S.ask({ conds: [], rank: { c: { i: 'FL11', f: 'n1', past: 'sd' }, dir: 'high', n: 3 } })).rows.map(r => r.cells.rank.v!); assert.equal(top.length, 3); assert.ok(top[0] >= top[1] && top[1] >= top[2]);
});
test('every one of these figures is there: for some stock and with every setting, but where its days are too few', () => {
  // FL34 was kept to its last day by the core's guard on broker classes, so its comparison held nothing, in silence (ERRORS M1518)
  // (the 60 days of FL28 have too few days before them, and the ten top foreign brokers against ten are more than there are here)
  const usual = cat.indicators.flatMap((i: any) => i.f.flatMap((f: any) => Object.keys(f.past ?? {}).map(k => pastKey(seriesKey(i, { f: f.k, p: { ...Object.fromEntries(i.p.map((q: any) => [q.k, q.d])), ...f.start } }), k as any)))); assert.ok(usual.length > 60); assert.deepEqual(usual.filter((k: string) => !S.table.width(k)), []);
  const v = (c: any) => [...col(c).v].filter(Number.isFinite), now = [...S.column(S.ask({ conds: [{ id: 'a', i: 'FL34', f: 'n1', op: 'gt', v: 0 }] }).conds[0]).v].filter(Number.isFinite); for (const window of [0, 1, 2, 3]) assert.ok(v({ i: 'FL34', op: 'no', p: { window } }).length > 3); assert.ok(now.length > 3);
  // and so does the figure itself, of its earlier days (the user 2026-12-28, UD992; until then the core's guard of 2026-11-07 held here as well)
  for (const k of ['FL34.n1:1:0', 'FL56.n1:0:0', 'FL57.n1:1:0']) { const b = S.table.read(k, 5)!; for (let d = 0; d < 5; d++) assert.ok([...b.v.subarray(d * b.n, (d + 1) * b.n)].some(Number.isFinite), `${k}, ${d} days back`) }
});
test('what cannot be asked is refused with the way out', () => {
  const no = (c: any, field: string, re: RegExp) => assert.throws(() => ask(c), (e: any) => e instanceof Refused && e.field === `conds[0].${field}` && re.test(e.message) || (console.log(e.field, e.message), false));
  no({ p: { who: 3 }, br: 'YP' }, 'p.who', /not kept long enough.*0 = Foreign.*4 = Institutions/); no({ sh: 5 }, 'sh', /send sh 0/); no({ op: 'bt', v2: 3 }, 'op', /outside on either side/); no({ v: 0 }, 'v', /over 0 to 10/); no({ past: 'pct', v: 100 }, 'v', /1 to 99/); no({ past: 'pct', op: 'no', v: 90 }, 'op', /or below/); no({ n: 11 }, 'n', /to 10\.$/); no({ avg: { k: 'all' } }, 'past', /one of the three/);
  no({ i: 'I13' }, 'past', /not compared with its own past/); no({ i: 'FL34', past: 'avg' }, 'past', /"sd"/); no({ i: 'FL28', p: { window: 2 } }, 'past', /Choose another period/); no({ i: 'FL21' }, 'past', /not compared/); assert.equal(ask({ i: 'FL28', p: { window: 1 } }).conds[0].past, 'sd');
  assert.throws(() => S.days('T000', ask({})), /ask for the stocks/); assert.throws(() => S.ask({ conds: [], rank: { c: { i: 'FL11', f: 'n1', past: 'avg' }, dir: 'high' } }), /"sd".*"pct"/);
});
test('the four groups of brokers: their shares make the whole, their net buying that of foreigners and domestic investors; no other figure moved by the longer window', () => {
  const v = (c: any) => S.column(S.ask({ conds: [{ id: 'a', f: 'n1', op: 'gt', v: 0, ...c }] }).conds[0]).v, groups = [4, 5, 6, 7], sum = (i: string, p: any, who = groups) => { const xs = who.map(w => v({ i, p: { ...p, who: w } })); return Array.from({ length: S.n }, (_, k) => xs.reduce((a, x) => a + (Number.isNaN(x[k]) ? 0 : x[k]), 0)) };
  assert.deepEqual(by.get('FL11').p[0].o.slice(4).map((o: any) => o.t), ['Institutions', 'Retail', 'Mixed', 'Niche']); for (const window of [0, 1, 3]) { for (const x of sum('FL03', { window })) assert.ok(Math.abs(x - 100) < 1e-3, `${x}`); const all = sum('FL11', { window }, [0, 1]); sum('FL11', { window }).forEach((x, k) => assert.ok(Math.abs(x - all[k]) < 1e-3, `${x} against ${all[k]}`)) }
  assert.equal(S.table.file.meta.broker_days, 121); assert.equal(S.table.file.meta.past_days, PAST_DAYS); assert.ok(readPast().every(d => !d.broker));
});
test('in words', () => {
  const say = (c: any) => tellWords(ask(c), by, [], []).conds[0], all: [any, string][] = [[{ i: 'FL58', op: 'lt', n: 5 }, 'Aggressive buys − sells (5 days) more than 1 SD below the average of its last 120 days, on one of the last 5 days'], [{ op: 'no', v: 2, p: { who: 4, window: 0 } }, 'Net buying, % of value (Institutions, 1 day, brokers by their type of today) more than 2 SD from the average of its last 120 days'],
    [{ past: 'pct', v: 90 }, 'Net buying, % of value (Foreign, 5 days) in the highest 10% of its last 40 days'], [{ past: 'pct', op: 'lt', v: 5, n: 3 }, 'Net buying, % of value (Foreign, 5 days) in the lowest 5% of its last 40 days, on one of the last 3 days'], [{ i: 'FL14', past: 'avg' }, 'Buying in fewer hands (5 days) above its 10-day average'], [{ past: 'avg', by: { v: 5, u: '' } }, 'Net buying, % of value (Foreign, 5 days) at least 5 points above its 20-day average']];
  for (const [c, text] of all) assert.equal(say(c).text, text); assert.deepEqual([say({}).unit, say({ past: 'pct', v: 90 }).unit, say({ past: 'avg' }).unit], ['SD', '%', '%']);
  // the first so many by it (UD972): the same stocks as the AI's own ranking against the past, and in words
  for (const [past, op, dir] of [['sd', 'top', 'high'], ['sd', 'bot', 'low'], ['pct', 'top', 'high']] as const) { const x = S.screen(S.ask({ conds: [{ id: 'a', i: 'FL58', f: 'n1', op, v: 3, past }] })), y = S.screen(S.ask({ conds: [], rank: { c: { i: 'FL58', f: 'n1', past }, dir, n: 3 } })); assert.ok(x.match > 0); assert.deepEqual(x.rows.map(r => [r.t, r.cells.a.v]).sort(), y.rows.map(r => [r.t, r.cells.rank.v]).sort()) }
  const at = (x: object) => tellWords(S.ask({ conds: [{ id: 'a', i: 'FL58', f: 'n1', op: 'top', v: 20, ...x }] }), by, [], []).conds[0]; assert.deepEqual([at({ among: 'all' }).text, at({ past: 'sd', op: 'bot' }).text, at({ past: 'sd' }).unit, at({}).unit], ['Aggressive buys − sells (5 days): among the 20 highest', 'Aggressive buys − sells (5 days) against its own past: among the 20 lowest of those that pass the rest', 'SD', '%']);
  assert.equal(tellWords(S.ask({ conds: [], rank: { c: { i: 'FL58', f: 'n1', past: 'sd' }, dir: 'low', n: 5 } }), by, [], []).rank!.text, 'Lowest Aggressive buys − sells (5 days) against its own past, first 5');
});
