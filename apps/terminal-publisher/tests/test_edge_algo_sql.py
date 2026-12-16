"""FUTURE_PLAN EDGE-ALGO-FLOW (UD274 A, UD285): the member pick, the gates, the adjusted return and the marks of migration
20261215_100_edge_algo.sql, run on a throwaway Postgres (PUBLISHER_TEST_POSTGRES_URL; skipped without it, CI sets it). The
tables and functions are loaded from the text between the migration's TABLES-BEGIN/END and FUNCTIONS-BEGIN/END markers,
the corporate-action functions from their own migrations, so the test runs the migrations' own code.

The market is made up (a seeded random walk on the IDX price grid and members whose net value is a set multiple of the
day's return plus noise): no market data. What is checked: who is chosen (followers move with the price, absorbers against
it), the gates (120 sessions, 3 members), the adjusted return (a cash dividend, an uncertain basis, a limit-like day), the
point-in-time rule (a rebuild on data cut at session t writes the same rows up to t), the daily path against the full
build, a correction from a date, the A3 gap and the A5 style switch, and the refusals."""
import datetime as dt
import math
import os
import random
import re
import uuid
from pathlib import Path

import pytest

psycopg = pytest.importorskip('psycopg')
URL = os.environ.get('PUBLISHER_TEST_POSTGRES_URL')
pytestmark = pytest.mark.skipif(not URL, reason='PUBLISHER_TEST_POSTGRES_URL is not set (a throwaway Postgres)')
MIGRATIONS = Path(__file__).resolve().parents[3] / 'database/migrations'
EDGE = MIGRATIONS / '20261215_100_edge_algo.sql'
CORP = ('20261130_002_corporate_action_payout.sql', '20261130_003_corporate_action_dates_and_statuses.sql')


def between(text, mark):
    return text.split(f'-- {mark}-BEGIN', 1)[1].split(f'-- {mark}-END', 1)[0].split('\n', 1)[1]


def universe_sql():
    text = (MIGRATIONS / '20261206_001_feature_09_broker_position.sql').read_text()
    return re.search(r'CREATE FUNCTION public\.feature_09_universe\(\).*?\$function\$;', text, re.S).group(0)


def tick(p):
    return 1 if p < 200 else 2 if p < 500 else 5 if p < 2000 else 10 if p < 5000 else 25


def days(n, start=dt.date(2023, 1, 2)):
    out, d = [], start
    while len(out) < n:
        if d.weekday() < 5:
            out.append(d)
        d += dt.timedelta(days=1)
    return out


N = 330
D = days(N)
BROKERS = [f'B{k:02d}' for k in range(30)]


def market(seed, n=N, falls=None):
    """closes on the grid (a walk from 1,000), the day's return and traded value; `falls` {index: return} sets a day's
    return (the random draws stay aligned, so the other days are the same market)"""
    rng, closes, rets, tvs = random.Random(seed), [], [], []
    p = 1000.0
    for i in range(n):
        g = rng.gauss(0, 0.02)
        r = (falls or {}).get(i, g)
        q = max(60.0, round(p * (1 + r) / tick(p)) * tick(p))
        rets.append(q / p - 1 if i else 0.0)
        closes.append(q)
        tvs.append(rng.uniform(8e9, 1.2e10))
        p = q
    return closes, rets, tvs


def members(seed, rets, tvs, betas, noise=0.004):
    """[(day index, broker, investor type, buy value, sell value)]: member j's net = betas[j] x return x traded value plus
    noise, on a base turnover so every member trades every day"""
    rng, rows = random.Random(seed), []
    for i, (r, tv) in enumerate(zip(rets, tvs)):
        for j, (b, inv, beta) in enumerate(betas):
            net = (beta * r + rng.gauss(0, noise)) * tv
            base = tv * (0.012 + 0.0004 * (j % 7))
            rows.append((i, b, inv, base + max(net, 0.0), base + max(-net, 0.0)))
    return rows


