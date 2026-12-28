/* The Screener for a caller that is a model itself (src/said.ts, UD979): what is there to ask, a form with only what differs, the refusals with the nearest thing there is. Figures of stocks and the routes: service.test.ts. */
import assert from 'node:assert/strict'; import fs from 'node:fs'; import path from 'node:path'; import { test } from 'node:test';
import { SCHEMA, dictionary, systemPrompt, tell } from '../src/chat.ts'; import { withPatterns } from '../src/patterns.ts'; import { MAX_FIGURES, Refused, Screener } from '../src/screen.ts'; import { presetAsk } from '../src/about.ts'; import { ANSWERS, FORM_OF, MOST_FOUND, explained, formOf, lists, lookUp, readForm } from '../src/said.ts';

const cat = withPatterns(JSON.parse(fs.readFileSync(path.join(import.meta.dirname, '../catalog.json'), 'utf8'))) as any, day = JSON.parse(fs.readFileSync(path.join(import.meta.dirname, '../src/series.json'), 'utf8')).day;
const rows = [['AAAA', 'PT Satu Bank Tbk', 'Financials', 'Banks', ['LQ45']], ['BBBB', 'PT Dua Coal Tbk', 'Energy', 'Coal', []]].map(([ticker, name, sector, industry, indices], k) => ({ ticker, name, sector, industry, indices, groups: [], remarks: [], adv20_idr: 2 - k })), frame = { through: '2026-12-23', per_year: 1, window: 1 };
const table = (gone = '') => new Screener({ file: { id: 'said', meta: { rows, same: {}, waiting: {}, empty: [], day, frames: { '4h': frame, '1h': frame, '15m': frame }, brokers: [{ code: 'YP', name: 'Broker YP' }], lists: [] } }, at: new Map(rows.map((r, k) => [r.ticker, k])), keys: () => cat.indicators.filter((i: any) => i.id !== gone).map((i: any) => `${i.id}.n1`), width: () => 21, read: () => null } as any, cat), S = table();
const read = (b: unknown) => readForm(b, cat, S), no = (b: unknown, field: string, words: RegExp) => assert.throws(() => read(b), (e: any) => { assert.ok(e instanceof Refused, String(e)); assert.equal(e.field, field, e.message); assert.match(e.message, words); return true });

