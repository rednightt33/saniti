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
# ERRORS M822: the staged read of the full build replaces the two functions of 20261215_100; the tests run the newest
STAGED = MIGRATIONS / '20261216_100_edge_algo_staged_read.sql'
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


F05_DDL = """CREATE TABLE public."Feature_05_Foreign_Domestic_Broker_Detail" (trade_date date, ticker text, broker text,
             market_board text, investor_type text, buy_value numeric, sell_value numeric, buy_lots numeric NOT NULL DEFAULT 0,
             sell_lots numeric NOT NULL DEFAULT 0, PRIMARY KEY (ticker, trade_date, broker, investor_type, market_board))"""


def f05(cur, ticker, rows, closes, dates=D, scale=1.0):
    """the broker rows with their lots: each member trades at the session's close (times `scale`: broker prices on another
    basis than the closes), so a member's average buy price is the value-weighted close of its buying sessions"""
    cur.executemany('INSERT INTO public."Feature_05_Foreign_Domestic_Broker_Detail" (trade_date, ticker, broker, '
                    'market_board, investor_type, buy_value, sell_value, buy_lots, sell_lots) '
                    'VALUES (%s, %s, %s, %s, %s, %s, %s, %s, %s)',
                    [(dates[i], ticker, b, 'Regular', inv, round(bv, 2), round(sv, 2), round(bv / (closes[i] * scale * 100), 6),
                      round(sv / (closes[i] * scale * 100), 6)) for i, b, inv, bv, sv in rows])


