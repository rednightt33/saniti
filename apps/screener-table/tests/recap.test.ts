/* One stock's flow in short and its three questions (src/recap.ts, src/usual.ts, apps/edge-bff/shared/flow-recap.ts; EXEC UD1184): who is buying, what they paid and whether they still hold are of the same brokers over the same days, each figure against one counted another way off the raw rows; the sentence says what its
   table says; a chip goes on without a model; nothing of it is to be had through the connector. */
import assert from 'node:assert/strict'; import fs from 'node:fs'; import os from 'node:os'; import path from 'node:path'; import { after, before, test } from 'node:test';
import '@edge-lab';
import { recapOf } from '../../edge-bff/shared/flow-recap.ts';
import { brokerColumns } from '../../edge-bff/backtest/src/core/datafile.ts';
import { setLogSink } from '../../screener-worker/src/log.ts';
import { buildTable, readCatalog, readSeries } from '../src/build.ts';
import { question, tellTable, type Result, type TableAsk } from '../src/chat.ts';
import { formOf } from '../src/chips.ts';
import { loadConfig } from '../src/config.ts';
import { Flows, updateFlows } from '../src/flows.ts';
import { Publication, type Docs } from '../src/publication.ts';
import { withPatterns } from '../src/patterns.ts';
import { LEADS } from '../src/recap-parts.ts';
import { Screener } from '../src/screen.ts';
import { Table } from '../src/table.ts';
import { tableOf, tabled } from '../src/tables.ts';
import { Questions } from '../src/ask.ts';
import { condOf } from '../src/facts.ts';
import { formOf as formOfConnector } from '../src/said.ts';
import { usualDays, usualRange } from '../src/usual.ts';
import { market } from './market.ts';
import { envFor, startTerminal } from './terminal.ts';

setLogSink(() => undefined); const cat = withPatterns(readCatalog() as any) as any, M = market({ stocks: 4, bars: 400, brokerDays: 160, tradeDays: 160 }), dir = fs.mkdtempSync(path.join(os.tmpdir(), 'screener-recap-')), T = M.stocks[0]; let term: Awaited<ReturnType<typeof startTerminal>>, S: Screener, open: { ex: string; type: string }[] = [];
const COLS = ['d', 'b', 'i', 'm', 'bv', 'sv', 'bl', 'sl', 'bf', 'sf'], rowsOf = (t: string) => { const r = M.own(t).rows; return brokerColumns([{ schema_version: 1, dataset: 'broker', ticker: t, columns: COLS, ...Object.fromEntries(COLS.map(k => [k, r.map(x => x[k])])) }] as never) as any };
before(async () => { term = await startTerminal(M.files); const pub = new Publication(loadConfig(envFor(term.url, dir)), readSeries().series), st = await pub.state(), docs = await pub.read(st, null) as Docs; await updateFlows(path.join(dir, 'flows'), pub.brokerDays(st), pub.classes, d => pub.readBrokerDays(st, d)); const b = await buildTable(docs, { dir, threads: 2 }); S = new Screener(new Table(b.file), cat); S.flows = new Flows(path.join(dir, 'flows')); S.one = { brokers: async (t: string) => ({ rows: rowsOf(t), trade: null, ...(open.length ? { open } : {}) }) } as never });
after(async () => { S?.table.close(); S?.flows?.close(); await term?.close(); fs.rmSync(dir, { recursive: true, force: true }) });

