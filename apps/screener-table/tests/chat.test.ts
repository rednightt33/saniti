/* The AI Screener's reading of a question (src/chat.ts, src/model.ts), without a model and without a table: what the model writes becomes the request the page sends, a wrong answer is refused in the
   model's own names with the way out, tried once more, and never more than that. */
import { proper } from '../src/names.ts';
import assert from 'node:assert/strict'; import fs from 'node:fs'; import http from 'node:http'; import path from 'node:path'; import type { AddressInfo } from 'node:net'; import { test } from 'node:test';
import { WhichStock, stockOf, MAX_TURNS, SCHEMA, dictionary, question, read, systemPrompt, lost, slip, tell, unset, type Said } from '../src/chat.ts';
import { MODELS, ModelError, callModel, callSoon, type Message, type Reply } from '../src/model.ts';
import { withPatterns } from '../src/patterns.ts';
import { nearly, Refused, Screener } from '../src/screen.ts';

const cat = withPatterns(JSON.parse(fs.readFileSync(path.join(import.meta.dirname, '../catalog.json'), 'utf8'))) as any, day = JSON.parse(fs.readFileSync(path.join(import.meta.dirname, '../src/series.json'), 'utf8')).day, frame = { through: '2026-12-23', per_year: 1765, window: 1500 };
const rows = [['AAAA', 'Financials', 'Banks', ['LQ45', 'IDX30'], ['PRAJOGO-PANGESTU']], ['BBBB', 'Energy', 'Coal', ['LQ45'], []], ['CCCC', 'Properties & Real Estate', 'Real Estate Management & Development', [], []]].map(([ticker, sector, industry, indices, groups]) => ({ ticker, name: ticker, sector, industry, indices, groups, remarks: [] }));
const S = new Screener({ file: { id: 'names', meta: { rows, same: {}, waiting: {}, empty: [], day, frames: { '4h': frame, '1h': frame, '15m': frame }, brokers: [{ code: 'YP', name: 'Broker YP' }], lists: [{ kind: 'KONGLO', code: 'PRAJOGO-PANGESTU', name: 'Prajogo Pangestu' }] } }, at: new Map(rows.map((r, k) => [r.ticker, k])), keys: () => cat.indicators.map((i: any) => `${i.id}.n1`), width: () => 21, read: () => null } as any, cat);
const C = (x: Record<string, unknown>) => ({ i: 'I13', f: 'n1', op: 'below', v: 30, v2: null, within: null, set: [], broker: null, second: null, pick: null, tf: 'daily', change: 0, average_of: null, ...x }), none = { sectors: [], industries: [], indices: [], groups: [], cap_from: null, cap_to: null, value_from: null, price_from: null, radar: [] };
const said = (x: Record<string, unknown> = {}): Said => ({ answer: 'screen', language: 'id', note: '', logic: 'all', need: 1, conditions: [], stocks: none, rank: null, what: [], question: '', choices: [], missing: [], ...x }) as any, get = (x: Record<string, unknown>) => read(said(x), cat, S).ask;
const no = (x: Record<string, unknown>, field: string, words: RegExp) => { try { get(x) } catch (e) { assert.ok(e instanceof Refused, String(e)); assert.equal(e.field, field, e.message); assert.match(e.message, words); return } assert.fail(`${field} was taken`) };