def put(conn, ticker, closes, rows, dates=D, highs=None, lows=None, scale=1.0):
    with conn.cursor() as cur:
        cur.executemany('INSERT INTO public."Price_Stock_Indonesia_IDX" (ticker, date, open, high, low, close) '
                        'VALUES (%s, %s, %s, %s, %s, %s)',
                        [(ticker, dates[i], c, (highs or {}).get(i, c * 1.01), (lows or {}).get(i, c * 0.99), c)
                         for i, c in enumerate(closes)])
        f05(cur, ticker, rows, closes, dates, scale)
        # a Nego row never counts
        cur.execute('INSERT INTO public."Feature_05_Foreign_Domestic_Broker_Detail" (trade_date, ticker, broker, market_board, '
                    'investor_type, buy_value, sell_value) VALUES (%s, %s, %s, %s, %s, %s, %s)',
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
    conn.execute(F05_DDL)
    conn.execute('CREATE TABLE public."IDX_Stock_Universe" ("Ticker" text PRIMARY KEY, "Security Type" text)')
    conn.execute('\n'.join(between((MIGRATIONS / m).read_text(), 'FUNCTIONS') for m in CORP))
    conn.execute(universe_sql())
    text = EDGE.read_text()
    conn.execute(between(text, 'TABLES'))
    conn.execute(between(text, 'FUNCTIONS'))
    conn.execute(between(STAGED.read_text(), 'TABLES'))
    conn.execute(between(STAGED.read_text(), 'FUNCTIONS'))
    yield conn
    conn.close()
    with psycopg.connect(URL, autocommit=True) as admin:
        admin.execute(f'DROP DATABASE {name} WITH (FORCE)')


def refresh(conn, through, mode='daily', recompute=None, tickers=None):
    import json
    with conn.transaction():
        return conn.execute('SELECT ticker, changed_from, sessions, picks, last_status FROM public.refresh_edge_algo(%s, %s, %s::jsonb, %s)',
                            (through, mode, json.dumps(recompute) if recompute else None, tickers)).fetchall()


DAY_COLUMNS = ('trade_date, ret, ret_note, traded_value, pick_from, followers_value, absorbers_value, expected_value, resid, '
               'gap_z, gap_mark, price_z20, switch_share, switch_mark, switch_members, price_z10, break_pick, break_r20, '
               'break_r60, break_z, break_mark, under_share, under_cost, under_mark, under_members, valley_mark, valley_low1, '
               'valley_low2, valley_move, valley_net')


def day_rows(conn, ticker, upto=None):
    return conn.execute(f'SELECT {DAY_COLUMNS} '
                        'FROM public.edge_algo_day WHERE ticker = %s AND (%s::date IS NULL OR trade_date <= %s) ORDER BY trade_date',
                        (ticker, upto, upto)).fetchall()


def marks(conn, ticker):
    """{column: [dates]} of the sessions each mark is on"""
    out = {}
    for k in ('gap_mark', 'switch_mark', 'break_mark', 'under_mark', 'valley_mark'):
        out[k] = [r[0] for r in conn.execute(f'SELECT trade_date FROM public.edge_algo_day WHERE ticker = %s AND {k} ORDER BY 1',
                                             (ticker,)).fetchall()]
    return out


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
DIV_EX = 289
# A7's path: returns set on sessions 245-289 (a low on 249, the next lower low on 279)
VALLEY = {**{i: -0.02 for i in range(245, 250)}, **{i: 0.015 for i in range(250, 260)}, **{i: -0.012 for i in range(260, 280)},
          **{i: 0.02 for i in range(280, 290)}}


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
    # A4-A7's point-in-time copies of FALL: its data cut at three sessions, and a copy the daily path builds from session 270
    # (308: the session the valley after the fall is known on)
    for cut in (292, 300, 308, 312):
        put(db, f'FC{cut - 200:02d}', c4[:cut + 1], [r for r in rows4 if r[0] <= cut])
    put(db, 'FDAY', c4[:270], [r for r in rows4 if r[0] < 270])
    # A6: the same fall with a cash dividend of Rp 20 going ex on its sixth session (the stored closes from it fall by it),
    # and the same fall with the broker prices on another basis than the closes (twice: a split the lots do not carry)
    c5 = list(c4)
    for i in range(DIV_EX, N):
        c5[i] = max(60.0, round((c4[i] - 20) / tick(c4[i])) * tick(c4[i]))
    put(db, 'DVFL', c5, rows4)
    put_event(db, 'DV-2', 'DVFL', 'DIVIDEND', D[DIV_EX], amount=20)
    put(db, 'BASF', c4, rows4, scale=2.0)
    # A7: a low on session 249, a rise of ten sessions, a fall of twenty to a lower low on 279, a rise after it; the
    # followers buy through the fall (VALL) or only follow the price (VALN)
    cv, rv, tvv = market(5, falls=VALLEY)
    base = members(6, rv, tvv, BETAS)
    up = dict((b, beta) for b, _, beta in BETAS)
    vall = [(i, b, inv, bv + (tvv[i] * 0.03 if 260 <= i <= 279 and up[b] > 0 else 0), sv) for i, b, inv, bv, sv in base]
    put(db, 'VALL', cv, vall)
    put(db, 'VALN', cv, base)
    put(db, 'VC82', cv[:283], [r for r in vall if r[0] <= 282])
    out = refresh(db, D[-1], 'full')
    return {'built': {r[0]: r for r in out}, 'closes': closes, 'rows': rows, 'c3': c3, 'c4': c4, 'rows4': rows4, 'c5': c5}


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
    # a member under |Corr.| 0.10 is one the pick just before held (it stays down to 0.05 within rank 22), on every pick:
    # the predecessor is the pick before it whatever its status (check round agents_20261217-edgealgo-r1 B-04, KS-29)
    allm = member_rows(db, 'FOLO')
    kept = 0
    for k in range(1, len(ps)):
        prev = {(r[1], r[2], r[3]) for r in allm if r[0] == ps[k - 1][0]}
        now = [r for r in allm if r[0] == ps[k][0] and r[1] in 'FA']
        assert all((r[1], r[2], r[3]) in prev for r in now if abs(r[5]) < 0.10), ps[k][0]
        kept += sum(1 for r in now if abs(r[5]) < 0.10)
    assert kept > 0, 'no member was kept by the 0.05 rule: the test would hold nothing'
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
            f05(cur, 'DAYS', [r for r in rows if lo <= r[0] < hi], closes)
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
                         F05_DDL,
                         'CREATE TABLE public."IDX_Stock_Universe" ("Ticker" text PRIMARY KEY, "Security Type" text)'):
                c.execute(stmt)
            c.execute('\n'.join(between((MIGRATIONS / m).read_text(), 'FUNCTIONS') for m in CORP))
            c.execute(universe_sql())
            c.execute(between(EDGE.read_text(), 'TABLES'))
            c.execute(between(EDGE.read_text(), 'FUNCTIONS'))
            c.execute(between(STAGED.read_text(), 'TABLES'))
            c.execute(between(STAGED.read_text(), 'FUNCTIONS'))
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


