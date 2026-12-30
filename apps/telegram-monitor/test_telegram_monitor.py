import json
import unittest
from datetime import date, datetime, timezone

from telegram_monitor import (
    Feature04Summary,
    MonitoringSummary,
    aggregate_status,
    build_messages,
    format_header,
    format_timing,
    build_feature04_messages,
    edit_telegram_message,
    feature04_markup,
    fetch_fixed_income_summary,
    StockbitUpdateSummary,
    build_stockbit_messages,
    BrokerFreshnessSummary,
    TelegramMonitor,
    build_freshness_message,
    build_publisher_message,
    parse_publisher_health,
    build_consensus_message,
    parse_consensus_report,
    build_audit_queue_message,
    parse_audit_queue,
    build_redis_check_message,
    parse_redis_check,
    REDIS_CHECK_SOURCE,
    SUPPORTED_SOURCES,
    REDIS_WATCH_SOURCE,
    build_redis_watch_message,
    parse_redis_watch,
)


def summary(**overrides) -> MonitoringSummary:
    values = {
        "execution_id": "execution-1",
        "exchange": "IDX",
        "run_type": "DAILY",
        "trigger_source": "SCHEDULED",
        "update_for_date": date(2026, 9, 9),
        "expected_symbols": 844,
        "queried_symbols": 844,
        "updated_symbols": 842,
        "missing_symbols": 2,
        "missing_tickers": ("AAAA", "BBBB"),
        "status": "PARTIAL",
        "started_at": datetime(2026, 9, 9, 10, 0, tzinfo=timezone.utc),
        "finished_at": datetime(2026, 9, 9, 10, 1, 10, tzinfo=timezone.utc),
        "duration_seconds": 192,
        "last_error": None,
    }
    values.update(overrides)
    return MonitoringSummary(**values)


class MarketCapMessageTests(unittest.TestCase):
    """EXEC-MCAP M2: the price message says how many stocks hold a market cap and a free float, and names only the
    stocks that lost theirs since the previous session."""

    def test_counts_and_lost_stocks_are_shown(self):
        text = build_messages(summary(status="SUCCESS", missing_symbols=0, missing_tickers=(), market_cap_symbols=833,
                                      free_float_symbols=729, market_cap_lost=("ADRO", "BBCA")))[0]
        self.assertIn("Market cap: 833 saham • free float: 729", text)
        self.assertIn("Market cap kosong hari ini (kemarin ada): ADRO, BBCA", text)

    def test_the_summary_reads_the_three_columns_of_every_group(self):
        import telegram_monitor as tm
        when = datetime(2026, 12, 11, 10, tzinfo=timezone.utc)
        base = ["IDX", "DAILY", "SCHEDULED", date(2026, 12, 11), 1, 1, 1, 0, [], "SUCCESS", when, when, None, [], []]
        rows = [tuple(base + [833, 729, ["BBCA"]]), tuple(base + [0, 0, []]), tuple(base + [None, None, None])]

        class Cursor:
            def __enter__(self):
                return self

            def __exit__(self, *_):
                return False

            def execute(self, sql, params=None):
                assert "market_cap_lost_list" in sql

            def fetchall(self):
                return rows

        class Connection:
            def cursor(self):
                return Cursor()

        found = tm.fetch_monitoring_summary(Connection(), "e1")
        self.assertEqual((found.market_cap_symbols, found.free_float_symbols, found.market_cap_lost), (833, 729, ("BBCA",)))

    def test_no_line_before_the_step_existed_and_no_lost_line_when_none(self):
        self.assertNotIn("Market cap", build_messages(summary())[0])
        text = build_messages(summary(market_cap_symbols=835, free_float_symbols=731))[0]
        self.assertIn("Market cap: 835 saham", text)
        self.assertNotIn("kemarin ada", text)


class NoTradeMessageTests(unittest.TestCase):
    """EXEC-UNIVERSE-BROKER P2: no-trade symbols are named as such, not as missing; a real gap is named first."""

    def test_success_with_no_trade(self):
        text = build_messages(summary(status="SUCCESS", missing_symbols=0, missing_tickers=(), updated_symbols=828,
                                      no_trade_tickers=("ADHI", "PTPP")))[0]
        self.assertIn("✅", text)
        self.assertIn("0 missing • 2 tanpa transaksi", text)
        self.assertIn("Tanpa transaksi (bukan error): ADHI, PTPP", text)
        self.assertNotIn("Missing:", text)

    def test_price_gap_named(self):
        text = build_messages(summary(status="PARTIAL", missing_symbols=0, missing_tickers=(),
                                      price_gaps=("BBBB 2026-11-03",)))[0]
        self.assertIn("Ada transaksi reguler tapi harga tidak ada: BBBB 2026-11-03", text)


class TelegramMonitorTests(unittest.TestCase):
    def test_edit_message_uses_original_message_and_retry_markup(self):
        captured = {}

        class Response:
            def __enter__(self): return self
            def __exit__(self, *args): return False
            def read(self): return b'{"ok":true,"result":{"message_id":77}}'

        def opener(request, timeout):
            captured["url"] = request.full_url
            captured["body"] = json.loads(request.data)
            captured["timeout"] = timeout
            return Response()

        message_id = edit_telegram_message(
            "token", "123", 77, "final",
            {"inline_keyboard": [[{"text": "Retry", "callback_data": "f04:status"}]]},
            opener=opener,
        )
        self.assertEqual(message_id, 77)
        self.assertTrue(captured["url"].endswith("/bottoken/editMessageText"))
        self.assertEqual(captured["body"]["message_id"], 77)
        self.assertEqual(captured["body"]["reply_markup"]["inline_keyboard"][0][0]["callback_data"], "f04:status")

    def test_fixed_income_summary_maps_series_and_missing_metric(self):
        class Cursor:
            def __enter__(self): return self
            def __exit__(self, *args): return False
            def execute(self, *args): return None
            def fetchone(self):
                started = datetime(2026, 10, 9, 10, 0, tzinfo=timezone.utc)
                return ('DAILY', 'SCHEDULED', date(2026, 10, 9), 48, 48, 47, 1,
                        [{'ticker': 'ID10Y', 'metric_type': 'price'}], 'PARTIAL',
                        started, started.replace(minute=1), None, 'ID')
        class Connection:
            def cursor(self): return Cursor()
        value = fetch_fixed_income_summary(Connection(), '00000000-0000-0000-0000-000000000001')
        self.assertEqual(value.exchange, 'FIXED INCOME/ID')
        self.assertEqual(value.missing_tickers, ('ID10Y/price',))

    def test_failure_status_has_priority(self):
        self.assertEqual(aggregate_status(["SUCCESS", "PARTIAL", "FAILED"]), "FAILED")

    def test_daily_message_is_compact_and_lists_missing_tickers(self):
        messages = build_messages(summary())
        self.assertEqual(len(messages), 1)
        self.assertIn("⚠️ IDX DAILY PARTIAL", messages[0])
        self.assertIn("842/844 updated", messages[0])
        self.assertIn(
            "Triggered at: 09 Sep 2026 17:00 WIB • Finished at: 09 Sep 2026 17:01 WIB",
            messages[0],
        )
        self.assertIn("\n\nMissing: ", messages[0])
        self.assertTrue(messages[0].endswith("Missing: AAAA, BBBB"))

    def test_recovery_uses_queried_symbols_as_denominator(self):
        text = format_header(
            summary(
                run_type="RECOVERY",
                status="NEEDS_REVIEW",
                queried_symbols=12,
                updated_symbols=0,
                missing_symbols=12,
            )
        )
        self.assertIn("0/12 recovered", text)
        self.assertIn("12 still missing", text)

    def test_manual_run_is_visible(self):
        self.assertIn("DAILY MANUAL", format_header(summary(trigger_source="MANUAL")))

    def test_timing_is_converted_to_jakarta(self):
        self.assertEqual(
            format_timing(summary()),
            "Triggered at: 09 Sep 2026 17:00 WIB • Finished at: 09 Sep 2026 17:01 WIB",
        )

    def test_long_missing_list_is_split_under_limit(self):
        tickers = tuple(f"TICKER{i:04d}" for i in range(500))
        messages = build_messages(
            summary(missing_symbols=len(tickers), missing_tickers=tickers), max_length=200
        )
        self.assertGreater(len(messages), 1)
        self.assertTrue(all(len(message) <= 200 for message in messages))
        self.assertIn("Missing (cont.):", messages[1])

    def test_feature04_message_lists_terminal_ticker_failures(self):
        value = Feature04Summary(
            execution_id="f04-run", delivery_key="scheduled:IDX_EQUITY:2026-09-09",
            market_key="IDX_EQUITY", run_type="DAILY", trigger_source="SCHEDULED",
            update_for_date=date(2026, 9, 9), eligible_tickers=844,
            completed_tickers=843, failed_tickers=1, blocked_tickers=0,
            failed_details=("BBCA.JK [adx_14] (FORMULA_GROUP_FAILED)",), status="PARTIAL",
            started_at=datetime(2026, 9, 9, 10, 1, tzinfo=timezone.utc),
            finished_at=datetime(2026, 9, 9, 10, 2, tzinfo=timezone.utc),
            duration_seconds=60, last_error=None,
        )
        text = build_feature04_messages(value)[0]
        self.assertIn("Feature04 IDX_EQUITY DAILY PARTIAL", text)
        self.assertIn("Eligible: 844 • Success: 843", text)
        self.assertIn("FINAL", text)
        self.assertIn("BBCA.JK [adx_14]", text)
        self.assertEqual(
            feature04_markup(value)["inline_keyboard"][0][0]["callback_data"],
            "f04:status",
        )

    def test_feature04_failure_details_are_capped_in_one_message(self):
        failures = tuple(f"equity/T{i:02d}.JK [adx_14]" for i in range(15))
        value = Feature04Summary(
            execution_id="f04-run", delivery_key="scheduled:IDX_EQUITY:2026-09-09",
            market_key="IDX_EQUITY", run_type="RECOVERY", trigger_source="SCHEDULED",
            update_for_date=date(2026, 9, 9), eligible_tickers=15,
            completed_tickers=0, failed_tickers=15, blocked_tickers=0,
            failed_details=failures, status="FAILED",
            started_at=datetime(2026, 9, 9, 10, 1, tzinfo=timezone.utc),
            finished_at=datetime(2026, 9, 9, 10, 2, tzinfo=timezone.utc),
            duration_seconds=60, last_error=None,
        )
        messages = build_feature04_messages(value)
        self.assertEqual(len(messages), 1)
        self.assertIn("…and 5 more", messages[0])
        self.assertNotIn("T10.JK", messages[0])

    def test_stockbit_update_round_is_reported_with_its_counts(self):
        value = StockbitUpdateSummary(
            execution_id="7b0c0d3e-0000-4000-8000-000000000001", mode="APPLY", status="SUCCESS",
            started_at=datetime(2026, 10, 26, 10, 0, tzinfo=timezone.utc),
            finished_at=datetime(2026, 10, 26, 11, 5, tzinfo=timezone.utc),
            token_expires_at=datetime(2026, 10, 27, 5, 42, tzinfo=timezone.utc),
            broker_dates=("2026-10-26",), broker_rows=24000,
            features={"changed_dates": ["2026-10-26"]}, index_result={"newest": {}},
            events={"reconcile_corporate_action": {"new": 3, "changed": 1, "removed": 0},
                    "reconcile_insider": {"new": 40, "changed": 0, "removed": 0}},
            verify={}, last_error=None,
        )
        text = build_stockbit_messages(value)[0]
        self.assertIn("Stockbit update APPLY SUCCESS", text)
        self.assertIn("Broker Summary: 2026-10-26 • rows 24000", text)
        self.assertIn("1 tanggal di-refresh (dari 2026-10-26)", text)
        self.assertIn("Corporate action: baru 3, berubah 1", text)
        self.assertIn("27 Oct 2026 12:42 WIB", text)

    def test_a_round_names_what_changed_and_warns_when_terms_changed(self):
        """EXEC-CORP-ACTION F2 (the user 2026-11-30, decision A)."""
        def text(ca):
            return build_stockbit_messages(StockbitUpdateSummary(
                execution_id="x", mode="APPLY", status="SUCCESS",
                started_at=datetime(2026, 11, 9, 9, 41, tzinfo=timezone.utc),
                finished_at=datetime(2026, 11, 9, 11, 5, tzinfo=timezone.utc), token_expires_at=None,
                broker_dates=(), broker_rows=0, features={}, index_result={},
                events={"reconcile_corporate_action": ca, "reconcile_insider": {"new": 0, "changed": 0, "removed": 0}},
                verify={}, last_error=None))[0]
        daily = text({"new": 74, "changed": 4508, "removed": 0, "changed_terms": 0,
                      "changed_payload_keys": {"lastprice": 4400, "lastprice_formatted": 4400, "corp_action_active": 108}})
        self.assertIn("Yang berubah: lastprice 4400, lastprice_formatted 4400, corp_action_active 108", daily)
        self.assertNotIn("Syarat berubah", daily)
        moved = text({"new": 0, "changed": 3, "removed": 0, "changed_terms": 2, "changed_payload_keys": {"dividend_value": 2}})
        self.assertIn("⚠️ Syarat berubah (tanggal/nominal/rasio/harga): 2 aksi korporasi", moved)
        self.assertNotIn("Yang berubah", text({"new": 1, "changed": 0, "removed": 0}))      # a round before F2

    def test_a_round_names_the_codes_it_filled_and_the_trade_flow(self):
        """ERRORS M1465 and EXEC-STOCKBIT-FLOW F4: both are read from the round's `broker` result."""
        def text(broker):
            return build_stockbit_messages(StockbitUpdateSummary(
                execution_id="x", mode="APPLY", status="SUCCESS",
                started_at=datetime(2026, 12, 28, 13, 0, tzinfo=timezone.utc),
                finished_at=datetime(2026, 12, 28, 14, 0, tzinfo=timezone.utc), token_expires_at=None,
                broker_dates=("2026-12-28",), broker_rows=21000, features={}, index_result={}, events={}, verify={},
                last_error=None, broker=broker))[0]
        full = text({"filled": [{"date": "2026-12-22", "codes": ["ANDA", "BUAT"], "rows": 150, "without_rows": []},
                                {"date": "2026-12-23", "codes": ["BUAT"], "rows": 80, "without_rows": ["ZZZZ"]}],
                     "trade_flow": {"dates": ["2026-12-24", "2026-12-28"], "rows": 2100, "failed": {}}})
        self.assertIn("Dilengkapi untuk saham yang baru masuk daftar: ANDA 1 tanggal, BUAT 2 tanggal", full)
        self.assertIn("tidak ada baris broker di Stockbit: ZZZZ", full)
        self.assertIn("Trade Flow: 2 tanggal ditambah (sampai 2026-12-28)", full)
        warned = text({"trade_flow": {"dates": [], "failed": {"2026-12-28": "TradeFlowError: 2026-12-28: not stored"}}})
        self.assertIn("⚠️ Trade Flow: 1 tanggal belum masuk (diulang di ronde berikut): TradeFlowError", warned)
        self.assertIn("⚠️ Trade Flow tidak diperbarui", text({"trade_flow": {"error": "OSError: x"}}))
        for quiet in ({}, {"filled": [], "trade_flow": {"dates": [], "failed": {}}}, {"trade_flow": {"skipped": "no table"}}):
            self.assertNotIn("Trade Flow", text(quiet))
            self.assertNotIn("Dilengkapi", text(quiet))

    def test_an_incomplete_broker_date_is_named_with_its_remark(self):
        """EXEC-LOADER-M217: a date the database remarked INCOMPLETE is listed under the round; the load stands."""
        value = StockbitUpdateSummary(
            execution_id="x", mode="APPLY", status="SUCCESS",
            started_at=datetime(2026, 10, 29, 10, 0, tzinfo=timezone.utc),
            finished_at=datetime(2026, 10, 29, 10, 30, tzinfo=timezone.utc), token_expires_at=None,
            broker_dates=("2026-10-28", "2026-10-29"), broker_rows=48000, features={}, index_result={}, events={},
            verify={}, last_error=None,
            incomplete=(("2026-10-29", "Muatan tidak lengkap: broker 40 (biasanya 89)."),),
        )
        text = build_stockbit_messages(value)[0]
        self.assertIn("⚠️ 2026-10-29: Muatan tidak lengkap: broker 40 (biasanya 89).", text)
        self.assertNotIn("2026-10-28: Muatan", text)

    def test_stockbit_update_failure_names_the_error(self):
        value = StockbitUpdateSummary(
            execution_id="x", mode="APPLY", status="FAILED",
            started_at=datetime(2026, 10, 26, 10, 0, tzinfo=timezone.utc),
            finished_at=datetime(2026, 10, 26, 10, 0, 5, tzinfo=timezone.utc), token_expires_at=None,
            broker_dates=(), broker_rows=None, features={}, index_result={}, events={}, verify={},
            last_error="RuntimeError: Token Stockbit kedaluwarsa",
        )
        text = build_stockbit_messages(value)[0]
        self.assertIn("FAILED", text)
        self.assertIn("Error: RuntimeError: Token Stockbit kedaluwarsa", text)

    def _with_stock_lists(self, stock_lists):
        return StockbitUpdateSummary(
            execution_id="x", mode="APPLY", status="SUCCESS",
            started_at=datetime(2026, 11, 10, 2, 0, tzinfo=timezone.utc),
            finished_at=datetime(2026, 11, 10, 3, 0, tzinfo=timezone.utc), token_expires_at=None,
            broker_dates=(), broker_rows=0, features={}, index_result={}, events={}, verify={}, last_error=None,
            stock_lists=stock_lists,
        )

    def test_stock_lists_first_capture_and_changes_are_reported(self):
        """EXEC-STOCK-CATALOG: counts, first captures, changed lists and new lists Stockbit shows."""
        text = build_stockbit_messages(self._with_stock_lists({
            "status": "SUCCESS", "lists": 66, "members": 2100, "added": 3, "removed": 1,
            "changes": {"INDEX:1": {"name": "LQ45", "added": ["BBRI", "BMRI"], "removed": ["ASII"]},
                        "KONGLO:9": {"name": "Salim", "first_capture": True, "members": 30},
                        "KONGLO:7": {"name": "Djarum", "added": ["TOWR"], "removed": []}},
            "unlisted_new": [{"list_key": "INDEX:500", "name": "IDXNEW30"}]}))[0]
        self.assertIn("Indeks & grup: 66 daftar, 2100 anggota • masuk 3, keluar 1", text)
        self.assertIn("Muatan pertama: 1 daftar", text)
        self.assertIn("• LQ45: +BBRI +BMRI −ASII", text)
        self.assertIn("• Djarum: +TOWR", text)
        self.assertNotIn("• Salim", text)
        self.assertIn("Daftar baru di Stockbit (tidak dimuat): IDXNEW30", text)

    def test_many_changed_stock_lists_are_cut(self):
        changes = {f"KONGLO:{i}": {"name": f"G{i}", "added": ["AAAA"], "removed": []} for i in range(11)}
        text = build_stockbit_messages(self._with_stock_lists(
            {"status": "SUCCESS", "lists": 66, "members": 2000, "added": 11, "removed": 0, "changes": changes}))[0]
        self.assertIn("• G7: +AAAA", text)
        self.assertNotIn("• G8:", text)
        self.assertIn("…dan 3 daftar lain berubah", text)

    def test_a_failed_stock_list_step_is_a_warning_of_a_successful_round(self):
        text = build_stockbit_messages(self._with_stock_lists(
            {"status": "FAILED", "run_id": 4, "warning": "StockListError: Stockbit no longer shows INDEX:9 (IDX30)"}))[0]
        self.assertIn("Stockbit update APPLY SUCCESS", text)
        self.assertIn("⚠️ Indeks & grup tidak diperbarui", text)
        self.assertIn("Stockbit no longer shows INDEX:9 (IDX30)", text)

    def test_a_bounded_plan_difference_and_the_index_start_are_shown(self):
        value = StockbitUpdateSummary(
            execution_id="x", mode="APPLY", status="SUCCESS",
            started_at=datetime(2026, 11, 10, 2, 0, tzinfo=timezone.utc),
            finished_at=datetime(2026, 11, 10, 3, 0, tzinfo=timezone.utc), token_expires_at=None,
            broker_dates=(), broker_rows=0, verify={}, last_error=None, events={},
            features={"changed_dates": [], "plan_shadow_equal": False,
                      "plan_shadow_bounded": {"changed": ["2026-11-09"], "index": []}},
            index_result={"from_date": "2026-11-10", "newest": {}},
        )
        text = build_stockbit_messages(value)[0]
        self.assertIn("⚠️ Rencana refresh terbatas beda dari rencana penuh", text)
        self.assertIn("INDEX: di-refresh dari 2026-11-10", text)

    def test_a_round_without_the_stock_list_step_has_no_section(self):
        self.assertNotIn("Indeks & grup", build_stockbit_messages(self._with_stock_lists({}))[0])


