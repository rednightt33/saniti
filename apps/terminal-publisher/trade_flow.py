"""EXEC-TRADE-FLOW-IND T3 (the user 2026-12-24): the trade flow step of the publisher's run.

public."IDX_Stock_Flow_Daily" (migration 20261224_100: per code and date the Regular board's aggressive buys and sells of the
whole day) is published in two shapes, both small:

  trade_flow/{TICKER}/{YEAR}.<sha256>.json.gz   one stock's sessions of a year (dataset `trade_flow`, under the manifest's
                                                `datasets`, as its price and broker years): the Terminal, the Backtest
                                                worker and the alert worker read them through terminal-api /bundle
  xsection/tradeflow.<sha>.json.gz              every published stock's newest XSECTION_SESSIONS sessions in one file, for
                                                the Screener (the window of its broker day files)
  xsection/tradeflow-long.<sha>.json.gz         the same of the newest LONG_SESSIONS sessions, for screener-table: a figure
                                                against its own past (UD948) needs them. A file of its own: the
                                                screener-worker reads `tradeflow` whole and is left as it was

A ticker-year is written again when its source stamp (rows, last date, last write, the sum of every column, the file's form)
differs from the manifest's, so a corrected old date is seen whichever column it touches, and a new form of the file (its
columns, units or words: FORM) is written by the next daily run without a change of the table (ERRORS M1416, C4-F3). state.json `trade_flow_through` is the table's newest
date; terminal-api /state serves it and the workers offer the indicators that need the trade flow only while it is set.

Modes: daily and backfill (the changed years; backfill every year), trade_flow (manual: every year of every stock, or of
TERMINAL_TICKERS). Before the migration is applied, or while the publisher's login may not read the table, the step logs
trade_flow_unavailable and publishes nothing (the publisher may be deployed first); an index and a bond have no trade flow."""
import hashlib
import json

DATASET = 'trade_flow'
XSECTION = 'tradeflow'
LONG = 'tradeflow-long'
# as many as screener-table reads of a stock's broker days (apps/screener-table/src/past.ts PAST_DAYS; test_trade_flow.py compares them)
LONG_SESSIONS = 160
MAINTAINED_BY = ('daily', 'backfill', 'trade_flow')
UNAVAILABLE = 'public."IDX_Stock_Flow_Daily" is not in the database or not readable (migration 20261224_100 not applied yet)'
BOARD = 'Regular'
COLUMNS = ['d', 'bv', 'sv', 'bl', 'sl', 'bf', 'sf']
TABLE = 'public."IDX_Stock_Flow_Daily"'
PROBE_SQL = ("SELECT to_regclass('public.\"IDX_Stock_Flow_Daily\"') IS NOT NULL "
             "AND coalesce(has_table_privilege(current_user, to_regclass('public.\"IDX_Stock_Flow_Daily\"'), 'SELECT'), false)")
THROUGH_SQL = f"SELECT max(trade_date)::text, min(trade_date)::text FROM {TABLE} WHERE market_board = '{BOARD}'"
ROWS_SQL = ('SELECT trade_date::text, buy_value::float8, sell_value::float8, buy_lots::float8, sell_lots::float8, buy_freq, sell_freq '
            f"FROM {TABLE} WHERE ticker = %s AND market_board = '{BOARD}' AND trade_date BETWEEN %s AND %s ORDER BY trade_date")
STAMPS_SQL = ("SELECT ticker, extract(year FROM trade_date)::int, count(*), max(trade_date)::text, "
              "coalesce(max(ingestion_time)::text, ''), "
              "concat_ws(',', sum(buy_value), sum(sell_value), sum(buy_lots), sum(sell_lots), "
              "coalesce(sum(buy_freq), 0), coalesce(sum(sell_freq), 0), count(buy_freq), count(sell_freq)) "
              f"FROM {TABLE} WHERE market_board = '{BOARD}' GROUP BY 1, 2")
