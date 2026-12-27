"""broker_import against a scratch PostgreSQL with the live IDX_Broker_Summary schema and a fake Stockbit. Needs
UPDATER_TEST_POSTGRES_URL (or ORC_TEST_POSTGRES_URL); the tables are created and dropped in a scratch schema-free
database, so point it at a throwaway database only."""
import json
import os
import tempfile
from datetime import date, timedelta
from decimal import Decimal
from pathlib import Path

import psycopg
import pytest

import broker_import as bi
import stockbit_ihsg_daily as source

URL = os.environ.get('UPDATER_TEST_POSTGRES_URL') or os.environ.get('ORC_TEST_POSTGRES_URL')
pytestmark = pytest.mark.skipif(not URL, reason='UPDATER_TEST_POSTGRES_URL is not set')
SYMS = [f'{a}{b}{c}{d}' for a in 'AB' for b in 'ABCDEFGHIJ' for c in 'ABCDE' for d in 'ABCDEF'][:520]
TODAY = date.today()
D1, D2, OLD = TODAY - timedelta(days=3), TODAY - timedelta(days=2), TODAY - timedelta(days=5)
VARIANT = {'v': 0}


LONG = {'codes': []}               # codes not four letters the fake market trades (L1)
THROTTLE = {'left': 0}             # broker-first asks answered without the date (Stockbit's limit, ERRORS M1066)


class FakeFetcher:
    """Stockbit broker-first (EXEC-STOCKBIT-ACTIVITY): the broker directory and /order-trade/broker/activity. On the
    Regular board YP buys and CC sells each of SYMS[:200] (both investor types, value 1000 + VARIANT, 1.5 lots, average
    100, frequency 3), and each long code Domestic (value 1000, 2 lots, average 5, frequency 3)."""
    def __init__(self, *a):
        pass

    def get_json(self, path):
        from urllib.parse import parse_qs, urlparse
        u = urlparse(path)
        q = {k: v[0] for k, v in parse_qs(u.query).items()}
        if u.path.endswith('/brokers'):
            body = {'data': [{'code': 'YP'}, {'code': 'CC'}] if q['page'] == '1' else []}
            return body, b'', 1
        day, broker = q['from'], q['broker_code']
        if THROTTLE['left'] > 0:
            THROTTLE['left'] -= 1
            body = {'data': {'from': '', 'to': '', 'broker_activity_transaction': {'brokers_buy': [], 'brokers_sell': []}}}
            return body, b'', 1
        side = 'brokers_buy' if broker == 'YP' else 'brokers_sell'
        items = []
        if q['market_board'].endswith('REGULER'):
            for sym in SYMS[:200]:
                items.append({'stock_code': sym, 'broker_code': broker, 'date': day, 'value': Decimal(1000 + VARIANT['v']),
                              'lot': Decimal('1.5'), 'avg_price': Decimal(100), 'freq': Decimal(3)})
            if q['investor_type'].endswith('DOMESTIC'):
                for sym in LONG['codes']:
                    items.append({'stock_code': sym, 'broker_code': broker, 'date': day, 'value': Decimal(1000),
                                  'lot': Decimal(2), 'avg_price': Decimal(5), 'freq': Decimal(3)})
        t = {'brokers_buy': [], 'brokers_sell': []}
        t[side] = items
        body = {'data': {'from': day, 'to': day, 'broker_activity_transaction': t}}
        return body, b'', 1


