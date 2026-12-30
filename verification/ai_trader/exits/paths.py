"""read only: how far the price went for and against each trade EDGE counts of every strategy, in ATR, and when, so that any stop, target and longest time can be weighed afterwards (exits.py), beside entries without a signal
on the same dates. The user 2026-12-30: "average win dan average loss-nya jomplang". On the candles of the rule, in at the open after the close. Run beside the database with INDICATOR_WORKER_KEY."""
import base64, csv, datetime, gzip, io, json, os, random, sys, urllib.parse, urllib.request
import psycopg
from psycopg.rows import dict_row

WORKER, STEP = 'http://asset-indicator-worker.railway.internal:8080', {'5m': 300, '15m': 900, '1h': 3600, '4h': 14400}
ADV, FAV, HOURS = [.75, 1, 1.25, 1.5, 2, 2.5, 3, 4], [1.5, 2, 3, 4, 4.5, 5, 6, 8, 10, 12, 15, 20], [24, 48, 96, 168]
TRAIL = [(1.5, 2), (2, 2), (2, 3), (2, 4), (3, 3), (3, 4)]             # (first stop, how far it follows the best price behind), both in ATR
random.seed(3)


def candles(t, tf):
    q = urllib.request.Request(WORKER + '/v1/past?' + urllib.parse.urlencode({'ticker': t, 'tf': tf, 'keys': 'atr', 'since': '2019-12-01'}), headers={'x-indicator-worker-key': os.environ['INDICATOR_WORKER_KEY']})
    with urllib.request.urlopen(q, timeout=300) as a:
        b = a.read()
    out = []
    for r in csv.DictReader(io.StringIO((gzip.decompress(b) if b[:2] == b'\x1f\x8b' else b).decode())):
        out.append((int(datetime.datetime.fromisoformat(r['time'].replace('Z', '+00:00')).timestamp()), *(float(r[k]) if r[k] else None for k in ('open', 'high', 'low', 'close', 'atr.atr'))))
    return out


def path(rows, i, up, s):
    """a trade in at the open of candle i -> [ATR in % of the price, when each distance against it was first met (candles, -1: never in 168 hours), the same for it, the close after 24, 48, 96, 168 hours in ATR,
    and of each trail its end in ATR and after how many candles, for 48 and for 168 hours]; None: the candles do not reach 168 hours on"""
    atr, p, n = rows[i - 1][5], rows[i][1], 168 * 3600 // s
    if not atr or i + n > len(rows):
        return None
    adv, fav, ends, ka, kf = [-1] * len(ADV), [-1] * len(FAV), [], 0, 0
    tr = [[-a, 0., None, None] for a, _ in TRAIL]                # its stop now, the best so far, the end within 48 and 168 hours
    marks = [h * 3600 // s - 1 for h in HOURS]
    for j in range(n):
        _, o, h, l, c, _ = rows[i + j]
        o, hi, lo, c = up * (o - p) / atr, up * ((h if up > 0 else l) - p) / atr, up * ((l if up > 0 else h) - p) / atr, up * (c - p) / atr
        while ka < len(ADV) and lo <= -ADV[ka]:
            adv[ka] = j; ka += 1
        while kf < len(FAV) and hi >= FAV[kf]:
            fav[kf] = j; kf += 1
        for (a, b), x in zip(TRAIL, tr):
            if x[3] is None:
                if lo <= x[0]:
                    x[3] = (min(o, x[0]) if j else x[0], j)
                    x[2] = x[2] or x[3]
                else:
                    x[1] = max(x[1], hi); x[0] = max(x[0], x[1] - b)
                    if j == marks[1]:
                        x[2] = (c, j)
                    if j == n - 1:
                        x[3] = (c, j)
        if j in marks:
            ends.append(round(c, 2))
    return [round(100 * atr / p, 3), adv, fav, ends, [[round(x[2][0], 2), x[2][1], round(x[3][0], 2), x[3][1]] for x in tr]]


with psycopg.connect(os.environ['DATABASE_URL'], row_factory=dict_row, options='-c default_transaction_read_only=on -c statement_timeout=20000') as c:
    R = c.execute("SELECT s.strategy_id, s.entry, r.figures -> 'at' AS at FROM ai_trader.replay r JOIN ai_trader.strategy s USING (strategy_id) WHERE r.figures ? 'at'").fetchall()
asks, out, base = {}, [], []
for r in R:
    for t, at in r['at'].items():
        asks.setdefault((t, r['entry']['timeframe']), []).append((r, at))
for (t, tf), rs in sorted(asks.items()):
    rows, s = candles(t, tf), STEP[tf]
    at_ = {x[0]: i for i, x in enumerate(rows)}
    for r, at in rs:
        for when in at:
            i = at_.get(when)
            x = i and path(rows, i, 1 if r['entry']['side'] == 'long' else -1, s)
            if x:
                out.append([r['strategy_id'], t.split(':')[1], when, *x])
    times = [w for _, at in rs for w in at]
    if times:
        free = [i for i in range(1, len(rows)) if min(times) <= rows[i][0] <= max(times)]
        for i in random.sample(free, min(500, len(free))):
            for up in (1, -1):
                x = path(rows, i, up, s)
                if x:
                    base.append([tf, t.split(':')[1], rows[i][0], up, *x])
    print('DONE', t, tf, len(out), len(base), flush=True)
b = base64.b64encode(gzip.compress(json.dumps({'signals': out, 'base': base}, separators=(',', ':')).encode(), 9)).decode()
n = -(-len(b) // 6000)
for i in range(n):
    print(f'PART {i} {n} {b[6000 * i:6000 * (i + 1)]}', flush=True)
print('END', flush=True)
