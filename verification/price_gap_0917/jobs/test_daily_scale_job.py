"""ERRORS M1499, UD672: which daily candle is written again, from two sources that must agree (made-up prices)."""
import sys
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parent))
from daily_scale_job import plan_day  # noqa: E402

DAY = (105.0, 95.0, 100.0)                                     # the stored daily high, low, close
at = lambda k: tuple(x * k for x in DAY)   # noqa: E731
lots = lambda *r: [(f'2024-06-{20 + i}', x) for i, x in enumerate(r)]   # noqa: E731
D = '2024-06-23'                                               # the fourth of the days


def test_a_day_adjusted_twice_is_written_with_the_factor_both_sources_give():
    assert plan_day(DAY, D, at(2), lots(2, 2, 2, 4, 2, 2)) == ('rescale', 2.0)
    assert plan_day(DAY, D, at(1.3), lots(1.3, 1.3001, 1.3, 1.69, 1, 1)) == ('rescale', 1.3)        # the ex date is the next day


def test_two_days_side_by_side_are_no_measure_for_each_other():
    days = lots(1.0568, 1.0568, 1.1168, 1.1168, 1.0568, 1.0568)
    assert plan_day(DAY, D, at(1.05677), days, ['2024-06-22'])[0] == 'rescale'
    assert plan_day(DAY, D, at(1.05677), lots(1.0568, 1.1168, 1.1168, 1.1168, 1.0568, 1.0568))[0] == 'volume_says_otherwise'      # not listed: a measure


def test_what_is_left_as_it_is():
    assert plan_day(DAY, D, at(1), lots(2, 2, 2, 2, 2, 2))[0] == 'same'
    assert plan_day(DAY, D, None, lots(2, 2, 2, 4, 2, 2))[0] == 'no_intraday'
    assert plan_day(DAY, D, (210.0, 190.0, 205.0), lots(2, 2, 2, 4, 2, 2))[0] == 'intraday_not_on_one_factor'
    assert plan_day(DAY, D, at(2), lots(1, 1, 1, 1, 1, 1))[0] == 'volume_says_otherwise'            # the intraday candles are off (M1477)
    assert plan_day(DAY, D, at(2), lots(1, 3, 2, 4, 5, 9))[0] == 'no_lots'                          # the call-auction board: no steady ratio
    assert plan_day(DAY, D, at(2), lots(1, 1, 1, 2, 2, 2))[0] == 'ratio_stays'                      # the days after stand there too
