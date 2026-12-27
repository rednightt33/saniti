"""EXEC-LEADERBOARD (the user's go 2026-12-07: "ok, sambil nunggu agen, mulai build Leaderboard"): the Leaderboard page's
files (tabs Flow, Participants, Nego + Cash Transaction).

The page (EDGE tab `leaderboard`) reads gzip JSON files of the family `leaderboard/`, content-keyed and indexed in state.json
`leaderboard` as the other pages' ({name: {key, sha256, bytes, rows, as_of}}); terminal-api presigns them for the EDGE
gateway key and the broker-pnl-worker's key (it reads leaderboard-day for the broker classes). The build contract is
verification/leaderboard/CONTRACT.md; LEADERBOARD_FORMULAS.md explains every figure.

  leaderboard-day     every common stock's flow figures as of the newest broker date (Regular board): foreign and
                      domestic gross and net over 1, 5 and 20 broker dates, the top-3 broker score with its brokers over
                      1, 5 and 10, the net buyers and their concentration over 1, 5 and 20, institution minus retail over 5
                      and 20 with its top institutional broker, the 5-session foreign net z-score and percentile (from
                      overview-stocks), the close and returns at the broker date; the brokers with their class; the index
                      lists. It carries both dates: broker_date (every figure) and price_date (a label).
  leaderboard-investor  the top-3 score, the concentration and institution minus retail of leaderboard-day counted on the
                      foreign clients' trades alone and on the domestic clients' alone (the page's "Follow toolbar", the
                      user 2026-12-26: "B, bangun keduanya"), from the same rows. A file of its own (0.08 MB gzip): the
                      page reads it only when a panel follows the toolbar, so a page that opens reads what it did, and
                      the broker-pnl-worker is not asked for the two groups every reader starts from.
  leaderboard-nonreg  every Nego and Cash stock-day of the newest NONREG_SESSIONS broker dates (1 year + 60 sessions, the
                      user's decision 8): value, lots, the board's average price against that day's close, the foreign
                      clients' buy and sell, the transactions, and every buyer and seller broker with its client side.
  leaderboard-nonreg-recent  what the Nego + Cash tab reads when it opens (the user 2026-12-07, option B of the browser
                      file size: "B, lanjut deploy ke beta"): the rows of the newest NONREG_RECENT_SESSIONS broker dates
                      (leaderboard-nonreg's columns), and over all NONREG_SESSIONS dates the market's value per board and
                      session (b1) and every stock's value per board and session (b3's own 1-year average). The page
                      reads leaderboard-nonreg only for a Custom range before those dates or a broker filter. Both files
                      come from one read of the rows.

Decisions (EXEC.md EXEC-LEADERBOARD, the 14 recommendations): every flow figure is as of the newest broker date and the
price figures paired with it are read at that date too (D-01); one row per stock, day and board for Nego and Cash, with
the premium against that day's close (D-08); the four broker classes of IDX_Broker_Profile; the spec's z-score and
percentile with at least Z_MIN comparators; gross figures from the data; the crossing's side is the client investor type.
Nothing here is synthetic: a figure without data is null.

When (CONTRACT section 1): in the modes of MAINTAINED_BY when the stamp changed. The stamp's main part is what the
figures read from PostgreSQL (the broker date, the newest finished round, the broker profile, the stocks, the index
lists, Feature 01 at the broker date, the size function, the closes of the nonreg window, the broker basis decisions, this
module's code); then the sha256 of overview-stocks (the z-score's input, published by overview.py earlier in the same
run) and the newest price date. When only the last two moved (the daily case while the broker data waits), leaderboard-day
is written again from the previous file with the z-score and the price date of now, and the other files are kept: no
PostgreSQL read. When the main part moved (and in the manual mode `leaderboard`), leaderboard-day and -investor are computed (one 20-date
aggregate of Feature 05, about 420,000 rows) and leaderboard-nonreg reads every one of its NONREG_SESSIONS dates again:
the publisher keeps no memory of the rows in its own files (EXEC-LEADERBOARD option B, the user 2026-12-07). The read goes
through the partial index NONREG_INDEX (migration 20261207_001_feature_05_nonregular_index.sql: Feature 05's non-regular
rows only, keyed by (trade_date, ticker), with every column NONREG_SQL selects), an index-only scan in one statement:
95,925 common-stock rows in the 312 dates of 2026-11-09 (102,460 of every code in the index range; count on dev,
2026-12-07). Without that index (or with it invalid) the same statement walks every row of those dates (about 6.7 M
through the trade_date index), so the dates go NONREG_CHUNK_SLOW at a time: slower, still correct. The log line says which
index the planner chose (EXPLAIN of the first statement, log_fields `nonreg_plan`).

The universe of each figure (CONTRACT section 0.1; check C1207 A03, A04, B04, C04): a per-stock figure covers the common
stocks of IDX_Stock_Universe (`universe`); stocks.t holds every one of them with a figure in the files (stock_list), so
each nonreg row's stock is in it, and the index lists keep their members among it (lists_among). A market figure the
page divides by overview-series series.flow (b1's non-regular value) is the MARKET entity's, the same securities as that
denominator (MARKET_NONREG_SQL).
"""
from __future__ import annotations

import hashlib
import json
import math
import re
from pathlib import Path

import fnstamp
import restart

SCHEMA = 1
DAY_SESSIONS = 20                  # the newest broker dates leaderboard-day sums over (its longest window)
WINDOWS = (1, 5, 10, 20)           # the windows of the 20-date aggregate (broker dates)
TOP3_WINDOWS = (1, 5, 10)          # f3: 1D, 5D, 10D (Terminal FL24's default window is 10)
CONC_WINDOWS = (1, 5, 20)          # f5: 1D, 5D, 1M
IR_WINDOWS = (5, 20)               # f6: 5D, 20D
FLOW_WINDOWS = ((1, '1d'), (5, '5d'), (20, '1m'))   # f1, sp-net: Net 1D, 5D, 1M (20 broker dates, the Overview's 1M)
GROSS_WINDOWS = ((1, '1d'), (5, '5d'))               # f2: 1D, 5D
TOP_N = 3
NONREG_SESSIONS = 312                # decision 8: 1 year (252 sessions) + the longest window (60 sessions)
NONREG_RECENT_SESSIONS = 60         # the rows leaderboard-nonreg-recent holds: every window but Custom (1D, 5D, 1M) fits
NONREG_CHUNK = 312                 # dates per statement of the nonreg read with the partial index (one statement a year)
NONREG_CHUNK_SLOW = 20             # dates per statement without it (about 430,000 Feature 05 rows read each)
NONREG_INDEX = 'Feature_05_Foreign_Domestic_Broker_Detail_nonregular_idx'   # migration 20261207_001
Z_WINDOW, Z_BASE, Z_MIN = 5, 252, 60   # calculation-spec, decision 8: the 5-session net against the previous 252, >= 60
PRICE_DIGITS = 4                   # leaderboard-nonreg price and close: the decimals the premium is computed from (B02)
BOARDS = {'Nego': 'nego', 'Tunai': 'cash'}
CLASSES = {'Institutional-heavy': 'inst', 'Retail-heavy': 'ret', 'Mixed': 'mixed', 'Niche': 'niche'}
INST, RETAIL = 'Institutional-heavy', 'Retail-heavy'
NAME = re.compile(r'leaderboard-(?:day|investor|nonreg|nonreg-recent)')
DAY, NONREG, RECENT = 'leaderboard-day', 'leaderboard-nonreg', 'leaderboard-nonreg-recent'
INVESTOR = 'leaderboard-investor'
OVERVIEW_STOCKS = ('overview', 'overview-stocks')    # the family and file of the daily foreign net (overview.py F1)
MAINTAINED_BY = ('daily', 'backfill', 'leaderboard')
USES_BASIS = True                  # publisher.publish_page passes the run's broker basis decisions (run_basis)
BASIS_SINCE = '2025-01-02'         # the oldest ex date whose decision a nonreg row may need (as broker_pnl.BASIS_SINCE)
READS_PAGES = ('overview',)        # publisher.publish_page passes page_entry and page_read for these families
UNAVAILABLE = 'stock_traded_value_20d or Feature 05 not created'

