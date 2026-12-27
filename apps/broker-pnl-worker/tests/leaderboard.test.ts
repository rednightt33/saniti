/* EXEC-LEADERBOARD: the worker's Leaderboard module (src/leaderboard.ts; verification/leaderboard/CONTRACT.md section 5).
   The rules on the publisher's own cases (apps/terminal-publisher/tests/test_leaderboard.py: the same series give the same
   z-score, percentile and comparators as leaderboard.py zscore, the values below printed by it), the group key, and the
   two routes end to end over a synthetic market's published broker days (tests/market.ts), checked against a
   restatement of the figures from the market's rows that never calls the module. */
import assert from 'node:assert/strict';
import crypto from 'node:crypto';
import zlib from 'node:zlib';
import type { AddressInfo } from 'node:net';
import { test } from 'node:test';
import { TerminalClient } from '../../backtest-worker/src/terminal.ts';
import { TerminalApi } from '../src/api.ts';
import { closesOf } from '../src/data.ts';
import { CONC_WINDOWS, GROUP_COLUMNS, HISTORY_MAX, HISTORY_MIN, MAX48, TOP3_WINDOWS, WINDOW, bvAt, concentration, groupInstRetail, groupTop3, instTop, pack48, parseGroup, parseLbDay, svAt, top3, zscore } from '../src/leaderboard.ts';
import { TICKERS, positionsOf, tickIds } from '../src/data.ts';
import { pyRound } from '../src/round.ts';
import { createWorker } from '../src/server.ts';
import { KEY, call, captureLogs, configFor } from './helpers.ts';
import { fakeTerminal, makeMarket, publish } from './market.ts';
import type { Market, Published } from './market.ts';

/* ---- the rules ------------------------------------------------------------------------------------------------------- */
test('the z-score and percentile equal the publisher\'s on the same series', () => {
  const s = Array.from({ length: 70 }, (_, k) => k % 7);
  assert.deepEqual(zscore(s), [1.5874, 86.15, 65]);
  assert.deepEqual(zscore(Array.from({ length: 400 }, (_, k) => k % 13)), [0.4382, 62.3, 252]);   // the previous 252 only
  const gap: (number | null)[] = [...s]; gap[30] = null;
  assert.deepEqual(zscore(gap), [1.5798, 86.67, 60]);                                            // five sums skipped
  assert.deepEqual(zscore(Array.from({ length: 80 }, (_, k) => ((k * 37) % 11 - 5) * 1e9)), [-0.7724, 17.33, 75]);
  assert.deepEqual(zscore(s.slice(0, 64)), [null, null, 59]);                                     // below 60 comparators
  assert.deepEqual(zscore([...s.slice(0, -1), null]), [null, null, 0]);
  assert.deepEqual(zscore(Array(80).fill(1)), [null, 0, 75]);                                     // no SD
});

test('top 3, concentration and the top institution broker equal the publisher\'s', () => {
  assert.deepEqual(top3([['AK', 50], ['BK', 50], ['CC', 10], ['DD', -40], ['EE', -5], ['FF', 0], ['GG', 5]], 200), [32.5, ['AK', 'BK', 'CC'], ['DD', 'EE']]);
  assert.deepEqual(top3([['AK', -1]], 0), [null, [], ['AK']]);
  const nets: [string, number][] = [['AK', 60], ['KZ', 30], ['YP', 10], ['CC', 5], ['ZZ', -20]];
  assert.deepEqual(concentration(nets), [4, 0.952381]);
  assert.deepEqual(concentration([['AK', -1]]), [0, null]);
  const cls = new Map<string, string | null>([['AK', 'inst'], ['KZ', 'inst'], ['YP', 'ret'], ['CC', 'mixed'], ['ZZ', 'niche']]);
  assert.deepEqual(instTop(nets, cls), ['AK', 66.6667]);
});

test('Follow toolbar: a group\'s score is null when none of its brokers traded on net, as the publisher\'s of_investor', () => {
  // the cases of apps/terminal-publisher/tests/test_leaderboard.py (a client type that traded nothing has no score)
  const cls = new Map<string, string | null>([['AK', 'inst'], ['YP', 'ret'], ['CC', 'mixed']]);
  assert.deepEqual(groupTop3([['AK', 0], ['YP', 0]], 100), [null, [], []]);
  assert.equal(groupInstRetail([['AK', 0], ['YP', 0]], cls, 100), null);
  assert.deepEqual(groupTop3([['CC', 50]], 100), [50, ['CC'], []]);
  assert.equal(groupInstRetail([['CC', 50]], cls, 100), null);
  assert.equal(groupInstRetail([['AK', 30], ['YP', -10], ['CC', 50]], cls, 200), 20);
});

