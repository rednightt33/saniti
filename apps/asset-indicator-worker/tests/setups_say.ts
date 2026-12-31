/* What the service answers to edge-bff (src/setups.ts), on a made-up market, for a test of the other side (apps/edge-bff/tests/test_strategy_added.py): {body, chart: [rule id, coin]} on stdin, {exchange, bars, chart} on stdout. */
import { Setups } from '../src/setups.ts';
import { contractOf, walk } from './fakes.ts';
import { days, mkt, stand, T } from './stand.ts';
let said = ''; for await (const part of process.stdin) said += part; const q = JSON.parse(said), s = await stand(q.coins.map((c: string, i: number) => { const five = walk(100 + i, days * 288); return mkt(c, { five, contract: contractOf(five, 200 + i), whole: true }) }), T + 90); await s.look();
const S = new Setups(s.room), exchange = await S.exchange({ ...q.body, since: T - 3 * 86400 }), rule = q.body.rules.find((r: any) => r.id === q.chart[0]); process.stdout.write(JSON.stringify({ now: T + 90, exchange, bars: S.bars(q.chart[1], null), chart: S.chart(rule, q.chart[1], null, false) }), () => process.exit(0));
