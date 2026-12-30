"""The figures of every stock as the beta's Screener service tells them, held against the database itself: prices of the newest days, foreign, institutional and one broker's net buying. A job of orc-test-runner (reads the database, asks no model):

  RUN_JOB_EXTRA_VARS='ST_KEY=${{screener-table-beta.SCREENER_TABLE_KEY}}' scripts/onboarding/run_job.sh verification/screener/new_screener/chain_check.py <params.json: {}> <log>

Between the two stand the publisher, the published files, the table and the answer: a figure that is the database's own came through all of them. Prints counts and the codes of stocks that differ, never a figure of a broker, never a key."""
import json
import os
import urllib.error
import urllib.request
from collections import defaultdict

import psycopg

BASE, KEY = 'http://screener-table-beta.railway.internal:8080', os.environ['ST_KEY']


def ask(path, body=None):
    request = urllib.request.Request(BASE + path, method='GET' if body is None else 'POST', data=None if body is None else json.dumps(body).encode(),
                                     headers={'content-type': 'application/json', 'x-screener-table-key': KEY, 'x-screener-owner': '5' * 16})
    try:
        with urllib.request.urlopen(request, timeout=60) as r:
            return r.status, json.loads(r.read())
    except urllib.error.HTTPError as e:
        return e.code, json.loads(e.read() or b'{}')


def out(name, **x):
    print(name, json.dumps(x, ensure_ascii=False), flush=True)


_, health = ask('/health')
FLOW, PRICE = health['flows']['to'], health['prices']['to']
FIGURES = [{'i': 'last'}, {'i': 'chg_1d_pct'}, {'i': 'I17', 'set': ['period=5']}, {'i': 'I17', 'set': ['period=21']}, *({'i': 'fnet', 'set': [f'window={n} day{"s" if n > 1 else ""}']} for n in (1, 5, 20)),
           {'i': 'FL56', 'set': ['group=Institutions', 'window=5 days']}, {'i': 'FL56', 'set': ['group=Retail', 'window=20 days']}, {'i': 'FL23', 'set': ['who=One broker', 'window=5 days'], 'broker': 'YP'}, {'i': 'FL23', 'set': ['who=One broker', 'window=20 days'], 'broker': 'BK'}]
status, form = ask('/v1/said', {'figures': FIGURES[:9]})
if status != 200:
    out('REFUSED', said=form)
_, some = ask('/v1/said', {'figures': FIGURES[9:]})
_, all_ = ask('/v1/said', {'conditions': [{'i': 'last', 'op': 'above', 'v': 0}]})
_, every = ask('/v1/ask/screen', all_['ask'])
stocks = sorted(r['t'] for r in every['answer']['rows'])
rows, units = defaultdict(list), []
for form_ in (form['figures'], some['figures']):
    for k in range(0, len(stocks), 100):
        status, r = ask('/v1/figures', {'stocks': stocks[k:k + 100], 'of': form_})
        if status != 200:
            out('REFUSED', said=r)
            break
        for t in stocks[k:k + 100]:
            rows[t] += r['rows'][t]
    units += [(x['text'], x['unit']) for x in r['of']]
out('ASKED', stocks=len(stocks), prices=PRICE, brokers=FLOW, figures=units)