def put(conn, ticker, closes, rows, dates=D, highs=None, lows=None):
    with conn.cursor() as cur:
        cur.executemany('INSERT INTO public."Price_Stock_Indonesia_IDX" (ticker, date, open, high, low, close) '
                        'VALUES (%s, %s, %s, %s, %s, %s)',
                        [(ticker, dates[i], c, (highs or {}).get(i, c * 1.01), (lows or {}).get(i, c * 0.99), c)
                         for i, c in enumerate(closes)])
        cur.executemany('INSERT INTO public."Feature_05_Foreign_Domestic_Broker_Detail" (trade_date, ticker, broker, '
                        'market_board, investor_type, buy_value, sell_value) VALUES (%s, %s, %s, %s, %s, %s, %s)',
                        [(dates[i], ticker, b, 'Regular', inv, round(bv, 2), round(sv, 2)) for i, b, inv, bv, sv in rows])
        # a Nego row never counts
        cur.execute('INSERT INTO public."Feature_05_Foreign_Domestic_Broker_Detail" VALUES (%s, %s, %s, %s, %s, %s, %s)',
                    (dates[5], ticker, 'B00', 'Nego', 'Foreign', 9e12, 0))
        cur.execute('INSERT INTO public."IDX_Stock_Universe" ("Ticker", "Security Type") VALUES (%s, %s) ON CONFLICT DO NOTHING',
                    (ticker, 'stock'))


def put_event(conn, key, ticker, typ, ex, amount=None, old=None, new=None, currency='IDR'):
    conn.execute('INSERT INTO public.idx_event_annotation (event_key, event_family, event_type, ticker, cum_date, ex_date, '
                 'amount_per_share, currency, ratio_old, ratio_new) VALUES (%s, %s, %s, %s, %s, %s, %s, %s, %s, %s)',
                 (key, 'CORPORATE_ACTION', typ, ticker, ex - dt.timedelta(days=1), ex, amount, currency, old, new))


# 10 followers (net with the price), 8 absorbers (against it), 12 that only trade noise; both investor types
BETAS = ([(BROKERS[k], 'Foreign', 0.6 + 0.05 * k) for k in range(10)]
         + [(BROKERS[10 + k], 'Domestic', -0.5 - 0.05 * k) for k in range(8)]
         + [(BROKERS[18 + k], 'Domestic' if k % 2 else 'Foreign', 0.0) for k in range(12)])


@pytest.fixture(scope='module')
def db():
    name = 'edge_' + uuid.uuid4().hex[:10]
    with psycopg.connect(URL, autocommit=True) as admin:
        admin.execute(f'CREATE DATABASE {name}')
    url = re.sub(r'/[^/?]*(\?|$)', f'/{name}\\1', URL, count=1) if re.search(r'//[^/]*/', URL) else URL + '/' + name
    conn = psycopg.connect(url, autocommit=True)
    conn.execute("""CREATE TABLE public.idx_event_annotation (event_key text PRIMARY KEY, event_family text, event_type text,
                    ticker text, cum_date date, ex_date date, end_date date, amount_per_share numeric, currency text,
                    ratio_old numeric, ratio_new numeric)""")
    conn.execute("""CREATE TABLE public."Price_Stock_Indonesia_IDX" (ticker text, date date, timeframe text DEFAULT 'Daily',
                    is_final boolean DEFAULT true, open numeric, high numeric, low numeric, close numeric, PRIMARY KEY (ticker, date))""")
    conn.execute("""CREATE TABLE public."Feature_05_Foreign_Domestic_Broker_Detail" (trade_date date, ticker text, broker text,
                    market_board text, investor_type text, buy_value numeric, sell_value numeric,
                    PRIMARY KEY (ticker, trade_date, broker, investor_type, market_board))""")
    conn.execute('CREATE TABLE public."IDX_Stock_Universe" ("Ticker" text PRIMARY KEY, "Security Type" text)')
    conn.execute('\n'.join(between((MIGRATIONS / m).read_text(), 'FUNCTIONS') for m in CORP))
    conn.execute(universe_sql())
    text = EDGE.read_text()
    conn.execute(between(text, 'TABLES'))
    conn.execute(between(text, 'FUNCTIONS'))
    yield conn
    conn.close()
    with psycopg.connect(URL, autocommit=True) as admin:
        admin.execute(f'DROP DATABASE {name} WITH (FORCE)')