@pytest.fixture()
def pg(monkeypatch):
    monkeypatch.setattr(source, 'StockbitFetcher', FakeFetcher)
    bi.STOP.clear()
    with psycopg.connect(URL, autocommit=True) as db:
        for t in ('"IDX_Broker_Summary"', '"Price_Stock_Indonesia_IDX"', '"IDX_Stock_Universe"',
                  'stockbit_full_broker_import_status'):
            db.execute(f'DROP TABLE IF EXISTS public.{t}')
        db.execute('''CREATE TABLE public."IDX_Broker_Summary" ("Date" date NOT NULL, "Symbol" varchar NOT NULL,
            "Broker" varchar NOT NULL, "Investor Type" varchar NOT NULL, "Market Board" varchar NOT NULL,
            "Buy Value" numeric NOT NULL, "Sell Value" numeric NOT NULL, "Net Value" numeric NOT NULL,
            "Buy Lots" numeric NOT NULL, "Sell Lots" numeric NOT NULL, "Net Lots" numeric NOT NULL,
            "Avg Buy" numeric, "Avg Sell" numeric, buy_freq bigint, sell_freq bigint,
            PRIMARY KEY ("Date","Symbol","Broker","Investor Type","Market Board"))''')
        db.execute('''CREATE TABLE public.stockbit_full_broker_import_status (trade_date date PRIMARY KEY,
            manifest_hash text NOT NULL, state text NOT NULL, expected_symbols integer NOT NULL,
            completed_symbols integer NOT NULL DEFAULT 0, row_count bigint NOT NULL DEFAULT 0,
            anomaly_symbols integer NOT NULL DEFAULT 0, heartbeat_at timestamptz NOT NULL DEFAULT now(),
            completed_at timestamptz, error_message text)''')
        db.execute('CREATE TABLE public."Price_Stock_Indonesia_IDX" (date date, ticker text, timeframe text, volume numeric)')
        db.execute('CREATE TABLE public."IDX_Stock_Universe" ("Ticker" text, "Security Type" text DEFAULT \'stock\')')
        with db.cursor() as cur:
            cur.executemany('INSERT INTO public."IDX_Stock_Universe" ("Ticker") VALUES (%s)', [(s,) for s in SYMS])
            cur.executemany('INSERT INTO public."Price_Stock_Indonesia_IDX" VALUES (%s,%s,%s)',
                            [(d, s, 'daily') for d in (OLD, D1, D2) for s in SYMS[:3]])
        # OLD is already loaded; a warrant row on D1 was loaded separately (decision K1) and must stay untouched
        db.execute('''INSERT INTO public."IDX_Broker_Summary" VALUES (%s,'AAAA','YP','Domestic','Regular',1,0,1,1,0,1,
                      1,NULL,1,0), (%s,'AAAA-W','YP','Domestic','Regular',10,0,10,1,0,1,100,NULL,NULL,NULL)''', (OLD, D1))
        yield db


def loader(db, events):
    return bi.BrokerImport(db, 'x.y.z', Path(tempfile.mkdtemp()), 4, lambda e, **k: events.append((e, k)), 3)


def test_dates_come_from_the_price_calendar_and_existing_rows_are_kept(pg):
    events = []
    # D1 holds a warrant row only: it is not "missing" as a date, but newer than the newest date is D2 only
    assert loader(pg, events).pending_dates() == [str(D2)]
    pg.execute('DELETE FROM public."IDX_Broker_Summary" WHERE "Symbol" = %s', ('AAAA-W',))
    assert loader(pg, events).pending_dates() == [str(D1), str(D2)]


def test_a_gap_older_than_the_lookback_window_is_planned_whole(pg):
    """ERRORS M753: the newest broker date 40 days back, prices every day since: every price date after it is planned,
    not only the last GAP_LOOKBACK_DAYS (the round of 2026-12-13 skipped the three oldest days of a 24-session gap)."""
    newest = TODAY - timedelta(days=40)
    gap = [TODAY - timedelta(days=k) for k in (38, 35, 31, 20, 1)]
    pg.execute('DELETE FROM public."IDX_Broker_Summary"')
    pg.execute('DELETE FROM public."Price_Stock_Indonesia_IDX"')
    with pg.cursor() as cur:
        cur.executemany('INSERT INTO public."Price_Stock_Indonesia_IDX" VALUES (%s,%s,%s)',
                        [(d, s, 'daily') for d in [newest, *gap] for s in SYMS[:3]])
    pg.execute('''INSERT INTO public."IDX_Broker_Summary" VALUES (%s,'AAAA','YP','Domestic','Regular',1,0,1,1,0,1,
                  1,NULL,1,0)''', (newest,))
    assert bi.GAP_LOOKBACK_DAYS < 38
    assert loader(pg, []).pending_dates() == [str(d) for d in sorted(gap)]