test('every indicator is in one of the parts, and is found by its own name and by its id', () => {
  const parts = lookUp('', cat, S).parts!, all = parts.flatMap(p => p.indicators.map(i => i[0])); assert.equal(new Set(all).size, all.length); assert.deepEqual([...all].sort(), cat.indicators.map((i: any) => i.id).sort());
  const lost = cat.indicators.filter((i: any) => { const by = (q: string) => { const r = lookUp(q, cat, S); return r.found!.some(x => x.id === i.id) || (r.more ?? 0) > 0 }; return !by(i.n) || !by(i.id) }).map((i: any) => i.id); assert.deepEqual(lost, []);
  assert.deepEqual(lookUp('bullish flag', cat, S).found!.map(x => x.id).slice(0, 2), ['cp_bullish_flag', 'cp_bullish_tight_flag']); assert.ok(lookUp('price above the simple moving average', cat, S).found!.some(x => x.id === 'I01')); assert.deepEqual(lookUp('zzzz', cat, S), { found: [] }); assert.ok(lookUp('price', cat, S).found!.length === MOST_FOUND && lookUp('price', cat, S).more! > 0);
});
test('a line found is the line the AI Screener\'s own model reads', () => {
  const D = dictionary(cat, S).split('\n'); for (const id of ['I13', 'FL11', 'pnl_held', 'sec_map']) assert.ok(D.includes(lookUp(id, cat, S).found!.find(x => x.id === id)!.line), id);
});
test('an indicator found says how its figure is read: buys divided by sells is 100 where they are equal (ERRORS M1553)', () => {
  const x = lookUp('buy sell ratio', cat, S).found!.find(x => x.id === 'FL46')!; assert.match(x.how, /100 is equal/); assert.match(x.line, /100 is equal/); for (const y of lookUp('price', cat, S).found!) assert.ok(y.how && !/^Compares/.test(y.how), y.id);
});
test('what is left out is the usual, and the answer is the request the pages send', () => {
  const { ask } = read({ conditions: [{ i: 'I13', op: 'below', v: 30 }] }), c = ask.conds[0]; assert.deepEqual([ask.logic, c.i, c.f, c.op, c.v, c.tf, c.sh], ['all', 'I13', 'n1', 'lt', 30, 'daily', 0]);
  const first = read({ conditions: [{ i: 'adv20_idr', op: 'highest', v: 50 }, { i: 'I13', op: 'below', v: 40, tf: '1h' }], stocks: { industries: ['banks'] }, rank: { i: 'I13', order: 'lowest', count: 5 } }).ask; assert.deepEqual([first.conds.map(x => [x.op, x.tf]), first.uni.ind, first.rank!.dir, first.rank!.n], [[['top', 'daily'], ['lt', '1h']], ['Banks'], 'low', 5]);
  assert.equal(read({ rank: { i: 'I13' } }).ask.rank!.n, 10); assert.deepEqual(read({ like: { stock: 'AAAA', figures: [{ i: 'I13' }] } }).ask.like!.of.map(x => x.i), ['I13']);
  const f = read({ stock: 'aaaa', figures: [{ i: 'FL11', set: ['who=Institutions'] }, { i: 'I13', tf: '4h' }] }); assert.deepEqual([f.stock, f.ask.conds, f.figures!.map(x => [x.i, x.tf])], ['AAAA', [], [['FL11', 'daily'], ['I13', '4h']]]);
});
test('a refusal names the place and the nearest thing there is', () => {
  no({ conditions: [{ i: 'RSI', op: 'below', v: 30 }] }, 'conditions[0].i', /There is no indicator "RSI".*there is: I13 RSI/); no({ conditions: [{ i: 'I13', op: 'below', value: 30 }] }, 'conditions[0].value', /There is no "value" here\. It takes i, f, op, v,/);
  no({ conditions: ['RSI < 30'] }, 'conditions[0]', /Write an object, for example/); no({ stocks: { industries: ['Bank'] }, conditions: [{ i: 'I13', op: 'below', v: 30 }] }, 'stocks.industries[0]', /Near it: Banks/); no({}, 'conditions', /The screen asks nothing(?!.*"cannot")/); no([], 'body', /as an object/); no({ condition: [] }, 'condition', /It takes logic, need, conditions,/);
  no({ stock: 'AAAB' }, 'stock', /There is no stock AAAB\. Did you mean AAAA \(PT Satu Bank Tbk\)\?/); no({ figures: [{ i: 'macross' }] }, 'figures[0].f', /not a figure/); no({ figures: Array(MAX_FIGURES + 1).fill({ i: 'I13' }) }, 'figures', new RegExp(`at most ${MAX_FIGURES}`)); no({ figures: 'I13' }, 'figures', /must be a list/);
});
test('what the AI Screener can do, this caller can: its kinds of answer, its form and its rules, none of them a copy', () => {
  const P = (SCHEMA as any).properties, F = FORM_OF.schema as any; assert.deepEqual(Object.keys(ANSWERS).sort(), [...P.answer.enum].sort());
  // every field of the model's form but those that are words between it and the person
  const words = ['answer', 'stock', 'what', 'language', 'note', 'question', 'choices', 'missing']; assert.deepEqual(Object.keys(F).filter(k => k !== 'figures' && k !== 'preset').sort(), Object.keys(P).filter(k => !words.includes(k)).sort());
  const { dates, ...own1 } = F.conditions.items.properties, { dates: _, ...rank } = F.rank.properties; assert.deepEqual(own1, P.conditions.items.properties); assert.match(dates.description, /net buying/); assert.deepEqual(Object.keys(F.figures.items.properties), [...Object.keys(F.like.properties.figures.items.properties), 'dates', 'last']); assert.deepEqual(rank, P.rank.anyOf[1].properties); assert.deepEqual(F.stocks.properties, P.stocks.properties); assert.deepEqual(Object.keys(F.like.properties), Object.keys(P.like.anyOf[1].properties));
  // the rules are the prompt's own words; every field that can be written is told in them
  const prompt = systemPrompt(cat, S); const told = formOf(S).rules, own = prompt.split('\n'); for (const line of told.split('\n')) assert.ok(own.includes(line), line.slice(0, 60)); assert.ok(!/\{[A-Z]+\}/.test(prompt)); assert.doesNotMatch(told, /@WIIM/); for (const k of Object.keys(P.conditions.items.properties)) assert.match(told, new RegExp(`\\b${k}\\b`), k);
  assert.ok(told.length < 19_000, `${told.length} characters: a caller reads them once in every conversation`);
});
test('an indicator the table does not hold is not found, and not screened with as if no stock met it', () => {
  const T = table('sec_gain'); assert.ok(!lookUp('', cat, T).parts!.flatMap(p => p.indicators).some(i => i[0] === 'sec_gain')); assert.throws(() => readForm({ conditions: [{ i: 'sec_gain', op: 'above', v: 0 }] }, cat, T), (e: any) => e.field === 'conditions[0].i' && /not in the data now/.test(e.message)); assert.equal(read({ conditions: [{ i: 'sec_gain', op: 'above', v: 0 }] }).ask.conds.length, 1);
});
test('what a thing means is the catalog\'s own text', () => {
  const [rsi, list] = explained(['I13', 'S1'], cat, S).things; assert.match(rsi.n, /RSI/); assert.ok(rsi.facts[0].length > 20 && list.n.startsWith('Radar: ')); assert.throws(() => explained(['ZZZ'], cat, S), (e: any) => e.field === 'id' && !/cannot/.test(e.message)); assert.throws(() => explained([], cat, S), /Ask for 1 to 3 ids/);
});
test('a ready-made screen by its id or name is the page\'s own screen, and takes more on top of it', () => {
  for (const p of cat.presets) { const own = presetAsk(p, S, cat); for (const name of [p.id, p.n.toUpperCase()]) { const a = read({ preset: name }).ask; assert.deepEqual(a.conds.map(({ id: _, ...c }) => c), own.conds.map(({ id: _, ...c }) => c), p.n); assert.deepEqual(a.uni, own.uni, p.n) } assert.ok(lists(cat, S).text.includes(`${p.id} | ${p.n} | `)) }
  const more = read({ preset: cat.presets[0].id, conditions: [{ i: 'I13', op: 'below', v: 40 }], stocks: { indices: ['LQ45'] } }).ask; assert.equal(more.conds.length, cat.presets[0].c.length + 1); assert.deepEqual(more.uni.idx, ['LQ45']); assert.equal(more.uni.price, 50); no({ preset: 'zzz' }, 'preset', /There are: /);
});
/* Nothing that is written is left out without a word (ERRORS M1555; the user 2026-12-28: "apa ada aturan lain? Mirip-mirip case seperti 1 jam, stochastic, dan case 20 hari ke belakang"): each field of a condition is tried
   on each filter of each indicator. It changes the request, or is refused. A new field, indicator or filter is tried by itself; a field without a value here fails the first line. */
