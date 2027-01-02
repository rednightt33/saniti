/* EXEC-ALERT-LINE-GAP (the load test of 2026-12-18, cost): TerminalHistory asks terminal-api again every `refreshMs`. While
   terminal-api names the same files, the History it answered before is answered again, the same object: nothing is read
   or decoded, and what the worker keeps per History (the converted bars, the Flow computations of its broker data) stays.
   A new file, or a new manifest time, is read; a source that fails answers the kept History. */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { TerminalHistory } from '../src/market.ts';

function fake() {
  const state = { generated: 'g1', price: 'a'.repeat(64), broker: 'b'.repeat(64), bundles: 0, loads: 0, fail: false };
  const files = (datasets: readonly string[]) => datasets.filter(d => d !== 'events').map(d => ({ dataset: d, sha256: d === 'price' ? state.price : state.broker }));
  const client = {
    bundle: async (ticker: string, datasets: readonly string[]) => {
      state.bundles++;
      if (state.fail) throw new Error('terminal-api is away');
      return { ticker, generated_at: state.generated, granted_at: 0, expires_in_seconds: 60, intraday: null, timeframes: {},
        datasets: Object.fromEntries(files(datasets).map(f => [f.dataset, { data_through: null, first_year: null, files: [{ url: 'https://x/y', sha256: f.sha256, bytes: 1 }] }])) };
    },
    loadTicker: async (ticker: string, datasets: readonly string[]) => {
      state.loads++;
      if (state.fail) throw new Error('terminal-api is away');
      return { ticker, generated_at: state.generated, files: files(datasets), prices: { dates: ['2026-12-17'], bars: { O: [1], H: [1], L: [1], C: [1], V: [1] } },
        broker_columns: datasets.includes('broker') ? { rows: 0, dates: [] } : null, broker_basis: null };
    },
    reference: async () => [],
  };
  return { state, client: client as never };
}

test('a refresh answers the kept History while terminal-api names the same files; a new file or manifest time is read', async () => {
  const { state, client } = fake();
  let now = 0;
  const hist = new TerminalHistory(client, 300_000, () => now);
  const first = await hist.history('BBCA', 'D', true);
  assert.ok(first && first.broker);
  assert.deepEqual([state.bundles, state.loads], [0, 1], 'the first reading loads');
  now = 100_000;
  assert.equal(await hist.history('BBCA', 'D', true), first);
  assert.deepEqual([state.bundles, state.loads], [0, 1], 'within half of refreshMs: nothing asked (a first reading is dated up to that far back, so not every ticker is asked again in one reading)');
  now = 400_000;
  const again = await hist.history('BBCA', 'D', true);
  assert.equal(again, first, 'the same object, its broker columns too');
  assert.equal(again!.broker!.columns, first.broker!.columns);
  assert.deepEqual([state.bundles, state.loads, hist.stats.same], [1, 1, 1], 'the files asked, none decoded');
  now = 500_000;
  await hist.history('BBCA', 'D', true);
  assert.equal(state.bundles, 1, 'kept another refreshMs from the check');
  // the evening's broker file
  state.broker = 'c'.repeat(64); now = 800_000;
  const next = await hist.history('BBCA', 'D', true);
  assert.notEqual(next, first);
  assert.deepEqual([state.bundles, state.loads], [2, 2]);
  assert.notEqual(next!.broker!.columns, first.broker!.columns, 'a new broker file: its own broker data');
  // the evening's price file alone: read again, the broker data object kept (its Flow computations with it)
  state.price = 'd'.repeat(64); now = 1_200_000;
  const priced = await hist.history('BBCA', 'D', true);
  assert.notEqual(priced, next);
  assert.equal(priced!.broker, next!.broker, 'the broker files did not change: the same broker data object');
  assert.equal(state.loads, 3);
  // the same files under a new manifest time: read (the stamp of a reading holds that time)
  state.generated = 'g2'; now = 1_600_000;
  const g2 = await hist.history('BBCA', 'D', true);
  assert.notEqual(g2, priced);
  assert.equal(g2!.generated, 'g2');
  // terminal-api away: the kept History
  state.fail = true; now = 2_000_000;
  assert.equal(await hist.history('BBCA', 'D', true), g2);
  // a price alert's frame of the same ticker is kept apart (no broker data); check round r2 L-05: after a failure the files'
  // source is down for its backoff (15 s): a ticker never read waits, and is read once the backoff has passed
  state.fail = false;
  await assert.rejects(hist.history('BBCA', 'D', false), /not readable now/);
  assert.deepEqual([hist.gate.failing, hist.gate.open(now)], [true, false]);
  now = 2_016_000;
  const price = await hist.history('BBCA', 'D', false);
  assert.equal(price!.broker, null);
});

