"""EXEC-BROKER-PNL P2/P3 (the user's go 2026-12-05: "setuju UD126, go P0 sampai P6"): the Broker P&L page's files.

The page (EDGE tab `broker_pnl`) reads gzip JSON files of the family `broker_pnl/`, content-keyed and indexed in state.json
`broker_pnl` as the other pages' ({name: {key, sha256, bytes, rows, as_of}}); terminal-api presigns them only for the EDGE
gateway key. The build contract is verification/broker_pnl/CONTRACT.md section 3; BROKER_PNL_FORMULAS.md explains every
figure.

  broker_pnl-meta                the broker date (as_of), the five preset periods {key, from, sessions,
                                 sides, holding, stocks}, the sessions (the broker dates from SESSIONS_FROM to as_of),
                                 every common stock {t, name, sector, industry}, the broker codes, the broker basis
                                 decisions the walk applied (the factor with every digit: the broker-pnl-worker applies
                                 it), the index lists (`lists`: each enabled INDEX list of the Terminal's stock lists,
                                 the date its members are as of and its members among those stocks; the page's
                                 Universe filter, the user 2026-12-06), and notes (plain sentences)
  broker_pnl-stocks-<period>     per stock and default filter (investor all/D/F x show all/uw/pf): the figures of
                                 Feature_09_Broker_Stock, columnar (`columns` + `rows`)
  broker_pnl-sides-<period>      per broker-side: the walk of Feature_09_Broker_Position without its daily values,
                                 columnar; loaded by the page only when a Behaviour or Broker filter needs sides
  broker_pnl-returns             UD129 (the user 2026-12-06): every common stock's price return over RETURNS (1W, 1M, 3M,
                                 YTD), ending at the newest price date (prices_through), not at the broker date; with
                                 the horizons, the newest price date and the note that names it (the meta states no
                                 price date: its stamp ignores the prices after the broker date)
  (<period>: 20d, 1m, 3m, 6m, ytd)

When (CONTRACT section 3): in the modes of MAINTAINED_BY, after the run measured the broker basis (P9, changed_events),
once the stamp changed. The stamp has two parts. The main part: the broker date, the newest finished broker round (a round
may rewrite older dates), the prices of the window, the stock list, the database functions, the basis decisions and this
module's code. The light part (its last element): the newest price date and a digest of every close the returns read.
When the main part changed (or in the manual mode), public.refresh_feature_09(as_of, basis) rewrites the four
Feature_09_Broker_* tables in one transaction (SECURITY DEFINER; the publisher's login holds broker_pnl_refresher and opens
a READ WRITE transaction for it, its default being read-only), and every file is read from the tables in one REPEATABLE
READ snapshot. The refresh reads every Regular broker row of the newest YTD/6M window (about a minute on dev, the P0
measurement): a large read, so the run follows AGENTS.md "Postgres memory after large updates" like the broker rounds that
trigger it. When only the light part changed (closes after the broker date: the daily case while the broker data waits),
files() builds broker_pnl-returns alone and keeps the other files (`kept`): no refresh. The carry names the main part the
kept files were built for (`main`); a carry without it, or of another main part, refreshes.

The basis (`basis`, publisher.py run_basis): every decision the run holds for the price actions from SESSIONS_FROM to the
broker date, [ticker, ex, type, factor, status, decided]; refresh_feature_09 replaces the stored decisions with it.
"""
from __future__ import annotations

import hashlib
import json
import math
import re
from pathlib import Path