test('every field of a condition, on every filter there is, is used or refused', () => {
  const TRY: Record<string, unknown> = { v: 7, v2: 9, within: 9, set: ['zzz=1'], broker: 'YP', second: '5', pick: 'zzz', tf: '1h', change: 5, average_of: 'all', value_of: 'AAAA', by: '5', past: 'sd' }, fields = Object.keys((SCHEMA as any).properties.conditions.items.properties); assert.deepEqual(fields.filter(k => !['i', 'f', 'op', 'group'].includes(k)).sort(), Object.keys(TRY).sort());
  const get = (c: object) => { try { return JSON.stringify(readForm({ conditions: [c] }, cat, S).ask) } catch (e) { assert.ok(e instanceof Refused, String(e)); return '' } }, gone: string[] = [], kinds = new Set<string>(); let n = 0;
  for (const i of cat.indicators) for (const f of i.f) {
    const own = f.kind === 'number', broker = i.p.some((p: any) => p.o[p.d].b), base = { i: i.id, f: f.k, op: f.kind === 'signal' ? 'is' : 'above', ...(own ? { v: 1 } : {}), ...(f.pick ? { pick: f.pick[0].v } : {}), ...(f.two ? { second: i.p[0].o.at(-1).t, set: [`${i.p[0].k}=${i.p[0].o[0].t}`] } : {}), ...(broker ? { broker: 'YP' } : {}) }, was = get(base); assert.ok(was, `${i.id}.${f.k}`); kinds.add(f.kind);
    for (const [k, x] of Object.entries(TRY)) { if (k === 'v' && own || k === 'broker' && broker) continue; const c: any = { ...base, [k]: x }; if (own && (k === 'average_of' || k === 'value_of')) c.v = null; if (f.two && k === 'second') c.second = i.p[0].o[1].t; n++; if (get(c) === was) gone.push(`${i.id}.${f.k} ${k}`) } }
  // a figure that is a number of standard deviations as it stands needs no comparison with its own past
  assert.deepEqual(gone.filter(x => { const [at, k] = x.split(' '), [i, f] = at.split('.'); return !(k === 'past' && cat.indicators.find((y: any) => y.id === i).f.find((y: any) => y.k === f).u === 'SD') }), []); assert.ok(n > 4000 && kinds.size === 3, String(n));
});
test('what is said beside a condition is used or refused as well', () => {
  const C = { i: 'I13', op: 'below', v: 40 }; no({ conditions: [C, { ...C, v: 50 }], need: 2 }, 'need', /logic "some"/); no({ conditions: [C], stocks: { liquid: true } }, 'stocks.liquid', /There is no "liquid" here\. It takes only, sectors/); no({ like: { stock: 'AAAA', figures: [{ i: 'I13' }], n: 3 } }, 'like.n', /It takes stock/); no({ rank: { i: 'I13', broker: 'YP' } }, 'rank.broker', /not of one broker/);
  no({ conditions: [{ i: 'fnet', op: 'above', v: 5, broker: 'YP' }] }, 'conditions[0].broker', /write broker null, or take an indicator that reads one: .*FL11/i); no({ conditions: [{ i: 'I01', f: 'l1', op: 'above', v: 5 }] }, 'conditions[0].v', /a filter of its own: n1 "Distance in %"/); no({ conditions: [{ ...C, average_of: 'all' }] }, 'conditions[0].v', /write v null/);
  // a distance goes with what it is a distance from, and is told back in the same words (UD986)
  const D = { i: 'I13', op: 'below', average_of: 'all' }; for (const [by, want] of [['10', { v: 10, u: '' }], ['10 poin', { v: 10, u: '' }], ['2,5', { v: 2.5, u: '' }], ['20 %', { v: 20, u: '%' }], ['2x', { v: 2, u: 'x' }], ['2 kali', { v: 2, u: 'x' }]] as const) { const a = read({ conditions: [{ ...D, by }] }).ask; assert.deepEqual(a.conds[0].by, want); assert.deepEqual(read({ conditions: [{ ...D, by: tell(a, cat).conditions[0].by }] }).ask, a) }
  assert.equal(read({ conditions: [D] }).ask.conds[0].by, undefined); for (const by of ['jauh', '-5', '0', '10-20']) no({ conditions: [{ ...D, by }] }, 'conditions[0].by', /./); no({ conditions: [{ i: 'I13', op: 'below', v: 30, by: '10' }] }, 'conditions[0].by', /A plain number goes in v/); no({ conditions: [{ i: 'FL58', op: 'above', past: 'sd', v: 1, by: '10' }] }, 'conditions[0].by', /past "average"/);
  // "days" looks through every day there is unless a time is said; a screen takes the usual 5
  const X = { i: 'I13', op: 'crosses_above', v: 30 }; assert.deepEqual([read({ stock: 'AAAA', conditions: [X] }).ask.conds[0].n, read({ conditions: [X] }).ask.conds[0].n, read({ stock: 'AAAA', conditions: [{ ...X, within: 3 }] }).ask.conds[0].n], [20, 5, 3]);
});
test('two days in place of a window are refused where they say nothing, with the way out (UD987)', () => {
  const RX = { i: 'FL23', op: 'above', v: 0, set: ['who=One broker'], broker: 'YP' }; no({ conditions: [{ ...RX, dates: 'March' }] }, 'conditions[0].dates', /"2026-03-01\.\.2026-05-31"/); no({ conditions: [{ ...RX, set: [...RX.set, 'window=5 days'], dates: '2026-03-01..2026-05-31' }] }, 'conditions[0].set[1]', /Leave window out/); no({ figures: [{ i: 'fnet', dates: '2026-03-01..2026-05-31', last: 3 }] }, 'figures[0].last', /one number/);
  no({ conditions: [{ i: 'I13', op: 'above', v: 0, dates: '2026-03-01..2026-05-31' }] }, 'conditions[0].dates', /These are: .*FL11 .*\(Foreign, Domestic, One broker, Institutions, Retail, Mixed, Niche\); .*FL23 .*\(One broker\)/); no({ rank: { i: 'fnet', dates: '2026-03-01..2026-05-31' } }, 'rank.dates', /being prepared here/); no({ stock: 'AAAA', conditions: [{ ...RX, dates: '2026-03-01..2026-05-31' }] }, 'conditions[0].dates', /being prepared/); assert.doesNotMatch(formOf(S).rules, /between two days/);
});
test('a figure on each of its last candles is asked with last, and only of what is kept that long', () => {
  const f = (x: object) => read({ stock: 'AAAA', figures: [{ i: 'I13', ...x }] }).figures![0]; assert.deepEqual([f({ last: 5 }).last, f({ last: 1 }).last, f({}).last, f({ last: 21, tf: '1h' }).last], [5, undefined, undefined, 21]); for (const last of [0, 22, 1.5, '5']) no({ figures: [{ i: 'I13', last }] }, 'figures[0].last', /1 to 21/);
});
