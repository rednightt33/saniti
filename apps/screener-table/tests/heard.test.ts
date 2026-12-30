/* The traders' words of a question asked over no chart (EXEC UD1057, src/heard.ts): which of them the model is told of, with a filter the table answers; that what its own text says of a word stands; and what the person is told where a word may
   mean several things. */
import assert from 'node:assert/strict'; import fs from 'node:fs'; import os from 'node:os'; import path from 'node:path'; import type { AddressInfo } from 'node:net'; import { after, test } from 'node:test';
import { setLogSink } from '../../screener-worker/src/log.ts';
import { SCHEMA, read, systemPrompt } from '../src/chat.ts';
import { loadConfig } from '../src/config.ts';
import { heardIn } from '../src/heard.ts';
import { TERMS_ALL } from '../src/marks.ts';
import { Refused } from '../src/screen.ts';
import { createService } from '../src/server.ts';
import { market } from './market.ts';
import { KEY, envFor, startTerminal } from './terminal.ts';

setLogSink(() => {}); const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'screener-heard-')), M = market({ stocks: 24, brokerDays: 60, bars: 160, tradeDays: 60 }), term = await startTerminal(M.files), env = envFor(term.url, dir); Object.assign(process.env, env); fs.mkdirSync(path.join(dir, 'tables')); Object.assign(env, { OPENROUTER_API_KEY: 'k'.repeat(20), SCREENER_TABLE_ASK_USD: '1' });
const none = { only: [], sectors: [], industries: [], indices: [], groups: [], cap_from: null, cap_to: null, value_from: null, price_from: null, radar: [] }, blank = { answer: 'screen', language: 'id', note: '', logic: 'all', need: 1, conditions: [], stocks: none, rank: null, like: null, question: '', choices: [], missing: [] }; let told = '', reply: object = {};
const V = createService(loadConfig(env), { poll: false, modelFetch: async (u, o) => { if (String(u).endsWith('/models')) return new Response('{"data":[]}'); told = JSON.parse(String(o!.body)).messages.filter((m: any) => m.role === 'user').map((m: any) => m.content).join('\n---\n'); return new Response(JSON.stringify({ provider: 'P', choices: [{ message: { content: JSON.stringify(reply) }, finish_reason: 'stop' }], usage: { prompt_tokens: 9, completion_tokens: 9, cost: .001 } })) } });
await new Promise<void>(ok => V.server.listen(0, '127.0.0.1', () => ok())); const base = `http://127.0.0.1:${(V.server.address() as AddressInfo).port}`; after(async () => { await V.close(); await term.close(); fs.rmSync(dir, { recursive: true, force: true }) }); await V.look(); let who = 0;
const C = (i: string, op: string, v: number | null, x: object = {}) => ({ i, f: 'n1', op, v, v2: null, within: null, set: [], broker: null, second: null, pick: null, tf: 'daily', change: 0, average_of: null, ...x });
const ask = async (q: string, conditions: object[], more: object = {}, language = 'id') => { reply = { ...blank, conditions, language }; const r = await fetch(`${base}/v1/ask`, { method: 'POST', headers: { 'x-screener-table-key': KEY, 'x-screener-owner': String(++who).padStart(16, 'd') }, body: JSON.stringify({ q, ...more }) }), b = await r.json() as any; assert.equal(r.status, 200, JSON.stringify(b)); return b };
const S = V.screener()!, cat = JSON.parse(fs.readFileSync(path.join(import.meta.dirname, '../catalog.json'), 'utf8')), prompt = systemPrompt(cat, S), takes = (c: object) => { try { read({ ...blank, conditions: [{ ...C('', '', null), ...c }] } as never, cat, S); return true } catch (e) { return !(e instanceof Refused) } }, heard = (q: string) => heardIn(q, prompt, S, cat, takes);

