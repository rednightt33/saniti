"""EXEC-MCAP M3 rules without TradingView or a database (python3 -m pytest verification/mcap/test_m3_history_job.py,
with apps/idx-price-cron on PYTHONPATH): the period in force, the per-period check, the spike rule, TV_DAILY kept."""
import sys
from datetime import date, datetime, timezone
from decimal import Decimal
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parents[2] / "apps/idx-price-cron"))
sys.path.insert(0, str(Path(__file__).resolve().parent))

import m3_history_job as m  # noqa: E402


def ts(d):
    return datetime(d.year, d.month, d.day, tzinfo=timezone.utc).timestamp()


Q = [date(2025, 12, 31), date(2025, 9, 30), date(2025, 6, 30)]


def quote(fq_shares=(100, 100, 100), fq_caps=(1000, 1000, 1000), fy_shares=(100,), fy_float=(40,), fy_caps=(1000,)):
    return {"fiscal_period_end_fq_h": [ts(d) for d in Q], "total_shares_outstanding_fq_h": list(fq_shares),
            "market_cap_basic_fq_h": list(fq_caps), "fiscal_period_end_fy_h": [ts(date(2025, 12, 31))],
            "total_shares_outstanding_fy_h": list(fy_shares), "float_shares_outstanding_fy_h": list(fy_float),
            "market_cap_basic_fy_h": list(fy_caps)}


BARS = {d: 10 for d in Q} | {date(2026, 1, 5): 12, date(2025, 7, 1): 10}
STORED = [(date(2025, 7, 1), 10, None), (date(2026, 1, 5), 12, None), (date(2025, 1, 2), 9, None)]


def test_a_day_takes_the_newest_period_and_a_quarter_wins_a_tie():
    on = m.InForce([(date(2025, 12, 31), 1, "FY"), (date(2025, 12, 31), 2, "FQ"), (date(2025, 9, 30), 3, "FQ")])
    assert on(date(2026, 1, 5))[1:] == (2, "FQ")
    assert on(date(2025, 10, 1))[1:] == (3, "FQ")
    assert on(date(2025, 9, 29)) is None


def test_matching_periods_give_market_cap_and_free_float():
    plan = m.plan_stock("X", quote(), BARS, STORED)
    rows = {r[0]: r for r in plan["rows"]}
    assert rows[date(2026, 1, 5)][1:3] == (Decimal(1200), "TV_FQ_HISTORY")      # 12 x 100 since 2025-12-31
    assert rows[date(2026, 1, 5)][3:] == (Decimal("40.0000"), "TV_FY_HISTORY")
    assert rows[date(2025, 7, 1)][1] == Decimal(1000)                            # the 2025-06-30 quarter
    assert rows[date(2025, 1, 2)][1:] == (None, None, None, None)               # before any period
    assert plan["accepted"]


def test_a_period_off_its_own_market_cap_leaves_its_days_empty():
    plan = m.plan_stock("X", quote(fq_caps=(1000, 1000, 3000), fy_caps=(1000,)), BARS, STORED)
    rows = {r[0]: r for r in plan["rows"]}
    assert rows[date(2025, 7, 1)][1] is None                                     # 2025-06-30 failed: no stand-in
    assert plan["summary"]["bad_days"] == 1
    assert rows[date(2026, 1, 5)][1] == Decimal(1200)


def test_a_failed_quarter_gives_way_to_the_year_of_the_same_end():
    plan = m.plan_stock("X", quote(fq_caps=(5000, 1000, 1000)), BARS, STORED)
    rows = {r[0]: r for r in plan["rows"]}
    assert rows[date(2026, 1, 5)][1:3] == (Decimal(1200), "TV_FY_HISTORY")


def test_a_single_wrong_quarter_between_agreeing_neighbours_is_a_spike():
    history = [{"period_end": Q[2], "period_type": "FQ", "shares_outstanding": Decimal(76)},
               {"period_end": Q[1], "period_type": "FQ", "shares_outstanding": Decimal(4)},
               {"period_end": Q[0], "period_type": "FQ", "shares_outstanding": Decimal(76)}]
    assert m.share_spikes(history) == {("FQ", Q[1])}
    step = [dict(r, shares_outstanding=v) for r, v in zip(history, (Decimal(76), Decimal(150), Decimal(150)))]
    assert m.share_spikes(step) == set()                                         # a rights issue is a step


