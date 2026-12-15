"""EXEC-MCAP M2 (the user 2026-12-14: "1A 2A 3A 4A Jalankan."): the daily market step of price_update.py without a
database: the session rule, the share counts, free float, the histories, and that a failed quote never stops prices."""
import json
import unittest
from datetime import date, datetime, timezone
from decimal import Decimal

import price_update as p

D = date(2026, 12, 11)
CLOSE_TS = datetime(2026, 12, 11, 9, 0, tzinfo=timezone.utc).timestamp()      # 16:00 WIB on D
OLD_TS = datetime(2026, 12, 10, 9, 0, tzinfo=timezone.utc).timestamp()


def row(ticker="BBCA", close=4970, security_type="stock"):
    return {"ticker": ticker, "tradingview_symbol": f"IDX:{ticker}", "close": close, "security_type": security_type}


def quote(**over):
    q = {"total_shares_outstanding_calculated": 123275046875.0, "total_shares_outstanding": 122841701300,
         "float_shares_outstanding": 46561181410.544205, "market_cap_calc": 612676982968750,
         "regular_close": 4970, "regular_close_time": CLOSE_TS, "currency_code": "IDR"}
    q.update(over)
    return q


class DailyValuesTests(unittest.TestCase):
    def test_a_quote_of_the_target_session_gives_market_cap_and_free_float(self):
        values, snapshot, reason = p.daily_market_values(quote(), row(), D)
        self.assertIsNone(reason)
        self.assertEqual(values["market_cap"], Decimal("612676982968750"))   # 4,970 x 123,275,046,875 (M0/27 Oct check)
        self.assertEqual(values["market_cap_source"], "TV_DAILY")
        self.assertEqual(values["free_float_pct"], Decimal("37.7702"))   # 46,561,181,410.54 / 123,275,046,875 = 37.77015…
        self.assertEqual(values["free_float_source"], "TV_DAILY")
        self.assertEqual(snapshot["period_type"], "DAILY")
        self.assertEqual(snapshot["period_end"], D)
        self.assertEqual(snapshot["shares_field"], "total_shares_outstanding_calculated")
        self.assertEqual(snapshot["market_cap"], Decimal("612676982968750"))

    def test_a_quote_of_another_session_is_not_labelled_today(self):
        values, snapshot, reason = p.daily_market_values(quote(regular_close_time=OLD_TS), row(), D)
        self.assertEqual(reason, "other_session")
        self.assertIsNone(snapshot)
        self.assertEqual(set(values.values()), {None})

    def test_a_regular_close_other_than_the_candle_is_refused(self):
        values, snapshot, reason = p.daily_market_values(quote(regular_close=4980), row(), D)
        self.assertEqual(reason, "close_differs")
        self.assertIsNone(values["market_cap"])
        self.assertIsNone(snapshot)

    def test_the_total_share_count_is_used_when_the_calculated_one_is_missing(self):
        values, snapshot, _ = p.daily_market_values(quote(total_shares_outstanding_calculated=None), row(), D)
        self.assertEqual(values["market_cap"], Decimal(4970) * Decimal(122841701300))
        self.assertEqual(snapshot["shares_field"], "total_shares_outstanding")

    def test_no_share_count_leaves_the_market_cap_out_but_keeps_the_float_count(self):
        values, snapshot, reason = p.daily_market_values(
            quote(total_shares_outstanding_calculated=None, total_shares_outstanding=None), row(), D)
        self.assertEqual(reason, "no_shares")
        self.assertIsNone(values["market_cap"])
        self.assertIsNone(values["free_float_pct"])
        self.assertIsNone(snapshot["shares_outstanding"])
        self.assertIsNotNone(snapshot["float_shares"])

    def test_nothing_at_all_is_no_snapshot(self):
        _, snapshot, reason = p.daily_market_values(
            quote(total_shares_outstanding_calculated=None, total_shares_outstanding=None,
                  float_shares_outstanding=None), row(), D)
        self.assertEqual(reason, "no_shares")
        self.assertIsNone(snapshot)
        self.assertEqual(p.daily_market_values(None, row(), D)[2], "no_quote")

    def test_a_free_float_outside_zero_to_hundred_is_left_out(self):
        for floated in (0, 130000000000.0, -5):        # 0 %, more than all shares (PADI 106 % in M0), negative
            values, _, _ = p.daily_market_values(quote(float_shares_outstanding=floated), row(), D)
            self.assertIsNone(values["free_float_pct"], floated)
            self.assertIsNone(values["free_float_source"], floated)
            self.assertIsNotNone(values["market_cap"])

    def test_bad_numbers_are_not_amounts(self):
        for bad in (None, True, "x", float("nan"), float("inf"), 0, -1):
            self.assertIsNone(p._amount(bad), bad)
        self.assertIsNone(p._session_date(True))
        self.assertIsNone(p._session_date(None))


