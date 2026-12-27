/* How conditions are joined and what is left out (screen.ts), against the same worked out by hand from each condition alone: a table of 200 invented stocks with invented figures, each its own by its key. */
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import test from 'node:test';
import { withPatterns } from '../src/patterns.ts';
import { Refused, Screener } from '../src/screen.ts';
import { partsOf } from '../../edge-bff/shared/screen-parts.ts';

const cat = withPatterns(JSON.parse(fs.readFileSync(path.join(import.meta.dirname, '../catalog.json'), 'utf8'))) as any, N = 200, SEC = ['Energy', 'Financials', 'Technology', null], IND = [['Coal', 'Oil'], ['Banks', 'Insurance'], ['Software', 'Hardware'], [null]];
const rnd = (t: string) => { let h = 2166136261; for (const c of t) h = Math.imul(h ^ c.charCodeAt(0), 16777619) >>> 0; h = Math.imul(h ^ h >>> 15, 2246822519) >>> 0; return ((h ^ h >>> 13) >>> 0) / 2 ** 32 };
const rows = Array.from({ length: N }, (_, k) => { const s = k % 4, code = `T${String(k).padStart(3, '0')}`; return { ticker: code, name: code, sector: SEC[s], industry: IND[s][(k >> 2) % IND[s].length], indices: k % 5 ? [] : k % 2 ? ['LQ45'] : ['LQ45', 'IDX30'], groups: k % 7 ? [] : ['Astra'], cap: 1e12, last: 100, adv20_idr: 1e9, chg_1d_pct: 0, remarks: [] } });
// every fifth stock has no figure of a series; a signal: how many days ago its state was on, and its day (-1: not in the days kept)
const signal = new Set(cat.indicators.filter((i: any) => i.f[0].kind === 'signal').map((i: any) => i.id)), read = (key: string, days: number) => { const t = rows.flatMap((_, k) => rnd(`${key}${k}?`) < .2 ? [] : [k]), sig = signal.has(key.split('.')[0]), v = new Float32Array(t.length * days); for (let d = 0; d < days; d++) t.forEach((k, j) => { const x = rnd(`${key}${k}/${d}`); v[d * t.length + j] = sig ? x < .4 ? -1 : Math.floor(x * 20) - 7 : x * 200 - 100 }); return { n: t.length, days, t: Int16Array.from(t), v } };
const table = { file: { id: 'x', meta: { rows, brokers: [{ code: 'YP' }], same: {}, lists: [], radar: null, days: Array.from({ length: 40 }, (_, k) => `2026-${String(12 - Math.floor(k / 28)).padStart(2, '0')}-${String(28 - k % 28).padStart(2, '0')}`) } }, at: new Map(rows.map((r, k) => [r.ticker, k])), keys: () => [], width: () => 21, read } as any, S = new Screener(table, cat);
const C: Record<string, any> = { a: { i: 'I13', f: 'n1', op: 'gt', v: 0 }, b: { i: 'hi52', f: 'n1', op: 'gt', v: 20 }, c: { i: 'I17', f: 'n1', op: 'lt', v: -20 }, d: { i: 'vol_ratio', f: 'n1', op: 'gt', v: 40 } }, all = rows.map(r => r.ticker);
const hit = (x: object) => { const r = S.screen(S.ask({ conds: [], uni: {}, ...x })); return r.rows.filter(q => q.met >= r.need).map(q => q.t).sort() }, one = Object.fromEntries(Object.entries(C).map(([id, c]) => [id, new Set(hit({ conds: [{ id, ...c }] }))]));
type Has = (k: string) => boolean; const by = (f: (h: Has) => boolean) => all.filter(t => f(k => one[k].has(t))), at = (...xs: string[]) => xs.map(x => ({ id: x[0], ...C[x[0]], ...(x[1] ? { g: `g${x[1]}` } : {}) }));