class BrokerFreshnessTests(unittest.TestCase):
    """EXEC-TERMINAL-FRESH (user 2026-10-27): the evening warning when broker data lags the prices."""

    def test_message_names_both_dates_the_gap_and_the_way_to_load(self):
        text = build_freshness_message(BrokerFreshnessSummary("terminal-2026-10-27", date(2026, 10, 23), date(2026, 10, 27), 2))
        self.assertIn("tertinggal 2 sesi", text)
        self.assertIn("Broker sampai Fri 23 Oct 2026", text)
        self.assertIn("harga sampai Tue 27 Oct 2026", text)
        self.assertIn("stockbit-updater", text)

    def test_nothing_is_sent_or_logged_when_broker_is_current(self):
        import telegram_monitor as tm
        sent = []

        class Conn:
            def __enter__(self): return self
            def __exit__(self, *a): return False

        monitor = TelegramMonitor.__new__(TelegramMonitor)
        monitor.database_url, monitor.token, monitor.chat_id = "postgresql://unused", "t", "c"
        monitor.send_message = lambda *a, **k: sent.append(a) or 1
        original_connect, original_fetch = tm.psycopg.connect, tm.fetch_broker_freshness
        tm.psycopg.connect = lambda *a, **k: Conn()
        tm.fetch_broker_freshness = lambda c, e: BrokerFreshnessSummary(e, date(2026, 10, 27), date(2026, 10, 27), 0)
        try:
            self.assertEqual(monitor.notify("Terminal_Broker_Freshness", "terminal-2026-10-27"), ("not_needed", 0))
        finally:
            tm.psycopg.connect, tm.fetch_broker_freshness = original_connect, original_fetch
        self.assertEqual(sent, [])


class PublisherHealthTests(unittest.TestCase):
    """EXEC-PUBLISHER-SPEED (user go 2026-10-29, ERRORS M303): terminal-publisher's alerts, in fixed shapes only."""

    RUN = "terminal-publish-2026-10-29-1900"

    def details(self, **over):
        return {"status": "failed", "run_time": "2026-10-29 19:00", "manual": False, "stage": "files",
                "error": "ReadTimeoutError", "last_published": "2026-10-29T00:36:12.5+00:00", **over}

    def test_each_kind_reads_in_plain_words_with_the_run_time_and_the_last_publication_in_wib(self):
        failed = build_publisher_message(parse_publisher_health(self.RUN, self.details()))
        self.assertIn("publikasi Thu 29 Oct 2026 19:00 WIB gagal", failed)
        self.assertIn("Tahap: menulis file data • galat: ReadTimeoutError", failed)
        self.assertIn("memakai publikasi Thu 29 Oct 2026 07:36 WIB", failed)
        missing = build_publisher_message(parse_publisher_health(self.RUN, self.details(status="missing", stage=None, error=None)))
        self.assertIn("belum terbit", missing)
        self.assertIn("Publikasi terakhir: Thu 29 Oct 2026 07:36 WIB", missing)
        slow = build_publisher_message(parse_publisher_health(self.RUN + "-slow", self.details(status="slow", stage="packs", minutes=30, error=None)))
        self.assertIn("masih berjalan setelah 30 menit", slow)
        self.assertIn("Tahap: menulis paket harga", slow)
        partial = build_publisher_message(parse_publisher_health(self.RUN + "-partial", {"status": "partial", "run_time": "2026-10-29 19:00", "manual": False, "files": ["price", "logos"]}))
        self.assertIn("terbit tanpa file harga lintas-saham (Screener), daftar logo", partial)
        manual = build_publisher_message(parse_publisher_health("terminal-publish-manual-2026-10-29-2203", self.details(run_time="2026-10-29 22:03", manual=True)))
        # EXEC-PUBLISH-FLOW: a run away from the listed times is started by a loader's signal or by hand
        self.assertIn("run di luar jadwal (dipicu cron data atau manual) Thu 29 Oct 2026 22:03 WIB gagal", manual)

    def test_anything_but_the_fixed_shapes_is_refused(self):
        bad = [
            (self.RUN, self.details(error="OSError: password=x")),          # free text
            (self.RUN, self.details(stage="somewhere")),
            (self.RUN, self.details(extra="x")),
            (self.RUN, self.details(status="slow")),                         # the id has no -slow
            (self.RUN + "-slow", self.details()),                            # failed under a -slow id
            (self.RUN, self.details(manual=True)),                           # not a manual id
            (self.RUN, self.details(last_published="yesterday")),
            (self.RUN, self.details(last_published="2026-10-29T00:36:12")),  # no zone
            (self.RUN, self.details(minutes=True)),
            (self.RUN, self.details(files=["../x"])),
            ("terminal-2026-10-29", self.details()),
            (self.RUN, "failed"),
        ]
        for execution_id, details in bad:
            with self.assertRaises(ValueError, msg=(execution_id, details)):
                parse_publisher_health(execution_id, details)

    def test_one_message_per_run_time_and_kind(self):
        import telegram_monitor as tm
        sent, claims = [], {}

        class Conn:
            def __enter__(self): return self
            def __exit__(self, *a): return False

        def claim(connection, source, execution_id):
            if (source, execution_id) in claims:
                return "duplicate", claims[(source, execution_id)]
            claims[(source, execution_id)] = len(claims) + 1
            return "claimed", claims[(source, execution_id)]

        monitor = TelegramMonitor.__new__(TelegramMonitor)
        monitor.database_url, monitor.token, monitor.chat_id = "postgresql://unused", "t", "c"
        monitor.send_message = lambda token, chat, text, *a: sent.append(text) or len(sent)
        saved = tm.psycopg.connect, tm.claim_delivery, tm.mark_sent
        tm.psycopg.connect = lambda *a, **k: Conn()
        tm.claim_delivery, tm.mark_sent = claim, lambda c, log_id, ids: None
        try:
            self.assertEqual(monitor.notify(tm.HEALTH_SOURCE, self.RUN, self.details())[0], "sent")
            # the check tick finds the same run time unpublished: the same id, so no second message
            self.assertEqual(monitor.notify(tm.HEALTH_SOURCE, self.RUN, self.details(status="missing"))[0], "duplicate")
            with self.assertRaises(ValueError):
                monitor.notify(tm.HEALTH_SOURCE, self.RUN, None)
        finally:
            tm.psycopg.connect, tm.claim_delivery, tm.mark_sent = saved
        self.assertEqual(len(sent), 1)
        self.assertIn("gagal", sent[0])