def refresh(conn, through, mode='daily', recompute=None, tickers=None):
    import json
    with conn.transaction():
        return conn.execute('SELECT ticker, changed_from, sessions, picks, last_status FROM public.refresh_edge_algo(%s, %s, %s::jsonb, %s)',
                            (through, mode, json.dumps(recompute) if recompute else None, tickers)).fetchall()


def day_rows(conn, ticker, upto=None):
    return conn.execute('SELECT trade_date, ret, ret_note, traded_value, pick_from, followers_value, absorbers_value, '
                        'expected_value, resid, gap_z, gap_mark, price_z20, switch_share, switch_mark, switch_members '
                        'FROM public.edge_algo_day WHERE ticker = %s AND (%s::date IS NULL OR trade_date <= %s) ORDER BY trade_date',
                        (ticker, upto, upto)).fetchall()


def picks(conn, ticker, upto=None):
    return conn.execute('SELECT valid_from, window_from, window_to, sessions, pool, followers, absorbers, candidates, status, '
                        'fit_a, fit_b, fit_sd, fit_n FROM public.edge_algo_pick WHERE ticker = %s AND (%s::date IS NULL OR valid_from <= %s) '
                        'ORDER BY valid_from', (ticker, upto, upto)).fetchall()


def member_rows(conn, ticker, upto=None):
    return conn.execute('SELECT valid_from, role, broker, investor_type, rank, corr, gross_share FROM public.edge_algo_member '
                        'WHERE ticker = %s AND (%s::date IS NULL OR valid_from <= %s) ORDER BY 1, 2, 5',
                        (ticker, upto, upto)).fetchall()


def same(a, b, tol=1e-9):
    """two row lists equal, floats within tol (a different number of rows is a failure)"""
    assert len(a) == len(b), (len(a), len(b))
    for x, y in zip(a, b):
        for u, v in zip(x, y):
            if isinstance(u, float) and isinstance(v, float):
                assert math.isclose(u, v, rel_tol=tol, abs_tol=tol), (x, y)
            else:
                assert u == v, (x, y)


# FALL: February 2024 (sessions 284-303, after the pick of 1 February) falls 1.3-3.7 % a day, and every follower keeps
# buying through it, more on the larger falls (A3: more than the fall explains; A5: their Corr. turns negative)
FALL = range(284, 304)