test('conditions joined in part find the same stocks as by hand', () => {
  const cases: [object, (h: Has) => boolean][] = [[{ conds: at('a', 'b1', 'c1') }, h => h('a') && (h('b') || h('c'))], [{ conds: at('b1', 'a', 'c1') }, h => h('a') && (h('b') || h('c'))], [{ conds: at('a1', 'b1', 'c2', 'd2') }, h => (h('a') || h('b')) && (h('c') || h('d'))],
    [{ logic: 'any', conds: at('a1', 'b1', 'c') }, h => h('a') && h('b') || h('c')], [{ logic: 'any', conds: at('a1', 'b1', 'c2', 'd2') }, h => h('a') && h('b') || h('c') && h('d')], [{ logic: 'some', need: 2, conds: at('a', 'b1', 'c1', 'd') }, h => +h('a') + +(h('b') || h('c')) + +h('d') >= 2],
    [{ conds: at('a1', 'b1') }, h => h('a') || h('b')], [{ logic: 'any', conds: at('a1', 'b1') }, h => h('a') && h('b')], [{ conds: at('a1', 'b', 'c') }, h => h('a') && h('b') && h('c')]];
  for (const [x, f] of cases) { const want = by(f), a = S.ask({ uni: {}, ...x }); assert.deepEqual(hit(x), want, JSON.stringify(x)); assert.equal(S.count(a), want.length); assert.ok(want.length > 3 && want.length < N - 3) } assert.equal(new Set(cases.map(([, f]) => by(f).join())).size, cases.length - 1);
  // a group counts as one: the marks of a row, almost, how many it holds for; one condition alone is none
  const r = S.screen(S.ask({ conds: at('a', 'b1', 'c1'), uni: {} })); assert.equal(r.need, 2); assert.equal(Math.max(...r.rows.map(x => x.met)), 2); assert.deepEqual(r.groups, { g1: by(h => h('b') || h('c')).length }); assert.deepEqual(r.rows.filter(x => x.near).map(x => x.t).sort(), by(h => +h('a') + +(h('b') || h('c')) === 1));
  assert.equal(S.ask({ conds: at('a1', 'b'), uni: {} }).conds[0].g, undefined); assert.equal(S.screen(S.ask({ conds: at('a', 'b'), uni: {} })).groups, undefined); assert.deepEqual(partsOf(at('a', 'b1', 'd', 'c1')), [[0], [1, 3], [2]]);
  // on the days of one stock as well
  const has = (id: string) => new Set(hit({ conds: [{ id, ...C[id], v: -1e6, op: 'gt' }] })), t = all.find(t => ['a', 'b', 'c'].every(k => has(k).has(t)))!, days = (x: object) => S.days(t, S.ask({ uni: {}, ...x })).days.map(d => d.day), D = Object.fromEntries(['a', 'b', 'c'].map(k => [k, days({ conds: at(k) })]));
  assert.ok(D.a.length > 3); assert.deepEqual(days({ conds: at('a', 'b1', 'c1') }), D.a.filter(d => D.b.includes(d) || D.c.includes(d))); assert.deepEqual(days({ logic: 'any', conds: at('a1', 'b1', 'c') }).sort(), [...new Set([...D.a.filter(d => D.b.includes(d)), ...D.c])].sort());
});
test('what is left out: lists, named stocks, all of the Radar; a list beside it still narrows', () => {
  const off = (uni: object) => hit({ uni }), not = (f: (r: any) => boolean) => rows.filter(r => !f(r)).map(r => r.ticker);
  assert.deepEqual(off({ not: { sec: ['Energy'] } }), not(r => r.sector === 'Energy')); assert.deepEqual(off({ not: { sec: ['Energy'], ind: ['Banks'], only: ['t002'] } }), not(r => r.sector === 'Energy' || r.industry === 'Banks' || r.ticker === 'T002')); assert.deepEqual(off({ not: { idx: ['LQ45'] } }), not(r => r.indices.includes('LQ45')));
  assert.deepEqual(off({ idx: ['LQ45'], not: { idx: ['IDX30'], grp: ['Astra'] } }), not(r => !r.indices.includes('LQ45') || r.indices.includes('IDX30') || r.groups.includes('Astra'))); assert.deepEqual(off({ sec: ['Financials'], not: { ind: ['Banks'] } }), not(r => r.industry !== 'Insurance')); assert.deepEqual(off({ not: {} }), all);
  assert.equal(S.ask({ conds: [], uni: { not: { sec: [], idx: [] } } }).uni.not, undefined);
});
test('no signal: the stocks that have the figure and had none; without the figure a stock is in neither', () => {
  for (const id of ['macross', 'sec_map']) { const i = cat.indicators.find((x: any) => x.id === id), f = i.f.find((x: any) => x.kind === 'signal'), q = (op: string) => ({ conds: [{ id: 's', i: id, f: f.k, op, n: 3, p: {}, ...(f.pick ? { pick: f.pick[0].v } : {}) }] });
    const yes = hit(q('in')), no = hit(q('out')), r = S.screen(S.ask({ ...q('in'), logic: 'any', conds: [...q('in').conds, { id: 'z', ...C.a }, { id: 'y', ...C.a, op: 'lt' }], uni: {} })), has = new Set(r.rows.filter(x => !x.cells.s.na).map(x => x.t)); assert.ok(yes.length > 5 && no.length > 5); assert.equal(yes.filter(t => no.includes(t)).length, 0); for (const t of has) assert.ok(yes.includes(t) || no.includes(t), t); assert.ok(S.screen(S.ask({ ...q('out'), uni: {} })).rows.every(x => x.cells.s.ago === null)) }
  // a chart pattern: of the timeframes that were scanned
  S.scans = { daily: { version: 'v', as_of: '', finished_at: '', rows: [] } } as any; const p = (op: string, tf: string) => ({ conds: [{ id: 's', i: 'cp_bull_flag', f: 's1', op, n: 1, p: {}, pick: 'active', tf }] }); if (cat.indicators.some((i: any) => i.id === 'cp_bull_flag')) { assert.deepEqual(hit(p('out', 'daily')), all); assert.deepEqual(hit(p('in', 'daily')), []) }
});
test('refused in words that name the place and the way out', () => {
  const no = (x: object, field: string, words: RegExp) => assert.throws(() => S.ask({ conds: [], uni: {}, ...x }), (e: any) => e instanceof Refused && e.field === field && words.test(e.message));
  no({ uni: { sec: ['Energy'], not: { sec: ['Energy'] } } }, 'uni.not.sec', /asked for and left out at once/); no({ uni: { not: { cap: [1] } } }, 'uni.not.cap', /left out by "only"/); no({ uni: { not: { only: ['QQQQ'] } } }, 'uni.not.only', /There is no stock/); no({ uni: { not: ['x'] } }, 'uni.not', /an object of lists/); no({ uni: { not: { sec: 'Energy' } } }, 'uni.not.sec', /a list of names/);
  no({ conds: [{ ...at('a')[0], g: 'a b' }] }, 'conds[0].g', /the same short name/); no({ logic: 'some', need: 3, conds: at('a', 'b1', 'c1') }, 'need', /1 to the number of conditions \(2, a group counts as one\)/); no({ conds: [{ ...at('a')[0], op: 'out' }] }, 'conds[0].op', /use "gt"/);
});
