import io
import os
import unittest
from contextlib import redirect_stderr
from datetime import date, datetime, time, timedelta, timezone
from zoneinfo import ZoneInfo

from price_update import (
    SCALE_CHECK_BARS,
    ScaleVerdict,
    fetch_worker,
    scale_break,
    scale_break_changes,
    FetchOutcome,
    validate_price_row,
    request_symbol,
    frame,
    MarketSchedule,
    Symbol,
    bulk_upsert_prices,
    candle_for_target,
    monitoring_records,
    latest_completed_session,
    notify_telegram_monitor,
    prepare_feature04_monitoring,
    seal_feature04_monitoring,
    previous_weekday,
    process_exit_code,
    resolve_mode,
    resolve_trigger_source,
    run_entrypoint,
)
from unittest.mock import patch
from recovery_window import (
    calendar_window, correction_target_dates, index_calendar, recovery_targets, refill_sessions, short_sessions,
)
import price_update


JAKARTA = ZoneInfo("Asia/Jakarta")


def symbol(ordinal: int, ticker: str, asset_type: str = "stock") -> Symbol:
    return Symbol(ordinal, ticker, ticker, f"IDX:{ticker}", "IDX", asset_type)


class PriceUpdateTests(unittest.TestCase):
    def test_recovery_window_includes_five_observed_sessions(self):
        observed = [date(2026, 9, day) for day in (7, 8, 9, 10, 11)]
        self.assertEqual(
            correction_target_dates(observed, date(2026, 9, 14), 5),
            observed + [date(2026, 9, 14)],
        )
        self.assertEqual(
            correction_target_dates(observed, date(2026, 9, 11), 5), observed
        )

    def test_a_calendar_session_without_any_stored_row_is_a_recovery_target(self):
        # ERRORS M238: 2026-09-17/18 had no stored row, so the stored-dates window never named them
        calendar = [date(2026, 9, d) for d in (11, 14, 15, 16, 17, 18)]
        observed = [date(2026, 9, d) for d in (10, 11, 14, 15, 16)]
        window = calendar_window(calendar, date(2026, 9, 18), 5)
        self.assertEqual(window, [date(2026, 9, d) for d in (14, 15, 16, 17, 18)])
        self.assertEqual(
            recovery_targets(observed, calendar, date(2026, 9, 18), 5),
            [date(2026, 9, d) for d in (10, 11, 14, 15, 16, 17, 18)],
        )

    def test_short_sessions_are_the_old_ones_below_the_share_of_the_median(self):
        calendar = [date(2026, 9, d) for d in (1, 2, 3, 4, 7, 8, 9, 10)]
        counts = {day: 830 for day in calendar}
        counts[date(2026, 9, 2)] = 0          # a wholly missing session
        counts[date(2026, 9, 3)] = 400        # half missing
        counts[date(2026, 9, 4)] = 815        # a normal day without some illiquid stocks
        counts[date(2026, 9, 9)] = 0          # missing but inside the correction window: the recovery writes it
        window = {date(2026, 9, 9), date(2026, 9, 10)}
        self.assertEqual(
            short_sessions(calendar, counts, window),
            [(date(2026, 9, 2), 0, 830), (date(2026, 9, 3), 400, 830)],
        )
        self.assertEqual(short_sessions([], counts, window), [])

    def test_the_audit_refills_short_window_sessions_except_the_latest(self):
        calendar = [date(2026, 9, d) for d in (1, 2, 3, 4, 7, 8, 9, 10)]
        counts = {day: 830 for day in calendar}
        counts[date(2026, 9, 2)] = 0      # old: reported, not refilled
        counts[date(2026, 9, 8)] = 0      # inside the window: refilled
        counts[date(2026, 9, 10)] = 100   # the latest session: the recovery run itself takes it
        window = set(calendar_window(calendar, date(2026, 9, 10), 3))
        self.assertEqual(refill_sessions(calendar, counts, window, date(2026, 9, 10)), [date(2026, 9, 8)])

    def test_the_session_audit_follows_only_a_scheduled_recovery(self):
        calls = []
        cases = [(["price_update.py", "--mode", "recovery"], 1),
                 (["price_update.py", "--mode", "recovery", "--target-date", "2026-09-17"], 0),
                 (["price_update.py", "--mode", "recovery", "--dry-run"], 0),
                 (["price_update.py", "--mode", "daily"], 0)]
        for argv, expected in cases:
            calls.clear()
            with patch("sys.argv", argv), patch.object(price_update, "main", return_value=0), \
                    patch.dict(os.environ, {"DATABASE_URL": "postgresql://x"}), \
                    patch("recovery_window.audit_sessions", side_effect=lambda url: calls.append(url) or 0):
                self.assertEqual(price_update.main_with_session_audit(), 0)
            self.assertEqual(len(calls), expected, argv)

    def test_index_calendar_takes_the_first_index_that_answers_up_to_the_latest_session(self):
        first, second, third = symbol(1, "IHSG", "index"), symbol(2, "LQ45", "index"), symbol(3, "IDX30", "index")

        def fetch(sym, bars):
            if sym is first:
                raise TimeoutError("no answer")
            if sym is third:   # answers, but only with a candle after the latest completed session
                return [{"date": date(2026, 9, 21)}]
            return [{"date": date(2026, 9, d)} for d in (16, 17, 18, 21)]

        with redirect_stderr(io.StringIO()), patch("builtins.print"):
            self.assertEqual(
                index_calendar([first, second], date(2026, 9, 18), 10, fetch),
                [date(2026, 9, 16), date(2026, 9, 17), date(2026, 9, 18)],
            )
            self.assertEqual(index_calendar([first], date(2026, 9, 18), 10, fetch), [])
            self.assertEqual(
                index_calendar([third, second], date(2026, 9, 18), 10, fetch),
                [date(2026, 9, 16), date(2026, 9, 17), date(2026, 9, 18)],
            )

    def test_feature04_monitoring_is_bound_to_price_transaction(self):
        calls = []

        class Connection:
            def execute(self, statement, params=None):
                calls.append((statement, params))

        records = [{
            "run_type": "DAILY", "trigger_source": "SCHEDULED",
            "update_for_date": date(2026, 9, 11),
        }]
        prepare_feature04_monitoring(Connection(), records, "price-run")
        seal_feature04_monitoring(Connection(), "price-run")
        self.assertTrue(any("set_config" in statement for statement, _ in calls))
        self.assertTrue(any("Monitoring_Feature04_Ticker" in statement for statement, _ in calls))
        self.assertTrue(all("f04-price-run" in params for _, params in calls))

    def test_bulk_upsert_sets_database_ingestion_time_for_insert_and_update(self):
        executed = []
        copied_rows = []

        class Copy:
            def __enter__(self):
                return self

            def __exit__(self, *_args):
                return False

            def write_row(self, row):
                copied_rows.append(row)

        class Cursor:
            def __enter__(self):
                return self

            def __exit__(self, *_args):
                return False

            def execute(self, sql, params=None):
                executed.append((sql, params))

            def copy(self, sql):
                executed.append((sql, None))
                return Copy()

            def fetchone(self):
                return (1,)

        class Connection:
            def cursor(self):
                return Cursor()

        row = {
            "company_name": "Example",
            "ticker": "TEST",
            "tradingview_symbol": "IDX:TEST",
            "date": date(2026, 9, 11),
            "open": 100,
            "high": 110,
            "low": 90,
            "close": 105,
            "volume": 1000,
            "source": "TradingView",
            "query_date": date(2026, 9, 13),
            "timeframe": "Daily",
            "market_code": "IDX",
            "source_bar_time": datetime(2026, 9, 11, tzinfo=timezone.utc),
            "market_close_at": datetime(2026, 9, 11, 9, tzinfo=timezone.utc),
            "is_final": True,
            "finalized_at": datetime(2026, 9, 11, 10, tzinfo=timezone.utc),
        }

        self.assertEqual(
            bulk_upsert_prices(Connection(), [row], date(2026, 9, 11)),
            1,
        )
        insert_sql = next(sql for sql, _ in executed if "ON CONFLICT" in sql)
        self.assertIn("ingestion_time", insert_sql)
        self.assertIn("statement_timestamp()", insert_sql)
        self.assertIn("ingestion_time = EXCLUDED.ingestion_time", insert_sql)
        self.assertEqual(len(copied_rows), 1)
        self.assertEqual(len(copied_rows[0]), 21)          # 17 price columns + 4 EXEC-MCAP market columns
        self.assertEqual(copied_rows[0][-4:], (None, None, None, None))   # a row without market values: NULLs
        self.assertIn("WHEN EXCLUDED.close IS DISTINCT FROM target.close THEN NULL", insert_sql)

    def test_latest_completed_session_waits_for_finality_delay(self):
        schedule = MarketSchedule("IDX", "Asia/Jakarta", time(16), 60, 5)
        self.assertEqual(
            latest_completed_session(
                schedule, datetime(2026, 9, 14, 9, 30, tzinfo=timezone.utc)
            ),
            date(2026, 9, 11),
        )
        self.assertEqual(
            latest_completed_session(
                schedule, datetime(2026, 9, 14, 10, 1, tzinfo=timezone.utc)
            ),
            date(2026, 9, 14),
        )

    def test_notifier_is_optional(self):
        with patch.dict(os.environ, {}, clear=True):
            self.assertFalse(notify_telegram_monitor("execution-1"))

    def test_notifier_posts_execution_id_and_secret(self):
        captured = {}

        class Response:
            status = 200

            def __enter__(self):
                return self

            def __exit__(self, *_args):
                return False

            def read(self):
                return b'{"status":"sent"}'

        def opener(request, timeout):
            captured["body"] = request.data
            captured["secret"] = request.get_header("X-notify-secret")
            captured["timeout"] = timeout
            return Response()

        env = {
            "TELEGRAM_NOTIFY_URL": "http://telegram-monitor/notify",
            "TELEGRAM_NOTIFY_SECRET": "shared-secret",
        }
        with patch.dict(os.environ, env, clear=True):
            self.assertTrue(notify_telegram_monitor("execution-2", opener=opener))

        self.assertIn(b'"execution_id": "execution-2"', captured["body"])
        self.assertEqual(captured["secret"], "shared-secret")
        self.assertEqual(captured["timeout"], 20.0)

    def test_review_status_is_a_successful_process_exit(self):
        self.assertEqual(process_exit_code(["NEEDS_REVIEW"]), 0)

    def test_failed_status_is_a_failed_process_exit(self):
        self.assertEqual(process_exit_code(["FAILED"]), 1)

    def test_entrypoint_forces_requested_exit_code(self):
        exit_codes = []
        run_entrypoint(lambda: 2, exit_codes.append)
        self.assertEqual(exit_codes, [2])

    def test_entrypoint_forces_failure_exit_after_exception(self):
        exit_codes = []

        def fail():
            raise RuntimeError("test failure")

        with redirect_stderr(io.StringIO()):
            run_entrypoint(fail, exit_codes.append)
        self.assertEqual(exit_codes, [1])

    def test_auto_mode_uses_jakarta_hour(self):
        self.assertEqual(
            resolve_mode("daily", datetime(2026, 9, 7, 6, tzinfo=JAKARTA)), "daily"
        )
        self.assertEqual(
            resolve_mode("auto", datetime(2026, 9, 7, 6, tzinfo=JAKARTA)),
            "recovery",
        )
        self.assertEqual(
            resolve_mode("auto", datetime(2026, 9, 7, 5, tzinfo=JAKARTA)),
            "manual",
        )
        self.assertEqual(
            resolve_mode("auto", datetime(2026, 9, 7, 11, tzinfo=JAKARTA)),
            "manual",
        )
        self.assertEqual(
            resolve_mode("auto", datetime(2026, 9, 7, 17, tzinfo=JAKARTA)),
            "daily",
        )

    def test_index_ohlc_without_volume_and_stock_volume_requirement(self):
        row = dict(open=100, high=110, low=90, close=105, volume=None, security_type="index")
        self.assertIsNone(validate_price_row(row)["volume"])
        with self.assertRaises(ValueError):
            validate_price_row(dict(row, security_type="stock"))
        with self.assertRaises(ValueError):
            validate_price_row(dict(row, volume=-1))

    def test_index_wire_ohlc_is_kept_and_uses_no_split_adjustment(self):
        class Socket:
            sent = []
            def send(self, message): self.sent.append(message)
            def settimeout(self, value): pass
            def recv(self):
                return frame("timescale_update", ["cs_test", {"s1": {"s": [{"v": [1792720800, 100, 110, 90, 105]}]}}]) + frame("series_completed", ["cs_test", "s1"])
        ws = Socket()
        index = Symbol(1, "Index", "IHSG", "IDX:COMPOSITE", "IDX", "index")
        rows = request_symbol(ws, "cs_test", index, 7, 5, date(2026, 10, 23))
        self.assertEqual(len(rows), 1)
        self.assertIsNone(rows[0]["volume"])
        self.assertEqual(rows[0]["security_type"], "index")
        self.assertIn('none', ws.sent[0])
        stock_rows = request_symbol(Socket(), "cs_test", symbol(1, "TEST"), 7, 5, date(2026, 10, 23))
        self.assertEqual(stock_rows, [])

    def test_target_candle_never_falls_back_to_prior_date(self):
        rows = [
            {
                "date": date(2026, 9, 4),
                "open": 100,
                "high": 110,
                "low": 90,
                "close": 105,
                "volume": 1000,
            }
        ]
        self.assertIsNone(candle_for_target(rows, date(2026, 9, 7)))

    def test_trigger_source_is_inferred_from_service_schedule_window(self):
        self.assertEqual(
            resolve_trigger_source("daily", datetime(2026, 9, 7, 17, tzinfo=JAKARTA)),
            "SCHEDULED",
        )
        self.assertEqual(
            resolve_trigger_source("daily", datetime(2026, 9, 7, 11, tzinfo=JAKARTA)),
            "MANUAL",
        )
        self.assertEqual(
            resolve_trigger_source("recovery", datetime(2026, 9, 7, 6, tzinfo=JAKARTA)),
            "SCHEDULED",
        )
        self.assertEqual(
            resolve_trigger_source("recovery", datetime(2026, 9, 7, 10, tzinfo=JAKARTA)),
            "MANUAL",
        )

    def test_recovery_targets_previous_weekday_across_weekend(self):
        self.assertEqual(previous_weekday(date(2026, 9, 5)), date(2026, 9, 4))
        self.assertEqual(previous_weekday(date(2026, 9, 6)), date(2026, 9, 4))
        self.assertEqual(previous_weekday(date(2026, 9, 7)), date(2026, 9, 4))
        self.assertEqual(previous_weekday(date(2026, 9, 8)), date(2026, 9, 7))

    def test_daily_monitoring_uses_security_type_groups(self):
        universe = [symbol(1, "AAAA"), symbol(2, "BBBB"), symbol(3, "ETF1", "fund")]
        outcomes = [
            FetchOutcome(universe[0], {"ticker": "AAAA"}, None, None),
            FetchOutcome(universe[1], None, None, "missing"),
            FetchOutcome(universe[2], {"ticker": "ETF1"}, None, None),
        ]
        now = datetime(2026, 9, 7, 10, tzinfo=ZoneInfo("UTC"))
        records = monitoring_records(
            universe,
            universe,
            outcomes,
            "DAILY",
            now.date(),
            now,
            now,
            "execution-1",
            "SCHEDULED",
            now,
        )
        by_type = {record["asset_type"]: record for record in records}
        self.assertEqual(by_type["stock"]["expected_symbols"], 2)
        self.assertEqual(by_type["stock"]["updated_symbols"], 1)
        self.assertEqual(by_type["stock"]["missing_symbol_list"], ["BBBB"])
        self.assertEqual(by_type["stock"]["status"], "PARTIAL")
        self.assertEqual(by_type["fund"]["status"], "SUCCESS")

    def test_recovery_counts_only_missing_scope_as_queried(self):
        universe = [symbol(1, "AAAA"), symbol(2, "BBBB")]
        outcomes = [FetchOutcome(universe[1], {"ticker": "BBBB"}, None, None)]
        now = datetime(2026, 9, 8, 0, tzinfo=ZoneInfo("UTC"))
        records = monitoring_records(
            universe,
            [universe[1]],
            outcomes,
            "RECOVERY",
            now.date(),
            now,
            now,
            "execution-2",
            "SCHEDULED",
            now,
        )
        self.assertEqual(records[0]["expected_symbols"], 2)
        self.assertEqual(records[0]["queried_symbols"], 1)
        self.assertEqual(records[0]["updated_symbols"], 1)
        self.assertEqual(records[0]["missing_symbols"], 0)
        self.assertEqual(records[0]["status"], "SUCCESS")


