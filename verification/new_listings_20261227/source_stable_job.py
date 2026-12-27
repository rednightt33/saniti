"""EXEC-NEW-LISTINGS N2 (read only): what differs between two answers of TradingView for one stock's daily bars. The price
job refused WSKT because its fingerprint had changed since the preflight. Fetches the bars `times` times as
scripts/backfill_idx_price_ticker.py does and prints, per pair, how many dates differ, in which columns and by how much.
With "against_broker": true it also sets the last answer against IDX_Broker_Summary (another source): Regular buy lots x 100 against the
day's volume, and the brokers' average price against the day's range; and prints the fingerprint the price job would compute.
params.json: {"ticker": "WSKT", "start": "2018-01-02", "end": "2026-12-23", "times": 4}"""
import json, sys, time
from datetime import date, datetime, timezone
sys.path.insert(0, 'apps/idx-price-cron')
import price_update as price
P = json.load(open('params.json')); a, b = date.fromisoformat(P['start']), date.fromisoformat(P['end'])
sym = price.Symbol(1, P['ticker'], P['ticker'], 'IDX:' + P['ticker'], 'IDX', 'stock')
C = ['open', 'high', 'low', 'close', 'volume', 'source_bar_time']
got = []
for i in range(P['times']):
    ws = price.open_socket(90, True)
    try:
        s = price.start_chart_session(ws)
        rows = price.request_symbol(ws, s, sym, 5000, 90, datetime.now(timezone.utc).astimezone(price.JAKARTA).date())
    finally:
        ws.close()
    rows = rows[0] if isinstance(rows, tuple) else rows
    got.append({r['date']: r for r in rows if a <= r['date'] <= b}); time.sleep(P.get('pause', 3))
    if P.get('until_different') and len(got) > 1 and any(str(got[0][k][c]) != str(got[-1][k][c]) for k in got[0] if k in got[-1] for c in C):
        got = [got[0], got[-1]]; print('OUT ' + json.dumps({'different_at_answer': i + 1}), flush=True); break
    if P.get('until_different') and len(got) > 2: got = [got[0], got[-1]]
for i in range(1, len(got)):
    x, y = got[0], got[i]
    d = {c: [k for k in x if k in y and str(x[k][c]) != str(y[k][c])] for c in C}
    print('OUT ' + json.dumps({'pair': [0, i], 'rows': [len(x), len(y)], 'only': [len(x.keys() - y.keys()), len(y.keys() - x.keys())],
        'differ': {c: len(v) for c, v in d.items()},
        'examples': [[str(k), c, str(x[k][c]), str(y[k][c])] for c in C for k in sorted(d[c])[:P.get('examples', 1)] + sorted(d[c])[-2:]],
        'dates': sorted({str(k) for v in d.values() for k in v})[:40]}, default=str), flush=True)
if P.get('against_broker'):
    import hashlib, os, psycopg
    sel = [got[-1][k] for k in sorted(got[-1])]
    print('OUT ' + json.dumps({'fingerprint_raw': hashlib.sha256(json.dumps([[str(r[k]) for k in ['date', *C]] for r in sel], separators=(',', ':')).encode()).hexdigest()}))
    with psycopg.connect(os.environ['DATABASE_URL']) as db:
        db.execute('SET TRANSACTION READ ONLY')
        bro = {r[0]: (float(r[1]) * 100, float(r[2])) for r in db.execute('''SELECT "Date", sum("Buy Lots"), sum("Buy Value") FROM public."IDX_Broker_Summary"
            WHERE "Symbol"=%s AND "Market Board"='Regular' AND "Date" BETWEEN %s AND %s GROUP BY 1''', (P['ticker'], a, b)).fetchall()}
    stats = {}
    for k, r in got[-1].items():
        y = str(k.year); q = stats.setdefault(y, {'days': 0, 'no_broker': 0, 'volume_equal': 0, 'vwap_in_range': 0, 'ratio_v': [], 'ratio_p': []}); q['days'] += 1
        if k not in bro: q['no_broker'] += 1; continue
        shares, value = bro[k]; v = float(r['volume'] or 0); vw = value / shares if shares else 0
        q['ratio_v'].append(shares / v if v else 0); q['ratio_p'].append(vw / float(r['close']))
        q['volume_equal'] += abs(shares - v) <= 1e-6 * max(v, 1); q['vwap_in_range'] += float(r['low']) * 0.999 <= vw <= float(r['high']) * 1.001
    med = lambda z: round(sorted(z)[len(z) // 2], 6) if z else None
    print('OUT ' + json.dumps({'broker_days_without_bar': sorted(str(k) for k in bro if k not in got[-1])[:10],
        'by_year': {y: {**{m: q[m] for m in ('days', 'no_broker', 'volume_equal', 'vwap_in_range')}, 'median_lots_over_volume': med(q['ratio_v']), 'median_vwap_over_close': med(q['ratio_p'])} for y, q in sorted(stats.items())}}))
print('JOB_DONE', flush=True)
