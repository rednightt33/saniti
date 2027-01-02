"""Puts a strategy of an AI trader, or of the owner's own research, on the Setups table, changes its coins or its name, or takes it off (EXEC-STRATEGY-ENGINE UD1120, UD1170; the user 2026-12-31: "kalau mau nambah strategi, lewat AI kamu secara manual OK, nnt buat saja prosedurnya").
The procedure: apps/strategy-worker/README.md "A strategy of an AI trader" and "A strategy from a file". It asks and writes with edge-bff's own code (app/strategy_added.py), so what may stand there is decided in one place. edge-bff reads the table every few seconds: no deploy.

params.json: {"mode": "SHOW", "trader": "claude-1", "name": "tembus_20hari_ramai"}                         what was counted on every coin (one nobody counted yet is counted, about a minute each); writes nothing
             {"mode": "ADD", "trader": ..., "name": ..., "version": 2, "coins": ["ETH", "GRAM"], "title": "Tembus 20 hari"}     also for other coins or another name of one that stands there
             {"mode": "REMOVE", "setup": "ai_354"}                                                            its open trades keep their stop and target
             {"mode": "SHOW_OWN", "files": ["rp_1", "rp_2"]}                                                  those of scripts/strategy/rules: what EDGE counts of them, on their coins; writes nothing
             {"mode": "ADD_OWN", "files": ["rp_1", "rp_2"]}                                                   puts them on the table as their files have them, each counted first; one that is refused stops the rest
             {"mode": "PAST", "setups": ["rp_1"]}                                                             counts trade by trade what those on the table made on past candles, for the page's Stats (without "setups": every one); ADD and ADD_OWN do it by themselves. "dry": true writes nothing
             {"mode": "PAST_FILE", "files": ["merah"]}                                                        the same of Merah, whose past no service holds: counted from KuCoin's candles by apps/strategy-worker/scripts/past.ts, handed in as /job/past/<name>.json
             {"mode": "LIST"}                                                                                 what stands there
Prints OUT lines and what the engine makes of the table afterwards. A new one opens Paper trades at 2% risk: the owner changes that in Trading settings."""
import json
import os
import sys
import time
from pathlib import Path
from types import SimpleNamespace

import psycopg
from psycopg.rows import dict_row

sys.path.insert(0, str(Path(__file__).resolve().parent))
from app.layouts import LayoutError  # noqa: E402
from app.strategy_added import COST_PCT, COUNT_SECONDS, LEAST_REWARD, Rules  # noqa: E402
from app.counted import count  # noqa: E402

COLUMNS = ('trades', 'won %', 'avg win', 'avg loss', 'a trade', 'from', 'to', 'factor')
RULES = Path(__file__).resolve().parent / 'rules'            # beside this script, in the repository and on the runner
PAST_FILES = Path(__file__).resolve().parent / 'past'      # what PAST_FILE is handed
TIERS = {95: 'Strong', 80: 'Enough', 0: 'No', -1: 'Too few'}


def said(*a):
    print('OUT', *a, flush=True)


def shown(rules, trader, name):
    o = rules.offer(trader, name, None)
    said(f"{trader} {name} version {o['version']} (newest {o['newest']}), {o['side']}, {o['timeframe']}, stop {o['stop_atr']} ATR, target {o['target_atr']} ATR, {o['hours']} hours; on the table: {o['on']}")
    for c in o['coins']:
        if c['all'] is None:
            try:
                c = rules.count(trader, name, c['ticker'])
            except LayoutError as e:
                said(f"  {c['ticker'][7:]:6} {e.error['message']}")
                continue
        said(f"  {c['ticker'][7:]:6} {TIERS[c['tier']]:8}", ' '.join(f'{k} {v}' for k, v in zip(COLUMNS, c['all'])))


def counted(rule, figures):
    for c, f in figures.items():
        said(f"{rule['setup']} {rule['title']} {c[7:]:6} {TIERS[f['tier']]:8}", ' '.join(f'{k} {v}' for k, v in zip(COLUMNS, f['all'])), 'since', time.strftime('%Y-%m-%d', time.gmtime(f['since'])))


def keep(rules, setup, version, ticker, since, until, trades, source):
    """One strategy's past on one coin, in place of what was counted of that version before."""
    with rules.store.store.connect() as c:
        c.execute("""INSERT INTO edge_bff.strategy_past(setup, version, ticker, since, until, trades, source) VALUES (%s, %s, %s, to_timestamp(%s), to_timestamp(%s), %s, %s)
            ON CONFLICT (setup, version, ticker) DO UPDATE SET since = excluded.since, until = excluded.until, trades = excluded.trades, source = excluded.source, counted_at = now()""",
                  (setup, version, ticker, since, until, json.dumps(trades), source))