class ConsensusReportTests(unittest.TestCase):
    """EXEC-FI-DATE B (user go 2026-11-01, ERRORS M324): the weekly fixed-income consensus check, fixed shapes only."""

    RUN = "fi-consensus-US-2026-11-08-0000"

    def details(self, **over):
        return {"market": "US", "series": 26, "revised": 719, "missing": 1, "extra": 5, "unstable": 3,
                "items": [{"series": "US10Y/yield_to_maturity", "kind": "revised", "count": 719,
                           "first": "2016-01-04", "last": "2021-12-31"},
                          {"series": "US02Y/price", "kind": "missing", "count": 1, "first": "2026-10-21",
                           "last": "2026-10-21"}],
                "more_items": 0, "failed_series": [], "pulls": 3, "minutes": 9, "run_time": "2026-11-08 07:00", **over}

    def test_report_reads_in_plain_words(self):
        text = build_consensus_message(parse_consensus_report(self.RUN, self.details()))
        self.assertIn("⚠️ Cek konsensus fixed income mingguan — US, Sun 08 Nov 2026 07:00 WIB", text)
        self.assertIn("26 seri dibandingkan dengan 3 tarikan ulang TradingView (9 menit). Tidak ada data yang ditulis.", text)
        self.assertIn("Perlu keputusan: 719 nilai beda dari sumber, 1 tanggal tidak ada di database, 5 tanggal tidak ada di sumber", text)
        self.assertIn("• US10Y yield: 719 nilai beda dari sumber (04 Jan 2016 – 31 Dec 2021)", text)
        self.assertIn("• US02Y price: 1 tanggal tidak ada di database (21 Oct 2026)", text)
        self.assertIn("persetujuan Anda", text)
        clean = build_consensus_message(parse_consensus_report(
            "fi-consensus-manual-ID-2026-11-01-1130",
            self.details(market="ID", revised=0, missing=0, extra=0, unstable=0, items=[], run_time="2026-11-01 18:30")))
        self.assertIn("✅ Cek konsensus fixed income (manual) — ID", clean)
        self.assertIn("Semua seri sama dengan sumber.", clean)
        failed = build_consensus_message(parse_consensus_report(
            self.RUN, {"market": "US", "error": "ConnectionError", "pulls": 3, "minutes": 0, "run_time": "2026-11-08 07:00"}))
        self.assertIn("❌", failed)
        self.assertIn("Gagal: ConnectionError. Tidak ada data yang ditulis.", failed)

    def test_anything_but_the_fixed_shapes_is_refused(self):
        item = lambda **o: [{"series": "US02Y/price", "kind": "missing", "count": 1, "first": "2026-10-21",
                             "last": "2026-10-21", **o}]
        bad = [
            ("fi-consensus-ID-2026-11-08-0000", self.details()),           # market differs from the id
            ("consensus-US-2026-11-08", self.details()),
            (self.RUN, self.details(error="OSError: password=x")),
            (self.RUN, self.details(extra_field="x")),
            (self.RUN, self.details(revised=-1)),
            (self.RUN, self.details(series=True)),
            (self.RUN, self.details(items=item(series="../etc"))),
            (self.RUN, self.details(items=item(kind="deleted"))),
            (self.RUN, self.details(items=item(first="yesterday"))),
            (self.RUN, self.details(items=item(note="x"))),
            (self.RUN, self.details(failed_series=["drop table"])),
            (self.RUN, self.details(run_time="Sunday")),
            (self.RUN, "report"),
        ]
        for execution_id, details in bad:
            with self.assertRaises(ValueError, msg=(execution_id, details)):
                parse_consensus_report(execution_id, details)



class RedisCheckTests(unittest.TestCase):
    """EXEC-IDX-REDIS-PILOT tahap 1, 1.6: idx-redis-worker's daily check of the closed Redis candles, fixed shapes only."""

    RUN = "idx-redis-check-2026-12-10"

    @staticmethod
    def totals(**over):
        return {"tickers": 908, "postgres_bars": 15000, "redis_closed": 15000, "matching": 15000, "differing": 0,
                "missing_in_redis": 0, "missing_in_postgres": 0, "not_closed": 0, **over}

    def details(self, **over):
        frames = {tf: self.totals() for tf in ("5m", "15m", "1h", "4h", "D")}
        frames["15m"] = self.totals(matching=14998, differing=2)
        return {"session_date": "2026-12-10", "run_time": "2026-12-10 20:30", "error": None, "timeframes": frames,
                "items": [{"ticker": "BBCA", "tf": "15m", "kind": "differing", "count": 2, "first": "10:15"}],
                "more_items": 0, **over}

    def test_the_source_is_open(self):
        self.assertIn(REDIS_CHECK_SOURCE, SUPPORTED_SOURCES)

    def test_report_reads_in_plain_words(self):
        text = build_redis_check_message(parse_redis_check(self.RUN, self.details()))
        self.assertIn("⚠️ Cek harga live (Redis) lawan database — sesi Thu 10 Dec 2026, dicek 20:30 WIB", text)
        self.assertIn("15m: 14998 dari 15000 candle tersimpan cocok, 908 ticker; 2 beda nilai", text)
        self.assertIn("• BBCA 15m: 2 candle beda nilai, mulai 10:15 WIB", text)
        self.assertIn("--compare TICKER --tf 15m --date 2026-12-10", text)
        frames = {tf: self.totals() for tf in ("5m", "15m", "1h", "4h", "D")}
        clean = build_redis_check_message(parse_redis_check(
            "idx-redis-check-manual-2026-12-10-2105", self.details(timeframes=frames, items=[])))
        self.assertIn("✅ Cek harga live (Redis) lawan database (manual)", clean)
        self.assertIn("Semua candle tutup sama dengan database.", clean)
        failed = build_redis_check_message(parse_redis_check(
            self.RUN, self.details(error="OperationalError", timeframes={}, items=[])))
        self.assertIn("❌", failed)
        self.assertIn("Pengecekan gagal: OperationalError.", failed)

    def test_anything_but_the_fixed_shapes_is_refused(self):
        item = lambda **o: [{"ticker": "BBCA", "tf": "15m", "kind": "differing", "count": 2, "first": "10:15", **o}]
        frames = lambda **o: {**self.details()["timeframes"], **o}
        bad = [
            ("idx-redis-check-2026-12-11", self.details()),                 # session differs from the id
            ("idx-redis-check-manual-2026-12-10", self.details()),          # a manual id carries its time
            ("idx-redis-check-2026-12-10-2105", self.details()),
            ("redis-check-2026-12-10", self.details()),
            (self.RUN, self.details(error="OSError: password=x")),
            (self.RUN, self.details(error="OperationalError")),               # a failed check carries no counts
            (self.RUN, self.details(note="x")),
            (self.RUN, self.details(run_time="tonight")),
            (self.RUN, self.details(more_items=True)),
            (self.RUN, self.details(timeframes=frames(**{"1d": self.totals()}))),
            (self.RUN, self.details(timeframes={"D": self.totals()})),
            (self.RUN, self.details(timeframes=frames(D=self.totals(matching=-1)))),
            (self.RUN, self.details(timeframes=frames(D={**self.totals(), "note": 1}))),
            (self.RUN, self.details(items=item(ticker="../etc"))),
            (self.RUN, self.details(items=item(kind="deleted"))),
            (self.RUN, self.details(items=item(tf="1d"))),
            (self.RUN, self.details(items=item(first="24:00"))),
            (self.RUN, self.details(items=item(note="x"))),
            (self.RUN, self.details(items=item() * 26)),
            (self.RUN, "report"),
        ]
        for execution_id, details in bad:
            with self.assertRaises(ValueError, msg=(execution_id, details)):
                parse_redis_check(execution_id, details)


class AuditQueueHealthTests(unittest.TestCase):
    """EXEC-M334-ALERT (user go 2026-11-02: "OK A, Jalankan"; ERRORS M334): the audit queues' alarm, fixed shapes only."""

    STUCK = "audit-queue-audit-store-stuck-2026-11-02"

    def details(self, **overrides):
        values = {"service": "audit-store", "status": "stuck", "waiting": 566, "oldest_minutes": 7260, "gave_up": 0,
                  "error": "ClientError", "limit_minutes": 60}
        values.update(overrides)
        return values

    def test_each_kind_reads_in_plain_words_with_the_service_to_check(self):
        stuck = build_audit_queue_message(parse_audit_queue(self.STUCK, self.details()))
        self.assertIn("macet", stuck)
        self.assertIn("566 item menunggu", stuck)
        self.assertIn("121 jam 0 menit", stuck)
        self.assertIn("ClientError", stuck)
        self.assertIn("market-audit-store", stuck)
        self.assertIn("M334", stuck)
        gave_up = build_audit_queue_message(parse_audit_queue(
            "audit-queue-sandbox-gaveup-2026-11-02",
            self.details(service="sandbox", status="gave_up", gave_up=3, oldest_minutes=None, error="AuditUnavailable")))
        self.assertIn("3 item berhenti dicoba", gave_up)
        self.assertIn("market-python-sandbox", gave_up)
        unread = build_audit_queue_message(parse_audit_queue(
            "audit-queue-sql-governor-stuck-2026-11-02", self.details(service="sql-governor", waiting=None)))
        self.assertIn("jumlahnya tidak terbaca", unread)
        recovered = build_audit_queue_message(parse_audit_queue(
            "audit-queue-audit-store-recovered-2026-11-02", self.details(status="recovered", waiting=0,
                                                                         oldest_minutes=None, error=None)))
        self.assertIn("pulih", recovered)
        self.assertIn("tidak ada yang masih menunggu", recovered)

    def test_anything_but_the_fixed_shapes_is_refused(self):
        for execution_id, details in (
            (self.STUCK, self.details(service="sandbox")),                          # service differs from the id
            (self.STUCK, self.details(status="recovered")),                         # status differs from the id
            ("audit-queue-orc-stuck-2026-11-02", self.details(service="orc")),      # not an audit queue
            (self.STUCK, self.details(error="ClientError: An error occurred (403) bucket x")),   # free text
            (self.STUCK, self.details(waiting=-1)),
            (self.STUCK, self.details(oldest_minutes=None)),                        # stuck needs its age
            ("audit-queue-audit-store-gaveup-2026-11-02", self.details(status="gave_up", gave_up=0)),
            (self.STUCK, self.details(note="hello")),                               # unknown field
            (self.STUCK, None),
        ):
            with self.subTest(execution_id=execution_id, details=details):
                with self.assertRaises(ValueError):
                    parse_audit_queue(execution_id, details)

    def test_the_monitor_sends_it_once_per_id(self):
        import telegram_monitor as tm
        sent, claims = [], {}

        class Conn:
            def __enter__(self): return self
            def __exit__(self, *a): return False

        def claim(connection, source, execution_id):
            if (source, execution_id) in claims:
                return "duplicate", claims[(source, execution_id)]
            claims[(source, execution_id)] = len(claims) + 1
            return "claimed", claims[(source, execution_id)]

        monitor = TelegramMonitor.__new__(TelegramMonitor)
        monitor.database_url, monitor.token, monitor.chat_id = "postgresql://unused", "t", "c"
        monitor.send_message = lambda token, chat, text, *a: sent.append(text) or len(sent)
        saved = tm.psycopg.connect, tm.claim_delivery, tm.mark_sent
        tm.psycopg.connect = lambda *a, **k: Conn()
        tm.claim_delivery, tm.mark_sent = claim, lambda c, log_id, ids: None
        try:
            self.assertEqual(monitor.notify(tm.AUDIT_QUEUE_SOURCE, self.STUCK, self.details())[0], "sent")
            self.assertEqual(monitor.notify(tm.AUDIT_QUEUE_SOURCE, self.STUCK, self.details())[0], "duplicate")
        finally:
            tm.psycopg.connect, tm.claim_delivery, tm.mark_sent = saved
        self.assertEqual(len(sent), 1)