def test_a4_a6_a7_mark_the_fall_and_not_the_plain_market(db, world):
    """A4: the followers chosen before both windows turn against the price in the fall; A6: the followers keep buying
    below their own average buy price; A7: the low after the fall is a lower low with the followers net buyers since the
    low before it. FOLO (the same market without the fall) has none of them."""
    rows = {r[0]: r for r in day_rows(db, 'FALL')}
    m = marks(db, 'FALL')
    window = lambda d, lo, hi: D[lo] <= d <= D[hi]
    # A4: on the fall's later sessions, a Fisher z of -2 or less, the short Corr. negative, the members those of the pick in
    # force 79 sessions before
    assert m['break_mark'] and all(window(d, FALL[0] + 10, FALL[-1] + 10) for d in m['break_mark']), m['break_mark']
    ps = [p[0] for p in picks(db, 'FALL')]
    for d in m['break_mark']:
        r = rows[d]
        assert r[19] <= -2 and r[17] < 0 and r[15] <= -1
        before = D[D.index(d) - 79]
        assert r[16] == max(p for p in ps if p <= before) < d
    # the correlations and z as the rule writes them, from the fixture (one session read back)
    d = m['break_mark'][0]
    t = D.index(d)
    y = db.execute('SELECT f.trade_date, sum(f.buy_value - f.sell_value)::float8 FROM public."Feature_05_Foreign_Domestic_Broker_Detail" AS f '
                   "WHERE f.ticker = 'FALL' AND f.market_board = 'Regular' AND f.trade_date BETWEEN %s AND %s AND (f.broker, f.investor_type) IN "
                   "(SELECT broker, investor_type FROM public.edge_algo_member WHERE ticker = 'FALL' AND valid_from = %s AND role = 'F') "
                   'GROUP BY 1 ORDER BY 1', (D[t - 79], d, rows[d][16])).fetchall()
    assert len(y) == 80
    g = [v / rows[k][3] for k, v in y]
    ret = [rows[k][1] for k, _ in y]

    def pearson(a, b):
        ma, mb = sum(a) / len(a), sum(b) / len(b)
        return sum((u - ma) * (v - mb) for u, v in zip(a, b)) / math.sqrt(sum((u - ma) ** 2 for u in a) * sum((v - mb) ** 2 for v in b))
    r20, r60 = pearson(g[60:], ret[60:]), pearson(g[:60], ret[:60])
    assert rows[d][17] == pytest.approx(r20, abs=1e-9) and rows[d][18] == pytest.approx(r60, abs=1e-9)
    clip = lambda x: max(-0.999, min(0.999, x))
    assert rows[d][19] == pytest.approx((math.atanh(clip(r20)) - math.atanh(clip(r60))) / math.sqrt(1 / 17 + 1 / 57), rel=1e-9)
    # A6: on the fall, every follower (they buy through it) is below its own cost; the combined cost is above the close
    assert m['under_mark'] and all(window(d, FALL[0] + 5, FALL[-1] + 5) for d in m['under_mark']), m['under_mark']
    followers = {(b, i) for b, i, beta in BETAS if beta > 0}
    c4 = world['c4']
    for d in m['under_mark']:
        r = rows[d]
        assert r[15] <= -1 and r[21] >= 0.22 and r[22] > c4[D.index(d)]
        listed = {(w[0], w[1]) for w in r[24]}
        assert len(followers & listed) >= 3, listed
        assert all(w[2] > c4[D.index(d)] and w[3] > 0 for w in r[24])
    # deep in the fall every follower is below its own cost
    assert followers <= {(w[0], w[1]) for w in rows[m['under_mark'][-1]][24]}
    # A7: one valley after the fall: its second low three sessions before the mark, lower than the first, the followers'
    # net between them the sum of their session values
    assert len(m['valley_mark']) >= 1 and all(window(d, FALL[-1], FALL[-1] + 20) for d in m['valley_mark']), m['valley_mark']
    for d in m['valley_mark']:
        r = rows[d]
        assert r[27] == D[D.index(d) - 3] and r[26] < r[27] and r[28] < -0.0295
        between = [x[5] for k, x in rows.items() if r[26] < k <= r[27]]
        assert None not in between and r[29] == pytest.approx(sum(between), rel=1e-9)
    assert marks(db, 'FOLO')['break_mark'] == marks(db, 'FOLO')['under_mark'] == marks(db, 'FOLO')['valley_mark'] == []


