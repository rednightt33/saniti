"""EXEC-MCAP M3 (EXEC.md EXEC-MCAP; the user 2026-12-14: "Kita perlu data sekarang, dan kebelakang", "Go B ...",
"1A 2A 3A 4A Jalankan."; MC4 "4A": a period's share count applies from its period end). Market cap and free float for
the stored price dates that have no daily (TV_DAILY) value.

Per stock of IDX_Stock_Universe ("Security Type" stock):
  - TradingView daily bars adjusted for splits (the chart session of price_update.py) and the quote histories
    (total_shares_outstanding_fq_h / _fy_h, float_shares_outstanding_fy_h, market_cap_basic_fq_h, the period ends);
  - market_cap(d) = TradingView close(d) x the share count in force on d: the newest period end at or before d among the
    quarters and years with a count (a quarter wins a tie; TV_FQ_HISTORY or TV_FY_HISTORY). Both numbers come from one
    TradingView basis, so the value is right even where the stored close is on an older scale (ERRORS D22);
  - free_float_pct(d) = year float / year shares of the newest year end at or before d, when in (0, 100];
  - checked against TradingView's own quarter-end market cap (market_cap_basic_fq_h): the method is accepted per stock
    only when the median deviation is within `max_dev_pct`; a stock outside it is reported and not written;
  - the stored close is compared with TradingView's close: a stock on another scale is reported (its market cap is
    still right; the stored price is a matter of UPDATE_TABLE.md part C).

params.json: {"dry_run": true, "tickers": [], "workers": 4, "max_dev_pct": 1.0, "bars_margin": 250}
  dry_run  true: read and report only; false: one transaction per stock: UPDATE the price rows without TV_DAILY (the
           Feature 01 trigger no longer fires on these columns, 20261214_001) and the FQ/FY rows of IDX_Shares_History.
Prints OUT lines (8 stocks a line, 0.3 s apart: Railway drops fast lines, M0) and JOB_DONE.
"""
import bisect
import json
import os
import statistics
import time
import uuid
from concurrent.futures import ThreadPoolExecutor
from datetime import date, datetime, timezone
from decimal import Decimal

import psycopg

import price_update as pu

P = json.load(open("params.json")) if os.path.exists("params.json") else {}
DRY = bool(P.get("dry_run", True))
MAX_DEV = Decimal(str(P.get("max_dev_pct", 1.0)))
CHECK_FIELDS = ("market_cap_basic_fq_h", "market_cap_basic_fy_h")
EXECUTION = f"mcap-m3-{uuid.uuid4()}"


def out(kind, payload):
    print("OUT " + json.dumps({"k": kind, **payload}, default=str, separators=(",", ":")), flush=True)


class InForce:
    """The newest (period_end, value, kind) at or before a day; a quarter wins over a year of the same end."""

    def __init__(self, periods):
        self.items = sorted(periods, key=lambda p: (p[0], 1 if p[2] == "FQ" else 0))
        self.keys = [(p[0], 1 if p[2] == "FQ" else 0) for p in self.items]

    def __call__(self, day):
        i = bisect.bisect_right(self.keys, (day, 2)) - 1
        return self.items[i] if i >= 0 else None


