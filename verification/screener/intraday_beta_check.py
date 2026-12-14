"""EXEC-MULTI-TIMEFRAME F5 (the part that waited for F6; the user 2026-12-14: "Ok untuk F5 jalankan"): the Screener on
intraday bars on the beta, through the public EDGE API, signed in as the owner (an admin: every intraday timeframe in the
lab stage is granted). Credentials are read from edge-bff's Railway variables into memory, never printed or saved (as
live_check_dev.py). A run is a computation: nothing is written to EDGE.

  1. the catalog lists the intraday timeframes the publication serves (catalog.timeframes) and the plan's max_timeframes;
  2. a whole-market screen on each served timeframe (RSI(14) below 30, close above SMA(20)); its answer, its timings,
     and the cells against the database: the close of the evaluated bar equals price_stock_idx_intraday's close of that
     bar, and SMA(20) equals the mean of the stored 20 closes up to it (relative 1e-12: the summation order may differ);
  3. a 15m screen with a 1h condition (two intraday frames while it runs, UD178 A) and one with a daily condition;
  4. the refusals, each with its code and field: a condition timeframe below the definition's, a timeframe the
     publication does not serve, a value that is no timeframe, a broker-reading condition on an intraday timeframe.
The worker's memory is read from Railway's metrics around the run by whoever runs this (the report keeps the times).
Usage: python3 verification/screener/intraday_beta_check.py OUT   (exit 1 when a check failed)"""
import gzip
import json
import re
import sys
import time
import urllib.request
from http.cookiejar import CookieJar
from pathlib import Path

ROOT = Path(__file__).resolve().parents[2]
sys.path.append(str(ROOT / 'scripts'))
sys.path.append(str(ROOT / 'verification/terminal_api'))
import pgq  # noqa: E402
import railway_cli  # noqa: E402

SECRETS = set()
WIDE = {'security_types': ['stock'], 'include_unclassified': True, 'price_min': None, 'adv20_min_idr': None,
        'min_history_bars': None, 'traded_on_eval_date': False, 'exclude_price_breaks': False, 'tickers': None,
        'metric_filters': []}
ind = lambda i, o, **p: {'kind': 'indicator', 'indicator': i, 'output': o, **({'params': p} if p else {})}  # noqa: E731
RSI_LT_30 = {'kind': 'value', 'metric': ind('I13', 'rsi', length=14), 'op': 'lt', 'value': 30}
CLOSE_GT_SMA20 = {'kind': 'state', 'lhs': {'kind': 'price', 'field': 'close'}, 'op': 'gt', 'rhs': ind('I01', 'sma', length=20)}
FLOW = {'kind': 'value', 'metric': {'kind': 'flow', 'metric': 'FL11', 'params': {}}, 'op': 'gt', 'value': 0}
KEY = re.compile(r'^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}$')


