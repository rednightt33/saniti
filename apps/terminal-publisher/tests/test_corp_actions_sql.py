"""EXEC-CORP-ACTION F1 (ERRORS M583): the database formula of the Corporate Actions page's payout figures, run on a
throwaway Postgres (PUBLISHER_TEST_POSTGRES_URL; skipped without it, CI sets it). The functions are loaded from the text
between FUNCTIONS-BEGIN and FUNCTIONS-END of their migration, so the test runs the migration's own code.

Each scenario builds a traded (raw) price series on the IDX grid, stores it as TradingView would (every price before a
carried share-count action divided by its factor, rounded), and checks that the function returns the traded price of the
reference session and the right status. The cases follow what the dry runs on dev found (EXEC.md EXEC-CORP-ACTION F0):
SIDO (a split then a bonus), ENRG (a rights issue adjusted by the theoretical ex-rights price), TOWR (a rights issue
above the market, not adjusted), PSSI (a recent bonus the history does not carry yet), SMRA (an action missing at the
source), PDPP (two bonuses on one ex date), a split the history does not carry (the price break decides)."""
import datetime as dt
import os
import re
import uuid
from pathlib import Path

import pytest

psycopg = pytest.importorskip('psycopg')
URL = os.environ.get('PUBLISHER_TEST_POSTGRES_URL')
pytestmark = pytest.mark.skipif(not URL, reason='PUBLISHER_TEST_POSTGRES_URL is not set (a throwaway Postgres)')
MIGRATIONS = Path(__file__).resolve().parents[3] / 'database/migrations'
# the migrations that define the functions, in order; a later one replaces a body (20261130_003: the statuses, M586)
FUNCTION_MIGRATIONS = ('20261130_002_corporate_action_payout.sql', '20261130_003_corporate_action_dates_and_statuses.sql')


def functions_sql():
    return '\n'.join((MIGRATIONS / m).read_text().split('-- FUNCTIONS-BEGIN', 1)[1].split('-- FUNCTIONS-END', 1)[0]
                     .split('\n', 1)[1] for m in FUNCTION_MIGRATIONS)


def test_every_migration_that_defines_the_functions_is_loaded():
    defining = sorted(p.name for p in MIGRATIONS.glob('*.sql') if 'FUNCTION public.corporate_action_' in p.read_text())
    assert tuple(defining) == FUNCTION_MIGRATIONS, defining


def tick(p):
    return 1 if p < 200 else 2 if p < 500 else 5 if p < 2000 else 10 if p < 5000 else 25


def on_grid(p):
    t = tick(p)
    return round(p / t) * t


def days(n, start=dt.date(2021, 1, 4)):
    out, d = [], start
    while len(out) < n:
        if d.weekday() < 5:
            out.append(d)
        d += dt.timedelta(days=1)
    return out


D = days(60)


@pytest.fixture(scope='module')
def db():
    name = 'corp_' + uuid.uuid4().hex[:10]
    with psycopg.connect(URL, autocommit=True) as admin:
        admin.execute(f'CREATE DATABASE {name}')
    url = re.sub(r'/[^/?]*(\?|$)', f'/{name}\\1', URL, count=1) if re.search(r'//[^/]+/', URL) else URL + '/' + name
    conn = psycopg.connect(url, autocommit=True)
    conn.execute("DO $$ BEGIN IF NOT EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'terminal_market_reader') THEN "
                 "CREATE ROLE terminal_market_reader; END IF; END $$")
    conn.execute("""CREATE TABLE public.idx_event_annotation (event_key text PRIMARY KEY, event_family text, event_type text,
                    ticker text, cum_date date, ex_date date, end_date date, amount_per_share numeric, currency text,
                    ratio_old numeric, ratio_new numeric)""")
    conn.execute("""CREATE TABLE public."Price_Stock_Indonesia_IDX" (ticker text, date date, timeframe text DEFAULT 'Daily',
                    is_final boolean DEFAULT true, close numeric, PRIMARY KEY (ticker, date))""")
    conn.execute(functions_sql())
    yield conn
    conn.close()
    with psycopg.connect(URL, autocommit=True) as admin:
        admin.execute(f'DROP DATABASE {name} WITH (FORCE)')


def put_prices(conn, ticker, raw, carried):
    """raw: one traded price per day of D; carried: [(ex index, factor)] the history carries; the stored close before
    each carried ex date is divided by its factor (compounded), rounded as TradingView does (5 decimals)."""
    rows = []
    for i, p in enumerate(raw):
        f = 1.0
        for ex, k in carried:
            if i < ex:
                f *= k
        rows.append((ticker, D[i], round(p / f, 5)))
    with conn.cursor() as cur:
        cur.executemany('INSERT INTO public."Price_Stock_Indonesia_IDX" (ticker, date, close) VALUES (%s, %s, %s)', rows)