def test_a4_a6_a7_read_data_up_to_t_only_and_the_daily_path_agrees(db, world):
    """the look-ahead gate's way for the new lines: FALL rebuilt on its data cut at three sessions inside and after the fall
    writes the same rows up to the cut; the daily path, a few sessions at a time from session 270, writes the full build's"""
    for cut in (292, 300, 308, 312):
        same(day_rows(db, f'FC{cut - 200:02d}'), day_rows(db, 'FALL', D[cut]))
    assert any(r[20] for r in day_rows(db, 'FC100')) and any(r[23] for r in day_rows(db, 'FC100'))
    # the valley is marked on the last session of the cut data (its low is three sessions before it)
    assert day_rows(db, 'FC108')[-1][25] and any(r[25] for r in day_rows(db, 'FC112'))
    same(day_rows(db, 'VC82'), day_rows(db, 'VALL', D[282]))
    assert day_rows(db, 'VC82')[-1][25]
    c4, rows4 = world['c4'], world['rows4']
    for lo, hi in ((270, 271), (271, 290), (290, 300), (300, 301), (301, 310), (310, N)):
        with db.cursor() as cur:
            cur.executemany('INSERT INTO public."Price_Stock_Indonesia_IDX" (ticker, date, open, high, low, close) '
                            'VALUES (%s, %s, %s, %s, %s, %s)',
                            [('FDAY', D[i], c4[i], c4[i] * 1.01, c4[i] * 0.99, c4[i]) for i in range(lo, hi)])
            f05(cur, 'FDAY', [r for r in rows4 if lo <= r[0] < hi], c4)
        assert [(r[0], r[1]) for r in refresh(db, D[hi - 1], tickers=['FDAY'])] == [('FDAY', D[lo])]
    same(day_rows(db, 'FDAY'), day_rows(db, 'FALL'))


def test_a6_cost_takes_off_a_dividend_and_needs_one_basis(db, world):
    """a buy before a cash dividend's ex date costs its price less the dividend (the stored closes after it are lower by
    it); broker prices on another basis than the closes (BASF: twice) give no A6 mark, the other lines unchanged"""
    rows = {r[0]: r for r in day_rows(db, 'DVFL')}
    marked = [d for d, r in rows.items() if r[23] and D.index(d) - 59 < DIV_EX]
    assert marked
    d = marked[0]
    t = D.index(d)
    for b, inv, cost, share in rows[d][24][:3]:
        bv, bl, before = db.execute(
            'SELECT sum(buy_value)::float8, sum(buy_lots)::float8, coalesce(sum(buy_lots) FILTER (WHERE trade_date < %s), 0)::float8 '
            'FROM public."Feature_05_Foreign_Domestic_Broker_Detail" WHERE ticker = %s AND market_board = %s AND broker = %s '
            'AND investor_type = %s AND trade_date BETWEEN %s AND %s',
            (D[DIV_EX], 'DVFL', 'Regular', b, inv, D[t - 59], d)).fetchone()
        assert float(cost) == pytest.approx((bv - before * 100 * 20) / (bl * 100), abs=0.006)
        assert float(cost) < bv / (bl * 100)
    # the ex date's drop is no fall: the return adds the dividend back
    assert rows[D[DIV_EX]][1] == pytest.approx((world['c5'][DIV_EX] + 20) / world['c5'][DIV_EX - 1] - 1, rel=1e-9)
    # another basis: no A6, A4 and A7 as FALL
    assert marks(db, 'BASF')['under_mark'] == []
    assert marks(db, 'BASF')['break_mark'] == marks(db, 'FALL')['break_mark']
    assert marks(db, 'BASF')['valley_mark'] == marks(db, 'FALL')['valley_mark']