@pytest.fixture(scope='module')
def world(db):
    assert D[283] == dt.date(2024, 2, 1) and D[304] == dt.date(2024, 3, 1)
    closes, rets, tvs = market(1)
    rows = members(2, rets, tvs, BETAS)
    put(db, 'FOLO', closes, rows)
    # the same market, data cut at three sessions (the look-ahead test) and a copy the daily path builds
    for cut in (180, 251, 300):
        put(db, f'CU{cut // 10:02d}', closes[:cut + 1], [r for r in rows if r[0] <= cut])
    put(db, 'DAYS', closes[:200], [r for r in rows if r[0] < 200])
    put(db, 'LATE', closes, rows)
    # two members only, both following the price: never 3 followers
    c2, r2, t2 = market(3)
    put(db, 'NOIS', c2, members(4, r2, t2, [('B00', 'Foreign', 0.8), ('B01', 'Domestic', 0.8)]))
    # a new listing: 100 sessions
    put(db, 'NEWL', closes[:100], [r for r in rows if r[0] < 100], dates=D[-100:])
    # a split without its ratio on day 120 (an uncertain basis), a cash dividend of Rp 200 on day 150 (the stored close
    # falls by it, FUTURE_PLAN's ADRO case), a limit-like rise on day 260 (closing at its high)
    c3 = list(closes)
    for i in range(150, N):
        c3[i] = max(60.0, round((closes[i] - 200) / tick(closes[i])) * tick(closes[i]))
    c3[260] = round(c3[259] * 1.2 / tick(c3[259])) * tick(c3[259])
    put(db, 'DIVI', c3, rows, highs={260: c3[260]})
    put_event(db, 'SP-1', 'DIVI', 'STOCK_SPLIT', D[120])
    put_event(db, 'DV-1', 'DIVI', 'DIVIDEND', D[150], amount=200)
    c4, r4, t4 = market(1, falls={i: -0.025 + 0.012 * math.sin(i) for i in FALL})
    rows4 = [(i, b, inv, bv + (t4[i] * (0.04 + 1.5 * (-r4[i] - 0.025)) if i in FALL and dict((x, z) for x, _, z in BETAS)[b] > 0 else 0), sv)
             for i, b, inv, bv, sv in members(2, r4, t4, BETAS)]
    put(db, 'FALL', c4, rows4)
    out = refresh(db, D[-1], 'full')
    return {'built': {r[0]: r for r in out}, 'closes': closes, 'rows': rows, 'c3': c3}


def test_followers_move_with_the_price_and_absorbers_against_it(db, world):
    ps = picks(db, 'FOLO')
    # a pick on the first session of each month, from the 250 sessions before it; under 120: short_history
    assert [p[0] for p in ps] == sorted({d for i, d in enumerate(D) if i == 0 or d.month != D[i - 1].month})
    for p in ps:
        assert (p[8] == 'short_history') == (p[3] < 120)
        assert p[3] == min(250, D.index(p[0])) and (p[3] == 0 or p[2] == D[D.index(p[0]) - 1])
    ok = [p for p in ps if p[8] == 'ok']
    assert len(ok) >= 4
    last = ok[-1][0]
    m = [r for r in member_rows(db, 'FOLO') if r[0] == last]
    fol = {(r[2], r[3]) for r in m if r[1] == 'F' and r[4] <= 10}
    ab = {(r[2], r[3]) for r in m if r[1] == 'A' and r[4] <= 8}
    assert fol == {(b, i) for b, i, beta in BETAS if beta > 0}
    assert ab == {(b, i) for b, i, beta in BETAS if beta < 0}
    # a noise member may join on a chance Corr. of 0.10, never above the real ones
    assert len([r for r in m if r[1] == 'F']) <= 15 and all(r[5] < 0.5 for r in m if r[1] == 'F' and r[4] > 10)
    # a member under |Corr.| 0.10 is one the previous pick held (it stays down to 0.05 within rank 22)
    prev = {(r[1], r[2], r[3]) for r in member_rows(db, 'FOLO') if r[0] == ok[-2][0]}
    assert all((r[1], r[2], r[3]) in prev for r in m if r[1] in 'FA' and abs(r[5]) < 0.10)
    assert all(r[5] >= 0.05 for r in m if r[1] == 'F') and all(r[5] <= -0.05 for r in m if r[1] == 'A')
    ranks = [r[4] for r in m if r[1] == 'F']
    assert ranks == list(range(1, len(ranks) + 1))
    # the fit: the followers' summed flow rises with the return (b > 0), its residual SD is positive
    assert ok[-1][10] > 0 and ok[-1][11] > 0 and ok[-1][12] > 100
    # the lines: the followers' net value is the sum of their rows on the session; none before the first ok pick
    rows = day_rows(db, 'FOLO')
    first_ok = ok[0][0]
    assert all(r[5] is None for r in rows if r[0] < first_ok)
    d = rows[-1][0]
    want = db.execute('SELECT sum(buy_value - sell_value)::float8 FROM public."Feature_05_Foreign_Domestic_Broker_Detail" '
                      "WHERE ticker = 'FOLO' AND trade_date = %s AND market_board = 'Regular' AND (broker, investor_type) IN "
                      "(SELECT broker, investor_type FROM public.edge_algo_member WHERE ticker = 'FOLO' AND valid_from = %s AND role = 'F')",
                      (d, rows[-1][4])).fetchone()[0]
    assert rows[-1][5] == pytest.approx(want, rel=1e-12)
    # the traded value is the Regular buy value (the Nego row of day 5 does not count)
    tv5 = db.execute('SELECT sum(buy_value)::float8 FROM public."Feature_05_Foreign_Domestic_Broker_Detail" '
                     "WHERE ticker = 'FOLO' AND trade_date = %s AND market_board = 'Regular'", (D[5],)).fetchone()[0]
    assert rows[5][3] == pytest.approx(tv5, rel=1e-12)
    # the expected value is (a + b x return) x traded value of the pick in force
    p = next(x for x in ok if x[0] == rows[-1][4])
    assert rows[-1][7] == pytest.approx((p[9] + p[10] * rows[-1][1]) * rows[-1][3], rel=1e-9)