F01 = 'public."Feature_01_Stock_Daily"'
F05 = 'public."Feature_05_Foreign_Domestic_Broker_Detail"'
PRICE = 'public."Price_Stock_Indonesia_IDX"'
PROFILE = 'public."IDX_Broker_Profile"'
UNIVERSE = 'public."IDX_Stock_Universe"'
STOCK_SET = f'(SELECT "Ticker" FROM {UNIVERSE} WHERE "Security Type" = \'stock\')'   # the Overview's universe
MARKET = "(SELECT e.ticker FROM public.\"Feature_Index_Entity\" AS e WHERE e.entity_kind = 'MARKET')"   # IHSG

PROBE_SQL = ("SELECT to_regprocedure('public.stock_traded_value_20d(date)') IS NOT NULL "
             "AND to_regclass('public.\"Feature_05_Foreign_Domestic_Broker_Detail\"') IS NOT NULL")
BROKER_DATE_SQL = f'SELECT max(trade_date)::text FROM {F05}'
# the newest %s broker dates up to the newest: a backward skip scan of the trade_date index (each step one max() below
# the previous date, as publisher.py BROKER_DAYS_WINDOW_SQL forward); never a DISTINCT over the table
SESSIONS_SQL = ('WITH RECURSIVE d(trade_date, n) AS ('
                f'SELECT max(trade_date), 1 FROM {F05} '
                'UNION ALL '
                f'SELECT (SELECT max(f.trade_date) FROM {F05} AS f WHERE f.trade_date < d.trade_date), d.n + 1 '
                'FROM d WHERE d.trade_date IS NOT NULL AND d.n < %s) '
                'SELECT trade_date::text FROM d WHERE trade_date IS NOT NULL ORDER BY 1')
PRICE_DATE_SQL = (f"SELECT max(p.date)::text FROM {PRICE} AS p WHERE p.ticker = {MARKET} AND p.timeframe = 'Daily' "
                  'AND p.is_final')
# what the main part of the stamp reads besides the dates (one statement): the newest finished broker round, the broker
# profile, the stocks, the index lists' members, the traded-value function, Feature 01 at the broker date
STAMP_SQL = ("SELECT (SELECT max(finished_at)::text FROM public.\"Monitoring_Stockbit_Update\" WHERE mode = 'APPLY' "
             "AND status = 'SUCCESS'), "
             "(SELECT md5(coalesce(string_agg(broker_code || ':' || coalesce(broker_name, '') || ':' || coalesce(broker_type, '') "
             f"|| ':' || coalesce(broker_classification, ''), ',' ORDER BY broker_code), '')) FROM {PROFILE}), "
             f'(SELECT md5(coalesce(string_agg("Ticker" || \':\' || coalesce("Industry", \'\'), \',\' ORDER BY "Ticker"), \'\')) '
             f'FROM {UNIVERSE} '
             'WHERE "Security Type" = \'stock\'), '
             '(SELECT md5(coalesce(string_agg(list_key || \':\' || "Ticker", \',\' ORDER BY list_key, "Ticker"), \'\')) '
             'FROM public."Stock_List_Member"), '
             + fnstamp.closure_sql(['stock_traded_value_20d']) + ', '   # with what it calls (ERRORS M717)
             "(SELECT md5(coalesce(string_agg(ticker || ':' || coalesce(close::text, '') || ':' || coalesce(return_1d_pct::text, '') "
             "|| ':' || coalesce(return_5d_pct::text, '') || ':' || coalesce(return_20d_pct::text, ''), ',' ORDER BY ticker), '')) "
             f'FROM {F01} WHERE date = %s AND ticker IN {STOCK_SET})')
# the closes the nonreg premiums read: every common stock's final closes from the window's first date to the broker date
# (a history pulled again after a corporate action changes them without a new date; 0.36 s on dev, 7,600 buffers)
PRICE_STAMP_SQL = (f"SELECT count(*), sum(p.close)::text, max(p.ingestion_time)::text FROM {PRICE} AS p "
                   "WHERE p.timeframe = 'Daily' AND p.is_final AND p.date BETWEEN %s AND %s "
                   f'AND p.ticker IN {STOCK_SET}')
# the common stocks with their industry (the page's Universe picker; "Undefined" is no industry, as Broker P&L's meta)
STOCKS_SQL = f'SELECT "Ticker", "Industry" FROM {UNIVERSE} WHERE "Security Type" = \'stock\' ORDER BY 1'
UNDEFINED = 'Undefined'
PROFILE_SQL = f'SELECT broker_code, broker_name, broker_type, broker_classification FROM {PROFILE} ORDER BY 1'
LISTS_PROBE_SQL = ("SELECT to_regclass('public.\"Stock_List\"') IS NOT NULL "
                   "AND to_regclass('public.\"Stock_List_Member\"') IS NOT NULL")
LISTS_SQL = ('SELECT l.code, l.name, l.last_seen_at::date::text, '
             'coalesce(array_agg(m."Ticker" ORDER BY m."Ticker") FILTER (WHERE m."Ticker" IS NOT NULL), \'{}\'::text[]) '
             'FROM public."Stock_List" AS l LEFT JOIN public."Stock_List_Member" AS m ON m.list_key = l.list_key '
             f'AND m."Ticker" IN {STOCK_SET} '
             "WHERE l.is_enabled AND l.list_kind = 'INDEX' "
             'GROUP BY l.list_key, l.code, l.name, l.last_seen_at, l.sort_order ORDER BY l.sort_order, l.list_key')
# Feature 01 at the broker date: the close and returns the flow figures pair with (decision 2, D-01)
DAY_SQL = (f'SELECT ticker, close::float8, return_1d_pct::float8, return_5d_pct::float8, return_20d_pct::float8 FROM {F01} '
           f'WHERE date = %s AND ticker IN {STOCK_SET}')
# EXEC-MCAP M5-1 (MC11 "2A"): the liquidity measure has its own function; overview_stock_size is the Overview's tile size,
# which turns to market cap (M5-2), and the gate and card B5 need traded value, not size (migration 20261214_003)
SIZE_SQL = 'SELECT ticker, value_20d FROM public.stock_traded_value_20d(%s)'
# the 20 newest broker dates of Feature 05, Regular board, summed per stock and broker for every window (one statement;
# the trade_date index, about 420,000 rows on dev, [E4]). A window's sum is NULL when the broker has no row in it.
_W = {n: f'%(d{n})s' for n in WINDOWS}
WINDOW_SQL = ('SELECT f.ticker, f.broker, '
              + ', '.join(f'(sum(f.buy_value - f.sell_value) FILTER (WHERE f.trade_date >= {_W[n]}))::float8' for n in WINDOWS) + ', '
              + ', '.join(f'(sum(f.buy_value) FILTER (WHERE f.trade_date >= {_W[n]}))::float8' for n in WINDOWS) + ', '
              + ', '.join(f"(sum(f.{c}_value) FILTER (WHERE f.investor_type = 'Foreign' AND f.trade_date >= {_W[n]}))::float8"
                          for n in WINDOWS for c in ('buy', 'sell'))
              + f' FROM {F05} AS f WHERE f.trade_date BETWEEN %(d20)s AND %(d1)s AND f.market_board = \'Regular\' '
              f'AND f.ticker IN {STOCK_SET} GROUP BY 1, 2')