SCHEMA = 1
PERIODS = ('20D', '1M', '3M', '6M', 'YTD')
SESSIONS_FROM = '2025-01-02'           # CONTRACT 1B: the beta reads from 2025-01-02; the meta sessions start there
BASIS_SINCE = SESSIONS_FROM            # the oldest ex date whose basis decision the walk may need
REFRESH_TIMEOUT = '900s'               # the refresh takes about a minute on dev; the login's own limit is 120 s
# UD129 (the user 2026-12-06: "Price 1W, 1M, 3M, YTD", "sampai harga terbaru"): the Stocks table's price returns, their one
# definition (the page reads its columns, their labels and their count from broker_pnl-returns): (key, market sessions back
# from the newest price date); YTD (None) starts at the last close of the year before
RETURNS = (('1W', 5), ('1M', 21), ('3M', 63), ('YTD', None))
RETURNS_NAME = 'broker_pnl-returns'
NAME = re.compile(r'broker_pnl-(?:meta|returns|stocks-(?:20d|1m|3m|6m|ytd)|sides-(?:20d|1m|3m|6m|ytd))')
MAINTAINED_BY = ('daily', 'backfill', 'broker_pnl')   # the modes that rebuild the files when their stamp changed
USES_BASIS = True                      # publisher.publish_page passes the run's basis decisions (run_basis)
OTHER, UNDEFINED = 'Other', 'Undefined'   # a stock without a sector shows as Other (the Overview's and Sector's rule)
UNAVAILABLE = 'refresh_feature_09 or the Feature_09_Broker_* tables not created (migration 20261206_001 not applied yet)'

F05 = 'public."Feature_05_Foreign_Domestic_Broker_Detail"'
PRICE = 'public."Price_Stock_Indonesia_IDX"'
POSITION = 'public."Feature_09_Broker_Position"'
STOCK = 'public."Feature_09_Broker_Stock"'
SERIES = 'public."Feature_09_Broker_Series"'
BASIS = 'public."Feature_09_Broker_Basis"'
UNIVERSE = 'public."IDX_Stock_Universe"'
FUNCTIONS = ('feature_09_universe', 'feature_09_sessions', 'feature_09_walk_step', 'feature_09_positions', 'feature_09_stock_days',
             'feature_09_stock_figures', 'feature_09_aggregate', 'refresh_feature_09')

PROBE_SQL = ("SELECT to_regprocedure('public.refresh_feature_09(date, jsonb)') IS NOT NULL "
             "AND to_regclass('public.\"Feature_09_Broker_Stock\"') IS NOT NULL")
BROKER_DATE_SQL = f'SELECT max(trade_date)::text FROM {F05}'
# ERRORS M591: the run's basis decisions cover every ticker the publisher reads as a stock (a warrant such as CYBR-W
# included); refresh_feature_09 takes the decisions of its own universe only (UD119, common stocks), so they are kept to
# the tickers feature_09_universe() names, the one definition of that universe
UNIVERSE_SQL = 'SELECT u.ticker FROM public.feature_09_universe() AS u'
# what the publication depends on besides the basis: the newest finished broker round (a round may rewrite older dates
# without moving the newest one), the stock list, and the database functions (a new migration version)
STAMP_SQL = ("SELECT (SELECT max(finished_at)::text FROM public.\"Monitoring_Stockbit_Update\" WHERE mode = 'APPLY' "
             "AND status = 'SUCCESS'), "
             f'(SELECT md5(coalesce(string_agg(s."Ticker" || \':\' || s."Company Name" || \':\' || s."Sector" || \':\' || '
             f's."Industry", \',\' ORDER BY s."Ticker"), \'\')) FROM {UNIVERSE} AS s '
             'WHERE s."Ticker" IN (SELECT u.ticker FROM public.feature_09_universe() AS u)), '
             "(SELECT md5(string_agg(p.proname || ':' || md5(p.prosrc), ',' ORDER BY p.proname)) FROM pg_proc AS p "
             "JOIN pg_namespace AS n ON n.oid = p.pronamespace WHERE n.nspname = 'public' AND p.proname = ANY(%s))")
# the closes the presets read: every common stock's final closes of the 400 days before the broker date (a price history
# pulled again after a corporate action changes them without a new date, UPDATE_TABLE.md part C)
PRICE_STAMP_SQL = (f"SELECT count(*), sum(p.close)::text, max(p.ingestion_time)::text FROM {PRICE} AS p "
                   "WHERE p.timeframe = 'Daily' AND p.is_final AND p.date BETWEEN %s::date - 400 AND %s::date "
                   "AND p.ticker IN (SELECT u.ticker FROM public.feature_09_universe() AS u)")
