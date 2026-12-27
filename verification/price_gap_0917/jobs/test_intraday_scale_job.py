"""ERRORS M1477, UD669: which bars of a session are put on the daily scale (made-up prices)."""
import sys
from decimal import Decimal as D
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parent))
from intraday_scale_job import plan_session  # noqa: E402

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