# the non-regular rows of some broker dates. `market_board <> 'Regular'` is written exactly as the predicate of
# NONREG_INDEX, so the planner can answer it from that partial index (an index-only scan: every column read is in the
# index); without the index, the trade_date index reads every row of those dates and drops the Regular ones ([E5]: 21,600
# read and about 260 kept a date)
NONREG_SQL = ('SELECT f.trade_date::text, f.ticker, f.broker, f.investor_type, f.market_board, f.buy_value::float8, '
              'f.sell_value::float8, f.buy_lots::float8, f.sell_lots::float8, f.buy_freq, f.sell_freq '
              f'FROM {F05} AS f WHERE f.trade_date = ANY(%s::date[]) AND f.market_board <> \'Regular\' '
              f'AND f.ticker IN {STOCK_SET}')
# C1207-B04 (one universe per share): the market's non-regular value per board and broker date is the MARKET entity's
# (IHSG: every security of the broker summary on that date), from the table and the formula of overview-series
# series.flow's Regular turnover (overview.py MARKET_FLOW_SQL: foreign plus domestic buy value), so b1's numerator and
# denominator cover the same securities. The primary key (ticker, trade_date, market_board): 614 rows (Nego on 312 dates,
# Tunai on 302), 124 buffers, 82 ms cold on dev for the 312 dates (EXPLAIN ANALYZE, read-only, 2026-12-07)
F06I = 'public."Feature_06_Foreign_Domestic_INDEX"'
MARKET_NONREG_SQL = ('SELECT f.trade_date::text, f.market_board, (f.foreign_buy_1d + f.domestic_buy_1d)::float8 '
                     f'FROM {F06I} AS f WHERE f.ticker = {MARKET} AND f.market_board <> \'Regular\' '
                     'AND f.trade_date BETWEEN %s AND %s ORDER BY 1, 2')
# whether NONREG_INDEX is there and valid (a failed CREATE INDEX CONCURRENTLY leaves it invalid): True, False or None
NONREG_INDEX_SQL = ('SELECT i.indisvalid FROM pg_index AS i '
                    f"WHERE i.indexrelid = to_regclass('public.\"{NONREG_INDEX}\"')")
# the plan of the first statement (planning only, no execution): which index the planner chose
NONREG_PLAN_SQL = 'EXPLAIN (FORMAT JSON) ' + NONREG_SQL
# that day's final close of each (ticker, date) of the nonreg rows: one probe of the primary key (ticker, date) each
CLOSES_SQL = (f'SELECT k.t, k.d::text, p.close::float8 FROM unnest(%s::text[], %s::date[]) AS k(t, d) JOIN {PRICE} AS p '
              "ON p.ticker = k.t AND p.date = k.d AND p.timeframe = 'Daily' AND p.is_final")
DAY_NEEDS = (0, 0, 6, 21)                       # DAY_SQL's close, 1D, 5D, 1M (restart.py)
CODE = hashlib.md5(Path(__file__).read_bytes()).hexdigest()

DAY_COLUMNS = ('t', 'industry', 'close', 'r1d', 'r5d', 'r1m', 'size', 'value_1d', 'value_5d', 'value_10d', 'value_1m', 'fnet_1d',
               'fnet_5d', 'fnet_1m',
               'fnv_5d', 'fnv_1m', 'fbuy_1d', 'fsell_1d', 'fbuy_5d', 'fsell_5d', 'dbuy_1d', 'dsell_1d', 'dbuy_5d', 'dsell_5d',
               'top3_score_1d', 'top3_score_5d', 'top3_score_10d', 'top3_buyers_1d', 'top3_buyers_5d', 'top3_buyers_10d',
               'top3_sellers_1d', 'top3_sellers_5d', 'top3_sellers_10d', 'foreign_z5', 'foreign_pctl5', 'domestic_pctl5',
               'z5_n', 'buyers_1d', 'cr3_1d', 'inst_retail_5d', 'inst_retail_20d', 'inst_top_broker_5d',
               'inst_top_broker_20d', 'inst_top_share_5d', 'inst_top_share_20d')
# f3, f5 and f6 for the trades of one client investor type (the page's "Follow toolbar", the user 2026-12-26: "B, bangun
# keduanya"): leaderboard-investor's `F` and `D`, each aligned to its `t`
INVESTOR_COLUMNS = ('top3_score_1d', 'top3_score_5d', 'top3_score_10d', 'top3_buyers_1d', 'top3_buyers_5d', 'top3_buyers_10d',
                    'top3_sellers_1d', 'top3_sellers_5d', 'top3_sellers_10d', 'k_1d', 'k_5d', 'k_1m', 'cr3_1d', 'cr3_5d', 'cr3_1m',
                    'inst_retail_5d', 'inst_retail_20d', 'inst_top_broker_5d', 'inst_top_broker_20d', 'inst_top_share_5d',
                    'inst_top_share_20d')
CONC_NAMES = {1: '1d', 5: '5d', 20: '1m'}
NONREG_COLUMNS = ('d', 't', 'board', 'value', 'lots', 'price', 'close', 'prem_pct', 'fbuy', 'fsell', 'tx_buy', 'tx_sell',
                  'single', 'buyers', 'sellers')