# the returns (UD129): the market's newest final sessions (the first is the newest price date), its last session of the
# year before a date, and per common stock its last final close on or before each date (one probe of the partial index
# Price_Stock_Indonesia_IDX_final_idx (ticker, date DESC) per stock and date; a suspended stock's close carries over, as
# feature_09_stock_days does; a stock without a close on or before a horizon's start has no return there)
MARKET = "(SELECT e.ticker FROM public.\"Feature_Index_Entity\" AS e WHERE e.entity_kind = 'MARKET')"
MARKET_DATES_SQL = (f"SELECT p.date::text FROM {PRICE} AS p WHERE p.ticker = {MARKET} AND p.timeframe = 'Daily' AND p.is_final "
                    'ORDER BY p.date DESC LIMIT %s')
YEAR_END_SQL = (f"SELECT max(p.date)::text FROM {PRICE} AS p WHERE p.ticker = {MARKET} AND p.timeframe = 'Daily' AND p.is_final "
                "AND p.date < date_trunc('year', %s::date)::date")
CLOSES_SQL = ('SELECT u.ticker, a.k, c.date::text, c.close FROM public.feature_09_universe() AS u '
              'CROSS JOIN unnest(%s::text[], %s::date[]) AS a(k, d) '
              f"LEFT JOIN LATERAL (SELECT p.date, p.close FROM {PRICE} AS p WHERE p.ticker = u.ticker AND p.timeframe = 'Daily' "
              'AND p.is_final AND p.date <= a.d ORDER BY p.date DESC LIMIT 1) AS c ON true ORDER BY 1, 2')
REFRESH_SQL = ('SELECT r.period_key, r.period_start::text, r.sessions, r.sides, r.holding, r.stocks, r.stock_rows, '
               'r.milliseconds FROM public.refresh_feature_09(%s, %s::jsonb) AS r')
AS_OF_SQL = f'SELECT max(x.as_of)::text, min(x.calculated_at)::text FROM {STOCK} AS x'
SESSIONS_SQL = 'SELECT d::text FROM unnest(public.feature_09_sessions(%s, %s)) AS d ORDER BY 1'
STOCKS_SQL = (f'SELECT s."Ticker", s."Company Name", s."Sector", s."Industry" FROM {UNIVERSE} AS s '
              'WHERE s."Ticker" IN (SELECT u.ticker FROM public.feature_09_universe() AS u) ORDER BY 1')
BROKERS_SQL = f'SELECT DISTINCT x.broker FROM {POSITION} AS x WHERE x.as_of = %s ORDER BY 1'
# UD162 (the user 2026-12-08: the broker picker lists brokers by code and name, a broker class picks every broker of the
# class): each broker's name and class from IDX_Broker_Profile (current classification), for the brokers of `brokers`
BROKER_PROFILE_SQL = ('SELECT broker_code, broker_name, broker_classification FROM public."IDX_Broker_Profile" '
                      'ORDER BY broker_code')
BROKER_CLASSES = {'Institutional-heavy': 'inst', 'Retail-heavy': 'ret', 'Mixed': 'mixed', 'Niche': 'niche'}
# the user 2026-12-06 ("filter ... by sektor, by industry, ataupun by index"): the index lists of the stock-lists tables
# the publisher's reference file `stock_lists` reads (publisher.py STOCK_LISTS_SQL), the INDEX kind only, each with its
# members among the page's stocks; on a database without those tables the meta says none (`lists`: null)
LISTS_PROBE_SQL = ("SELECT to_regclass('public.\"Stock_List\"') IS NOT NULL "
                   "AND to_regclass('public.\"Stock_List_Member\"') IS NOT NULL")
