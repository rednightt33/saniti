"""UD1011: one side of every stock (levels with their chart, why, both sides, brokers) and a test of the past, as the beta's Screener service has them, asked over the private network. A job of orc-test-runner (it reads no database and asks no model):

  RUN_JOB_EXTRA_VARS='ST_KEY=${{screener-table-beta.SCREENER_TABLE_KEY}}' scripts/onboarding/run_job.sh verification/screener/new_screener/facts_check.py <params.json: {}> <log>

Of each answer: no figure that is none in its words, the chart's last candle is the last price, a level is told broken only where the price is past it, five brokers a side at most. The same rules on the engine itself before a deploy: facts_probe.ts.
Prints counts, codes of stocks something is wrong with, and times; never a figure of a broker, never a key."""
import json
import os
import re
import time
import urllib.error
import urllib.request
from concurrent.futures import ThreadPoolExecutor

BASE, KEY = 'http://screener-table-beta.railway.internal:8080', os.environ['ST_KEY']
PARTS, bad = ('levels', 'why', 'sides', 'brokers'), []


def ask(path, body, owner='7' * 16):
    began = time.monotonic()
    request = urllib.request.Request(BASE + path, method='POST', data=json.dumps(body).encode(), headers={'content-type': 'application/json', 'x-screener-table-key': KEY, 'x-screener-owner': owner})
    try:
        with urllib.request.urlopen(request, timeout=60) as r:
            return r.status, json.loads(r.read()), round((time.monotonic() - began) * 1000)
    except urllib.error.HTTPError as e:
        return e.code, json.loads(e.read() or b'{}'), round((time.monotonic() - began) * 1000)


def out(name, **x):
    print(name, json.dumps(x, ensure_ascii=False), flush=True)


def wrong(f):
    words = [f['says']['id'], f['says']['en'], f['note'], *f['next']['id'], *f['next']['en']]
    if any(not w or re.search(r'null|undefined|NaN|Infinity|\[object|<(?!/?b>)', w) for w in words):
        return 'words'
    last = f['last']
    if f['part'] == 'levels':
        for x in f['levels']:
            past = last is not None and (x['k'] == 'sup' and x['v'] > last * (1 + 1e-6) or x['k'] == 'res' and x['v'] < last * (1 - 1e-6))
            if bool(x.get('broken')) != past:
                return f'{x["n"]} broken'
        c = f.get('chart')
        if not c:
            return None if f.get('bare') else 'no chart, no reason'
        if len({len(c[k]) for k in ('d', 'o', 'h', 'l', 'c', 's20', 's50', 's200', 'f')}) != 1 or last is not None and abs(c['c'][-1] - last) > 1e-6 * last or c['d'] != sorted(set(c['d'])):
            return 'chart'
    if f['part'] == 'brokers' and (len(f['brokers']['buy']) > 5 or len(f['brokers']['sell']) > 5 or any(not x['n'] for x in f['brokers']['buy'] + f['brokers']['sell'])):
        return 'brokers'
    return None


status, all_, _ = ask('/v1/said', {'topics': [{'name': 'volume'}], 'stocks': {'value_from': 0}})
status, all_, _ = ask('/v1/ask/screen', all_['ask'])
stocks = sorted(r['t'] for r in all_['answer']['rows'])
turns = [{'kind': 'stock', 'stock': t, 'part': p} for t in stocks for p in PARTS]
packs = [turns[k:k + 10] for k in range(0, len(turns), 10)]
with ThreadPoolExecutor(4) as pool:
    got = list(pool.map(lambda x: ask('/v1/ask/again', {'turns': x[1]}, f'{x[0] // 8:016x}'), enumerate(packs)))
n, broken, without, idle = 0, 0, [], 0
for pack, (code, a, _) in zip(packs, got):
    if code != 200:
        bad.append(f'{pack[0]["stock"]}: {code}')
        continue
    for t, x in zip(pack, a['answers']):
        if x['kind'] != 'stock' or x['part'] != t['part']:
            bad.append(f'{t["stock"]} {t["part"]}: {x["kind"]}')
            continue
        n += 1
        if w := wrong(x['facts']):
            bad.append(f'{t["stock"]} {t["part"]}: {w}')
        if t['part'] == 'levels':
            broken += any(y.get('broken') for y in x['facts']['levels'])
            if not x['facts'].get('chart'):
                without.append(t['stock'])
ms = sorted(x[2] for x in got)
out('sides', stocks=len(stocks), answers=n, wrong=len(bad), past_a_level=broken, without_a_chart=without[:12], ten_answers_ms={'middle': ms[len(ms) // 2], 'slowest': ms[-1]})
# a test of the past: the page's and the connector's are one, each part adds up, and asked again it is the same
_, form, _ = ask('/v1/said', {'conditions': [{'i': 'hammer', 'op': 'is', 'within': 1}]})
code, a, took = ask('/v1/said/after', {'ask': form['ask'], 'days': [5, 10, 20], 'least': 5})
code2, b, _ = ask('/v1/ask/again', {'turns': [{'kind': 'test', 'ask': form['ask'], 'test': {'least': 5}}]}, '8' * 16)
same = code == code2 == 200 and b['answers'][0].get('found', {}).get('held') == a['held']
if not same or any(abs(sum(h['ends']) - 100) > .02 for h in a['held']):
    bad.append('test')
code3, w, took3 = ask('/v1/said/after', {'ask': form['ask'], 'days': [20], 'target': 10, 'stop': 5, 'goal': 10}, '9' * 16)
if code3 != 200 or abs(w['way']['hit'] + w['way']['stopped'] + w['way']['neither'] - 100) > .02 or not w['apart']['traits']:
    bad.append('target and stop')
out('test', the_page_and_the_connector_agree=same, signals=a.get('signals'), ms=took, with_what_worked_ms=took3, traits=len(w['apart']['traits']) if code3 == 200 else None)
# the bars of the ten topics for some stocks: each on its scale, and which topics have none
TOPICS, bars = ('trend', 'momentum', 'volume', 'foreign', 'brokers', 'volatility', 'position', 'sector', 'breakout', 'reversal'), {}
for k, topic in enumerate(TOPICS):
    n_bars, lines = 0, 0
    for t in stocks[::max(1, len(stocks) // 12)][:12]:
        code, a, _ = ask('/v1/ask/screen', {'conds': [], 'uni': {'only': [t]}, 'topics': [{'t': topic}]}, f'{k + 40:016x}')
        for line in (a['answer']['topics'].get('card') or {}).get('lines', []) if code == 200 else []:
            lines += 1
            b = line[5] if len(line) > 5 else None
            if b:
                n_bars += 1
                if not 0 <= b['a'] <= b['b'] <= 100 or any(not 0 <= p[0] < p[1] <= 100 for p in b.get('in', [])):
                    bad.append(f'{t} {topic}: a bar off its scale')
        if code != 200:
            bad.append(f'{t} {topic}: {code}')
    bars[topic] = f'{n_bars} of {lines}'
out('bars', **bars)
out('RESULT', wrong=bad[:30], how_many=len(bad))
