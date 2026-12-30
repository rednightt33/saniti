"""UD1008: the ten topics as the beta's Screener service has them, asked over the private network as edge-bff asks it. A job of orc-test-runner (it reads no database and asks no model):

  RUN_JOB_EXTRA_VARS='ST_KEY=${{screener-table-beta.SCREENER_TABLE_KEY}}' scripts/onboarding/run_job.sh verification/screener/new_screener/topics_check.py <params.json: {}> <log>

Each topic of every stock: how many of each reading, that the readings add up, and that a reading asked for finds that many. Then readings that are plain conditions of the catalog against the same conditions asked as a screen.
Prints counts, sentences without a stock's name, and times; never a key."""
import json
import os
import re
import time
import urllib.error
import urllib.request

BASE, KEY = 'http://screener-table-beta.railway.internal:8080', os.environ['ST_KEY']
bad = []


def ask(path, body):
    began = time.monotonic()
    request = urllib.request.Request(BASE + path, method='POST', data=json.dumps(body).encode(), headers={'content-type': 'application/json', 'x-screener-table-key': KEY})
    try:
        with urllib.request.urlopen(request, timeout=30) as r:
            return r.status, json.loads(r.read()), round((time.monotonic() - began) * 1000)
    except urllib.error.HTTPError as e:
        return e.code, json.loads(e.read() or b'{}'), round((time.monotonic() - began) * 1000)


def out(name, **x):
    print(name, json.dumps(x, ensure_ascii=False), flush=True)


def screen(**form):
    """A form as the connector writes it, through the service's own reader."""
    status, read, _ = ask('/v1/said', form)
    if status != 200:
        return status, read, 0
    return ask('/v1/ask/screen', read['ask'])


def tickers(answer):
    return {r['t'] for r in answer['answer']['rows'] if not r.get('near')}


ALL = {'value_from': 0}
TOPICS = ['trend', 'momentum', 'volume', 'foreign', 'brokers', 'volatility', 'position', 'sector', 'breakout', 'reversal']
found = {}
for t in TOPICS:
    status, a, ms = screen(topics=[{'name': t}], stocks=ALL)
    if status != 200:
        bad.append(t)
        out(t, status=status, error=a.get('error'))
        continue
    counts = {}
    for r in a['answer']['rows']:
        counts.setdefault(r['topics'][0][0], set()).add(r['t'])
    found[t] = counts
    told, same = a['answer']['topics'], {}
    for level, stocks in counts.items():
        if level == 'n/a':
            continue
        s, b, _ = screen(topics=[{'name': t, 'is': [level]}], stocks=ALL)
        same[level] = s == 200 and tickers(b) == stocks
    if sum(map(len, counts.values())) != a['answer']['match'] or not all(same.values()) or any(len(r['topics']) != len(told['cols']) for r in a['answer']['rows']):
        bad.append(t)
    out(t, ms=ms, stocks=a['answer']['match'], readings={k: len(v) for k, v in counts.items()}, a_reading_alone_finds_them=all(same.values()), heads=[f'{c["h"]} {c["s"]}'.strip() for c in told['cols']], day=a['dates']['price'], says=re.sub(r' \([A-Z, ]+\)', '', re.sub('</?b>', '', told['says']['id'])))


def compare(name, topic, readings, conditions):
    s, b, _ = screen(conditions=conditions, stocks=ALL)
    want, got = tickers(b) if s == 200 else None, set().union(*(found.get(topic, {}).get(x, set()) for x in readings))
    # a stock another figure of the topic is missing of has no reading: it is none of the difference
    lost = found.get(topic, {}).get('n/a', set())
    ok = want is not None and want - lost == got
    if not ok:
        bad.append(name)
    out('by conditions: ' + name, right=ok, topic=len(got), conditions=None if want is None else len(want - lost), **({} if s == 200 else {'error': b.get('error')}))


over = lambda n, op: {'i': 'I01', 'f': 'n1', 'op': op, 'v': 0, 'set': [f'period={n}']}        # noqa: E731
net = lambda n, op: {'i': 'fnet', 'op': op, 'v': 0, 'set': [f'window={n} days']}        # noqa: E731
compare('trend Up', 'trend', ['Up'], [over(50, 'above'), over(200, 'above'), {'i': 'I61', 'f': 's6', 'op': 'is', 'pick': 'bullish'}])
compare('trend Down', 'trend', ['Down'], [over(50, 'below'), over(200, 'below'), {'i': 'I61', 'f': 's6', 'op': 'is', 'pick': 'bearish'}])
compare('foreign Buying', 'foreign', ['Buying'], [net(5, 'above'), net(20, 'above'), {'i': 'FL26', 'op': 'above', 'v': 0}])
compare('volume Busy', 'volume', ['Busy'], [{'i': 'vol_ratio', 'op': 'above', 'v': 1.5}, {'i': 'FL32', 'op': 'above', 'v': 1.5, 'set': ['measure=Trades']}])
compare('brokers Accumulation', 'brokers', ['Accumulation'], [{'i': 'FL24', 'op': 'above', 'v': 6, 'set': ['top=Top 3', 'window=10 days']}])
compare('breakout Broke out', 'breakout', ['Broke out'], [{'i': 'breakout', 'op': 'is', 'within': 5, 'set': ['period=20 days']}])
for x in ('Leading', 'Improving', 'Weakening', 'Lagging'):
    compare(f'sector {x}', 'sector', [x], [{'i': 'sec_map', 'f': 's1', 'op': 'is', 'pick': x}])
out('RESULT', wrong=bad)
