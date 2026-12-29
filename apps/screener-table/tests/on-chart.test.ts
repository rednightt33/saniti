/* A question asked over a chart (src/on-chart.ts, EXEC UD1034): which stock it is about, what the model is told, and the days of its chart, read by the page over all the candles it has: the same days and figures the service tells of its last 21. */
import assert from 'node:assert/strict'; import fs from 'node:fs'; import os from 'node:os'; import path from 'node:path'; import type { AddressInfo } from 'node:net'; import { after, test } from 'node:test';
import { overChart as daysOver, type ChartData, type DaysRead } from '../../edge-bff/ai_screener/src/over-days.ts';
import { flowRows } from '../../edge-bff/terminal/src/calc/flow.ts';
import { setLogSink } from '../../screener-worker/src/log.ts';
import { loadConfig } from '../src/config.ts';
import { createService } from '../src/server.ts';
import { market } from './market.ts';
import { KEY, envFor, startTerminal } from './terminal.ts';

setLogSink(() => {}); const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'screener-chart-')), M = market({ stocks: 3, brokerDays: 60 }), term = await startTerminal(M.files), env = envFor(term.url, dir); Object.assign(process.env, env); fs.mkdirSync(path.join(dir, 'tables')); Object.assign(env, { OPENROUTER_API_KEY: 'k'.repeat(20), SCREENER_TABLE_ASK_USD: '1' });
const none = { sectors: [], industries: [], indices: [], groups: [], cap_from: null, cap_to: null, value_from: null, price_from: null, radar: [] }, sent: any[] = [], replies: any[] = [], said = (x: object) => ({ answer: 'stock', stock: null, language: 'id', note: '', logic: 'all', need: 1, conditions: [], stocks: none, rank: null, like: null, question: '', choices: [], missing: [], ...x });
const S = createService(loadConfig(env), { poll: false, modelFetch: async (u, o) => { if (String(u).endsWith('/models')) return new Response('{"data":[]}'); sent.push(JSON.parse(String(o!.body))); return new Response(JSON.stringify({ provider: 'P', choices: [{ message: { content: JSON.stringify(replies.length > 1 ? replies.shift() : replies[0]) }, finish_reason: 'stop' }], usage: { prompt_tokens: 9, completion_tokens: 9, cost: .001 } })) } });
await new Promise<void>(ok => S.server.listen(0, '127.0.0.1', () => ok())); const base = `http://127.0.0.1:${(S.server.address() as AddressInfo).port}`; after(async () => { await S.close(); await term.close(); fs.rmSync(dir, { recursive: true, force: true }) }); await S.look();
let who = 0; const post = async (p: string, body: object) => { const r = await fetch(base + p, { method: 'POST', headers: { 'x-screener-table-key': KEY, 'x-screener-owner': String(++who).padStart(16, 'c') }, body: JSON.stringify(body) }); return { status: r.status, body: await r.json() as any } };
const T = 'T000', on = { t: T, tf: 'daily' }, ask = async (q: string, xs: object[], more: object = {}) => { replies.splice(0, 9, ...xs.map(said)); const n = sent.length, r = await post('/v1/ask', { q, on, ...more }); assert.equal(r.status, 200, JSON.stringify(r.body)); return { ...r.body, calls: sent.length - n, told: sent.at(-1).messages.at(-1).content as string, first: sent[n]?.messages.at(-1).content as string } };
const C = (x: object) => ({ i: 'I13', f: 'n1', op: 'below', v: 45, v2: null, within: null, set: [], broker: null, second: null, pick: null, tf: 'daily', change: 0, average_of: null, ...x });

