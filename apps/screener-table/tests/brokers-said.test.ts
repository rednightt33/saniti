/* What the program reads of brokers and days in a question itself, and says once (EXEC UD1161, ERRORS M2013): several brokers in a ranking are one buyer, any number of days is taken as it is said, and a word has one meaning however it is spelt. The shortest stretch a named broker is told over in
   many stocks is the connector's alone (given.ts). */
import assert from 'node:assert/strict'; import fs from 'node:fs'; import os from 'node:os'; import path from 'node:path'; import type { AddressInfo } from 'node:net'; import { after, test } from 'node:test';
import { setLogSink } from '../../screener-worker/src/log.ts';
import { read, systemPrompt } from '../src/chat.ts';
import { loadConfig } from '../src/config.ts';
import { toldBuyers } from '../src/gives.ts';
import { heardIn, toldHeard } from '../src/heard.ts';
import { TERMS_ALL, namesIt } from '../src/marks.ts';
import { daysSaid } from '../src/said-in.ts';
import { Refused } from '../src/screen.ts';
import { createService } from '../src/server.ts';
import { LEAST_DAYS, rowOf, withClients } from '../src/sums.ts'; import { readCatalog } from '../src/build.ts'; import { withPatterns } from '../src/patterns.ts';
import { market } from './market.ts';
import { KEY, envFor, startTerminal } from './terminal.ts';

setLogSink(() => {}); const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'screener-brokers-said-')), M = market({ stocks: 24, brokerDays: 60, bars: 160, tradeDays: 60 }), term = await startTerminal(M.files), env = envFor(term.url, dir); Object.assign(process.env, env); fs.mkdirSync(path.join(dir, 'tables')); Object.assign(env, { OPENROUTER_API_KEY: 'k'.repeat(20), SCREENER_TABLE_ASK_USD: '1' });
const none = { only: [], sectors: [], industries: [], indices: [], groups: [], cap_from: null, cap_to: null, value_from: null, price_from: null, radar: [] }, blank = { answer: 'screen', language: 'id', note: '', logic: 'all', need: 1, conditions: [], stocks: none, rank: null, like: null, question: '', choices: [], missing: [] }; let told = '', then: object[] = [];
const V = createService(loadConfig(env), { poll: false, modelFetch: async (u, o) => { if (String(u).endsWith('/models')) return new Response('{"data":[]}'); told = JSON.parse(String(o!.body)).messages.at(-1).content; return new Response(JSON.stringify({ provider: 'P', choices: [{ message: { content: JSON.stringify(then.shift()) }, finish_reason: 'stop' }], usage: { prompt_tokens: 9, completion_tokens: 9, cost: .001 } })) } });
await new Promise<void>(ok => V.server.listen(0, '127.0.0.1', () => ok())); const base = `http://127.0.0.1:${(V.server.address() as AddressInfo).port}`; after(async () => { await V.close(); await term.close(); fs.rmSync(dir, { recursive: true, force: true }) }); await V.look(); let who = 0;
const call = async (at: string, body: object) => { const r = await fetch(base + at, { method: 'POST', headers: { 'x-screener-table-key': KEY, 'x-screener-owner': String(++who).padStart(16, 'e') }, body: JSON.stringify(body) }); return { status: r.status, body: await r.json() as any } };
const says = async (q: string, ...xs: object[]) => { then = xs.map(x => ({ ...blank, ...x })); const r = await call('/v1/ask', { q }); assert.equal(r.status, 200, JSON.stringify(r.body)); assert.equal(then.length, 0, `asked again: ${q}`); return r.body };
const S = V.screener()!, W = S.flows!, cat = withClients(withPatterns(readCatalog() as any) as any) as any, prompt = systemPrompt(cat, S), C = { f: 'n1', v2: null, within: null, set: [], broker: null, second: null, pick: null, tf: 'daily', change: 0, average_of: null }, takes = (c: object) => { try { read({ ...blank, conditions: [{ ...C, op: 'above', v: 0, ...c }] } as never, cat, S); return true } catch (e) { return !(e instanceof Refused) } };
const line = (q: string) => toldBuyers(q, S, cat, takes), RANK = (x: object) => ({ i: 'FL23', f: 'n1', set: ['who=One broker', 'window=3 days'], broker: 'YP+CC+PD', tf: 'daily', change: 0, order: 'highest', count: 5, ...x });
/** what brokers bought less what they sold in a stock on the newest n days, in Rp B: the days of the broker file added up by hand */
const sum = (codes: string[], t: string, n: number) => codes.reduce((s, c) => s + ['F', 'D'].reduce((y, k) => y + W.daily([`${c} ${k}`], t, Array.from({ length: n }, (_, d) => W.day(d)!)).reduce((z: number, v) => z + (v ?? 0), 0), 0), 0) / 1e9;

