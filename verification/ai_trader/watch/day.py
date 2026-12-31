"""read only: the daily audit of the statistics EDGE counts, for every trade the AI traders have (the user 2026-12-30: "Untuk schedule harian, kamu juga nanti akan mengaudit hasil statistik yang dihitung oleh Edge untuk setiap thread yang
dijalankan oleh AI"). params.json: since, UTC seconds: trades opened or ended after it, and all that are open.

For each: is its signal in EDGE's count, and what did the count make of it beside what the trade made. For the rule it went in by, on its coin: every trade of the count is followed again from the candles by the code below, which shares nothing
with apps/asset-indicator-worker src/replay.ts, and the figures the AI and the page are shown are counted again from those. Whether the rule was true at a close is not judged again here: that is the same function live and counted.
Run beside the database with INDICATOR_WORKER_KEY (scripts/onboarding/run_job.sh); prints TRADE, RULE, FAILED and SUM lines."""
import base64, bisect, csv, datetime, gzip, io, json, math, os, sys, urllib.parse, urllib.request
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


def follow(entry, hours, rows, when, five=None, lines=False):
    """a trade of the count from the candles -> (percent after costs, when it was over, how far its stop was in percent). With `five`, the 5-minute candles, where they reach back to it: in at the open 5 minutes after the close `when`, as a trade goes in live, and out at the first open after its
    time; else in at the open that follows the close and out at the close of its last candle. None: the candles do not hold it to its end, or a line lays its stop or its target
    (with `lines` such a one is followed by its ATR all the same)"""
    i = rows['at'].get(when)
    if not i or not lines and (entry.get('stop_at') or entry.get('target_at')) or not rows['atr'][i - 1]:
        return None
    up, atr, decided = 1 if entry['side'] == 'long' else -1, rows['atr'][i - 1], rows['c'][i - 1]
    near, far = atr * entry['stop_atr'], atr * entry['target_atr']
    if near < decided * 2 * COST / 100:                     # never nearer than what going in and out costs, and the target as many times farther
        near, far = decided * 2 * COST / 100, far * decided * 2 * COST / 100 / near
    k = bisect.bisect_left(five['t'], when + 300) if five and five['t'][0] <= when else None
    live = k is not None and k < len(five['t']) and five['t'][k] < when + max(rows['step'], 600)              # nobody traded it for a whole candle of the rule: by the candles of the rule
    w, a = (five, k) if live else (rows, i)
    p, last = w['o'][a], i + max(1, round(hours * 3600 / rows['step'])) - 1
    stop, goal = p - up * near, p + up * far
    net = lambda x: (100 * up * (x - p) / p - COST * (1 + x / p), w['t'][j] + (300 if live else rows['step']), 100 * near / p)          # noqa: E731
    for j in range(a, len(w['o'])):
        o, worst, best = w['o'][j], w['l'][j] if up > 0 else w['h'][j], w['h'][j] if up > 0 else w['l'][j]
        if j > a and (up * (o - stop) <= 0 or up * (o - goal) >= 0 or live and w['t'][j] >= w['t'][a] + hours * 3600):
            return net(o)
        if up * (worst - stop) <= 0:
            return net(stop)
        if up * (best - goal) >= 0:
            return net(goal)
        if not live and j == last:
            return net(w['c'][j])
    return None


def again(*args):
    got = follow(*args)
    return got and got[0]


def candles(ticker, tf, since):
    raw = csv.DictReader(io.StringIO(ask('/v1/past?' + urllib.parse.urlencode({'ticker': ticker, 'tf': tf, 'keys': 'atr', 'since': since}))))
    t, out = [], {'step': STEP[tf], 'o': [], 'h': [], 'l': [], 'c': [], 'atr': []}
    for r in raw:
        when = r['time']
        t.append(int(when) if when.isdigit() else int(datetime.datetime.fromisoformat(when.replace('Z', '+00:00')).timestamp()))
        for k, n in (('o', 'open'), ('h', 'high'), ('l', 'low'), ('c', 'close'), ('atr', 'atr.atr')):
            out[k].append(float(r[n]) if r.get(n) else None)
    return {**out, 't': t, 'at': {x: i for i, x in enumerate(t)}, 'until': t[-1] + STEP[tf] if t else None}


def count(net):
    n, won, lost = len(net), [v for v in net if v > 0], [v for v in net if v <= 0]
    return [n, two(100 * len(won) / n), two(sum(net) / n), two(sum(won) / -sum(lost)) if sum(lost) else None] if n else [0, None, None, None]