def test_a_round_loads_the_missing_dates_once_and_leaves_other_symbols(pg):
    pg.execute('DELETE FROM public."IDX_Broker_Summary" WHERE "Symbol" = %s', ('AAAA-W',))
    pg.execute('''INSERT INTO public."IDX_Broker_Summary" VALUES (%s,'AAAA-W','YP','Domestic','Regular',10,0,10,1,0,1,
                  100,NULL,NULL,NULL)''', (OLD,))
    events = []
    result = loader(pg, events).run()
    assert result['dates'] == [str(D1), str(D2)] and result['rows'] == 2 * 800
    assert pg.execute('SELECT count(*) FROM public.stockbit_full_broker_import_status WHERE state = %s',
                      ('completed',)).fetchone()[0] == 2
    assert loader(pg, events).run()['dates'] == []  # nothing missing any more: the next round is a no-op
    assert pg.execute('''SELECT count(*) FROM public."IDX_Broker_Summary" WHERE "Symbol" = 'AAAA-W' ''').fetchone()[0] == 1


def test_verify_compares_a_stored_date_without_writing(pg):
    events = []
    loader(pg, events).run()
    clean = loader(pg, events).run(str(D2))['verify']
    assert (clean['different'], clean['missing_in_fetch'], clean['new_in_fetch']) == (0, 0, 0)
    VARIANT['v'] = 5
    try:
        changed = loader(pg, events).run(str(D2))['verify']
    finally:
        VARIANT['v'] = 0
    assert changed['different'] == 800 and {'Buy Value', 'Sell Value'} & set(changed['examples'][0]['columns'])
    assert pg.execute('''SELECT max("Buy Value") FROM public."IDX_Broker_Summary" WHERE "Date" = %s''',
                      (D2,)).fetchone()[0] == 1000  # VERIFY wrote nothing


def test_long_codes_are_found_fetched_checked_and_loaded(pg):
    """EXEC-UNIVERSE-BROKER L1: a code that is not four letters, found broker-first, is loaded with the stocks."""
    pg.execute('DELETE FROM public."IDX_Broker_Summary" WHERE "Symbol" = %s', ('AAAA-W',))
    LONG['codes'] = ['AAAABQCZ6A', 'BBBB-W']
    try:
        events = []
        result = loader(pg, events).run()
    finally:
        LONG['codes'] = []
    assert result['dates'] == [str(D1), str(D2)] and result['rows'] == 2 * (800 + 4)
    assert all(x['long_codes'] == 2 for x in result['loaded'])
    stored = pg.execute('''SELECT count(*), count(DISTINCT "Symbol") FROM public."IDX_Broker_Summary"
        WHERE "Symbol" IN ('AAAABQCZ6A','BBBB-W')''').fetchone()
    assert stored == (8, 2)
    assert any(e == 'activity_date_fetched' and k['long_codes'] == 2 for e, k in events)


def test_a_filter_stockbit_never_answers_stops_the_date_and_writes_nothing(pg, monkeypatch):
    """ERRORS M1066: Stockbit answers a throttled ask "200" without the date; asked again after each wait, then the date
    stops naming the filter, and nothing of it is written (never stored as a day with no trades)."""
    pg.execute('DELETE FROM public."IDX_Broker_Summary" WHERE "Symbol" = %s', ('AAAA-W',))
    monkeypatch.setattr(bi.activity_fetch, 'WAITS', (0, 0))
    THROTTLE['left'] = 10 ** 6
    try:
        with pytest.raises(ValueError, match='not answered after 3 asks'):
            loader(pg, []).run()
    finally:
        THROTTLE['left'] = 0
    assert pg.execute('''SELECT count(*) FROM public."IDX_Broker_Summary" WHERE "Date" = %s''', (D1,)).fetchone()[0] == 0
    assert pg.execute("SELECT state FROM public.stockbit_full_broker_import_status WHERE trade_date = %s", (D1,)).fetchone()[0] == 'failed'


def test_a_throttled_ask_answered_later_is_loaded(pg, monkeypatch):
    pg.execute('DELETE FROM public."IDX_Broker_Summary" WHERE "Symbol" = %s', ('AAAA-W',))
    monkeypatch.setattr(bi.activity_fetch, 'WAITS', (0, 0, 0))
    THROTTLE['left'] = 2
    events = []
    result = loader(pg, events).run()
    assert result['rows'] == 2 * 800 and THROTTLE['left'] == 0
    assert any(e == 'activity_date_fetched' and k['throttled'] == 2 for e, k in events)