RAW_COLUMNS = ('d', 't', 'board', 'value', 'lots', 'fbuy', 'fsell', 'tx_buy', 'tx_sell', 'buyers', 'sellers')
MEANS = {
    'day': {
        'broker_date': 'the newest Feature 05 trade date: every flow figure is as of it (Regular board)',
        'price_date': 'the newest final price date of the market (a label: no figure of this file reads it)',
        'round': 'the newest finished broker round (Monitoring_Stockbit_Update, APPLY)',
        'history': 'the broker dates of the family\'s history: leaderboard-nonreg holds the newest `history` broker dates '
                   'and the broker-pnl-worker holds as many broker day files, so every Custom range the page offers (the '
                   'Nego + Cash tab picks from leaderboard-nonreg\'s sessions) is answered over its whole range (UD153)',
        'windows': 'the broker dates each window sums over (from, to, sessions)',
        'close, r1d, r5d, r1m': 'Feature 01 at broker_date: the final close and the returns over 1, 5 and 20 price sessions (%)',
        'size': 'the 20-session average value traded at broker_date (stock_traded_value_20d, Rp): liquidity, not market cap',
        'industry': 'IDX_Stock_Universe.Industry (null for Undefined): the Universe picker\'s Industry group',
        'value_<w>': 'Rp: the sum of every Regular buy value over the window (the value traded); w = 1d, 5d, 10d, 1m',
        'fnet_<w>': 'Rp: foreign clients\' buy minus sell over the window; Domestic is minus this',
        'fnv_<w>': '%: fnet over value over the same broker dates, x 100',
        'fbuy_<w>, fsell_<w>, dbuy_<w>, dsell_<w>': 'Rp: the foreign (f) and domestic (d) clients\' gross buy and sell',
        'top3_score_<w>': '% of total buy: (net of the 3 largest net buyers + net of the 3 largest net sellers) / the '
                          'window\'s total buy x 100, each broker\'s net over both client types (Terminal FL24)',
        'top3_buyers_<w>, top3_sellers_<w>': 'those brokers, largest first',
        'foreign_z5, foreign_pctl5, z5_n': 'the 5-session foreign net against the previous 252 (at least 60 non-null): '
                                           'z with the sample SD, the share strictly below x 100, the comparators used',
        'domestic_pctl5': 'the same percentile of the domestic net (minus the foreign net); domestic z = - foreign_z5',
        'buyers_1d, cr3_1d': 'concentration["1"]: net buyers and the top 3\'s share of their net',
        'inst_retail_<w>': '% of total buy: (net of Institutional-heavy brokers - net of Retail-heavy brokers) / total '
                           'buy x 100 (Terminal FL34)',
        'inst_top_broker_<w>, inst_top_share_<w>': 'the Institutional-heavy broker with the largest positive net and its '
                                                   'share of the positive net of those brokers (%)',
        'concentration': '{window: {k, cr3}} in the order of stocks.t: brokers with a positive net over the window and the '
                         'top 3\'s share of their net (0-1)',
        'brokers': 'type: the broker\'s domicile (a label: a crossing\'s side is the client investor type); cls: '
                   'inst, ret, mixed or niche (IDX_Broker_Profile.broker_classification, current)',
        'stocks.t': 'every common stock with a figure in this family\'s files: a Regular row in the newest 20 broker '
                    'dates, a Feature 01 row at broker_date, or a row of leaderboard-nonreg',
        'universe': 'every common stock of IDX_Stock_Universe (Security Type stock) at this run: the universe of every '
                    'per-stock figure; a broker group\'s market (the broker-pnl-worker) sums the tickers of each broker '
                    'day file among them',
        'index': 'each enabled INDEX list with its members among stocks.t'},
    'investor': {
        'F, D': 'the trades of the foreign (F) and the domestic (D) clients alone, each list in the order of `t` '
                '(leaderboard-day\'s stocks.t)',
        'top3_score_<w>, top3_buyers_<w>, top3_sellers_<w>': 'as leaderboard-day\'s, each broker\'s net counting that client '
                                                             'type only; the divisor is the stock\'s whole buy; null '
                                                             'when no broker traded on net for the type in the window',
        'k_<w>, cr3_<w>': 'as leaderboard-day\'s concentration, on that client type\'s nets (w = 1d, 5d, 1m)',
        'inst_retail_<w>, inst_top_broker_<w>, inst_top_share_<w>': 'as leaderboard-day\'s, on that client type\'s nets; null '
                                                                    'when no broker of the two classes traded on net'},
    'recent': {
        'from': 'the first broker date of `rows` (the newest NONREG_RECENT_SESSIONS); `sessions` holds every date of '
                'leaderboard-nonreg',
        'rows': 'leaderboard-nonreg\'s rows of the dates from `from`, the same columns',
        'market': '{nego, cash}: Rp, the whole market\'s value of that board per session of `sessions` (b1): the MARKET '
                  'entity (IHSG, every security of the broker summary) of Feature_06_Foreign_Domestic_INDEX, the '
                  'securities of overview-series series.flow, whose Regular turnover is b1\'s denominator',
        'daily': '{nego, cash}: {ticker: [[index into sessions, Rp], ...]}: a stock\'s value per board and session, '
                 'sessions without one left out (b3\'s own 1-year average)'},
    'nonreg': {
        'rows': 'one per common stock, broker date and non-regular board with any value; newest date first',
        'board': 'nego (Nego) or cash (Tunai)',
        'value': 'Rp: the sum of every row\'s buy value',
        'lots': 'lots bought (100 shares; odd lots as fractions), as traded',
        'price': 'Rp per share: value / (lots x basis factor x 100), on the published prices\' basis',
        'close': 'that day\'s final Regular close (null without one)',
        'prem_pct': '%: (price / close - 1) x 100, both of the same day; null without a close or with a pending or '
                    'unresolved broker basis after the day',
        'fbuy, fsell': 'Rp: the foreign clients\' buy and sell value',
        'tx_buy, tx_sell': 'buy and sell transactions (null when the source has none)',
        'single': 'one buy and one sell transaction: the row is exactly one crossing',
        'buyers, sellers': '[[broker, F or D (the client investor type), value], ...], largest first',
        'sessions': 'every broker date of the window: a date without a row had no non-regular trade'},
}


def available(conn):
    return bool(conn.execute(PROBE_SQL).fetchone()[0])


def busy(conn):
    """A reason not to publish now, or None: the daily run starts after the loaders are done (wait_for_loaders)."""
    return None


def num(v, digits):
    """A rounded value (an int for 0 digits), or None for no value and for NaN or infinity."""
    if v is None:
        return None
    f = float(v)
    if not math.isfinite(f):
        return None
    return int(round(f)) if digits == 0 else round(f, digits)


def digest(value):
    return hashlib.md5(json.dumps(value, sort_keys=True, separators=(',', ':'), default=str).encode()).hexdigest()


def ratio(a, b, scale=100.0, digits=4):
    """a / b x scale, or None without both or with b = 0."""
    if a is None or b is None or not b:
        return None
    return num(a / b * scale, digits)


# ---- the rules (CONTRACT section 2 and 4.3) ----------------------------------------------------------------------------

def top_of(nets, n=TOP_N):
    """The `n` brokers with the largest score above 0, largest first; equal scores by broker code (Terminal flow.ts
    topOf). nets: [(code, score)]."""
    return sorted(((c, v) for c, v in nets if v is not None and v > 0), key=lambda x: (-x[1], x[0]))[:n]


def top3(nets, total_buy):
    """(score, buyers, sellers) of one window (Terminal FL24): per broker its net over both client types; the score is
    (sum of the top buyers' nets + sum of the top sellers' nets) / total buy x 100."""
    buyers = top_of(nets)
    sellers = [(c, -v) for c, v in top_of([(c, -v) for c, v in nets if v is not None])]
    score = ratio(sum(v for _, v in buyers) + sum(v for _, v in sellers), total_buy)
    return score, [c for c, _ in buyers], [c for c, _ in sellers]


def concentration(nets):
    """(k, cr3): brokers with a positive net and the top 3's share of their net (0-1), None without any."""
    pos = sorted((v for _, v in nets if v is not None and v > 0), reverse=True)
    if not pos:
        return 0, None
    return len(pos), num(sum(pos[:TOP_N]) / sum(pos), 6)


def inst_retail(nets, classes, total_buy):
    """(Institutional-heavy net - Retail-heavy net) / total buy x 100 (Terminal FL34)."""
    inst = sum(v for c, v in nets if v is not None and classes.get(c) == INST)
    ret = sum(v for c, v in nets if v is not None and classes.get(c) == RETAIL)
    return ratio(inst - ret, total_buy)


def inst_top(nets, classes):
    """(code, share %): the Institutional-heavy broker with the largest positive net and its share of the positive net of
    the Institutional-heavy brokers; (None, None) when none bought on net."""
    pos = top_of([(c, v) for c, v in nets if classes.get(c) == INST], n=10 ** 6)
    if not pos:
        return None, None
    return pos[0][0], num(pos[0][1] / sum(v for _, v in pos) * 100, 4)


