/* What something means (src/explain.ts, UD939): which thing an id is, the program's own text about it, and what the model may not write: a number, a stock or an answer that is not there. */
import assert from 'node:assert/strict';
import fs from 'node:fs'; import path from 'node:path';
import { test } from 'node:test';
import { explain, thingsOf, wrongIn, type Example } from '../src/explain.ts';
import type { Message, Reply } from '../src/model.ts';
import { lookOf, withPatterns } from '../src/patterns.ts';
import { Refused, Screener } from '../src/screen.ts';
import { SHAPES } from '../../edge-bff/pattern_scan/src/model.ts';

const cat = withPatterns(JSON.parse(fs.readFileSync(path.join(import.meta.dirname, '../catalog.json'), 'utf8'))) as any, stocks: [string, string][] = [['SIDO', 'Sido Muncul'], ['BBCA', 'Bank Central Asia']], brokers = [{ code: 'RX', name: 'Macquarie Sekuritas Indonesia', cls: 'Institutional-heavy' }];
const S = Object.assign(new Screener({ file: { id: 't', meta: { rows: stocks.map(([ticker, name]) => ({ ticker, name, remarks: [] })), same: {}, waiting: {}, empty: [], lists: [], brokers } }, at: new Map(stocks.map((x, k) => [x[0], k])), read: () => null, width: () => 21, keys: () => cat.indicators.map((i: any) => `${i.id}.n1`) } as any, cat), { names: () => [], range: () => null });
const reply = (texts: unknown): Reply => ({ text: JSON.stringify({ texts }), cut: false, ms: 1, tokens: { in: 1, cached: 0, out: 1 }, usd: 0, provider: 'P' }), ex: Example = { id: 'FL11', t: 'SIDO', figure: '53.7%', of: 'Net buying, % of value (broker RX, 5 days)' };

test('an id, or a name of the lists, is the program\'s own text about it', () => {
  const one = (x: string) => thingsOf([x], S, cat)[0]; assert.equal(one('FL11').id, 'FL11'); assert.match(one('FL11').facts.join(' '), /Bought minus sold by this group.*Above 0.*It can be of: Foreign/); assert.doesNotMatch(one('FL11').facts.join(' '), /your number/);
  assert.equal(one('fl11').id, 'FL11'); assert.equal(one('@Near Bandar Average Price').id, 'bavg'); assert.match(one('bavg').facts[1], /within|between −3%/); assert.match(one('S1').facts.join(' '), /top 10% of its last year/); assert.deepEqual(one('RX'), { id: 'RX', n: 'Broker RX', facts: ['RX is the broker Macquarie Sekuritas Indonesia.', 'Its clients, as EDGE classes them: Institutional-heavy.'] });
  assert.deepEqual(thingsOf(['I13', 'I47', 'I13'], S, cat).map(x => x.id), ['I13', 'I47']); for (const [ids, words] of [[[], /1 to 3 ids/], [null, /1 to 3 ids/], [['I13', 'I47', 'FL11', 'S1'], /It holds 4/], [['P/E'], /no "P\/E" in the dictionary.*cannot/]] as const) assert.throws(() => thingsOf(ids, S, cat), (e: any) => e instanceof Refused && e.field === 'what' && words.test(e.message));
  for (const i of cat.indicators) { const t = one(i.id); assert.ok(t.facts.every((f: string) => f && !/undefined|\[object/.test(f)), i.id) }
});
test('every shape of Pattern Scan has its look, up and down', () => { for (const s of SHAPES) for (const [k, side] of [[s.up[0], 'above'], [s.dn[0], 'below']]) assert.match(lookOf(`cp_${k}`)?.[1] ?? '', new RegExp(`close ${side} `), k); assert.equal(lookOf('cp_any_bullish'), null); assert.ok(thingsOf(['cp_any_bullish'], S, cat)[0].facts[0]) });
test('a number or a stock that is not there is refused with its place and the way out; what is there is taken, with a comma too', () => {
  const things = thingsOf(['FL11'], S, cat), no = (t: unknown, words: RegExp, e: Example | null = ex) => assert.match(wrongIn(t, things, e, S, 'apa itu'), words);
  assert.equal(wrongIn(['Di atas 0 artinya lebih banyak beli. Contoh: SIDO 53,7%, dalam 5 hari.'], things, ex, S, 'apa itu'), ''); no(['Di atas 10% sudah kuat.'], /texts\[0\] has the number 10, which stands neither/); no(['Seperti BBCA.'], /names the stock BBCA. Name no stock but SIDO/); no(['SIDO 53,7%'], /the number 53\.7/, null); no([], /holds 0; write 1/); no(null, /no list/); no([''], /empty/); no(['a'.repeat(901)], /901 characters/);
});
test('refused once with the reason, then the catalog\'s own words', async () => {
  const things = thingsOf(['FL11'], S, cat), seen: Message[][] = [], go = (xs: Reply[], e: Example | null = ex) => { seen.length = 0; return explain(things, e, 'apa itu % net buying', 'id', S, async m => { seen.push([...m]); return xs.shift()! }) };
  let r = await go([reply(['Selisih beli dan jual RX. SIDO 53,7%.'])]); assert.deepEqual(r, { kind: 'explain', items: [{ n: things[0].n, text: 'Selisih beli dan jual RX. SIDO 53,7%.' }], plain: false }); assert.match(seen[0][1].content, /Language: Indonesian[\s\S]*Here: Net buying, % of value \(broker RX, 5 days\)\nExample, from the result on the page: SIDO 53\.7%/);
  r = await go([reply(['Biasanya 12% sudah kuat.']), reply(['Selisih beli dan jual.'])], null); assert.equal(r.plain, false); assert.equal(seen.length, 2); assert.match(seen[1].at(-1)!.content, /has the number 12/); assert.doesNotMatch(seen[0][1].content, /Example/);
  r = await go([reply(['12%']), { ...reply([]), text: 'sorry' }]); assert.equal(r.plain, true); assert.equal(r.items[0].text, things[0].facts.join(' '));
});
test('an everyday word that is no id: the things that have it in their names are told, so that the second answer is one of them (M1605)', () => {
  const told = (w: string) => { try { thingsOf([w], S, cat) } catch (e) { return (e as Error).message } return '' }; assert.match(told('akumulasi'), /These have the word: .*FL27 Silent accumulation/); assert.match(told('distribusi'), /I44 Accumulation\/Distribution Line/); assert.match(told('support'), /I64 EDGE Support\/Resistance/); assert.ok(!/These have the word/.test(told('P/E')));
});
