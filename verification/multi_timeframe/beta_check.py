"""EXEC-MULTI-TIMEFRAME F6: the intraday Backtest and Screener on the beta, end to end through edge-bff's API.

Signs in as the owner (edge-bff's Railway variables read into memory by scripts/railway_cli.variables; nothing printed or
saved) and checks, on the real publication:

Backtest (page -> edge-bff -> backtest-worker -> terminal-api /bundle -> bucket):
  - the catalog lists the intraday timeframes with their bars a year (the admin holds '*': all four, lab);
  - a single-stock run on each timeframe (an RSI cross on the run's bars, a 4h RSI where 4h is coarser, a daily SMA
    state): FINISHED, `meta.timeframe` and `meta.bars_per_year` those of the catalog, every trade time an exchange-clock
    key (YYYY-MM-DDTHH:MM) inside the session hours;
  - determinism: the 1h run twice gives the same result once the run fields are stripped (e2e_dev.strip_run_fields);
  - a portfolio of three stocks on 15m;
  - a coarser condition than the run refused (a 1h condition on a 4h run: INVALID_TIMEFRAME).
Screener (page -> edge-bff -> screener-worker -> bucket intraday xsection files):
  - the catalog lists the intraday timeframes;
  - the first preset's definition on each timeframe (the first screen of a timeframe builds its frame: a 503
    SCREENER_NOT_READY is waited out), and a mixed one (base 1h, one condition daily);
  - a preview of the first match on 1h: `timeframe` 1h, its bar keys exchange-clock keys.
Writes OUT/report.json; exit 1 when a check failed. Every backtest counts as a trial of the owner (decision K3).
Usage (repository root): python3 verification/multi_timeframe/beta_check.py OUT [--only backtest|screener]
"""
import gzip
import hashlib
import json
import re
import sys
import time
import urllib.error
import urllib.request
from http.cookiejar import CookieJar
from pathlib import Path

sys.path.insert(0, 'verification/backtest')
sys.path.insert(0, 'scripts')
import e2e_dev as e2e  # noqa: E402
import railway_cli  # noqa: E402

out = Path(sys.argv[1]); out.mkdir(parents=True, exist_ok=True)
ONLY = sys.argv[sys.argv.index('--only') + 1] if '--only' in sys.argv else None
v = railway_cli.variables('edge-bff')
base = (v.get('EDGE_PUBLIC_ORIGIN') or ('https://' + v['RAILWAY_PUBLIC_DOMAIN'])).rstrip('/')
login, password = v.get('EDGE_LOGIN'), v.get('EDGE_INITIAL_PASSWORD')
del v
jar = CookieJar(); opener = urllib.request.build_opener(urllib.request.HTTPCookieProcessor(jar)); csrf = ''
report = {'base': base.split('//')[1].split('.')[0], 'backtest': {}, 'screener': {}, 'failed': []}
KEY = re.compile(r'^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}$')


def call(method, path, body=None):
    data = json.dumps(body).encode() if body is not None else None
    req = urllib.request.Request(base + path, data=data, method=method, headers={
        'Content-Type': 'application/json', 'Origin': base, 'Accept-Encoding': 'gzip', **({'X-CSRF-Token': csrf} if csrf else {})})
    t0 = time.time()
    try:
        with opener.open(req, timeout=600) as r:
            raw = r.read(); status = r.status; enc = r.headers.get('Content-Encoding')
    except urllib.error.HTTPError as e:
        raw = e.read(); status = e.code; enc = e.headers.get('Content-Encoding')
    if enc == 'gzip' or raw[:2] == b'\x1f\x8b':
        raw = gzip.decompress(raw)
    return status, (json.loads(raw) if raw else None), round(time.time() - t0, 2)


def check(name, ok, detail=None):
    if not ok:
        report['failed'].append({'check': name, 'detail': detail})
    return ok


s, ans, _ = call('POST', '/api/v1/auth/sign-in', {'login': login, 'password': password}); del password
if s != 200:
    raise SystemExit(f'sign-in failed ({s})')
csrf = (ans or {}).get('csrf_token') or (call('GET', '/api/v1/auth/session')[1] or {}).get('csrf_token', '')

# ---- Backtest -------------------------------------------------------------------------------------------------------
s, cat, _ = call('GET', '/api/v1/backtests/catalog')
tfs = {t['timeframe']: t for t in (cat or {}).get('timeframes') or []}
report['backtest']['catalog'] = {'status': s, 'timeframes': list(tfs.values()), 'data_through': (cat or {}).get('data_through')}
check('backtest catalog lists 5m 15m 1h 4h', sorted(tfs) == ['15m', '1h', '4h', '5m'], sorted(tfs))
RSI = {'id': 'r1', 'kind': 'indicator', 'indicator': 'I13', 'params': {'length': 14}, 'lhs': {'type': 'output', 'output': 'rsi'},
       'op': 'crosses_above', 'rhs': {'type': 'value', 'value': 45}}
