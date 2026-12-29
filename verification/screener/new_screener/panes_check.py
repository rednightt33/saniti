"""UD1013, UD1014, UD1020: figures of one stock drawn, figures side by side and average prices, and what the connector is told of a broker, as the beta's Screener service has them, asked over the private network. A job of orc-test-runner (it asks
no model; it reads the broker summary of a few stocks from the database to hold the average prices against it):

  RUN_JOB_EXTRA_VARS='ST_KEY=${{screener-table-beta.SCREENER_TABLE_KEY}}' scripts/onboarding/run_job.sh verification/screener/new_screener/panes_check.py <params.json: {}> <log>

Prints /health (with the memory), counts, times and what is wrong; never a figure of a broker, never a key."""
import json
import os
import re
import time
import urllib.error
import urllib.request

import psycopg

BASE, KEY = 'http://screener-table-beta.railway.internal:8080', os.environ['ST_KEY']
NONE, bad = {'only': [], 'sectors': [], 'industries': [], 'indices': [], 'groups': [], 'radar': [], 'without': []}, []


def ask(path, body=None, owner='6' * 16):
    began = time.monotonic()
    request = urllib.request.Request(BASE + path, method='GET' if body is None else 'POST', data=None if body is None else json.dumps(body).encode(),
                                     headers={'content-type': 'application/json', 'x-screener-table-key': KEY, 'x-screener-owner': owner})
    try:
        with urllib.request.urlopen(request, timeout=60) as r:
            return r.status, json.loads(r.read()), round((time.monotonic() - began) * 1000)
    except urllib.error.HTTPError as e:
        return e.code, json.loads(e.read() or b'{}'), round((time.monotonic() - began) * 1000)


def out(name, **x):
    print(name, json.dumps(x, ensure_ascii=False), flush=True)


_, health, _ = ask('/health')
out('HEALTH', **{k: health.get(k) for k in ('ok', 'table', 'calculating', 'failures', 'rss_mb', 'prices', 'flows')})


def figures(only, of, table=None):
    """The figures as a form reads them, asked for as a table of the page."""
    status, form, _ = ask('/v1/said', {'stocks': {'only': only}, 'figures': of}) if of else (200, {'ask': None}, 0)
    if status != 200:
        return status, form, 0
    return ask('/v1/ask/again', {'turns': [{'kind': 'table', 'ask': {'conds': [], 'uni': {'only': only}}, 'table': {'shape': 'figures', 'figures': form.get('figures', []), **(table or {})}}]})


for tf in ('15m', '1h', '4h', 'daily', 'weekly', 'monthly'):
    times = []
    for t in ('BBCA', 'BREN', 'TLKM'):
        for again in (0, 1):
            status, r, ms = figures([t], [{'i': 'I13', 'tf': tf}, {'i': 'I06', 'tf': tf}, {'i': 'I27', 'tf': tf}])
            a = (r.get('answers') or [{}])[0]
            chart = (a.get('data') or {}).get('chart')
            times.append(ms)
            if status != 200 or not chart or chart['tf'] != tf or not chart['panes'] or not chart['over']:
                bad.append([tf, t, status, str(a.get('error') or r.get('error'))[:160]])
            elif any(len(line['v']) != len(chart['d']) for p in chart['panes'] + chart['over'] for line in p['lines']):
                bad.append([tf, t, 'lengths'])
    out('CHART', tf=tf, first_ms=times[::2], again_ms=times[1::2])

DAYS = 10
# the summary itself: the regular market, both kinds of clients together, over the newest broker days the engine has
TRUTH = """SELECT "Broker", sum("Buy Value")::float8, sum("Buy Lots")::float8, sum("Sell Value")::float8, sum("Sell Lots")::float8 FROM public."IDX_Broker_Summary"
 WHERE "Symbol" = %(t)s AND "Market Board" = %(board)s AND "Date" BETWEEN %(from)s AND %(to)s GROUP BY 1"""