class NoTradeTests(unittest.TestCase):
    """EXEC-UNIVERSE-BROKER P2 (go 2026-11-05): an answered symbol without a target-date bar is no trade, not missing."""

    def setUp(self):
        self.universe = [symbol(1, "AAAA"), symbol(2, "BBBB"), symbol(3, "CCCC"), symbol(4, "XIJI", "etf")]
        self.now = datetime(2026, 11, 4, 10, tzinfo=ZoneInfo("UTC"))

    def records(self, outcomes, run_type="DAILY", queried=None, **kw):
        return {r["asset_type"]: r for r in monitoring_records(
            self.universe, queried or self.universe, outcomes, run_type, self.now.date(), self.now, self.now,
            "execution-p2", "SCHEDULED", self.now, **kw)}

    def test_no_trade_is_success_and_listed(self):
        u = self.universe
        out = self.records([
            FetchOutcome(u[0], {"ticker": "AAAA"}, None, None),
            FetchOutcome(u[1], None, date(2026, 11, 3), "No 1D candle for 2026-11-04", answered=True),
            FetchOutcome(u[2], {"ticker": "CCCC"}, None, None),
            FetchOutcome(u[3], None, date(2026, 10, 30), "No 1D candle for 2026-11-04", answered=True),
        ])
        self.assertEqual(out["stock"]["status"], "SUCCESS")
        self.assertEqual(out["stock"]["missing_symbols"], 0)
        self.assertEqual(out["stock"]["no_trade_symbol_list"], ["BBBB"])
        self.assertEqual(out["etf"]["status"], "SUCCESS")       # the session exists (other symbols got the bar)
        self.assertEqual(out["etf"]["no_trade_symbols"], 1)
        self.assertIsNone(out["stock"]["last_error"])

    def test_failure_still_partial(self):
        u = self.universe
        out = self.records([
            FetchOutcome(u[0], {"ticker": "AAAA"}, None, None),
            FetchOutcome(u[1], None, None, "TimeoutError: Timed out after 45s"),
            FetchOutcome(u[2], None, date(2026, 11, 3), "No 1D candle for 2026-11-04", answered=True),
        ], queried=u[:3])
        self.assertEqual(out["stock"]["status"], "PARTIAL")
        self.assertEqual(out["stock"]["missing_symbol_list"], ["BBBB"])
        self.assertEqual(out["stock"]["no_trade_symbol_list"], ["CCCC"])

    def test_without_session_an_answer_is_missing(self):
        u = self.universe
        out = self.records([FetchOutcome(s, None, date(2026, 11, 3), "No 1D candle", answered=True) for s in u],
                           session_exists=False)
        self.assertEqual(out["stock"]["status"], "FAILED")
        self.assertEqual(out["stock"]["no_trade_symbols"], 0)

    def test_recovery_of_no_trade_is_success(self):
        u = self.universe
        out = self.records([FetchOutcome(u[1], None, date(2026, 11, 3), "No 1D candle", answered=True)],
                           run_type="RECOVERY", queried=[u[1]], session_exists=True)
        self.assertEqual(out["stock"]["status"], "SUCCESS")
        self.assertEqual(out["stock"]["no_trade_symbol_list"], ["BBBB"])

    def test_contradicted_pair_raises_partial(self):
        u = self.universe
        gaps = [{"date": "2026-11-03", "ticker": "CCCC"}]
        out = self.records([FetchOutcome(s, {"ticker": s.ticker}, None, None) for s in u], contradicted=gaps)
        self.assertEqual(out["stock"]["status"], "PARTIAL")
        self.assertEqual(out["stock"]["no_trade_contradicted"], gaps)
        self.assertIn("PRICE_GAP", out["stock"]["last_error"])
        self.assertEqual(out["etf"]["status"], "SUCCESS")




