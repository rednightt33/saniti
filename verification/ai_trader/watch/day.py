"""read only: the daily audit of the statistics EDGE counts, for every trade the AI traders have (the user 2026-12-30: "Untuk schedule harian, kamu juga nanti akan mengaudit hasil statistik yang dihitung oleh Edge untuk setiap thread yang
dijalankan oleh AI"). params.json: since, UTC seconds: trades opened or ended after it, and all that are open.

For each: is its signal in EDGE's count, and what did the count make of it beside what the trade made. For the rule it went in by, on its coin: every trade of the count is followed again from the candles by the code below, which shares nothing
with apps/asset-indicator-worker src/replay.ts, and the figures the AI and the page are shown are counted again from those. Whether the rule was true at a close is not judged again here: that is the same function live and counted.
Run beside the database with INDICATOR_WORKER_KEY (scripts/onboarding/run_job.sh); prints TRADE, RULE, FAILED and SUM lines."""
import csv, gzip, io, json, math, os, sys, urllib.parse, urllib.request
import psycopg
from psycopg.rows import dict_row

P = json.load(open(sys.argv[1])) if len(sys.argv) > 1 else json.load(open('params.json')); SINCE, WORKER = P.get('since', 0), 'http://asset-indicator-worker.railway.internal:8080'
COST, REWARD, STEP = .1, 1.2, {'5m': 300, '15m': 900, '1h': 3600, '4h': 14400}
two = lambda v: None if v is None else round(v, 2)
say = lambda k, v: print(k + ' ' + json.dumps(v, default=str, ensure_ascii=False), flush=True)


def ask(path, body=None):
    q = urllib.request.Request(WORKER + path, data=body and json.dumps(body).encode(), headers={'x-indicator-worker-key': os.environ['INDICATOR_WORKER_KEY'], 'content-type': 'application/json'})
    with urllib.request.urlopen(q, timeout=300) as a:
        b = a.read()
    return (gzip.decompress(b) if b[:2] == b'\x1f\x8b' else b).decode()


def again(entry, hours, rows, when):
    """a trade of the count from the candles: in at the open that follows the close `when`, out at the stop, the target or its time -> percent after costs; None: the candles do not hold it, or a line lays its stop or its target"""
    i = rows['at'].get(when)
    if not i or entry.get('stop_at') or entry.get('target_at') or not rows['atr'][i - 1]:
        return None
    up, atr, p, decided = 1 if entry['side'] == 'long' else -1, rows['atr'][i - 1], rows['o'][i], rows['c'][i - 1]
    near, far = atr * entry['stop_atr'], atr * entry['target_atr']
    if near < decided * 2 * COST / 100:                     # never nearer than what going in and out costs, and the target as many times farther
        near, far = decided * 2 * COST / 100, far * decided * 2 * COST / 100 / near
    stop, goal, last = p - up * near, p + up * far, i + max(1, round(hours * 3600 / rows['step'])) - 1
    for j in range(i, min(last + 1, len(rows['o']))):
        o, worst, best = rows['o'][j], rows['l'][j] if up > 0 else rows['h'][j], rows['h'][j] if up > 0 else rows['l'][j]
        if j > i and (up * (o - stop) <= 0 or up * (o - goal) >= 0):
            out = o
        elif up * (worst - stop) <= 0:
            out = stop
        elif up * (best - goal) >= 0:
            out = goal
        elif j == last:
            out = rows['c'][j]
        else:
            continue
        return 100 * up * (out - p) / p - COST * (1 + out / p)
    return None


def candles(ticker, tf, since):
    raw = csv.DictReader(io.StringIO(ask('/v1/past?' + urllib.parse.urlencode({'ticker': ticker, 'tf': tf, 'keys': 'atr', 'since': since}))))
    t, out = [], {'step': STEP[tf], 'o': [], 'h': [], 'l': [], 'c': [], 'atr': []}
    for r in raw:
        when = r['time']
        t.append(int(when) if when.isdigit() else int(__import__('datetime').datetime.fromisoformat(when.replace('Z', '+00:00')).timestamp()))
        for k, n in (('o', 'open'), ('h', 'high'), ('l', 'low'), ('c', 'close'), ('atr', 'atr.atr')):
            out[k].append(float(r[n]) if r.get(n) else None)
    return {**out, 'at': {x: i for i, x in enumerate(t)}, 'until': t[-1] + STEP[tf] if t else None}


def count(net):
    n, won, lost = len(net), [v for v in net if v > 0], [v for v in net if v <= 0]
    return [n, two(100 * len(won) / n), two(sum(net) / n), two(sum(won) / -sum(lost)) if sum(lost) else None] if n else [0, None, None, None]


