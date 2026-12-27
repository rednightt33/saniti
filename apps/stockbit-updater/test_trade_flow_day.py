"""trade_flow_day (EXEC-STOCKBIT-FLOW F4): the fetch and its checks on a fake Stockbit; the dates, the check against the broker
rows and the write on a scratch PostgreSQL with the table of migration 20261224_100 (UPDATER_TEST_POSTGRES_URL)."""
import os
from datetime import date, timedelta
from decimal import Decimal
from pathlib import Path
from urllib.parse import parse_qs, urlparse

import psycopg
import pytest

import trade_flow_day as t

URL = os.environ.get('UPDATER_TEST_POSTGRES_URL') or os.environ.get('ORC_TEST_POSTGRES_URL')
MIGRATION = Path(__file__).resolve().parents[2] / 'database/migrations/20261224_100_idx_stock_flow_daily.sql'
D1, D2, D3 = '2026-12-21', '2026-12-22', '2026-12-23'
CODES = [f'A{chr(65 + i // 26)}{chr(65 + i % 26)}A' for i in range(230)]


class Fake:
    """Stockbit's two lists in pages of 100: every code of `buy`, `sell` ({code: (value, lot, frequency)})."""
    def __init__(self, buy, sell):
        self.lists, self.asked, self.late, self.empty_once = {'top_buy': buy, 'top_sell': sell}, [], {}, set()

    def __call__(self, path):
        q = {k: v[0] for k, v in parse_qs(urlparse(path).query).items()}
        assert (urlparse(path).path, q['market_type'], q['investor_type']) == ('/order-trade/top-stock', 'MARKET_TYPE_REGULER', 'INVESTOR_TYPE_ALL')
        n, day = int(q['page']), q['start']
        self.asked.append((day, n))
        if self.late.get(n):                    # throttled: an answer without the date
            self.late[n] -= 1
            return {'data': {'response_info': {}}}
        data = {'response_info': {'start_date': day, 'end_date': day, 'page': Decimal(n)}}
        for side, rows in self.lists.items():
            part = list(rows.items())[(n - 1) * 100:n * 100]
            if (side, n) in self.empty_once:
                self.empty_once.discard((side, n)); part = []
            data[side] = [{'code': c, 'value': {'raw': Decimal(v)}, 'lot': {'raw': str(lot)}, 'frequency': {'raw': f} if f is not None else {}}
                          for c, (v, lot, f) in part]
        return {'data': data}


def market(n=230):
    return Fake({c: (1000 + i, 10, 3) for i, c in enumerate(CODES[:n])}, {c: (500, 5, 2) for c in CODES[1:n]})


def test_every_code_of_the_day_once_with_a_side_without_a_trade_at_zero():
    rows = t.fetch(market(), D3)
    assert len(rows) == 230 and rows[0] == (CODES[0], 1000, 0, 10, 0, 3, 0) and rows[1] == (CODES[1], 1001, 500, 10, 5, 3, 2)
    assert [r[0] for r in rows] == sorted(CODES)


def test_a_count_the_source_leaves_out_is_null_and_a_missing_value_refuses():
    fake = market(3); fake.lists['top_buy'][CODES[0]] = (1000, 10, None)
    assert t.fetch(fake, D3)[0][5] is None
    with pytest.raises(t.TradeFlowError, match='no value'):
        t.fetch(lambda path: _blank(fake(path)), D3)


def _blank(body):
    for r in body['data'].get('top_buy') or []:
        r['value'] = {'raw': ''}
    return body


def test_a_page_without_its_date_is_asked_again_and_gives_up_in_the_end():
    fake, slept = market(), []
    fake.late[2] = 2
    assert len(t.fetch(fake, D3, slept.append)) == 230 and slept == [3, 8]
    fake.late[2] = 99
    with pytest.raises(t.TradeFlowError, match='page 2: no answer'):
        t.fetch(fake, D3, slept.append)


def test_a_list_that_is_not_whole_refuses():
    twice = market(); twice.lists['top_buy'] = {**{c: (1, 1, 1) for c in CODES[:150]}}
    inner = twice.__call__
    def doubled(path):
        body = inner(path)
        if 'page=2' in path: body['data']['top_buy'][0]['code'] = CODES[0]
        return body
    with pytest.raises(t.TradeFlowError, match='twice in the list'):
        t.fetch(doubled, D3)
    hole = market(); hole.empty_once.add(('top_buy', 2))
    with pytest.raises(t.TradeFlowError, match='after a short page'):
        t.fetch(hole, D3)
    full = market(200); full.empty_once.add(('top_buy', 3))         # ended on a full page: asked once more, nothing there
    assert len(t.fetch(full, D3)) == 200 and full.asked.count((D3, 3)) >= 2
    with pytest.raises(t.TradeFlowError, match='an empty'):
        t.fetch(Fake({}, {}), D3)