def of_investor(nets, classes, totals):
    """INVESTOR_COLUMNS of one stock for one client investor type: `nets` {window: [(code, net)]} of that type's trades,
    `totals` {window: the stock's whole buy}. The rules are those of every investor (top3, concentration, inst_retail,
    inst_top); the divisor stays the stock's whole buy, so a score reads as a share of the stock's trading whatever the
    group. A window in which no broker traded on net for the type has no score (null, never 0: nobody balanced anything).
    The broker-pnl-worker computes a broker group the same way (leaderboard.ts groupFigures)."""
    out = {}
    for n in TOP3_WINDOWS:
        own = [(c, v) for c, v in nets[n] if v]
        out[f'top3_score_{n}d'], out[f'top3_buyers_{n}d'], out[f'top3_sellers_{n}d'] = (
            top3(own, totals[n]) if own else (None, None, None))
    for n in CONC_WINDOWS:
        out[f'k_{CONC_NAMES[n]}'], out[f'cr3_{CONC_NAMES[n]}'] = concentration(nets[n]) if totals[n] is not None else (None, None)
    for n in IR_WINDOWS:
        legs = [(c, v) for c, v in nets[n] if v and classes.get(c) in (INST, RETAIL)]
        out[f'inst_retail_{n}d'] = inst_retail(legs, classes, totals[n]) if legs else None
        out[f'inst_top_broker_{n}d'], out[f'inst_top_share_{n}d'] = inst_top(legs, classes)
    return out


def zscore(series, window=Z_WINDOW, base=Z_BASE, minimum=Z_MIN):
    """(z, percentile, comparators) of the newest `window`-session sum of `series` (oldest first; None = the stock had no
    row) against the non-null sums of the previous `base` dates (a sum with any None is skipped); (None, None, n) with
    fewer than `minimum` comparators or no sum now. z uses the sample SD (None when it is 0); the percentile is the share
    of comparators strictly below now x 100 (calculation-spec, CONTRACT 4.3)."""
    sums = []
    for j in range(len(series)):
        part = series[max(0, j - window + 1):j + 1]
        sums.append(sum(part) if len(part) == window and all(v is not None for v in part) else None)
    if not sums or sums[-1] is None:
        return None, None, 0
    now = sums[-1]
    past = [s for s in sums[max(0, len(sums) - 1 - base):-1] if s is not None]
    if len(past) < minimum:
        return None, None, len(past)
    mean = sum(past) / len(past)
    sd = math.sqrt(sum((s - mean) ** 2 for s in past) / (len(past) - 1))
    z = num((now - mean) / sd, 4) if sd > 0 else None
    return z, num(100.0 * sum(1 for s in past if s < now) / len(past), 2), len(past)


# ---- the daily figures -----------------------------------------------------------------------------------------------

def window_figures(rows, classes):
    """{ticker: figures} from WINDOW_SQL rows (ticker, broker, n1, n5, n10, n20, b1, b5, b10, b20, fb1, fs1, fb5, fs5,
    fb10, fs10, fb20, fs20). A window without any row of the stock gives None figures; `F` and `D` hold INVESTOR_COLUMNS
    of the foreign and the domestic clients' trades (a broker's domestic net is its net less its foreign net)."""
    per = {}
    for t, b, *v in rows:
        per.setdefault(t, []).append((b, v))
    out = {}
    for t, brokers in per.items():
        f = {}
        net = {n: [(b, v[k]) for b, v in brokers] for k, n in enumerate(WINDOWS)}
        buy = {n: [v[4 + k] for _, v in brokers] for k, n in enumerate(WINDOWS)}
        has = {n: any(x is not None for x in buy[n]) for n in WINDOWS}
        total = {n: sum(x for x in buy[n] if x is not None) if has[n] else None for n in WINDOWS}
        total_net = {n: sum(x for _, x in net[n] if x is not None) if has[n] else None for n in WINDOWS}
        foreign = {}
        for k, n in enumerate(WINDOWS):
            fb = sum(v[8 + 2 * k] or 0 for _, v in brokers) if has[n] else None
            fs = sum(v[9 + 2 * k] or 0 for _, v in brokers) if has[n] else None
            foreign[n] = (fb, fs)
        for n, name in FLOW_WINDOWS:
            fb, fs = foreign[n]
            f[f'value_{name}'] = num(total[n], 0)
            f[f'fnet_{name}'] = num(fb - fs, 0) if has[n] else None
        f['value_10d'] = num(total[10], 0)                 # p5 at 10D: Net / value over the same 10 broker dates
        f['fnv_5d'] = ratio(f['fnet_5d'], f['value_5d'])
        f['fnv_1m'] = ratio(f['fnet_1m'], f['value_1m'])
        for n, name in GROSS_WINDOWS:
            fb, fs = foreign[n]
            sell = total[n] - total_net[n] if has[n] else None
            f[f'fbuy_{name}'], f[f'fsell_{name}'] = num(fb, 0), num(fs, 0)
            f[f'dbuy_{name}'] = num(total[n] - fb, 0) if has[n] else None
            f[f'dsell_{name}'] = num(sell - fs, 0) if has[n] else None
        for n in TOP3_WINDOWS:
            score, buyers, sellers = top3(net[n], total[n]) if has[n] else (None, None, None)
            f[f'top3_score_{n}d'], f[f'top3_buyers_{n}d'], f[f'top3_sellers_{n}d'] = score, buyers, sellers
        f['conc'] = {n: concentration(net[n]) if has[n] else (None, None) for n in CONC_WINDOWS}
        for n in IR_WINDOWS:
            f[f'inst_retail_{n}d'] = inst_retail(net[n], classes, total[n]) if has[n] else None
            f[f'inst_top_broker_{n}d'], f[f'inst_top_share_{n}d'] = inst_top(net[n], classes) if has[n] else (None, None)
        own = {n: [(b, (v[8 + 2 * k] or 0) - (v[9 + 2 * k] or 0)) for b, v in brokers] for k, n in enumerate(WINDOWS)}
        rest = {n: [(b, (a or 0) - x) for (b, a), (_, x) in zip(net[n], own[n])] for n in WINDOWS}
        f['F'], f['D'] = of_investor(own, classes, total), of_investor(rest, classes, total)
        out[t] = f
    return out


def z_figures(doc, broker_date):
    """({ticker: (foreign z, foreign percentile, domestic percentile, comparators)}, through, note) from overview-stocks
    (fnet per stock on fnet_dates, Feature 06 Regular foreign_net_1d, null without a row), cut at broker_date. Without the
    file, or when it does not reach broker_date, every value is None and the note says why."""
    dates = (doc or {}).get('fnet_dates') or []
    if broker_date not in dates:
        last = dates[-1] if dates else None
        return {}, last, (f'overview-stocks holds the foreign net to {last}, not to the broker date {broker_date}: no '
                          'z-score or percentile until it does.')
    end = dates.index(broker_date) + 1
    out = {}
    for t, series in zip(doc.get('ticker') or [], doc.get('fnet') or []):
        s = list(series[:end])
        z, p, n = zscore(s)
        _, dp, _ = zscore([None if v is None else -v for v in s])
        out[t] = (z, p, dp, n)
    return out, broker_date, None