def test_gates_short_history_and_few_members(db, world):
    assert {p[8] for p in picks(db, 'NEWL')} == {'short_history'}
    assert all(r[5] is None and r[7] is None for r in day_rows(db, 'NEWL'))
    assert world['built']['NEWL'][4] == 'short_history'
    nois = picks(db, 'NOIS')
    assert {p[8] for p in nois if p[3] >= 120} == {'few_members'}
    assert all(p[5] == 2 for p in nois if p[3] >= 120) and all(r[5] is None for r in day_rows(db, 'NOIS'))
    assert world['built']['NOIS'][4] == 'few_members'


def test_the_return_is_adjusted_for_a_dividend_and_marks_an_uncertain_basis(db, world):
    rows = {r[0]: r for r in day_rows(db, 'DIVI')}
    c3 = world['c3']
    # day 150: the stored close fell by the dividend; the return adds it back (about the market's own return)
    r150 = rows[D[150]]
    assert r150[2] is None and r150[1] == pytest.approx((c3[150] + 200) / c3[149] - 1, rel=1e-9)
    assert abs(r150[1]) < abs(c3[150] / c3[149] - 1)
    # day 120: a split without its ratio: the basis is uncertain, no return
    assert rows[D[120]][1] is None and rows[D[120]][2] == 'basis'
    # day 260: a rise of 20 % closing at its high: kept in the price moves, left out of Corr. and fits
    assert rows[D[260]][2] == 'limit' and rows[D[260]][1] == pytest.approx(0.2, abs=0.01) and rows[D[260]][8] is None
    # the first session has no earlier close
    assert rows[D[0]][2] == 'none' and rows[D[0]][1] is None


def test_a_value_of_session_t_reads_data_up_to_t_only(db, world):
    """the look-ahead gate's way: the stock rebuilt on its data cut at t writes the same picks, members and session rows
    up to t as the build on the whole data"""
    for cut in (180, 251, 300):
        t = f'CU{cut // 10:02d}'
        same(day_rows(db, t), day_rows(db, 'FOLO', D[cut]))
        same(picks(db, t), picks(db, 'FOLO', D[cut]))
        same(member_rows(db, t), member_rows(db, 'FOLO', D[cut]))