LISTS_SQL = ('SELECT l.code, l.name, l.last_seen_at::date::text, '
             'coalesce(array_agg(m."Ticker" ORDER BY m."Ticker") FILTER (WHERE m."Ticker" IS NOT NULL), \'{}\'::text[]) '
             'FROM public."Stock_List" AS l LEFT JOIN public."Stock_List_Member" AS m ON m.list_key = l.list_key '
             'AND m."Ticker" IN (SELECT u.ticker FROM public.feature_09_universe() AS u) '
             "WHERE l.is_enabled AND l.list_kind = 'INDEX' "
             'GROUP BY l.list_key, l.code, l.name, l.last_seen_at, l.sort_order ORDER BY l.sort_order, l.list_key')
LIST_COLUMNS = ['code', 'name', 'as_of', 'tickers']
APPLIED_SQL = f'SELECT k.ticker, k.ex_date::text, k.event_type, k.factor, k.status, k.decided::text FROM {BASIS} AS k ORDER BY 1, 2, 3'
PERIODS_SQL = (f'SELECT s.period_key, s.period_start::text, max(s.sessions), count(DISTINCT p.ticker), count(*), '
               f'count(*) FILTER (WHERE p.inv_lots > 0) FROM {SERIES} AS s JOIN {POSITION} AS p ON p.as_of = s.as_of '
               'AND p.period_key = s.period_key AND p.ticker = s.ticker WHERE s.as_of = %s GROUP BY 1, 2')
# the files' columns (CONTRACT section 3, the names the page reads): (name in the file = the table's column, the SQL
# that reads it, the decimals kept: rupiah 0, prices 2 (a side's average cost 6: the page sums lots x avg_cost), ratios
# 6, lots 4 (the basis factor makes them fractional), held_cost 2 (lots x Rp per share))
STOCK_COLUMNS = (('ticker', 'x.ticker', None), ('investor_key', 'x.investor_key', None), ('show_key', 'x.show_key', None),
                 ('corr', 'x.corr', 6), ('up_share', 'x.up_share', 6), ('net_value', 'x.net_value', 0),
                 ('traded_value', 'x.traded_value', 0), ('price_change', 'x.price_change', 6),
                 ('last_close', 'x.last_close', 2), ('n_uw', 'x.n_uw', 0), ('n_pf', 'x.n_pf', 0),
                 ('uw_loss', 'x.uw_loss', 0), ('uw_cost', 'x.uw_cost', 0), ('pf_gain', 'x.pf_gain', 0),
                 ('pf_cost', 'x.pf_cost', 0), ('realized', 'x.realized', 0), ('nearest_cost', 'x.nearest_cost', 2),
                 ('loss_d', 'x.loss_d', 0), ('loss_f', 'x.loss_f', 0), ('gain_d', 'x.gain_d', 0), ('gain_f', 'x.gain_f', 0),
                 ('held_lots', 'x.held_lots', 4), ('held_cost', 'x.held_cost', 2), ('unrealized', 'x.unrealized', 0),
                 ('group_net_lots', 'x.group_net_lots', 4), ('sides', 'x.sides', 0))
SIDE_COLUMNS = (('period_start', 'x.period_start::text', None), ('ticker', 'x.ticker', None), ('broker', 'x.broker', None),
                ('investor_type', 'x.investor_type', None), ('inv_lots', 'x.inv_lots', 4), ('avg_cost', 'x.avg_cost', 6),
                ('buy_lots', 'x.buy_lots', 4), ('buy_value', 'x.buy_value', 0), ('sell_lots', 'x.sell_lots', 4),
                ('sell_value', 'x.sell_value', 0), ('realized_value', 'x.realized_value', 0), ('dip_buy', 'x.dip_buy', 0),
                ('dip_sell', 'x.dip_sell', 0), ('rally_buy', 'x.rally_buy', 0), ('rally_sell', 'x.rally_sell', 0),
                ('net_value', 'x.net_value', 0), ('last_close', 'x.last_close', 2), ('status', 'x.status', None),
                ('behaviour', 'x.behaviour', None), ('unrealized_value', 'x.unrealized_value', 0))