def periods(*counts, fy=()):
    """FQ rows of consecutive quarter ends (oldest first) with these counts; fy: (index, count) year rows on those ends"""
    ends = [date(2023 + (3 * k + 2) // 12, (3 * k + 2) % 12 + 1, 28) for k in range(len(counts))]
    rows = [{"period_end": e, "period_type": "FQ", "shares_outstanding": Decimal(str(c))} for e, c in zip(ends, counts)]
    rows += [{"period_end": ends[k], "period_type": "FY", "shares_outstanding": Decimal(str(c))} for k, c in fy]
    return ends, rows


def test_a_wrong_run_between_agreeing_neighbours_is_rejected_check_a01():
    """EXEC-MCAP check A-01 (ERRORS M724): half the count after a 2:1 split (exactly 50 %, which the > 50 % rule let
    through), two periods after a 10:9 bonus (x0.53, a quarter and the year of one end), a 15 % dip; a run longer than
    a year, a step and small drift are kept"""
    ends, rows = periods(2.70, 1.35, 2.70, 2.70)                                     # ALDO: exactly half
    assert m.share_spikes(rows) == {("FQ", ends[1])}
    ends, rows = periods(14.13, 14.13, 7.436, 7.436, 14.13, fy=((3, 7.436),))       # SGER: two ends, FQ and FY
    assert m.share_spikes(rows) == {("FQ", ends[2]), ("FQ", ends[3]), ("FY", ends[3])}
    ends, rows = periods(100, 85, 100)
    assert m.share_spikes(rows) == {("FQ", ends[1])}
    assert m.share_spikes(periods(100, 50, 50, 50, 50, 50, 100)[1]) == set()        # five ends: longer than a year
    assert m.share_spikes(periods(100, 130, 130, 130)[1]) == set()                   # a rights issue: a step
    assert m.share_spikes(periods(100, 101, 102, 103, 104)[1]) == set()             # small issues add up
    assert m.share_spikes(periods(100, 108, 100)[1]) == set()                        # under 10 %: kept
    # re-check agents_20261215-mcap-r1 R5-N2: SGER's stored quarters (millions), 2022-03 .. 2023-06, the year 2022 on its
    # quarter's end, today's count 15,587: the two 7,435 runs are wrong, the 14,130 between them is right
    ends, rows = periods(14127, 7435, 14130, 7435, 7435, 15587, fy=((3, 7435),))
    assert m.share_spikes(rows, Decimal(15587)) == {("FQ", ends[1]), ("FQ", ends[3]), ("FY", ends[3]), ("FQ", ends[4])}
    # an alternating series is judged from today's basis: the counts off it, not the ones that match it (the oldest has
    # no older count to come back to, so it cannot be told from a real change and is kept)
    ends, rows = periods(1277, 2129, 1277, 2129, 1277, 2129)
    assert m.share_spikes(rows, Decimal(2129)) == {("FQ", ends[2]), ("FQ", ends[4])}
    # today's count on another definition (BUKA: with treasury shares) is not a wrong run of the quarters
    ends, rows = periods(103122, 102431, 97563, 94508, 92971, 92160, 92971, 91834)
    assert m.share_spikes(rows, Decimal(103167)) == set()
    # LPCK: a rights issue (2,708 to 5,135 million) with one wrong quarter and year back on the old count: that one only
    ends, rows = periods(2708, 2708, 5135, 5135, 2680, 5135, 5135, 5135, fy=((4, 2680),))
    assert m.share_spikes(rows, Decimal(5135)) == {("FQ", ends[4]), ("FY", ends[4])}
    # a wrong year beside a right quarter of the same end is rejected alone
    ends, rows = periods(100, 100, 100, fy=((1, 60),))
    assert m.share_spikes(rows, Decimal(100)) == {("FY", ends[1])}
    ends, rows = periods(100, 100, 50)                                               # the newest period: today's count
    assert m.share_spikes(rows) == set() and m.share_spikes(rows, Decimal(100)) == {("FQ", ends[2])}
    assert m.share_spikes(rows, Decimal(50)) == set()                                # a real halving stays


def test_the_daily_count_closes_the_series_in_plan_stock():
    q = quote(fq_shares=(50, 100, 100), fq_caps=(500, 1000, 1000)) | {"total_shares_outstanding_calculated": 100}
    plan = m.plan_stock("X", q, BARS, STORED)
    rows = {r[0]: r for r in plan["rows"]}
    assert rows[date(2026, 1, 5)][1:3] == (Decimal(1200), "TV_FY_HISTORY")           # the year of the same end, not the quarter


def test_a_failed_year_blocks_an_older_year_free_float():
    q = quote(fy_caps=(9000,))
    q["fiscal_period_end_fy_h"].append(ts(date(2024, 12, 31)))
    q["total_shares_outstanding_fy_h"].append(100)
    q["float_shares_outstanding_fy_h"].append(30)
    q["market_cap_basic_fy_h"].append(None)                                      # unchecked older year
    plan = m.plan_stock("X", q, BARS, STORED)
    rows = {r[0]: r for r in plan["rows"]}
    assert rows[date(2026, 1, 5)][3] is None
    assert rows[date(2025, 7, 1)][3] == Decimal("30.0000")


def test_a_daily_value_is_never_planned_over():
    plan = m.plan_stock("X", quote(), BARS, [(date(2026, 1, 5), 12, "TV_DAILY")])
    assert plan["rows"] == []