def put_event(conn, key, ticker, typ, cum=None, ex=None, end=None, amount=None, old=None, new=None, currency=None):
    conn.execute("""INSERT INTO public.idx_event_annotation VALUES (%s, 'CORPORATE_ACTION', %s, %s, %s, %s, %s, %s, %s, %s, %s)""",
                 (key, typ, ticker, cum, ex, end, amount, currency or ('IDR' if typ == 'DIVIDEND' else None), old, new))


def series(start, n=60, step=1, ex=(), seed=1):
    """a traded series on the grid: a slow walk from `start`, divided at each (index, ratio) of ex by its ratio"""
    out, p, k = [], float(start), seed
    for i in range(n):
        for j, r in ex:
            if i == j:
                p = p / r
        k = (k * 1103515245 + 12345) % 2 ** 31
        p = p * (1 + ((k % 7) - 3) * 0.002 * step)
        out.append(float(on_grid(p)))
    return out


def payout(conn):
    cols = ['event_key', 'figure', 'day_date', 'day_close', 'day_value', 'day_status', 'last_value', 'last_status',
            'bonus_pct']
    rows = conn.execute(f'SELECT {", ".join(cols)} FROM public.corporate_action_payout()').fetchall()
    return {r[0]: dict(zip(cols, r)) for r in rows}


def basis(conn, ticker):
    return conn.execute('SELECT ex_date, decision, factor::float8, factor_before::float8, uncertain_before '
                        'FROM public.corporate_action_price_basis() WHERE ticker = %s ORDER BY ex_date DESC',
                        (ticker,)).fetchall()


