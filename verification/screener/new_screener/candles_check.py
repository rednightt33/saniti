"""The levels of every stock on every kind of candles, on the beta's own engine (POST /v1/ask/again; no model is asked, no database read): the same last price as the day's card, the 52-week high and low unchanged, a support under its
resistance, the average of the candles named, the sentence and the note saying which candles. A job of orc-test-runner (UD1012, ERRORS M1598); it prints counts and codes, never a figure and never a key.

  RUN_JOB_EXTRA_VARS='ST_KEY=${{screener-table-beta.SCREENER_TABLE_KEY}}' scripts/onboarding/run_job.sh verification/screener/new_screener/candles_check.py <params.json: {}> <log>"""
import json
import os
import re
import time
import urllib.error
import urllib.request
from concurrent.futures import ThreadPoolExecutor

BASE = 'http://screener-table-beta.railway.internal:8080'
WORDS = {'15m': 'Di candle 15 menit, ', '1h': 'Di candle 1 jam, ', '4h': 'Di candle 4 jam, ', 'weekly': 'Di candle mingguan, ', 'monthly': 'Di candle bulanan, '}


def call(path, body=None, owner='c' * 16):
    r = urllib.request.Request(BASE + path, method='POST' if body is not None else 'GET', data=None if body is None else json.dumps(body).encode(),
                               headers={'content-type': 'application/json', 'x-screener-table-key': os.environ['ST_KEY'], 'x-screener-owner': owner})
    for k in range(6):
        try:
            with urllib.request.urlopen(r, timeout=90) as x:
                return json.loads(x.read())
        except urllib.error.HTTPError as e:
            said = json.loads(e.read() or b'{}').get('error', {})
            if e.code != 429 or k == 5:
                raise RuntimeError(f'{path} {e.code} {said.get("code")} {said.get("message")}') from None
            time.sleep(2 + int(e.headers.get('Retry-After') or 2))


def main():
    names = call('/v1/ask/names')
    codes = [n[1] for n in names if n[0] == 'stock']
    wrong, count, none, slow = [], {k: 0 for k in WORDS}, {k: 0 for k in WORDS}, []

    def one(t):
        began = time.monotonic()
        # an owner may ask so much a minute; each stock is asked as one of its own
        day, *rest = call('/v1/ask/again', {'turns': [{'kind': 'stock', 'stock': t, 'part': 'levels'}, *({'kind': 'stock', 'stock': t, 'part': 'levels', 'over': tf} for tf in WORDS)]}, f'{abs(hash(t)) % 16 ** 16:016x}')['answers']
        slow.append(time.monotonic() - began)
        level = lambda f, *k: {x['n']: x['v'] for x in f['levels'] if x['k'] in k}        # noqa: E731
        for tf, a in zip(WORDS, rest):
            f, d = a.get('facts'), day.get('facts')
            if not f or not d:
                wrong.append((t, tf, 'no answer'))
                continue
            count[tf] += 1
            v = level(f, 'res', 'sup')
            none[tf] += not v
            for bad, why in ((f['candles'] != tf, 'candles'), (f['last'] != d['last'], 'last'), (level(f, 'edge') != level(d, 'edge'), '52 weeks'), (len(v) == 2 and v['Support'] > v['Resistance'] * 1.0001, 'support over resistance'),
                             (d['last'] is not None and not re.sub(r'^(?:<b>[^<]*</b>[^.]*\. )*(?=Di candle)', '', f['says']['id']).startswith(WORDS[tf]), 'words'), (not f['note'].startswith('Read on '), 'note'), (tf in ('weekly', 'monthly') and not f.get('chart') and not f.get('bare'), 'chart')):
                if bad:
                    wrong.append((t, tf, why))
    with ThreadPoolExecutor(4) as pool:
        list(pool.map(one, codes))
    slow.sort()
    print('CHECK', json.dumps({'stocks': len(codes), 'answers': count, 'without levels': none, 'wrong': len(wrong), 'first': wrong[:12], 'ms for six cards, half and slowest': [round(slow[len(slow) // 2] * 1000), round(slow[-1] * 1000)]}), flush=True)
    print('HEALTH', json.dumps({k: v for k, v in call('/health').items() if k in ('ok', 'rss_mb', 'behind_s', 'failures')}), flush=True)


if __name__ == '__main__':
    main()
