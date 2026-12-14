"""EXEC-MULTI-TIMEFRAME F5 (the part that waited for F6; the user 2026-12-14: "Ok untuk F5 jalankan"): the Backtest on
intraday bars, end to end on the beta (Railway dev edge-bff -> backtest-worker -> terminal-api /bundle), signed in as the
owner (an admin, so every intraday timeframe in the lab stage is granted).

Runs, through the public API only (the page is covered by its own suites and look checks):
  1. single runs on each timeframe the catalog lists (5m, 15m, 1h, 4h), one with Monte Carlo and the sensitivity grid;
  2. the same 5m request a second time: the result must be the same but the run fields (e2e_dev.strip_run_fields);
  3. a 15m run whose conditions read a higher timeframe (1h) and the daily bars (CONTRACT.md 14.1, UD172 B), and one
     with a Flow condition left on the daily bars (decision 2A);
  4. a 5m portfolio of twelve stocks;
  5. the refusals of 14.1: a value that is no timeframe, a condition timeframe below the run's, a broker-reading
     condition on an intraday timeframe, a period after the timeframe's data;
  6. the signals preview of a 15m request.
Each finished result goes through e2e_dev.payload_checks (contract shape, finite everywhere, trades to cash and equity),
carries meta.timeframe and meta.bars_per_year as the catalog states them, dates that are bar keys of the exchange's clock,
and for the single runs each trade's entry fill equals the open of its entry bar in price_stock_idx_intraday times
(1 + slippage) (read-only through pgweb; a trade whose holding met a corporate action is counted apart).

Every run counts as a trial of its strategy line for the owner (decision K3), as any run does. Credentials are read from
Railway into memory, never printed or saved. Writes OUT/report.json and the results; exit 1 when a check failed.
  RAILWAY_TOKEN=dummy python3 verification/backtest/intraday_beta_check.py OUT
(the session proxy injects the Railway credential; a dummy value lets it)."""
import copy
import json
import os
import re
import sys
import time
from pathlib import Path

HERE = Path(__file__).resolve().parent
sys.path.insert(0, str(HERE))
sys.path.insert(0, str(HERE.parent / 'terminal_api'))
import e2e_dev as e2e  # noqa: E402
import pgq  # noqa: E402

PORTFOLIO = ['BBRI', 'BBCA', 'GOTO', 'COCO', 'ASII', 'TLKM', 'BMRI', 'ANTM', 'ADRO', 'UNVR', 'ICBP', 'AMMN']
EXIT = {"atr_length": 14, "stop": {"mode": "pct", "pct": 0.02, "atr_mult": 2, "reward_risk_x": 2,
                                   "line": {"indicator": "I09", "output": "supertrend"}},
        "take_profit": {"mode": "pct", "pct": 0.04, "r_multiple": 2, "atr_mult": 3},
        "trailing": {"mode": "none", "pct": 0.05, "chandelier_length": 22, "chandelier_mult": 3,
                     "line": {"indicator": "I01", "output": "sma"}},
        "max_hold_bars": 24, "signals": {"logic": "any", "conditions": []}}
BASE = {"schema_version": 1, "mode": "single", "single": {"ticker": "BBRI", "benchmark": "buy_and_hold"},
        "period": {"from": "2026-09-01", "to": None, "oos_fraction": 0.3},
        "entry": {"logic": "all", "at_least": 1, "window_bars": 3, "conditions": []}, "exit": EXIT,
        "sizing": {"capital_idr": 100000000, "allocation_fraction": 1},
        "costs": {"buy_fee": 0.0015, "sell_fee": 0.0025, "slippage": 0.0005, "skip_ara_open_gap": True,
                  "ara_gap_fraction": 0.2},
        "robustness": {"monte_carlo_runs": 0, "seed": 7, "sensitivity": False}}
RSI = {"id": "rsi", "enabled": True, "kind": "indicator", "indicator": "I13", "params": {"length": 14},
       "lhs": {"type": "output", "output": "rsi"}, "op": "crosses_above", "rhs": {"type": "value", "value": 40}}
MACD = {"id": "macd", "enabled": True, "kind": "indicator", "indicator": "I06", "params": {},
        "lhs": {"type": "output", "output": "macd"}, "op": "crosses_above", "rhs": {"type": "output", "output": "signal"}}