def test_the_daily_path_writes_what_the_full_build_writes(db, world):
    """DAYS was built on 200 sessions; its later sessions arrive a few at a time (a month start among them) and the daily
    refresh adds them: the result equals FOLO's full build"""
    rows, closes = world['rows'], world['closes']
    for lo, hi in ((200, 201), (201, 215), (215, 260), (260, N)):
        with db.cursor() as cur:
            cur.executemany('INSERT INTO public."Price_Stock_Indonesia_IDX" (ticker, date, open, high, low, close) '
                            'VALUES (%s, %s, %s, %s, %s, %s)',
                            [('DAYS', D[i], closes[i], closes[i] * 1.01, closes[i] * 0.99, closes[i]) for i in range(lo, hi)])
            cur.executemany('INSERT INTO public."Feature_05_Foreign_Domestic_Broker_Detail" VALUES (%s, %s, %s, %s, %s, %s, %s)',
                            [(D[i], 'DAYS', b, 'Regular', inv, round(bv, 2), round(sv, 2)) for i, b, inv, bv, sv in rows if lo <= i < hi])
        got = refresh(db, D[hi - 1])
        assert [(r[0], r[1]) for r in got] == [('DAYS', D[lo])]
    same(day_rows(db, 'DAYS'), day_rows(db, 'FOLO'))
    same(picks(db, 'DAYS'), picks(db, 'FOLO'))
    same(member_rows(db, 'DAYS'), member_rows(db, 'FOLO'))
    # nothing new: nothing to do
    assert refresh(db, D[-1]) == []


def test_a_correction_rewrites_the_stock_from_its_date(db, world):
    d = D[240]
    db.execute('UPDATE public."Feature_05_Foreign_Domestic_Broker_Detail" SET buy_value = buy_value * 3 '
               "WHERE ticker = 'DAYS' AND trade_date = %s AND broker = 'B03'", (d,))
    got = refresh(db, D[-1], recompute={'DAYS': d.isoformat()})
    assert [(r[0], r[1]) for r in got] == [('DAYS', d)]
    after = day_rows(db, 'DAYS')
    db.execute("SELECT * FROM public.refresh_edge_algo(%s, 'full', NULL, ARRAY['DAYS'])", (D[-1],))
    same(after, day_rows(db, 'DAYS'))
    # the rows before the corrected date did not change
    same(day_rows(db, 'DAYS', D[239]), day_rows(db, 'FOLO', D[239]))


def test_a_dividend_recorded_after_its_ex_date_rewrites_the_stock_from_that_session(db, world):
    """the daily refresh compares each stored return's corporate-action adjustment with the basis of the day"""
    assert refresh(db, D[-1]) == []
    put_event(db, 'LT-1', 'LATE', 'DIVIDEND', D[200], amount=30)
    got = refresh(db, D[-1])
    assert [(r[0], r[1]) for r in got] == [('LATE', D[200])]
    rows = {r[0]: r for r in day_rows(db, 'LATE')}
    c = world['closes']
    assert rows[D[200]][1] == pytest.approx((c[200] + 30) / c[199] - 1, rel=1e-9)
    assert db.execute("SELECT ret_basis FROM public.edge_algo_day WHERE ticker = 'LATE' AND trade_date = %s", (D[200],)).fetchone()[0] == 'm1.000000000 a30.000000'
    same(day_rows(db, 'LATE', D[199]), day_rows(db, 'FOLO', D[199]))
    assert refresh(db, D[-1]) == []                # the adjustment now matches: nothing to do


def test_a3_gap_and_a5_style_switch_mark_the_fall(db, world):
    rows = {r[0]: r for r in day_rows(db, 'FALL')}
    marked = [d for d, r in rows.items() if r[10]]
    assert marked and all(D[FALL[0]] <= d <= D[FALL[-1] + 10] for d in marked), marked
    sw = [d for d, r in rows.items() if r[13]]
    assert sw and all(D[FALL[0] + 9] <= d <= D[FALL[-1] + 12] for d in sw), sw
    r = rows[sw[0]]
    assert r[11] <= -1 and r[12] >= 0.02
    assert any(m[0] == 'B00' and m[1] == 'Foreign' and m[2] >= 0.15 and m[3] <= -0.10 for m in r[14])
    # FOLO (the same market without the fall and the switch) has neither mark
    assert not any(r[10] or r[13] for r in day_rows(db, 'FOLO'))


