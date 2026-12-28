"""The paper account's arithmetic, by hand and on many made-up trades."""
import random

import pytest

from app.engine import rules as R
from app.reading import OPS, plain, said, seconds_of, value_of


def candle(o, h, l, c):
    return {'open': o, 'high': h, 'low': l, 'close': c}


def test_one_percent_is_what_is_lost_at_the_stop_costs_included():
    q, risk, lev = R.sized(10_000, 1, 100, 98, 0, 5)
    assert risk == pytest.approx(100) and q == pytest.approx(100 / (2 + .198)) and lev == pytest.approx(q * 100 / 10_000)
    fees, usd, r = R.result('long', q, 100, 98, 0, risk)
    assert usd == pytest.approx(-100) and r == pytest.approx(-1) and fees == pytest.approx(.001 * q * 198)
    # a near stop means leverage, up to the most allowed; then less is at risk
    q, risk, lev = R.sized(10_000, 1, 100, 99.9, 0, 5)
    assert lev == pytest.approx(5 * 1) if q * 100 == pytest.approx(50_000) else lev < 5
    q, risk, lev = R.sized(10_000, 1, 100, 99.99, 30_000, 5)
    assert lev == pytest.approx(2) and risk < 100
    for balance, used, said_ in ((0, 0, 'used up'), (10_000, 50_000, 'whole leverage')):
        with pytest.raises(R.NotOpened, match=said_):
            R.sized(balance, 1, 100, 98, used, 5)


def test_a_candle_ends_a_trade_to_its_disadvantage():
    long, short = ('long', 98, 104), ('short', 102, 96)
    assert R.through(*long, candle(100, 101, 99, 100), False) is None
    assert R.through(*long, candle(100, 101, 97, 100), False) == (98, 'stop')
    assert R.through(*long, candle(100, 105, 99, 100), False) == (104, 'target')
    assert R.through(*long, candle(100, 105, 97, 100), False) == (98, 'stop')         # both touched: nobody knows which came first
    assert R.through(*long, candle(95, 99, 94, 96), False) == (95, 'gap')             # opened past the stop: worse than the stop
    assert R.through(*long, candle(106, 107, 105, 106), False) == (106, 'target')
    assert R.through(*short, candle(100, 103, 95, 100), False) == (102, 'stop')
    assert R.through(*short, candle(105, 106, 104, 105), False) == (105, 'gap')
    assert R.through('long', 98, None, candle(100, 500, 99, 400), False) is None
    assert R.past('long', 98, 98, 104) == 'stop' and R.past('short', 96, 102, 96) == 'target' and R.past('long', 100, 98, None) is None


def test_funding_is_paid_by_longs_above_zero():
    year = sum(R.funding('long', 2, 50, 10) for _ in range(12)) * 24 * 365
    assert year == pytest.approx(10) and R.funding('short', 2, 50, 10) == pytest.approx(-R.funding('long', 2, 50, 10)) and R.funding('long', 2, 50, None) == 0


def test_many_trades_never_lose_more_than_the_risk_but_through_a_gap():
    rnd = random.Random(7)
    for _ in range(3000):
        side, entry = rnd.choice(['long', 'short']), 10 ** rnd.uniform(-6, 5)
        d, far = R.sign(side), rnd.uniform(.003, .2)
        stop, target = entry * (1 - d * far), entry * (1 + d * far * rnd.uniform(.5, 4))
        q, risk, lev = R.sized(10_000, 1, entry, stop, 0, 5)
        assert risk <= 100 + 1e-9 and lev <= 5 + 1e-9
        p, first = entry, True
        while True:
            c = p * (1 + rnd.gauss(0, far / 3))
            k = candle(p, max(p, c) * (1 + rnd.random() * far / 5), min(p, c) * (1 - rnd.random() * far / 5), c)
            end = R.through(side, stop, target, k, first)
            if end:
                out, why = end
                assert k['low'] - 1e-12 <= out <= k['high'] + 1e-12
                r = R.result(side, q, entry, out, 0, risk)[2]
                assert why == 'gap' or r >= -1 - 1e-9
                assert (r > 0) <= (why == 'target')
                break
            p, first = c * (1 + rnd.choice([0, 0, 0, rnd.gauss(0, far / 4)])), False


def test_a_reading_of_a_sheet_is_the_value_a_condition_compares():
    f = {'tf': '1h', 'closed_at': 7200, 'candle': {'close': 9.5}, 'readings': {'rsi': {'rsi': {'kind': 'figure', 'v': 71, 'pct': 93}}, 'obv': {'obv': {'kind': 'running', 'change': -4, 'pct': 10}}, 'x': {'f': {'kind': 'flag', 'on': True, 'ago': 1}},
         'dv_ls_top': {'top': {'kind': 'figure', 'v': 60, 'pct': 99, 'late': 1}}}}
    w = lambda i, o=None, of='value': {'ticker': 'CRYPTO:BTC', 'timeframe': '1h', 'indicator': i, 'output': o, 'of': of, 'op': 'above', 'level': 40}
    assert [value_of(f, w('price')), value_of(f, w('rsi', 'rsi')), value_of(f, w('rsi', 'rsi', 'percentile')), value_of(f, w('obv', 'obv')), value_of(f, w('x', 'f')), value_of(f, w('dv_ls_top', 'top'))] == [
        (9.5, 7200), (71, 7200), (93, 7200), (-4, 7200), (1, 7200), (60, 3600)]
    assert value_of(f, w('gone', 'x')) is None
    assert [seconds_of(t) for t in ('5m', '1h', '4h', '1D')] == [300, 3600, 14400, 86400]
    assert [plain(v) for v in (.00000379, 48512.371, 105.0, -.25, 0.0, 1e9)] == ['0.00000379', '48512.4', '105', '-0.25', '0', '1000000000']
    assert OPS['crosses_above'](39, 41, 40) and not OPS['crosses_above'](41, 42, 40) and not OPS['crosses_above'](None, 41, 40) and OPS['crosses_below'](40, 39, 40)
    assert said(w('rsi', 'rsi', 'percentile')) == 'BTC 1h rsi above 40% of its 30 days' and said(w('price')) == 'BTC 1h price above 40'