SMA_1H = {"id": "sma1h", "enabled": True, "kind": "test", "timeframe": "1h",
          "test": {"kind": "state", "lhs": {"kind": "price", "field": "close"}, "op": "gt",
                   "rhs": {"kind": "indicator", "indicator": "I01", "output": "sma", "params": {"length": 20}}}}
EMA_D = {"id": "emad", "enabled": True, "kind": "test", "timeframe": "daily",
         "test": {"kind": "state", "lhs": {"kind": "price", "field": "close"}, "op": "gt",
                  "rhs": {"kind": "indicator", "indicator": "I02", "output": "ema", "params": {"length": 20}}}}
FL11 = {"id": "fl11", "enabled": True, "kind": "test",
        "test": {"kind": "state", "lhs": {"kind": "flow", "metric": "FL11", "params": {}}, "op": "gt",
                 "rhs": {"value": 0}}}
KEY = re.compile(r'^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}$')
MINUTES = {'5m': 5, '15m': 15, '1h': 60, '4h': 240}


def req(tf, ticker='BBRI', frm='2026-09-01', conditions=(RSI,), mc=0, sens=False, **over):
    q = copy.deepcopy(BASE)
    q['timeframe'] = tf
    q['single']['ticker'] = ticker
    q['period']['from'] = frm
    q['entry']['conditions'] = [copy.deepcopy(c) for c in conditions]
    q['robustness'].update({'monte_carlo_runs': mc, 'sensitivity': sens})
    for k, v in over.items():
        q[k] = v
    return q


def db_opens(ticker, tf, keys):
    """the stored open of each bar key (exchange clock, WIB) of one ticker and timeframe, read-only"""
    if not keys:
        return {}
    times = ','.join(f"TIMESTAMPTZ '{k.replace('T', ' ')}+07'" for k in sorted(keys))
    r = pgq.q(f"SELECT to_char(bar_time AT TIME ZONE 'Asia/Jakarta', 'YYYY-MM-DD\"T\"HH24:MI'), open::float8 "
              f"FROM public.price_stock_idx_intraday WHERE ticker = '{ticker}' AND timeframe = '{tf}' "
              f"AND bar_time IN ({times})")
    if 'rows' not in r:
        raise SystemExit(f'pgweb: {str(r.get("error"))[:200]}')
    return {k: float(o) for k, o in r['rows']}