def test_refusals_name_the_rule(db, world):
    with pytest.raises(psycopg.errors.RaiseException, match='mode must be daily'):
        db.execute("SELECT * FROM public.refresh_edge_algo(%s, 'weekly')", (D[-1],))
    with pytest.raises(psycopg.errors.RaiseException, match='right: {"BBCA": "2026-01-02"}'):
        db.execute("SELECT * FROM public.refresh_edge_algo(%s, 'daily', '{\"bbca\": 20260102}'::jsonb)", (D[-1],))
    with pytest.raises(psycopg.errors.RaiseException, match='not a broker date'):
        db.execute("SELECT * FROM public.refresh_edge_algo(%s)", (D[-1] + dt.timedelta(days=1),))


def test_daily_does_nothing_before_the_first_full_build(db):
    name = 'edge_' + uuid.uuid4().hex[:10]
    with psycopg.connect(URL, autocommit=True) as admin:
        admin.execute(f'CREATE DATABASE {name}')
    url = re.sub(r'/[^/?]*(\?|$)', f'/{name}\\1', URL, count=1) if re.search(r'//[^/]*/', URL) else URL + '/' + name
    try:
        with psycopg.connect(url, autocommit=True) as c:
            for stmt in ("""CREATE TABLE public.idx_event_annotation (event_key text PRIMARY KEY, event_family text, event_type text,
                            ticker text, cum_date date, ex_date date, end_date date, amount_per_share numeric, currency text,
                            ratio_old numeric, ratio_new numeric)""",
                         """CREATE TABLE public."Price_Stock_Indonesia_IDX" (ticker text, date date, timeframe text DEFAULT 'Daily',
                            is_final boolean DEFAULT true, open numeric, high numeric, low numeric, close numeric, PRIMARY KEY (ticker, date))""",
                         """CREATE TABLE public."Feature_05_Foreign_Domestic_Broker_Detail" (trade_date date, ticker text, broker text,
                            market_board text, investor_type text, buy_value numeric, sell_value numeric,
                            PRIMARY KEY (ticker, trade_date, broker, investor_type, market_board))""",
                         'CREATE TABLE public."IDX_Stock_Universe" ("Ticker" text PRIMARY KEY, "Security Type" text)'):
                c.execute(stmt)
            c.execute('\n'.join(between((MIGRATIONS / m).read_text(), 'FUNCTIONS') for m in CORP))
            c.execute(universe_sql())
            c.execute(between(EDGE.read_text(), 'TABLES'))
            c.execute(between(EDGE.read_text(), 'FUNCTIONS'))
            closes, rets, tvs = market(9, n=40)
            put(c, 'ONEX', closes, members(9, rets, tvs, BETAS[:5]))
            assert refresh(c, D[39]) == []
            assert [r[0] for r in refresh(c, D[39], 'full')] == ['ONEX']
            # after it, the daily path builds a new listing (broker rows within 400 days) from its first session and
            # answers an older stock without rows as not built (its full build is a job of its own)
            put(c, 'NEWX', closes[:20], [r for r in members(9, rets, tvs, BETAS[:5]) if r[0] < 20], dates=D[20:40])
            old = days(40, dt.date(2021, 1, 4))
            put(c, 'OLDX', closes, members(9, rets, tvs, BETAS[:5]), dates=old[:20] + D[20:40])
            got = {r[0]: r for r in refresh(c, D[39])}
            assert set(got) == {'NEWX', 'OLDX'}
            assert got['NEWX'][1] == D[20] and got['NEWX'][2] == 20 and got['OLDX'][4] == 'not_built' and got['OLDX'][2] == 0
    finally:
        with psycopg.connect(URL, autocommit=True) as admin:
            admin.execute(f'DROP DATABASE {name} WITH (FORCE)')