def plan_stock(ticker, quote, bars, stored):
    """The rows to write and the checks of one stock. bars: {date: close} (TradingView, splits adjusted); stored:
    [(date, close, source)] of the price table."""
    history = pu.history_rows(ticker, quote)
    shares = [(r["period_end"], r["shares_outstanding"], r["period_type"]) for r in history
              if r["shares_outstanding"] is not None]
    floats = []
    for r in history:
        if r["period_type"] == "FY":
            pct = pu.free_float_percent(r["float_shares"], r["shares_outstanding"])
            if pct is not None:
                floats.append((r["period_end"], pct, "FY"))
    shares_on, floats_on = InForce(shares), InForce(floats)
    # the method against TradingView's own quarter- and year-end market cap
    devs = []
    bar_days = sorted(bars)
    for ends_field, caps_field in (("fiscal_period_end_fq_h", "market_cap_basic_fq_h"),
                                   ("fiscal_period_end_fy_h", "market_cap_basic_fy_h")):
        ends = (quote or {}).get(ends_field) or []
        caps = (quote or {}).get(caps_field) or []
        for i, end in enumerate(ends):
            if i >= len(caps) or not pu._amount(caps[i]) or isinstance(end, bool) or not isinstance(end, (int, float)):
                continue
            end_day = datetime.fromtimestamp(end, timezone.utc).date()
            j = bisect.bisect_right(bar_days, end_day) - 1
            force = shares_on(end_day)
            if j < 0 or force is None or (end_day - bar_days[j]).days > 7:
                continue
            ours = Decimal(str(bars[bar_days[j]])) * force[1]
            devs.append(abs(ours / Decimal(str(caps[i])) - 1) * 100)
    median_dev = statistics.median(devs) if devs else None
    rows, scale, no_bar, no_shares = [], 0, 0, 0
    for day, close, source in stored:
        tv = bars.get(day)
        if tv is not None and close and abs(Decimal(str(tv)) / Decimal(str(close)) - 1) > Decimal("0.005"):
            scale += 1
        if source == "TV_DAILY":
            continue
        force = shares_on(day)
        ff = floats_on(day)
        if tv is None:
            no_bar += 1
        if force is None:
            no_shares += 1
        cap = (Decimal(str(tv)) * force[1]).quantize(pu.MARKET_CAP_QUANTUM) if tv is not None and force else None
        rows.append((day, cap, None if cap is None else f"TV_{force[2]}_HISTORY",
                     ff[1] if ff else None, "TV_FY_HISTORY" if ff else None))
    accepted = median_dev is not None and median_dev <= MAX_DEV
    return {
        "history": history, "rows": rows, "accepted": accepted,
        "summary": {"t": ticker, "fq": sum(1 for r in history if r["period_type"] == "FQ"),
                    "fy": sum(1 for r in history if r["period_type"] == "FY"), "stored": len(stored),
                    "cap_rows": sum(1 for r in rows if r[1] is not None),
                    "ff_rows": sum(1 for r in rows if r[3] is not None),
                    "no_bar": no_bar, "no_shares": no_shares, "scale_diff": scale,
                    "check_n": len(devs), "median_dev_pct": None if median_dev is None else round(float(median_dev), 3),
                    "max_dev_pct": round(float(max(devs)), 3) if devs else None, "accepted": accepted},
    }


def fetch_bars(symbols, bars_for, workers):
    """{ticker: {date: close}} from TradingView (splits adjusted), threads of one socket each."""
    chunks = pu.partition(symbols, workers)

    def work(chunk):
        got, ws, cs = {}, None, None
        for symbol in chunk:
            for attempt in (1, 2):
                try:
                    if ws is None:
                        ws = pu.open_socket(60, False)
                        cs = pu.start_chart_session(ws)
                    result = pu.request_symbol(ws, cs, symbol, bars_for[symbol.ticker], 90, date.today())
                    got[symbol.ticker] = {r["date"]: r["close"] for r in result if pu._positive(r.get("close"))}
                    break
                except Exception as exc:  # noqa: BLE001
                    try:
                        ws.close()
                    except Exception:  # noqa: BLE001
                        pass
                    ws = None
                    if attempt == 2:
                        print("ERR " + json.dumps({"t": symbol.ticker, "error": f"{type(exc).__name__}: {exc}"[:200]}),
                              flush=True)
            time.sleep(0.1)
        if ws is not None:
            ws.close()
        return got

    found = {}
    with ThreadPoolExecutor(max_workers=len(chunks)) as pool:
        for part in pool.map(work, chunks):
            found.update(part)
    return found