@pytest.fixture(scope='module')
def world(db):
    # SIDA: a 1:2 split (day 15) and a 131:1 bonus (day 30), both carried; dividends before, between and after
    raw = series(1200, ex=[(15, 2), (30, 132 / 131)])
    put_prices(db, 'SIDA', raw, [(15, 2.0), (30, 132 / 131)])
    put_event(db, 'S-SPLIT', 'SIDA', 'STOCK_SPLIT', cum=D[14], ex=D[15], old=1, new=2)
    put_event(db, 'S-BONUS', 'SIDA', 'BONUS_SHARE', cum=D[29], ex=D[30], old=131, new=1)
    put_event(db, 'S-D1', 'SIDA', 'DIVIDEND', cum=D[10], ex=D[11], amount=27)
    put_event(db, 'S-D2', 'SIDA', 'DIVIDEND', cum=D[25], ex=D[26], amount=18.9)
    put_event(db, 'S-D3', 'SIDA', 'DIVIDEND', cum=D[40], ex=D[41], amount=10)
    # ENRA: rights 2:1 at 310 (day 20), adjusted by TERP: stored before = raw * TERP / cum close
    raw = series(1440, ex=[])
    cum = raw[19]
    terp = (2 * cum + 310) / 3
    for i in range(20, 60):
        raw[i] = float(on_grid(raw[i] * terp / cum))
    put_prices(db, 'ENRA', raw, [(20, cum / terp)])
    put_event(db, 'E-RI', 'ENRA', 'RIGHT_ISSUE', cum=D[19], ex=D[20], amount=310, old=2, new=1)
    put_event(db, 'E-D1', 'ENRA', 'DIVIDEND', cum=D[8], ex=D[9], amount=20)
    # TOWA: rights 10:1 at 700 above the market (about 600), not adjusted
    put_prices(db, 'TOWA', series(600), [])
    put_event(db, 'T-RI', 'TOWA', 'RIGHT_ISSUE', cum=D[19], ex=D[20], amount=700, old=10, new=1)
    put_event(db, 'T-D1', 'TOWA', 'DIVIDEND', cum=D[8], ex=D[9], amount=15)
    # PSSA: a 30:1 bonus (day 50) the history does not carry yet (raw both sides of the ex date, which falls)
    put_prices(db, 'PSSA', series(170, ex=[(50, 31 / 30)]), [])
    put_event(db, 'P-BONUS', 'PSSA', 'BONUS_SHARE', cum=D[49], ex=D[50], old=30, new=1)
    put_event(db, 'P-D1', 'PSSA', 'DIVIDEND', cum=D[10], ex=D[11], amount=5)
    # SMRB: an action the source does not list: the history before day 30 is divided by 1.07
    put_prices(db, 'SMRB', series(960, ex=[(30, 1.07)]), [(30, 1.07)])
    put_event(db, 'M-D1', 'SMRB', 'DIVIDEND', cum=D[10], ex=D[11], amount=12)
    # PDPA: two bonuses on one ex date (16:3 and 27:1), carried together
    k = (19 / 16) * (28 / 27)
    put_prices(db, 'PDPA', series(500, ex=[(25, k)]), [(25, k)])
    put_event(db, 'Q-B1', 'PDPA', 'BONUS_SHARE', cum=D[24], ex=D[25], old=16, new=3)
    put_event(db, 'Q-B2', 'PDPA', 'BONUS_SHARE', cum=D[24], ex=D[25], old=27, new=1)
    put_event(db, 'Q-D1', 'PDPA', 'DIVIDEND', cum=D[10], ex=D[11], amount=8)
    # NSPL: a 1:5 split (day 40) the history does not carry: raw both sides; both hypotheses land on the grid, the
    # break decides; a dividend before it keeps the stored (raw) price; its last close is after the split
    put_prices(db, 'NSPL', series(1190, ex=[(40, 5)]), [])
    put_event(db, 'N-SPLIT', 'NSPL', 'STOCK_SPLIT', cum=D[39], ex=D[40], old=1, new=5)
    put_event(db, 'N-D1', 'NSPL', 'DIVIDEND', cum=D[10], ex=D[11], amount=30)
    # UPCA: a dividend whose cum date is after the market's last session (D[59])
    put_prices(db, 'UPCA', series(2500), [])
    put_event(db, 'U-D1', 'UPCA', 'DIVIDEND', cum=D[59] + dt.timedelta(days=7), ex=D[59] + dt.timedelta(days=8), amount=100)
    # STAL: prices stop at day 49 (suspended or delisted); a dividend of day 55 the market has passed (ca-check1 D-1)
    put_prices(db, 'STAL', series(400)[:50], [])
    put_event(db, 'G-D1', 'STAL', 'DIVIDEND', cum=D[55], ex=D[56], amount=10)
    # NODT: a tender without its end date and a dividend without cum and ex date: no reference day (ca-check1 D-7)
    put_prices(db, 'NODT', series(900), [])
    put_event(db, 'H-TO', 'NODT', 'TENDER_OFFER', amount=950)
    put_event(db, 'H-D1', 'NODT', 'DIVIDEND', amount=5)
    # NOTR: a split whose ratio the source left blank: every figure before it is uncertain, after it ok
    put_prices(db, 'NOTR', series(800, ex=[(30, 2)]), [(30, 2.0)])
    put_event(db, 'R-SPLIT', 'NOTR', 'STOCK_SPLIT', cum=D[29], ex=D[30])
    put_event(db, 'R-D1', 'NOTR', 'DIVIDEND', cum=D[10], ex=D[11], amount=10)
    put_event(db, 'R-D2', 'NOTR', 'DIVIDEND', cum=D[40], ex=D[41], amount=10)
    # TNDA: a tender offer ending on day 25 at 1,550; a 20:1 bonus elsewhere for its percent
    put_prices(db, 'TNDA', series(1500), [])
    put_event(db, 'X-TO', 'TNDA', 'TENDER_OFFER', end=D[25], amount=1550)
    put_event(db, 'Y-BONUS', 'ZZZZ', 'BONUS_SHARE', cum=D[5], ex=D[6], old=20, new=1)
    return {'SIDA': series(1200, ex=[(15, 2), (30, 132 / 131)]), 'ENRA': raw, 'NSPL': series(1190, ex=[(40, 5)]),
            'PDPA': series(500, ex=[(25, k)]), 'TOWA': series(600), 'PSSA': series(170, ex=[(50, 31 / 30)]),
            'TNDA': series(1500), 'UPCA': series(2500), 'NODT': series(900)}


def test_the_grid_reads_the_known_cases(db):
    got = [db.execute('SELECT public.corporate_action_on_price_grid(%s::numeric)', (str(v),)).fetchone()[0]
           for v in (1190, 789.9998, 1180.98, 2560.33, 1063.332, 6250, 31250, 31237, 475.5)]
    assert got == [True, True, False, True, False, True, True, False, False]


