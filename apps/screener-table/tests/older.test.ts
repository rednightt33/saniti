/* The days before the broker rows of a round, out of the broker sums (src/older.ts, EXEC UD1184): where a stock's money flow stands is what the Terminal's function says of all its days, though a round reads 160 of them; without those days it is not told at all, and everything else is as it was. */
import assert from 'node:assert/strict'; import fs from 'node:fs'; import os from 'node:os'; import path from 'node:path'; import { after, before, test } from 'node:test';
import '@edge-lab';
import { brokerColumns } from '../../edge-bff/backtest/src/core/datafile.ts';
import { brokerFlowRows } from '../../edge-bff/screener/src/core/flowmetrics.ts';
import { moneyState } from '../../edge-bff/terminal/src/app/lab/shares/state.ts';
import { setLogSink } from '../../screener-worker/src/log.ts';
import { brokerRowsOf } from '../../screener-worker/src/broker.ts';
import { buildTable, readSeries } from '../src/build.ts';
import { loadConfig } from '../src/config.ts';
import { brokerDaysOf, holdsDays, updateFlows } from '../src/flows.ts';
import { olderDays, withOlder } from '../src/older.ts';
import { BROKER_DAYS, Publication, type Docs } from '../src/publication.ts';
import { Table } from '../src/table.ts';
import { BROKERS, market } from './market.ts';
import { envFor, startTerminal } from './terminal.ts';

const said: string[] = []; setLogSink(l => { said.push(String(l)) }); const M = market({ stocks: 3, bars: 420, brokerDays: 330, tradeDays: 160 }), dir = fs.mkdtempSync(path.join(os.tmpdir(), 'screener-older-')), CLASS = Object.fromEntries(BROKERS.map(b => [b[0], b[3]])) as Record<string, string>; let term: Awaited<ReturnType<typeof startTerminal>>, pub: Publication, st: Awaited<ReturnType<Publication['state']>>, docs: Docs;
const COLS = ['d', 'b', 'i', 'm', 'bv', 'sv', 'bl', 'sl', 'bf', 'sf'], rowsOf = (t: string, days: readonly string[]) => { const r = M.own(t).rows.filter(x => days.includes(x.d)); return brokerColumns([{ schema_version: 1, dataset: 'broker', ticker: t, columns: COLS, ...Object.fromEntries(COLS.map(k => [k, r.map(x => x[k])])) }] as never) as any };
/** the state of a stock on its newest broker day by the Terminal's function over every broker day there is */
function whole(t: string, window = 20) { const T = M.prices[t].map(r => r[0] as string), C = M.prices[t].map(r => r[4] as number), x = moneyState({ rows: brokerFlowRows(rowsOf(t, M.days), T), close: C, volume: C.map(() => 1), classification: CLASS } as never, { window }), at = T.indexOf(M.days.at(-1)!); return { state: x.state[at], days: x.days[at], flow: x.flow, T } }
const PICK: Record<string, string> = { 3: 'strong_buying', 2: 'buying_fades', 1: 'normal_buying', '-3': 'strong_selling', '-2': 'selling_eases', '-1': 'normal_selling' };
function told(X: Table, t: string, w = 2): { state: string[]; days: number } { const j = X.file.tickers.indexOf(t), one = (key: string) => { const n = X.width(key), c = n ? X.read(key, n) as any : null, m = c ? Array.from(c.t as Uint16Array).indexOf(j) : -1; return m < 0 ? NaN : c.v[m] as number }; return { state: Object.values(PICK).filter(p => one(`FL906.s1:${w}=${p}`) === 0), days: one(`FL906.n1:${w}`) } }
before(async () => { term = await startTerminal(M.files); pub = new Publication(loadConfig(envFor(term.url, dir)), readSeries().series); st = await pub.state(); docs = await pub.read(st, null) as Docs });
after(async () => { await term?.close(); fs.rmSync(dir, { recursive: true, force: true }) });

test('the days that come out of the sums, with the rows of the round behind them, give the same flow as every row of every broker', async () => {
  const all = brokerDaysOf(st as never), older = all.slice(0, -BROKER_DAYS); assert.equal(older.length, 330 - BROKER_DAYS); assert.equal(await olderDays(path.join(dir, 'flows'), older, pub.classes, M.stocks), null, 'no sums yet');
  await updateFlows(path.join(dir, 'flows'), all, pub.classes, d => pub.readBrokerDays(st, d)); assert.ok(holdsDays(path.join(dir, 'flows'), older, pub.classes)); const O = (await olderDays(path.join(dir, 'flows'), older, pub.classes, M.stocks))!; assert.deepEqual(O.days, older.map(d => d.date)); let n = 0;
  for (const [k, t] of M.stocks.entries()) { const { flow, T } = whole(t), C = T.map(() => 1), mixed = withOlder(O, k, rowsOf(t, M.days.slice(-BROKER_DAYS)))!, x = moneyState({ rows: brokerFlowRows(mixed, T), close: C, volume: C, classification: { ...CLASS, '~I': 'Institutional-heavy', '~R': 'Retail-heavy' } } as never, {}); assert.deepEqual(x.flow, flow, t); n += x.flow.filter(v => v !== null).length } assert.ok(n > 900, String(n));
  for (const wrong of [[...older.slice(0, -1), { ...older.at(-1)!, sha256: 'another' }], older.slice(1)]) assert.equal(await olderDays(path.join(dir, 'flows'), wrong, pub.classes, M.stocks), null, 'a day of another version, or one too few'); assert.equal(await olderDays(path.join(dir, 'flows'), older, { ...pub.classes, AG: 'Retail-heavy' }, M.stocks), null, 'another class of a broker');
});
test('the table says of every stock what the Terminal says over all its days, and nothing where those days cannot be had', async () => {
  const copy = { ...docs, broker: [...docs.broker] } as Docs, bare = fs.mkdtempSync(path.join(os.tmpdir(), 'screener-bare-')), b = await buildTable({ ...copy }, { dir, threads: 2 }), X = new Table(b.file); let deep = 0;
  try { for (const t of M.stocks) for (const [w, window] of [[0, 5], [1, 10], [2, 20]]) { const a = whole(t, window), x = told(X, t, w); assert.deepEqual(x.state, [PICK[a.state!]], `${t} over ${window} days`); assert.equal(Number.isNaN(x.days) ? null : x.days, a.days, t); deep += +((a.days ?? 0) > 21) } } finally { X.close() }
  said.length = 0; const again = await pub.read(st, null) as Docs, c = await buildTable(again, { dir: bare, threads: 2 }), Y = new Table(c.file); try { for (const t of M.stocks) assert.deepEqual(told(Y, t), { state: [], days: NaN }, t); assert.ok(said.some(l => l.includes('older_days_not_here')), 'it is written down'); assert.ok(Object.keys(Y.file.index).some(q => q.startsWith('FL904')), 'what reads the days of the round alone is there') } finally { Y.close(); fs.rmSync(bare, { recursive: true, force: true }) }
});
