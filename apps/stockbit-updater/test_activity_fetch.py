"""Test 1 of EXEC-STOCKBIT-ACTIVITY: the fetch by broker against a fake Stockbit (no network, no database)."""
from __future__ import annotations

import sys
from decimal import Decimal
from pathlib import Path
from urllib.parse import parse_qs, urlparse

import pytest

sys.path.insert(0, str(Path(__file__).parent))  # apps/stockbit-updater
import activity_fetch as af  # noqa: E402

DAY = '2026-12-11'


def item(sym, broker, value, lot, avg, freq, day=DAY):
    return {'stock_code': sym, 'broker_code': broker, 'date': day, 'value': value, 'lot': lot, 'avg_price': avg, 'freq': freq}


class Fake:
    """filters: {(broker, inv, board): [page1 {'buy': [...], 'sell': [...]}, page2 ...]}; throttle: {(broker, inv, board): n}
    answers the first n asks of that filter without the date."""

    def __init__(self, brokers, filters=None, throttle=None):
        self.brokers, self.filters, self.throttle, self.paths = brokers, filters or {}, dict(throttle or {}), []

    def __call__(self, path):
        self.paths.append(path)
        u = urlparse(path)
        q = {k: v[0] for k, v in parse_qs(u.query).items()}
        if u.path.endswith('/brokers'):
            page, limit = int(q['page']), int(q['limit'])
            return {'data': [{'code': c} for c in self.brokers[(page - 1) * limit: page * limit]]}
        key = (q['broker_code'], q['investor_type'].split('_')[-1], q['market_board'].split('_')[-1])
        if self.throttle.get(key, 0) > 0:
            self.throttle[key] -= 1
            return {'data': {'from': '', 'to': '', 'broker_activity_transaction': {'brokers_buy': [], 'brokers_sell': []}}}
        pages = self.filters.get(key, [{'buy': [], 'sell': []}])
        p = pages[int(q['page']) - 1]
        return {'data': {'from': DAY, 'to': DAY, 'broker_code': key[0],
                         'broker_activity_transaction': {'brokers_buy': p['buy'], 'brokers_sell': p['sell']}}}


def run(fake, symbols=('AAAA', 'BBBB'), long_codes=True, waits=(1, 1, 1)):
    slept = []
    a = af.ActivityDay(fake, workers=2, waits=waits, sleep=slept.append)
    out = a.fetch_date(DAY, list(symbols), long_codes=long_codes)
    return (*out, slept, a)


def test_rows_by_symbol_in_cols_order_with_net_and_the_payload_shape_upload_day_reads():
    f = Fake(['YP', 'CC'], {('YP', 'DOMESTIC', 'REGULER'): [{'buy': [item('AAAA', 'YP', 1000, 10, 100, 3)],
                                                             'sell': [item('AAAA', 'YP', 400, 4, Decimal('100.5'), 1)]}],
                            ('CC', 'FOREIGN', 'NEGO'): [{'buy': [], 'sell': [item('AAAA', 'CC', 600, 6, 100, 2)]}]})
    syms, payloads, stats, slept, _ = run(f)
    assert syms == ['AAAA', 'BBBB'] and [len(p['rows']) for p in payloads] == [2, 0]
    assert set(payloads[0]) == {'rows', 'issues', 'filters', 'checked_at'}
    yp = [r for r in payloads[0]['rows'] if r[2] == 'YP'][0]
    assert yp == (DAY, 'AAAA', 'YP', 'Domestic', 'Regular', Decimal(1000), Decimal(400), Decimal(600), Decimal(10), Decimal(4),
                  Decimal(6), Decimal(100), Decimal('100.5'), 3, 1)
    cc = [r for r in payloads[0]['rows'] if r[2] == 'CC'][0]
    assert cc[3:5] == ('Foreign', 'Nego') and cc[5] == 0 and cc[11] is None and cc[12] == 100 and cc[7] == -600
    assert stats['filters'] == 12 and stats['throttled'] == 0 and not slept
    assert payloads[0]['issues'] == []              # 1000 bought = 400 + 600 sold, frequency 3 = 1 + 2


def test_a_throttled_filter_is_asked_again_and_then_used():
    f = Fake(['YP'], {('YP', 'DOMESTIC', 'REGULER'): [{'buy': [item('AAAA', 'YP', 5, 1, 5, 1)], 'sell': []}]},
             throttle={('YP', 'DOMESTIC', 'REGULER'): 2})
    syms, payloads, stats, slept, _ = run(f)
    assert stats['throttled'] == 2 and slept == [1, 1] and payloads[0]['rows'][0][5] == 5