/** the three answers by hand: broker by broker, day by day */
function byHand(t: string, from: string) {
  const rows = M.own(t).rows.filter(r => r.m === 'Regular' && r.d >= from), days = [...new Set(rows.map(r => r.d as string))].sort(), by = [...new Set(rows.map(r => r.b as string))].map(b => { const own = rows.filter(r => r.b === b), s = (k: string) => own.reduce((a, r) => a + r[k], 0); let pos = 0; const held = days.map(d => pos = Math.max(0, pos + own.filter(r => r.d === d).reduce((a, r) => a + r.bl - r.sl, 0))); return { b, lots: s('bl') - s('sl'), net: s('bv') - s('sv'), bought: s('bv'), avg: s('bv') / s('bl') / 100, top: Math.max(...held), held: 100 * held.at(-1)! / Math.max(...held) } });
  const buyers = by.filter(x => x.lots > 0).sort((a, b) => b.lots - a.lots).slice(0, 3), left = [...by].sort((a, b) => b.top - a.top).slice(0, 3).filter(x => x.held < 50 && !buyers.includes(x)); return { buyers, left: left.slice(0, 2), foreign: rows.filter(r => r.i === 'Foreign').reduce((a, r) => a + r.bv - r.sv, 0) };
}
const near = (a: number | null, b: number, what: string) => assert.ok(a !== null && Math.abs(a - b) <= 1e-6 * Math.max(1, Math.abs(b)), `${what}: ${a}, not ${b}`), words = (x: string) => x.replace(/<\/?b>/g, ''), ask = (t = T) => S.ask({ conds: [], uni: { only: [t] } } as never);
const says = async (q: string, replies: object[], turns: any[] = []): Promise<{ result: Result; calls: number }> => { let n = 0; const r = await question(q, turns, cat, S, (async () => ({ text: JSON.stringify({ answer: 'stock', stock: null, part: 'all', over: null, what: [], note: '', logic: 'all', need: 1, where: null, conditions: [], stocks: { only: [], sectors: [], industries: [], indices: [], groups: [], without: [], cap_from: null, cap_to: null, value_from: null, price_from: null, radar: [], radar_min: null }, rank: null, table: null, measure: null, like: null, test: null, as_of: null, topics: [], same: false, columns: [], question: '', choices: [], missing: [], language: 'id', ...replies[Math.min(n++, replies.length - 1)] }), usd: 0, tokens: 1 })) as never) as any; return { result: r.result, calls: n } };