test('the stock of the chart is the one asked about: left empty it is taken, another one that the question does not name is asked for once more', async () => {
  const a = await ask('support dan resistance di mana?', [{ part: 'levels' }]); assert.deepEqual([a.kind, a.stock, a.part, a.calls, a.beside], ['stock', T, 'levels', 1, undefined]); assert.match(a.first, new RegExp(`^\\[Asked over the chart of ${T} .*daily candles\\..*\\]\\nsupport dan resistance di mana\\?$`));
  // the answers above were of another stock; the chart has moved on
  const turns = [{ q: 'T001 gimana?', stock: 'T001' }], b = await ask('kalau resistance-nya?', [{ stock: 'T001', part: 'levels' }, { stock: T, part: 'levels' }], { turns }); assert.deepEqual([b.stock, b.calls], [T, 2]); assert.match(b.told, /names no stock.*right is stock "T000", wrong is "T001"/); assert.deepEqual([(await ask('siapa yang akumulasi?', [{ part: 'brokers' }], { turns })).stock, sent.length > 0], [T, true]);
  // a code in small letters may be a stock: asked once more, and left empty again it is the chart's
  const d = await ask('t001 gimana?', [{ part: 'why' }]); assert.equal(d.stock, T); assert.equal((await ask('siapa yang jual di sini?', [{ part: 'brokers' }])).calls, 1);
  // one that is named goes before the chart
  const c = await ask('T001 kenapa naik?', [{ stock: 'T001', part: 'why' }]); assert.deepEqual([c.stock, c.calls], ['T001', 1]);
});
test('a list of the whole market for a question that asks for none goes back once; one that asks for stocks is a list at once', async () => {
  const a = await ask('apakah RSI di bawah 45?', [{ answer: 'screen', conditions: [C({})] }, { answer: 'screen', conditions: [C({})], stocks: { ...none, only: [T] } }]); assert.equal(a.calls, 2); assert.match(a.told, /right is only \["T000"\].*wrong is only \[\]/); assert.deepEqual((a.ask ?? a.table?.ask).uni.only, [T]);
  const b = await ask('saham apa yang RSI di bawah 45?', [{ answer: 'screen', conditions: [C({})] }]); assert.deepEqual([b.kind, b.calls, b.ask.uni.only], ['screen', 1, []]);
  // it goes on from a list above
  const c = await ask('yang di atas 40 aja', [{ answer: 'screen', conditions: [C({ op: 'between', v: 40, v2: 45 })] }], { turns: [{ q: 'saham apa yang RSI di bawah 45?', ask: b.ask }] }); assert.equal(c.calls, 1);
});
test('its candles and the days picked on it are read where the question names no others', async () => {
  const D = M.days, picked = { ...on, from: D.at(-9), to: D.at(-3) }, a = await ask('siapa broker yang paling banyak akumulasi di sini?', [{ part: 'brokers' }], { on: picked }); assert.deepEqual([a.over, a.facts.brokers.from, a.facts.brokers.to, a.facts.brokers.days], [`${D.at(-9)}..${D.at(-3)}`, D.at(-9), D.at(-3), 7]); assert.match(a.first, new RegExp(`picked ${D.at(-9)} to ${D.at(-3)}`));
  assert.equal((await ask('siapa yang akumulasi 5 hari terakhir?', [{ part: 'brokers', over: '5' }], { on: picked })).over, '5'); assert.equal((await ask('support di mana?', [{ part: 'levels' }], { on: { t: T, tf: '1h' } })).facts.candles, '1h'); assert.equal((await ask('support harian di mana? timeframe daily', [{ part: 'levels' }], { on: { t: T, tf: '1h' } })).facts.candles, 'daily');
  // candles that are not here: the day's
  assert.equal((await ask('resistance di mana?', [{ part: 'levels' }], { on: { t: T, tf: '5m' } })).facts.candles, 'daily');
  for (const [x, f] of [[{ t: 'NOPE', tf: 'daily' }, 'on.t'], [{ t: T }, 'on.tf'], [{ ...on, from: '2026-13-01', to: '2026-12-01' }, 'on.from'], [{ ...on, from: '2026-12-02', to: '2026-12-01' }, 'on.to'], ['T000', 'on']] as const) { const r = await post('/v1/ask', { q: 'support?', on: x }); assert.equal(r.status, 400, JSON.stringify(x)); assert.match(JSON.stringify(r.body), new RegExp(`"${f.replace('.', '\\.')}"`)) }
});
test('the days a condition held are read over the whole chart by the page, with the service\'s own figures: every number of the catalog', async () => {
  const cat = JSON.parse(fs.readFileSync(path.join(import.meta.dirname, '../catalog.json'), 'utf8')), own = M.own(T), P = M.prices[T], dates = P.map(r => r[0] as string), at = new Map(dates.map((d, k) => [d, k])), candles = (P: any[][]) => ({ dates: P.map(r => r[0] as string), o: P.map(r => r[1]), h: P.map(r => r[2]), l: P.map(r => r[3]), c: P.map(r => r[4]), v: P.map(r => r[5]) }), chart: ChartData = { ...candles(P), index: candles(M.prices.IHSG), rows: flowRows(own.rows, dates.length, d => at.get(d) ?? -1), trade: own.trade };
  const all = cat.indicators.flatMap((i: any) => i.f.filter((f: any) => f.kind === 'number').map((f: any) => ({ i: i.id, f: f.k, p: Object.fromEntries(i.p.map((q: any) => [q.k, q.d])) }))), again = async (cs: any[]) => { const out: any[] = []; for (let k = 0; k < cs.length; k += 10) { const r = await post('/v1/ask/again', { charts: true, turns: cs.slice(k, k + 10).map(c => ({ kind: 'days', stock: T, ask: { conds: [{ id: 'a', op: 'gt', v: -1e9, ...c }] } })) }); assert.equal(r.status, 200, JSON.stringify(r.body)); out.push(...r.body.answers) } return out };
  let told = 0, none = 0; const off: string[] = []; for (const [n, x] of (await again(all)).entries()) { if (x.kind !== 'days' || !x.read || !x.found.days.length) { none++; continue } const name = `${all[n].i}.${all[n].f}`, mine = daysOver(x.read as DaysRead, chart); if (!mine) { off.push(`${name}: not read`); continue }
    const v = new Map(mine.on.map(o => [dates[o.k], o.v.a])); for (const d of x.found.days) { const y = v.get(d.day), z = d.v.a; if (y == null || Math.abs(y - z) > 1e-4 * Math.max(1e-3, Math.abs(z))) { off.push(`${name} ${d.day}: ${z} here, ${y} on the page`); break } } told++; assert.ok(mine.on.length >= x.found.days.length, name) }
  assert.deepEqual(off, []); assert.ok(told > 100, `${told} told, ${none} without days`);
});
test('lines and signals have their days there too, though the service keeps none of them', async () => {
  const P = M.prices[T], dates = P.map(r => r[0] as string), chart: ChartData = { dates, o: P.map(r => r[1]), h: P.map(r => r[2]), l: P.map(r => r[3]), c: P.map(r => r[4]), v: P.map(r => r[5]) }, a = await ask('tandai hari harga menembus ke atas MA20', [{ answer: 'days', conditions: [C({ i: 'I01', f: 'l1', op: 'crosses_above', v: null, within: 1, set: ['period=20'] })] }]);
  assert.deepEqual([a.kind, a.calls, a.found.days.length], ['days', 1, 0]); const x = daysOver(a.read, chart)!, c = P.map(r => r[4] as number), ma = (k: number) => k < 19 ? NaN : c.slice(k - 19, k + 1).reduce((s, y) => s + y, 0) / 20, mine = c.flatMap((y, k) => k > 19 && y > ma(k) && c[k - 1] <= ma(k - 1) ? [k] : []); assert.ok(mine.length > 2); assert.deepEqual(x.on.map(o => o.k), mine);
  // what a chart cannot be read by is refused as ever, with the way out
  const r = await ask('tandai hari RSI termasuk 10 terendah', [{ answer: 'days', conditions: [C({ op: 'lowest', v: 10 })] }]); assert.equal(r.kind, 'unread'); assert.match(r.told, /ranking is of the newest day only|A ranking/);
  // on a chart of an hour a condition of prices is read on its candles, one of brokers on the days
  const h = await ask('tandai RSI di bawah 30', [{ answer: 'days', conditions: [C({ v: 30 })] }], { on: { t: T, tf: '1h' } }), f = await ask('tandai asing beli', [{ answer: 'days', conditions: [C({ i: 'fnet', op: 'above', v: 0, set: ['window=1 day'] })] }], { on: { t: T, tf: '1h' } }); assert.deepEqual([h.read.tf, f.read.tf], ['1h', 'daily']);
});
test('a name the Terminal shows and the dictionary has not is told beside the question; an answer that says it took it for something else goes back once', async () => {
  const net = { i: 'FL11', op: 'above', v: 1, set: ['window=1 day'] }, own = { ...net, i: 'FL58' }, note = 'Net ratio dibaca sebagai net buying asing.', q = 'tandai hari net ratio di atas 1%';
  const a = await ask(q, [{ answer: 'days', stock: T, note, conditions: [C(net)] }, { answer: 'days', stock: T, conditions: [C(own)] }]); assert.match(a.first, /\[Names EDGE shows: "net ratio" is FL58 \(Aggressive buys − sells\)\. Where the question means that figure, use it\.\]\n/); assert.equal(a.calls, 2); assert.match(a.told, /"net ratio" is the name EDGE shows for FL58.*Right: "i":"FL58".*wrong: another indicator/); assert.equal(a.ask.conds[0].i, 'FL58');
  // a second answer that says the same stands; so does another indicator without such a note, and what is called not in the data goes back too
  assert.equal((await ask(`${q}?`, [{ answer: 'days', stock: T, note, conditions: [C(net)] }])).calls, 2); assert.equal((await ask(`${q} ya`, [{ answer: 'days', stock: T, conditions: [C(net)] }])).calls, 1); assert.equal((await ask(`${q} dong`, [{ answer: 'cannot', missing: ['Net Ratio'] }, { answer: 'days', stock: T, conditions: [C(own)] }])).kind, 'days');
  // a word to search by is no name: "net sell" is rupiah or percent, as the rules say; several indicators of one name are all named
  assert.doesNotMatch((await ask('asing net sell berapa hari?', [{ part: 'sides' }])).first, /Names EDGE shows/); assert.match((await ask('HAKA nya gimana?', [{ part: 'sides' }])).first, /"haka" is one of FL58, FL59/);
});
test('an event is marked on its own day, not on the days after it; a time the question names says how far back', async () => {
  const cross = { i: 'macross', f: 's1', op: 'is', v: null, set: ['pair=5 and 20'] }, a = await ask('tandai kapan golden cross MA5 sama MA20', [{ answer: 'days', stock: T, conditions: [C(cross)] }]);
  assert.deepEqual([a.read.conds[0].how.n, a.read.conds[0].back, a.words.conds[0].text], [1, undefined, 'SMA golden cross 5 and 20']);
  const P = M.prices[T], N = P.length, c = P.map(r => Number(r[4])), sma = (n: number, i: number) => c.slice(i - n + 1, i + 1).reduce((s, y) => s + y, 0) / n, days = Array.from({ length: N }, (_, i) => i).filter(i => i > 20 && sma(5, i) > sma(20, i) && sma(5, i - 1) <= sma(20, i - 1)), chart: ChartData = { dates: P.map(r => r[0] as string), o: P.map(r => +r[1]), h: P.map(r => +r[2]), l: P.map(r => +r[3]), c, v: P.map(r => +r[5]) };
  assert.ok(days.length > 1 && days.length < N / 5, String(days.length)); assert.deepEqual(daysOver(a.read as DaysRead, chart)!.on.map(y => y.k), days);
  // "dalam 10 hari": of an event and of a number, the newest ten candles and no others
  const b = await ask('golden cross MA5 sama MA20 dalam 60 hari ini kapan?', [{ answer: 'days', stock: T, conditions: [C({ ...cross, within: 10 })] }]); assert.deepEqual([b.read.conds[0].how.n, b.read.conds[0].back], [1, 10]); assert.deepEqual(daysOver(b.read as DaysRead, chart)!.on.map(y => y.k), days.filter(k => k >= N - 10)); assert.match(b.words.conds[0].text, /in the last 10 days/);
  const e = await ask('hari RSI di atas 1 dalam 10 hari?', [{ answer: 'days', stock: T, conditions: [C({ op: 'above', v: 1, within: 10 })] }]); assert.deepEqual([e.read.conds[0].how.w, e.read.conds[0].back], [undefined, 10]); const on10 = daysOver(e.read as DaysRead, chart)!; assert.deepEqual([on10.on.map(y => y.k), on10.from], [Array.from({ length: 10 }, (_, k) => N - 10 + k), N - 10]);
});