def stock_list(stocks, figures, f01, nonreg=()):
    """stocks.t (CONTRACT section 2; C1207-A04): every common stock of the universe that has a figure in this family's
    files: a Regular row in the newest DAY_SESSIONS broker dates (figures), a Feature 01 row at the broker date, or a
    non-regular row in the NONREG_SESSIONS dates (nonreg: the tickers of leaderboard-nonreg's rows). So every row of
    leaderboard-nonreg and leaderboard-nonreg-recent has its stock here, and the page's per-stock panels find it."""
    with_rows = set(figures) | set(f01) | set(nonreg)
    return sorted(t for t in stocks if t in with_rows)


def lists_among(lists, tickers):
    """index.lists with the members among stocks.t only (CONTRACT section 2; C1207-A03): a list member without any
    figure in the files is left out, so a Universe pick counts the stocks the page shows."""
    if not lists:
        return lists
    have = set(tickers)
    return {**lists, 'lists': [{**l, 'tickers': [t for t in l['tickers'] if t in have]} for l in lists['lists']]}


def day_doc(broker_date, price_date, rnd, sessions, stocks, f01, sizes, figures, zs, z_through, z_note, profile, lists,
            industry=None, nonreg=()):
    """leaderboard-day (CONTRACT section 2). stocks: the universe (every common stock); industry: {ticker: industry or
    None}; nonreg: the tickers of leaderboard-nonreg's rows."""
    industry = industry or {}
    tickers = stock_list(stocks, figures, f01, nonreg)
    windows = {str(n): {'from': sessions[-n], 'to': sessions[-1], 'sessions': n} for n in WINDOWS if len(sessions) >= n}
    col = {c: [] for c in DAY_COLUMNS}
    conc = {str(n): {'k': [], 'cr3': []} for n in CONC_WINDOWS}
    for t in tickers:
        f, d, z = figures.get(t, {}), f01.get(t), zs.get(t, (None, None, None, None))
        k1, c1 = f.get('conc', {}).get(1, (None, None))
        row = {'t': t, 'industry': industry.get(t), 'close': num(d[0], 2) if d else None, 'r1d': num(d[1], 4) if d else None,
               'r5d': num(d[2], 4) if d else None, 'r1m': num(d[3], 4) if d else None, 'size': num(sizes.get(t), 0),
               'foreign_z5': z[0], 'foreign_pctl5': z[1], 'domestic_pctl5': z[2], 'z5_n': z[3],
               'buyers_1d': k1, 'cr3_1d': c1}
        for c in DAY_COLUMNS:
            col[c].append(row[c] if c in row else f.get(c))
        for n in CONC_WINDOWS:
            k, c = f.get('conc', {}).get(n, (None, None))
            conc[str(n)]['k'].append(k)
            conc[str(n)]['cr3'].append(c)
    notes = []
    if price_date and price_date > broker_date:
        notes.append(f'Broker data to {broker_date}, prices to {price_date}: every figure of this file, the close and the '
                     f'returns included, is as of {broker_date}.')
    if z_note:
        notes.append(z_note)
    return {
        'schema': SCHEMA, 'broker_date': broker_date, 'price_date': price_date, 'round': rnd, 'history': NONREG_SESSIONS,
        'sessions': sessions[-DAY_SESSIONS:],
        'windows': windows, 'stocks': col, 'concentration': conc,
        'universe': sorted(stocks),
        'brokers': {'code': [r[0] for r in profile], 'name': [r[1] for r in profile],
                    'type': [None if r[2] is None else r[2].lower() for r in profile],
                    'cls': [CLASSES.get(r[3]) for r in profile]},
        'index': lists_among(lists, tickers),
        'z': {'rule': 'calculation-spec: the 5-session net against the non-null 5-session nets of the previous 252 broker '
                      'dates, at least 60; sample SD; percentile = share strictly below x 100',
              'window': Z_WINDOW, 'base': Z_BASE, 'comparators_min': Z_MIN, 'source': 'overview-stocks fnet',
              'through': z_through},
        'notes': notes, 'means': MEANS['day'],
    }


def investor_doc(broker_date, tickers, figures):
    """leaderboard-investor (CONTRACT section 2.1): INVESTOR_COLUMNS of each client investor type, in the order of
    leaderboard-day's stocks.t (`tickers`)."""
    return {'schema': SCHEMA, 'broker_date': broker_date, 't': list(tickers),
            **{i: {c: [figures.get(t, {}).get(i, {}).get(c) for t in tickers] for c in INVESTOR_COLUMNS} for i in ('F', 'D')},
            'means': MEANS['investor']}


def with_z(doc, zs, z_through, z_note, price_date):
    """A previous leaderboard-day with the z-score figures of now and the price date of now (the light rebuild)."""
    out = json.loads(json.dumps(doc))
    s = out['stocks']
    for k, t in enumerate(s['t']):
        z = zs.get(t, (None, None, None, None))
        s['foreign_z5'][k], s['foreign_pctl5'][k], s['domestic_pctl5'][k], s['z5_n'][k] = z
    out['z']['through'] = z_through
    out['price_date'] = price_date
    notes = []
    if price_date and price_date > out['broker_date']:
        notes.append(f'Broker data to {out["broker_date"]}, prices to {price_date}: every figure of this file, the close and '
                     f'the returns included, is as of {out["broker_date"]}.')
    if z_note:
        notes.append(z_note)
    out['notes'] = notes
    return out


# ---- the non-regular rows --------------------------------------------------------------------------------------------

def nonreg_raw(rows):
    """The broker part of each stock-day-board (RAW_COLUMNS) from NONREG_SQL rows (date, ticker, broker, investor type,
    board, bv, sv, bl, sl, bf, sf); a stock-day-board without any value is left out."""
    per = {}
    for d, t, b, inv, board, bv, sv, bl, sl, bf, sf in rows:
        if board not in BOARDS:
            continue
        per.setdefault((d, t, BOARDS[board]), []).append((b, 'F' if inv == 'Foreign' else 'D', bv or 0, sv or 0, bl or 0,
                                                         bf, sf))
    out = []
    for (d, t, board), rs in per.items():
        value, sell = sum(r[2] for r in rs), sum(r[3] for r in rs)
        if not value and not sell:
            continue
        tx = lambda k: None if any(r[k] is None for r in rs) else int(sum(r[k] for r in rs))   # noqa: E731
        side = lambda k: [[b, inv, num(v, 0)] for b, inv, v in sorted(((r[0], r[1], r[k]) for r in rs if r[k] > 0),
                                                                          key=lambda x: (-x[2], x[0], x[1]))]   # noqa: E731
        out.append([d, t, board, num(value, 0), num(sum(r[4] for r in rs), 4),
                    num(sum(r[2] for r in rs if r[1] == 'F'), 0), num(sum(r[3] for r in rs if r[1] == 'F'), 0),
                    tx(5), tx(6), side(2), side(3)])
    return out


def basis_by_ticker(basis):
    """{ticker: ([(ex, factor) of status terms with a factor other than 1], [ex of status pending or unresolved])} from the
    run's decisions [ticker, ex, type, factor, status, decided]."""
    out = {}
    for t, ex, _typ, f, status, _decided in basis or ():
        terms, open_ = out.setdefault(t, ([], []))
        if status == 'terms' and f is not None and float(f) != 1.0:
            terms.append((ex, float(f)))
        elif status in ('pending', 'unresolved'):
            open_.append(ex)
    return out