# the positions of broker and investor_type in a sides row (UD165 b: the meta's period_sides)
SIDE_BROKER, SIDE_INVESTOR = [n for n, _, _ in SIDE_COLUMNS].index('broker'), [n for n, _, _ in SIDE_COLUMNS].index('investor_type')
STOCK_ROWS_SQL = (f'SELECT {", ".join(c for _, c, _ in STOCK_COLUMNS)} FROM {STOCK} AS x WHERE x.as_of = %s '
                  'AND x.period_key = %s ORDER BY x.ticker, x.investor_key, x.show_key')
SIDE_ROWS_SQL = (f'SELECT {", ".join(c for _, c, _ in SIDE_COLUMNS)} FROM {POSITION} AS x WHERE x.as_of = %s '
                 'AND x.period_key = %s ORDER BY x.ticker, x.broker, x.investor_type')
MEANS = {
    'stocks': {
        'investor_key': 'all, D (domestic clients) or F (foreign clients): the broker-sides read',
        'show_key': 'all, uw or pf: the sides realized, held_lots, held_cost, unrealized, group_net_lots, net_value, up_share '
                    'and corr read (n_uw, n_pf, uw_*, pf_*, nearest_cost, loss_*, gain_* read every side of the investor key)',
        'uw_loss': 'Rp, the underwater sides\' unrealized (<= 0); depth = uw_loss / uw_cost (Rp, inv x 100 x avg)',
        'held_cost': 'lots x Rp per share (the prototype\'s hCost, no x 100): avg cost = held_cost / held_lots',
        'net_value': 'Rp; Net / value = net_value / traded_value',
        'up_share': 'share of the period\'s sessions with the group buying on net',
        'corr': 'Pearson of the daily return with the group\'s daily net value / traded value (null under 20 such sessions)',
        'price_change': 'last_close over the last close before the period, minus 1 (null without one)',
        'sides': 'broker-sides under the investor key (any status)'},
    'sides': {
        'inv_lots': 'lots held at the end (from 0 on the period\'s first session)',
        'avg_cost': 'average cost of those lots, Rp per share',
        'realized_value': 'Rp, potential realized: min(sold, held) x (price - avg) x 100 over the sells',
        'unrealized_value': 'Rp, inv x 100 x (last close - avg)', 'status': 'uw, pf or flat',
        'behaviour': 'dipadd, dipsell, rallyadd or rallysell: the largest of dip_buy, dip_sell, rally_buy, rally_sell'},
    'returns': {
        'close': 'the stock\'s last final close on or before prices_through (Rp per share)',
        'r_<key>': 'close over the stock\'s last final close on or before the horizon\'s `from`, minus 1 (null without one: '
                   'listed later); `from` is the market session `sessions` before prices_through, for YTD the last session '
                   'of the year before'},
}
CODE = hashlib.md5(Path(__file__).read_bytes()).hexdigest()


def available(conn):
    return bool(conn.execute(PROBE_SQL).fetchone()[0])


def busy(conn):
    """A reason not to publish now, or None. The daily run starts after the loaders are done (wait_for_loaders) and the
    refresh replaces every row in one transaction, so a reader never sees half a refresh; nothing to wait for."""
    return None


def num(v, digits):
    """A rounded value (an int for 0 digits; every digit for None), or None for no value and for NaN or infinity (the
    files stay valid JSON)."""
    if v is None:
        return None
    f = float(v)
    if not math.isfinite(f):
        return None
    return f if digits is None else int(round(f)) if digits == 0 else round(f, digits)


def digest(value):
    return hashlib.md5(json.dumps(value, sort_keys=True, separators=(',', ':'), default=str).encode()).hexdigest()


def basis_json(basis):
    """The run's decisions as refresh_feature_09 takes them."""
    return json.dumps([{'ticker': t, 'ex': ex, 'type': typ, 'factor': float(f), 'status': st, 'decided': dec}
                       for t, ex, typ, f, st, dec in basis], separators=(',', ':'))