class PostgresRestartTests(unittest.TestCase):
    """EXEC-PG-RESTART-CRON (user go 2026-11-03): postgres-memory-cron's reports, fixed shapes only."""

    def report(self, kind="scheduled", event="success", **overrides):
        values = {"kind": kind, "event": event, "mode": "apply", "auto": True, "times_wib": "09:45,20:45",
                  "memory_gb": 3.9, "waited_minutes": 0, "seconds": 14, "edge_ready": 200, "memory_after_gb": 0.12}
        values.update(overrides)
        return f"pg-restart-{kind}-20261103T1345-{event}", values

    def message(self, kind="scheduled", event="success", **overrides):
        import telegram_monitor as tm
        return tm.build_postgres_restart_message(tm.parse_postgres_restart(*self.report(kind, event, **overrides)))

    def test_each_event_reads_in_plain_words(self):
        success = self.message()
        self.assertIn("✅ Restart Postgres sukses (terjadwal)", success)
        self.assertIn("14 detik", success)
        self.assertIn("3.90 GB → 0.12 GB", success)
        self.assertIn("Restart otomatis ON, jam 09:45 dan 20:45 WIB", success)
        manual = self.message("manual-telegram", "manual", seconds=None, edge_ready=None, memory_after_gb=None)
        self.assertIn("🔔 Permintaan restart Postgres diterima (manual dari tombol Telegram)", manual)
        started = self.message("manual-railway", "started", waited_minutes=10)
        self.assertIn("⏳ Restart Postgres dimulai (manual dari Railway (Run Now))", started)
        self.assertIn("Sudah menunggu 10 menit", started)
        refused = self.message("manual-telegram", "refused", reasons=["cron_due", "user_runs"], auto=False)
        self.assertIn("⚠️ Restart Postgres tidak dijalankan", refused)
        self.assertIn("ada cron lain dalam 45 menit; ada pertanyaan user yang sedang berjalan di EDGE", refused)
        self.assertIn("Restart otomatis OFF", refused)
        failed = self.message(event="failed", reasons=["postgres_not_back"])
        self.assertIn("❌", failed)
        self.assertIn("tidak hidup kembali", failed)
        check = self.message(event="check", mode="check", would_restart=False, reasons=["memory_low"])
        self.assertIn("🧪 Uji restart Postgres", check)
        self.assertIn("tidak akan dijalankan (memori rendah", check)

    def test_an_eviction_reads_in_plain_words(self):
        """EXEC-PG-EVICT (user go 2026-12-12): the cache dropped without a restart; the cron sends no times_wib."""
        base = dict(action="evict", times_wib=None, seconds=None, edge_ready=None)   # None: the key the cron leaves out
        evicted = self.message("scheduled", "evicted", ms=1400, memory_gb=1.91, memory_after_gb=0.24, **base)
        self.assertIn("🧹 Cache Postgres dibuang (terjadwal), tanpa restart", evicted)
        self.assertIn("1.91 GB → 0.24 GB dalam 1.4 detik", evicted)
        self.assertIn("Buang cache otomatis ON (tiap 30 menit", evicted)
        self.assertNotIn("09:45", evicted)
        refused = self.message("manual-railway", "refused", reasons=["job_running", "autovacuum"], **base)
        self.assertIn("⚠️ Cache Postgres tidak dibuang (manual dari Railway (Run Now))", refused)
        self.assertIn("ada job yang sedang berjalan", refused)
        failed = self.message("scheduled", "failed", reasons=["evict_failed"], **base)
        self.assertIn("❌ Buang cache Postgres gagal", failed)
        self.assertIn("tidak di-restart", failed)
        check = self.message("scheduled", "check", mode="check", would_restart=True, **base)
        self.assertIn("🧪 Uji buang cache Postgres", check)
        restart_refused = self.message("manual-telegram", "refused", reasons=["open_transaction", "broker_round"],
                                       seconds=None, edge_ready=None)
        self.assertIn("transaksi database yang masih terbuka", restart_refused)
        self.assertIn("Tekan lagi sesudah job selesai", restart_refused)

    def test_an_eviction_never_claims_a_restart(self):
        import telegram_monitor as tm
        for event in ("started", "success", "manual"):
            execution_id, details = self.report("scheduled", event, action="evict")
            with self.subTest(event=event), self.assertRaises(ValueError):
                tm.parse_postgres_restart(execution_id, details)
        execution_id, details = self.report("scheduled", "evicted")              # no action: a restart report
        with self.assertRaises(ValueError):
            tm.parse_postgres_restart(execution_id, details)

    def test_anything_but_the_fixed_shapes_is_refused(self):
        import telegram_monitor as tm
        bad = [
            self.report(kind="scheduled", event="success", kind_="x"),                 # unknown field
            self.report(event="refused"),                                             # refused needs a reason
            self.report(event="check", mode="check"),                                 # check needs would_restart
            self.report(reasons=["rm -rf"]),                                          # free text as a reason
            self.report(times_wib="9:45; drop"),
            self.report(memory_gb=-1),
            self.report(seconds=True),
            self.report(mode="force"),
            self.report(action="delete"),
            self.report(action="evict", event="evicted", ms=-1),
            ("pg-restart-other-20261103T1345-success", self.report()[1]),            # unknown kind
            (self.report()[0], dict(self.report()[1], event="started")),             # event differs from the id
            (self.report()[0], None),
        ]
        for execution_id, details in bad:
            with self.subTest(execution_id=execution_id, details=details):
                with self.assertRaises(ValueError):
                    tm.parse_postgres_restart(execution_id, details)

    def test_the_monitor_sends_it_once_per_id(self):
        import telegram_monitor as tm
        sent, claims = [], {}

        class Conn:
            def __enter__(self): return self
            def __exit__(self, *a): return False

        def claim(connection, source, execution_id):
            if (source, execution_id) in claims:
                return "duplicate", claims[(source, execution_id)]
            claims[(source, execution_id)] = len(claims) + 1
            return "claimed", claims[(source, execution_id)]

        monitor = TelegramMonitor.__new__(TelegramMonitor)
        monitor.database_url, monitor.token, monitor.chat_id = "postgresql://unused", "t", "c"
        monitor.send_message = lambda token, chat, text, *a: sent.append(text) or len(sent)
        saved = tm.psycopg.connect, tm.claim_delivery, tm.mark_sent
        tm.psycopg.connect = lambda *a, **k: Conn()
        tm.claim_delivery, tm.mark_sent = claim, lambda c, log_id, ids: None
        try:
            self.assertEqual(monitor.notify(tm.POSTGRES_RESTART_SOURCE, *self.report())[0], "sent")
            self.assertEqual(monitor.notify(tm.POSTGRES_RESTART_SOURCE, *self.report())[0], "duplicate")
        finally:
            tm.psycopg.connect, tm.claim_delivery, tm.mark_sent = saved
        self.assertEqual(len(sent), 1)
        self.assertIn("sukses", sent[0])


class PublishSignalTests(unittest.TestCase):
    """EXEC-PUBLISH-FLOW (user go 2026-11-05: "kalau cron selesai, dia trigger ke publisher")."""

    class Conn:
        def __init__(self, inserted=True, changed_series=0):
            self.sql, self.inserted, self.changed_series, self.commits = [], inserted, changed_series, 0

        def execute(self, sql, params=()):
            self.sql.append((sql, params))
            conn = self
            class Result:
                def fetchone(self):
                    return (7,) if "INSERT INTO" in sql and conn.inserted else None
            return Result()

        def cursor(self):
            conn = self
            class Cursor:
                def __enter__(self): return self
                def __exit__(self, *a): return False
                def execute(self, sql, params=()): conn.sql.append((sql, params))
                def fetchone(self): return (conn.changed_series,)
            return Cursor()

        def commit(self): self.commits += 1
        def rollback(self): pass

    def monitor(self, run_now=None):
        import os
        sent = []
        m = TelegramMonitor.__new__(TelegramMonitor)
        m.token, m.chat_id = "t", "c"
        m.send_message = lambda token, chat, text, *a: sent.append(text) or 1
        m.run_now = run_now or (lambda token, instance: True)
        os.environ["PUBLISH_RAILWAY_TOKEN"] = "x" * 36
        os.environ["TERMINAL_PUBLISHER_SERVICE_INSTANCE_ID"] = "33466de4-5f96-4a01-bb9c-e851f2be2d3f"
        os.environ.pop("PUBLISH_TRIGGER_ENABLED", None)
        return m, sent

    def tearDown(self):
        import os
        for name in ("PUBLISH_RAILWAY_TOKEN", "TERMINAL_PUBLISHER_SERVICE_INSTANCE_ID", "PUBLISH_TRIGGER_ENABLED"):
            os.environ.pop(name, None)

    def test_a_finished_run_that_changed_data_records_one_signal_and_presses_run_now(self):
        pressed = []
        m, sent = self.monitor(lambda token, instance: pressed.append(instance) or True)
        conn = self.Conn()
        self.assertEqual(m.request_publication(conn, "Monitoring_Price_ALL", "e1", "DAILY", 845), "triggered")
        self.assertEqual(pressed, ["33466de4-5f96-4a01-bb9c-e851f2be2d3f"])
        self.assertIn("TRIGGERED", conn.sql[-1][1])
        self.assertEqual(sent, [])

    def test_nothing_starts_without_a_change_twice_or_when_switched_off(self):
        import os
        pressed = []
        m, _ = self.monitor(lambda token, instance: pressed.append(1) or True)
        self.assertEqual(m.request_publication(self.Conn(), "Monitoring_Fixed_Income", "e2", "RECOVERY", 0), "not_needed")
        self.assertEqual(m.request_publication(self.Conn(inserted=False), "Monitoring_Price_ALL", "e1", "DAILY", 9),
                         "duplicate")
        os.environ["PUBLISH_TRIGGER_ENABLED"] = "false"
        self.assertEqual(m.request_publication(self.Conn(), "Monitoring_Price_ALL", "e3", "DAILY", 9), "disabled")
        self.assertEqual(pressed, [])

    def test_a_refused_run_now_is_told_at_once_and_a_missing_token_is_recorded(self):
        import os
        def refused(token, instance):
            raise RuntimeError("Railway API refused the Run Now request")
        m, sent = self.monitor(refused)
        conn = self.Conn()
        self.assertEqual(m.request_publication(conn, "Monitoring_Stockbit_Update", "e4", None, 23000), "failed")
        self.assertIn("RuntimeError", conn.sql[-1][1])
        self.assertEqual(len(sent), 1)
        self.assertIn("Pemicu Terminal publisher gagal", sent[0])
        self.assertNotIn("x" * 36, sent[0])
        m, sent = self.monitor()
        os.environ.pop("PUBLISH_RAILWAY_TOKEN")
        conn = self.Conn()
        self.assertEqual(m.request_publication(conn, "Monitoring_Price_ALL", "e5", "DAILY", 3), "not_configured")
        self.assertEqual(sent, [])

    def test_what_changed_comes_from_each_loader_s_own_facts(self):
        from telegram_monitor import publish_changed
        price = summary(updated_symbols=844, run_type="RECOVERY")
        self.assertEqual(publish_changed(self.Conn(), "Monitoring_Price_ALL", "e", price), (844, "RECOVERY"))
        fi = summary(updated_symbols=26, run_type="RECOVERY")
        self.assertEqual(publish_changed(self.Conn(changed_series=0), "Monitoring_Fixed_Income",
                                         "00000000-0000-0000-0000-000000000000", fi), (0, "RECOVERY"))
        failed = StockbitUpdateSummary("e", "APPLY", "FAILED", datetime(2026, 11, 5, tzinfo=timezone.utc),
                                       datetime(2026, 11, 5, tzinfo=timezone.utc), None, (), None, {}, {}, {}, {}, "x")
        self.assertEqual(publish_changed(self.Conn(), "Monitoring_Stockbit_Update", "e", failed), (0, None))
        done = StockbitUpdateSummary("e", "APPLY", "SUCCESS", datetime(2026, 11, 5, tzinfo=timezone.utc),
                                     datetime(2026, 11, 5, tzinfo=timezone.utc), None, ("2026-11-04",), 23000, {}, {},
                                     {}, {}, None)
        self.assertEqual(publish_changed(self.Conn(), "Monitoring_Stockbit_Update", "e", done), (23000, None))

    def test_the_intraday_request_has_a_fixed_shape(self):
        from telegram_monitor import parse_publish_request
        self.assertEqual(parse_publish_request("intraday-1", {"loader": "idx-intraday-cron", "changed": 38505}),
                         ("idx-intraday-cron", 38505))
        for details in ({"loader": "idx-intraday-cron"}, {"loader": "Bad Name", "changed": 1},
                        {"loader": "idx-intraday-cron", "changed": -1}, {"loader": "x", "changed": True},
                        {"loader": "x", "changed": 1, "note": "free text"}, None):
            with self.assertRaises(ValueError):
                parse_publish_request("intraday-1", details)

    def test_the_publisher_waiting_alert_reads_in_plain_words(self):
        health = parse_publisher_health("terminal-publish-manual-2026-11-05-1702-waiting",
                                        {"status": "waiting", "run_time": "2026-11-05 17:02", "manual": True,
                                         "stage": "loaders", "minutes": 45})
        text = build_publisher_message(health)
        self.assertIn("menunggu cron data selesai lebih dari 45 menit", text)
        self.assertIn("dipicu cron data", text)


def test_the_radar_step_is_one_line_and_its_failure_a_warning():
    """EXEC-RADAR R2: features.radar of the round (QA 2026-11-14: a Radar failure no longer fails the round)."""
    import telegram_monitor as tm
    assert tm.radar_lines(None) == [] and tm.radar_lines({"skipped": "not backfilled"}) == []
    assert tm.radar_lines({"tickers": 2, "since": "2026-11-06", "dates": ["2026-11-06", "2026-11-09"]}) == [
        "Radar: 2 tanggal dihitung ulang (dari 2026-11-06)"]
    line = tm.radar_lines({"failed": "RefreshFailed: Feature 07 reconcile"})[0]
    assert line.startswith("⚠️ Radar tidak diperbarui") and "RefreshFailed" in line


def test_the_index_entity_step_is_one_line_and_its_failure_a_warning():
    """EXEC-INDEX-GROUP-HISTORY stage 8: index_result.entities of the round; a failure is a warning, IHSG stands."""
    import telegram_monitor as tm
    assert tm.index_entity_lines(None) == []
    assert tm.index_entity_lines({"entities": 76, "since": None}) == ["Indeks, sektor dan grup: 76 entitas diperbarui"]
    assert tm.index_entity_lines({"entities": 0}) == ["Indeks, sektor dan grup: sudah terbaru"]
    line = tm.index_entity_lines({"failed": "RuntimeError: members raw/Feature 05 mismatch"})[0]
    assert line.startswith("⚠️ Indeks, sektor dan grup tidak diperbarui") and "mismatch" in line