def test_switch_off_keeps_four_letter_symbols_only(pg, monkeypatch):
    monkeypatch.setattr(bi, 'LONG_CODES', False)
    LONG['codes'] = ['AAAABQCZ6A']
    try:
        result = loader(pg, []).run()
    finally:
        LONG['codes'] = []
    assert result['rows'] == 800   # D2 only (D1 holds the warrant row)
    assert pg.execute('''SELECT count(*) FROM public."IDX_Broker_Summary" WHERE "Symbol" = 'AAAABQCZ6A' ''').fetchone()[0] == 0


def test_a_code_that_joins_after_its_dates_were_loaded_gets_its_rows_and_nothing_else_changes(pg):
    """ERRORS M1465: BUAT and ANDA joined the universe weeks after their dates were loaded without them. The next round
    adds their rows on those dates; what the dates already hold stays as it was, even where Stockbit's answer changed."""
    new, other = SYMS[7], SYMS[8]
    pg.execute('DELETE FROM public."IDX_Stock_Universe" WHERE "Ticker" = %s', (new,))
    assert loader(pg, []).run()['dates'] == [str(D2)]       # loaded without the new code
    before = pg.execute('SELECT count(*) FROM public."IDX_Broker_Summary" WHERE "Date" = %s', (D2,)).fetchone()[0]
    assert pg.execute('SELECT count(*) FROM public."IDX_Broker_Summary" WHERE "Symbol" = %s', (new,)).fetchone()[0] == 0
    # it joins with its prices; an index with volume, a day without trade and a code outside the universe ask for nothing
    pg.execute('INSERT INTO public."IDX_Stock_Universe" VALUES (%s, %s), (%s, %s)', (new, 'stock', 'IHSG', 'index'))
    pg.execute('INSERT INTO public."Price_Stock_Indonesia_IDX" VALUES (%s,%s,%s,5), (%s,%s,%s,9), (%s,%s,%s,9), (%s,%s,%s,0)',
               (D2, new, 'Daily', D2, 'IHSG', 'Daily', D2, 'ZZZZ', 'Daily', OLD, new, 'Daily'))
    assert loader(pg, []).holes() == [(str(D2), [new])]
    VARIANT['v'] = 50                                       # Stockbit answers the date differently today
    try:
        events = []
        result = loader(pg, events).run()
    finally:
        VARIANT['v'] = 0
    assert result['dates'] == [] and result['filled'] == [{'date': str(D2), 'codes': [new], 'rows': 4, 'without_rows': []}]
    assert result['rows'] == 4 and ('broker_plan', {'dates': [], 'symbols': len(SYMS) + 2, 'holes': {str(D2): [new]}}) in events
    assert pg.execute('SELECT count(*) FROM public."IDX_Broker_Summary" WHERE "Date" = %s', (D2,)).fetchone()[0] == before + 4
    value = 'SELECT DISTINCT greatest("Buy Value", "Sell Value") FROM public."IDX_Broker_Summary" WHERE "Date" = %s AND "Symbol" = %s'
    assert [r[0] for r in pg.execute(value, (D2, new)).fetchall()] == [Decimal(1050)]
    assert [r[0] for r in pg.execute(value, (D2, other)).fetchall()] == [Decimal(1000)]     # untouched
    status = pg.execute('SELECT row_count FROM public.stockbit_full_broker_import_status WHERE trade_date = %s', (D2,)).fetchone()[0]
    assert status == before + 4
    assert loader(pg, []).holes() == []                     # the next round has nothing to fill


def test_a_hole_stockbit_does_not_hold_is_reported_and_writes_nothing(pg):
    silent = SYMS[300]                                      # in the universe, never traded by the fake market
    loader(pg, []).run()
    pg.execute('INSERT INTO public."Price_Stock_Indonesia_IDX" VALUES (%s,%s,%s,5)', (D2, silent, 'Daily'))
    count = 'SELECT count(*) FROM public."IDX_Broker_Summary"'
    before = pg.execute(count).fetchone()[0]
    result = loader(pg, []).run()
    assert result['filled'] == [{'date': str(D2), 'codes': [], 'rows': 0, 'without_rows': [silent]}] and result['rows'] == 0
    assert pg.execute(count).fetchone()[0] == before