with psycopg.connect(os.environ['DATABASE_URL'], options='-c default_transaction_read_only=on -c statement_timeout=30000') as db:
    boards = [b for b, in db.execute('SELECT DISTINCT "Market Board" FROM public."IDX_Broker_Summary" WHERE "Symbol" = \'BBCA\' AND "Date" = %s', (health['flows']['to'],))]
    kinds = [b for b, in db.execute('SELECT DISTINCT "Investor Type" FROM public."IDX_Broker_Summary" WHERE "Symbol" = \'BBCA\' AND "Date" = %s', (health['flows']['to'],))]
    board = next(b for b in boards if 'reg' in str(b).lower() or str(b).upper() == 'RG')
    out('SUMMARY', boards=boards, kinds=kinds)
    days = sorted(d for d, in db.execute('SELECT DISTINCT "Date" FROM public."IDX_Broker_Summary" WHERE "Symbol" = \'BBCA\' AND "Date" <= %s AND "Date" > %s::date - 40', (health['flows']['to'],) * 2))[-DAYS:]
    for t in ('BBCA', 'BBRI', 'BREN'):
        status, r, ms = figures([t], None, {'by': 'broker', 'averages': [{'days': DAYS}]})
        a = (r.get('answers') or [{}])[0]
        d = a.get('data') or {}
        rows = d.get('rows') or []
        if status != 200 or not rows or (d.get('stock') or {}).get('t') != t or re.search(r'null|undefined|NaN', json.dumps(a.get('says') or '')):
            bad.append(['by broker', t, status, str(a.get('error') or r.get('error') or list(d))[:200]])
        real = {b: x for b, *x in db.execute(TRUTH, {'t': t, 'board': board, 'from': days[0], 'to': days[-1]})}
        # nothing bought: no average (null) and Rp 0
        near = lambda x, y: not x and not y or bool(x and y) and abs(x / y - 1) < 1e-5                                                                    # noqa: E731
        off = [x['t'] for x in rows if x['t'] not in real or not (near(x['v'][1], real[x['t']][1] and real[x['t']][0] / real[x['t']][1] / 100) and near(x['v'][2], real[x['t']][3] and real[x['t']][2] / real[x['t']][3] / 100)
                                                                  and near(x['v'][3], real[x['t']][0] / 1e9) and near(x['v'][4], real[x['t']][2] / 1e9))]
        if off:
            bad.append(['average price', t, off])
        out('BROKERS', stock=t, rows=len(rows), ms=ms, same_as_the_summary=len(rows) - len(off))

YP = {'i': 'FL11', 'set': ['who=One broker', 'window=1 day'], 'broker': 'YP'}
s1, form, _ = ask('/v1/said', {'rank': {**YP, 'count': 30}})
s2, told, _ = ask('/v1/said/screen', form['ask'])
rows = told['answer']['rows']
s3, figs, _ = ask('/v1/said', {'conditions': [{'i': 'I13', 'op': 'above', 'v': 0}], 'figures': [YP]})
s4, four, _ = ask('/v1/said', {'stocks': {'only': ['BBCA']}, 'figures': [{**YP, 'broker': b} for b in ('YP', 'CC', 'AK', 'BK')]})
s5, five, _ = ask('/v1/said', {'rank': {**YP, 'set': ['who=One broker', 'window=5 days'], 'count': 5}})
s6, t5, _ = ask('/v1/said/screen', five['ask'])
out('CONNECTOR', day=[s1, s2, len(rows)], no_figure=all(x['cells']['rank']['v'] is None for x in rows), brief=told.get('brief'), figure_of_a_day=s3, four_brokers=s4, five_days=[s5, s6, all(isinstance(x['cells']['rank']['v'], (int, float)) for x in t5['answer']['rows'])])
if not (len(rows) <= 10 and all(x['cells']['rank']['v'] is None for x in rows) and s3 == s4 == 400 and all(isinstance(x['cells']['rank']['v'], (int, float)) for x in t5['answer']['rows'])):
    bad.append(['connector'])
_, health, _ = ask('/health')
out('HEALTH_AFTER', rss_mb=health.get('rss_mb'), calculating=health.get('calculating'))
out('DONE', bad=bad)
