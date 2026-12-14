"""EXEC-MCAP M0 (user go 2026-12-14: "1A 2A 3A 4A Jalankan."): read-only check before the migration and the ingest.

Reads, writes nothing:
  - TradingView quote session (the socket and framing of price_update.py) for every IDX_Stock_Universe symbol: market cap,
    share counts and float now, and the quarterly/yearly share and float histories;
  - the price table's columns, triggers, the Feature 01 trigger function, column grants, price_scale_break, the Feature 01
    queue, the catalog rows of the price table, each ticker's first/last stored date and last close.
Prints OUT lines (one JSON each) and JOB_DONE. params.json: {"group": 50, "wait": 40}.
"""
import json
import os
import time
from datetime import datetime, timezone
from zoneinfo import ZoneInfo

import psycopg
from psycopg.rows import dict_row

from price_update import frame, open_socket, parse_frames, session_id

P = json.load(open("params.json")) if os.path.exists("params.json") else {}
JKT = ZoneInfo("Asia/Jakarta")
PRICE = 'public."Price_Stock_Indonesia_IDX"'
NOW_FIELDS = ["market_cap_calc", "market_cap_basic", "total_shares_outstanding_calculated", "total_shares_outstanding",
              "float_shares_outstanding", "regular_close", "regular_close_time", "lp", "currency_code",
              "fundamental_currency_code"]
HIST_FIELDS = ["total_shares_outstanding_fq_h", "total_shares_outstanding_fy_h", "float_shares_outstanding_fy_h",
               "fiscal_period_end_fq_h", "fiscal_period_end_fy_h"]


def out(kind, payload):
    print("OUT " + json.dumps({"k": kind, **payload}, default=str, separators=(",", ":")), flush=True)


