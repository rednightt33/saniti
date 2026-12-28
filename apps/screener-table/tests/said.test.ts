/* The Screener for a caller that is a model itself (src/said.ts, UD979): what is there to ask, a form with only what differs, the refusals with the nearest thing there is. Figures of stocks and the routes: service.test.ts. */
import assert from 'node:assert/strict'; import fs from 'node:fs'; import path from 'node:path'; import { test } from 'node:test';
import { SCHEMA, dictionary, systemPrompt } from '../src/chat.ts'; import { withPatterns } from '../src/patterns.ts'; import { MAX_FIGURES, Refused, Screener } from '../src/screen.ts'; import { presetAsk } from '../src/about.ts'; import { ANSWERS, FORM_OF, MOST_FOUND, explained, lists, lookUp, readForm } from '../src/said.ts';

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
  assert.deepEqual(F.conditions.items.properties, P.conditions.items.properties); assert.deepEqual(F.rank.properties, P.rank.anyOf[1].properties); assert.deepEqual(F.stocks.properties, P.stocks.properties); assert.deepEqual(Object.keys(F.like.properties), Object.keys(P.like.anyOf[1].properties));
  // the rules are the prompt's own words; every field that can be written is told in them
  const prompt = systemPrompt(cat, S); for (const part of FORM_OF.rules.split(/\n\n(?=# )/)) assert.ok(prompt.includes(part), part.slice(0, 40)); for (const k of Object.keys(P.conditions.items.properties)) assert.match(FORM_OF.rules, new RegExp(`\\b${k}\\b`), k);
  assert.ok(FORM_OF.rules.length < 22_000, `${FORM_OF.rules.length} characters: a caller reads them once in every conversation`);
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