def test_a7_a_lower_low_with_the_followers_buying_between(db, world):
    """the chartist's valley: the low of session 279 is lower than the low of 249 (30 sessions before), and is known on
    session 282; with the followers buying between them (VALL) it is marked, with them only following the price (VALN) not"""
    m = marks(db, 'VALL')
    assert D[282] in m['valley_mark'], m['valley_mark']
    r = {x[0]: x for x in day_rows(db, 'VALL')}[D[282]]
    cv = market(5, falls=VALLEY)[0]
    assert r[26] == D[249] and r[27] == D[279] and r[28] == pytest.approx(cv[279] / cv[249] - 1, rel=1e-9) and r[28] < -0.03
    assert r[29] > 0
    # nothing on the sessions before the low is known
    assert not any(D[279] <= d < D[282] for d in m['valley_mark'])
    assert D[282] not in marks(db, 'VALN')['valley_mark']


def test_the_publisher_reads_the_new_columns_into_both_parts(db, world):
    """the publisher's statements (edge_algo.py) on the real tables: FALL's two parts carry every session's A4 values and the
    details of each A4, A6 and A7 mark, each mark in the part of its session"""
    import sys
    sys.path.insert(0, str(Path(__file__).resolve().parents[1]))
    import edge_algo as E
    through, cut, status, recent, older = E.read(db, 'FALL')
    assert through == D[-1].isoformat() and cut == '2023-01-01' and status['state'] == 'ok'
    new, old = E.parts('FALL', recent, older, through, status, cut)
    m = marks(db, 'FALL')
    iso = lambda ds: sorted(d.isoformat() for d in ds)
    assert sorted(new['break']) == iso(m['break_mark']) and sorted(new['under']) == iso(m['under_mark'])
    assert sorted(new['valley']) == iso(m['valley_mark']) and old['break'] == old['under'] == old['valley'] == {}
    rows = {r[0].isoformat(): r for r in day_rows(db, 'FALL')}
    days = new['days']
    for k, d in enumerate(days['d']):
        r = rows[d]
        assert days['bm'][k] == int(r[20]) and days['um'][k] == int(r[23]) and days['vm'][k] == int(r[25])
        assert days['bz'][k] == (None if r[19] is None else round(r[19], 3))
    d = iso(m['under_mark'])[0]
    cost, share, n, who = new['under'][d]
    assert cost == round(rows[d][22], 2) and share == round(rows[d][21], 5) and n == len(rows[d][24])
    assert [w[0] for w in who] == [w[0] for w in rows[d][24][:E.UNDER_SHOWN]]
    assert all(w[1] in ('F', 'D') for w in who)
    d = iso(m['valley_mark'])[0]
    assert new['valley'][d][:2] == [rows[d][26].isoformat(), rows[d][27].isoformat()]
    b0 = iso(m['break_mark'])[0]
    assert new['break'][b0] == [rows[b0][16].isoformat(), round(rows[b0][17], 4), round(rows[b0][18], 4)]
    # the two Corr. and the pick on a marked session only; z on every session it is computed
    assert all((r[16] is None) == (not r[20]) and (r[17] is None) == (not r[20]) for r in rows.values())
    assert sum(r[19] is not None for r in rows.values()) > 100


def test_the_full_build_stages_its_stocks_in_one_read_and_writes_what_a_stock_reading_its_own_rows_writes(db, world):
    """ERRORS M822: a full build reads the Regular rows of every stock of the call in one statement (ea_src) instead of one
    index walk per stock; a stock the call did not stage (a correction from its first session, here) reads its own rows.
    Both write the same rows, for every kind of stock the world holds (the plain market, an uncertain basis and a dividend,
    the fall with A3-A7 marks, a dividend in the fall, broker prices on another basis, the valley, a new listing)."""
    names = ['FOLO', 'DIVI', 'FALL', 'DVFL', 'BASF', 'VALL', 'NEWL', 'NOIS']
    staged = {t: (day_rows(db, t), picks(db, t), member_rows(db, t)) for t in names}
    regular = {t: db.execute('SELECT count(*) FROM public."Feature_05_Foreign_Domestic_Broker_Detail" '
                             "WHERE ticker = %s AND market_board = 'Regular' AND trade_date <= %s", (t, D[-1])).fetchone()[0]
               for t in names}
    # the full build of two stocks: ea_src holds every Regular row of both, read before either stock is computed
    with db.transaction():
        db.execute("SELECT count(*) FROM public.refresh_edge_algo(%s, 'full', NULL, %s)", (D[-1], ['FOLO', 'FALL']))
        held = dict(db.execute('SELECT ticker, count(*) FROM ea_src GROUP BY 1').fetchall())
    assert held == {'FOLO': regular['FOLO'], 'FALL': regular['FALL']}
    for t in names:
        same(day_rows(db, t), staged[t][0])
        # a correction from the stock's first session: the daily path, nothing staged (ea_todo.d is a date), the stock
        # read by edge_algo_ticker itself and rebuilt from its first session
        first = db.execute('SELECT min(trade_date) FROM public.edge_algo_day WHERE ticker = %s', (t,)).fetchone()[0]
        with db.transaction():
            got = db.execute("SELECT ticker, changed_from FROM public.refresh_edge_algo(%s, 'daily', %s::jsonb, %s)",
                             (D[-1], '{"%s": "%s"}' % (t, first.isoformat()), [t])).fetchall()
            assert db.execute('SELECT count(*) FROM ea_src WHERE ticker <> %s', (t,)).fetchone()[0] == 0
        assert got == [(t, first)], got
        same(day_rows(db, t), staged[t][0])
        same(picks(db, t), staged[t][1])
        same(member_rows(db, t), staged[t][2])



