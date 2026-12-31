/* The traders' words of a question asked over no chart (EXEC UD1057, src/heard.ts): which of them the model is told of, with a filter the table answers; that what its own text says of a word stands; and what the person is told where a word may
   mean several things. */
import assert from 'node:assert/strict'; import fs from 'node:fs'; import os from 'node:os'; import path from 'node:path'; import type { AddressInfo } from 'node:net'; import { after, test } from 'node:test';
import { setLogSink } from '../../screener-worker/src/log.ts';
import { SCHEMA, read, systemPrompt } from '../src/chat.ts';
import { loadConfig } from '../src/config.ts';
import { heardIn, readings } from '../src/heard.ts';
import { bareIn, isBare } from '../src/no-figure.ts';
import { TERMS_ALL, termsIn, toldTerms } from '../src/marks.ts';
import { Refused } from '../src/screen.ts';
import { createService } from '../src/server.ts';
import { market } from './market.ts';
import { KEY, envFor, startTerminal } from './terminal.ts';

setLogSink(() => {}); const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'screener-heard-')), M = market({ stocks: 24, brokerDays: 60, bars: 160, tradeDays: 60 }), term = await startTerminal(M.files), env = envFor(term.url, dir); Object.assign(process.env, env); fs.mkdirSync(path.join(dir, 'tables')); Object.assign(env, { OPENROUTER_API_KEY: 'k'.repeat(20), SCREENER_TABLE_ASK_USD: '1' });
const none = { only: [], sectors: [], industries: [], indices: [], groups: [], cap_from: null, cap_to: null, value_from: null, price_from: null, radar: [] }, blank = { answer: 'screen', language: 'id', note: '', logic: 'all', need: 1, conditions: [], stocks: none, rank: null, like: null, question: '', choices: [], missing: [] }; let told = '', reply: object = {}, then: object[] = [];
const V = createService(loadConfig(env), { poll: false, modelFetch: async (u, o) => { if (String(u).endsWith('/models')) return new Response('{"data":[]}'); told = JSON.parse(String(o!.body)).messages.filter((m: any) => m.role === 'user').map((m: any) => m.content).join('\n---\n'); return new Response(JSON.stringify({ provider: 'P', choices: [{ message: { content: JSON.stringify(then.shift() ?? reply) }, finish_reason: 'stop' }], usage: { prompt_tokens: 9, completion_tokens: 9, cost: .001 } })) } });
await new Promise<void>(ok => V.server.listen(0, '127.0.0.1', () => ok())); const base = `http://127.0.0.1:${(V.server.address() as AddressInfo).port}`; after(async () => { await V.close(); await term.close(); fs.rmSync(dir, { recursive: true, force: true }) }); await V.look(); let who = 0;
const C = (i: string, op: string, v: number | null, x: object = {}) => ({ i, f: 'n1', op, v, v2: null, within: null, set: [], broker: null, second: null, pick: null, tf: 'daily', change: 0, average_of: null, ...x });
const ask = async (q: string, conditions: object[], more: object = {}, language = 'id') => { reply = { ...blank, conditions, language }; const r = await fetch(`${base}/v1/ask`, { method: 'POST', headers: { 'x-screener-table-key': KEY, 'x-screener-owner': String(++who).padStart(16, 'd') }, body: JSON.stringify({ q, ...more }) }), b = await r.json() as any; assert.equal(r.status, 200, JSON.stringify(b)); return b };
const says = async (q: string, ...xs: object[]) => { then = xs.map(x => ({ ...blank, ...x })); const n = xs.length, b = await ask(q, []); return { ...b, calls: n - then.splice(0).length } };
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
  assert.ok(n > 90, `${n} words`); const first = (q: string) => heard(q)[0].xs[0].c; assert.deepEqual(first('saham buat scalping'), { i: 'I31', f: 'n1', op: 'above', average_of: 'all', by: '1.2x' }); assert.deepEqual(heard('saham gorengan'), [], 'EDGE has no figure of it (no-figure.ts)'); assert.deepEqual(first('saham yang ATH'), { i: 'new_high', f: 's1', set: ['line=Price', 'period=1 year'], op: 'is' });
  // a figure that never goes below nothing is above its own average, not above nothing, which every stock is
  assert.deepEqual(heard('saham yang ditampung').flatMap(x => x.xs).find(x => x.i === 'FL47')?.c, { i: 'FL47', f: 'n1', op: 'above', past: 'average' }); assert.ok(!heard('saham yang ditampung')[0].xs.some(x => x.i === 'FL23'), 'the table keeps no average of it');
});
test('a word that may mean several things says which was taken and offers the others; a plain one says nothing', async () => {
  const a = await ask('saham yang smart money-nya masuk', [C('FL34', 'above', 0)]); assert.match(a.note, /^"smart money" dibaca sebagai Institutions − retail; bisa juga Top buyers − sellers, Foreign net, 3 markets atau Big-money buying\.$/); assert.deepEqual(a.next.id, ['Pakai Top buyers − sellers saja', 'Pakai Foreign net, 3 markets saja']); assert.equal(a.next.en.length, 2);
  const c = await ask('saham yang sideways', [C('I07', 'below', 20)]); assert.equal(c.note, '"sideways" dibaca sebagai ADX.', 'what a word was taken for is always told (ERRORS M1748)'); assert.equal(c.next, undefined); const d = await ask('cari yang ada smart money', [C('I13', 'below', 30)]); assert.equal(d.note, '', 'read by something else: nothing is said of it');
});
test('a word EDGE has no figure of: the model is told, a list by its nearest indicator or of the rest alone goes back once and then is no list; questions that can be asked instead stand under the one sentence (EXEC UD1060)', async () => {
  const bare = TERMS_ALL.filter(isBare), at = (q: string) => bareIn(q, t => S.at(t) >= 0).map(x => x.said); assert.ok(bare.length > 30 && bare.every(t => heard(`saham yang ${t.as[0]}`).length === 0)); for (const t of bare) assert.deepEqual(at(`saham yang ${t.as[0]}`), [t.as[0]], t.w);
  // everyday words that something can be found by are no word of traders: the end of a year is a date
  for (const q of ['saham yang naik sejak akhir tahun lalu', 'asing jual saat naik', 'saham yang naik berkali lipat setahun ini', 'saham yang sideways', 'saham bank']) assert.deepEqual(at(q), [], q);
  const choices = ['saham gorengan yang lagi sideways', 'Saham yang lagi sideways', 'Saham gorengan yang murah', 'Saham yang volumenya melonjak', 'RSI di bawah 30', 'Saham bank'].map(title => ({ title, detail: '' })), no = { answer: 'cannot', missing: ['gorengan'], note: 'Tidak ada angkanya.', choices }, q = 'saham gorengan yang lagi sideways', side = C('I07', 'below', 20);
  const a = await says(q, no); assert.deepEqual([a.kind, a.note, a.missing, a.calls], ['cannot', '', ['gorengan'], 1]); assert.deepEqual(a.next.id, ['Saham yang lagi sideways', 'Saham yang volumenya melonjak', 'RSI di bawah 30'], 'none that holds the word again, three at most');
  assert.match(told, /^\[There is no figure of "gorengan" here\. .*for example by ATR in Percent or Volume spike\.\]\n/m);
  // its nearest indicator in its place; the rest alone with a word on it; both times
  for (const [k, x] of [{ conditions: [C('I31', 'above', 5), side] }, { conditions: [side], note: 'Gorengan tidak ada di kamus.' }, { conditions: [side], missing: ['gorengan'] }].entries()) { const b = await says(`${q} ${k}`, x, x); assert.deepEqual([b.kind, b.missing, b.calls], ['cannot', ['gorengan'], 2], JSON.stringify(x)); assert.match(told, /answer: There is no figure of "gorengan" here\. Right: .*Wrong: .*write the same answer again/) }
  // told once, the model answers as it should; where the question says itself what it takes the word for, its second answer stands. A word used for something else gets the fixed sentence too: a model that insists is no reason to show a list in its place (ERRORS M1748)
  assert.equal((await says(`${q} dong`, { conditions: [side] }, no)).kind, 'cannot'); assert.equal((await says('gorengan, maksudnya ATR in Percent di atas 5', { conditions: [C('I31', 'above', 5)] }, { conditions: [C('I31', 'above', 5)] })).kind, 'screen'); assert.equal((await says('saham yang RSI di bawah 90, buat spring cleaning', { conditions: [C('I13', 'below', 90)] }, { conditions: [C('I13', 'below', 90)] })).kind, 'cannot');
});
test('a word of buying or selling says only the side: beside a buyer it is no hint of a figure that cannot be of that buyer; a word of something else stays (EXEC UD1082)', () => {
  const of = (q: string) => heardIn(q, prompt, S, cat, () => true).map(x => [x.said, x.xs[0].i]);
  for (const q of ['domestik lagi buang saham apa', 'ritel buang barang di saham apa', 'YP lagi buang saham apa', 'institusi nampung saham apa']) assert.deepEqual(of(q), [], q);
  assert.deepEqual(of('saham yang lagi dibuang').map(x => x[1]), ['FL58'], 'nobody named'); assert.ok(of('asing beli saham yang lagi sideways').some(x => x[0] === 'sideways'), 'no word of buying');
});
test('where the question names the buyer, a word of buying is not told as one of several readings; alone it is (ERRORS M1810)', () => {
  const told = (q: string, conds: object[]) => readings(heardIn(q, prompt, S, cat, () => true), { conds } as never, 'id', i => S.ind(i).n)?.note ?? '';
  for (const [q, i] of [['asing net sell 20 hari', 'fnet'], ['broker ritel net sell, investor domestik net buy', 'FL11'], ['YP borong saham apa', 'FL11']]) assert.equal(told(q, [{ i }]), '', q);
  assert.match(told('saham yang net sell 20 hari', [{ i: 'FL11' }]), /^"net sell" dibaca sebagai .*; bisa juga /);
});
test('a share asked for is told as a share, not as a count alone', async () => {
  const a = await ask('berapa persen saham yang RSI-nya di bawah 90?', [C('I13', 'below', 90)]), n = a.answer; assert.equal(a.note, `${n.match} dari ${n.eligible} saham, yaitu ${(100 * n.match / n.eligible).toFixed(1).replace('.', ',')}%.`); assert.equal((await ask('saham yang naik lebih dari 5 persen', [C('chg_1d_pct', 'above', 5)])).note, '');
});
test('a word that says no side is of the side the question says beside it, one of its own indicator; a side of something else is not its own (ERRORS M1950)', () => {
  const by = (q: string) => termsIn(q, () => false).map(t => t.i![0]); const up = 'FL903.s3!', down = 'FL903.s4!', out = 'I64.s1!', fell = 'I64.s2!';
  for (const [q, ...xs] of [['absorption menembus band bawah bollinger', down], ['absorption menembus bollinger bawah', down], ['absorption menembus lower band', down], ['absorption tembus bollinger band bawah', down], ['spike absorption di band bawah', down], ['lonjakan absorption di bawah band', down], ['absorption spike below the lower band', down], ['absorption menembus band atas', up], ['absorption menembus upper bollinger', up], ['absorption menembus band', up], ['lonjakan absorption', up],
    ['breakout ke bawah', fell], ['tembus ke bawah', fell], ['jebol ke atas', out], ['breakout ke atas', out], ['jebol', fell], ['breakout ke atas atau breakout ke bawah', out, fell]]) assert.deepEqual(by(q), xs, q);
  for (const [q, x] of [['saham breakout di bawah 1000', out], ['absorption menembus bollinger dan harga di bawah MA20', up], ['pantul dari support ke atas', 'I64.n2-'], ['harga di support di atas 1000', 'I64.n2-']]) assert.equal(by(q)[0], x, q);
// what the model is told of it: beside a chart always; of a list of stocks not where the question names the indicator itself, for then its own dictionary tells it
  assert.match(toldTerms(termsIn('tandai absorption menembus band bawah bollinger', () => false)), /i "FL903", f "s4", op "is"/); assert.match(toldTerms(termsIn('tandai absorption menembus band atas', () => false)), /i "FL903", f "s3", op "is"/); assert.deepEqual(heard('saham yang absorption menembus band bawah bollinger'), []); assert.deepEqual(heard('saham breakout ke bawah').map(x => x.xs[0].c.f), heard('saham breakdown').map(x => x.xs[0].c.f));
});