test('the three answers are of the same brokers since the same day, each as it is counted by hand off the rows', () => {
  let left = 0; for (const t of M.stocks) for (const back of [20, 63, 126]) { const from = M.days.at(-back)!, x = recapOf(rowsOf(t), { from, to: M.days.at(-1)! }), want = byHand(t, from); assert.deepEqual([x.buyers.map(b => b.code), x.left.map(b => b.code)], [want.buyers.map(b => b.b), want.left.map(b => b.b)], `${t} ${back}`); left += x.left.length;
    for (const [k, b] of [...x.buyers, ...x.left].entries()) { const w = [...want.buyers, ...want.left][k]; near(b.net, w.net, 'net'); near(b.avg, w.avg, 'paid'); near(b.held, w.held, 'held'); assert.equal(b.lots, w.lots) } near(x.foreign, want.foreign, 'foreign') } assert.ok(left > 0, 'one that left is among them');
});
test('without a word on the days it is three months, the same for the card of the brokers and for an average price, and those of the Broker P&L page where it has them', async () => {
  const r = usualRange(S), held = (S.table.file.meta as any).held?.['3m']; assert.equal(r.to, S.flows!.last); if (held) assert.ok(r.from >= held && S.flows!.places({ from: held, to: r.to }).length === r.sessions); assert.ok(r.sessions > 50 && r.sessions < 70, String(r.sessions)); assert.equal(usualDays(S), r.sessions);
  const { factsOf } = await import('../src/facts.ts'), { averageOf } = await import('../src/average.ts'); assert.equal(factsOf(S, T, 'brokers').brokers!.from, r.from); assert.equal(averageOf({ who: 'Foreign' }, S, '').days, r.sessions);
});
test('each question is the table of the same brokers, its own figures first, and the sentence says what stands in it', async () => {
  const HEADS = { buyers: ['Net', 'Avg buy', 'Still holds'], paid: ['Avg buy', 'Last vs avg buy', 'Net'], holding: ['Still holds', 'Last vs avg buy', 'Net'], flow: ['Net', 'Avg buy', 'Last vs avg buy', 'Still holds'] } as const;
  for (const t of M.stocks.slice(0, 3)) for (const lead of LEADS) { const { result } = await says('x', [{ stock: t, part: lead }]); assert.equal(result.kind, 'table'); const { table, ask: a } = result as any, x = await tabled(S, cat, a, tableOf(JSON.parse(JSON.stringify(table)), S)) as any, want = byHand(t, usualRange(S).from), last = (S.stock(S.at(t)) as any).last as number;
    assert.equal(table.recap, lead); assert.deepEqual(x.cols.map((c: any) => c.h), HEADS[lead]); assert.deepEqual(x.rows.map((r: any) => r.t), [...want.buyers, ...want.left].map(b => b.b)); x.rows.forEach((r: any, k: number) => { const w = [...want.buyers, ...want.left][k], of: Record<string, number> = { Net: w.net / 1e9, 'Avg buy': w.avg, 'Last vs avg buy': (last / w.avg - 1) * 100, 'Still holds': Math.round(w.held) }; HEADS[lead].forEach((h, j) => near(r.v[j], of[h], `${t} ${r.t} ${h}`)) });
    for (const id of ['id', 'en']) { const said = words(x.says[id]); for (const b of want.buyers) assert.ok(said.includes(b.b), `${lead} ${id} names ${b.b}: ${said}`); assert.ok(!/NaN|undefined|null|\{/.test(said), said); if (lead === 'holding') for (const b of want.buyers) assert.ok(said.includes(`${Math.round(b.held)}%`), `${b.held} in ${said}`); if (lead === 'flow') { assert.match(said, /Money flow/); // the price is so much over what they paid, which is not what they paid so much under the price
      const B3 = want.buyers, shares = B3.reduce((a, b) => a + b.bought / b.avg, 0), paid = B3.reduce((a, b) => a + b.bought, 0) / shares, off = (last / paid - 1) * 100, p = Math.abs(off).toFixed(1).replace(/\.0$/, ''), at = id === 'id' ? new RegExp(`harga sekarang ${p.replace('.', ',')}(?:,0)?% di ${off >= 0 ? 'atas' : 'bawah'}nya`) : new RegExp(`the price now is ${p.replace('.', '\\.')}(?:\\.0)?% ${off >= 0 ? 'above' : 'below'} that`); assert.match(said, at) } }
    assert.ok(x.notes.at(-1).includes('it does not say who they are')) }
});
test('a question that goes on is of the same stock and days; its chips are read without a model; days that are over, or clients of one kind, are the other answers', async () => {
  const first = (await says('siapa yang beli', [{ stock: T, part: 'buyers', over: '20' }])).result as any, x = await tabled(S, cat, first.ask, first.table) as any; assert.deepEqual(tellTable(first.ask, first.table, cat), { answer: 'stock', stock: T, part: 'buyers', over: '20' }); assert.deepEqual(x.next.en, ['What did they pay?', 'Are they still in?']);
  for (const [chip, part] of [['What did they pay?', 'paid'], ['Masih dipegang?', 'holding']]) { const f = formOf(chip, first.ask, first.table as TableAsk, () => tellTable(first.ask, first.table, cat), { first: S.flows!.first, last: S.flows!.last }) as any; assert.deepEqual([f.form.answer, f.form.stock, f.form.part, f.form.over], ['stock', T, part, '20'], chip) }
  const ended = `${M.days.at(-60)}..${M.days.at(-30)}`, a = (await says('siapa yang beli waktu itu', [{ stock: T, part: 'buyers', over: ended }])).result as any; assert.deepEqual([a.kind, a.part, a.over], ['stock', 'brokers', ended]); const b = (await says('lewat broker mana asing beli', [{ stock: T, part: 'buyers' }])).result as any; assert.deepEqual([b.kind, b.table.recap, b.table.averages[0].clients], ['table', undefined, 'Foreign']);
  const c = (await says('masih dipegang yang beli waktu itu?', [{ stock: T, part: 'holding', over: ended }])).result as any; assert.equal(c.table.recap, 'holding'); const y = await tabled(S, cat, c.ask, c.table) as any; assert.deepEqual(y.rows.map((r: any) => r.t), (w => [...w.buyers, ...w.left].map(z => z.b))(byHand(T, M.days.at(-60)!)), 'from that day to now');
});
test('across a corporate action the broker data has not followed, who bought is told and no price and no holding', async () => {
  open = [{ ex: M.days.at(-5)!, type: 'STOCK_SPLIT' }]; try { const t = M.stocks[1], r = (await says('recap flow', [{ stock: t, part: 'flow' }])).result as any, x = await tabled(S, cat, r.ask, r.table) as any; assert.ok(x.rows.length && x.rows.every((z: any) => z.v[0] !== null && z.v.slice(1).every((v: unknown) => v === null))); assert.match(x.notes[0], /stock split/); assert.ok(!/paid|membeli di rata|masih memegang/.test(x.says.en + x.says.id)) } finally { open = [] }
});
test('no route of the connector has it: a broker, what it paid and what it holds are the AI Screener\'s own', () => {
  const said = fs.readFileSync(path.join(import.meta.dirname, '../src/said.ts'), 'utf8'), door = fs.readFileSync(path.join(import.meta.dirname, '../../edge-bff/app/screener_connector.py'), 'utf8'); for (const t of [said, door]) { assert.ok(!/recap/i.test(t)); assert.ok(!/LEADS/.test(t)) } const form = JSON.stringify(formOfConnector(S)); assert.ok(form.length > 1000 && !/holding|"buyers"/.test(form));
});
test('in a list of stocks by where their money flow stands its column holds the flow itself, over the days the state is of; an event keeps its day', async () => {
  const X = new Questions(cat, null, 0) as any, on = (f: string, pick: string, window: number, n = 1) => S.ask({ conds: [{ id: 'c1', i: 'FL906', f, op: 'in', v: null, v2: null, n, p: { window }, sh: 0, br: '', two: 0, pick, tf: 'daily' }], uni: {} } as never);
  let seen = 0; for (const [w, days] of [[1, '10 days'], [2, '20 days']] as const) for (const pick of ['buying', 'selling']) { const r = X.screen(S, on('s1', pick, w)), v = S.column(condOf(S, 'FL34', 'n1', { window: days })).v; if (!r.answer.rows.length) continue; assert.equal(r.words.conds[0].shows, '%'); for (const y of r.answer.rows) { const x = v[S.at(y.t)]; near(y.cells.c1.v, x, `${y.t} ${days}`); assert.ok(pick === 'buying' ? x >= 0 : x < 0, `${y.t} ${pick}: ${x}`); seen++ } } assert.ok(seen >= 6, String(seen));
  const e = X.screen(S, on('s2', 'buying', 2, 20)); assert.equal(e.words.conds[0].shows, undefined); for (const y of e.answer.rows) assert.ok(y.cells.c1.ago >= 0 && y.cells.c1.v === null);
});
test('its chip asks which of the questions and over which days, never of whom: each choice is worked out again by hand with no model, and nothing of it is chosen in vain', async () => {
  const X = new Questions(cat, null, 0) as any, first = (await says('siapa yang beli', [{ stock: T, part: 'buyers' }])).result as any, now = async () => S, menu = await X.menu(S, { ask: first.ask, table: first.table, part: { k: 'fig', v: '0' } }, now); assert.equal(menu.title, 'Largest buyers'); assert.deepEqual(menu.rows.map((r: any) => r.k), ['lead', 'days']); assert.deepEqual(menu.rows[0].xs.map((x: any) => x.to).sort(), [...LEADS].sort());
  for (const lead of ['paid', 'holding', 'flow']) { const r = await X.byHand(S, { ask: first.ask, table: first.table, language: 'en', change: { k: 'fig', v: '0', set: 'lead', to: lead } }, now); assert.equal(r.table.recap, lead); assert.notDeepEqual(r.data.cols.map((c: any) => c.h), ['Net', 'Avg buy', 'Still holds']) }
  const r = await X.byHand(S, { ask: first.ask, table: first.table, language: 'en', change: { k: 'fig', v: '0', set: 'days', to: 20 } }, now); assert.deepEqual(r.data.rows.map((z: any) => z.t), (w => [...w.buyers, ...w.left].map(z => z.b))(byHand(T, M.days.at(-20)!)));
});
