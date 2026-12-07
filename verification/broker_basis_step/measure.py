"""Check C1207, finding C1207-B01 (2026-12-07): the measurements behind publisher.py broker_step (README.md beside this).
Read-only, through pgweb (verification/terminal_api/pgq.py; role pgweb, default_transaction_read_only=on); every
Feature 05 read is bounded by one ticker through the primary key (ticker, trade_date, ...).

  python3 verification/broker_basis_step/measure.py series SINCE BEFORE OUT.json
      every split, reverse split, bonus share, stock dividend and rights issue with an ex date from SINCE to before
      BEFORE: per ticker the Regular broker VWAP and the final daily bar of every broker session from 500 days before its
      first action to 40 days after its last (one statement per ticker)
  python3 verification/broker_basis_step/measure.py compare REV THROUGH OUT.json [OUT.json ...]
      the decisions of publisher.broker_basis at git revision REV (before the change) and in the working tree on those
      sessions, through the broker date THROUGH, with every price action of each ticker; prints every ticker that differs
  python3 verification/broker_basis_step/measure.py pnl TICKER STEP FACTOR AS_OF
      Broker P&L's preset periods ending AS_OF for TICKER: feature_09_walk over the inputs feature_09_positions builds,
      once with the stored decisions (must equal Feature_09_Broker_Position: the replica is checked) and once with FACTOR
      on the sessions before STEP; per period the held lots, their average cost, the broker-sides changed and the
      status flips
"""
import datetime as dt
import importlib.util
import json
import subprocess
import sys
from pathlib import Path

ROOT = Path(__file__).resolve().parents[2]
sys.path.insert(0, str(ROOT / 'verification/terminal_api'))
sys.path.insert(0, str(ROOT / 'apps/terminal-publisher'))
from pgq import q  # noqa: E402

TYPES = ('STOCK_SPLIT', 'REVERSE_SPLIT', 'BONUS_SHARE', 'STOCK_DIVIDEND', 'RIGHT_ISSUE')


def rows(sql):
    r = q(sql)
    if 'error' in r:
        raise SystemExit(r['error'][:500])
    return r['rows']


def series(since, before, out):
    acts = rows(f"""SELECT ticker, coalesce(ex_date, annotation_date)::text, event_type FROM public.idx_event_annotation
        WHERE event_family = 'CORPORATE_ACTION' AND event_type IN {TYPES!r}
          AND coalesce(ex_date, annotation_date) >= DATE '{since}' AND coalesce(ex_date, annotation_date) < DATE '{before}' ORDER BY 1, 2""")
    got = {'actions': acts, 'series': {}}
    for t in sorted({a[0] for a in acts}):
        exs = [a[1] for a in acts if a[0] == t]
        got['series'][t] = rows(f"""SELECT b.d::text, (b.v / nullif(100 * b.l, 0))::float8, p.high::float8, p.low::float8, p.close::float8
            FROM (SELECT trade_date AS d, sum(buy_value) + sum(sell_value) AS v, sum(buy_lots) + sum(sell_lots) AS l
                  FROM public."Feature_05_Foreign_Domestic_Broker_Detail"
                  WHERE (ticker, trade_date) BETWEEN ('{t}', DATE '{min(exs)}' - 500) AND ('{t}', DATE '{max(exs)}' + 40)
                    AND ticker = '{t}' AND market_board = 'Regular' GROUP BY trade_date) b
            JOIN public."Price_Stock_Indonesia_IDX" p ON p.ticker = '{t}' AND p.timeframe = 'Daily' AND p.is_final AND p.date = b.d
            ORDER BY 1""")
        print(t, len(got['series'][t]), flush=True)
    json.dump(got, open(out, 'w'))


def compare(rev, through, files):
    import publisher as new
    src = subprocess.run(['git', '-C', str(ROOT), 'show', f'{rev}:apps/terminal-publisher/publisher.py'], capture_output=True,
                         text=True, check=True).stdout
    spec = importlib.util.spec_from_loader('publisher_before', loader=None)
    old = importlib.util.module_from_spec(spec)
    exec(compile(src, 'publisher_before.py', 'exec'), old.__dict__)
    days = {}
    for f in files:
        for t, ss in json.load(open(f))['series'].items():
            for d, v, h, l, c in (r[:5] for r in ss):
                days.setdefault(t, {})[d] = (d, v, h, l, c)
    tickers = sorted(days)
    acts = rows(f"""SELECT ticker, coalesce(ex_date, annotation_date)::text, event_type, ratio_old::float8, ratio_new::float8,
        amount_per_share::float8, ex_date IS NULL FROM public.idx_event_annotation WHERE ticker IN ({','.join(repr(t) for t in tickers)})
        AND event_family = 'CORPORATE_ACTION' AND event_type IN {TYPES!r} ORDER BY ticker, coalesce(ex_date, annotation_date), event_key""")
    by = {}
    for t, *a in acts:
        by.setdefault(t, []).append(tuple(a))
    changed = []
    for t in tickers:
        d = [days[t][k] for k in sorted(days[t])]
        before = [r[:10] for r in old.broker_basis(by.get(t, []), d, through)]
        after = new.broker_basis(by.get(t, []), d, through)
        if [r[:10] for r in after] != before:
            changed.append(t)
            print(t, 'BEFORE', json.dumps(before))
            print(t, 'AFTER ', json.dumps(after))
    print(f'tickers {len(tickers)}, actions {len(acts)}, changed {changed}')