class BrokerBasisReportTests(unittest.TestCase):
    """EXEC-BACKTEST-REVAMP P9.4: terminal-publisher's daily list of corporate actions whose broker basis needs attention."""
    ID = "broker-basis-2026-11-16"

    def details(self, **overrides):
        items = [{"ticker": "FORU", "ex": "2026-09-22", "type": "RIGHT_ISSUE", "status": "same", "price": "raw"},
                 {"ticker": "PSSI", "ex": "2026-11-06", "type": "BONUS_SHARE", "status": "pending", "price": None},
                 {"ticker": "ATIC", "ex": "2026-10-01", "type": "RIGHT_ISSUE", "status": "unresolved", "price": "adjusted"}]
        values = {"date": "2026-11-16", "total": 3, "items": items}
        values.update(overrides)
        return values

    def test_the_message_names_each_action_and_what_to_do(self):
        import telegram_monitor as tm
        text = tm.build_broker_basis_message(tm.parse_broker_basis(self.ID, self.details()))
        self.assertIn("3 aksi korporasi perlu perhatian", text)
        self.assertIn("FORU rights issue, ex 22 Sep 2026: riwayat harga belum ditarik ulang", text)
        self.assertIn("PSSI saham bonus, ex 06 Nov 2026: menunggu cukup hari bursa", text)
        self.assertIn("ATIC rights issue, ex 01 Oct 2026: selisih harga broker lawan harga tidak cocok", text)
        self.assertIn("UPDATE_TABLE.md bagian C", text)
        more = tm.build_broker_basis_message(tm.parse_broker_basis(self.ID, self.details(total=40)))
        self.assertIn("dan 37 lainnya", more)

    def test_anything_outside_the_fixed_shape_is_refused(self):
        import telegram_monitor as tm
        item = self.details()["items"][0]
        for execution_id, details in (
            ("broker-basis-2026-11-15", self.details()),                                  # date differs from the id
            (self.ID, self.details(total=0)),
            (self.ID, self.details(items=[])),
            (self.ID, self.details(items=[{**item, "ticker": "foru; drop"}])),             # free text
            (self.ID, self.details(items=[{**item, "type": "DIVIDEND"}])),                 # not a price action
            (self.ID, self.details(items=[{**item, "status": "terms", "price": "adjusted"}])),   # needs no attention
            (self.ID, self.details(items=[{**item, "ex": "2026-13-40"}])),
            (self.ID, self.details(items=[{**item, "note": "x"}])),                         # unknown field
            (self.ID, {**self.details(), "note": "x"}),
            (self.ID, None),
        ):
            with self.subTest(execution_id=execution_id, details=details):
                with self.assertRaises(ValueError):
                    tm.parse_broker_basis(execution_id, details)

    def test_the_price_breaks_are_listed_in_the_same_message(self):
        # ERRORS M668 (user 2026-12-11: "gabung saja dengan pesan telegram Basis harga lawan data broker")
        import telegram_monitor as tm
        breaks = [{"ticker": "PSSI", "ratio": 1.033333, "through": "2026-11-05", "since": "2026-12-11",
                   "ex": "2026-11-06", "type": "BONUS_SHARE"},
                  {"ticker": "PPGL", "ratio": 1.666667, "through": "2026-09-03", "since": "2026-12-11", "ex": None,
                   "type": None}]
        text = tm.build_broker_basis_message(tm.parse_broker_basis(
            self.ID, self.details(breaks=breaks, breaks_total=3)))
        self.assertIn("3 aksi korporasi perlu perhatian; 3 patahan harga", text)
        self.assertIn("• PSSI: harga sampai 05 Nov 2026 = TradingView × 1,0333; sesudah saham bonus ex 06 Nov 2026; "
                      "terlihat sejak 11 Dec 2026", text)
        self.assertIn("• PPGL: harga sampai 03 Sep 2026 = TradingView × 1,6667; terlihat sejak 11 Dec 2026", text)
        self.assertIn("dan 1 patahan lainnya", text)
        only = tm.build_broker_basis_message(tm.parse_broker_basis(
            self.ID, self.details(total=0, items=[], breaks=breaks[:1], breaks_total=1)))
        self.assertTrue(only.startswith("⚠️ Basis harga lawan data broker (16 Nov 2026): 1 patahan harga\n"))
        self.assertNotIn("aksi korporasi perlu perhatian", only)
        self.assertIn("3 aksi korporasi perlu perhatian\n", tm.build_broker_basis_message(       # no breaks: as before
            tm.parse_broker_basis(self.ID, self.details())))
        brk = breaks[0]
        for bad in ({**brk, "ratio": 1}, {**brk, "ratio": True}, {**brk, "ratio": -2.0}, {**brk, "ticker": "pssi x"},
                    {**brk, "ex": None}, {**brk, "type": "DIVIDEND"}, {**brk, "through": "2026-02-30"},
                    {**brk, "note": "x"}):
            with self.subTest(bad=bad), self.assertRaises(ValueError):
                tm.parse_broker_basis(self.ID, self.details(breaks=[bad], breaks_total=1))
        for details in (self.details(breaks=[], breaks_total=0), self.details(breaks=breaks, breaks_total=1),
                        self.details(breaks=breaks), self.details(total=0, items=[])):
            with self.subTest(details=details), self.assertRaises((ValueError, KeyError)):
                tm.parse_broker_basis(self.ID, details)

    def test_the_intraday_sessions_off_the_daily_scale_are_listed_in_the_same_message(self):
        # ERRORS M1477 (UD669, user 2026-12-27)
        import telegram_monitor as tm
        off = [{"ticker": "RDTX", "date": "2026-11-23", "timeframes": ["4h", "5m", "1h", "15m"], "kind": "scale", "ratio": 20.0},
               {"ticker": "ZYRX", "date": "2025-11-17", "timeframes": ["1h", "4h"], "kind": "bars", "ratio": 1.2065}]
        only = tm.build_broker_basis_message(tm.parse_broker_basis(
            self.ID, self.details(total=0, items=[], intraday=off, intraday_total=3)))
        self.assertTrue(only.startswith("⚠️ Basis harga lawan data broker (16 Nov 2026): 3 hari candle intraday tidak cocok\n"))
        self.assertIn("• RDTX 23 Nov 2026 (5m, 15m, 1h, 4h): beda skala, harga harian = intraday × 20\n", only)
        self.assertIn("• ZYRX 17 Nov 2025 (1h, 4h): sebagian candle hilang, penutupan harian = intraday × 1,2065\n… dan 1 hari lainnya", only)
        brk = [{"ticker": "PSSI", "ratio": 1.033333, "through": "2026-11-05", "since": "2026-12-11", "ex": None, "type": None}]
        both = tm.build_broker_basis_message(tm.parse_broker_basis(
            self.ID, self.details(breaks=brk, breaks_total=1, intraday=off, intraday_total=2)))
        self.assertIn("3 aksi korporasi perlu perhatian; 1 patahan harga; 2 hari candle intraday tidak cocok", both)
        for bad in ({**off[0], "ratio": 1}, {**off[0], "ratio": True}, {**off[0], "kind": "other"}, {**off[0], "timeframes": []}, {**off[0], "timeframes": ["2h"]},
                    {**off[0], "timeframes": [["5m"]]}, {**off[0], "date": "2026-02-30"}, {**off[0], "ticker": "rdtx x"}, {**off[0], "note": "x"}):
            with self.subTest(bad=bad), self.assertRaises(ValueError):
                tm.parse_broker_basis(self.ID, self.details(intraday=[bad], intraday_total=1))
        for details in (self.details(intraday=[], intraday_total=0), self.details(intraday=off, intraday_total=1),
                        self.details(intraday=off)):
            with self.subTest(details=details), self.assertRaises(ValueError):
                tm.parse_broker_basis(self.ID, details)

    def test_the_daily_candles_adjusted_twice_are_listed_in_the_same_message(self):
        # ERRORS M1502 (UD672, user 2026-12-27)
        import telegram_monitor as tm
        off = [{"ticker": "PUDP", "date": "2024-06-28", "factor": 2.0}, {"ticker": "ELPI", "date": "2026-07-01", "factor": 1.195972}]
        only = tm.build_broker_basis_message(tm.parse_broker_basis(self.ID, self.details(total=0, items=[], daily=off, daily_total=3)))
        self.assertTrue(only.startswith("⚠️ Basis harga lawan data broker (16 Nov 2026): 3 candle harian salah skala\n"))
        self.assertIn("• PUDP 28 Jun 2024: harga seharusnya × 2\n• ELPI 01 Jul 2026: harga seharusnya × 1,196\n… dan 1 candle lainnya", only)
        intraday = [{"ticker": "RDTX", "date": "2026-11-23", "timeframes": ["1h"], "kind": "scale", "ratio": 20.0}]
        both = tm.build_broker_basis_message(tm.parse_broker_basis(
            self.ID, self.details(daily=off, daily_total=2, intraday=intraday, intraday_total=1)))
        self.assertIn("3 aksi korporasi perlu perhatian; 2 candle harian salah skala; 1 hari candle intraday tidak cocok", both)
        for bad in ({**off[0], "factor": 1}, {**off[0], "factor": True}, {**off[0], "date": "2024-06-31"}, {**off[0], "ticker": "pudp x"},
                    {**off[0], "note": "x"}):
            with self.subTest(bad=bad), self.assertRaises(ValueError):
                tm.parse_broker_basis(self.ID, self.details(daily=[bad], daily_total=1))
        for details in (self.details(daily=[], daily_total=0), self.details(daily=off, daily_total=1), self.details(daily=off)):
            with self.subTest(details=details), self.assertRaises(ValueError):
                tm.parse_broker_basis(self.ID, details)

    def test_the_monitor_sends_it_once_per_day(self):
        import telegram_monitor as tm
        sent, claims = [], {}

        class Conn:
            def __enter__(self): return self
            def __exit__(self, *a): return False

        def claim(connection, source, execution_id):
            if (source, execution_id) in claims:
                return "duplicate", claims[(source, execution_id)]
            claims[(source, execution_id)] = len(claims) + 1
            return "claimed", claims[(source, execution_id)]

        monitor = TelegramMonitor.__new__(TelegramMonitor)
        monitor.database_url, monitor.token, monitor.chat_id = "postgresql://unused", "t", "c"
        monitor.send_message = lambda token, chat, text, *a: sent.append(text) or len(sent)
        saved = tm.psycopg.connect, tm.claim_delivery, tm.mark_sent
        tm.psycopg.connect = lambda *a, **k: Conn()
        tm.claim_delivery, tm.mark_sent = claim, lambda c, log_id, ids: None
        try:
            self.assertEqual(monitor.notify(tm.BASIS_SOURCE, self.ID, self.details())[0], "sent")
            self.assertEqual(monitor.notify(tm.BASIS_SOURCE, self.ID, self.details())[0], "duplicate")
            # Stage C2 (lens 2 F7): a changed list the same day carries another digest in its id and is sent
            self.assertEqual(monitor.notify(tm.BASIS_SOURCE, self.ID + "-0a1b2c3d", self.details())[0], "sent")
        finally:
            tm.psycopg.connect, tm.claim_delivery, tm.mark_sent = saved
        self.assertEqual(len(sent), 2)

    def test_a_long_report_is_split_under_telegrams_limit(self):
        """Stage C2 (lens 2 F6): 30 items with long reasons reach about 5,500 characters; each message stays under the
        limit and together they hold every line."""
        import telegram_monitor as tm
        item = {"ex": "2026-09-22", "type": "REVERSE_SPLIT", "status": "unresolved", "price": "raw"}
        items = [{**item, "ticker": f"ABCDEFGHIJK{chr(65 + k % 26)}"} for k in range(30)]
        report = tm.parse_broker_basis(self.ID + "-0a1b2c3d", self.details(total=30, items=items))
        whole = tm.build_broker_basis_message(report)
        self.assertGreater(len(whole), tm.MAX_TELEGRAM_TEXT)
        parts = tm.build_broker_basis_messages(report)
        self.assertGreater(len(parts), 1)
        self.assertTrue(all(len(p) <= tm.MAX_TELEGRAM_TEXT for p in parts))
        self.assertEqual("\n".join(parts), whole)
        self.assertIn("UPDATE_TABLE.md bagian C", parts[-1])