test('"paling banyak dibeli YP, CC dan PD 3 hari terakhir": one ranking of the three added up, over three days and no other number, in one call', async () => {
  const q = 'saham yang paling banyak dibeli YP, CC dan PD 3 hari terakhir', r = await says(q, { rank: RANK({}) }); assert.ok(told.startsWith('[YP, CC, PD: a ranking goes by one figure, so they are added up as one there, said in note. What they bought on balance, in rupiah: {"i":"FL23","f":"n1","set":["who=One broker","window=3 days"],"broker":"YP+CC+PD"}. '), told.slice(0, 300));
  const want = S.stocks().map(([t]) => [t, sum(['YP', 'CC', 'PD'], t, 3)] as const).sort((a, b) => b[1] - a[1]).slice(0, 5), got = r.answer.rows.map((x: any) => [x.t, x.cells.rank.v]); assert.deepEqual(got.map((x: any) => x[0]), want.map(x => x[0])); got.forEach((x: any, k: number) => assert.ok(Math.abs(x[1] - want[k][1]) < 1e-3 * Math.max(1, Math.abs(want[k][1])), `${x} ${want[k]}`));
  assert.match(JSON.stringify(r.words.rank), /3 days/); assert.ok(!/5 days/.test(JSON.stringify(r.words.rank)));
});
test('any number of days of net buying is taken as it is said, whoever buys; a figure that is no such sum keeps the lengths of the catalog', async () => {
  for (const [i, set, broker] of [['fnet', [], null], ['FL11', [], null], ['FL11', ['who=One broker'], 'YP'], ['FL11', ['who=Institutions', 'clients=Foreign'], null], ['FL23', ['who=One broker'], 'CC'], ['FL56', ['group=Retail', 'board=Regular market'], null]] as const) for (const n of [1, 3, 7, 13]) {
    const a = read({ ...blank, conditions: [{ ...C, i, op: 'above', v: 0, set: [...set, `window=${n} day${n > 1 ? 's' : ''}`], broker }] } as never, cat, S).ask, p = S.ind(i).p.find((q: any) => q.k === 'window')! as any, own = p.o.some((o: any) => o.t === `${n} day${n > 1 ? 's' : ''}`); assert.equal(a.conds[0].x?.window, own ? undefined : n, `${i} ${n}`); assert.ok(S.screen(a).total >= 0) }
  // as long as the catalog's own choice it is the catalog's own figure
  const at = (set: string[]) => S.column(read({ ...blank, conditions: [{ ...C, i: 'fnet', op: 'above', v: 0, set }] } as never, cat, S).ask.conds[0]).v, [d5, d6, d7] = [5, 6, 7].map(n => at([`window=${n} days`])); S.stocks().forEach(([t]) => { const k = S.at(t), one = (n: number) => W.daily([rowOf('Regular', 'F')], t, Array.from({ length: n }, (_, d) => W.day(d)!)).reduce((z: number, v) => z + (v ?? 0), 0) / 1e9; for (const [v, n] of [[d5, 5], [d6, 6], [d7, 7]] as const) assert.ok(Math.abs(v[k] - one(n)) < 1e-3 * Math.max(1, Math.abs(one(n))), `${t} ${n}: ${v[k]} ${one(n)}`) });
  for (const i of ['FL24', 'FL22']) assert.throws(() => read({ ...blank, conditions: [{ ...C, i, op: 'above', v: 0, set: ['window=3 days'] }] } as never, cat, S), /no choice "3 days"/);
  for (const [q, n] of [['dibeli YP 3 hari terakhir', 3], ['dalam tiga hari', 3], ['2 minggu terakhir', 10], ['seminggu ini', 5], ['5 hari berturut-turut', null], ['3 hari lalu', null], ['5 hari dan 10 hari', null], ['3 bulan terakhir', null]] as const) assert.equal(daysSaid(q), n, q);
});
test('of the connector a named broker in many stocks is told over five days or more, as before; on EDGE\'s own page over any', async () => {
  const d3 = `${W.day(2)}..${W.day(0)}`, few = { i: 'FL23', set: ['who=One broker'], broker: 'YP' }; for (const x of [{ ...few, dates: d3 }, { ...few, set: ['who=One broker', 'window=3 days'] }]) {
    const r = await call('/v1/said', { figures: [x] }); assert.deepEqual([r.status, r.body.error?.field.split('.')[0]], [400, 'figures[0]'], JSON.stringify(r.body).slice(0, 200)); assert.match(r.body.error.message, new RegExp(`${LEAST_DAYS} (?:trading )?days or more`)); assert.equal((await call('/v1/said', { by: ['sector'], figures: [x] })).status, 400) }
  // a table of kinds of one's own has no figure of the broker, and its condition names the stocks all the same
  for (const more of [{ dates: d3 }, { set: ['who=One broker'], dates: `${W.day(5)}..${W.day(0)}`, minus: { ...few, dates: `${W.day(5)}..${W.day(1)}` } }]) { const r = await call('/v1/said', { by: ['case'], conditions: [{ ...few, ...more, op: 'above', v: 0 }, { i: 'I13', op: 'above', v: 50, case: 'High' }, { i: 'I13', op: 'below', v: 50, case: 'Low' }] }); assert.equal(r.status, 400, JSON.stringify(r.body).slice(0, 300)); assert.match(r.body.error.message, new RegExp(`${LEAST_DAYS} (?:trading )?days or more`)) }
  // of fewer days ten names and no figure
  const f = await call('/v1/said', { rank: { ...few, set: ['who=One broker', 'window=3 days'], order: 'highest', count: 20 } }); assert.equal(f.status, 200, JSON.stringify(f.body)); const r = await call('/v1/said/screen', f.body.ask); assert.equal(r.body.answer.rows.length, 10); assert.ok(!('rank' in r.body.answer) || r.body.answer.rows.every((x: any) => x.cells.rank?.v == null));
  // on the page: as dates, as a condition of each, by sector
  const a = await says('saham yang dibeli YP dan CC 3 hari terakhir', { conditions: ['YP', 'CC'].map(broker => ({ ...C, i: 'FL23', op: 'above', v: 0, set: ['who=One broker'], broker, dates: d3 })) }); assert.ok(told.startsWith('[YP, CC: each a condition or a figure of its own. ')); const want = S.stocks().map(x => x[0]).filter(t => sum(['YP'], t, 3) > 0 && sum(['CC'], t, 3) > 0).sort(); assert.deepEqual(a.answer.rows.map((x: any) => x.t).sort(), want);
  const g = await says('sektor yang paling dibeli YP 3 hari terakhir', { answer: 'table', table: { shape: 'groups', by: 'sector', figures: [{ i: 'FL23', f: 'n1', set: ['who=One broker', 'window=3 days'], broker: 'YP' }], order: 'highest' } }); assert.equal(g.kind, 'table'); assert.ok(g.data.rows.length > 0);
});
test('the line says what the question is of, and nothing of net buying where it asks for something else', () => {
  for (const [q, has, not] of [['saham yang dibeli YP', /one broker\. What they bought .*over the usual 5 days: .*"window=5 days"/, /added up/], ['yang paling banyak dijual YP 2 minggu terakhir', /What they sold on balance, in rupiah and below 0: .*"window=10 days"/, /bought/], ['saham yang diborong gabungan YP dan CC', /added up as one, said in note.*"broker":"YP\+CC"/, /ranking/], ['saham yang dibeli YP sejak 1 Desember', /over the days the question says: \{"i":"FL23","f":"n1","set":\["who=One broker"\]/, /window/], ['dibeli YP dan CC, investor asing, 5 hari', /with "clients=Foreign" where their foreign clients are meant/, /added up/]] as const) { assert.match(line(q), has, q); assert.doesNotMatch(line(q), not, q) }
  for (const q of ['YP rugi di saham apa saja', 'harga rata-rata beli YP dan CC di T001', 'saham yang dibeli YP 5 hari berturut-turut', 'YP itu broker apa?', 'kapan YP beli T001']) { assert.match(line(q), /^\[YP(?:, CC)?: (?:a broker|brokers)\. Figures that take one broker: /, q); assert.doesNotMatch(line(q), /on balance/, q) }
  assert.doesNotMatch(prompt + line('saham yang paling banyak dibeli YP dan CC'), /one broker each/);
});
test('a word spelt otherwise than in the model\'s own text is told as that word, never with a second meaning', () => {
  const heard = (q: string) => heardIn(q, prompt, S, cat, takes), named = (w: string) => cat.indicators.some((i: any) => namesIt(w, i)), /** the model's own text says what it is, not an indicator's name */ inRules = (w: string) => !heard(`saham yang ${w}`).length && !named(w); let n = 0;
  for (const t of TERMS_ALL) if (inRules(t.as[0])) for (const a of t.as.slice(1)) for (const x of heard(`saham yang ${a}`).filter(y => y.t === t)) { assert.equal(x.is, t.as[0], `"${a}" has a meaning of its own beside "${t.as[0]}"`); assert.ok(toldHeard([x]).includes(`"${x.said}" is "${t.as[0]}"`)); n++ } assert.ok(n > 60, String(n));
  assert.equal(heard('saham yang uptren')[0].is, 'uptrend'); assert.equal(heard('saham yang bo')[0].is, 'breakout');
});