def q(conn, kind, sql, args=None):
    t = time.monotonic()
    try:
        rows = conn.execute(sql, args).fetchall()
    except Exception as e:  # noqa: BLE001
        print("ERR " + json.dumps({"k": kind, "error": f"{type(e).__name__}: {e}"[:300]}), flush=True)
        conn.rollback()
        return []
    ms = round((time.monotonic() - t) * 1000)
    for i in range(0, max(len(rows), 1), 8):
        out(kind, {"ms": ms, "part": i // 8, "rows": rows[i:i + 8]})
    return rows


def quotes(symbols, group, wait):
    got = {}
    ws = open_socket(30, False)
    ws.send(frame("set_auth_token", ["unauthorized_user_token"]))
    for start in range(0, len(symbols), group):
        part = symbols[start:start + group]
        qs = session_id("qs_")
        ws.send(frame("quote_create_session", [qs]))
        ws.send(frame("quote_set_fields", [qs] + NOW_FIELDS + HIST_FIELDS))
        ws.send(frame("quote_add_symbols", [qs] + part))
        done, deadline = set(), time.monotonic() + wait
        while len(done) < len(part) and time.monotonic() < deadline:
            ws.settimeout(max(0.2, min(5.0, deadline - time.monotonic())))
            try:
                raw = ws.recv()
            except Exception:  # noqa: BLE001  (timeout: loop until the deadline)
                continue
            objs, beats = parse_frames(raw)
            for b in beats:
                ws.send(b)
            for o in objs:
                if o.get("m") == "qsd":
                    d = o["p"][1]
                    got.setdefault(d["n"], {"s": d.get("s")}).update(d.get("v", {}))
                elif o.get("m") == "quote_completed":
                    done.add(o["p"][1])
        ws.send(frame("quote_delete_session", [qs]))
    ws.close()
    return got


def d(ts):
    return datetime.fromtimestamp(ts, timezone.utc).date().isoformat() if isinstance(ts, (int, float)) else None


def main():
    with psycopg.connect(os.environ["DATABASE_URL"], row_factory=dict_row) as conn:
        conn.execute("SET default_transaction_read_only = on")
        conn.execute("SET statement_timeout = '120s'")
        uni = conn.execute('SELECT "Ticker" AS ticker, "TradingView Symbol" AS tv, "Security Type" AS st '
                           'FROM public."IDX_Stock_Universe" ORDER BY 1').fetchall()
        out("universe", {"rows": len(uni), "types": sorted({u["st"] for u in uni})})
        q(conn, "price_columns", "SELECT column_name, data_type, is_nullable FROM information_schema.columns "
          "WHERE table_schema='public' AND table_name='Price_Stock_Indonesia_IDX' ORDER BY ordinal_position")
        q(conn, "price_triggers", "SELECT tgname, pg_get_triggerdef(t.oid) AS def FROM pg_trigger t "
          "WHERE tgrelid='public.\"Price_Stock_Indonesia_IDX\"'::regclass AND NOT tgisinternal ORDER BY 1")
        q(conn, "f01_trigger_fn", "SELECT md5(prosrc) AS md5, prosrc FROM pg_proc "
          "WHERE oid='public.enqueue_feature_01_price_row()'::regprocedure")
        q(conn, "close_grants", "SELECT grantee, privilege_type FROM information_schema.column_privileges "
          "WHERE table_schema='public' AND table_name='Price_Stock_Indonesia_IDX' AND column_name='close' ORDER BY 1,2")
        q(conn, "table_grants", "SELECT grantee, privilege_type FROM information_schema.table_privileges "
          "WHERE table_schema='public' AND table_name='Price_Stock_Indonesia_IDX' ORDER BY 1,2")
        q(conn, "existing", "SELECT to_regclass('public.\"IDX_Shares_History\"') AS shares_history")
        q(conn, "scale_break_columns", "SELECT column_name, data_type FROM information_schema.columns "
          "WHERE table_schema='public' AND table_name='price_scale_break' ORDER BY ordinal_position")
        q(conn, "scale_break_rows", "SELECT to_jsonb(b) AS r FROM public.price_scale_break b LIMIT 60")
        q(conn, "f01_queue", "SELECT status, count(*) AS n FROM public.\"Feature_Calculation_Queue\" "
          "WHERE feature_table='Feature_01_Stock_Daily' GROUP BY 1 ORDER BY 1")
        q(conn, "table_catalog_price", "SELECT to_jsonb(t) AS r FROM public.\"Table_Catalog\" t "
          "WHERE table_name='Price_Stock_Indonesia_IDX'")
        q(conn, "column_catalog_price", "SELECT column_name, unit, documentation_status, definition, "
          "source_column_or_expression, null_rule, source_code_paths FROM public.\"Column_Catalog\" "
          "WHERE table_name='Price_Stock_Indonesia_IDX' ORDER BY ordinal_position")
        q(conn, "ai_column_catalog_cols", "SELECT column_name, data_type FROM information_schema.columns "
          "WHERE table_schema='public' AND table_name='AI_column_catalog' ORDER BY ordinal_position")
        q(conn, "ai_column_catalog_close", "SELECT to_jsonb(a) AS r FROM public.\"AI_column_catalog\" a "
          "WHERE a::text ILIKE '%Price_Stock_Indonesia_IDX%' AND a::text ILIKE '%close%' LIMIT 3")
        q(conn, "monitoring_columns", "SELECT column_name, data_type FROM information_schema.columns "
          "WHERE table_schema='public' AND table_name='Monitoring_Price_ALL' ORDER BY ordinal_position")
        q(conn, "price_size", "SELECT reltuples::bigint AS est_rows, pg_size_pretty(pg_total_relation_size(oid)) AS size "
          "FROM pg_class WHERE oid='public.\"Price_Stock_Indonesia_IDX\"'::regclass")
        span = {r["ticker"]: r for r in conn.execute(
            f'SELECT u."Ticker" AS ticker, (SELECT min(p.date) FROM {PRICE} p WHERE p.ticker=u."Ticker") AS first, '
            f'l.date AS last, l.close FROM public."IDX_Stock_Universe" u LEFT JOIN LATERAL (SELECT date, close FROM '
            f'{PRICE} p WHERE p.ticker=u."Ticker" ORDER BY date DESC LIMIT 1) l ON true').fetchall()}
        conn.rollback()

    tv = [u["tv"].strip().upper() for u in uni]
    t0 = time.monotonic()
    got = quotes(tv, int(P.get("group", 50)), float(P.get("wait", 40)))
    out("tv_fetch", {"symbols": len(tv), "answered": len(got), "seconds": round(time.monotonic() - t0, 1)})
    batch = []
    for u in uni:
        v = got.get(u["tv"].strip().upper(), {})
        s = span.get(u["ticker"]) or {}
        fq, fy, ffy = (v.get("total_shares_outstanding_fq_h") or []), (v.get("total_shares_outstanding_fy_h") or []), \
            (v.get("float_shares_outstanding_fy_h") or [])
        pfq, pfy = (v.get("fiscal_period_end_fq_h") or []), (v.get("fiscal_period_end_fy_h") or [])
        fq_ok = [d(pfq[i]) for i in range(min(len(fq), len(pfq))) if fq[i]]
        fy_ok = [d(pfy[i]) for i in range(min(len(fy), len(pfy))) if fy[i]]
        ff_ok = [d(pfy[i]) for i in range(min(len(ffy), len(pfy), len(fy))) if ffy[i] and fy[i]]
        rct = v.get("regular_close_time")
        batch.append({"t": u["ticker"], "st": u["st"], "status": v.get("s"),
                  "mc": v.get("market_cap_calc"), "mcb": v.get("market_cap_basic"),
                  "sh": v.get("total_shares_outstanding_calculated"), "sh2": v.get("total_shares_outstanding"),
                  "fl": v.get("float_shares_outstanding"), "rc": v.get("regular_close"),
                  "rct": datetime.fromtimestamp(rct, timezone.utc).astimezone(JKT).date().isoformat()
                  if isinstance(rct, (int, float)) else None, "lp": v.get("lp"),
                  "cur": [v.get("currency_code"), v.get("fundamental_currency_code")],
                  "fq_n": len(fq_ok), "fq_old": min(fq_ok) if fq_ok else None, "fq_new": max(fq_ok) if fq_ok else None,
                  "fq_gaps": sum(1 for x in fq[:len(pfq)] if not x),
                  "fy_n": len(fy_ok), "fy_old": min(fy_ok) if fy_ok else None,
                  "ff_n": len(ff_ok), "ff_old": min(ff_ok) if ff_ok else None, "ff_new": max(ff_ok) if ff_ok else None,
                  "ff_pct_new": round(ffy[0] / fy[0] * 100, 2) if ffy and fy and ffy[0] and fy[0] else None,
                  "p_first": s.get("first"), "p_last": s.get("last"), "p_close": s.get("close")})
    # Railway drops log lines that come too fast (M0 first run e4950ac5: 634 of 951): 8 tickers a line, 0.3 s apart
    for i in range(0, len(batch), 8):
        out("t8", {"i": i // 8, "rows": batch[i:i + 8]})
        time.sleep(0.3)
    out("t_total", {"rows": len(batch)})
    print("JOB_DONE", flush=True)


if __name__ == "__main__":
    main()