test('a group key is checked and made canonical; the refusals name the field and the form', () => {
  assert.deepEqual(parseGroup('f|sel||KZAKAK|all'), { key: 'f|sel||AKKZ|all', inv: 'f', brk: 'sel', codes: ['AK', 'KZ'], cls: 'all' });
  assert.equal(parseGroup('all|all|||inst').key, 'all|all|||inst');
  // UD162: chosen brokers each with its own investor types; one type for all of them is the plain key
  const mix = parseGroup('mix|sel||DXDBKFBKFAKDAKF|all');
  assert.equal(mix.key, 'mix|sel||AKDAKFBKFDXD|all'); assert.equal(mix.inv, 'mix'); assert.deepEqual(mix.codes, ['AK', 'BK', 'DX']);
  assert.deepEqual([...(mix.sides as Map<string, string>)], [['AK', 'all'], ['BK', 'f'], ['DX', 'd']]);
  assert.deepEqual(parseGroup('mix|sel||KZFAKF|all'), { key: 'f|sel||AKKZ|all', inv: 'f', brk: 'sel', codes: ['AK', 'KZ'], cls: 'all' });
  assert.equal(parseGroup('mix|sel||AKDAKFKZDKZF|all').key, 'all|sel||AKKZ|all');
  for (const bad of ['mix|sel||AKX|all', 'mix|all|||all', 'mix|sel|||all', 'mix|sel||AKF|inst', 'mix|sel||AK|all'])
    assert.throws(() => parseGroup(bad), (e: any) => e.r.status === 400, bad);
  const manyMix = Array.from({ length: 41 }, (_, i) => `${String.fromCharCode(65 + Math.floor(i / 26))}${String.fromCharCode(65 + (i % 26))}${i % 2 ? 'F' : 'D'}`).join('');
  assert.throws(() => parseGroup(`mix|sel||${manyMix}|all`), (e: any) => /at most 40/.test(e.r.body.fields[0].problem));
  assert.equal(parseGroup('d|all|||niche').cls, 'niche');
  for (const bad of ['all|all|||all', 'f|sel|||all', 'f|sel||AK|inst', 'f|all||AK|all', 'x|all|||all', 'f|top|5gross||all', 'f|sel||A|all', 7]) {
    assert.throws(() => parseGroup(bad), (e: any) => e.r.status === 400 && e.r.body.fields[0].field === 'group', String(bad));
  }
  const many = Array.from({ length: 41 }, (_, k) => String.fromCharCode(65 + (k % 26)) + String.fromCharCode(65 + Math.floor(k / 26))).join('');
  assert.throws(() => parseGroup(`f|sel||${many}|all`), (e: any) => /at most 40/.test(e.r.body.fields[0].problem));
});