# verify: every column on its own (COLUMNS after the date, in their order), so a file with its sides swapped or other lots is found
VERIFY_SQL = ('SELECT count(*), min(trade_date)::text, max(trade_date)::text, '
              + ', '.join(f'coalesce(sum({c}), 0)::float8' for c in ('buy_value', 'sell_value', 'buy_lots', 'sell_lots', 'buy_freq', 'sell_freq'))
              + f" FROM {TABLE} "
              f"WHERE ticker = %s AND market_board = '{BOARD}' AND trade_date BETWEEN %s AND %s")
# the Screener's window: the sessions its broker day files hold (publisher.py BROKER_DAY_SESSIONS, given by the caller)
XSECTION_COLUMNS = ['t', 'd', 'bv', 'sv', 'bl', 'sl', 'bf', 'sf']
XSECTION_DATES_SQL = (f"SELECT DISTINCT trade_date FROM {TABLE} WHERE market_board = '{BOARD}' ORDER BY trade_date DESC LIMIT %s")
XSECTION_SQL = ('SELECT ticker, trade_date::text, buy_value::float8, sell_value::float8, buy_lots::float8, sell_lots::float8, buy_freq, sell_freq '
                f"FROM {TABLE} WHERE market_board = '{BOARD}' AND trade_date >= %s ORDER BY ticker, trade_date")


def available(conn):
    return bool(conn.execute(PROBE_SQL).fetchone()[0])


def count(v):
    """A trade count as an integer, or None when the source has none."""
    return None if v is None else int(v)


def whole(v):
    """Rupiah and lots are whole numbers in the source: written as integers (1.0 -> 1), a fraction kept as it is."""
    return int(v) if float(v).is_integer() else float(v)


def clean(rows):
    return [(d, whole(bv), whole(sv), whole(bl), whole(sl), count(bf), count(sf)) for d, bv, sv, bl, sl, bf, sf in rows]


def doc(schema_version, ticker, year, rows):
    """One stock's sessions of a year: rows (date, buy value, sell value, buy lots, sell lots, buy trades, sell trades)."""
    data = clean(rows)
    return {'schema_version': schema_version, 'dataset': DATASET, 'ticker': ticker, 'year': year,
            'units': {'bv': 'IDR', 'sv': 'IDR', 'bl': 'lots as traded', 'sl': 'lots as traded', 'bf': 'trades', 'sf': 'trades'},
            'means': 'the Regular board, the whole day (opening and closing auctions included; before 2024-02-07 part of the '
                     'day for some small stocks), by the side whose order came last: b = aggressive buys, s = aggressive '
                     'sells; a count the source lacks is null',
            'columns': COLUMNS, **{c: [r[i] for r in data] for i, c in enumerate(COLUMNS)}}


def sums(doc_):
    """A year file as VERIFY_SQL gives the table: rows, first and last date, then each column's sum."""
    d = doc_['d']
    return (len(d), d[0] if d else None, d[-1] if d else None, *(float(sum(v or 0 for v in doc_[c])) for c in COLUMNS[1:]))


def stamp(count_, last, ingested, total):
    return f'form={FORM};rows={count_};last={last};ing={ingested};sum={total}'


def xsection_doc(schema_version, rows, as_of, sessions, name=XSECTION):
    """The `tradeflow` xsection file (or `tradeflow-long`): rows (ticker, date, ...) of the newest `sessions` dates, by ticker then date."""
    data = [(t, *r) for t, *rest in rows for r in clean([tuple(rest)])]
    return {'schema_version': schema_version, 'dataset': 'xsection', 'name': name, 'as_of': as_of, 'sessions': sessions,
            'units': {'bv': 'IDR', 'sv': 'IDR', 'bl': 'lots as traded', 'sl': 'lots as traded', 'bf': 'trades', 'sf': 'trades'},
            'columns': XSECTION_COLUMNS, **{c: [r[i] for r in data] for i, c in enumerate(XSECTION_COLUMNS)}}


def form(schema_version=0):
    """The files' form as a short text: of both documents without a row (their columns, units and words), read from the
    functions that write them, so nobody has to remember a version number."""
    empty = [doc(schema_version, '', 0, []), xsection_doc(schema_version, [], None, 0)]
    return hashlib.sha256(json.dumps(empty, sort_keys=True).encode()).hexdigest()[:8]


FORM = form()