def test_a_filter_never_answered_stops_the_date_naming_it():
    f = Fake(['YP'], throttle={('YP', 'FOREIGN', 'TUNAI'): 99})
    with pytest.raises(af.ActivityError, match=r'YP/FOREIGN/TUNAI page 1: not answered after 4 asks'):
        run(f)


def test_a_filter_with_no_trades_is_an_answer_not_a_throttle():
    f = Fake(['YP'])
    syms, payloads, stats, slept, _ = run(f)
    assert stats['throttled'] == 0 and all(not p['rows'] for p in payloads)


def test_pages_are_read_until_a_short_one():
    full = [item(f'A{n:03d}', 'YP', 1, 1, 1, 1) for n in range(1000)]
    f = Fake(['YP'], {('YP', 'DOMESTIC', 'REGULER'): [{'buy': full, 'sell': []}, {'buy': [item('AAAA', 'YP', 7, 1, 7, 1)], 'sell': []}]})
    syms, payloads, stats, slept, _ = run(f, symbols=['AAAA'], long_codes=False)
    assert payloads[0]['rows'][0][5] == 7 and stats['requests'] == 1 + 6 + 1


def test_symbols_outside_the_round_are_dropped_and_long_codes_kept():
    f = Fake(['YP'], {('YP', 'DOMESTIC', 'REGULER'): [{'buy': [item('PLAS', 'YP', 1, 1, 1, 1), item('BBCA-W', 'YP', 2, 1, 2, 1),
                                                               item('AAAA', 'YP', 3, 1, 3, 1)], 'sell': []}]})
    syms, payloads, stats, *_ = run(f, symbols=['AAAA'])
    assert syms == ['AAAA', 'BBCA-W'] and stats['dropped_symbols'] == ['PLAS'] and stats['long_codes'] == 1
    syms, payloads, stats, *_ = run(f, symbols=['AAAA'], long_codes=False)
    assert syms == ['AAAA'] and stats['dropped_symbols'] == ['BBCA-W', 'PLAS']


@pytest.mark.parametrize('bad, message', [
    (item('AAAA', 'ZZ', 1, 1, 1, 1), 'identity mismatch'),
    (item('AAAA', 'YP', 1, 1, 1, 1, day='2026-12-10'), 'identity mismatch'),
    (item('AAAA', 'YP', -1, 1, 1, 1), 'negative source numeric'),
    (item('AAAA', 'YP', 1, 1, 1, Decimal('1.5')), 'fractional frequency'),
    (item('AAAA', 'YP', 'x', 1, 1, 1), 'is not a number'),
])
def test_rows_that_fail_a_check_stop_the_date(bad, message):
    f = Fake(['YP'], {('YP', 'DOMESTIC', 'REGULER'): [{'buy': [bad], 'sell': []}]})
    with pytest.raises(af.ActivityError, match=message):
        run(f)


def test_a_conflicting_duplicate_stops_the_date_and_an_equal_one_is_kept_once():
    same = item('AAAA', 'YP', 1, 1, 1, 1)
    f = Fake(['YP'], {('YP', 'DOMESTIC', 'REGULER'): [{'buy': [same, dict(same)], 'sell': []}]})
    assert len(run(f)[1][0]['rows']) == 1
    f = Fake(['YP'], {('YP', 'DOMESTIC', 'REGULER'): [{'buy': [same, item('AAAA', 'YP', 2, 1, 1, 1)], 'sell': []}]})
    with pytest.raises(af.ActivityError, match='conflicting duplicate'):
        run(f)


def test_a_missing_average_and_an_imbalance_are_issues_kept_with_the_rows():
    f = Fake(['YP'], {('YP', 'DOMESTIC', 'REGULER'): [{'buy': [item('AAAA', 'YP', 10, 1, None, 1)], 'sell': []}]})
    issues = run(f)[1][0]['issues']
    assert [i['issue'] for i in issues] == ['missing average on positive trade (buy)', 'raw API aggregate imbalance retained']


def test_the_broker_directory_is_read_page_by_page_and_checked():
    f = Fake([f'{chr(65 + n // 26)}{chr(65 + n % 26)}' for n in range(230)])
    assert len(af.ActivityDay(f).brokers()) == 230
    with pytest.raises(af.ActivityError, match='invalid code'):
        af.ActivityDay(Fake(['Y'])).brokers()