def test_a_split_then_a_bonus_compound_newest_first(db, world):
    p, raw = payout(db), world['SIDA']
    assert [b[1] for b in basis(db, 'SIDA')] == ['carried', 'carried']
    assert p['S-D1']['day_status'] == 'ok' and float(p['S-D1']['day_close']) == pytest.approx(raw[10], abs=0.01)
    assert float(p['S-D1']['day_value']) == pytest.approx(27 / raw[10] * 100, rel=1e-6)
    assert p['S-D2']['day_status'] == 'ok' and float(p['S-D2']['day_close']) == pytest.approx(raw[25], abs=0.01)
    assert p['S-D3']['day_status'] == 'ok' and float(p['S-D3']['day_close']) == pytest.approx(raw[40], abs=0.01)
    # the dividends before the split have the bonus after them: their last close is on another scale
    assert p['S-D1']['last_status'] == 'action_between' and p['S-D3']['last_status'] == 'ok'


def test_a_rights_issue_is_undone_from_the_theoretical_ex_rights_price(db, world):
    p = payout(db)
    assert [b[1] for b in basis(db, 'ENRA')] == ['carried']
    assert p['E-D1']['day_status'] == 'ok'
    assert float(p['E-D1']['day_close']) == pytest.approx(world['ENRA'][8], abs=0.05)


def test_a_rights_issue_above_the_market_is_not_carried(db, world):
    p = payout(db)
    assert [b[1] for b in basis(db, 'TOWA')] == ['not_carried']
    assert p['T-D1']['day_status'] == 'ok' and float(p['T-D1']['day_close']) == world['TOWA'][8]


def test_a_recent_action_not_carried_yet(db, world):
    p = payout(db)
    assert [b[1] for b in basis(db, 'PSSA')] == ['not_carried']
    assert p['P-D1']['day_status'] == 'ok' and float(p['P-D1']['day_close']) == world['PSSA'][10]


def test_an_action_missing_at_the_source_hides_the_figure(db, world):
    p = payout(db)
    assert p['M-D1']['day_status'] == 'off_grid' and p['M-D1']['day_value'] is None


def test_two_actions_on_one_ex_date_apply_together(db, world):
    p = payout(db)
    assert [b[1] for b in basis(db, 'PDPA')] == ['carried']
    assert p['Q-D1']['day_status'] == 'ok' and float(p['Q-D1']['day_close']) == pytest.approx(world['PDPA'][10], abs=0.01)


def test_a_split_not_carried_is_decided_by_the_price_break(db, world):
    p = payout(db)
    assert [b[1] for b in basis(db, 'NSPL')] == ['not_carried']
    assert p['N-D1']['day_status'] == 'ok' and float(p['N-D1']['day_close']) == world['NSPL'][10]
    assert p['N-D1']['last_status'] == 'action_between'


def test_an_upcoming_dividend_has_only_the_last_close(db, world):
    p = payout(db)
    assert p['U-D1']['day_status'] == 'upcoming' and p['U-D1']['day_value'] is None
    assert p['U-D1']['last_status'] == 'ok'
    assert float(p['U-D1']['last_value']) == pytest.approx(100 / world['UPCA'][-1] * 100, rel=1e-9)


def test_a_tender_premium_on_the_offer_period_end(db, world):
    p = payout(db)
    assert p['X-TO']['figure'] == 'tender_premium' and p['X-TO']['day_status'] == 'ok'
    assert p['X-TO']['day_date'] == D[25]
    assert float(p['X-TO']['day_value']) == pytest.approx((1550 / world['TNDA'][25] - 1) * 100, rel=1e-9)


def test_a_bonus_share_percent_needs_no_price(db, world):
    p = payout(db)
    assert p['Y-BONUS']['figure'] == 'bonus_shares' and float(p['Y-BONUS']['bonus_pct']) == 5
    assert p['Y-BONUS']['day_status'] is None


def test_an_action_without_terms_makes_the_figures_before_it_uncertain(db, world):
    p = payout(db)
    assert [b[1] for b in basis(db, 'NOTR')] == ['no_terms']
    assert p['R-D1']['day_status'] == 'basis_uncertain' and p['R-D1']['day_value'] is None
    assert p['R-D2']['day_status'] == 'ok'


def test_a_stock_whose_prices_stopped_has_no_price_not_upcoming(db, world):
    """ca-check1 D-1 (ERRORS M586): upcoming means after the market's last session, not after the stock's own."""
    p = payout(db)
    assert p['G-D1']['day_status'] == 'no_price' and p['G-D1']['day_value'] is None


def test_an_event_without_a_reference_day_says_so(db, world):
    """ca-check1 D-7: a tender without its end date, a dividend without cum and ex date: no_date; the last close stays."""
    p = payout(db)
    assert p['H-TO']['day_status'] == 'no_date' and p['H-D1']['day_status'] == 'no_date'
    assert p['H-TO']['last_status'] == 'ok'
    assert float(p['H-TO']['last_value']) == pytest.approx((950 / world['NODT'][-1] - 1) * 100, rel=1e-9)
