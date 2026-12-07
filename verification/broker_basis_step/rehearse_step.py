"""Check C1207 (B01): local rehearsal of migration 20261207_021 (the catalog text of the broker step rows) on the Broker P&L rehearsal
database bp_rehearsal (verification/broker_pnl/db/rehearsal/rehearse.py --no-oracle built it: dev's catalog DDL and
triggers, migration 20261206_001 applied, synthetic data). Then the step row through refresh_feature_09 and
feature_09_positions: a terms row keyed on a session that is no ex date scales the lots before it only.

  python verification/broker_basis_step/rehearse_step.py postgresql://postgres@127.0.0.1:<port>/bp_rehearsal"""
import hashlib
import json
import sys
from pathlib import Path

import psycopg

ROOT = Path(__file__).resolve().parents[2]
MIG = ROOT / 'database/migrations/20261207_021_feature_09_broker_basis_step.sql'
url = sys.argv[1]
ok = True


def check(name, cond, detail=''):
    global ok
    ok &= bool(cond)
    print(('CHECK PASS ' if cond else 'CHECK FAIL ') + name + (f': {detail}' if detail else ''), flush=True)


raw = MIG.read_bytes()
print('MIG', MIG.name, 'sha256=' + hashlib.sha256(raw).hexdigest())
with psycopg.connect(url, autocommit=True) as c:
    before = {r[0]: r[1] for r in c.execute("""SELECT column_name, definition FROM public."Column_Catalog"
        WHERE table_name = 'Feature_09_Broker_Basis' ORDER BY 1""")}
    c.execute(raw.decode())
    after = {r[0]: r[1] for r in c.execute("""SELECT column_name, definition FROM public."Column_Catalog"
        WHERE table_name = 'Feature_09_Broker_Basis' ORDER BY 1""")}
    check('applied: only ex_date and decided changed in Column_Catalog', [k for k in after if after[k] != before[k]] == ['decided', 'ex_date'],
          json.dumps({k: after[k] for k in ('ex_date', 'decided')}))
    fc = c.execute("""SELECT feature_column, version, is_active, definition, calculation, validation_evidence FROM public."Feature_Catalog"
        WHERE feature_table = 'Feature_09_Broker_Basis' AND feature_column IN ('ex_date', 'decided') ORDER BY 1""").fetchall()
    check('Feature_Catalog: the active v1 rows updated in place', all(r[1] == 'v1' and r[2] and 'step row' in r[3]
          and 'database/migrations/20261207_021_feature_09_broker_basis_step.sql' in r[5] for r in fc) and len(fc) == 2)
    tc = c.execute("""SELECT grain, definition, source_code_paths FROM public."Table_Catalog" WHERE table_name = 'Feature_09_Broker_Basis'""").fetchone()
    check('Table_Catalog grain and definition', 'broker step row' in tc[0] and 'broker step row' in tc[1], tc[0])
    check('table comment', 'broker step row' in c.execute("""SELECT obj_description('public."Feature_09_Broker_Basis"'::regclass)""").fetchone()[0])
    try:
        c.execute(raw.decode())
        check('a second application is refused', False)
    except psycopg.Error as e:
        c.execute('ROLLBACK') if c.info.transaction_status != psycopg.pq.TransactionStatus.IDLE else None
        check('a second application is refused', 'changed already' in str(e), str(e).splitlines()[0])

    # the step row through the refresh and the walk: ALFA's lots before a session S doubled by a terms row keyed on S
    ses = [r[0] for r in c.execute("""SELECT DISTINCT trade_date FROM public."Feature_05_Foreign_Domestic_Broker_Detail"
        WHERE ticker = 'ALFA' ORDER BY 1""")]
    as_of = c.execute("""SELECT max(trade_date) FROM public."Feature_05_Foreign_Domestic_Broker_Detail" """).fetchone()[0]
    start = c.execute("SELECT period_start FROM public.\"Feature_09_Broker_Position\" WHERE period_key = 'YTD' LIMIT 1").fetchone()
    S = [d for d in ses if d > (start[0] if start else ses[0])][len(ses) // 3]
    ex = [d for d in ses if d > S][10]
    dec = ex.fromordinal(ex.toordinal() + 21)
    basis = [{'ticker': 'ALFA', 'ex': S.isoformat(), 'type': 'STOCK_SPLIT', 'factor': 2.0, 'status': 'terms', 'decided': dec.isoformat()},
             {'ticker': 'ALFA', 'ex': ex.isoformat(), 'type': 'STOCK_SPLIT', 'factor': 1.0, 'status': 'same', 'decided': dec.isoformat()}]
    c.execute('SET statement_timeout = 0')
    c.execute('SELECT * FROM public.refresh_feature_09(%s, %s)', (as_of, json.dumps(basis)))
    stored = c.execute("""SELECT ex_date, event_type, factor, status, decided FROM public."Feature_09_Broker_Basis"
        WHERE ticker = 'ALFA' ORDER BY 1""").fetchall()
    check('refresh_feature_09 stores the step row and the action row', [(r[0], r[2], r[3], r[4]) for r in stored] ==
          [(S, 2.0, 'terms', dec), (ex, 1.0, 'same', dec)], str(stored))
    first = c.execute("SELECT period_start FROM public.\"Feature_09_Broker_Position\" WHERE period_key = 'YTD' LIMIT 1").fetchone()[0]
    got = {(r[0], r[1]): (r[2], r[3]) for r in c.execute("""SELECT broker, investor_type, inv_lots, avg_cost
        FROM public.feature_09_positions(%s, %s, ARRAY['ALFA'])""", (first, as_of))}
    want = {(r[0], r[1]): (r[2], r[3]) for r in c.execute("""
        WITH ses AS (SELECT x.d FROM unnest(public.feature_09_sessions(%(f)s, %(t)s)) AS x(d)),
        cl AS (SELECT p.date, p.close::double precision AS close, lag(p.close::double precision) OVER (ORDER BY p.date) AS prev
               FROM public."Price_Stock_Indonesia_IDX" p WHERE p.ticker = 'ALFA' AND p.timeframe = 'Daily' AND p.is_final AND p.date <= %(t)s),
        f AS (SELECT b.broker::text AS broker, CASE b.investor_type WHEN 'Domestic' THEN 'D' ELSE 'F' END AS it, b.trade_date AS d,
                     CASE WHEN b.trade_date < %(s)s THEN 2::double precision ELSE 1 END AS fx, b.buy_lots, b.sell_lots, b.buy_value,
                     b.sell_value, coalesce(c.close >= c.prev, true) AS up
              FROM public."Feature_05_Foreign_Domestic_Broker_Detail" b JOIN ses ON ses.d = b.trade_date LEFT JOIN cl c ON c.date = b.trade_date
              WHERE b.ticker = 'ALFA' AND b.market_board = 'Regular' AND b.buy_lots <> b.sell_lots)
        SELECT broker, it, (w.s)[1], (w.s)[2] FROM (SELECT broker, it, public.feature_09_walk((buy_lots - sell_lots)::double precision * fx,
               CASE WHEN buy_lots > sell_lots THEN buy_value::double precision / (buy_lots::double precision * 100)
                    ELSE sell_value::double precision / (sell_lots::double precision * 100) END / fx, up ORDER BY d) AS s
               FROM f GROUP BY broker, it) w WHERE (w.s)[3] > 0 OR (w.s)[5] > 0""", {'f': first, 't': as_of, 's': S})}
    check('feature_09_positions scales the lots before the step only', got.keys() == want.keys() and all(
        abs(got[k][0] - want[k][0]) < 1e-9 and abs((got[k][1] or 0) - (want[k][1] or 0)) < 1e-9 for k in got),
        f'{len(got)} sides of ALFA from {first} to {as_of}, step {S}, ex {ex}')
print('VERDICT', 'PASS' if ok else 'FAIL')