def priced(raw, closes, basis):
    """NONREG_COLUMNS rows from RAW_COLUMNS rows: the board's average price on the published prices' basis (lots x the
    product of the terms factors whose ex date is after the day, as Broker P&L's factorAt), that day's close and the
    premium (None without a close or with a pending or unresolved action after the day)."""
    out = []
    for d, t, board, value, lots, fbuy, fsell, txb, txs, buyers, sellers in raw:
        terms, open_ = basis.get(t, ((), ()))
        factor = 1.0
        for ex, f in terms:
            if ex > d:
                factor *= f
        # C1207-B02: the premium is computed from the price and the close as published (PRICE_DIGITS), so the two columns
        # give it back; a close on the published prices' basis has decimals after a corporate action (BNBR 34.8936)
        price = num(value / (lots * factor * 100), PRICE_DIGITS) if value and lots else None
        close = num(closes.get((t, d)), PRICE_DIGITS)
        prem = None
        if price is not None and close and not any(ex > d for ex in open_):
            prem = num((price / close - 1) * 100, 4)
        single = None if txb is None or txs is None else (txb == 1 and txs == 1)
        out.append([d, t, board, value, lots, price, close, prem, fbuy, fsell, txb, txs, single, buyers, sellers])
    out.sort(key=lambda r: (r[0], r[2], r[1]))
    out.sort(key=lambda r: r[0], reverse=True)
    return out


def nonreg_doc(broker_date, sessions, rows, notes):
    return {'schema': SCHEMA, 'broker_date': broker_date, 'sessions': sessions, 'columns': list(NONREG_COLUMNS),
            'rows': rows, 'notes': notes, 'means': MEANS['nonreg']}


def market_series(sessions, market_rows):
    """{nego, cash}: the MARKET entity's value per board and session of `sessions` (MARKET_NONREG_SQL rows (date, board,
    value)); a session without a row had no trade on that board (0)."""
    at = {d: i for i, d in enumerate(sessions)}
    market = {b: [0] * len(sessions) for b in BOARDS.values()}
    for d, board, value in market_rows or ():
        i = at.get(d)
        if i is not None and board in BOARDS and value:
            market[BOARDS[board]][i] += value
    return {b: [num(v, 0) for v in vs] for b, vs in market.items()}


def recent_doc(broker_date, sessions, rows, notes, market_rows=()):
    """leaderboard-nonreg-recent from leaderboard-nonreg's rows (CONTRACT section 3.1): the rows of the newest
    NONREG_RECENT_SESSIONS dates; `market` {nego, cash}: the whole market's value per session over every date of
    `sessions` (market_series: the MARKET entity, the securities of overview-series series.flow, whose Regular turnover
    is b1's denominator; C1207-B04); `daily` {nego, cash}: {ticker: [[session index, value], ...]} for every stock with a
    value (sparse: a stock trades off the Regular board on few days). Sums of whole rupiah: exact, so every stock's figure
    equals the one the rows give."""
    recent = sessions[-NONREG_RECENT_SESSIONS:]
    first = recent[0] if recent else None
    at = {d: i for i, d in enumerate(sessions)}
    daily = {b: {} for b in BOARDS.values()}
    for r in rows:
        i = at.get(r[0])
        if i is None or not r[3]:
            continue
        per = daily[r[2]].setdefault(r[1], {})
        per[i] = per.get(i, 0) + r[3]
    return {'schema': SCHEMA, 'broker_date': broker_date, 'sessions': sessions, 'from': first,
            'columns': list(NONREG_COLUMNS), 'rows': [r for r in rows if first is not None and r[0] >= first],
            'market': market_series(sessions, market_rows),
            'daily': {b: {t: [[i, num(v, 0)] for i, v in sorted(per.items())] for t, per in sorted(m.items())}
                      for b, m in daily.items()},
            'notes': notes, 'means': MEANS['recent']}


def chunks(items, n):
    return [items[k:k + n] for k in range(0, len(items), n)]


def plan_name(explained):
    """The index names (or the scan types without one) of an EXPLAIN (FORMAT JSON) answer, in plan order."""
    doc = explained if not isinstance(explained, str) else json.loads(explained)
    out = []

    def walk(node):
        if isinstance(node, dict):
            if 'Index Name' in node or str(node.get('Node Type', '')).endswith('Scan') and 'Relation Name' in node:
                name = node.get('Index Name') or f"{node['Node Type']} on {node['Relation Name']}"
                if name not in out:
                    out.append(name)
            for v in node.values():
                walk(v)
        elif isinstance(node, list):
            for v in node:
                walk(v)
    walk(doc)
    return out


def nonreg_rows(run, stream, sessions):
    """(raw rows of every date of `sessions`, the plan): every date read again (no carry), NONREG_CHUNK dates per
    statement with a valid NONREG_INDEX, NONREG_CHUNK_SLOW without it; the plan is {index: valid or None, scans: the
    first statement's index names}."""
    valid = (run(NONREG_INDEX_SQL, None) or [(None,)])[0][0]
    size = NONREG_CHUNK if valid else NONREG_CHUNK_SLOW
    parts = chunks(list(sessions), size)
    plan = {'index': valid, 'chunk': size, 'statements': len(parts), 'scans': []}
    if parts:
        try:
            plan['scans'] = plan_name(run(NONREG_PLAN_SQL, (parts[0],))[0][0])
        except Exception:  # noqa: BLE001 - the plan is a log line, never a reason to fail the publication
            plan['scans'] = ['unknown']
    raw = []
    for part in parts:
        raw += nonreg_raw(stream(NONREG_SQL, (part,)))
    return raw, plan


def closes_of(stream, raw):
    """{(ticker, date): close} of the rows' stock-days (CLOSES_SQL, one probe each)."""
    keys = sorted({(r[1], r[0]) for r in raw})
    out = {}
    for part in chunks(keys, 5000):
        for t, d, c in stream(CLOSES_SQL, ([k[0] for k in part], [k[1] for k in part])):
            out[(t, d)] = c
    return out


# ---- the stamp and the files -------------------------------------------------------------------------------------------

def lists_block(run):
    """{as_of, lists: [{code, name, tickers}]}: each enabled INDEX list with its members among the common stocks; None
    without the stock-lists tables."""
    if not run(LISTS_PROBE_SQL, None)[0][0]:
        return None
    rows = [{'code': code, 'name': name, 'as_of': as_of, 'tickers': list(tickers or [])}
            for code, name, as_of, tickers in run(LISTS_SQL, None)]
    return {'as_of': max((r['as_of'] for r in rows if r['as_of']), default=None),
            'lists': [{k: r[k] for k in ('code', 'name', 'tickers')} for r in rows]}


def market_rows_of(conn, sessions, broker_date):
    """MARKET_NONREG_SQL rows over the nonreg window (the market's Nego and Tunai value per date)."""
    nonreg = sessions[-NONREG_SESSIONS:]
    first = nonreg[0] if nonreg else broker_date
    return [tuple(r) for r in conn.execute(MARKET_NONREG_SQL, (first, broker_date)).fetchall()]


def main_stamp(conn, broker_date, sessions, basis, market_rows=None):
    """The main part (CONTRACT section 1): what the files read from PostgreSQL (the market's non-regular rows included:
    the _INDEX tables are refreshed after Feature 05 in a broker round, so their arrival moves the stamp on its own)."""
    row = conn.execute(STAMP_SQL, (broker_date,)).fetchone()
    first = sessions[-NONREG_SESSIONS] if len(sessions) >= NONREG_SESSIONS else (sessions[0] if sessions else broker_date)
    prices = conn.execute(PRICE_STAMP_SQL, (first, broker_date)).fetchone()
    if market_rows is None:
        market_rows = market_rows_of(conn, sessions, broker_date)
    return [broker_date, digest(sessions), *[None if v is None else str(v) for v in row],
            digest([None if v is None else str(v) for v in prices]), digest([list(r) for r in basis or ()]),
            digest([list(r) for r in market_rows]), restart.RULE, CODE]