with psycopg.connect(os.environ['DATABASE_URL'], row_factory=dict_row, options='-c default_transaction_read_only=on -c statement_timeout=20000') as c:
    T = c.execute("""SELECT t.trade_id, t.trader, t.ticker::text AS ticker, t.side, t.status, t.strategy_id, s.name, s.version, s.entry AS rule, least(s.hold_hours, a.hold_hours) AS hours, d.by_edge, d.candle_closed_at, d.signal_id, t.entry_at, t.entry, t.exit, t.price,
            t.ended_at, t.ended_by, t.by_rule, t.result_r, t.result_usd, t.funding_usd, t.quantity, g.result_r AS rule_r, g.ended_by AS rule_ended_by, r.figures, r.counted_at, r.wrong
        FROM ai_trader.trade t JOIN ai_trader.strategy s USING (strategy_id) JOIN ai_trader.account a ON a.trader = t.trader JOIN ai_trader.decision d USING (decision_id) LEFT JOIN ai_trader.signal g ON g.signal_id = d.signal_id
        LEFT JOIN ai_trader.replay r ON r.strategy_id = t.strategy_id WHERE t.status IN ('open', 'closed') ORDER BY t.trade_id""").fetchall()
    own = {}
    for x in c.execute("SELECT r.strategy_id, x.ticker::text AS ticker, x.trades, x.win_rate_pct, x.average_net_pct FROM ai_trader.replay r JOIN ai_trader.experiment_coin x ON x.experiment_id = (r.figures -> 'test' ->> 0)::bigint AND x.rule = r.figures -> 'test' ->> 1"):
        own.setdefault(x['strategy_id'], {})[x['ticker']] = [x['trades'], two(x['win_rate_pct']), two(x['average_net_pct'])]
    late = c.execute("SELECT s.trader, s.name, s.version, s.launched, r.counted_at, r.wrong FROM ai_trader.replay r JOIN ai_trader.strategy s USING (strategy_id) WHERE r.wrong IS NOT NULL OR r.counted_at < now() - interval '26 hours' ORDER BY s.launched DESC, 1, 2").fetchall()
for x in late:
    say('FAILED', x)

mine = [t for t in T if t['status'] == 'open' or (t['ended_at'] or t['entry_at']).timestamp() > SINCE or t['entry_at'].timestamp() > SINCE]
rules, told = {}, {}
for t in mine:
    key = t['strategy_id'], t['ticker']
    if key in rules or not t['rule'] or not t['figures']:
        continue
    f, tf = t['figures']['coins'].get(t['ticker']) or {}, t['rule']['timeframe']
    try:
        got = next(x for x in json.loads(ask('/v1/replay', {'ticker': t['ticker'], 'timeframe': tf, 'cost_pct': COST, 'least_reward': REWARD, 'rules': [{'id': '1', 'entry': t['rule'], 'hours': t['hours']}]}))['rules'])
        if 'error' in got:
            raise RuntimeError(got['error'])
        rows = candles(t['ticker'], tf, '2019-12-01')
        checked = [(when, v, again(t['rule'], t['hours'], rows, when)) for when, v in got['trades']]
        off = [[when, two(v), two(w)] for when, v, w in checked if w is not None and abs(v - w) > .02]
        rules[key] = {'until': got['until'], 'trades': dict(map(tuple, got['trades']))}
        stored = f.get('all') and [f['all'][0], f['all'][1], f['all'][4], f['all'][7]]
        say('RULE', {'trader': t['trader'], 'strategy': f'{t["name"]} v{t["version"]}', 'coin': t['ticker'], 'tf': tf, 'shown [trades, won %, a trade %, profit factor]': stored, 'counted again': count([v for _, v in got['trades']]),
                     'from the candles by other code': count([w for _, _, w in checked if w is not None]), 'followed': sum(w is not None for *_, w in checked), 'apart by more than .02': len(off), 'examples': off[:4], 'its AI': own.get(t['strategy_id'], {}).get(t['ticker']),
                     'first test': (t['figures'].get('first') or {}) | {}, 'counted_at': t['counted_at'], 'wrong': t['wrong']})
    except Exception as e:  # noqa: BLE001 - one rule that cannot be read costs no other
        say('RULE', {'trader': t['trader'], 'strategy': f'{t["name"]} v{t["version"]}', 'coin': t['ticker'], 'error': f'{type(e).__name__}: {e}'[:200]})
for t in mine:
    r, when = rules.get((t['strategy_id'], t['ticker'])), int(t['candle_closed_at'].timestamp())
    out, up = t['exit'] or t['price'], 1 if t['side'] == 'long' else -1
    made = 100 * up * (out - t['entry']) / t['entry'] - COST * (1 + out / t['entry']) + 100 * t['funding_usd'] / (t['quantity'] * t['entry'])
    if not t['by_edge']:
        there = 'its AI went in itself: no entry of the rule'
    elif not r:
        there = 'the rule could not be counted'
    elif when in r['trades']:
        there = 'yes'
    else:
        there = 'not yet: the count ends before it' if when + STEP[t['rule']['timeframe']] >= r['until'] else 'NOT THERE'          # one whose end is not in the candles yet is left out too
        if there == 'NOT THERE' and when + t['hours'] * 3600 > r['until']:
            there = 'not yet: its end is not in the count'
    say('TRADE', {'trade': t['trade_id'], 'trader': t['trader'], 'coin': t['ticker'], 'side': t['side'], 'strategy': f'{t["name"]} v{t["version"]}', 'status': t['status'], 'signal': t['candle_closed_at'], 'in the count': there,
                  'by the count %': two(r['trades'].get(when)) if r else None, 'made %': two(made), 'made R': two(t['result_r']), 'by the rule R': two(t['rule_r']), 'ended_by': t['ended_by'], 'rule ended_by': t['rule_ended_by'], 'by its rules': t['by_rule']})
# all that ended, beside what was to be expected of the rules they went in by
done = [t for t in T if t['status'] == 'closed' and t['figures'] and t['figures']['all'][0]]
if done:
    say('SUM', {'ended': sum(t['status'] == 'closed' for t in T), 'with a count of their rule': len(done), 'won': sum(t['result_r'] > 0 for t in done), 'to be expected': two(sum(t['figures']['all'][1] / 100 for t in done)),
                'give or take (one standard deviation)': two(math.sqrt(sum(t['figures']['all'][1] / 100 * (1 - t['figures']['all'][1] / 100) for t in done))), 'average R': two(sum(t['result_r'] for t in done) / len(done))})
print('END', flush=True)