def in_universe(conn, basis):
    """The basis decisions of the tickers the walk covers (feature_09_universe, ERRORS M591), in their order."""
    if not basis:
        return []
    names = {r[0] for r in conn.execute(UNIVERSE_SQL).fetchall()}
    return [r for r in basis if r[0] in names]


def main_stamp(conn, as_of, basis):
    """The main part of the stamp (CONTRACT section 3: the broker date and the basis decisions, and what else changes the
    tables' content); `basis` already kept to the universe (in_universe)."""
    rnd, stocks, fns = conn.execute(STAMP_SQL, (list(FUNCTIONS),)).fetchone()
    prices = conn.execute(PRICE_STAMP_SQL, (as_of, as_of)).fetchone()
    return [as_of, rnd, digest([None if v is None else str(v) for v in prices]), stocks, fns,
            digest([list(r) for r in basis]), CODE]


def ratio(end, start):
    """end / start - 1 to 6 decimals, or None without both closes (or a start of 0)."""
    if end is None or start is None or not float(start):
        return None
    return num(float(end) / float(start) - 1, 6)


def returns_read(conn, as_of):
    """UD129: (the light part of the stamp [prices_through, a digest of every close read], the returns file (name, document,
    rows, as_of) or None). Per common stock its last close on or before the newest price date, and its return over each
    horizon of RETURNS: that close over its last close on or before the horizon's start. A market without sessions gives
    no file; a stock without any close to the newest price date has no row."""
    dates = [r[0] for r in conn.execute(MARKET_DATES_SQL, (max(n for _, n in RETURNS if n) + 1,)).fetchall()]
    if not dates:
        return [None, None], None
    end, horizons = dates[0], []
    for key, n in RETURNS:
        start = (dates[n] if n < len(dates) else None) if n is not None else conn.execute(YEAR_END_SQL, (end,)).fetchone()[0]
        horizons.append({'key': key, 'sessions': n, 'from': start, 'column': f'r_{key.lower()}'})
    anchors = [('', end)] + [(h['key'], h['from']) for h in horizons if h['from'] is not None]
    read = conn.execute(CLOSES_SQL, ([k for k, _ in anchors], [d for _, d in anchors])).fetchall()
    at = {}
    for t, k, _, c in read:
        at.setdefault(t, {})[k] = c
    rows = [[t, num(at[t][''], 2), *(ratio(at[t][''], at[t].get(h['key'])) for h in horizons)]
            for t in sorted(at) if at[t].get('') is not None]
    notes = []
    if as_of is not None and end > as_of:
        notes.append(f'Broker data to {as_of}, prices to {end}: the price returns ({", ".join(k for k, _ in RETURNS)}) end on '
                     f'{end}, every other figure on the broker date.')
    doc = {'schema_version': SCHEMA, 'as_of': end, 'prices_through': end, 'broker_through': as_of, 'horizons': horizons,
           'columns': ['ticker', 'close', *(h['column'] for h in horizons)], 'rows': rows, 'notes': notes,
           'means': MEANS['returns']}
    part = [end, digest([anchors, [[t, k, d, None if c is None else str(c)] for t, k, d, c in read]])]
    return part, (RETURNS_NAME, doc, len(rows), end)


def stamp(conn, basis=()):
    """The stamp of the publication: the main part (main_stamp), then, last, the light part of the returns (returns_read).
    A run whose stamp equals state.json `broker_pnl_stamp` carries the index forward; files() refreshes only when the main
    part moved."""
    as_of = conn.execute(BROKER_DATE_SQL).fetchone()[0]
    if as_of is None:
        return [None, CODE]
    return main_stamp(conn, as_of, in_universe(conn, list(basis))) + [returns_read(conn, as_of)[0]]