RSI4 = {**RSI, 'id': 'r4', 'timeframe': '4h', 'op': 'gt', 'rhs': {'type': 'value', 'value': 50}}
SMA_D = {'id': 'sd', 'kind': 'test', 'timeframe': 'daily', 'test': {'kind': 'state', 'lhs': {'kind': 'price', 'field': 'close'},
         'op': 'gt', 'rhs': {'kind': 'indicator', 'indicator': 'I01', 'output': 'sma', 'params': {'length': 10}}}}
FROM = {'5m': '2026-06-01', '15m': '2026-01-02', '1h': '2025-01-02', '4h': '2023-01-02'}
ORDER = ['5m', '15m', '1h', '4h']


def request(tf, mode='single', tickers=('BBRI',), conds=None, mc=0):
    finer4 = ORDER.index(tf) < ORDER.index('4h')
    q = {'schema_version': 1, 'mode': mode, 'timeframe': tf,
         'period': {'from': FROM[tf], 'to': (cat or {}).get('data_through'), 'oos_fraction': 0.3},
         'entry': {'logic': 'any', 'at_least': 1, 'window_bars': 3,
                   'conditions': conds if conds is not None else [RSI] + ([RSI4] if finer4 else []) + [SMA_D]},
         'exit': {'atr_length': 14, 'stop': {'mode': 'atr', 'pct': 0.07, 'atr_mult': 2, 'reward_risk_x': 2,
                                             'line': {'indicator': 'I09', 'output': 'supertrend'}},
                  'take_profit': {'mode': 'r', 'pct': 0.15, 'r_multiple': 2, 'atr_mult': 3},
                  'trailing': {'mode': 'none', 'pct': 0.05, 'chandelier_length': 22, 'chandelier_mult': 3,
                               'line': {'indicator': 'I01', 'output': 'sma'}},
                  'max_hold_bars': 40, 'signals': {'logic': 'any', 'conditions': []}},
         'sizing': {'capital_idr': 100000000, 'allocation_fraction': 1},
         'costs': {'buy_fee': 0.0015, 'sell_fee': 0.0025, 'slippage': 0.001, 'skip_ara_open_gap': True, 'ara_gap_fraction': 0.2},
         'robustness': {'monte_carlo_runs': mc, 'seed': 7, 'sensitivity': False}}
    if mode == 'single':
        q['single'] = {'ticker': tickers[0], 'benchmark': 'buy_and_hold'}
    else:
        q['portfolio'] = {'tickers': list(tickers), 'max_positions': 3, 'rank_by': 'rsi', 'min_avg_value_20d_idr': 0}
    return q


def run(name, q):
    s, a, _ = call('POST', '/api/v1/backtests', q)
    if s != 202:
        r = {'submit_status': s, 'error': (a or {}).get('error')}
        report['backtest'][name] = r
        return r, None
    rid, t0 = a['request_id'], time.time()
    while True:
        s, st, _ = call('GET', f'/api/v1/backtests/{rid}')
        if (st or {}).get('state') in ('FINISHED', 'FAILED', 'CANCELLED', 'EXPIRED') or time.time() - t0 > 900:
            break
        time.sleep(1)
    r = {'state': (st or {}).get('state'), 'error': (st or {}).get('error'), 'seconds': round(time.time() - t0, 1)}
    res = None
    if r['state'] == 'FINISHED':
        _, res, _ = call('GET', f'/api/v1/backtests/{rid}/result')
        body = json.dumps(e2e.strip_run_fields(res), sort_keys=True)
        (out / f'backtest-{name}.json').write_text(body)
        m = res.get('meta') or {}
        times = [t.get(k) for t in res.get('trades') or [] for k in ('entry_date', 'exit_date') if t.get(k)]
        r.update({'trades': len(res.get('trades') or []), 'timeframe': m.get('timeframe'), 'bars_per_year': m.get('bars_per_year'),
                  'engine_version': m.get('engine_version'), 'bytes': len(body), 'sha256_16': hashlib.sha256(body.encode()).hexdigest()[:16],
                  'trade_time_sample': times[:4], 'trade_times_bad': [x for x in times if not KEY.match(str(x))][:4]})
    report['backtest'][name] = r
    return r, res


if ONLY != 'screener':
    for tf in ORDER:
        r, res = run(f'single-{tf}', request(tf))
        if check(f'backtest single {tf} finished', r.get('state') == 'FINISHED', r):
            check(f'backtest single {tf} timeframe', r['timeframe'] == tf, r['timeframe'])
            check(f'backtest single {tf} bars a year', r['bars_per_year'] == tfs.get(tf, {}).get('bars_per_year'),
                  [r['bars_per_year'], tfs.get(tf, {}).get('bars_per_year')])
            check(f'backtest single {tf} trade times are exchange-clock keys', not r['trade_times_bad'], r['trade_times_bad'])
    r2, _ = run('single-1h-again', request('1h'))
    check('backtest 1h deterministic', r2.get('sha256_16') and r2.get('sha256_16') == report['backtest']['single-1h'].get('sha256_16'),
          [r2.get('sha256_16'), report['backtest']['single-1h'].get('sha256_16')])
    rm, _ = run('single-1h-montecarlo', request('1h', mc=1000))
    check('backtest 1h with Monte Carlo finished', rm.get('state') == 'FINISHED', rm)
    rp, _ = run('portfolio-15m', request('15m', mode='portfolio', tickers=('BBRI', 'BBCA', 'TLKM')))
    check('backtest portfolio 15m finished', rp.get('state') == 'FINISHED', rp)
    rr, _ = run('refused-finer-condition', request('4h', conds=[{**RSI, 'timeframe': '1h'}]))
    check('backtest a 1h condition on a 4h run is refused', rr.get('submit_status') == 422
          and 'TIMEFRAME' in json.dumps(rr.get('error') or {}), rr)