def main():
    out = Path(sys.argv[1])
    out.mkdir(parents=True, exist_ok=True)
    v = railway_cli.variables('edge-bff')
    base = 'https://' + v['RAILWAY_PUBLIC_DOMAIN']
    login, password = v.get('EDGE_LOGIN'), v.get('EDGE_INITIAL_PASSWORD')
    del v
    SECRETS.update(x for x in (password,) if x)
    jar = CookieJar()
    opener = urllib.request.build_opener(urllib.request.HTTPCookieProcessor(jar))
    state = {'csrf': ''}

    def call(method, path, body=None):
        data = json.dumps(body).encode() if body is not None else None
        req = urllib.request.Request(base + path, data=data, method=method, headers={
            'Content-Type': 'application/json', 'Origin': base, 'Accept-Encoding': 'gzip',
            **({'X-CSRF-Token': state['csrf']} if state['csrf'] else {})})
        t = time.time()
        try:
            with opener.open(req, timeout=180) as r:
                raw, status, enc = r.read(), r.status, r.headers.get('Content-Encoding')
        except urllib.error.HTTPError as e:
            raw, status, enc = e.read(), e.code, e.headers.get('Content-Encoding')
        if enc == 'gzip':
            raw = gzip.decompress(raw)
        return status, (json.loads(raw) if raw else None), round((time.time() - t) * 1000)

    s, _, _ = call('POST', '/api/v1/auth/sign-in', {'login': login, 'password': password})
    del password
    if s != 200:
        raise SystemExit(f'sign-in failed ({s})')
    s, sess, _ = call('GET', '/api/v1/auth/session')
    state['csrf'] = (sess or {}).get('csrf_token', '')
    report = {'base': base, 'started_at': time.strftime('%Y-%m-%dT%H:%M:%SZ', time.gmtime()), 'runs': {}, 'refusals': {},
              'checks': {}}
    C = report['checks']
    for _ in range(40):                                  # the worker may be waking from its sleep (503 while it loads)
        s, cat, ms = call('GET', '/api/v1/screener/catalog')
        if s == 200:
            break
        time.sleep(10)
    tfs = list((cat or {}).get('timeframes') or [])
    report['catalog'] = {'status': s, 'ms': ms, 'timeframes': tfs, 'limits': (cat or {}).get('limits'),
                         'versions': (cat or {}).get('versions'), 'data': (cat or {}).get('data')}
    C['catalog_lists_the_intraday_timeframes'] = s == 200 and sorted(t if isinstance(t, str) else t.get('timeframe')
                                                                     for t in tfs) == sorted(['5m', '15m', '1h', '4h'])
    page, seq = f'intraday-check-{int(time.time())}', 0

    def screen(name, definition):
        nonlocal seq
        seq += 1
        body = {'schema_version': 1, 'client_order': {'page': page, 'seq': seq}, 'definition': definition}
        s, ans, ms = call('POST', '/api/v1/screener/run', body)
        ans = ans or {}
        rows = ans.get('rows') or []
        (out / f'run_{name}.json').write_text(json.dumps({'status': s, 'ms': ms, 'answer': ans}, indent=1))
        rec = {'status': s, 'ms': ms, 'error': ans.get('error') if s != 200 else None, 'match_count': ans.get('match_count'),
               'rows': len(rows), 'universe': ans.get('universe'), 'timings_ms': ans.get('timings_ms'), 'data': ans.get('data')}
        report['runs'][name] = rec
        return s, ans

    def parity(tf, ans, n=6):
        """close and SMA(20) of the evaluated bar against the stored bars of that timeframe"""
        done = []
        for r in ans.get('rows') or []:
            cell = next((c for c in r.get('cells') or [] if c.get('lhs') is not None and c.get('rhs') is not None), None)
            if not cell or not KEY.match(str(cell.get('eval_date'))):
                continue
            at = cell['eval_date'].replace('T', ' ') + '+07'
            q = pgq.q(f"SELECT close::float8 FROM public.price_stock_idx_intraday WHERE ticker = '{r['ticker']}' "
                      f"AND timeframe = '{tf}' AND bar_time <= TIMESTAMPTZ '{at}' ORDER BY bar_time DESC LIMIT 20")
            closes = [float(x[0]) for x in q.get('rows') or []]
            if len(closes) < 20:
                continue
            sma = sum(reversed(closes)) / 20
            done.append({'ticker': r['ticker'], 'eval_date': cell['eval_date'], 'close': cell['lhs'], 'db_close': closes[0],
                         'sma20': cell['rhs'], 'db_sma20': sma,
                         'ok': cell['lhs'] == closes[0] and abs(cell['rhs'] - sma) <= 1e-12 * abs(sma)})
            if len(done) >= n:
                break
        return done

    for tf in ('5m', '15m', '1h', '4h'):
        d = {'universe': WIDE, 'timeframe': tf, 'logic': 'any',
             'conditions': [{'id': 'a', 'enabled': True, 'test': RSI_LT_30}, {'id': 'b', 'enabled': True, 'test': CLOSE_GT_SMA20}]}
        s, ans = screen(f'whole-market-{tf}', d)
        p = parity(tf, ans) if s == 200 else []
        report['runs'][f'whole-market-{tf}']['database'] = p
        eligible = ((ans.get('universe') or {}).get('eligible') or 0)
        C[f'screen_{tf}'] = s == 200 and eligible > 800 and len(p) >= 3 and all(x['ok'] for x in p)
    d = {'universe': WIDE, 'timeframe': '15m', 'logic': 'all',
         'conditions': [{'id': 'a', 'enabled': True, 'test': RSI_LT_30},
                        {'id': 'b', 'enabled': True, 'timeframe': '1h', 'test': CLOSE_GT_SMA20}]}
    s, _ = screen('15m-with-1h', d)
    C['screen_15m_with_1h_condition'] = s == 200
    d = {'universe': WIDE, 'timeframe': '15m', 'logic': 'all',
         'conditions': [{'id': 'a', 'enabled': True, 'test': RSI_LT_30},
                        {'id': 'b', 'enabled': True, 'timeframe': 'daily', 'test': CLOSE_GT_SMA20}]}
    s, _ = screen('15m-with-daily', d)
    C['screen_15m_with_daily_condition'] = s == 200

    def refused(name, definition, code, field):
        s, ans = screen(name, definition)
        err = (ans or {}).get('error') or {}
        report['refusals'][name] = {'status': s, 'code': err.get('code'), 'field': err.get('field'),
                                    'message': str(err.get('message'))[:300], 'expected': [code, field]}
        return s == 422 and err.get('code') == code and field in str(err.get('field'))

    one = lambda tf, test, ctf=None: {'universe': WIDE, 'timeframe': tf, 'logic': 'all',  # noqa: E731
                                      'conditions': [{'id': 'a', 'enabled': True, **({'timeframe': ctf} if ctf else {}), 'test': test}]}
    C['refused_condition_below_definition'] = refused('below', one('1h', RSI_LT_30, '15m'), 'INVALID_CONDITION', 'timeframe')
    C['refused_not_served'] = refused('not-served', one('2h', RSI_LT_30), 'METRIC_UNAVAILABLE', 'timeframe')
    C['refused_not_a_timeframe'] = refused('not-a-timeframe', one('hourly', RSI_LT_30), 'INVALID_CONDITION', 'timeframe')
    C['refused_broker_condition_intraday'] = refused('flow-intraday', one('15m', FLOW, '15m'), 'INVALID_CONDITION', 'timeframe')
    report['failed'] = sorted(k for k, ok in C.items() if not ok)
    report['finished_at'] = time.strftime('%Y-%m-%dT%H:%M:%SZ', time.gmtime())
    (out / 'report.json').write_text(json.dumps(report, indent=1, default=str))
    print(json.dumps({'checks': C, 'failed': report['failed']}, indent=1))
    sys.exit(1 if report['failed'] else 0)


if __name__ == '__main__':
    main()
