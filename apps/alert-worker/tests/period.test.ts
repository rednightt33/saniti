/* Check round r2 E-01 (run agents_20261218-alerts-r2, verified by the session): a weekly or monthly alert whose period's
   last weekday had no session (Fri 25 Dec 2026, Thu 31 Dec 2026 holidays) was lost: the reading kept for the running
   period never learnt the period ended (the frame's stamp held no clock), and once the next period's first live bar came
   the old period's close was dated at its last session, past the catch-up window. The period now closes by the clock
   (market.ts buildFrame stamp, periodRows), and a bar-close alert fires within a reading of the period's end; a worker
   that sees the next period's first bar first still fires it (late). */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { Evaluator } from '../src/loop.ts';
import type { History, HistorySource, LiveSource } from '../src/market.ts';
import { Sites } from '../src/sites.ts';
import { openOfKey } from '../src/live.ts';

function days(from: string, to: string, skip: string[] = []): string[] {
  const out: string[] = [];
  for (let t = Date.parse(from + 'T00:00:00Z'); t <= Date.parse(to + 'T00:00:00Z'); t += 86400000) {
    const d = new Date(t), w = d.getUTCDay(), s = d.toISOString().slice(0, 10);
    if (w && w < 6 && !skip.includes(s)) out.push(s);
  }
  return out;
}
class H implements HistorySource {
  dates: string[];
  constructor(dates: string[]) { this.dates = dates }
  history(_t: string, tf: string): Promise<History | null> {
    if (tf !== 'D') return Promise.resolve(null);
    const C = this.dates.map((_, i) => 100 + i);
    return Promise.resolve({ dates: this.dates, bars: { O: C, H: C, L: C, C, V: C.map(() => 1000) } as never, generated: 'g' + this.dates.length, broker: null });
  }
  classification() { return Promise.resolve({}) }
}
/** The waiting firings, acknowledged as edge-bff does (a firing stays waiting until acknowledged). */
function take(sites: Sites) {
  const f = sites.exchange('beta', 'v1', null, []).firings;
  sites.exchange('beta', 'v1', null, f.map(x => x.firing_id));
  return f;
}
const alertOf = (tf: string) => ({ alert_id: 'a_' + '1'.padStart(20, '0'), ticker: 'AAAA', timeframe: tf, trigger: 'bar_close', state: null,
  conditions: [{ kind: 'test', test: { kind: 'state', lhs: { kind: 'price', field: 'close' }, op: 'gt', rhs: { value: 1 } } }] });

for (const [tf, dates, first, endAt, bar] of [
  ['1W', days('2026-06-01', '2026-12-24'), '2026-12-22T10:00:00+07:00', '2026-12-28T00:00:00+07:00', '2026-12-21'],
  ['1M', days('2026-06-01', '2026-12-30'), '2026-12-29T10:00:00+07:00', '2027-01-01T00:00:00+07:00', '2026-12-01'],
] as const) test(`r2 E-01: a ${tf} bar-close alert whose period ended on a holiday fires within a reading of the period's end`, async () => {
  const sites = new Sites(); let now = Date.parse(first);
  const ev = new Evaluator(sites, new H([...dates]), null, { now: () => now });
  sites.exchange('beta', 'v1', [alertOf(tf)], []);
  await ev.cycle(); assert.equal(take(sites).length, 0, 'the running period: nothing yet');
  const end = Date.parse(endAt), got: { at: number; bar: string }[] = [];
  for (let t = end - 3600_000; t < end + 3600_000; t += 60_000) {
    now = t; await ev.cycle();
    for (const f of take(sites)) got.push({ at: t, bar: (f as { bar_time: string }).bar_time });
  }
  assert.equal(got.length, 1, JSON.stringify(got));
  assert.ok(got[0].at >= end && got[0].at < end + 120_000, `fired at the period's end (${new Date(got[0].at).toISOString()})`);
  assert.equal(got[0].bar, bar);
});

test('r2 E-01: a worker that first reads the next week\'s live bar (Monday 09:05) still reads the holiday-ended week (in the Log, as any bar read hours late)', async () => {
  const sites = new Sites(); let now = Date.parse('2026-12-22T10:00:00+07:00'), monday = false;
  const live: LiveSource = { read: async (_tf, t) => monday && t === 'AAAA'
    ? [{ b: openOfKey('2026-12-28'), key: '2026-12-28', o: 130, h: 130, l: 130, c: 130, v: 1, closedMs: null, p: openOfKey('2026-12-24'), seq: 1 }] : [] };
  const ev = new Evaluator(sites, new H(days('2026-06-01', '2026-12-24')), live, { now: () => now });
  sites.exchange('beta', 'v1', [alertOf('1W')], []);
  await ev.cycle(); take(sites);
  now = Date.parse('2026-12-28T09:05:00+07:00'); monday = true;      // asleep over the weekend: the first reading is Monday's
  await ev.cycle();
  const f = take(sites) as unknown as { bar_time: string; late?: boolean; log_only?: boolean }[];
  assert.equal(f.length, 1, JSON.stringify(f));
  assert.equal(f[0].bar_time, '2026-12-21');
  // dated at the period's end (Mon 00:00), not at Thursday's session (89 hours before, past the catch-up window: lost);
  // 9 hours late, it is written to the Log and not sent, as any bar read more than an hour after its close (UD330 3A)
  assert.equal(f[0].late, true);
  assert.equal(f[0].log_only, true);
});