with psycopg.connect(os.environ['DATABASE_URL'], options='-c default_transaction_read_only=on -c statement_timeout=60000') as db:
    closes = defaultdict(list)
    for t, d, c, v in db.execute('SELECT ticker, date::text, close::float8, volume::float8 FROM public."Price_Stock_Indonesia_IDX" WHERE timeframe = \'Daily\' AND is_final AND date BETWEEN %s::date - 400 AND %s ORDER BY 1, 2', (PRICE, PRICE)):
        closes[t].append((d, c, v))
    days = [d for d, in db.execute('SELECT DISTINCT "Date"::text FROM public."IDX_Broker_Summary" WHERE "Symbol" = \'BBCA\' AND "Date" BETWEEN %s::date - 45 AND %s ORDER BY 1', (FLOW, FLOW))][-20:]
    kinds = dict(db.execute('SELECT broker_code, broker_classification FROM public."IDX_Broker_Profile"').fetchall())
    net, own = defaultdict(float), defaultdict(list)
    # a stock that was not traded on every day: its figures are of the days it was, as on a chart of it
    for t, d in db.execute('SELECT DISTINCT "Symbol", "Date"::text FROM public."IDX_Broker_Summary" WHERE "Date" BETWEEN %s AND %s ORDER BY 1, 2', (days[0], days[-1])):
        own[t].append(d)
    rare = [t for t in stocks if len(own[t]) < len(days)]
    for t in rare:
        # the days of its candles: a day of negotiated trades alone has broker rows and no candle
        own[t] = [d for d, _, _ in closes[t] if d <= FLOW]
    for t, d, b, i, v in db.execute('SELECT "Symbol", "Date"::text, "Broker", "Investor Type", sum("Buy Value" - "Sell Value")::float8 FROM public."IDX_Broker_Summary" WHERE "Market Board" = \'Regular\' AND ("Date" BETWEEN %s AND %s OR "Symbol" = ANY(%s) AND "Date" BETWEEN %s::date - 400 AND %s) GROUP BY 1, 2, 3, 4', (days[0], days[-1], rare, FLOW, FLOW)):
        for name in ('F' if i == 'Foreign' else '', b):
            if name:
                net[t, d, name] += v
    # the net buying by the kind of broker is of every market, as its name says
    for t, d, b, v in db.execute('SELECT "Symbol", "Date"::text, "Broker", sum("Buy Value" - "Sell Value")::float8 FROM public."IDX_Broker_Summary" WHERE "Date" BETWEEN %s AND %s OR "Symbol" = ANY(%s) AND "Date" BETWEEN %s::date - 400 AND %s GROUP BY 1, 2, 3', (days[0], days[-1], rare, FLOW, FLOW)):
        if kinds.get(b):
            net[t, d, kinds[b]] += v
UNIT = {'Rp T': 1e12, 'Rp B': 1e9, 'Rp M': 1e6, 'Rp': 1, '%': 1}
back = lambda t, n: next((closes[t][-1][1] / closes[t][-1 - n][1] * 100 - 100 for _ in (0,) if len(closes[t]) > n and closes[t][-1 - n][1]), None)                                         # noqa: E731
summed = lambda t, n, name: sum(net.get((t, d, name), 0) for d in own[t][-n:])                                                                                                                 # noqa: E731
out('CLASSES', names=sorted({str(x) for x in kinds.values()}))
TRUE = [lambda t: closes[t][-1][1] if closes[t] else None, lambda t: back(t, 1), lambda t: back(t, 5), lambda t: back(t, 21), *(lambda t, n=n: summed(t, n, 'F') for n in (1, 5, 20)),
        lambda t: summed(t, 5, 'Institutional-heavy'), lambda t: summed(t, 20, 'Retail-heavy'), lambda t: summed(t, 5, 'YP'), lambda t: summed(t, 20, 'BK')]
for k, (text, unit) in enumerate(units):
    same, off, empty, by = 0, [], [], []
    for t in stocks:
        told, true = rows[t][k], TRUE[k](t)
        if told is None:
            empty.append(t)
            continue
        told *= UNIT.get(unit, 1)
        if true is not None and abs(told - true) <= max(1e-4 * abs(true), 1.0 if unit.startswith('Rp') and unit != 'Rp' else 5e-3):
            same += 1
        else:
            off.append(t)
            by.append([t, round(told, 4), None if true is None else round(true, 4)])
    out('FIGURE', figure=text, unit=unit, same=same, differ=len(off), which=off[:25], by=by[:6] if not k or 'broker' not in text else [], empty=len(empty), empty_which=empty[:12])
out('RARE', not_every_day=len(rare))
stale = [t for t in stocks if closes[t] and closes[t][-1][0] != PRICE]
out('STALE', without_the_newest_day=len(stale), which=stale[:40], no_volume=sum(1 for t in stocks if closes[t] and not closes[t][-1][2]))
out('DONE')
