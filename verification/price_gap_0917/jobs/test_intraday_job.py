"""The decision of intraday_job.py per series (UPDATE_TABLE.md part C): which stored bars are multiplied, and when a
series is left alone. Run: python3 -m pytest verification/price_gap_0917/jobs/test_intraday_job.py"""
from decimal import Decimal

from intraday_job import multiplied, plan_series

F = 0.6                                                    # TradingView's price = stored price * 0.6 before the action


def bar(c, v=1000.0):
    return (c, c + 5, c - 5, c, v)


def scaled(b, f=F):
    return tuple(x * f for x in b[:4]) + (b[4] / f,)


def series(n_beyond=3, n_old=5, n_new=4, overlap_new=0):
    """Stored bars 0..: `n_beyond` older than TradingView's first bar, `n_old` old-scale bars TradingView still gives
    (the last `overlap_new` of them already on the new scale: the loader's later windows), then `n_new` new-scale bars."""
    stored, fetched, t = {}, {}, 0
    for _ in range(n_beyond):
        stored[t] = bar(1000 + t); t += 1
    for k in range(n_old):
        b = bar(1000 + t)
        fetched[t] = scaled(b)
        stored[t] = scaled(b) if k >= n_old - overlap_new else b
        t += 1
    for _ in range(n_new):
        stored[t] = fetched[t] = bar(600 + t); t += 1
    return stored, fetched


def test_old_bars_within_reach_give_the_factor_and_the_bars_beyond_are_multiplied():
    stored, fetched = series()
    plan = plan_series(stored, fetched)
    assert plan['verdict'] == 'rescale' and abs(plan['factor'] - F) < 1e-12
    assert plan['multiply'] == [0, 1, 2] and plan['beyond_reach'] == 3 and plan['old'] == 5
    assert plan['old_first'] == 3 and plan['old_last'] == 7


def test_a_series_on_one_scale_is_written_as_a_loader_run_would():
    stored, fetched = series(n_beyond=0, n_old=0)
    fetched[99] = bar(700)                                 # a bar the table does not have yet
    plan = plan_series(stored, fetched)
    assert plan['verdict'] == 'same' and plan['multiply'] == [] and plan['factor'] is None and plan['new_bars'] == 1


def test_bars_already_on_the_new_scale_before_the_action_are_not_multiplied():
    stored, fetched = series(overlap_new=2)                # two bars just before the action came from a later window
    plan = plan_series(stored, fetched)
    assert plan['verdict'] == 'rescale' and plan['old'] == 3 and plan['multiply'] == [0, 1, 2]


def test_a_series_whose_stored_bars_all_end_before_the_action_is_rescaled():
    stored, fetched = series(n_new=0)                      # the loader refused the stock since its action
    fetched.update({20: bar(650), 21: bar(655)})
    plan = plan_series(stored, fetched)
    assert plan['verdict'] == 'rescale' and plan['new_bars'] == 2 and plan['multiply'] == [0, 1, 2]


def test_two_ratios_stop_the_series():
    stored, fetched = series()
    fetched[5] = scaled(stored[5], 0.5)
    assert plan_series(stored, fetched)['verdict'] == 'prices_not_on_one_factor'


def test_a_volume_off_the_factor_stops_the_series():
    stored, fetched = series()
    fetched[4] = fetched[4][:4] + (stored[4][4],)          # the price was converted, the volume was not
    assert plan_series(stored, fetched)['verdict'] == 'volume_not_on_the_factor'


def test_bars_beyond_reach_are_not_judged_without_old_bars_in_reach():
    stored, fetched = series(n_old=0)
    assert plan_series(stored, fetched)['verdict'] == 'beyond_reach_unknown'


def test_bars_beyond_reach_need_the_oldest_common_bars_on_the_old_scale():
    stored, fetched = series()
    stored[3] = fetched[3]                                 # the oldest bar both have is already on the new scale
    assert plan_series(stored, fetched)['verdict'] == 'oldest_common_bars_not_old'


def test_a_stored_bar_tradingview_dropped_follows_its_part_of_the_series():
    stored, fetched = series()
    del fetched[5]                                         # in the old part, before the first new-scale bar: multiplied
    plan = plan_series(stored, fetched)
    assert plan['verdict'] == 'rescale' and plan['multiply'] == [0, 1, 2, 5] and plan['absent_old'] == 1
    del fetched[10]                                        # in the new part: left as it is
    plan = plan_series(stored, fetched)
    assert plan['multiply'] == [0, 1, 2, 5] and plan['absent_new'] == 1
    stored, fetched = series(n_beyond=0, n_old=6, n_new=3)   # bars 0-5 old, 6-8 new
    stored[2] = fetched[2]                                 # one bar inside the old part is already on the new scale
    stored[3.5] = bar(1003)                                # dropped by TradingView between that bar and an old one
    assert plan_series(stored, fetched)['verdict'] == 'absent_bars_unclear'


def test_too_few_old_bars_and_empty_inputs():
    stored, fetched = series(n_beyond=0, n_old=2)
    assert plan_series(stored, fetched)['verdict'] == 'too_few_old_bars'
    assert plan_series({}, fetched)['verdict'] == 'not_stored'
    assert plan_series(stored, {})['verdict'] == 'no_bars'


def test_multiplied_values_keep_the_tables_eight_decimals():
    o, h, l, c, v = multiplied((Decimal('4100'), Decimal('4125'), Decimal('4075'), Decimal('4100'), Decimal('21800')), 0.967741935483871)
    assert (o, h, l, c) == (Decimal('3967.74193548'), Decimal('3991.93548387'), Decimal('3943.54838710'), Decimal('3967.74193548'))
    assert v == Decimal('22526.66666667')
    assert multiplied((Decimal('1'), Decimal('1'), Decimal('1'), Decimal('1'), None), 0.5)[4] is None