def refresh(conn, as_of, basis):
    """refresh_feature_09 in a READ WRITE transaction (the publisher's login defaults to read-only) with the limits it
    needs; -> its counts per period [(key, from, sessions, sides, holding, stocks, stock_rows, milliseconds)]."""
    if not hasattr(conn, 'transaction'):
        return conn.execute(REFRESH_SQL, (as_of, basis_json(basis))).fetchall()
    with conn.transaction():
        conn.execute('SET TRANSACTION READ WRITE')
        conn.execute(f"SET LOCAL statement_timeout = '{REFRESH_TIMEOUT}'")
        conn.execute("SET LOCAL lock_timeout = '60s'")
        conn.execute("SET LOCAL work_mem = '64MB'")
        return conn.execute(REFRESH_SQL, (as_of, basis_json(basis))).fetchall()


def columnar(rows, columns):
    return {'columns': [n for n, _, _ in columns],
            'rows': [[v if d is None else num(v, d) for v, (_, _, d) in zip(r, columns)] for r in rows]}


def build(run):
    """The files [(name, document, rows, as_of)] from run(sql, params) -> rows, read after a refresh; [] when the tables
    hold no date."""
    as_of, calculated = (run(AS_OF_SQL, None) or [(None, None)])[0]
    if as_of is None:
        return []
    periods = {k: {'key': k, 'from': f, 'sessions': n, 'stocks': st, 'sides': sd, 'holding': h}
               for k, f, n, st, sd, h in run(PERIODS_SQL, (as_of,))}
    applied = run(APPLIED_SQL, None)
    sessions = [r[0] for r in run(SESSIONS_SQL, (SESSIONS_FROM, as_of))]
    # the newest price date and its note are the returns file's (UD129): this file's stamp ignores the later prices
    notes = ['Every broker-side starts from 0 lots on the period\'s first session.',
             'Regular board only; lots and prices on the basis of the published prices.']
    open_basis = [r for r in applied if r[4] in ('pending', 'unresolved')]
    if open_basis:
        notes.append(f'{len(open_basis)} corporate action(s) whose broker basis is pending or unresolved: their stocks\' '
                     'lots before the ex date are not scaled.')
    brokers = [r[0] for r in run(BROKERS_SQL, (as_of,))]
    prof = {r[0]: (r[1], r[2]) for r in run(BROKER_PROFILE_SQL, None)}
    meta = {
        'schema_version': SCHEMA, 'as_of': as_of, 'calculated_at': calculated,
        'periods': [periods[k] for k in PERIODS if k in periods],
        'sessions': sessions,
        'stocks': [{'t': t, 'name': name, 'sector': OTHER if sector == UNDEFINED else sector,
                    'industry': None if industry == UNDEFINED else industry} for t, name, sector, industry in run(STOCKS_SQL, None)],
        'brokers': brokers,
        # UD162: the broker picker's names and classes, in the order of `brokers` (a broker the profile lacks: its code as
        # its name, no class)
        'broker_profile': {'name': [prof.get(b, (b, None))[0] or b for b in brokers],
                           'cls': [BROKER_CLASSES.get(prof.get(b, (b, None))[1]) for b in brokers]},
        # the factor as stored, every digit (EXEC-BROKER-PNL BP-SVC: the broker-pnl-worker multiplies the lots by it as
        # feature_09_positions does; rounded to 10 decimals a factor below 0.1 lost a digit)
        'basis': {'columns': ['t', 'ex', 'type', 'factor', 'status', 'decided'],
                  'rows': [[t, ex, typ, num(f, None), st, dec] for t, ex, typ, f, st, dec in applied]},
        'notes': notes,
        'lists': lists_block(run),
    }
    files = [('broker_pnl-meta', meta, len(meta['stocks']), as_of)]
    # UD165 b (the user 2026-12-08): per period the broker-sides that have a row in its sides file (a trade or lots held in
    # the period), so the broker picker greys a Domestic or Foreign switch without one; read from the rows the sides file
    # is written from (no other query)
    meta['period_sides'] = {}
    for k in PERIODS:
        if k not in periods:
            continue
        head = {'schema_version': SCHEMA, 'as_of': as_of, 'period': k, 'from': periods[k]['from'], 'sessions': periods[k]['sessions']}
        stocks = {**head, **columnar(run(STOCK_ROWS_SQL, (as_of, k)), STOCK_COLUMNS), 'means': MEANS['stocks']}
        side_rows = run(SIDE_ROWS_SQL, (as_of, k))
        sides = {**head, **columnar(side_rows, SIDE_COLUMNS), 'means': MEANS['sides']}
        meta['period_sides'][k] = sorted({f"{r[SIDE_BROKER]}-{'F' if r[SIDE_INVESTOR] == 'F' else 'D'}" for r in side_rows})
        files.append((f'broker_pnl-stocks-{k.lower()}', stocks, len(stocks['rows']), as_of))
        files.append((f'broker_pnl-sides-{k.lower()}', sides, len(sides['rows']), as_of))
    return files