test('the tickers first read together are asked again over many readings, not all in one', async () => {
  const { state, client } = fake();
  let now = 0;
  const hist = new TerminalHistory(client, 300_000, () => now);
  const tickers = Array.from({ length: 200 }, (_, k) => `T${k}`);
  for (const t of tickers) await hist.history(t, 'D', false);
  const asked: number[] = [];
  for (now = 15_000; now <= 300_000; now += 15_000) { const b = state.bundles; for (const t of tickers) await hist.history(t, 'D', false); asked.push(state.bundles - b) }
  assert.equal(asked.reduce((a, b) => a + b, 0), 200, 'each asked once within refreshMs');
  assert.equal(asked.slice(0, 9).reduce((a, b) => a + b, 0), 0, 'none in the first half');
  assert.ok(Math.max(...asked) <= 60, `no reading asks most of them (${asked.join(' ')})`);
  // from then on every refreshMs each, still apart
  const again: number[] = [];
  for (; now <= 600_000; now += 15_000) { const b = state.bundles; for (const t of tickers) await hist.history(t, 'D', false); again.push(state.bundles - b) }
  assert.equal(again.reduce((a, b) => a + b, 0), 200);
  assert.ok(Math.max(...again) <= 60, again.join(' '));
});

/* check round r2 L-01, L-05 (gate.ts): a source that hangs or fails costs one wait per reading, not one per pair, and is
   asked again after its backoff; the failure is in /health and the log */
test('r2 L-05: a failing terminal-api is not asked again for every ticker at every reading; it is asked again after the backoff', async () => {
  const { state, client } = fake();
  let now = 0;
  const hist = new TerminalHistory(client, 300_000, () => now);
  for (const t of ['AAAA', 'BBBB', 'CCCC']) await hist.history(t, 'D', false);
  const loaded = state.loads;
  state.fail = true; now = 1_000_000;
  for (const t of ['AAAA', 'BBBB', 'CCCC']) assert.ok(await hist.history(t, 'D', false), 'the kept bars are read');
  const asked = state.loads + state.bundles;
  assert.ok(asked - loaded <= 1, `one ask reached terminal-api while it failed (${asked - loaded})`);
  now = 1_005_000;
  for (const t of ['AAAA', 'BBBB', 'CCCC']) await hist.history(t, 'D', false);
  assert.equal(state.loads + state.bundles, asked, 'none during the backoff');
  state.fail = false; now = 1_016_000;
  await hist.history('AAAA', 'D', false);
  assert.ok(state.loads + state.bundles > asked, 'asked again after the backoff');
  assert.equal(hist.gate.failing, false);
});

test('M2070: a stock whose broker data was let go: the bars and the stamp go on, the files are asked as before, and it is loaded again only for an alert that has to read it', async () => {
  const { state, client } = fake(); let now = 0;
  const hist = new TerminalHistory(client, 300_000, () => now), first = (await hist.history('BBCA', 'D', true))!;
  hist.release('BBCA', 'D'); hist.release('BBCA', 'D'); hist.release('GOTO', 'D');
  const light = (await hist.history('BBCA', 'D', true))!;
  assert.deepEqual([light.light, light.broker, light.dates, light.generated], [true, null, first.dates, first.generated]); assert.equal(state.loads, 1, 'nothing loaded for it');
  assert.ok(first.broker && !first.light, 'what a reading holds is not taken from it');
  now = 400_000; assert.equal(await hist.history('BBCA', 'D', true), light); assert.deepEqual([state.bundles, state.loads], [1, 1], 'the same files: still none decoded');
  const whole = (await hist.history('BBCA', 'D', true, false, true))!; assert.ok(whole.broker && !whole.light); assert.equal(state.loads, 2);
  assert.equal(await hist.history('BBCA', 'D', true, false, true), whole, 'held until it is let go again'); assert.equal(state.loads, 2);
  // a new file while it is let go: loaded with everything, as an alert reads it then
  hist.release('BBCA', 'D'); state.broker = 'e'.repeat(64); now = 900_000;
  const next = (await hist.history('BBCA', 'D', true))!; assert.ok(next.broker && !next.light); assert.equal(state.loads, 3);
  // terminal-api away: the light one goes on, and one that is needed whole waits rather than being read without its brokers
  hist.release('BBCA', 'D'); state.fail = true; now = 1_500_000;
  assert.equal((await hist.history('BBCA', 'D', true))!.light, true); await assert.rejects(hist.history('BBCA', 'D', true, false, true));
});
