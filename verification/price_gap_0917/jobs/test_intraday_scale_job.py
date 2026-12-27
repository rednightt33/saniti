"""ERRORS M1477, UD669: which bars of a session are put on the daily scale (made-up prices)."""
import sys
from decimal import Decimal as D
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parent))
from intraday_scale_job import judge, plan_session  # noqa: E402

DAY = (D(110), D(100), D(104))                                  # the daily high, low, close
bar = lambda o, h, l, c, k=1: tuple(D(x) / k for x in (o, h, l, c)) + (D(1000) * k,)   # noqa: E731
RIGHT = [bar(100, 106, 100, 105), bar(105, 110, 104, 108), bar(108, 109, 103, 104)]
HALF = [bar(100, 106, 100, 105, 2), bar(105, 110, 104, 108, 2), bar(108, 109, 103, 104, 2)]
at = lambda bars, hours=range(9, 20): [(h, *b) for h, b in zip(hours, bars)]   # noqa: E731


def plan(**series):
    verdict, factor, moved = plan_session(DAY, {k.strip('_'): v for k, v in series.items()})
    return verdict, factor, {tf: {i: tuple(map(float, b)) for i, b in m.items()} for tf, m in moved.items()}


def right(*picked):
    return {i: tuple(map(float, RIGHT[i])) for i in picked}


def test_a_whole_session_on_another_scale():
    assert plan(_1h=at(HALF), _5m=at([*RIGHT[:2], *RIGHT[1:]])) == ('rescale', 2.0, {'1h': right(0, 1, 2)})


def test_a_session_that_changes_scale_from_one_bar_to_the_next():
    assert plan(_1h=at([RIGHT[0], *HALF[1:]])) == ('rescale', 2.0, {'1h': right(1, 2)})
    assert plan(_1h=at([HALF[0], *RIGHT[1:]])) == ('rescale', 2.0, {'1h': right(0)})           # its last bar is right


def test_a_bar_that_changes_scale_inside_itself_is_built_again_from_the_shorter_bars():
    hours = [RIGHT[0], RIGHT[1], HALF[2]]
    long = [(9, *RIGHT[0]), (10, D(105), D(110), D('51.5'), D(52), D(3000))]                    # 10:00 joins 10 and 11
    assert plan(_1h=at(hours), _4h=long) == ('rescale', 2.0, {'1h': right(2), '4h': {1: (105, 110, 103, 104, 2000)}})
    other = [long[0], (10, D(105), D(110), D(51), D(52), D(3000))]                              # not the sum of its hours
    assert plan(_1h=at(hours), _4h=other)[0] == 'factors_differ' or plan(_1h=at(hours), _4h=other)[0] == 'bar_fits_neither'


def test_what_is_not_written():
    assert plan(_1h=at(RIGHT))[0] == 'same'
    assert plan(_1h=at([bar(100, 106, 100, 105, 3), *HALF[1:]]))[0] == 'bar_fits_neither'
    assert plan(_1h=at(HALF), _4h=at([tuple(x / D('1.5') for x in b) for b in RIGHT]))[0] == 'factors_differ'
    wide = (D(110), D(50), D(104))                              # a day so wide that a bar fits on both scales
    assert plan_session(wide, {'1h': at([bar(100, 106, 100, 105, 2), *HALF[1:]])})[0] == 'bar_fits_both'
    assert plan(_1h=at(HALF[:2]))[0] in ('bar_fits_neither', 'close_differs')      # its last bars are missing


def test_a_small_factor_moves_the_whole_session_and_never_a_part_of_it():
    """At a few percent a bar inside a wide day fits on both scales: the session's own high, low and close decide."""
    off = [tuple(x / D('1.04') for x in b[:4]) + (b[4] * D('1.04'),) for b in RIGHT]
    verdict, factor, moved = plan(_1h=at(off))
    assert verdict == 'rescale' and abs(factor - 1.04) < 1e-9 and list(moved['1h']) == [0, 1, 2]
    assert plan(_1h=at([off[0], bar(102, 104, 101, 103), off[2]]))[0] == 'bar_fits_both'


def test_the_brokers_average_price_says_which_candle_is_off():
    """ERRORS M1477's correction: PUDP 2024-06-28 had daily 200, 100, 200 and its intraday bars at 200."""
    days = lambda last: [(str(i), 200.0, 200.0 * x) for i, x in enumerate((1.0, 1.01, 0.99, 1.0, 1.0, 1.005))] + [last]   # noqa: E731
    assert judge(days(('6', 100.0, 200.0)), 0.5) == 'daily_is_off'
    assert judge(days(('6', 200.0, 201.0)), 20.0) == 'intraday_is_off'
    before_a_rights_issue = [(d, p * 0.56, v) for d, p, v in days(('6', 200.0, 200.0))]            # the brokers' price is not adjusted
    assert judge(before_a_rights_issue, 1.74) == 'intraday_is_off'
    assert judge(days(('6', 196.0, 200.0)), 0.96) == 'judge_unclear'                                # half way between the two
    assert judge(days(('6', 200.0, None)), 2.0) == 'judge_unclear' and judge(days(('6', 1.0, 1.0))[-2:], 2.0) == 'judge_unclear'