class HistoryRowsTests(unittest.TestCase):
    def test_quarters_and_years_become_rows_with_year_float(self):
        q = {"fiscal_period_end_fq_h": [1790726400, 1782777600, 1774915200],      # 2026-09-30, 06-30, 03-31
             "total_shares_outstanding_fq_h": [21120669800, None, 21135412500],
             "fiscal_period_end_fy_h": [1767139200, 1735603200],                   # 2025-12-31, 2024-12-31
             "total_shares_outstanding_fy_h": [123010000000, 123280000000],
             "float_shares_outstanding_fy_h": [46680616799.6364, None]}
        rows = p.history_rows("BBCA", q)
        by = {(r["period_type"], r["period_end"]): r for r in rows}
        self.assertEqual(len(rows), 4)                                             # the empty quarter is no row
        self.assertNotIn(("FQ", date(2026, 6, 30)), by)
        self.assertEqual(by[("FQ", date(2026, 9, 30))]["shares_outstanding"], Decimal(21120669800))
        self.assertIsNone(by[("FQ", date(2026, 9, 30))]["float_shares"])          # no quarterly float at TradingView
        self.assertEqual(by[("FY", date(2025, 12, 31))]["float_shares"], Decimal("46680616799.6364"))
        self.assertIsNone(by[("FY", date(2024, 12, 31))]["float_shares"])
        self.assertTrue(all(r["close_price"] is None and r["market_cap"] is None for r in rows))

    def test_no_quote_no_rows(self):
        self.assertEqual(p.history_rows("X", None), [])
        self.assertEqual(p.history_rows("X", {"fiscal_period_end_fq_h": [None, True]}), [])


class AttachTests(unittest.TestCase):
    def test_a_failed_quote_leaves_null_values_and_never_raises(self):
        rows = [row(), row("COMPOSITE", 7000, "index")]

        def fail(symbols, disable_proxy):
            raise ConnectionError("TradingView refused")

        step = p.attach_market_values(rows, D, False, fetch=fail)
        self.assertIn("ConnectionError", step.error)
        self.assertEqual(step.reasons, {"quote_failed": 1})
        for r in rows:
            self.assertEqual({k: r[k] for k in p.MARKET_COLUMNS}, dict.fromkeys(p.MARKET_COLUMNS))

    def test_only_stocks_are_quoted_and_every_row_gets_the_columns(self):
        asked = []

        def fetch(symbols, disable_proxy):
            asked.extend(symbols)
            return {"IDX:BBCA": quote(fiscal_period_end_fy_h=[1767139200], total_shares_outstanding_fy_h=[1e9])}

        rows = [row(), row("COMPOSITE", 7000, "index"), row("XBLQ", 500, "fund"), row("AEGS", 100)]
        step = p.attach_market_values(rows, D, False, fetch=fetch)
        self.assertEqual(asked, ["IDX:AEGS", "IDX:BBCA"])
        self.assertEqual(step.reasons, {"market_cap": 1, "no_quote": 1})
        self.assertEqual(rows[0]["market_cap_source"], "TV_DAILY")
        self.assertTrue(all(set(p.MARKET_COLUMNS) <= set(r) for r in rows))
        self.assertEqual(sorted(r["period_type"] for r in step.shares_rows), ["DAILY", "FY"])


    def test_a_value_the_parsing_cannot_take_leaves_that_stock_empty_and_never_raises(self):
        """EXEC-MCAP check A-02 (ERRORS M725): the guard covers the parsing, not only the fetch. Each malformed quote
        empties its own stock (or drops its period rows); the other stock of the batch keeps its values."""
        cases = {
            "huge_shares": (dict(total_shares_outstanding_calculated=1e30), "bad_value"),
            "huge_float": (dict(float_shares_outstanding=1e300), "bad_value"),
            "huge_close_time": (dict(regular_close_time=1e20), "bad_value"),
            "huge_period_end": (dict(fiscal_period_end_fq_h=[1e20], total_shares_outstanding_fq_h=[1e9]), "bad_history"),
            "negative_period_end": (dict(fiscal_period_end_fq_h=[-1e20], total_shares_outstanding_fq_h=[1e9]), "bad_history"),
            "scalar_history": (dict(fiscal_period_end_fq_h=5, total_shares_outstanding_fq_h=[1e9]), "bad_history"),
            "not_a_quote": ("garbage", "bad_value"),
        }
        for name, (over, reason) in cases.items():
            with self.subTest(name):
                bad = over if isinstance(over, str) else quote(**over)
                rows = [row("AEGS", 4970), row()]
                step = p.attach_market_values(rows, D, False, fetch=lambda s, d: {"IDX:AEGS": bad, "IDX:BBCA": quote()})
                if reason == "bad_value":
                    self.assertEqual(step.reasons.get(reason), 1, step.reasons)
                self.assertEqual(sum(step.reasons.values()), 2, step.reasons)      # one reason per stock (R5-N5)
                self.assertIn("AEGS", step.examples[reason])
                self.assertEqual(rows[1]["market_cap"], Decimal("612676982968750"))          # the other stock
                if reason == "bad_value":
                    self.assertEqual({k: rows[0][k] for k in p.MARKET_COLUMNS}, dict.fromkeys(p.MARKET_COLUMNS))
                else:
                    self.assertEqual(rows[0]["market_cap_source"], "TV_DAILY")              # the day's value stays
        rows = [row()]
        step = p.attach_market_values(rows, D, False, fetch=lambda s, d: ["not", "a", "mapping"])
        self.assertEqual(step.reasons, {"no_quote": 1})                                    # an answer that is not a mapping