def main():
    out = Path(sys.argv[1])
    out.mkdir(parents=True, exist_ok=True)
    from playwright.sync_api import sync_playwright
    v = e2e.service_vars('edge-bff')
    base = (v.get('EDGE_PUBLIC_ORIGIN') or ('https://' + v['RAILWAY_PUBLIC_DOMAIN'])).rstrip('/')
    login, password = v.get('EDGE_LOGIN'), v.get('EDGE_INITIAL_PASSWORD')
    del v
    shapes, (lot, _) = e2e.contract_shapes(), e2e.lot_size()
    report = {'base': base, 'started_at': time.strftime('%Y-%m-%dT%H:%M:%SZ', time.gmtime()), 'runs': {}, 'refusals': {},
              'checks': {}}
    C = report['checks']
    with sync_playwright() as pw:
        browser = pw.chromium.launch(proxy={'server': os.environ['HTTPS_PROXY']} if os.environ.get('HTTPS_PROXY') else None)
        ctx = browser.new_context()
        r = ctx.request.post(base + '/api/v1/auth/sign-in', data=json.dumps({'login': login, 'password': password}),
                             headers={'Content-Type': 'application/json', 'Origin': base})
        del password
        if r.status != 200:
            raise SystemExit(f'sign-in failed ({r.status})')
        api = e2e.Api(ctx, base, r.json()['csrf_token'], time.sleep)
        status, cat = api.json('/api/v1/backtests/catalog')
        tfs = {t['timeframe']: t for t in cat.get('timeframes') or []}
        report['catalog'] = {'status': status, 'engine_version': cat.get('engine_version'),
                             'data_through': cat.get('data_through'), 'timeframes': list(tfs.values())}
        C['catalog_lists_the_four_intraday_timeframes'] = status == 200 and sorted(tfs) == sorted(MINUTES)
        BASE['period']['to'] = cat.get('data_through')           # period.to is a date (engine.ts validate)

        def run(name, q):
            json.dump(q, open(out / f'request-{name}.json', 'w'), indent=1)
            code, ans, t0 = api.submit(q)
            if code != 202:
                report['runs'][name] = {'submit_status': code, 'answer': ans}
                return None
            st, timeline = api.follow(ans['request_id'], t0, 1200)
            rec = {'request_id': ans['request_id'], 'state': st.get('state'), 'error': st.get('error'),
                   **e2e.timings(st, timeline)}
            report['runs'][name] = rec
            if st.get('state') != 'FINISHED':
                return None
            c, res = api.json(f"/api/v1/backtests/{ans['request_id']}/result")
            json.dump(res, open(out / f'result-{name}.json', 'w'))
            meta = res.get('meta') or {}
            tf = q['timeframe']
            dates = res.get('dates') or []
            trades = res.get('trades') or []
            checks = e2e.payload_checks(res, shapes, lot, q['sizing']['capital_idr'], q, core=q['mode'] != 'single')
            rec.update({'result_status': c, 'bars': len(dates), 'first': dates[:1], 'last': dates[-1:],
                        'trades': len(trades), 'meta_timeframe': meta.get('timeframe'),
                        'bars_per_year': meta.get('bars_per_year'), 'engine_version': meta.get('engine_version'),
                        'warnings': sorted({w.get('code') for w in meta.get('warnings') or []}),
                        'payload_failed': e2e.failures(checks)})
            rec['ok'] = bool(c == 200 and meta.get('timeframe') == tf
                             and meta.get('bars_per_year') == tfs.get(tf, {}).get('bars_per_year')
                             and dates and all(KEY.match(d) for d in dates)
                             and all(KEY.match(t['entry_date']) and KEY.match(t['exit_date']) for t in trades)
                             and not rec['payload_failed'])
            later = [t for t in trades if dates.index(t['entry_date']) > dates.index(t['signal_date']) + 1]
            if later:
                between = []
                for t in later:
                    r = pgq.q(f"SELECT count(*) FROM public.price_stock_idx_intraday WHERE ticker = '{t['ticker']}' AND timeframe = '{tf}' "
                              f"AND bar_time > TIMESTAMPTZ '{t['signal_date'].replace('T', ' ')}+07' "
                              f"AND bar_time < TIMESTAMPTZ '{t['entry_date'].replace('T', ' ')}+07'")
                    between.append({'trade_id': t['trade_id'], 'signal': t['signal_date'], 'entry': t['entry_date'],
                                    'stock_bars_between': int(r['rows'][0][0]) if 'rows' in r else None})
                rec['entries_after_a_bar_the_stock_lacks'] = between
                rec['ok'] = rec['ok'] and all(b['stock_bars_between'] == 0 for b in between)
            if q['mode'] == 'single' and trades:
                slip = q['costs']['slippage']
                opens = db_opens(q['single']['ticker'], tf, {t['entry_date'] for t in trades})
                plain = [t for t in trades if not t['flags']['corporate_actions']]
                equal = [t for t in plain if t['entry_date'] in opens and t['entry_price'] == opens[t['entry_date']] * (1 + slip)]
                rec['entry_fill_vs_database'] = {'trades': len(plain), 'equal': len(equal),
                                                 'with_corporate_action': len(trades) - len(plain),
                                                 'differing': [{'entry_date': t['entry_date'], 'entry_price': t['entry_price'],
                                                                'db_open': opens.get(t['entry_date'])}
                                                               for t in plain if t not in equal][:5]}
                rec['ok'] = rec['ok'] and len(equal) == len(plain)
            return res

        # 1. a single run on each timeframe
        first = {'5m': '2026-09-01', '15m': '2026-03-02', '1h': '2024-01-02', '4h': '2021-01-04'}
        tick = {'5m': 'BBRI', '15m': 'BBCA', '1h': 'TLKM', '4h': 'ASII'}
        res5 = None
        for tf in ('5m', '15m', '1h', '4h'):
            res = run(f'single-{tf}', req(tf, tick[tf], first[tf], (RSI,), mc=1000 if tf == '5m' else 0, sens=tf == '5m'))
            res5 = res if tf == '5m' else res5
            C[f'single_{tf}'] = bool(res and report['runs'][f'single-{tf}'].get('ok')
                                     and report['runs'][f'single-{tf}']['trades'] > 0)
        # 2. the same 5m request again
        res5b = run('single-5m-again', req('5m', 'BBRI', '2026-09-01', (RSI,), mc=1000, sens=True))
        diffs = e2e.diff_paths(e2e.strip_run_fields(res5), e2e.strip_run_fields(res5b)) if res5 and res5b else ['no result']
        report['determinism'] = {'differing_paths': diffs}
        C['same_request_same_result'] = diffs == []
        # 3. conditions on a higher timeframe and on the daily bars; a Flow condition left on the daily bars
        res = run('15m-with-1h-and-daily', req('15m', 'BBCA', '2026-03-02', (MACD, SMA_1H, EMA_D)))
        C['higher_timeframe_conditions'] = bool(res and report['runs']['15m-with-1h-and-daily'].get('ok'))
        fq = req('15m', 'BBRI', '2026-03-02', (RSI, FL11))
        fq['period']['to'] = (cat.get('flow') or {}).get('data_through')   # FLOW_DATA_THROUGH: a Flow run ends on the broker data's day
        res = run('15m-with-flow', fq)
        C['flow_condition_on_daily_bars'] = bool(res and report['runs']['15m-with-flow'].get('ok'))
        # 4. a 5m portfolio of twelve stocks
        pq = req('5m', 'BBRI', '2026-10-01', (RSI, MACD))
        pq['mode'] = 'portfolio'
        pq['entry']['logic'] = 'any'
        pq['portfolio'] = {'tickers': PORTFOLIO, 'max_positions': 3, 'rank_by': 'rsi', 'min_avg_value_20d_idr': 1000000000}
        del pq['single']
        res = run('portfolio-5m', pq)
        C['portfolio_5m'] = bool(res and report['runs']['portfolio-5m'].get('ok') and report['runs']['portfolio-5m']['trades'] > 0)

        # 5. refusals: each with its code and field
        def refused(name, q, code, field):
            s, ans, _ = api.submit(q)
            got = {'submit_status': s, 'error': ans.get('error') if isinstance(ans, dict) else ans}
            if s == 202:                                         # refused by the worker: the job fails with the error
                st, _ = api.follow(ans['request_id'], time.monotonic(), 600)
                got.update({'state': st.get('state'), 'error': st.get('error')})
            err = got.get('error') or {}
            text = json.dumps(err)
            report['refusals'][name] = {**got, 'expected': [code, field]}
            return code in text and field in text

        C['refused_not_a_timeframe'] = refused('not-a-timeframe', req('hourly'), 'INVALID_TIMEFRAME', 'timeframe')
        C['refused_timeframe_not_published'] = refused('timeframe-not-published', req('2h'), 'TIMEFRAME_UNAVAILABLE', 'timeframe')
        below = req('1h', 'TLKM', '2024-01-02', (dict(RSI, timeframe='15m'),))
        C['refused_condition_below_run'] = refused('condition-below-run', below, 'INVALID_TIMEFRAME', 'timeframe')
        broker = req('15m', 'BBRI', '2026-03-02', (RSI, dict(FL11, timeframe='15m')))
        C['refused_broker_condition_intraday'] = refused('broker-condition-intraday', broker, 'INVALID_TIMEFRAME', 'timeframe')
        late = req('5m')
        late['period']['to'] = '2027-01-29'
        C['refused_period_after_data'] = refused('period-after-data', late, 'PERIOD_AFTER_DATA', 'period')

        # 6. the signals preview of a 15m request
        code, prev = api.post('/api/v1/backtests/signals', {'schema_version': 1, 'timeframe': '15m', 'tickers': ['BBCA', 'BBRI'],
                                                            'period': {'from': '2026-03-02', 'to': BASE['period']['to']},
                                                            'entry': {'logic': 'all', 'at_least': 1, 'window_bars': 3,
                                                                      'conditions': [MACD, SMA_1H]}})
        rows = prev.get('rows') or []
        report['preview'] = {'status': code, 'rows': [{k: x.get(k) for k in ('ticker', 'entry_signals', 'error')} for x in rows],
                             'error': prev.get('error')}
        C['preview_15m'] = code == 200 and len(rows) == 2 and all((x.get('entry_signals') or 0) > 0 for x in rows)
        report['api_get_retries'] = api.retried
    report['failed'] = sorted(k for k, ok in C.items() if not ok)
    report['finished_at'] = time.strftime('%Y-%m-%dT%H:%M:%SZ', time.gmtime())
    json.dump(report, open(out / 'report.json', 'w'), indent=1)
    print(json.dumps({'checks': C, 'failed': report['failed']}, indent=1))
    sys.exit(1 if report['failed'] else 0)


if __name__ == '__main__':
    main()