def lists_block(run):
    """The meta's `lists`: {as_of (the newest list date), columns LIST_COLUMNS, rows} in the lists' own order, a list with
    no member among the page's stocks kept (its count is 0); None without the stock-lists tables."""
    if not run(LISTS_PROBE_SQL, None)[0][0]:
        return None
    rows = [[code, name, as_of, list(tickers or [])] for code, name, as_of, tickers in run(LISTS_SQL, None)]
    return {'as_of': max((r[2] for r in rows if r[2]), default=None), 'columns': LIST_COLUMNS, 'rows': rows}


def read_files(conn):
    """build() on one snapshot: the publisher's connection is in autocommit, so a REPEATABLE READ READ ONLY transaction
    holds the reads together; a connection without transactions (the tests' fakes) reads directly."""
    run = lambda sql, params: conn.execute(sql, params).fetchall()   # noqa: E731
    if not hasattr(conn, 'transaction'):
        return build(run)
    with conn.transaction():
        conn.execute('SET TRANSACTION ISOLATION LEVEL REPEATABLE READ, READ ONLY')
        return build(run)


_LAST = {}       # this run's refresh counts, or that it built the returns alone (log_fields; one publisher run at a time)


def files(conn, names, lists, stream=None, carry=None, previous=None, present=None, read=None, basis=()):
    """(files [(name, document, rows, as_of)], kept names, carry). The light rebuild: when the carry's `main` equals this
    run's main stamp and every file of the previous index but the returns is in the bucket (`present`), the returns file is
    built alone and the others are kept: no refresh. Otherwise (the broker date, a round, the window's prices, the basis,
    the functions or the code moved; the first run; the manual mode, whose carry is None) refresh_feature_09 for the
    broker date with the run's basis decisions, then every file from the tables, and the returns file with them. names,
    lists, stream, read: not needed."""
    as_of = conn.execute(BROKER_DATE_SQL).fetchone()[0]
    if as_of is None:
        return [], [], {'code': CODE}
    basis = in_universe(conn, list(basis))
    main = main_stamp(conn, as_of, basis)
    returns = returns_read(conn, as_of)[1]
    previous, present = previous or {}, present or set()
    held = sorted(n for n in previous if n != RETURNS_NAME)
    _LAST.clear()
    if (isinstance(carry, dict) and carry.get('main') == main and 'broker_pnl-meta' in held
            and all(previous[n]['key'][len('v1/'):] in present for n in held)):
        _LAST['light'] = True
        return [returns] if returns else [], held, {'code': CODE, 'main': main}
    counts = refresh(conn, as_of, basis)
    _LAST['counts'] = [list(c) for c in counts]
    return read_files(conn) + ([returns] if returns else []), [], {'code': CODE, 'main': main}


def log_fields(files_):
    """What the publisher's log line of this family adds: the refresh's counts and milliseconds per period, or `light`
    when only the returns were built."""
    return {'refresh': _LAST.get('counts', []), 'light': bool(_LAST.get('light')),
            'rows': {name: rows for name, _, rows, _ in files_}}