def of_stocks(basis, stocks):
    """The basis decisions of the common stocks (the run's decisions cover warrants and rights too), in their order."""
    names = set(stocks)
    return [list(r) for r in basis or () if r[0] in names]


def stamp(conn, basis=(), page_entry=None, page_read=None):
    """The stamp: the main part, then the sha256 of overview-stocks and the newest price date. A run whose stamp equals
    state.json `leaderboard_stamp` carries the index forward."""
    broker_date = conn.execute(BROKER_DATE_SQL).fetchone()[0]
    if broker_date is None:
        return [None, CODE]
    sessions = [r[0] for r in conn.execute(SESSIONS_SQL, (NONREG_SESSIONS,)).fetchall()]
    basis = of_stocks(basis, [r[0] for r in conn.execute(STOCKS_SQL).fetchall()])
    entry = page_entry(*OVERVIEW_STOCKS) if page_entry else None
    return main_stamp(conn, broker_date, sessions, basis) + [
        (entry or {}).get('sha256'), conn.execute(PRICE_DATE_SQL).fetchone()[0]]


_LAST = {}       # this run's counts (log_fields; one publisher run at a time)


def files(conn, names, lists, stream=None, carry=None, previous=None, present=None, read=None, basis=(), page_entry=None,
          page_read=None):
    """(files [(name, document, rows, as_of)], kept names, carry). A carry whose `main` equals this run's main stamp, with
    every previous file in the bucket, writes leaderboard-day again from the previous one with the z-score and price date
    of now and keeps the other files (the light rebuild); otherwise (the main part moved, the manual mode's carry None,
    the first run) leaderboard-day is computed and leaderboard-nonreg reads every one of its dates again (nonreg_rows: no
    carry of rows). names, lists: unused (the stocks and the index lists are read here)."""
    stream = stream or (lambda sql, params: conn.execute(sql, params).fetchall())
    run = lambda sql, params: conn.execute(sql, params).fetchall()   # noqa: E731
    previous, present = previous or {}, present or set()
    _LAST.clear()
    broker_date = conn.execute(BROKER_DATE_SQL).fetchone()[0]
    if broker_date is None:
        return [], [], {'code': CODE}
    sessions = [r[0] for r in conn.execute(SESSIONS_SQL, (NONREG_SESSIONS,)).fetchall()]
    stock_rows = run(STOCKS_SQL, None)
    stocks = [r[0] for r in stock_rows]
    industry = {r[0]: None if r[1] in (None, UNDEFINED) else r[1] for r in stock_rows}
    basis = of_stocks(basis, stocks)
    market_rows = market_rows_of(conn, sessions, broker_date)
    main = main_stamp(conn, broker_date, sessions, basis, market_rows)
    price_date = conn.execute(PRICE_DATE_SQL).fetchone()[0]
    stocks_doc = None
    if page_read and page_entry and page_entry(*OVERVIEW_STOCKS):
        try:
            stocks_doc = page_read(*OVERVIEW_STOCKS)
        except Exception:  # noqa: BLE001 - unreadable: no z-score rather than no publication
            stocks_doc = None
    zs, z_through, z_note = z_figures(stocks_doc, broker_date)
    if stocks_doc is None:
        z_note = 'overview-stocks is not published: no z-score or percentile until it is.'
    there = lambda n: n in previous and previous[n]['key'][len('v1/'):] in present and read is not None   # noqa: E731
    if isinstance(carry, dict) and carry.get('main') == main and all(there(n) for n in (DAY, INVESTOR, NONREG, RECENT)):
        try:
            prev_day = read(DAY)
        except Exception:  # noqa: BLE001 - unreadable: build it again
            prev_day = None
        if isinstance(prev_day, dict) and prev_day.get('schema') == SCHEMA and prev_day.get('broker_date') == broker_date:
            doc = with_z(prev_day, zs, z_through, z_note, price_date)
            _LAST['light'] = True
            return [(DAY, doc, len(doc['stocks']['t']), broker_date)], [INVESTOR, NONREG, RECENT], {'code': CODE, 'main': main}
    # leaderboard-nonreg first: every date read again (EXEC-LEADERBOARD option B: through NONREG_INDEX, no carry); its
    # stocks enter leaderboard-day's list (stock_list, C1207-A04)
    nonreg_sessions = sessions[-NONREG_SESSIONS:]
    raw, plan = nonreg_rows(run, stream, nonreg_sessions)
    rows = priced(raw, closes_of(stream, raw), basis_by_ticker(basis))
    # leaderboard-day
    day_sessions = sessions[-DAY_SESSIONS:]
    profile = run(PROFILE_SQL, None)
    classes = {r[0]: r[3] for r in profile}
    params = {f'd{n}': day_sessions[-n] if len(day_sessions) >= n else day_sessions[0] for n in WINDOWS}
    figures = window_figures(stream(WINDOW_SQL, params), classes)
    # UD670: the stocks back after a long suspension have no 5D and no 1M yet
    back = restart.read(run, broker_date)
    f01 = {r[0]: r[1:] for r in (back.row(broker_date, r, DAY_NEEDS) for r in stream(DAY_SQL, (broker_date,)))}
    sizes = {t: v for t, v in stream(SIZE_SQL, (broker_date,))}
    day = day_doc(broker_date, price_date, main[2], day_sessions, stocks, f01, sizes, figures, zs, z_through, z_note,
                  profile, lists_block(run), industry, nonreg={r[1] for r in rows})
    notes = []
    if len(nonreg_sessions) < NONREG_SESSIONS:
        notes.append(f'{len(nonreg_sessions)} broker dates in the window, fewer than {NONREG_SESSIONS}.')
    pending = sorted({t for t, ex, _typ, _f, st, _d in basis if st in ('pending', 'unresolved')})
    if pending:
        notes.append(f'{len(pending)} stock(s) with a corporate action whose broker basis is pending or unresolved: their '
                     'premiums before its ex date are null.')
    nonreg = nonreg_doc(broker_date, nonreg_sessions, rows, notes)
    recent = recent_doc(broker_date, nonreg_sessions, rows, notes, market_rows)   # the same rows: no second read
    _LAST.update(dates_read=len(nonreg_sessions), nonreg_rows=len(rows), stocks=len(day['stocks']['t']), plan=plan)
    investor = investor_doc(broker_date, day['stocks']['t'], figures)                       # the same rows: no second read
    return ([(DAY, day, len(day['stocks']['t']), broker_date), (INVESTOR, investor, len(investor['t']), broker_date), (NONREG, nonreg, len(rows), broker_date),
             (RECENT, recent, len(recent['rows']), broker_date)], [],
            {'code': CODE, 'main': main})


def log_fields(files_):
    """What the publisher's log line of this family adds: light (leaderboard-day rewritten from the previous file), the
    nonreg dates read and the plan of their read (NONREG_INDEX valid or not, the chunk, the statements, the index the
    planner chose), the rows per file."""
    return {'light': bool(_LAST.get('light')), 'nonreg_dates_read': _LAST.get('dates_read', 0),
            'nonreg_plan': _LAST.get('plan'), 'rows': {name: rows for name, _, rows, _ in files_}}