class EdgeAccountTests(unittest.TestCase):
    """EXEC-SYNC-15DES (the user, 2026-12-15): edge-bff's notices about an account (a registration, the day's
    registrations), source EDGE_Account, opened by edge-bff's own secret and accepted in one fixed shape."""
    ID = "account-7"

    def details(self, **overrides):
        return {"notice_id": 7, "site": "live", "kind": "registration", "username": "ana_putri", "date": "2026-12-15",
                "count": 1, "total": 12, **overrides}

    def test_a_registration_and_a_days_summary_are_read_and_worded(self):
        import telegram_monitor as tm
        notice = tm.parse_edge_account(self.ID, self.details())
        text = tm.build_account_message(notice)
        for part in ("Akun baru terdaftar (situs live)", "ana_putri", "2026-12-15", "Total akun aktif: 12"):
            self.assertIn(part, text)
        digest = tm.parse_edge_account(self.ID, self.details(kind="registration_digest", username="", count=31,
                                                             date="2026-12-14"))
        text = tm.build_account_message(digest)
        for part in ("Ringkasan pendaftaran 2026-12-14", "Akun baru hari itu: 31", "Total akun aktif: 12"):
            self.assertIn(part, text)

    def test_anything_else_is_refused(self):
        import telegram_monitor as tm
        for execution_id, details in (
            ("account-8", self.details()),                                   # another notice's number
            ("support-7", self.details()),
            (self.ID, self.details(notice_id="7")),
            (self.ID, self.details(notice_id=True)),
            (self.ID, self.details(site="prod")),
            (self.ID, self.details(kind="payment")),
            (self.ID, self.details(username="Ana Putri")),
            (self.ID, self.details(username="ana@example.com")),             # an address never comes here
            (self.ID, self.details(kind="registration_digest")),             # a summary names no account
            (self.ID, self.details(date="15-12-2026")),
            (self.ID, self.details(date="2026-02-30")),
            (self.ID, self.details(count=0)),
            (self.ID, self.details(count=2)),                                # one registration is one account
            (self.ID, self.details(count=True)),
            (self.ID, self.details(total=-1)),
            (self.ID, self.details(total="12")),
            (self.ID, {**self.details(), "email": "ana@example.com"}),
            (self.ID, {k: v for k, v in self.details().items() if k != "total"}),
            (self.ID, None),
        ):
            with self.subTest(execution_id=execution_id, details=details):
                with self.assertRaises(ValueError):
                    tm.parse_edge_account(execution_id, details)

    def test_the_monitor_sends_it_once_per_notice(self):
        import telegram_monitor as tm
        sent, claims = [], {}

        class Conn:
            def __enter__(self): return self
            def __exit__(self, *a): return False

        def claim(connection, source, execution_id):
            if (source, execution_id) in claims:
                return "duplicate", claims[(source, execution_id)]
            claims[(source, execution_id)] = len(claims) + 1
            return "claimed", claims[(source, execution_id)]

        monitor = TelegramMonitor.__new__(TelegramMonitor)
        monitor.database_url, monitor.token, monitor.chat_id = "postgresql://unused", "t", "c"
        monitor.send_message = lambda token, chat, text, *a: sent.append(text) or len(sent)
        saved = tm.psycopg.connect, tm.claim_delivery, tm.mark_sent
        tm.psycopg.connect = lambda *a, **k: Conn()
        tm.claim_delivery, tm.mark_sent = claim, lambda c, log_id, ids: None
        try:
            self.assertEqual(monitor.notify(tm.ACCOUNT_SOURCE, self.ID, self.details())[0], "sent")
            self.assertEqual(monitor.notify(tm.ACCOUNT_SOURCE, self.ID, self.details())[0], "duplicate")
        finally:
            tm.psycopg.connect, tm.claim_delivery, tm.mark_sent = saved
        self.assertEqual(len(sent), 1)
        self.assertIn("Akun baru terdaftar", sent[0])

    def test_edge_bffs_secret_opens_it_and_the_main_secret_does_not(self):
        import telegram_monitor as tm
        self.assertIn(tm.ACCOUNT_SOURCE, tm.SUPPORTED_SOURCES)
        self.assertEqual(tm.EDGE_BFF_SOURCES, {tm.SUPPORT_SOURCE, tm.ACCOUNT_SOURCE, tm.ALERT_HEALTH_SOURCE, tm.SCREENER_TABLE_SOURCE})
        own = tm.secret_opens("support-secret", "main-secret", "support-secret")
        main = tm.secret_opens("main-secret", "main-secret", "support-secret")
        self.assertTrue(own(tm.ACCOUNT_SOURCE) and own(tm.SUPPORT_SOURCE))
        self.assertFalse(own(tm.POSTGRES_RESTART_SOURCE))
        self.assertFalse(main(tm.ACCOUNT_SOURCE) or main(tm.SUPPORT_SOURCE))
        self.assertTrue(main(tm.POSTGRES_RESTART_SOURCE))
        self.assertIsNone(tm.secret_opens("support-secret", "main-secret", ""))      # unset: the source is closed


class EdgeSupportTests(unittest.TestCase):
    """Phase 4, the contact-support panel (the user, 2026-11-22): edge-bff's summary of each support message, in a fixed
    shape, opened by its own secret only (apps/edge-bff/app/support.py telegram_details)."""
    ID = "support-12"

    def details(self, **overrides):
        values = {"ticket_id": 12, "site": "live", "kind": "bug", "subject": "The chart does not load",
                  "sender": "alice", "plan": "free", "images": 2, "link": "https://admin.example.test/admin?ticket=12"}
        values.update(overrides)
        return values

    def test_the_message_names_the_ticket_and_where_to_read_it(self):
        import telegram_monitor as tm
        text = tm.build_support_message(tm.parse_edge_support(self.ID, self.details()))
        self.assertEqual(text.split("\n"), [
            "📮 Pesan support #12 (situs live)",
            "Jenis: Bug / ada yang tidak berfungsi",
            "Judul: The chart does not load",
            "Dari: alice (paket free) · 2 gambar",
            "Isi lengkap dan gambarnya ada di email admin dan di halaman admin:",
            "https://admin.example.test/admin?ticket=12"])
        bare = tm.build_support_message(tm.parse_edge_support(self.ID, self.details(images=0, link="", plan="")))
        self.assertIn("Dari: alice\n", bare)
        self.assertTrue(bare.endswith("Isi lengkap ada di email admin; balas email itu untuk menjawab pengirimnya."))
        family = "\U0001F468\u200d\U0001F469\u200d\U0001F467"                  # the joiners an emoji needs are kept
        self.assertIn(family, tm.build_support_message(tm.parse_edge_support(self.ID, self.details(subject=family))))

    def test_anything_outside_the_fixed_shape_is_refused(self):
        import telegram_monitor as tm
        for execution_id, details in (
            ("support-13", self.details()),                                            # the id differs
            ("support-13", self.details(link="")),                                   # the id differs, no link to tell
            ("support-012", self.details()),
            ("ticket-12", self.details()),
            (self.ID, self.details(ticket_id=True)),
            (self.ID, self.details(ticket_id="12")),
            (self.ID, self.details(site="staging")),
            (self.ID, self.details(kind="other")),
            (self.ID, self.details(subject="")),
            (self.ID, self.details(subject=" padded ")),
            (self.ID, self.details(subject="x" * 121)),
            (self.ID, self.details(subject="two\nlines")),
            (self.ID, self.details(subject="abc\u202edef")),                           # a direction override
            (self.ID, self.details(subject="ad\u200bmin")),                           # a zero-width space
            (self.ID, self.details(sender="Alice Smith")),
            (self.ID, self.details(sender="al")),
            (self.ID, self.details(plan="free plan")),
            (self.ID, self.details(images=4)),
            (self.ID, self.details(images=True)),
            (self.ID, self.details(link="http://admin.example.test/admin?ticket=12")),
            (self.ID, self.details(link="https://admin.example.test/admin?ticket=13")),  # another ticket
            (self.ID, self.details(link="https://admin.example.test/other?ticket=12")),
            (self.ID, {**self.details(), "body": "the description"}),                 # the text never comes here
            (self.ID, {k: v for k, v in self.details().items() if k != "plan"}),
            (self.ID, None),
        ):
            with self.subTest(execution_id=execution_id, details=details):
                with self.assertRaises(ValueError):
                    tm.parse_edge_support(execution_id, details)

    def test_the_monitor_sends_it_once_per_ticket(self):
        import telegram_monitor as tm
        sent, claims = [], {}

        class Conn:
            def __enter__(self): return self
            def __exit__(self, *a): return False

        def claim(connection, source, execution_id):
            if (source, execution_id) in claims:
                return "duplicate", claims[(source, execution_id)]
            claims[(source, execution_id)] = len(claims) + 1
            return "claimed", claims[(source, execution_id)]

        monitor = TelegramMonitor.__new__(TelegramMonitor)
        monitor.database_url, monitor.token, monitor.chat_id = "postgresql://unused", "t", "c"
        monitor.send_message = lambda token, chat, text, *a: sent.append(text) or len(sent)
        saved = tm.psycopg.connect, tm.claim_delivery, tm.mark_sent
        tm.psycopg.connect = lambda *a, **k: Conn()
        tm.claim_delivery, tm.mark_sent = claim, lambda c, log_id, ids: None
        try:
            self.assertEqual(monitor.notify(tm.SUPPORT_SOURCE, self.ID, self.details())[0], "sent")
            self.assertEqual(monitor.notify(tm.SUPPORT_SOURCE, self.ID, self.details())[0], "duplicate")
        finally:
            tm.psycopg.connect, tm.claim_delivery, tm.mark_sent = saved
        self.assertEqual(len(sent), 1)
        self.assertIn("Pesan support #12", sent[0])

    def test_each_secret_opens_its_own_sources_and_the_body_is_read_only_after_it(self):
        import threading
        import urllib.request
        from http.server import ThreadingHTTPServer
        import telegram_monitor as tm
        calls = []

        class Monitor:
            def notify(self, source, execution_id, details):
                calls.append(source)
                return "sent", 1

        server = ThreadingHTTPServer(("127.0.0.1", 0), tm.Handler)
        server.monitor, server.notify_secret, server.support_secret = Monitor(), "main-secret", "support-secret"
        thread = threading.Thread(target=server.serve_forever, daemon=True)
        thread.start()

        def post(secret, source, body=None):
            data = body if body is not None else json.dumps(
                {"source_table": source, "execution_id": self.ID, "details": self.details()}).encode()
            request = urllib.request.Request(f"http://127.0.0.1:{server.server_port}/notify", data=data, method="POST",
                                             headers={"X-Notify-Secret": secret, "Content-Type": "application/json"})
            try:
                with urllib.request.urlopen(request, timeout=5) as answer:
                    return answer.status
            except urllib.error.HTTPError as error:
                return error.code
        try:
            self.assertEqual(post("support-secret", tm.SUPPORT_SOURCE), 200)
            self.assertEqual(post("support-secret", tm.POSTGRES_RESTART_SOURCE), 403)   # the support secret: EDGE_Support only
            self.assertEqual(post("main-secret", tm.SUPPORT_SOURCE), 403)               # the main secret: never EDGE_Support
            self.assertEqual(post("main-secret", tm.POSTGRES_RESTART_SOURCE), 200)
            self.assertEqual(post("wrong", tm.SUPPORT_SOURCE), 401)
            self.assertEqual(post("", tm.SUPPORT_SOURCE), 401)
            self.assertEqual(post("support-secret", tm.SUPPORT_SOURCE, body=b"[1]"), 400)
            self.assertEqual(calls, [tm.SUPPORT_SOURCE, tm.POSTGRES_RESTART_SOURCE])
            server.support_secret = ""                                                    # unset: the source is closed
            self.assertEqual(post("support-secret", tm.SUPPORT_SOURCE), 401)
            self.assertEqual(post("", tm.SUPPORT_SOURCE), 401)
        finally:
            server.shutdown()
            server.server_close()
        self.assertIsNone(tm.secret_opens("sécret", "main-secret", "support-secret"))  # not ASCII: refused, no error



class RedisWatchTests(unittest.TestCase):
    """EXEC-IDX-REDIS-PILOT tahap 2: idx-redis-worker's watch notice (idx_redis_worker.watch_details), fixed shape only."""

    RUN = "idx-redis-watch-silent-2026-12-16-1001"

    @staticmethod
    def details(**over):
        return {"event": "silent", "at": "2026-12-16 10:01:01", "last_frame": "10:00:00", "silent_s": 61,
                "sockets_open": 17, "sockets_planned": 18, "reconnects": 3, **over}

    def test_the_source_is_open(self):
        self.assertIn(REDIS_WATCH_SOURCE, SUPPORTED_SOURCES)

    def test_a_silence_and_its_end_read_in_plain_words(self):
        text = build_redis_watch_message(parse_redis_watch(self.RUN, self.details()))
        self.assertIn("berhenti di jam bursa", text)
        self.assertIn("sejak 10:00:00 WIB (sekitar 1 menit)", text)
        self.assertIn("17 dari 18 koneksi TradingView terbuka, 3 sambung ulang", text)
        back = build_redis_watch_message(parse_redis_watch("idx-redis-watch-resumed-2026-12-16-1005",
                                                           self.details(event="resumed", at="2026-12-16 10:05:31",
                                                                        last_frame="10:05:30", silent_s=1)))
        self.assertIn("mengalir lagi", back)
        self.assertIn("Data terakhir 10:05:30 WIB", back)

    def test_anything_else_is_refused(self):
        for execution_id, details in (
                ("idx-redis-watch-silent-2026-12-16", self.details()),                  # no time in the id
                ("idx-redis-watch-gone-2026-12-16-1001", self.details(event="gone")),     # an unknown event
                ("idx-redis-watch-resumed-2026-12-16-1001", self.details()),              # the id and the event differ
                (self.RUN, self.details(at="2026-12-16 10:02:01")),                      # the id and the time differ
                (self.RUN, self.details(last_frame="10:00")),
                (self.RUN, self.details(silent_s=-1)), (self.RUN, self.details(sockets_open=True)),
                (self.RUN, {**self.details(), "url": "http://x"}),                       # an extra field
                (self.RUN, "silent")):
            with self.assertRaises(ValueError, msg=(execution_id, details)):
                parse_redis_watch(execution_id, details)