test('a trader\'s word is told with a filter the table takes, right before the question; one the rules or a topic hold is left to them, and an indicator the question names goes first', async () => {
  await ask('saham yang smart money-nya masuk', [C('FL34', 'above', 0)]); assert.match(told, /^\[Traders' words in the question, where it screens by them: "smart money": \{"i":"FL34","f":"n1"\}, the side and the number as the question says\. .*goes before these\.\]\n/); assert.ok(told.endsWith('smart money-nya masuk'));
  // of the model's own text: "jenuh jual" and "bandar" in what words usually mean, "mantul" of a topic, "ritel ... beli" by its parts in one line
  for (const q of ['saham jenuh jual', 'bandar lagi ngapain', 'saham yang mantul', 'ritel beli apa', 'saham yang RSI-nya di bawah 30', 'golden cross']) assert.deepEqual(heard(q), [], q);
  await ask('saham yang RSI-nya di bawah 30', [C('I13', 'below', 30)]); assert.ok(!told.includes('Traders'));
  assert.deepEqual(heard('RSI 70 ke atas, udah pucuk').map(x => x.said), [], 'RSI is what it is read by, and stands in the question'); assert.deepEqual(heard('saham CUAN').length, 0);
  // over a chart its own words are told, not these
  const t = 'T000'; await ask('tandai saat smart money masuk', [C('FL34', 'above', 0)], { on: { t, tf: 'daily' } }); assert.ok(told.includes("[Traders' words in the question: ") && !told.includes('where it screens by them'));
});
test('every word of the dictionary that is told has a filter the table takes, and one that is a kind of stock its own', () => {
  const form = new Set(Object.keys((SCHEMA as any).properties.conditions.items.properties)); let n = 0; for (const t of TERMS_ALL) for (const w of heard(`saham yang ${t.as[0]}`).filter(x => x.t === t)) { n++; for (const x of w.xs) assert.ok(takes(x.c.op ? x.c : { ...x.c, op: 'above', v: S.ind(x.i).f.find(f => f.k === x.c.f)!.kind === 'number' ? 0 : null }), `${t.w}: ${JSON.stringify(x.c)}`); for (const x of w.xs) assert.deepEqual(Object.keys(x.c).filter(k => !form.has(k)), [], `${t.w}: a field the model's form has not, which it would leave out without a word (ERRORS M1741)`); if (t.l) assert.deepEqual(w.xs[0].c, t.l, t.w) }
  assert.ok(n > 90, `${n} words`); const first = (q: string) => heard(q)[0].xs[0].c; assert.deepEqual(first('saham gorengan'), { i: 'I31', f: 'n1', op: 'above', average_of: 'all', by: '1.5x' }); assert.deepEqual(first('saham weak hands'), { i: 'FL56', f: 'n1', set: ['group=Retail'], op: 'below', v: 0 }); assert.deepEqual(first('saham yang ATH'), { i: 'new_high', f: 's1', set: ['line=Price', 'period=1 year'], op: 'is' });
  // a figure that never goes below nothing is above its own average, not above nothing, which every stock is
  assert.deepEqual(heard('saham yang ditampung').flatMap(x => x.xs).find(x => x.i === 'FL47')?.c, { i: 'FL47', f: 'n1', op: 'above', past: 'average' }); assert.ok(!heard('saham yang ditampung')[0].xs.some(x => x.i === 'FL23'), 'the table keeps no average of it');
});
test('a word that may mean several things says which was taken and offers the others; one with no figure of its own says what comes closest; a plain one says nothing', async () => {
  const a = await ask('saham yang smart money-nya masuk', [C('FL34', 'above', 0)]); assert.match(a.note, /^"smart money" dibaca sebagai Institutions − retail; bisa juga Top buyers − sellers, Foreign net, 3 markets atau Big-money buying\.$/); assert.deepEqual(a.next.id, ['Pakai Top buyers − sellers saja', 'Pakai Foreign net, 3 markets saja']); assert.equal(a.next.en.length, 2);
  const b = await ask('stocks with a shakeout', [C('FL59', 'above', 0, { f: 'n2' })], {}, 'en'); assert.match(b.note, /^There is no figure of "shakeout"; the nearest is Aggressive net, by day\.$/); assert.equal(b.next, undefined);
  const c = await ask('saham yang sideways', [C('I07', 'below', 20)]); assert.equal(c.note, ''); assert.equal(c.next, undefined); const d = await ask('cari yang ada smart money', [C('I13', 'below', 30)]); assert.equal(d.note, '', 'read by something else: nothing is said of it');
});