test('the words of the dictionary become the places of the catalog', () => {
  const c = (x: Record<string, unknown>) => get({ conditions: [C(x)] }).conds[0], opt = (i: string, p: string, t: string) => cat.indicators.find((q: any) => q.id === i).p.find((q: any) => q.k === p).o.findIndex((o: any) => o.t === t);
  assert.deepEqual([c({}).op, c({}).v, c({}).p.period], ['lt', 30, opt('I13', 'period', '14')]); assert.equal(c({ set: ['Period = 21'] }).p.period, opt('I13', 'period', '21')); assert.equal(c({ set: ['period=14*'] }).p.period, opt('I13', 'period', '14')); assert.equal(c({ tf: '4h' }).tf, '4h');
  assert.deepEqual([c({ op: 'between', v: 40, v2: 60 }).op, c({ op: 'crosses_above', within: 3 }).op, c({ op: 'crosses_above', within: 3 }).n, c({ op: 'crosses_above' }).n], ['bt', 'xu', 3, 5]);
  const line = c({ i: 'I01', f: 'l2', op: 'crosses_above', v: 5, within: 20, set: ['period=50'], second: '200' }); assert.deepEqual([line.op, line.v, line.n, line.two], ['xu', null, 20, opt('I01', 'period', '200')]);
  // a choice copied with what the dictionary notes beside it
  assert.equal(c({ i: 'FL23', op: 'above', v: 5, set: ['who=One broker {figure in Rp B, needs broker}'], broker: 'YP' }).p.who, opt('FL23', 'who', 'One broker')); assert.equal(c({ set: ['period=14* {x}'] }).p.period, opt('I13', 'period', '14'));
  // a code alone says which broker setting is meant
  const yp = c({ i: 'FL23', op: 'above', v: 5, set: ['window=10 days'], broker: 'yp' }); assert.deepEqual([yp.br, yp.p.who], ['YP', opt('FL23', 'who', 'One broker')]);
  const flag = c({ i: 'cp_bullish_flag', f: 's1', op: 'is', v: null, within: 9, pick: 'confirmed', tf: '1h' }); assert.deepEqual([flag.op, flag.pick, flag.n, flag.tf], ['in', 'confirmed', 1, '1h']); assert.equal(c({ i: 'hammer', f: 's1', op: 'is', v: null, within: 2 }).n, 2);
});
test('groups, a group\'s average and a ranking', () => {
  assert.deepEqual(get({ stocks: { ...none, industries: ['banks'], groups: ['Prajogo Pangestu'], indices: ['lq45'], cap_from: 10, value_from: 5 } }).uni, { only: [], idx: ['LQ45'], sec: [], ind: ['Banks'], grp: ['PRAJOGO-PANGESTU'], cap: [10, null], adv: 5, price: null, stale: false, brk: false, radar: {}, radar_min: null, radar_day: 0, liquid: false });
  const avg = (a: string) => get({ conditions: [C({ v: 5, average_of: a })] }).conds[0]; assert.deepEqual([avg('industry:Banks').avg, avg('industry:Banks').v], [{ k: 'ind', n: 'Banks' }, null]); assert.deepEqual(avg('own sector').avg, { k: 'own_sec', n: '' }); assert.deepEqual(avg('all').avg, { k: 'all', n: '' }); assert.deepEqual(avg('group: prajogo pangestu').avg, { k: 'grp', n: 'PRAJOGO-PANGESTU' });
  const r = get({ rank: { i: 'fnet', f: 'n1', set: ['window=20 days'], broker: null, tf: 'daily', change: 0, order: 'highest', count: 5 } }).rank!; assert.deepEqual([r.c.i, r.dir, r.n], ['fnet', 'high', 5]);
});
test('what cannot be read is refused by the names the model wrote, with the way out', () => {
  no({ conditions: [C({ i: 'RSI' })] }, 'conditions[0].i', /I13 for RSI/); no({ conditions: [C({ f: 'rsi' })] }, 'conditions[0].f', /n1 number "RSI"/); no({ conditions: [C({}), C({ op: 'is' })] }, 'conditions[1].op', /above, below, between or outside/); no({ conditions: [C({ set: ['period=15'] })] }, 'conditions[0].set[0]', /7 \| 9 \| 14 \| 21 \| 28/);
  no({ conditions: [C({ set: ['length=14'] })] }, 'conditions[0].set[0]', /period: 7/); no({ conditions: [C({ v: null })] }, 'conditions[0].v', /Send the number/); no({ conditions: [C({ op: 'crosses_above', within: 60 })] }, 'conditions[0].within', /1 \(today\) to 20/); no({ conditions: [C({ i: 'fnet', op: 'above', tf: '1h' })] }, 'conditions[0].tf', /daily/);
  no({ conditions: [C({ i: 'FL23', set: ['who=One broker'] })] }, 'conditions[0].broker', /YP/); no({ conditions: [C({ i: 'I01', f: 'l2', op: 'above' })] }, 'conditions[0].second', /the slow one in second/); no({ conditions: [C({ average_of: 'industry:Bank' })] }, 'conditions[0].average_of', /Banks/); no({ conditions: [C({ average_of: 'the banks' })] }, 'conditions[0].average_of', /"industry:Banks"/);
  no({ conditions: [C({ op: 'between', average_of: 'all' })] }, 'conditions[0].op', /above \("gt"\) or below/); no({ stocks: { ...none, sectors: ['Tech'] } }, 'stocks.sectors[0]', /exactly as it is written/); no({ rank: { i: 'hammer', f: 's1', set: [], broker: null, tf: 'daily', change: 0, order: 'highest', count: 5 } }, 'rank.f', /kind number/); no({}, 'conditions', /asks nothing/);
});
test('a screen told back to the model is read as the same screen', () => {
  for (const x of [{ conditions: [C({ set: ['period=21'], tf: '4h' }), C({ i: 'cp_double_bottom', f: 's1', op: 'is', v: null, pick: 'awaiting' })], logic: 'any' }, { conditions: [C({ i: 'I01', f: 'l2', op: 'crosses_below', v: null, within: 7, set: ['period=20'], second: '100' }), C({ v: null, average_of: 'own industry' })], stocks: { ...none, sectors: ['Energy'], cap_from: 50, cap_to: 200, radar: [{ list: 'S1', level: 'Strict', days: '2' }] } },
    { conditions: [C({ i: 'FL23', op: 'outside', v: -5, v2: 5, set: ['window=10 days'], broker: 'YP', change: 5 })], rank: { i: 'I33', f: 'n1', set: ['period=60'], broker: null, tf: '1h', change: 0, order: 'lowest', count: 3 } }]) { const a = get(x); assert.deepEqual(read(said(tell(a, cat) as any), cat, S).ask, a) }
});
test('the Radar: in any of its lists, in at least so many, in every one; told back the same', () => {
  const R = (radar: unknown[], radar_min?: number | null) => get({ stocks: { ...none, radar, ...(radar_min === undefined ? {} : { radar_min }) } }), one = (list: string, level = 'Standard', days = '') => ({ list, level, days }), n = cat.radar.length, back = (a: any) => tell(a, cat).stocks;
  let a = R([one('any')], 1); assert.equal(Object.keys(a.uni.radar).length, n); assert.equal(a.uni.radar_min, 1); assert.deepEqual([back(a).radar, back(a).radar_min], [[one('any')], 1]); assert.equal(R([one('any')]).uni.radar_min, 1); assert.equal(R([one('any')], null).uni.radar_min, 1); assert.equal(R([one('Any')], 2).uni.radar_min, 2);
  // a list without the level asked keeps its own; every list at once is told by its lists
  a = R([one('any', 'Strict', 'new')], 1); assert.equal(a.uni.radar.S8?.l ?? 'Standard', 'Standard'); assert.equal(a.uni.radar.S1.l, 'Strict'); assert.equal(a.uni.radar.S1.run, 'new'); a = R([one('S1'), one('S7')], null); assert.equal(a.uni.radar_min, null); assert.deepEqual(back(a).radar, [one('S1'), one('S7')]);
  a = R([one('S1'), one('S7')], 1); assert.equal(a.uni.radar_min, 1); assert.deepEqual(read(said({ stocks: { ...none, ...back(a) } }), cat, S).ask, a); assert.throws(() => R([one('S1')], 3), (e: any) => e.field === 'stocks.radar_min' && /1 to 1, null for every one, or 0/.test(e.message)); assert.equal(R([one('S1')], 1).uni.radar_min, null);
});
test('the sector or the industry of a stock is the table\'s own, also as the average compared with; a stock that is not here is asked about', () => {
  assert.deepEqual(get({ conditions: [C({})], stocks: { ...none, sectors: ['of BBBB'] } }).uni.sec, ['Energy']); assert.deepEqual(get({ conditions: [C({})], stocks: { ...none, industries: ['of @aaaa', 'Coal'] } }).uni.ind, ['Banks', 'Coal']); assert.deepEqual(get({ conditions: [C({ v: null, average_of: 'industry:of AAAA' })] }).conds[0].avg, { k: 'ind', n: 'Banks' });
  assert.throws(() => get({ conditions: [C({})], stocks: { ...none, sectors: ['of ZZZZ'] } }), WhichStock); no({ conditions: [C({})], stocks: { ...none, indices: ['of BBBB'] } }, 'stocks.indices[0]', /There is no "of BBBB"/);
});
test('an amount taken into the wrong unit is refused with the number to write; one that is right, left out or no amount is not', () => {
  const at = (q: string, x: Record<string, unknown>, language: 'id' | 'en' = 'id') => slip(q, get(x), cat, language), net = (v: number) => ({ conditions: [C({ i: 'fnet', op: 'below', v })] }), cap = (from: number) => ({ conditions: [C({})], stocks: { ...none, cap_from: from } });
  assert.match(at('asing jual lebih dari 1,5 triliun', net(-1.5))!.message, /"1,5 triliun" is 1500 in Rp B, the unit of this figure; -1.5 was written. Write -1500/); assert.equal(at('asing jual lebih dari 1,5 triliun', net(-1.5))!.field, 'conditions[0].v'); assert.equal(at('asing jual lebih dari 1,5 triliun', net(-1500)), null);
  assert.match(at('market cap di atas 500 miliar', cap(500))!.message, /is 0.5 in Rp T/); assert.equal(at('market cap di atas 500 miliar', cap(.5)), null);
  // M is miliar in an Indonesian question, million in an English one
  assert.equal(at('net asing > 10 M', net(10)), null); assert.match(at('net asing > 10 M', net(.01))!.message, /is 10 in Rp B/); assert.equal(at('foreign net above 500M', net(.5), 'en'), null); assert.match(at('foreign net above 500M', net(500), 'en')!.message, /is 0.5 in Rp B/);
  // left out, of another figure, or two amounts of which one is the other's thousandfold
  assert.equal(at('laba di atas 1 triliun, RSI di bawah 30', { conditions: [C({})] }), null); assert.equal(at('RSI di 15m', { conditions: [C({ v: 15 })] }), null); assert.equal(at('net asing di atas 1 miliar, market cap di atas 1 triliun', { conditions: [C({ i: 'fnet', op: 'above', v: 1 })], stocks: { ...none, cap_from: 1 } }), null);
});
test('a stock the question names and the screen holds nowhere is asked for once; a second answer without it stands', async () => {
  const at = (q: string, x: Record<string, unknown>) => lost(q, said(x), get(x), S), rank = { ...C({ i: 'fnet' }), order: 'highest', count: 1 };
  assert.deepEqual(at('net buy asing BBBB berapa?', { rank }), ['BBBB']); assert.deepEqual(at('net buy asing BBBB berapa?', { rank, stocks: { ...none, only: ['BBBB'] } }), []); assert.deepEqual(at('RSI di bawah AAAA', { conditions: [C({ v: null, value_of: 'AAAA' })] }), []); assert.deepEqual(at('sesektor dengan BBBB, RSI di bawah 30', { conditions: [C({})], stocks: { ...none, sectors: ['of BBBB'] } }), []);
  // capitals throughout, no stock of ours, small letters
  assert.deepEqual(at('SAHAM AAAA RSI DI BAWAH 30', { conditions: [C({})] }), []); assert.deepEqual(at('MACD dan LQ45, ZZZZ, aaaa', { conditions: [C({})] }), []);
  const sent: any[] = [], answers = [said({ rank }), said({ rank, stocks: { ...none, only: ['BBBB'] } })], ask = (xs: any[]) => question('net buy asing BBBB berapa?', [], cat, S, async m => { sent.push(m); return { text: JSON.stringify(xs[sent.length - 1]), cut: false, ms: 1, tokens: { in: 1, cached: 0, out: 1 }, usd: 0, provider: '' } });
  let r = await ask(answers); assert.equal(r.calls.length, 2); assert.match(r.refused[0], /stocks.only: The question names BBBB, and the screen does not/); assert.deepEqual((r.result as any).ask.uni.only, ['BBBB']);
  sent.length = 0; r = await ask([answers[0], answers[0]]); assert.equal(r.result.kind, 'screen'); assert.equal(r.calls.length, 2);
});
test('a ranking by an indicator a condition has with settings names its own; none at all is asked for once', async () => {
  const c = (x: Record<string, unknown> = {}) => C({ i: 'FL11', op: 'above', v: 0, ...x }), rank = (x: Record<string, unknown> = {}) => ({ ...C({ i: 'FL11' }), order: 'highest', count: 10, ...x }), at = (x: Record<string, unknown>) => unset(said(x), cat);
  assert.match(at({ conditions: [c({ set: ['who=Domestic'] })], rank: rank() })!.message, /usual settings \(.*who=Foreign.*with who=Domestic\..*set \["who=Domestic"\]/); assert.match(at({ conditions: [c({ set: ['who=One broker'], broker: 'AD' })], rank: rank() })!.message, /broker "AD"/);
  for (const x of [{ conditions: [c({ set: ['who=Domestic'] })], rank: rank({ set: ['who=Foreign'] }) }, { conditions: [c()], rank: rank() }, { conditions: [C({ i: 'I13', set: ['period=7'] })], rank: rank() }, { conditions: [c({ set: ['who=Domestic'] })] }]) assert.equal(at(x), null);
  const sent: any[] = [], bad = said({ conditions: [c({ set: ['who=Domestic'] })], rank: rank() }), r = await question('domestik beli gede-gedean', [], cat, S, async m => { sent.push(m); return { text: JSON.stringify(bad), cut: false, ms: 1, tokens: { in: 1, cached: 0, out: 1 }, usd: 0, provider: '' } });
  assert.equal(r.calls.length, 2); assert.match(r.refused[0], /^rank.set: /); assert.equal(r.result.kind, 'screen');
});
test('a part joined by atau is a group, what is left out a list, what is not so is_not; told back the same', () => {
  const A = (group: string | null, x: Record<string, unknown> = {}) => C({ group, ...x }), gs = (x: Record<string, unknown>) => { const a = get(x); return [a.logic, a.conds.map(c => c.g ?? '')] };
  assert.deepEqual(gs({ conditions: [C({}), A('a'), A('a', { v: 20 })] }), ['all', ['', 'g1', 'g1']]); assert.deepEqual(gs({ conditions: [A('B'), A('b', { v: 20 }), A('c'), A('c', { v: 20 })] }), ['all', ['g1', 'g1', 'g2', 'g2']]); assert.deepEqual(gs({ logic: 'any', conditions: [A('a'), A('a', { v: 20 }), C({ v: 80 })] }), ['any', ['g1', 'g1', '']]);
  // one group for the whole screen says "any of them", however the screen was joined; a letter on one alone, or the word null, says nothing
  assert.deepEqual(gs({ logic: 'any', conditions: [A('a'), A('a', { v: 20 })] }), ['any', ['', '']]); assert.deepEqual(gs({ conditions: [A('a'), A('a', { v: 20 })] }), ['any', ['', '']]); assert.deepEqual(gs({ conditions: [A('a'), C({ v: 20 })] }), ['all', ['', '']]); assert.deepEqual(gs({ conditions: [A('null'), A('null', { v: 20 })] }), ['all', ['', '']]);
  const without = (...xs: string[]) => get({ conditions: [C({})], stocks: { ...none, without: xs } }).uni.not; assert.deepEqual(without('industry:Banks', 'sector:of BBBB', 'stock:aaaa'), { ind: ['Banks'], sec: ['Energy'], only: ['AAAA'] }); assert.equal(without(), undefined);
  no({ stocks: { ...none, without: ['Banks'] } }, 'stocks.without[0]', /a kind and a name/); no({ stocks: { ...none, without: ['industry:Bnks'] } }, 'stocks.without[0]', /There is no "Bnks"/); no({ conditions: [C({})], stocks: { ...none, industries: ['Banks'], without: ['industry:Banks'] } }, 'stocks.without', /asked for and left out at once/); assert.throws(() => without('stock:ZZZZ'), WhichStock);
  const x = get({ conditions: [C({ i: 'macross', f: 's1', op: 'is_not', v: null, within: 5 })] }).conds[0]; assert.deepEqual([x.op, x.n], ['out', 5]); no({ conditions: [C({ op: 'is_not' })] }, 'conditions[0].op', /a number: above, below/);
  assert.equal(get({ stocks: { ...none, radar: [{ list: 'any', level: 'Standard', days: '' }], radar_min: 0 } }).uni.radar_min, 0);
  const a = get({ conditions: [C({}), A('a'), A('a', { v: 20 }), C({ i: 'macross', f: 's1', op: 'is_not', v: null, within: 5 })], stocks: { ...none, without: ['industry:Banks', 'stock:BBBB'], radar: [{ list: 'any', level: 'Standard', days: '' }], radar_min: 0 } }), t = tell(a, cat); assert.deepEqual(t.conditions.map(c => c.group), [null, 'a', 'a', null]); assert.deepEqual(t.stocks.without, ['industry:Banks', 'stock:BBBB']); assert.deepEqual(read(said(t as any), cat, S).ask, a);
});
test('sectors and industries together are the stocks of any of them; an industry narrows its own sector', () => {
  const rows = [['A', 'Financials', 'Banks'], ['B', 'Financials', 'Insurance'], ['C', 'Infrastructures', 'Toll roads'], ['D', 'Energy', 'Coal'], ['E', 'Energy', 'Oil'], ['F', 'Industrials', 'Holding'], ['G', 'Energy', 'Holding']].map(([ticker, sector, industry]) => ({ ticker, sector, industry })), of = (sec: string[], ind: string[]) => { const f = (Screener.prototype as any).trades.call({ rows }, sec, ind); return rows.filter(f).map(r => r.ticker).join('') };
  assert.deepEqual([of([], []), of(['Financials'], []), of([], ['Coal', 'Banks'])], ['ABCDEFG', 'AB', 'AD']);
  assert.equal(of(['Infrastructures'], ['Banks']), 'AC'); assert.equal(of(['Energy'], ['Coal']), 'D'); assert.equal(of(['Energy', 'Infrastructures'], ['Coal']), 'CD'); assert.equal(of(['Energy'], ['Holding']), 'G'); assert.equal(of(['Infrastructures'], ['Holding']), 'CFG'); assert.equal(of(['Energy', 'Infrastructures'], ['Coal', 'Banks']), 'ACD');
});
test('an indicator chosen with @ has a name in words, without brackets', () => {
  const names = cat.indicators.map((i: any) => proper(i)); assert.deepEqual(names.filter((n: string) => /[()]/.test(n)), []);
  const by = (id: string) => proper(cat.indicators.find((i: any) => i.id === id)); assert.deepEqual(['I13', 'I01', 'I04', 'I05', 'I07', 'I25', 'I43', 'I06'].map(by), ['Relative Strength Index', 'Simple Moving Average', 'Hull Moving Average', 'Kaufman Adaptive Moving Average', 'Average Directional Index', 'Percentage Price Oscillator', 'Volume Weighted Average Price', 'MACD']); assert.equal(by('hammer'), 'Hammer');
});
test('a stock by its code, by the letters its company is called by, or asked about', () => {
  const xs = [['WIIM', 'Pt Wismilak Inti Makmur Tbk'], ['BBCA', 'Bank Central Asia Tbk'], ['PWON', 'Pakuwon Jati Tbk'], ['WIFI', 'Solusi Sinergi Digital Tbk']], T = { at: (t: string) => xs.findIndex(x => x[0] === t), name: (t: string) => xs.find(x => x[0] === t)![1], guess: (w: string) => xs.filter(x => nearly(x[0], w)) } as any, asks = (x: string, heard: string) => { try { stockOf(x, T, heard); return null } catch (e) { assert.ok(e instanceof WhichStock); return [e.word, e.near.map(y => y[0])] } };
  assert.equal(stockOf(' wiim ', T), 'WIIM'); assert.equal(stockOf('WIM', T, 'WIM di mana'), 'WIIM'); assert.equal(stockOf('BCA', T, 'bca'), 'BBCA'); assert.equal(stockOf('BBCA', T, 'RSI di atas BCA'), 'BBCA'); assert.equal(stockOf('PWON', T, 'saham Pakuwon'), 'PWON'); assert.equal(stockOf('PWON', T, 'yang mirip PWON, bukan PWN'), 'PWON');
  // a slip of the hand is asked about, whether the model wrote it as it is or put it right
  assert.deepEqual(asks('PWN', 'PWN di mana'), ['PWN', ['PWON']]); assert.deepEqual(asks('PWON', 'PWN di mana'), ['PWN', ['PWON']]); assert.deepEqual(asks('QQQQ', 'QQQQ'), ['QQQQ', []]);
});
test('the dictionary holds every indicator, every list and nothing a person did', () => {
  // an indicator the table has no figure of (its file was not published) is told as not in the data, not offered
  { const less = Object.assign(Object.create(Object.getPrototypeOf(S)), S, { has: (id: string) => !id.startsWith('pnl_') }) as Screener, x = dictionary(cat, less); assert.ok(!x.includes('\npnl_held | ') && !x.includes('## Broker profit & loss') && x.includes(' | Profit or loss on shares held')); assert.ok(x.includes('\nFL20 | ')) }
  const d = dictionary(cat, S), p = systemPrompt(cat, S); for (const i of cat.indicators) assert.ok(d.includes(`\n${i.id} | `), i.id); for (const w of ['Banks', 'PRAJOGO-PANGESTU', 'LQ45', 'YP Broker YP', 'P/E', 'S6D | ']) assert.ok(d.includes(w), w); assert.ok(p.endsWith(d)); /* 60,000 before the eighteen of Broker P&L, Sector Analysis and the Leaderboard (UD943) */ assert.ok(p.length < 71_500, `${p.length} characters: every question pays for them`);
});

const reply = (x: unknown, more: Partial<Reply> = {}): Reply => ({ text: typeof x === 'string' ? x : JSON.stringify(x), cut: false, ms: 5, tokens: { in: 1, cached: 0, out: 1 }, usd: .001, provider: 'x', ...more });
test('one call when the answer can be read; the refusal goes back once, then it is given up', async () => {
  const seen: Message[][] = [], asked = (xs: Reply[], turns: any[] = []) => question('q', turns, cat, S, async m => { seen.push([...m]); return xs.shift()! }, 'P');
  const good = said({ conditions: [C({})] }), bad = said({ conditions: [C({ set: ['period=15'] })] }); let a = await asked([reply('```json\n' + JSON.stringify(good) + '\n```')]); assert.equal(a.result.kind, 'screen'); assert.equal(a.calls.length, 1);
  seen.length = 0; a = await asked([reply(bad), reply(good)]); assert.equal(a.result.kind, 'screen'); assert.equal(a.calls.length, 2); assert.match(a.refused[0], /^conditions\[0\]\.set\[0\]: /); assert.deepEqual(seen[1].map(m => m.role), ['system', 'user', 'assistant', 'user']); assert.match(seen[1][3].content, /7 \| 9 \| 14/);
  a = await asked([reply('sorry'), reply('{"answer": "sc', { cut: true })]); assert.equal(a.result.kind, 'unread'); assert.equal(a.calls.length, 2); assert.match(a.refused[1], /cut off/); a = await asked([reply(said({ answer: 'ask', question: 'Yang mana?', choices: [{ title: 'A', detail: '' }] })), reply(said({ answer: 'ask', question: 'Yang mana?', choices: [{ title: 'A', detail: 'a' }, { title: 'B', detail: 'b' }] }))]); assert.deepEqual([a.result.kind, a.calls.length], ['ask', 2]);
  a = await asked([reply(said({ answer: 'cannot', language: 'en', missing: ['P/E'], note: 'Not here.' }))]); assert.deepEqual([a.result, a.language], [{ kind: 'cannot', missing: ['P/E'], note: 'Not here.' }, 'en']);
  // earlier turns: the newest few, each with the screen it gave
  seen.length = 0; const turn = { q: 'before', ask: get({ conditions: [C({})] }) }; await asked([reply(good)], [...Array(MAX_TURNS + 2).fill(turn), { q: 'unclear', said: 'Yang mana?' }]); assert.equal(seen[0].length, 2 + 2 * MAX_TURNS); assert.equal(JSON.parse(seen[0][2].content).conditions[0].i, 'I13'); assert.equal(JSON.parse(seen[0].at(-2)!.content).question, 'Yang mana?');
  // what a person took off by hand is said before the question that follows, and only there
  seen.length = 0; await asked([reply(good)], [{ ...turn, gone: ['MFI below 20', 'Radar: Heavy, Standard'] }]); assert.deepEqual(seen[0].filter(m => m.role === 'user').map(m => m.content), ['before', '[Taken off by hand from the screen above: MFI below 20; Radar: Heavy, Standard]\n[The screen above holds: RSI (Relative Strength Index)]\nq']);
  // the stocks it was narrowed to are in force as well
  seen.length = 0; await asked([reply(good)], [{ q: 'before', ask: get({ conditions: [C({})], stocks: { ...none, industries: ['Banks'], value_from: 10, radar: [{ list: 'S7', level: 'Standard', days: '' }] } }) }]); assert.match(seen[0].at(-1)!.content, /above holds: RSI \(Relative Strength Index\); stocks\.industries Banks; stocks\.value_from 10; stocks\.radar S7\]\nq$/);
  // nothing is in force after a list of stocks alone, or an answer that was no screen
  for (const t of [{ q: 'before', ask: get({ stocks: { ...none, industries: ['Banks'] } }) }, { q: 'x', said: 'Yang mana?' }]) { seen.length = 0; await asked([reply(good)], [t]); assert.equal(seen[0].at(-1)!.content, 'q') }
});
test('an answer that does not come for a while is asked for once more, and the first to come is taken', async () => {
  const [D, M] = MODELS, got: { level: unknown; stopped: boolean }[] = [], after = (ms: Record<string, number | 'fails'>[]) => { got.length = 0; return { url: 'x', key: 'k', timeoutMs: 400, fetch: ((_: unknown, o: RequestInit) => new Promise((ok, no) => {
    const b = JSON.parse(String(o.body)), n = got.push({ level: b.reasoning.effort ?? b.reasoning.enabled, stopped: false }) - 1, w = ms[n].ms; let done = false; o.signal!.addEventListener('abort', () => { got[n].stopped = !done; no(o.signal!.reason) });
    if (w === 'fails') ok(new Response('{}', { status: 400 })); else setTimeout(() => { done = true; ok(new Response(JSON.stringify({ choices: [{ message: { content: `"${n}"` }, finish_reason: 'stop' }], usage: {} }))) }, w) })) as typeof fetch } }, go = (c: any, m = D, l = 'high') => callSoon(c, m, l, [], SCHEMA, 40);
  // in time: one call
  let r = await go(after([{ ms: 5 }])); assert.deepEqual([r.reply.text, r.level, got.length], ['"0"', 'high', 1]);
  // late: the second, light, comes first and the first is given up; or the first comes after all
  r = await go(after([{ ms: 300 }, { ms: 20 }])); assert.deepEqual([r.reply.text, r.level, got.map(x => [x.level, x.stopped])], ['"1"', 'low', [['high', true], ['low', false]]]); assert.ok(r.reply.ms >= 55, 'the time the person waited');
  r = await go(after([{ ms: 70 }, { ms: 300 }])); assert.deepEqual([r.reply.text, r.level, got.map(x => x.stopped)], ['"0"', 'high', [false, true]]);
  // MiMo is asked again with its reasoning on; one that fails leaves the other; both late or failed is told
  r = await go(after([{ ms: 300 }, { ms: 20 }]), M, 'on'); assert.deepEqual(got.map(x => x.level), [true, true]); r = await go(after([{ ms: 90 }, { ms: 'fails' }])); assert.equal(r.reply.text, '"0"');
  await assert.rejects(go(after([{ ms: 'fails' }])), (e: any) => e.code === 'MODEL_REFUSED'); await assert.rejects(go(after([{ ms: 900 }, { ms: 900 }])), (e: any) => e.code === 'MODEL_TIMEOUT');
});
test('the call: what is sent, what comes back, and a failure by its kind', async () => {
  const got: any[] = [], turn: (() => [number, unknown])[] = [], srv = http.createServer((q, s) => { let b = ''; q.on('data', d => { b += d }); q.on('end', () => { got.push({ head: q.headers, body: JSON.parse(b) }); const [c, x] = turn.shift()!(); if (c) s.writeHead(c, { 'content-type': 'application/json' }).end(JSON.stringify(x)) }) }); await new Promise<void>(ok => srv.listen(0, '127.0.0.1', () => ok()));
  const c = { url: `http://127.0.0.1:${(srv.address() as AddressInfo).port}`, key: 'k', timeoutMs: 3000 }, fine = () => [200, { provider: 'P', choices: [{ message: { content: '{}' }, finish_reason: 'stop' }], usage: { prompt_tokens: 10, completion_tokens: 2, cost: .0004, prompt_tokens_details: { cached_tokens: 8 } } }] as [number, unknown], fails = async (code: string, ...xs: (() => [number, unknown])[]) => { turn.push(...xs); await assert.rejects(callModel(c, MODELS[0].id, 'low', [], SCHEMA), (e: any) => e instanceof ModelError && e.code === code && !e.message.includes(c.key + ' ')) };
  try {
    turn.push(fine); const r = await callModel(c, MODELS[0].id, 'low', [{ role: 'user', content: 'q' }], SCHEMA); assert.deepEqual([r.text, r.cut, r.tokens, r.usd, r.provider], ['{}', false, { in: 10, cached: 8, out: 2 }, .0004, 'P']); assert.equal(got[0].head.authorization, 'Bearer k'); assert.deepEqual(got[0].body.reasoning, { effort: 'low' }); assert.equal(got[0].body.response_format.json_schema.strict, true); assert.equal(got[0].body.provider.require_parameters, true); assert.match(got[0].body.session_id, /^screen-[0-9a-f]{16}$/);
    turn.push(fine); await callModel(c, MODELS[1].id, 'off', [], SCHEMA); assert.deepEqual(got[1].body.reasoning, { enabled: false }); turn.push(() => [503, {}], fine); assert.equal((await callModel(c, MODELS[0].id, 'low', [], SCHEMA)).text, '{}'); turn.push(() => [200, { error: { code: 502 } }], fine); assert.equal((await callModel(c, MODELS[0].id, 'low', [], SCHEMA)).text, '{}');
    await fails('MODEL_KEY', () => [401, {}]); await fails('MODEL_BUSY', () => [429, {}], () => [429, {}]); await fails('MODEL_REFUSED', () => [400, {}]); c.timeoutMs = 150; await fails('MODEL_TIMEOUT', () => [0, null]);
  } finally { srv.closeAllConnections(); srv.close() }
});