class ScreenerTableHealthTests(unittest.TestCase):
    """ERRORS M1257: edge-bff's report of the new Screener's calculation (apps/edge-bff/app/table_health.py), source
    Screener_Table_Health, opened by edge-bff's own secret and accepted in one fixed shape."""
    ID = "screener-table-beta-failing-2026-12-28-181500"

    @staticmethod
    def details(**over):
        return {"event": "failing", "site": "beta", "at": "2026-12-28 18:15:00", "table_day": "2026-12-23", "failures": 3,
                "behind_minutes": 52, "unread_minutes": 0, "minutes": None, **over}

    def read(self, execution_id, **over):
        import telegram_monitor as tm
        return tm.build_screener_table_message(tm.parse_screener_table_health(execution_id, self.details(**over)))

    def test_each_event_reads_in_plain_words(self):
        self.assertEqual(self.read(self.ID), (
            "⚠️ Hitungan Screener baru bermasalah: 3 hitungan gagal berturut-turut; data terbit yang lebih baru sudah menunggu 52 menit\n"
            "Screener baru sekarang memakai data Wed 23 Dec 2026. Halaman tetap bisa dipakai dengan data itu, dan layanan mencoba lagi "
            "sendiri. Mesin untuk situs beta, dicek Mon 28 Dec 2026 18:15 WIB. Lihat log layanan screener-table-beta di Railway "
            "(ROUND_FAILED, state_unavailable)."))
        self.assertIn("tidak terbaca sejak 3 jam", self.read(self.ID, failures=0, behind_minutes=0, unread_minutes=180))
        self.assertIn("tidak menjawab sejak sekitar 15 menit", self.read("screener-table-beta-down-2026-12-28-181500", event="down", minutes=15,
                                                                         table_day=None, failures=0, behind_minutes=0))
        late = self.read("screener-table-beta-late-2026-12-28-200500", event="late", at="2026-12-28 20:05:00", failures=0, behind_minutes=0)
        self.assertTrue(late.startswith("⚠️ Harga saham hari ini belum masuk (Mon 28 Dec 2026)"))
        self.assertIn("memakai data Wed 23 Dec 2026", late)
        # each site's engine is named: the beta reads a copy of its own (ERRORS M1659)
        self.assertIn("situs live", self.read("screener-table-live-failing-2026-12-28-181500", site="live"))
        self.assertIn("log layanan screener-table di Railway", self.read("screener-table-live-failing-2026-12-28-181500", site="live"))
        self.assertTrue(self.read("screener-table-beta-normal-2026-12-28-181500", event="normal", failures=0, behind_minutes=0).startswith("✅"))

    def test_only_the_fixed_shape_is_taken(self):
        import telegram_monitor as tm
        for execution_id, details in ((self.ID, self.details(site="live")), (self.ID, self.details(event="down")), (self.ID, self.details(at="2026-12-28 18:16:00")),
                                      (self.ID, self.details(failures="3")), (self.ID, self.details(table_day="kemarin")), (self.ID, {**self.details(), "note": "x"}),
                                      (self.ID, self.details(minutes=5)), ("screener-table-beta-failing-2026-12-28", self.details()), (self.ID, None)):
            with self.assertRaises(ValueError, msg=(execution_id, details)):
                tm.parse_screener_table_health(execution_id, details)

    def test_it_is_opened_by_edge_bffs_own_secret_only(self):
        import telegram_monitor as tm
        self.assertIn(tm.SCREENER_TABLE_SOURCE, tm.EDGE_BFF_SOURCES)
        self.assertIn(tm.SCREENER_TABLE_SOURCE, tm.SUPPORTED_SOURCES)


class AlertWorkerHealthTests(unittest.TestCase):
    """EXEC-ALERT-LINE-GAP step 7 (the user, 2026-12-18: "waktu putaran di /health worker dan peringatan Telegram bila
    melewati anggaran"): edge-bff's report of the alert worker's health (apps/edge-bff/app/alert_health.py), source
    Alert_Worker_Health, opened by edge-bff's own secret and accepted in one fixed shape: an event, the site, a time and
    numbers."""
    SLOW = "alert-worker-beta-slow-2026-12-18-101600"

    @staticmethod
    def details(**over):
        return {"event": "slow", "site": "beta", "at": "2026-12-18 10:16:00", "slow_cycles": 3, "budget_ms": 5000,
                "last_ms": 6234, "alerts": 10000, "live_failing": False, "live_since": None, **over}

    def read(self, execution_id, **over):
        import telegram_monitor as tm
        return tm.build_alert_worker_health_message(tm.parse_alert_worker_health(execution_id, self.details(**over)))

    def test_each_event_reads_in_plain_words(self):
        self.assertEqual(self.read(self.SLOW), (
            "⚠️ Alert worker lambat: 3 putaran berturut-turut di atas 5 dtk (terakhir 6,2 dtk, 10.000 alert)\n"
            "Alert tetap dibaca, tetapi bisa berbunyi terlambat. Dicek oleh EDGE situs beta, Fri 18 Dec 2026 10:16 WIB. "
            "Lihat log layanan alert-worker di Railway (alert_cycle_over_budget)."))
        live = dict(event="live", at="2026-12-18 10:19:00", slow_cycles=0, last_ms=3300, live_failing=True,
                    live_since="2026-12-18 10:13:30")
        self.assertEqual(self.read("alert-worker-beta-live-2026-12-18-101900", **live), (
            "⚠️ Sumber harga live tidak terbaca sejak 10:13 WIB (sekitar 6 menit)\n"
            "Sampai terbaca lagi, alert hanya membaca bar yang sudah terbit (tanpa bar live dari Redis). "
            "Dicek oleh EDGE situs beta, Fri 18 Dec 2026 10:19 WIB. "
            "Lihat log layanan alert-worker (alert_live_unreadable) dan idx-redis-worker di Railway."))
        self.assertIn("sejak 17 Dec 16:00 WIB (sekitar 18 jam)",
                      self.read("alert-worker-beta-live-2026-12-18-101900", **{**live, "live_since": "2026-12-17 16:00:00"}))
        self.assertIn("tidak terbaca sejak alert worker mulai\n",
                      self.read("alert-worker-beta-live-2026-12-18-101900",
                                **{**live, "live_since": None, "budget_ms": None, "last_ms": None, "alerts": None}))
        normal = dict(event="normal", at="2026-12-18 10:22:00", slow_cycles=0, last_ms=3400)
        self.assertEqual(self.read("alert-worker-beta-normal-2026-12-18-102200", **normal), (
            "✅ Alert worker normal lagi\nPutaran terakhir 3,4 dtk (anggaran 5 dtk, 10.000 alert); "
            "sumber harga live tidak bermasalah. Dicek oleh EDGE situs beta, Fri 18 Dec 2026 10:22 WIB."))
        self.assertEqual(self.read("alert-worker-live-normal-2026-12-18-102200",
                                   **{**normal, "site": "live", "budget_ms": None, "last_ms": None, "alerts": None}), (
            "✅ Alert worker normal lagi\nSumber harga live tidak bermasalah. "
            "Dicek oleh EDGE situs live, Fri 18 Dec 2026 10:22 WIB."))
        self.assertIn("di atas 7,5 dtk (terakhir 27 dtk, 1.234.567 alert)",
                      self.read(self.SLOW, budget_ms=7500, last_ms=27000, alerts=1234567))

    def test_r2_the_stalled_down_stale_and_files_warnings_read_in_plain_words(self):
        # check round r2 L-02 to L-05 (run agents_20261218-alerts-r2): a stalled reading, a worker away, a live feed that
        # stopped, the published files unreadable; each with how long, in minutes
        quiet = dict(slow_cycles=0, budget_ms=None, last_ms=None, alerts=None)
        self.assertIn("macet: tidak ada putaran baca yang selesai selama 3 menit\n",
                      self.read("alert-worker-beta-stalled-2026-12-18-101600", event="stalled", minutes=3, **quiet))
        self.assertIn("tidak bisa dihubungi sejak sekitar 3 menit\n",
                      self.read("alert-worker-beta-down-2026-12-18-101600", event="down", minutes=3, **quiet))
        self.assertIn("bar live terbaru sudah 52 menit lalu, di jam bursa",
                      self.read("alert-worker-beta-stale-2026-12-18-101600", event="stale", minutes=52, **quiet))
        self.assertIn("terminal-api) tidak terbaca sejak sekitar 2 jam",
                      self.read("alert-worker-beta-files-2026-12-18-101600", event="files", minutes=130, **quiet))
        self.assertIn("⚠️ 7 alert tidak sedang dibaca sejak sekitar 10 menit\n",
                      self.read("alert-worker-beta-blind-2026-12-18-101600", event="blind", minutes=10, **{**quiet, "alerts": 7}))
        self.assertIn("mati dan menyala lagi 3 kali dalam 30 menit\n",
                      self.read("alert-worker-beta-restarts-2026-12-18-101600", event="restarts", minutes=30, **{**quiet, "alerts": 3}))
        import telegram_monitor as tm
        for event in ("blind", "restarts"):
            with self.assertRaises(ValueError):
                tm.parse_alert_worker_health(f"alert-worker-beta-{event}-2026-12-18-101600", self.details(event=event, minutes=3, **quiet))
        for event in ("stalled", "down", "stale", "files"):
            for bad in (None, 0, -1, "3", True):
                with self.assertRaises(ValueError, msg=(event, bad)):
                    tm.parse_alert_worker_health(f"alert-worker-beta-{event}-2026-12-18-101600",
                                                 self.details(event=event, minutes=bad, **quiet))
        # a sender before r2 (no "minutes") is still read
        self.assertIsNone(tm.parse_alert_worker_health(self.SLOW, self.details()).minutes)

    def test_anything_else_is_refused(self):
        import telegram_monitor as tm
        live = dict(event="live", live_failing=True)
        for execution_id, details in (
                ("alert-worker-beta-slow-2026-12-18-1016", self.details()),                 # no seconds in the id
                ("alert-worker-prod-slow-2026-12-18-101600", self.details(site="prod")),     # an unknown site
                ("alert-worker-live-slow-2026-12-18-101600", self.details()),                # the id and the site differ
                ("alert-worker-beta-live-2026-12-18-101600", self.details()),                # the id and the event differ
                ("alert-worker-beta-gone-2026-12-18-101600", self.details(event="gone")),     # an unknown event
                (self.SLOW, self.details(at="2026-12-18 10:16:01")),                         # the id and the time differ
                (self.SLOW, self.details(at="18-12-2026 10:16:00")),
                (self.SLOW, self.details(at=1734491760)),
                (self.SLOW, self.details(slow_cycles=0)),                                    # slow without a slow reading
                (self.SLOW, self.details(last_ms=4000)),                                     # slow within the budget
                (self.SLOW, self.details(budget_ms=None)),
                (self.SLOW, self.details(budget_ms=99)),
                (self.SLOW, self.details(budget_ms=300_001, last_ms=400_000)),
                (self.SLOW, self.details(alerts=None)),
                (self.SLOW, self.details(alerts=-1)),
                (self.SLOW, self.details(slow_cycles=True)),
                (self.SLOW, self.details(last_ms="6234")),
                (self.SLOW, self.details(last_ms=86_400_001)),
                (self.SLOW, self.details(live_failing="no")),
                (self.SLOW, self.details(live_since="2026-12-18 10:00:00")),                 # a since without a failing
                ("alert-worker-beta-live-2026-12-18-101600", self.details(**live, live_since="2026-12-18 10:17:00")),
                ("alert-worker-beta-live-2026-12-18-101600", self.details(**live, live_since="10:00")),
                ("alert-worker-beta-live-2026-12-18-101600", self.details(event="live")),    # live while not failing
                ("alert-worker-beta-normal-2026-12-18-101600", self.details(event="normal")),  # normal while slow
                ("alert-worker-beta-normal-2026-12-18-101600", self.details(event="normal", slow_cycles=0,
                                                                            live_failing=True)),
                (self.SLOW, {**self.details(), "key": "x" * 40}),                            # an extra field
                (self.SLOW, {k: v for k, v in self.details().items() if k != "alerts"}),
                (self.SLOW, "slow")):
            with self.subTest(execution_id=execution_id, details=details):
                with self.assertRaises(ValueError):
                    tm.parse_alert_worker_health(execution_id, details)

    def test_the_monitor_sends_it_once_per_id(self):
        import telegram_monitor as tm
        sent, claims = [], {}

        class Conn:
            def __enter__(self): return self
            def __exit__(self, *a): return False

        def claim(connection, source, execution_id):
            if (source, execution_id) in claims:
                return "duplicate", claims[(source, execution_id)]
            claims[(source, execution_id)] = len(claims) + 1
            return "claimed", claims[(source, execution_id)]

        monitor = TelegramMonitor.__new__(TelegramMonitor)
        monitor.database_url, monitor.token, monitor.chat_id = "postgresql://unused", "t", "c"
        monitor.send_message = lambda token, chat, text, *a: sent.append(text) or len(sent)
        saved = tm.psycopg.connect, tm.claim_delivery, tm.mark_sent
        tm.psycopg.connect = lambda *a, **k: Conn()
        tm.claim_delivery, tm.mark_sent = claim, lambda c, log_id, ids: None
        try:
            self.assertEqual(monitor.notify(tm.ALERT_HEALTH_SOURCE, self.SLOW, self.details())[0], "sent")
            self.assertEqual(monitor.notify(tm.ALERT_HEALTH_SOURCE, self.SLOW, self.details())[0], "duplicate")
            with self.assertRaises(ValueError):
                monitor.notify(tm.ALERT_HEALTH_SOURCE, self.SLOW, self.details(last_ms=10))
        finally:
            tm.psycopg.connect, tm.claim_delivery, tm.mark_sent = saved
        self.assertEqual(len(sent), 1)
        self.assertIn("Alert worker lambat", sent[0])

    def test_edge_bffs_secret_opens_it_and_the_main_secret_does_not(self):
        import telegram_monitor as tm
        self.assertIn(tm.ALERT_HEALTH_SOURCE, tm.SUPPORTED_SOURCES)
        own = tm.secret_opens("support-secret", "main-secret", "support-secret")
        main = tm.secret_opens("main-secret", "main-secret", "support-secret")
        self.assertTrue(own(tm.ALERT_HEALTH_SOURCE))
        self.assertFalse(main(tm.ALERT_HEALTH_SOURCE))