@pytest.fixture()
def pg():
    if not URL:
        pytest.skip('UPDATER_TEST_POSTGRES_URL is not set')
    with psycopg.connect(URL, autocommit=True) as db:
        for name in ('"IDX_Stock_Flow_Daily"', '"IDX_Broker_Summary"', 'broker_summary_date_quality'):
            db.execute(f'DROP TABLE IF EXISTS public.{name} CASCADE')
        text = MIGRATION.read_text()                                 # the table as applied, without its catalog and grants
        db.execute(text[text.index('CREATE TABLE public."IDX_Stock_Flow_Daily"'):text.index('CREATE INDEX "IDX_Stock_Flow_Daily_trade_date_idx"')])
        db.execute('CREATE TABLE public.broker_summary_date_quality (trade_date date PRIMARY KEY)')
        db.execute('CREATE TABLE public."IDX_Broker_Summary" ("Date" date, "Symbol" text, "Broker" text, "Market Board" text, "Buy Value" numeric)')
        for d in ('2023-08-31', D1, D2, D3):
            db.execute('INSERT INTO public.broker_summary_date_quality VALUES (%s)', (d,))
        with db.cursor() as cur:
            cur.executemany('INSERT INTO public."IDX_Broker_Summary" VALUES (%s,%s,%s,%s,%s)',
                            [(d, c, 'YP', 'Regular', 1000 + i + (500 if i else 0)) for d in (D2, D3) for i, c in enumerate(CODES)]
                            + [(D3, CODES[0], 'YP', 'Nego', 777)])   # another board is not compared
        db.execute('''INSERT INTO public."IDX_Stock_Flow_Daily" (trade_date, ticker, buy_value, sell_value, buy_lots, sell_lots)
                      VALUES (%s, 'AAAA', 1, 1, 1, 1)''', (D1,))
        yield db


def test_the_dates_the_table_lacks_are_stored_whole_and_once(pg):
    events, fake = [], market()
    out = t.run(pg, fake, lambda e, **k: events.append((e, k)), sleep=lambda s: None)
    assert out == {'dates': [D2, D3], 'rows': 460, 'failed': {}, 'waiting': 0, 'not_in_broker': {}}   # not 2023-08-31: before the table
    got = pg.execute('''SELECT market_board, buy_value, sell_value, buy_lots, sell_lots, buy_freq, sell_freq, source_fetched_at IS NOT NULL
                        FROM public."IDX_Stock_Flow_Daily" WHERE trade_date = %s AND ticker = %s''', (D3, CODES[1])).fetchone()
    assert got == ('Regular', 1001, 500, 10, 5, 3, 2, True)
    assert [k['differ'] for e, k in events if e == 'trade_flow_stored'] == [0, 0]
    fake.asked.clear()
    assert t.run(pg, fake, lambda e, **k: None)['dates'] == [] and fake.asked == []                    # nothing missing: no ask


def test_a_date_that_is_not_whole_yet_is_not_stored_and_the_next_round_takes_it(pg):
    half, events = market(100), []
    out = t.run(pg, half, lambda e, **k: events.append(e), sleep=lambda s: None)
    assert out['dates'] == [] and set(out['failed']) == {D2, D3} and 'apart from the broker data' in out['failed'][D2]
    assert pg.execute('SELECT count(*) FROM public."IDX_Stock_Flow_Daily"').fetchone()[0] == 1 and events == ['trade_flow_failed'] * 2
    assert t.run(pg, market(), lambda e, **k: None)['dates'] == [D2, D3]


def test_a_code_the_broker_table_lacks_is_stored_and_named(pg):
    fake = market(); fake.lists['top_buy']['BUAT'] = (900, 9, 1)
    out = t.run(pg, fake, lambda e, **k: None)
    assert out['not_in_broker'] == {D2: ['BUAT'], D3: ['BUAT']} and out['rows'] == 462


def test_the_step_ends_after_three_failed_dates_in_a_row(pg):
    for k in range(5):
        pg.execute('INSERT INTO public.broker_summary_date_quality VALUES (%s)', (date(2026, 12, 24) + timedelta(days=k),))
    def refused(path):
        raise OSError('Stockbit authentication failed with HTTP 401')
    out = t.run(pg, refused, lambda e, **k: None)
    assert len(out['failed']) == t.MAX_FAILED and out['waiting'] == 4 and out['dates'] == []


def test_a_database_without_the_table_skips(pg):
    pg.execute('DROP TABLE public."IDX_Stock_Flow_Daily"')
    assert 'skipped' in t.run(pg, market(), lambda e, **k: None)