def write_stock(conn, ticker, plan, fetched_on):
    """One transaction: the price rows without TV_DAILY, then the stock's FQ/FY share rows."""
    with conn.transaction():
        with conn.cursor() as cur:
            cur.execute("CREATE TEMP TABLE mcap_stage (date date, market_cap numeric, market_cap_source text, "
                        "free_float_pct numeric, free_float_source text) ON COMMIT DROP")
            with cur.copy("COPY mcap_stage FROM STDIN") as copy:
                for row in plan["rows"]:
                    copy.write_row(row)
            cur.execute(
                f"""UPDATE {pu.PRICE_TABLE} p SET market_cap = s.market_cap, market_cap_source = s.market_cap_source,
                           free_float_pct = s.free_float_pct, free_float_source = s.free_float_source
                    FROM mcap_stage s
                    WHERE p.ticker = %s AND p.date = s.date AND p.market_cap_source IS DISTINCT FROM 'TV_DAILY'
                      AND (p.market_cap, p.market_cap_source, p.free_float_pct, p.free_float_source)
                          IS DISTINCT FROM (s.market_cap, s.market_cap_source, s.free_float_pct, s.free_float_source)""",
                (ticker,),
            )
            updated = cur.rowcount
        shares = pu.write_shares_history(conn, plan["history"], fetched_on, EXECUTION)
    return updated, shares


def main():
    started = time.monotonic()
    fetched_on = datetime.now(timezone.utc).astimezone(pu.JAKARTA).date()
    with psycopg.connect(os.environ["DATABASE_URL"]) as conn:
        conn.execute("SET statement_timeout = '120s'")
        universe = [s for s in pu.read_universe(conn) if s.asset_type == "stock"]
        if P.get("tickers"):
            universe = [s for s in universe if s.ticker in set(P["tickers"])]
        stored = {}
        for symbol in universe:
            stored[symbol.ticker] = conn.execute(
                f"SELECT date, close, market_cap_source FROM {pu.PRICE_TABLE} WHERE ticker = %s ORDER BY date",
                (symbol.ticker,)).fetchall()
        conn.rollback()
    out("start", {"dry_run": DRY, "stocks": len(universe), "stored_rows": sum(len(v) for v in stored.values()),
                  "execution": EXECUTION})
    old_fields = pu.QUOTE_HISTORY_FIELDS
    pu.QUOTE_HISTORY_FIELDS = old_fields + CHECK_FIELDS
    quotes = pu.fetch_quotes([s.tradingview_symbol.upper() for s in universe], False)
    pu.QUOTE_HISTORY_FIELDS = old_fields
    out("quotes", {"answered": len(quotes), "seconds": round(time.monotonic() - started)})
    margin = int(P.get("bars_margin", 250))
    bars = fetch_bars(universe, {s.ticker: len(stored[s.ticker]) + margin for s in universe}, int(P.get("workers", 4)))
    out("bars", {"stocks": len(bars), "seconds": round(time.monotonic() - started)})

    summaries, totals = [], {"cap_rows": 0, "ff_rows": 0, "updated": 0, "shares_rows": 0, "accepted": 0,
                             "refused": [], "no_check": []}
    conn = None if DRY else psycopg.connect(os.environ["DATABASE_URL"])
    try:
        for symbol in universe:
            plan = plan_stock(symbol.ticker, quotes.get(symbol.tradingview_symbol.upper()),
                              bars.get(symbol.ticker, {}), stored[symbol.ticker])
            summary = plan["summary"]
            if summary["check_n"] == 0:
                totals["no_check"].append(symbol.ticker)
            elif not plan["accepted"]:
                totals["refused"].append(symbol.ticker)
            if plan["accepted"]:
                totals["accepted"] += 1
                totals["cap_rows"] += summary["cap_rows"]
                totals["ff_rows"] += summary["ff_rows"]
                if conn is not None:
                    summary["updated"], summary["shares_written"] = write_stock(conn, symbol.ticker, plan, fetched_on)
                    totals["updated"] += summary["updated"]
                    totals["shares_rows"] += summary["shares_written"]
            summaries.append(summary)
    finally:
        if conn is not None:
            conn.close()
    for i in range(0, len(summaries), 8):
        out("s8", {"i": i // 8, "rows": summaries[i:i + 8]})
        time.sleep(0.3)
    out("totals", {**totals, "seconds": round(time.monotonic() - started)})
    print("JOB_DONE", flush=True)


if __name__ == "__main__":
    main()