# ---- Screener -------------------------------------------------------------------------------------------------------
for _ in range(40):
    s, scat, _ = call('GET', '/api/v1/screener/catalog')
    if s != 503:
        break
    time.sleep(6)
stfs = [t if isinstance(t, str) else t.get('timeframe') for t in (scat or {}).get('timeframes') or []]
report['screener']['catalog'] = {'status': s, 'timeframes': (scat or {}).get('timeframes')}
check('screener catalog lists 5m 15m 1h 4h', sorted(x for x in stfs if x) == ['15m', '1h', '4h', '5m'], stfs)
preset = next((p for p in (scat or {}).get('presets', []) if isinstance(p.get('definition'), dict) and p.get('available', True)), None)
page, seq = f'mtf-{int(time.time())}', 0


def screen(name, d, wait_s=600):
    global seq
    t0 = time.time()
    while True:
        seq += 1
        s, a, secs = call('POST', '/api/v1/screener/run', {'schema_version': 1, 'client_order': {'page': page, 'seq': seq}, 'definition': d})
        code = ((a or {}).get('error') or {}).get('code')
        if s == 503 and code == 'SCREENER_NOT_READY' and time.time() - t0 < wait_s:
            time.sleep(10); continue
        break
    r = {'status': s, 'error': code if s != 200 else None, 'error_detail': (a or {}).get('error') if s != 200 else None, 'seconds_last_call': secs, 'seconds_total': round(time.time() - t0, 1),
         'match_count': (a or {}).get('match_count'), 'near_count': (a or {}).get('near_count'), 'rows': len((a or {}).get('rows') or []),
         'timeframe_data': sorted(((a or {}).get('versions') or {}).get('timeframe_data') or (a or {}).get('timeframe_data') or {})}
    report['screener'][name] = r
    return r, a


if ONLY != 'backtest':
    if check('screener has a preset definition', preset is not None):
        first_match = None
        for tf in ORDER:
            d = json.loads(json.dumps(preset['definition'])); d['timeframe'] = tf
            r, a = screen(f'{preset["id"]}-{tf}', d)
            check(f'screener {tf} answered', r['status'] == 200, r)
            if tf == '1h' and r['status'] == 200 and (a or {}).get('rows'):
                first_match = (a['rows'][0].get('ticker'), ((a.get('versions') or {}).get('price_data')))
        d = json.loads(json.dumps(preset['definition'])); d['timeframe'] = '1h'
        d['conditions'] = d['conditions'] + [{'id': 'mtfd', 'enabled': True, 'timeframe': 'daily', 'test': SMA_D['test']}]
        r, _ = screen('mixed-1h-daily', d)
        check('screener mixed 1h + daily answered', r['status'] == 200, r)
        if first_match and first_match[0]:
            d = json.loads(json.dumps(preset['definition'])); d['timeframe'] = '1h'; seq += 1
            s, a, secs = call('POST', '/api/v1/screener/preview', {'schema_version': 1, 'client_order': {'page': page, 'seq': seq},
                                                                    'definition': d, 'ticker': first_match[0], 'data_version': first_match[1]})
            keys = ((a or {}).get('bars') or {}).get('d') or []
            report['screener']['preview-1h'] = {'status': s, 'ticker': first_match[0], 'timeframe': (a or {}).get('timeframe'),
                                                'bars': len(keys), 'last_keys': keys[-2:], 'seconds': secs}
            check('screener preview 1h', s == 200 and (a or {}).get('timeframe') == '1h' and keys and all(KEY.match(k) for k in keys),
                  report['screener']['preview-1h'])

(out / 'report.json').write_text(json.dumps(report, indent=1, sort_keys=True, default=str))
print(json.dumps({'failed': report['failed'],
                  'backtest': {k: {x: w.get(x) for x in ('state', 'submit_status', 'trades', 'seconds', 'bars_per_year')} for k, w in report['backtest'].items() if k != 'catalog'},
                  'screener': {k: {x: w.get(x) for x in ('status', 'error', 'match_count', 'rows', 'seconds_total', 'timeframe', 'bars')} for k, w in report['screener'].items() if k != 'catalog'}},
                 default=str)[:4000])
sys.exit(1 if report['failed'] else 0)