def trades():
    """every trade of every strategy's count, [strategy, coin, the close, when it was over, percent after costs, the stop in percent], for a look at a whole account: gzip and base64 in numbered lines"""
    with psycopg.connect(os.environ['DATABASE_URL'], row_factory=dict_row, options='-c default_transaction_read_only=on -c statement_timeout=20000') as c:
        R = c.execute("""SELECT s.strategy_id, s.trader, s.name, s.version, s.status, s.launched, s.entry, least(s.hold_hours, a.hold_hours) AS hours, r.figures -> 'at' AS at, r.figures -> 'first' AS first, r.figures -> 'coins' AS coins,
                (SELECT array_agg(DISTINCT t::text) FROM ai_trader.experiment x CROSS JOIN unnest(x.tickers) t WHERE r.figures -> 'first' -> 'tests' @> to_jsonb(x.experiment_id)) AS seen
            FROM ai_trader.replay r JOIN ai_trader.strategy s USING (strategy_id) JOIN ai_trader.account a USING (trader) WHERE r.figures ? 'at'""").fetchall()
        A = c.execute("SELECT trader, risk_pct, least_leverage, max_leverage FROM ai_trader.account ORDER BY trader").fetchall()
    out, asks, fives = [], {}, {}
    for r in R:
        for t in r['at']:
            asks.setdefault((t, r['entry']['timeframe']), []).append(r)
    for (t, tf), rs in sorted(asks.items()):
        fives[t] = fives.get(t) or candles(t, '5m', '2026-11-06')
        rows = candles(t, tf, '2019-12-01')
        out += [[r['strategy_id'], t.split(':')[1], when, x[1], round(x[0], 4), round(x[2], 4)] for r in rs for when in r['at'][t] for x in [follow(r['entry'], r['hours'], rows, when, fives[t], True)] if x]
        say('DONE', [t, tf, len(out)])
    b = base64.b64encode(gzip.compress(json.dumps({'strategies': [{**r, 'at': None} for r in R], 'accounts': A, 'trades': out}, default=str).encode())).decode()
    n = -(-len(b) // 6000)
    for i in range(n):
        print(f'PART {i} {n} {b[6000 * i:6000 * (i + 1)]}', flush=True)
    print('END', flush=True); sys.exit(0)


def compare():
    """what the count was off by while a trade went in at the close itself: every strategy counted both ways by the code above on the same dates, those of the 5-minute
    candles, from the closes the count went in at. It asks for no count: that would stand in the way of the engine's own"""
    with psycopg.connect(os.environ['DATABASE_URL'], row_factory=dict_row, options='-c default_transaction_read_only=on -c statement_timeout=20000') as c:
        R = {str(r['strategy_id']): r for r in c.execute("SELECT s.strategy_id, s.trader, s.name, s.version, s.launched, s.entry, least(s.hold_hours, a.hold_hours) AS hours, r.figures -> 'at' AS at FROM ai_trader.replay r JOIN ai_trader.strategy s USING (strategy_id) JOIN ai_trader.account a USING (trader) WHERE r.figures ? 'at'")}
    asks, both = {}, {}
    for n, r in R.items():
        for t in r['at']:
            asks.setdefault((t, r['entry']['timeframe']), []).append(n)
    fives = {t: candles(t, '5m', '2026-11-06') for t in {t for t, _ in asks}}
    for (t, tf), ns in sorted(asks.items()):
        rows = candles(t, tf, '2026-10-20')
        for n in ns:
            for when in R[n]['at'][t]:
                old, new = (again(R[n]['entry'], R[n]['hours'], rows, when, x) for x in (None, fives[t])) if when >= fives[t]['t'][0] else (None, None)
                if old is not None and new is not None:
                    both.setdefault(n, []).append((new, old))
        say('DONE', [t, tf, len(ns)])
    for name, those in [('all', R), ('launched', [n for n in R if R[n]['launched']]), *((tf, [n for n in R if R[n]['entry']['timeframe'] == tf]) for tf in STEP)]:
        w = [x for n in those for x in both.get(n, [])]
        if w:
            say('BOTH', {'of': name, 'trades': len(w), 'as live [n, won %, a trade %, profit factor]': count([v for v, _ in w]), 'at the close': count([o for _, o in w]), 'another end (won or lost)': sum((v > 0) != (o > 0) for v, o in w), 'a trade differs by (median)': two(sorted(abs(v - o) for v, o in w)[len(w) // 2])})
    for n, w in sorted(both.items(), key=lambda x: -abs(sum(v - o for v, o in x[1]) / len(x[1]))):
        if len(w) >= 10:
            say('RULE2', [R[n]['trader'], R[n]['name'], R[n]['version'], R[n]['launched'], R[n]['entry']['timeframe'], len(w), two(sum(v for v, _ in w) / len(w)), two(sum(o for _, o in w) / len(w))])
    print('END', flush=True); sys.exit(0)


if P.get('compare'):
    compare()
if P.get('trades'):
    trades()
with psycopg.connect(os.environ['DATABASE_URL'], row_factory=dict_row, options='-c default_transaction_read_only=on -c statement_timeout=20000') as c:
    T = c.execute("""SELECT t.trade_id, t.trader, t.ticker::text AS ticker, t.side, t.status, t.strategy_id, s.name, s.version, s.entry AS rule, least(s.hold_hours, a.hold_hours) AS hours, d.by_edge, d.candle_closed_at, d.signal_id, t.entry_at, t.entry, t.exit, t.price,
            t.ended_at, t.ended_by, t.by_rule, t.result_r, t.result_usd, t.funding_usd, t.quantity, g.result_r AS rule_r, g.ended_by AS rule_ended_by, r.figures, r.counted_at, r.wrong
        FROM ai_trader.trade t JOIN ai_trader.strategy s USING (strategy_id) JOIN ai_trader.account a ON a.trader = t.trader JOIN ai_trader.decision d USING (decision_id) LEFT JOIN ai_trader.signal g ON g.signal_id = d.signal_id
        LEFT JOIN ai_trader.replay r ON r.strategy_id = t.strategy_id WHERE t.status IN ('open', 'closed') ORDER BY t.trade_id""").fetchall()
    own = {}
    for x in c.execute("SELECT r.strategy_id, x.ticker::text AS ticker, x.trades, x.win_rate_pct, x.average_net_pct FROM ai_trader.replay r JOIN ai_trader.experiment_coin x ON x.experiment_id = (r.figures -> 'test' ->> 0)::bigint AND x.rule = r.figures -> 'test' ->> 1"):
        own.setdefault(x['strategy_id'], {})[x['ticker']] = [x['trades'], two(x['win_rate_pct']), two(x['average_net_pct'])]
    late = c.execute("SELECT s.trader, s.name, s.version, s.launched, r.counted_at, r.wrong FROM ai_trader.replay r JOIN ai_trader.strategy s USING (strategy_id) WHERE r.wrong IS NOT NULL OR r.counted_at < now() - interval '26 hours' ORDER BY s.launched DESC, 1, 2").fetchall()
    NEAR = c.execute("""SELECT trade, trader, level, array_agg(at ORDER BY at) AS at FROM (
          SELECT r.run_id, r.trader, m[1]::bigint AS trade, m[3] AS level, m[2] AS far, max(w.at) AT TIME ZONE 'Asia/Jakarta' AS at FROM ai_trader.run r
          CROSS JOIN LATERAL (SELECT r.called_at AS at, r.reasons::text AS words UNION ALL SELECT a.at, a.words FROM ai_trader.added a WHERE a.run_id = r.run_id) w
          CROSS JOIN LATERAL regexp_matches(w.words, 'Trade (\\d+), your [a-z]+ in [^ ]+, is ([0-9.]+)%% from its (stop|target)', 'g') m WHERE r.called_at > to_timestamp(%s) GROUP BY 1, 2, 3, 4, 5) x
        GROUP BY 1, 2, 3 ORDER BY 1, 3""", (SINCE,)).fetchall()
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
        rows, five = candles(t['ticker'], tf, '2019-12-01'), candles(t['ticker'], '5m', '2026-11-06')
        checked = [(when, v, again(t['rule'], t['hours'], rows, when, five)) for when, v in got['trades']]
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
# how often a trade called its AI because the price came near its stop or target (the user 2026-12-31: "Cek nanti dipanggil brp kali masukan schedule"). What came while its AI was at work stands in the call and as added: counted once
for r in NEAR:
    at = r['at']
    say('NEAR', {'trade': r['trade'], 'trader': r['trader'], 'level': r['level'], 'times': len(at), 'at (WIB)': [f'{x:%d %H:%M}' for x in at], 'least minutes between two': min((round((b - a).total_seconds() / 60) for a, b in zip(at, at[1:])), default=None)})
# all that ended, beside what was to be expected of the rules they went in by
done = [t for t in T if t['status'] == 'closed' and t['figures'] and t['figures']['all'][0]]
if done:
    say('SUM', {'ended': sum(t['status'] == 'closed' for t in T), 'with a count of their rule': len(done), 'won': sum(t['result_r'] > 0 for t in done), 'to be expected': two(sum(t['figures']['all'][1] / 100 for t in done)),
                'give or take (one standard deviation)': two(math.sqrt(sum(t['figures']['all'][1] / 100 * (1 - t['figures']['all'][1] / 100) for t in done))), 'average R': two(sum(t['result_r'] for t in done) / len(done))})
print('END', flush=True)