def past(rules, setups, dry=False):
    """Each strategy on the table on each of its coins, trade by trade, by the rule as it stands there; beside it the figures the table shows, which were counted when it was added."""
    for row in rules.store.watched():
        if row['removed_at'] or setups and row['setup'] not in setups:
            continue
        for ticker in row['coins']:
            r = rules.post('/v1/replay', {'ticker': ticker, 'timeframe': row['timeframe'], 'cost_pct': COST_PCT, 'least_reward': LEAST_REWARD, 'ends': True, 'rules': [{'id': '1', 'entry': {'one_at_a_time': 'coin', **row['entry']}, 'hours': row['hold_hours']}]}, COUNT_SECONDS)
            r.raise_for_status()
            got, = r.json()['rules']
            if 'error' in got or len(got.get('ends', ())) != len(got['trades']):
                raise SystemExit(f"REFUSED {row['setup']} on {ticker}: {got.get('error') or 'the engine that runs does not tell how a trade ended; deploy the asset-indicator-worker first'}")
            trades = [[t, end, round(pct, 4), why] for (t, pct), (end, why) in zip(got['trades'], got['ends'])]
            if not dry:
                keep(rules, row['setup'], row['version'], ticker, got['since'], got['until'], trades, "EDGE's candles")
            said('PAST', row['setup'], row['title'], ticker[7:], 'now', count([t[2] for t in trades])[:5], 'on the table', row['figures'][ticker]['all'][:5])


def read(name):
    """A strategy's file. A key that stands twice is refused: JSON would take the last without a word (ERRORS M2058)."""
    def once(pairs):
        twice = {k for k, _ in pairs if sum(k == q for q, _ in pairs) > 1}
        if twice:
            raise SystemExit(f'REFUSED {name}.json: {", ".join(sorted(twice))} stands twice in one place; keep one.')
        return dict(pairs)
    return json.loads((RULES / f'{name}.json').read_text(), object_pairs_hook=once)


def run(p, rules):
    mode = p['mode']
    rules.exchange(int(time.time()), [])                 # the coins there are
    if mode == 'SHOW':
        return shown(rules, p['trader'], p['name'])
    if mode in ('SHOW_OWN', 'ADD_OWN'):
        for f in [read(f) for f in p['files']]:                 # all of them read before one is counted
            rule, coins, title, figures = rules.add_own(f)
            counted(rule, figures)
            if mode == 'ADD_OWN':
                said('stands on the table:', rules.store.put(rule, coins, title, figures)['setup'], title, coins)
                past(rules, [rule['setup']])
        if mode == 'SHOW_OWN':
            return None
    elif mode == 'PAST':
        return past(rules, p.get('setups'), p.get('dry', False))
    elif mode == 'PAST_FILE':
        for f in p['files']:
            for q in json.loads((PAST_FILES / f'{f}.json').read_text()):
                keep(rules, q['setup'], q['version'], q['ticker'], q['since'], q['until'], q['trades'], q['source'])
                said('PAST', q['setup'], q['ticker'][7:], count([t[2] for t in q['trades']])[:5])
        return None
    elif mode == 'REMOVE':
        said('taken off' if rules.store.remove(p['setup']) else 'it does not stand on the table', p['setup'])
    elif mode == 'ADD':
        coins = [c if ':' in c else f'CRYPTO:{c}' for c in p['coins']]
        for c in coins:                                  # one that was not counted is counted now, as the rule of `add` asks
            rules.count(p['trader'], p['name'], c)
        rule, coins, title, figures = rules.add({'trader': p['trader'], 'name': p['name'], 'version': p['version'], 'coins': coins, 'title': p['title'], 'mode': 'paper'})
        said('stands on the table:', rules.store.put(rule, coins, title, figures)['setup'], title, coins)
        past(rules, [rule['setup']])
    elif mode != 'LIST':
        raise SystemExit(f'mode {mode} is not SHOW, ADD, SHOW_OWN, ADD_OWN, PAST, PAST_FILE, REMOVE or LIST')
    got = rules.exchange(int(time.time()), [])
    for s in got['setups']:
        said(f"{s['id']} {s['name']}:", f"{s['ai']['trader']} {s['ai']['key']} version {s['ai']['version']} on" if s.get('ai') else f"private research version {s['own']['version']} on", ', '.join(c[7:] for c in s['watched']) or 'no coin (a trade still runs)')
    said(len(got['rows']), 'rows judged;', 'cannot be judged:', sorted('|'.join(k) for k in got['unread']))


if __name__ == '__main__':
    connect = lambda: psycopg.connect(os.environ['DATABASE_URL'], row_factory=dict_row, options='-c lock_timeout=5000 -c statement_timeout=20000')      # noqa: E731
    try:
        run(json.loads(Path('/job/params.json').read_text()), Rules(SimpleNamespace(indicator_worker_url='http://asset-indicator-worker.railway.internal:8080', indicator_worker_key=os.environ['INDICATOR_WORKER_KEY']), SimpleNamespace(connect=connect)))
    except LayoutError as e:
        raise SystemExit(f"REFUSED {e.error['message']}")
    print('JOB_DONE')