/* ---- end to end ------------------------------------------------------------------------------------------------------ */
const M = makeMarket({ stocks: 8, brokers: 8, sessions: 90, seed: 11, from: '2025-07-01' });
const CLS = ['inst', 'ret', 'mixed', 'niche'];
const brokersOf = (m: Market) => [...new Set(Object.values(m.broker).flat().map(r => r[1]))].sort();
const classOf = (m: Market) => new Map(brokersOf(m).map((c, k) => [c, CLS[k % 4]]));
function lbDayDoc(m: Market, extra: Record<string, unknown> = {}): Record<string, unknown> {
  const cls = classOf(m);
  return { schema: 1, broker_date: m.as_of, price_date: m.as_of, stocks: { t: m.stocks }, brokers: { code: [...cls.keys()], name: [...cls.keys()], type: [...cls.keys()].map(() => 'domestic'), cls: [...cls.values()] }, ...extra };
}
function lbPublished(m: Market, extra: Record<string, unknown> = {}): Record<string, Published> {
  const body = zlib.gzipSync(Buffer.from(JSON.stringify(lbDayDoc(m, extra))), { level: 9 });
  return { 'leaderboard-day': { body, sha256: crypto.createHash('sha256').update(body).digest('hex'), bytes: body.byteLength, rows: m.stocks.length, as_of: m.as_of } };
}
async function start(m: Market, leaderboard: Record<string, Published> | null = lbPublished(m)) {
  const state = { finished_at: '2026-12-07T10:00:00Z', ...publish(m), ...(leaderboard ? { leaderboard } : {}) };
  const term = fakeTerminal(state);
  const config = configFor(term.base);
  const api = new TerminalApi({ url: term.base, proxyKey: config.terminal.proxyKey, retries: 0, retryBaseMs: 1, timeoutMs: 5000, maxBytes: config.limits.max_inflated_bytes, fileOrigin: 'https://bucket.test', fetch: term.fetch });
  const client = new TerminalClient({ ...config.terminal, fetch: term.fetch });
  const w = createWorker({ config, api, client, refresh: false, closes: async f => closesOf((await client.file({ url: f.url, sha256: f.sha256, bytes: f.bytes }, 'The price file', 'price')).doc) });
  await new Promise<void>(r => w.server.listen(0, '127.0.0.1', () => r()));
  return { w, base: `http://127.0.0.1:${(w.server.address() as AddressInfo).port}`, term, state };
}
const H = { 'x-broker-pnl-worker-key': KEY };
/** answers.ts `say`: one sentence in plain words, without an internal name (edge-bff terminal_access.SAID passes it) */
function sayable(text: string) {
  assert.match(text, /^[A-Za-z0-9 .,:;()%'+-]{8,300}$/, text);
  assert.doesNotMatch(text, /\b(worker|railway|internal|https?|api|json|sql|postgres|publisher|terminal|snapshot|sha256|leaderboard-day)\b/i, text);
}

/** The group's net per broker and the stock's whole buy over some dates, restated from the market's rows (Regular). */
function restateNets(m: Market, t: string, days: string[], inGroup: (broker: string, inv: string) => boolean): { nets: [string, number][]; total: number; rows: number } {
  const nets = new Map<string, number>();
  let total = 0, rows = 0;
  for (const d of days) for (const [s, b, inv, board, bv, sv] of m.broker[d]) {
    if (s !== t || board !== 'Regular') continue;
    rows++; total += bv;
    if (inGroup(b, inv)) nets.set(b, (nets.get(b) ?? 0) + bv - sv);
  }
  return { nets: [...nets], total, rows };
}
/** The group's net, buy and sell per stock and date restated from the market's rows (Regular board). */
function restate(m: Market, inGroup: (broker: string, inv: string) => boolean) {
  const out = new Map<string, Map<string, { net: number; buy: number; sell: number; tv: number }>>();
  for (const d of m.sessions) for (const [t, b, inv, board, bv, sv] of m.broker[d]) {
    if (board !== 'Regular' || !m.stocks.includes(t)) continue;
    const day = out.get(t) ?? out.set(t, new Map()).get(t)!;
    const x = day.get(d) ?? day.set(d, { net: 0, buy: 0, sell: 0, tv: 0 }).get(d)!;
    x.tv += bv;
    if (inGroup(b, inv)) { x.net += bv - sv; x.buy += bv; x.sell += sv }
  }
  return out;
}

test('a group answer holds the group\'s nets, gross, Net / value, z-score and daily series of every stock', async () => {
  const { w, base } = await start(M);
  try {
    await w.leaderboard.tick();
    assert.equal(w.leaderboard.phase, 'ready');
    const cls = classOf(M);
    const r = await call(base, 'POST', '/v1/leaderboard/group', { group: 'f|all|||inst' }, H);
    assert.equal(r.status, 200, r.text);
    const a = r.body;
    assert.equal(a.as_of, M.as_of); assert.equal(a.group, 'f|all|||inst'); assert.equal(a.cached, false);
    assert.equal(r.headers.get('content-encoding'), 'gzip');                    // C1207-C01: written and gzipped once
    assert.deepEqual(a.dates, M.sessions);
    assert.deepEqual(a.brokers, [...cls].filter(([, k]) => k === 'inst').map(([c]) => c).sort());
    const want = restate(M, (b, inv) => inv === 'Foreign' && cls.get(b) === 'inst');
    const last = (t: string, n: number, f: 'net' | 'buy' | 'sell' | 'tv') => {
      const rows = M.sessions.slice(-n).map(d => want.get(t)?.get(d)).filter(x => x);
      return rows.length ? rows.reduce((s, x) => s + x![f], 0) : null;
    };
    for (const [j, t] of a.stocks.t.entries()) {
      assert.equal(a.stocks.n1[j], last(t, 1, 'net'), t); assert.equal(a.stocks.n20[j], last(t, 20, 'net'), t);
      assert.equal(a.stocks.b5[j], last(t, 5, 'buy'), t); assert.equal(a.stocks.s5[j], last(t, 5, 'sell'), t);
      const n20 = last(t, 20, 'net'), tv20 = last(t, 20, 'tv');
      assert.equal(a.stocks.nv20[j], n20 === null || !tv20 ? null : pyRound(n20 / tv20 * 100, 4), t);
      const series = M.sessions.map(d => want.get(t)?.get(d)?.net ?? null);
      assert.deepEqual(a.daily.fnet[t], series, t);
      assert.deepEqual([a.stocks.z5[j], a.stocks.pctl5[j], a.stocks.z5_n[j]], zscore(series), t);
    }
    assert.ok(!a.stocks.t.includes('XWAR'));                                   // in the files, not a stock of the page
    const k = M.sessions.length - 1;
    const day = [...want.values()].map(x => x.get(M.sessions[k])).filter(x => x);
    assert.equal(a.market.net[k], day.reduce((s, x) => s + x!.net, 0));
    assert.equal(a.market.turnover[k], day.reduce((s, x) => s + x!.tv, 0));
    const again = await call(base, 'POST', '/v1/leaderboard/group', { group: 'f|all|||inst' }, H);
    assert.equal(again.body.cached, true); assert.deepEqual({ ...again.body, cached: false }, a);
    // a caller that takes no gzip gets the same JSON inflated
    const plain = await call(base, 'POST', '/v1/leaderboard/group', { group: 'f|all|||inst' }, { ...H, 'accept-encoding': 'identity' });
    assert.equal(plain.headers.get('content-encoding'), null); assert.equal(plain.text, again.text);
  } finally { await w.close() }
});

test('Follow toolbar: a group answer carries f3 and f5 of the group\'s brokers over the stock\'s whole buy, for every kind of group', async () => {
  const { w, base } = await start(M);
  try {
    await w.leaderboard.tick();
    const cls = classOf(M), [c1, c2, c3] = [...cls.keys()].sort();
    const groups: [string, (b: string, inv: string) => boolean][] = [
      ['f|all|||all', (_b, inv) => inv === 'Foreign'], ['d|all|||ret', (b, inv) => inv === 'Domestic' && cls.get(b) === 'ret'],
      ['all|all|||inst', b => cls.get(b) === 'inst'], [`all|sel||${c1}|all`, b => b === c1],
      [`mix|sel||${c1}F${c2}D${c3}D${c3}F|all`, (b, inv) => (b === c1 && inv === 'Foreign') || (b === c2 && inv === 'Domestic') || b === c3]];
    let scored = 0;
    for (const [key, inGroup] of groups) {
      const a = (await call(base, 'POST', '/v1/leaderboard/group', { group: key }, H)).body;
      assert.equal(a.group, key);
      for (const [j, t] of a.stocks.t.entries()) {
        for (const [n, name] of TOP3_WINDOWS) {
          const x = restateNets(M, t, M.sessions.slice(-n), inGroup);
          const want = x.rows ? groupTop3(x.nets, x.total) : [null, [], []];
          assert.deepEqual([a.stocks[`top3_score_${name}`][j], a.stocks[`top3_buyers_${name}`][j], a.stocks[`top3_sellers_${name}`][j]], want, `${key} ${t} ${name}`);
          if (want[0] !== null) scored++;
          // at most three buyers and three sellers in the group: the score is the group's net over the stock's buy
          if (key.startsWith('all|sel') && want[0] !== null) assert.equal(want[0], pyRound(x.nets[0][1] / x.total * 100, 4));
        }
        for (const [n, name] of CONC_WINDOWS) {
          const x = restateNets(M, t, M.sessions.slice(-n), inGroup);
          assert.deepEqual([a.stocks[`k_${name}`][j], a.stocks[`cr3_${name}`][j]], x.rows ? concentration(x.nets) : [null, null], `${key} ${t} ${name}`);
        }
      }
    }
    assert.ok(scored > 50, `the market gives scores to compare (${scored})`);
  } finally { await w.close() }
});

test('UD951: `daily: false` is the whole answer without the daily nets, kept apart from it; anything but true or false is refused', async () => {
  const { w, base } = await start(M);
  try {
    await w.leaderboard.tick();
    const [c1, c2] = [...classOf(M).keys()].sort();
    for (const group of ['f|all|||all', 'all|all|||niche', `all|sel||${c1}|all`, `mix|sel||${c1}F${c2}D|all`]) {
      const short = await call(base, 'POST', '/v1/leaderboard/group', { group, daily: false }, H);
      const whole = await call(base, 'POST', '/v1/leaderboard/group', { group }, H);
      assert.equal(short.status, 200, short.text); assert.equal(short.body.cached, false); assert.equal(whole.body.cached, false, 'the short answer was given for the whole one');
      assert.ok(!('daily' in short.body) && whole.body.daily.fnet, group);
      const { daily, ...rest } = whole.body; assert.deepEqual(short.body, rest, group);
      assert.ok(short.text.length < whole.text.length);
      // `daily: true` is the whole answer, the same kept one; each is kept
      assert.deepEqual({ ...(await call(base, 'POST', '/v1/leaderboard/group', { group, daily: true }, H)).body, cached: false }, whole.body);
      assert.equal((await call(base, 'POST', '/v1/leaderboard/group', { group, daily: false }, H)).body.cached, true);
    }
    for (const daily of ['false', 0, null]) {
      const bad = await call(base, 'POST', '/v1/leaderboard/group', { group: 'f|all|||all', daily }, H);
      assert.equal(bad.status, 400); assert.equal(bad.body.fields[0].field, 'daily'); assert.match(bad.body.fields[0].problem, /^true or false/);
    }
  } finally { await w.close() }
});

test('a mixed group (UD162) sums each chosen broker with its own investor types: BK Foreign + DX Domestic', async () => {
  const { w, base } = await start(M);
  try {
    await w.leaderboard.tick();
    const [c1, c2, c3] = [...classOf(M).keys()].sort();
    const key = `mix|sel||${c2}D${c1}F${c3}D${c3}F|all`;
    const r = await call(base, 'POST', '/v1/leaderboard/group', { group: key }, H);
    assert.equal(r.status, 200, r.text);
    const a = r.body, own: Record<string, string[]> = { [c1]: ['Foreign'], [c2]: ['Domestic'], [c3]: ['Foreign', 'Domestic'] };
    assert.equal(a.group, `mix|sel||${c1}F${c2}D${c3}D${c3}F|all`);                       // canonical: sorted, once
    assert.deepEqual(a.brokers, [c1, c2, c3]);
    const want = restate(M, (b, inv) => !!own[b]?.includes(inv));
    for (const [j, t] of a.stocks.t.entries()) {
      const series = M.sessions.map(d => want.get(t)?.get(d)?.net ?? null);
      assert.deepEqual(a.daily.fnet[t], series, t);
      const rows = M.sessions.slice(-5).map(d => want.get(t)?.get(d)).filter(x => x);
      assert.equal(a.stocks.n5[j], rows.length ? rows.reduce((s, x) => s + x!.net, 0) : null, t);
    }
    // one investor type for every chosen broker is the plain group, one cached answer
    const plain = await call(base, 'POST', '/v1/leaderboard/group', { group: `mix|sel||${c2}F${c1}F|all` }, H);
    assert.equal(plain.body.group, `f|sel||${c1}${c2}|all`);
  } finally { await w.close() }
});

test('a group\'s market sums every stock of the universe in each day\'s file, the stocks block only stocks.t (C1207-C04)', async () => {
  // leaderboard-day's stocks.t is the stocks with figures lately; a stock of the universe that traded on older dates only
  // (S000 here) still counts in the market of those dates, as the denominator and the numerator of its share; XWAR (in
  // the files, not in the universe) counts in neither
  const out = 'S000', doc = { ...lbDayDoc(M), universe: M.stocks };
  (doc.stocks as { t: string[] }).t = M.stocks.filter(t => t !== out);
  const body = zlib.gzipSync(Buffer.from(JSON.stringify(doc)));
  const lb = { 'leaderboard-day': { body, sha256: crypto.createHash('sha256').update(body).digest('hex'), bytes: body.byteLength, rows: M.stocks.length - 1, as_of: M.as_of } };
  const { w, base } = await start(M, lb);
  try {
    await w.leaderboard.tick();
    const a = (await call(base, 'POST', '/v1/leaderboard/group', { group: 'f|all|||all' }, H)).body;
    assert.ok(!a.stocks.t.includes(out) && !a.stocks.t.includes('XWAR') && !(out in a.daily.fnet));
    const want = restate(M, (_b, inv) => inv === 'Foreign');           // every stock of M (XWAR left out)
    let checked = 0;
    for (const [k, d] of M.sessions.entries()) {
      const day = [...want.values()].map(x => x.get(d)).filter(x => x);
      assert.equal(a.market.turnover[k], day.reduce((s, x) => s + x!.tv, 0), d);
      assert.equal(a.market.net[k], day.reduce((s, x) => s + x!.net, 0), d);
      const b = day.reduce((s, x) => s + x!.buy, 0), sl = day.reduce((s, x) => s + x!.sell, 0), t = day.reduce((s, x) => s + x!.tv, 0);
      assert.equal(a.market.share[k], t ? pyRound((b + sl) / (2 * t) * 100, 4) : null, d);
      if (want.get(out)?.get(d)) checked++;
    }
    assert.ok(checked > 10, 'S000 traded on the dates checked');
  } finally { await w.close() }
});

test('a custom window sums every broker over the range: f2, f3, f5, f6 and the group\'s gross', async () => {
  const { w, base } = await start(M);
  try {
    await w.leaderboard.tick();
    const from = M.sessions[M.sessions.length - 15], to = M.sessions[M.sessions.length - 3];
    const r = await call(base, 'POST', '/v1/leaderboard/custom', { from, to, group: 'all|sel||BAAA|all' }, H);
    assert.equal(r.status, 200, r.text);
    const a = r.body, col = (n: string) => a.columns.indexOf(n);
    assert.equal(a.sessions, 13); assert.equal(a.group, 'all|sel||AABA|all');
    assert.deepEqual(a.columns.slice(-GROUP_COLUMNS.length), GROUP_COLUMNS);
    const days = new Set(M.sessions.slice(-15, -2)), cls = classOf(M);
    for (const row of a.rows) {
      const t = row[0], rows = M.sessions.filter(d => days.has(d)).flatMap(d => M.broker[d]).filter(x => x[0] === t && x[3] === 'Regular');
      const nets = new Map<string, number>();
      for (const x of rows) nets.set(x[1], (nets.get(x[1]) ?? 0) + x[4] - x[5]);
      const total = rows.reduce((s, x) => s + x[4], 0), list = [...nets] as [string, number][];
      assert.equal(row[col('value')], total);
      assert.equal(row[col('fbuy')], rows.filter(x => x[2] === 'Foreign').reduce((s, x) => s + x[4], 0));
      assert.equal(row[col('dsell')], rows.filter(x => x[2] === 'Domestic').reduce((s, x) => s + x[5], 0));
      assert.deepEqual([row[col('top3_score')], row[col('top3_buyers')], row[col('top3_sellers')]], top3(list, total));
      assert.deepEqual([row[col('k')], row[col('cr3')]], concentration(list));
      assert.deepEqual([row[col('inst_top_broker')], row[col('inst_top_share')]], instTop(list, cls));
      assert.equal(row[col('gbuy')], rows.filter(x => x[1] === 'AA' || x[1] === 'BA').reduce((s, x) => s + x[4], 0));
      // Follow toolbar: the same rules on the group's trades alone, over the stock's whole buy
      const mine = list.filter(([c]) => c === 'AA' || c === 'BA');
      assert.deepEqual([row[col('gtop3_score')], row[col('gtop3_buyers')], row[col('gtop3_sellers')]], groupTop3(mine, total));
      assert.deepEqual([row[col('gk')], row[col('gcr3')]], concentration(mine));
      assert.equal(row[col('ginst_retail')], groupInstRetail(mine, cls, total));
      assert.deepEqual([row[col('ginst_top_broker')], row[col('ginst_top_share')]], instTop(mine, cls));
    }
    // f6 follows the investor type: foreign and domestic trades add up to every investor's score
    const [fo, dom] = await Promise.all(['f|all|||all', 'd|all|||all'].map(async group => (await call(base, 'POST', '/v1/leaderboard/custom', { from, to, group }, H)).body));
    for (const [i, row] of a.rows.entries()) {
      const parts = [fo, dom].map(x => x.rows[i][col('ginst_retail')] as number | null);
      assert.equal(fo.rows[i][0], row[0]);
      assert.ok(Math.abs((parts[0] ?? 0) + (parts[1] ?? 0) - row[col('inst_retail')]) < 2e-4, row[0]);
    }
    assert.ok(a.rows.some((x: unknown[]) => x[col('inst_retail')]), 'a score to compare');
    // without a group the answer is what it was
    const none = await call(base, 'POST', '/v1/leaderboard/custom', { from, to }, H);
    assert.ok(!none.body.columns.some((c: string) => GROUP_COLUMNS.includes(c)) && none.body.rows[0].length === none.body.columns.length);
    const out = await call(base, 'POST', '/v1/leaderboard/custom', { from: '2024-01-02', to }, H);
    assert.equal(out.status, 400); assert.match(out.body.fields[0].problem, new RegExp(`on or after ${M.sessions[0]}`));
    assert.match(out.body.say, new RegExp(`Pick a start on or after ${M.sessions[0]}\\.`)); sayable(out.body.say);
    const late = await call(base, 'POST', '/v1/leaderboard/custom', { from, to: '2099-01-01' }, H);
    assert.equal(late.status, 400); assert.equal(late.body.fields[0].field, 'to');
    assert.match(late.body.say, new RegExp(`Pick an end on or before ${M.as_of}\\.`)); sayable(late.body.say);
    const k = M.sessions.findIndex((d, i) => i > 0 && Date.parse(d) - Date.parse(M.sessions[i - 1]) > 86400000);
    const off = new Date(Date.parse(M.sessions[k - 1]) + 86400000).toISOString().slice(0, 10);   // a day between two sessions
    const gap = await call(base, 'POST', '/v1/leaderboard/custom', { from: off, to: off }, H);
    assert.equal(gap.status, 400); assert.equal(gap.body.say, `The range ${off} to ${off} holds no broker date. Pick a range with at least one session.`);
    sayable(gap.body.say);
    const extra = await call(base, 'POST', '/v1/leaderboard/custom', { from, to, window: 5 }, H);
    assert.equal(extra.status, 400); assert.equal(extra.body.fields[0].field, 'window');
    const unknown = await call(base, 'POST', '/v1/leaderboard/group', { group: 'f|sel||QQ|all' }, H);
    assert.equal(unknown.status, 400); assert.match(unknown.body.fields[0].problem, /unknown broker code\(s\) QQ/);
    assert.equal(unknown.body.say, 'Unknown broker code QQ. Pick brokers from the broker list.'); sayable(unknown.body.say);
    const two = await call(base, 'POST', '/v1/leaderboard/group', { group: 'f|sel||QQZZAA|all' }, H);
    assert.equal(two.body.say, 'Unknown broker codes QQ, ZZ. Pick brokers from the broker list.');
  } finally { await w.close() }
});

test('without leaderboard-day the routes answer not published; the Broker P&L routes are not disturbed', async () => {
  const { w, base } = await start(M, null);
  try {
    await w.leaderboard.tick();
    assert.equal(w.leaderboard.phase, 'not_published');
    const r = await call(base, 'POST', '/v1/leaderboard/group', { group: 'f|all|||inst' }, H);
    assert.equal(r.status, 404); assert.equal(r.body.error, 'leaderboard_not_published'); assert.match(r.body.message, /Fix:/);
    assert.equal((await call(base, 'POST', '/v1/leaderboard/group', { group: 'f|all|||inst' }, {})).status, 401);
    const h = await call(base, 'GET', '/health', undefined, {});
    assert.equal(h.body.leaderboard.phase, 'not_published');
  } finally { await w.close() }
});

test('UD153: the worker holds leaderboard-day\'s history of broker dates, so a Custom range over all of it is answered', async () => {
  // the Nego + Cash tab picks a Custom range from leaderboard-nonreg's sessions (the publisher's NONREG_SESSIONS); the
  // worker held a constant 300 of them (C1207-C03, F02): a range in the oldest dates was refused and its b2/b3 share lost
  const big = makeMarket({ stocks: 4, brokers: 6, sessions: 275, seed: 5, from: '2025-01-02' });
  for (const history of [260, 270]) {
    const { w, base } = await start(big, lbPublished(big, { history }));
    try {
      await w.leaderboard.tick();
      const held = w.leaderboard.held!;
      assert.equal(held.meta.history, history);
      assert.deepEqual(held.dates, big.sessions.slice(-history));
      const first = big.sessions[big.sessions.length - history], to = big.sessions[big.sessions.length - 1];
      const ok = await call(base, 'POST', '/v1/leaderboard/custom', { from: first, to }, H);
      assert.equal(ok.status, 200, ok.text); assert.equal(ok.body.sessions, history);
      const before = big.sessions[big.sessions.length - history - 1];
      const no = await call(base, 'POST', '/v1/leaderboard/custom', { from: before, to }, H);
      assert.equal(no.status, 400, no.text);
      assert.match(no.body.fields[0].problem, new RegExp(`the newest ${history}, leaderboard-day's history`));
    } finally { await w.close() }
  }
});

test('UD153: a history outside the z-score\'s need and the memory guard is refused, naming the bounds; absent is WINDOW', () => {
  const doc = lbDayDoc(M);
  assert.equal(parseLbDay(doc).history, WINDOW);
  assert.equal(parseLbDay({ ...doc, history: HISTORY_MIN }).history, HISTORY_MIN);
  for (const bad of [HISTORY_MIN - 1, HISTORY_MAX + 1, 312.5, '312', null])
    assert.throws(() => parseLbDay({ ...doc, history: bad }), (e: any) => e.code === 'DATA_INTEGRITY' && new RegExp(`from ${HISTORY_MIN} .* to ${HISTORY_MAX}`).test(e.message), String(bad));
});

test('a new publication with the same files keeps the snapshot; a new day is read alone', async () => {
  const { w, state, term } = await start(M);
  try {
    await w.leaderboard.tick();
    const sid = w.leaderboard.held!.sid;
    state.finished_at = '2026-12-07T11:00:00Z';
    await w.leaderboard.tick();
    assert.equal(w.leaderboard.held!.sid, sid); assert.equal(w.leaderboard.held!.finished_at, '2026-12-07T11:00:00Z');
    const next = makeMarket({ stocks: 8, brokers: 8, sessions: 91, seed: 11, from: '2025-07-01' });
    Object.assign(state, { finished_at: '2026-12-08T10:00:00Z', ...publish(next), leaderboard: lbPublished(next) });
    term.calls.length = 0;
    await w.leaderboard.tick();
    assert.equal(w.leaderboard.held!.meta.broker_date, next.as_of);
    const granted = term.calls.filter(c => c.path.endsWith('/xsection')).flatMap(c => c.body.names);
    assert.deepEqual(granted, [`broker-${next.as_of}`]);
  } finally { await w.close() }
});

/* ---- UD203: one ticker table (cara 2), 48-bit whole values (cara 4) -------------------------------------------------- */
test('UD203 cara 4: whole values from 0 to 2^48 - 1 are kept as 48 bits exactly; any other value keeps the day in floats', () => {
  const whole = Float64Array.from([0, 1, 4294967295, 4294967296, 4294967297, 123456789012345, MAX48 - 1]);
  const p = pack48(whole);
  assert.ok(p);
  const d = { bv: null, sv: null, bvH: p![0], bvL: p![1], svH: p![0], svL: p![1] };
  assert.deepEqual([...whole].map((_, r) => bvAt(d, r)), [...whole]);
  assert.deepEqual([...whole].map((_, r) => svAt(d, r)), [...whole]);
  for (const bad of [0.5, -1, MAX48, MAX48 + 2, NaN, Infinity]) assert.equal(pack48(Float64Array.from([1, bad])), null, String(bad));
  const f = { bv: Float64Array.from([2.5]), sv: Float64Array.from([3]), bvH: null, bvL: null, svH: null, svL: null };
  assert.equal(bvAt(f, 0), 2.5); assert.equal(svAt(f, 0), 3);
});

test('UD203 cara 2: a day keeps its tickers as ids of one table; positions are those of the file', () => {
  const day = ['ZZZB', 'AAAB', 'MMMB'], tick = tickIds(day), again = tickIds(['MMMB', 'ZZZB']);
  assert.equal(tick.constructor, Uint16Array);
  assert.equal(again[1], tick[0]);                                   // one id per ticker for the process
  assert.deepEqual([...positionsOf(tick, ['AAAB', 'QQQB', 'ZZZB', 'MMMB'])], [1, -1, 0, 2]);
  assert.equal(TICKERS.codes[tick[2]], 'MMMB');
});

test('UD203 cara 4: a day with a value that is not whole, or of 2^48 or more, keeps floats; every answer equals the restatement', async () => {
  const logs = captureLogs();
  const m = makeMarket({ stocks: 8, brokers: 8, sessions: 90, seed: 11, from: '2025-07-01' });
  const k1 = m.sessions.length - 4, k2 = m.sessions.length - 2;
  const pick = (k: number) => m.broker[m.sessions[k]].find(r => r[3] === 'Regular' && m.stocks.includes(r[0]) && r[2] === 'Foreign')!;
  const r1 = pick(k1), r2 = pick(k2);
  r1[4] = r1[4] + 0.5;                                               // not whole rupiah
  r2[4] = MAX48 + 2;                                                 // whole, beyond 48 bits (exact as a double)
  const { w, base } = await start(m);
  try {
    await w.leaderboard.tick();
    const line = logs.events('leaderboard_refresh').at(-1)!;
    assert.equal(line.days_float, 2); assert.equal(line.days_compact, m.sessions.length - 2);
    for (const [k, row] of [[k1, r1], [k2, r2]] as const) {
      const d = m.sessions[k];
      const r = await call(base, 'POST', '/v1/leaderboard/custom', { from: d, to: d }, H);
      assert.equal(r.status, 200, r.text);
      const col = (n: string) => r.body.columns.indexOf(n), got = r.body.rows.find((x: unknown[]) => x[0] === row[0]);
      const rows = m.broker[d].filter(x => x[0] === row[0] && x[3] === 'Regular');
      assert.equal(got[col('value')], pyRound(rows.reduce((s, x) => s + x[4], 0), 0), d);
      assert.equal(got[col('fbuy')], pyRound(rows.filter(x => x[2] === 'Foreign').reduce((s, x) => s + x[4], 0), 0), d);
    }
    const g = await call(base, 'POST', '/v1/leaderboard/group', { group: 'f|all|||all' }, H);
    assert.equal(g.status, 200, g.text);
    const want = restate(m, (_b, inv) => inv === 'Foreign');
    for (const k of [k1, k2, m.sessions.length - 1]) {
      const day = [...want.values()].map(x => x.get(m.sessions[k])).filter(x => x);
      assert.equal(g.body.market.buy[k], pyRound(day.reduce((s, x) => s + x!.buy, 0), 0), m.sessions[k]);
    }
  } finally { await w.close() }
});