PERIODS = {'YTD': None, '6M': 126, '3M': 63, '1M': 21, '20D': 20}


def pnl(ticker, step, factor, as_of):
    starts = {k: v for k, v in rows(f"""SELECT period_key, period_start::text FROM public."Feature_09_Broker_Position"
        WHERE as_of = DATE '{as_of}' AND ticker = '{ticker}' GROUP BY 1, 2""")}

    def walk(start, f):
        return {(b, i): (inv, avg) for b, i, inv, avg in rows(f"""
WITH ses AS (SELECT x.d FROM unnest(public.feature_09_sessions(DATE '{start}', DATE '{as_of}')) AS x(d)),
cl AS (SELECT p.date, p.close::double precision AS close, lag(p.close::double precision) OVER (ORDER BY p.date) AS prev
       FROM public."Price_Stock_Indonesia_IDX" p WHERE p.ticker = '{ticker}' AND p.timeframe = 'Daily' AND p.is_final
         AND p.date BETWEEN DATE '{start}' - 20 AND DATE '{as_of}'),
f AS (SELECT b.broker::text AS broker, CASE b.investor_type WHEN 'Domestic' THEN 'D' ELSE 'F' END AS it, b.trade_date AS d,
             CASE WHEN b.trade_date < DATE '{step}' THEN {f}::double precision ELSE 1 END AS fx,
             b.buy_lots, b.sell_lots, b.buy_value, b.sell_value, coalesce(c.close >= c.prev, true) AS up
      FROM public."Feature_05_Foreign_Domestic_Broker_Detail" b JOIN ses ON ses.d = b.trade_date LEFT JOIN cl c ON c.date = b.trade_date
      WHERE (b.ticker, b.trade_date) BETWEEN ('{ticker}', DATE '{start}') AND ('{ticker}', DATE '{as_of}') AND b.ticker = '{ticker}'
        AND b.market_board = 'Regular' AND b.buy_lots <> b.sell_lots),
w AS (SELECT broker, it, public.feature_09_walk((buy_lots - sell_lots)::double precision * fx,
             CASE WHEN buy_lots > sell_lots THEN buy_value::double precision / (buy_lots::double precision * 100)
                  ELSE sell_value::double precision / (sell_lots::double precision * 100) END / fx, up ORDER BY d) AS s
      FROM f GROUP BY broker, it)
SELECT broker, it, s[1], s[2] FROM w WHERE s[3] > 0 OR s[5] > 0""")}

    last = rows(f"""SELECT close::float8 FROM public."Price_Stock_Indonesia_IDX" WHERE ticker = '{ticker}' AND timeframe = 'Daily'
        AND is_final AND date <= DATE '{as_of}' ORDER BY date DESC LIMIT 1""")[0][0]
    out = {'ticker': ticker, 'step': step, 'factor': factor, 'as_of': as_of, 'last_close': last, 'periods': {}}
    for key in PERIODS:
        start = starts.get(key)
        if not start:
            continue
        stored = rows(f"""SELECT broker, investor_type, inv_lots, avg_cost FROM public."Feature_09_Broker_Position"
            WHERE as_of = DATE '{as_of}' AND period_key = '{key}' AND ticker = '{ticker}'""")
        b, a = walk(start, 1), walk(start, factor)
        same = len(stored) == len(b) and all(abs(b[(x, i)][0] - inv) < 1e-6 for x, i, inv, _ in stored)
        held = lambda w: sum(v[0] for v in w.values() if v[0] > 0)                                         # noqa: E731
        cost = lambda w: sum(v[0] * v[1] for v in w.values() if v[0] > 0) / held(w) if held(w) else None  # noqa: E731
        uw = lambda v: v[0] > 0 and last < v[1]                                                              # noqa: E731
        out['periods'][key] = {'start': start, 'replica_equals_stored': same, 'sides': len(a),
                               'sides_changed': sum(1 for k in a if abs(a[k][0] - b[k][0]) > 0.5 or abs((a[k][1] or 0) - (b[k][1] or 0)) > 0.05),
                               'held_lots': [round(held(b)), round(held(a))], 'avg_cost': [cost(b) and round(cost(b), 2), cost(a) and round(cost(a), 2)],
                               'status_flips': sorted(f'{x}-{i}' for (x, i) in a if uw(a[(x, i)]) != uw(b[(x, i)]))}
    print(json.dumps(out, indent=1))


if __name__ == '__main__':
    cmd, *args = sys.argv[1:]
    {'series': lambda: series(*args), 'compare': lambda: compare(args[0], args[1], args[2:]),
     'pnl': lambda: pnl(args[0], args[1], float(args[2]), args[3])}[cmd]()