def test_the_daily_step_reads_exactly_the_window_its_reads_go_back_to(db, world):
    """ERRORS M822, extended to the daily step (the user 2026-12-17: "perluas perbaikan A ke langkah harian juga"): a stock
    the call did not stage reads its own broker rows from exactly the first stored session its reads go back to: 79
    sessions before `from` when the new sessions stay in the month of the last stored one, 250 when a new month starts
    among them (a pick). A wider read is the regression this locks (the first version read 250 every day); a narrower one
    would change the rows written, which the comparison catches."""
    assert D[283] == dt.date(2024, 2, 1) and D[304] == dt.date(2024, 3, 1)
    for frm, through, back in ((D[290], D[295], 79), (D[300], D[305], 250)):
        stored = [r[0] for r in db.execute('SELECT trade_date FROM public.edge_algo_day WHERE ticker = %s AND trade_date < %s '
                                           'ORDER BY 1 DESC', ('FOLO', frm)).fetchall()]
        before = day_rows(db, 'FOLO', through)
        with db.transaction(force_rollback=True):
            got = db.execute("SELECT ticker, changed_from FROM public.refresh_edge_algo(%s, 'daily', %s::jsonb, %s)",
                             (through, '{"FOLO": "%s"}' % frm.isoformat(), ['FOLO'])).fetchall()
            assert got == [('FOLO', frm)], got
            lo, n = db.execute("SELECT min(trade_date), count(DISTINCT trade_date) FROM ea_src WHERE ticker = 'FOLO'").fetchone()
            assert lo == stored[back - 1], (frm, through, lo, stored[back - 1])
            assert n == back + D.index(through) - D.index(frm) + 1, n
            same(day_rows(db, 'FOLO', through), before)


def test_a_move_beyond_the_widest_daily_band_has_no_return(db, world):
    """Check round agents_20261217-edgealgo-r1 A-01, A-02: a session whose (adjusted) move is beyond IDX's widest daily
    auto-rejection band (35 %) has no return and the note 'move': a wrong close (here the close halves for one session and
    comes back) is left out of every Corr. and fit instead of entering them as -50 % and +100 %; a 30 % move stays."""
    closes, rows = list(world['closes']), world['rows']
    closes[150] = round(closes[149] * 0.5 / tick(closes[149] * 0.5)) * tick(closes[149] * 0.5)
    closes[200] = round(closes[199] * 1.3 / tick(closes[199] * 1.3)) * tick(closes[199] * 1.3)
    put(db, 'GLCH', closes, rows)
    refresh(db, D[-1], 'full', tickers=['GLCH'])
    got = dict((r[0], r[1:]) for r in db.execute(
        'SELECT trade_date, ret, ret_note FROM public.edge_algo_day WHERE ticker = %s AND trade_date IN (%s, %s, %s)',
        ('GLCH', D[150], D[151], D[200])).fetchall())
    assert got[D[150]] == (None, 'move') and got[D[151]] == (None, 'move'), got
    assert got[D[200]][1] in (None, 'limit') and abs(got[D[200]][0] - (closes[200] / closes[199] - 1)) < 1e-9, got