class AssetLiveTests(unittest.TestCase):
    """EXEC-ASSET-DOOR F4 (user 2026-12-24: "Go, Redis terpisah"): asset-redis-worker's notices, one fixed shape per event."""

    WATCH = {"event": "silent", "at": "2026-12-25 03:10", "venue": None, "silent_s": 75, "sockets_open": 0, "sockets_planned": 11, "reconnects": 4}
    CHECK = {"event": "check", "day": "2026-12-24", "error": None, "assets": 512, "bars": 237056, "differing": 2, "missing_in_redis": 0,
             "missing_in_postgres": 1, "not_closed": 0, "volume_only": 9, "examples": [{"asset": "CRYPTO:币安人生", "tf": "1h", "kind": "differing"}]}

    def test_what_each_notice_says(self):
        import telegram_monitor as tm
        say = lambda event, d: tm.build_asset_live_message(tm.parse_asset_live(f"asset-redis-{event}-20261225T031000", d))
        self.assertIn("⚠️ Harga live crypto untuk semua koin berhenti masuk (2026-12-25 03:10 WIB)\nSudah 75 detik", say("silent", self.WATCH))
        self.assertIn("✅ Harga live crypto di KRAKEN masuk lagi (2026-12-25 03:10 WIB), setelah berhenti 20 menit",
                      say("resumed", {**self.WATCH, "event": "resumed", "venue": "KRAKEN", "silent_s": 1200}))
        self.assertIn("Dari 237.056 candle (512 koin): 2 harga berbeda, 1 tidak ada di database.\nContoh: 币安人生 1h (harga berbeda).", say("check", self.CHECK))
        self.assertIn("gagal dijalankan (OperationalError)", say("check", {**self.CHECK, "error": "OperationalError"}))

    def test_anything_else_is_refused(self):
        import telegram_monitor as tm
        good = "asset-redis-silent-20261225T031000"
        for name, d in ((good, {**self.WATCH, "note": "x"}), (good, {**self.WATCH, "venue": "<b>"}), (good, {**self.WATCH, "silent_s": True}), (good, self.CHECK),
                        ("asset-redis-other-20261225T031000", self.WATCH), ("asset-redis-check-20261225T012000", {**self.CHECK, "error": "a b"}),
                        ("asset-redis-check-20261225T012000", {**self.CHECK, "examples": [{"asset": "CRYPTO:A", "tf": "2h", "kind": "differing"}]}), (good, None)):
            with self.assertRaises(ValueError):
                tm.parse_asset_live(name, d)
        self.assertIn(tm.ASSET_LIVE_SOURCE, tm.SUPPORTED_SOURCES)
        self.assertNotIn(tm.ASSET_LIVE_SOURCE, tm.PUBLISH_TRIGGER_SOURCES)
        self.assertTrue(tm.secret_opens("main", "main", "support")(tm.ASSET_LIVE_SOURCE))


class AssetDerivativesTests(unittest.TestCase):
    """EXEC-ASSET-DERIVATIVES (the user 2026-12-27: "Ok, setuju ini nanti sekalian"): the live derivatives stopped, or came back."""

    D = {"event": "silent", "what": "binance", "at": "2026-12-27 14:05", "silent_s": 130}

    def test_what_each_notice_says(self):
        import telegram_monitor as tm
        say = lambda d: tm.build_asset_derivatives_message(tm.parse_asset_derivatives(f"asset-derivatives-{d['what']}-{d['event']}-20261227T070500", d))
        self.assertIn("⚠️ Data futures dari Binance (HAKA/HAKI, likuidasi, funding) berhenti (2026-12-27 14:05 WIB)\nSudah 2 menit tanpa data baru.", say(self.D))
        self.assertEqual(say({**self.D, "what": "readings", "event": "resumed", "silent_s": 1500}), "✅ Open interest dan long/short dari TradingView berjalan lagi (2026-12-27 14:05 WIB), setelah berhenti 25 menit.")
        for what in tm.ASSET_DERIVATIVES_WHAT:
            self.assertIn("Anda dikabari", say({**self.D, "what": what}))

    def test_anything_else_is_refused(self):
        import telegram_monitor as tm
        good = "asset-derivatives-binance-silent-20261227T070500"
        for name, d in ((good, {**self.D, "note": "x"}), (good, {**self.D, "what": "readings"}), (good, {**self.D, "silent_s": True}), (good, {**self.D, "at": "<b>"}), (good, None),
                        ("asset-derivatives-other-silent-20261227T070500", {**self.D, "what": "other"}), (good.replace("silent", "resumed"), self.D)):
            with self.assertRaises(ValueError):
                tm.parse_asset_derivatives(name, d)
        self.assertIn(tm.ASSET_DERIVATIVES_SOURCE, tm.SUPPORTED_SOURCES)
        self.assertNotIn(tm.ASSET_DERIVATIVES_SOURCE, tm.PUBLISH_TRIGGER_SOURCES)


class AssetPublishTests(unittest.TestCase):
    """EXEC-CRYPTO-PAGES UD706 (the user 2026-12-25: "Setuju semua usulan", proposal 5): asset-publisher's notices of its hourly run."""

    FAILED = {"event": "failed", "since": "2026-12-26 08:35", "error": "EndpointConnectionError", "runs": 1}
    LATE = {"event": "late", "since": "2026-12-26 08:36", "hours": 4}
    BACK = {"event": "recovered", "since": "2026-12-26 08:35", "after": "failed"}
    PRICES = {"event": "prices_late", "day": "2026-12-26", "there": 3, "of": 486}            # UD964

    def test_what_each_notice_says(self):
        import telegram_monitor as tm
        say = lambda event, d: tm.build_asset_publish_message(tm.parse_asset_publish(f"asset-publish-{event}-20261226T013500", d))
        self.assertEqual(say("failed", self.FAILED), "⚠️ Publikasi file crypto gagal (EndpointConnectionError)\nGagal sejak 2026-12-26 08:35 WIB. Halaman tetap "
                         "memakai file terakhir; job mencoba lagi tiap jam, dan Anda dikabari saat berjalan lagi.")
        self.assertIn("WIB. Sudah 7 kali berturut-turut. Halaman", say("failed", {**self.FAILED, "runs": 7}))
        self.assertIn("Jalan terakhir yang selesai: 2026-12-26 08:36 WIB, 4 jam lalu (seharusnya tiap jam).", say("late", self.LATE))
        self.assertEqual(say("recovered", self.BACK), "✅ Publikasi file crypto berjalan lagi, setelah gagal sejak 2026-12-26 08:35 WIB.")
        self.assertIn("setelah tertinggal sejak", say("recovered", {**self.BACK, "after": "late"}))
        self.assertEqual(say("prices_late", self.PRICES), "⚠️ Harga harian koin 26/12/2026 belum masuk\nBaru ada untuk 3 dari 486 koin, seharusnya lengkap sebelum 09:00 WIB. Pengambilan harga harian "
                         "(asset-price-cron) mungkin tidak berjalan atau berhenti di tengah. Grafik harian berhenti di hari sebelumnya; Anda dikabari saat sudah masuk.")
        self.assertEqual(say("prices_back", {**self.PRICES, "event": "prices_back", "there": 485}), "✅ Harga harian koin 26/12/2026 sudah masuk (485 dari 486 koin).")

    def test_anything_else_is_refused(self):
        import telegram_monitor as tm
        good = "asset-publish-failed-20261226T013500"
        for name, d in ((good, {**self.FAILED, "note": "x"}), (good, {**self.FAILED, "error": "a b"}), (good, {**self.FAILED, "error": "<b>x</b>"}), (good, {**self.FAILED, "runs": 0}),
                        (good, {**self.FAILED, "runs": True}), (good, {**self.FAILED, "since": "2026-12-26"}), (good, self.LATE), (good, None),
                        ("asset-publish-late-20261226T013500", {**self.LATE, "hours": 0}), ("asset-publish-recovered-20261226T013500", {**self.BACK, "after": "x"}),
                        ("asset-publish-prices_late-20261227T023500", {**self.PRICES, "there": 487}), ("asset-publish-prices_late-20261227T023500", {**self.PRICES, "day": "2026-13-26"}),
                        ("asset-publish-prices_back-20261227T023500", self.PRICES),
                        ("asset-publish-other-20261226T013500", self.FAILED), ("asset-publish-failed-2026", self.FAILED)):
            with self.assertRaises(ValueError):
                tm.parse_asset_publish(name, d)
        self.assertIn(tm.ASSET_PUBLISH_SOURCE, tm.SUPPORTED_SOURCES)
        self.assertNotIn(tm.ASSET_PUBLISH_SOURCE, tm.PUBLISH_TRIGGER_SOURCES)          # it never starts the IDX publisher
        self.assertTrue(tm.secret_opens("main", "main", "support")(tm.ASSET_PUBLISH_SOURCE))


class AssetDailyTests(unittest.TestCase):
    """EXEC-ASSET-DOOR F3 (user 2026-12-24: "Go, cek manual"): asset-price-cron's daily report and its buttons, one fixed shape."""

    RUN = "asset-daily-20261225T001000"

    @staticmethod
    def silent(**over):
        return {"id": 7, "asset": "CRYPTO:POD", "venue": "HTX", "last": "2026-12-20", "days": 4, "longest": 11, "active": 2, "total": 3,
                "candidate": {"venue": "GATE", "close": 0.4812, "value": 120345.0, "gap_pct": 1.234}, **over}

    def details(self, **over):
        none = {"n": 0, "names": []}
        return {"day": "2026-12-24", "assets": 530, "updated": 529, "new_bars": 218000, "revised": 0, "waiting": 0, "seconds": 340, "silent": [],
                "failed": none, "holes": none, "held": none, "down": none, "moved": [], **over}

    def test_a_clean_day_and_a_day_with_questions(self):
        import telegram_monitor as tm
        clean = tm.parse_asset_daily(self.RUN, self.details())
        text = tm.build_asset_daily_message(clean)
        self.assertIn("✅ Harga crypto 2026-12-24 (hari UTC)\n529 dari 530 koin punya data hari itu; 218.000 candle baru tersimpan dalam 6 menit.", text)
        self.assertIsNone(tm.asset_daily_markup(clean))
        asked = tm.parse_asset_daily(self.RUN, self.details(
            silent=[self.silent(), self.silent(id=8, asset="CRYPTO:币安人生", candidate=None)], failed={"n": 25, "names": ["CRYPTO:X"] * 20},
            moved=[{"asset": "CRYPTO:TORN", "from": "KRAKEN:TORNUSD", "to": "GATE:TORNUSDT", "result": "moved"}], waiting=2))
        text = tm.build_asset_daily_message(asked)
        for part in ("⚠️", "• POD di HTX: diam 4 hari, terakhir 2026-12-20", "Pengganti: GATE, harga 0,4812 (beda 1,23 %), transaksi sekitar $120.345 per hari",
                     "Tidak ada bursa pengganti", "dan 5 lainnya", "TORN: pindah (KRAKEN → GATE)", "2 koin dari hari sebelumnya"):
            self.assertIn(part, text)
        self.assertEqual([b["callback_data"] for row in tm.asset_daily_markup(asked)["inline_keyboard"] for b in row], ["asset:move:7", "asset:keep:7"])

    def test_the_longest_report_fits_one_message(self):
        import telegram_monitor as tm
        full = {"n": 500, "names": ["CRYPTO:" + "A" * 9] * 20}
        r = tm.parse_asset_daily(self.RUN, self.details(silent=[self.silent()] * 10, failed=full, holes=full, held=full, waiting=9,
                                                        down={"n": 11, "names": ["CRYPTOCOM"] * 11}, moved=[
            {"asset": "CRYPTO:AAAA", "from": "KRAKEN:AAAAUSD", "to": "GATE:AAAAUSDT", "result": "gap_too_large"}] * 3))
        self.assertLessEqual(len(tm.build_asset_daily_message(r)), tm.MAX_TELEGRAM_TEXT)

    def test_it_never_starts_the_idx_publisher_and_opens_with_the_main_secret(self):
        import telegram_monitor as tm
        self.assertIn(tm.ASSET_DAILY_SOURCE, tm.SUPPORTED_SOURCES)
        self.assertNotIn(tm.ASSET_DAILY_SOURCE, tm.PUBLISH_TRIGGER_SOURCES)
        self.assertTrue(tm.secret_opens("main", "main", "support")(tm.ASSET_DAILY_SOURCE))

    def test_anything_but_the_fixed_shape_is_refused(self):
        import telegram_monitor as tm
        bad = [("asset-daily-x", self.details()), (self.RUN, self.details(note="x")), (self.RUN, self.details(assets=True)), (self.RUN, self.details(day="today")),
               (self.RUN, self.details(failed={"n": 1, "names": ["a b"]})), (self.RUN, self.details(failed={"n": 0, "names": ["CRYPTO:X"]})),
               (self.RUN, self.details(silent=[self.silent(id="7")])), (self.RUN, self.details(silent=[self.silent()] * 11)),
               (self.RUN, self.details(silent=[self.silent(candidate={"venue": "GATE"})])),
               (self.RUN, self.details(silent=[self.silent(asset="CRYPTO:A\u202eB")])),
               (self.RUN, self.details(moved=[{"asset": "CRYPTO:X", "from": "A", "to": "B", "result": "moved"}])), (self.RUN, "x")]
        for execution_id, details in bad:
            with self.assertRaises(ValueError, msg=(execution_id, details)):
                tm.parse_asset_daily(execution_id, details)


if __name__ == "__main__":
    unittest.main()