class ScaleBreakTests(unittest.TestCase):
    """ERRORS M668: the daily request's older bars against the stored closes."""

    def days(self, n, start=1):
        return [date(2026, 10, 1) + timedelta(days=i) for i in range(start - 1, start - 1 + n)]

    def test_an_old_scale_before_equal_bars_is_a_break_whatever_its_size(self):
        d = self.days(10)
        for ratio in (31 / 30, 1.0256, 1 / 0.6, 0.2):          # a bonus 30:1, a rights issue, PPGL's bonus, a split 1:5
            source = {k: 100.0 + i for i, k in enumerate(d)}
            stored = {k: v * ratio if i < 6 else v for i, (k, v) in enumerate(source.items())}
            v = scale_break(stored, source)
            self.assertEqual((v.verdict, v.old_through, v.old_bars, v.new_bars), ("BREAK", d[5], 6, 4))
            self.assertAlmostEqual(v.ratio, round(ratio, 6), places=6)

    def test_a_window_wholly_on_the_old_scale_one_odd_bar_and_noise(self):
        d = self.days(8)
        source = {k: 50.0 for k in d}
        whole = scale_break({k: 30.0 for k in d}, source)           # PPGL: suspended, no new bar stored yet
        self.assertEqual((whole.verdict, whole.ratio, whole.old_through, whole.new_bars), ("BREAK", 0.6, d[7], 0))
        odd = {k: 50.0 * 1.0256 for k in d[:5]} | {d[2]: 50.0 * 1.0256 ** 2} | {k: 50.0 for k in d[5:]}
        self.assertEqual(scale_break(odd, source).verdict, "BREAK")    # BMAS 2026-11-18: one day at the ratio squared
        self.assertEqual(scale_break({d[7]: 51.0} | {k: 50.0 for k in d[:7]}, source).verdict, "REVISED")
        self.assertEqual(scale_break({k: 52.0 for k in d[:2]} | {k: 50.0 for k in d[2:]}, source).verdict, "REVISED")
        self.assertEqual(scale_break({k: 50.0 for k in d}, source).verdict, "SAME")
        # an equal bar before the old part: not one scale (a corrected stretch, not an action)
        mixed = {k: 55.0 for k in d[:3]} | {d[3]: 50.0} | {k: 55.0 for k in d[4:6]} | {k: 50.0 for k in d[6:]}
        self.assertEqual(scale_break(mixed, source).verdict, "REVISED")

    def test_the_writes_open_update_and_resolve_only_what_the_bars_reached(self):
        brk = ScaleVerdict("BREAK", 1.0256, date(2026, 11, 21), 40, 13, 40)
        same = ScaleVerdict("SAME", 1.0, new_bars=60)
        verdicts = {"BMAS": brk, "PSSI": brk, "PPGL": same, "VKTR": same}
        opened = {"PSSI": date(2026, 11, 5), "PPGL": date(2026, 9, 3), "VKTR": date(2026, 9, 1)}
        first = {"BMAS": date(2026, 9, 15), "PSSI": date(2026, 9, 15), "PPGL": date(2026, 9, 1), "VKTR": date(2026, 9, 15)}
        out = scale_break_changes(verdicts, opened, first, date(2026, 12, 11))
        self.assertEqual([t for t, _ in out["insert"]], ["BMAS"])
        self.assertEqual([t for t, _ in out["update"]], ["PSSI"])
        # PPGL's bars reached its old part and now equal TradingView: resolved; VKTR's did not reach it: left open
        self.assertEqual(out["resolve"], ["PPGL"])

    def test_every_request_asks_the_window_and_keeps_the_closes(self):
        asked = []

        def fake(ws, chart, symbol, bars, timeout, query_date, **_):
            asked.append((symbol.ticker, bars))
            return [{"date": date(2026, 12, 10), "close": 100.0, "open": 100.0, "high": 100.0, "low": 100.0,
                     "volume": 1.0}, {"date": date(2026, 12, 11), "close": 101.0, "open": 100.0, "high": 102.0,
                     "low": 99.0, "volume": 5.0}]

        symbols = [Symbol(1, "A", "AAAA", "IDX:AAAA", "IDX", "stock"), Symbol(2, "B", "PPGL", "IDX:PPGL", "IDX", "stock")]
        with patch("price_update.open_socket"), patch("price_update.start_chart_session"), \
                patch("price_update.request_symbol", side_effect=fake), patch("price_update.validate_price_row",
                                                                              side_effect=lambda r: r):
            out = fetch_worker(1, symbols, date(2026, 12, 11), date(2026, 12, 11), SCALE_CHECK_BARS, 5, 0, True,
                               {"PPGL": 75})
        self.assertEqual(asked, [("AAAA", 60), ("PPGL", 75)])
        self.assertEqual(out[0].closes, ((date(2026, 12, 10), 100.0), (date(2026, 12, 11), 101.0)))
        self.assertEqual(out[0].row["date"], date(2026, 12, 11))


if __name__ == "__main__":
    unittest.main()