class FetchQuotesTests(unittest.TestCase):
    def test_one_symbols_values_that_are_not_a_mapping_skip_that_symbol_only(self):
        """re-check agents_20261215-mcap-r1 R5-N4: a qsd whose v is a list, a string or a number is skipped"""
        def msg(m, p):
            body = json.dumps({"m": m, "p": p})
            return f"~m~{len(body)}~m~{body}"
        replies = [msg("qsd", ["qs", {"n": "IDX:AAAA", "s": "ok", "v": ["not", "a", "mapping"]}]),
                   msg("qsd", ["qs", {"n": "IDX:BBBB", "s": "ok", "v": {"regular_close": 100}}]),
                   msg("qsd", ["qs", {"n": "IDX:CCCC", "s": "ok", "v": 7}]),
                   msg("quote_completed", ["qs", "IDX:AAAA"]), msg("quote_completed", ["qs", "IDX:BBBB"]),
                   msg("quote_completed", ["qs", "IDX:CCCC"])]

        class Socket:
            def __init__(self): self.left = list(replies)
            def send(self, data): pass
            def settimeout(self, t): pass
            def recv(self): return self.left.pop(0) if self.left else (_ for _ in ()).throw(p.socket.timeout())
            def close(self): pass
        got = p.fetch_quotes(["IDX:AAAA", "IDX:BBBB", "IDX:CCCC"], False, wait=1, connect=Socket)
        self.assertEqual(got, {"IDX:BBBB": {"regular_close": 100}})

    def test_groups_and_answers_are_collected_per_symbol(self):
        sent = []

        class Socket:
            def __init__(self):
                self.inbox = []

            def send(self, text):
                sent.append(text)
                if '"quote_add_symbols"' in text:
                    import json
                    payload = json.loads(text.split("~m~", 2)[2])
                    session, symbols = payload["p"][0], payload["p"][1:]
                    for s in symbols:
                        self.inbox.append(p.frame("qsd", [session, {"n": s, "s": "ok", "v": {"regular_close": 1}}]))
                        self.inbox.append(p.frame("quote_completed", [session, s]))

            def recv(self):
                return "".join(self.inbox.pop(0) for _ in range(len(self.inbox))) if self.inbox else ""

            def settimeout(self, _):
                pass

            def close(self):
                pass

        got = p.fetch_quotes([f"IDX:T{i}" for i in range(7)], False, group=3, wait=2, connect=Socket)
        self.assertEqual(sorted(got), sorted(f"IDX:T{i}" for i in range(7)))
        self.assertEqual(sum('"quote_add_symbols"' in m for m in sent), 3)          # 3 + 3 + 1
        self.assertEqual(sum('"quote_delete_session"' in m for m in sent), 3)


if __name__ == "__main__":
    unittest.main()
