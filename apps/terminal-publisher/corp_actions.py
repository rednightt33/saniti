"""EXEC-CORP-ACTION F3 (the user's go 2026-11-30, UD94): the Corporate Actions page's file.

One gzip JSON file of the family `corp_actions/`, content-keyed as the other pages' are
(`corp_actions/corp_actions-events.<first 16 hex of sha256>.json.gz`) and indexed in state.json `corp_actions`;
terminal-api presigns it only for the EDGE gateway key. CORP_ACTION_FORMULAS.md explains every figure.

  corp_actions-events   every corporate action of idx_event_annotation (all types, all dates, the terms as typed columns
                        of migrations 20261026_002 and 20261130_001), of the stocks of EDGE's list and of the tickers
                        outside it (the user 2026-11-30: shown, marked as possibly suspended or delisted); funds and indices
                        left out (UD92 "OK": stocks only); with the payout figures of public.corporate_action_payout()
                        (ERRORS M583: the dividend yield and the tender premium on the price traded that day, and on the
                        last close, each with its status; the bonus percent) and the "New" mark (first seen in the latest
                        Stockbit round). The page picks the figure by the event's status: past = the reference session
                        (the cum date, the offer period's end), upcoming and running = the last close (UD93, the user's
                        "Remarks" decisions of 2026-11-30). Built on dev 2026-11-30 (read-only job): 19,325 rows, 4.97 MB,
                        535 KB gzip, 18.6 s (corporate_action_payout() most of it).

  corp_actions-recent   ERRORS M653 item 5 (the user 2026-12-11, UD198 "A dan B bangun"): the same document with only the
                        rows whose annotation date is on or after `part.from`, the first day of the month RECENT_MONTHS
                        before the month of `prices_through`: what the page's first view needs (measured on the beta
                        2026-12-11: 543 of 19,304 rows, 39 KB gzip against 560 KB). Its header (stocks, closes, types,
                        statuses, outside, left_out) is the whole document's, so the page's lists are complete at once.
  corp_actions-older    the other rows (columns only), read by the page after its first paint. Both parts name the same
                        `part.set` (the whole document's digest) and `part.from`: a page that got parts of two
                        publications reads again.
                        `corp_actions-events` stays published whole: a page before the split reads it (the live site's
                        until it is promoted) and the split page falls back to it when a publication has no parts.

The file follows every Stockbit round: the round rebuilds idx_event_annotation, the daily run (and the round's own run,
UD91 B) finds the stamp changed and rebuilds the file; nothing is carried between runs. The figures are recomputed from the
data on every build, so a hidden figure stays hidden while its data is the same and shows once the data is mended (the
user's question of 2026-11-30). Read cost on dev (2026-11-30, the APPLY job of F1): corporate_action_payout() 2.2-7.4 s,
about 70k shared blocks read in the measured plan; one build per run (stamp() builds, files() reuses it).
"""
from __future__ import annotations

import hashlib
import json
import math
import re
from collections import Counter
from pathlib import Path

SCHEMA = 1
NAME = re.compile(r'corp_actions-(events|recent|older)')
FILE = 'corp_actions-events'
RECENT = 'corp_actions-recent'     # the two parts of FILE (parts(); ERRORS M653 item 5)
OLDER = 'corp_actions-older'
RECENT_MONTHS = 3                # the recent part reaches back to the first day of the month this many months before
ACTION = 'public.idx_event_annotation'
UNIVERSE = 'public."IDX_Stock_Universe"'
PRICE = 'public."Price_Stock_Indonesia_IDX"'
ENTITY = 'public."Feature_Index_Entity"'
ROUNDS = 'public."Monitoring_Stockbit_Update"'
STOCK = 'stock'                  # IDX_Stock_Universe "Security Type" of a stock (funds and indices are left out)

PROBE_SQL = ("SELECT to_regprocedure('public.corporate_action_payout()') IS NOT NULL AND EXISTS (SELECT 1 FROM "
             "information_schema.columns WHERE table_schema = 'public' AND table_name = 'idx_event_annotation' "
             "AND column_name = 'first_seen_at')")
EVENTS_SQL = ('SELECT event_key, ticker, event_type, instrument_code, annotation_date::text, annotation_date_role, '
              'cum_date::text, ex_date::text, record_date::text, pay_date::text, start_date::text, end_date::text, '
              'amount_per_share::float8, currency, ratio_old::float8, ratio_new::float8, exercise_start::text, '
              'exercise_end::text, offer_pct::float8, offer_shares::float8, event_time, venue, first_seen_at '
              f"FROM {ACTION} WHERE event_family = 'CORPORATE_ACTION' ORDER BY annotation_date DESC, ticker, event_key")
PAYOUT_SQL = ('SELECT event_key, day_date::text, day_close::float8, day_value::float8, day_status, last_date::text, '
              'last_close::float8, last_value::float8, last_status, bonus_pct::float8 '
              'FROM public.corporate_action_payout()')
UNIVERSE_SQL = f'SELECT "Ticker", "Company Name", "Sector", "Security Type" FROM {UNIVERSE}'
# the latest Stockbit round that added corporate actions (apps/stockbit-updater: events -> reconcile_corporate_action ->
# new): its additions carry the "New" mark until a later round adds some (a round that adds none, such as a second round
# the same day, does not clear them; F3 on dev 2026-11-30: the 09:41 UTC round of 2026-11-09 added 74, the 12:31 one none)
ROUND_SQL = (f"SELECT started_at, finished_at FROM {ROUNDS} WHERE mode = 'APPLY' AND status = 'SUCCESS' "
             "AND events ? 'committed' AND coalesce((events -> 'reconcile_corporate_action' ->> 'new')::int, 0) > 0 "
             "ORDER BY finished_at DESC LIMIT 1")
# the latest Stockbit round that committed its events, whether or not it added any (ca-check1 B-1: the page's "Events to"
# names how fresh the load is; `round` above stays for the New mark)
LOADED_ROUND_SQL = (f"SELECT started_at, finished_at FROM {ROUNDS} WHERE mode = 'APPLY' AND events ? 'committed' "
                    "ORDER BY finished_at DESC LIMIT 1")
LOADED_SQL = f"SELECT max(source_fetched_at)::date::text FROM {ACTION} WHERE event_family = 'CORPORATE_ACTION'"
PRICES_SQL = (f"SELECT max(p.date)::text FROM {PRICE} AS p WHERE p.ticker = (SELECT e.ticker FROM {ENTITY} AS e "
              "WHERE e.entity_kind = 'MARKET') AND p.timeframe = 'Daily' AND p.is_final")
# every stock's latest final daily close (ca-check1 I-4: the History header names it for a stock without a payout row);
# one index lookup per stock, as corporate_action_payout() reads it
CLOSES_SQL = (f'SELECT u."Ticker", l.date::text, l.close::float8 FROM {UNIVERSE} AS u CROSS JOIN LATERAL '
              f'(SELECT p.date, p.close FROM {PRICE} AS p WHERE p.ticker = u."Ticker" AND p.timeframe = \'Daily\' '
              f'AND p.is_final ORDER BY p.date DESC LIMIT 1) AS l WHERE u."Security Type" = \'{STOCK}\'')
# IDX share codes are four letters (stockbit_events.TICKER); a ticker outside EDGE's list that is not one (a warrant
# series CYBR-W, an index fund R-LQ45X), or that starts with a letter EDGE's list gives mostly to funds (X: 45 funds and
# 3 stocks on 2026-11-30, so XAFA and XBNI), is not a stock and is left out like the funds (UD92; ca-check1 B-7, D-4)
SHARE_CODE = re.compile(r'[A-Z]{4}')

# the file's columns, one array each, row i of every array is one corporate action (newest annotation date first)
COLUMNS = ('t', 'type', 'ins', 'd', 'role', 'cum', 'ex', 'rec', 'pay', 'st', 'en', 'amt', 'cur', 'ro', 'rn', 'ef', 'ee',
           'pct', 'sh', 'time', 'venue', 'new', 'day_d', 'day_c', 'day_v', 'day_s', 'last_d', 'last_c', 'last_v',
           'last_s', 'bonus')
MEANS = {
    't': 'ticker (a structured warrant on its underlying; ins names the warrant)',
    'd': 'annotation date; its meaning in role (EX_DATE, TRADING_START, OFFER_START, MEETING_DATE, EXPOSE_DATE)',
    'amt': 'amount per share: cash dividend (cur), rights, warrant or tender price (IDR)',
    'ro': 'old side of the ratio', 'rn': 'new side of the ratio',
    'ef': 'warrant exercise from', 'ee': 'warrant exercise end', 'pct': 'tender: percent of the capital sought',
    'sh': 'tender: shares sought', 'time': 'RUPS or public expose time (WIB)', 'venue': 'RUPS or public expose venue',
    'new': '1 when first seen in the latest Stockbit round that added corporate actions (round.started)',
    'day_d': 'the reference session: the last session on or before the cum date (dividend) or the offer period end (tender)',
    'day_c': 'the price traded that session (the stored split-adjusted close turned back, CORP_ACTION_FORMULAS.md)',
    'day_v': 'dividend yield or tender premium on day_c, percent (6 decimals: the page rounds once); null unless day_s is ok',
    'day_s': 'ok, upcoming (after the market\'s last session), no_date (no reference day at the source), before_first_price, '
             'no_price (no close near the reference day, or the stock\'s prices stop before it), basis_uncertain, off_grid, '
             'no_amount, not_idr',
    'last_d': 'the last close date', 'last_c': 'the last close',
    'last_v': 'dividend yield or tender premium on the last close, percent (6 decimals); null unless last_s is ok',
    'last_s': 'ok, no_price, action_between, no_amount, not_idr',
    'bonus': 'bonus share: new shares per 100 held (rn / ro x 100)',
}
CODE = hashlib.md5(Path(__file__).read_bytes()).hexdigest()
MAINTAINED_BY = ('daily', 'backfill', 'events', 'corp_actions')   # the modes that rebuild the file when its stamp changed
UNAVAILABLE = 'public.corporate_action_payout() or idx_event_annotation.first_seen_at missing (migrations 20261130_001/002)'
_BUILT = {}      # id(connection) -> the document of this run (stamp() builds, files() reuses it)


def available(conn):
    return bool(conn.execute(PROBE_SQL).fetchone()[0])


def busy(conn):
    """A reason not to publish now, or None. A Stockbit round rebuilds idx_event_annotation in one transaction, so a
    reader sees the whole old or the whole new table; nothing to wait for."""
    return None


def num(v, digits):
    """A rounded value, or None for no value and for NaN or infinity (the file must stay valid JSON)."""
    if v is None:
        return None
    f = float(v)
    return round(f, digits) if math.isfinite(f) else None


def whole(v):
    return None if v is None or not math.isfinite(float(v)) else int(round(float(v)))


def build(run):
    """The file's document from run(sql, params) -> rows, or None when the corporate action table is empty."""
    events = run(EVENTS_SQL, {})
    if not events:
        return None
    pay = {r[0]: r[1:] for r in run(PAYOUT_SQL, {})}
    universe = {t: (name, sector, kind) for t, name, sector, kind in run(UNIVERSE_SQL, {})}
    rnd = (run(ROUND_SQL, {}) or [None])[0]
    loaded_rnd = (run(LOADED_ROUND_SQL, {}) or [None])[0]
    closes = {t: [d, num(c, 4)] for t, d, c in run(CLOSES_SQL, {})}
    kinds = Counter((t[0], kind) for t, (_, _, kind) in universe.items() if SHARE_CODE.fullmatch(t))
    fund_letters = {a for a in {t[0] for t in universe} if kinds[(a, 'fund')] > kinds[(a, STOCK)]}
    started = rnd[0] if rnd else None
    loaded = (run(LOADED_SQL, {}) or [[None]])[0][0]
    prices = (run(PRICES_SQL, {}) or [[None]])[0][0]
    cols = {c: [] for c in COLUMNS}
    stocks, outside, statuses, left_out = {}, set(), Counter(), set()
    for (key, t, typ, ins, d, role, cum, ex, rec, payd, st, en, amt, cur, ro, rn, ef, ee, pct, sh, tm, venue,
         seen) in events:
        u = universe.get(t)
        if u is not None and u[2] != STOCK:
            continue                                   # funds and indices (UD92: stocks only)
        if u is None and (not SHARE_CODE.fullmatch(t) or t[0] in fund_letters):
            left_out.add(t)                            # not a share code, or a fund's: not a stock
            continue
        if u is None:
            outside.add(t)                             # outside EDGE's list: possibly suspended or delisted
        else:
            stocks[t] = [u[0], u[1]]
        p = pay.get(key) or (None,) * 9
        day_d, day_c, day_v, day_s, last_d, last_c, last_v, last_s, bonus = p
        if typ in ('DIVIDEND', 'TENDER_OFFER'):
            statuses[f'{typ}.day.{day_s}'] += 1
            statuses[f'{typ}.last.{last_s}'] += 1
        row = (t, typ, ins, d, role, cum, ex, rec, payd, st, en, num(amt, 4), cur, num(ro, 6), num(rn, 6), ef, ee,
               num(pct, 4), whole(sh), tm, venue, 1 if started is not None and seen is not None and seen >= started else 0,
               day_d, num(day_c, 4), num(day_v, 6) if day_s == 'ok' else None, day_s, last_d, num(last_c, 4),
               num(last_v, 6) if last_s == 'ok' else None, last_s, num(bonus, 6))
        for c, v in zip(COLUMNS, row):
            cols[c].append(v)
    return {
        'schema': SCHEMA, 'events_loaded': loaded, 'prices_through': prices,
        'round': ({'started': rnd[0].isoformat() if rnd[0] else None, 'finished': rnd[1].isoformat() if rnd[1] else None}
                  if rnd else None),
        'loaded_round': ({'started': loaded_rnd[0].isoformat() if loaded_rnd[0] else None,
                          'finished': loaded_rnd[1].isoformat() if loaded_rnd[1] else None} if loaded_rnd else None),
        'types': sorted(set(cols['type'])),            # derived from the data: a new type shows by its own name
        'statuses': dict(sorted(statuses.items())),
        'stocks': dict(sorted(stocks.items())), 'outside': sorted(outside), 'left_out': sorted(left_out),
        'closes': dict(sorted((t, c) for t, c in closes.items() if t in stocks)),
        'columns': list(COLUMNS), 'means': MEANS, **cols,
    }


def digest(doc):
    return hashlib.md5(json.dumps(doc, sort_keys=True, separators=(',', ':'), default=str).encode()).hexdigest()


def recent_from(doc, months=RECENT_MONTHS):
    """The first annotation date of the recent part: the first day of the month `months` before the month of the newest
    final close (prices_through; the events' load date when the market has no close). It is taken from the data, not from
    the clock, so the same data gives the same parts; a reader's own "today" is never before it, so a window of `months`
    months back from today always lies inside the recent part. None when the document names neither date."""
    anchor = doc.get('prices_through') or doc.get('events_loaded')
    if not isinstance(anchor, str) or not re.fullmatch(r'\d{4}-\d{2}-\d{2}.*', anchor):
        return None
    month = int(anchor[:4]) * 12 + int(anchor[5:7]) - 1 - months
    return f'{month // 12:04d}-{month % 12 + 1:02d}-01'


def parts(doc):
    """(recent, older) of the document, or None when it names no date to split at (recent_from). Each row is in exactly
    one part, in the document's order; the recent part keeps the document's header, the older part only the columns."""
    cut = recent_from(doc)
    if cut is None:
        return None
    columns = doc['columns']
    recent = [i for i, d in enumerate(doc['d']) if isinstance(d, str) and d >= cut]
    taken = set(recent)
    older = [i for i in range(len(doc['d'])) if i not in taken]
    part = {'from': cut, 'set': digest(doc)}
    head = {k: v for k, v in doc.items() if k not in columns}
    return ({**head, 'part': {**part, 'of': 'recent', 'rows': len(recent), 'older_rows': len(older)},
             **{c: [doc[c][i] for i in recent] for c in columns}},
            {'schema': doc['schema'], 'part': {**part, 'of': 'older', 'rows': len(older)}, 'columns': list(columns),
             **{c: [doc[c][i] for i in older] for c in columns}})


def read(conn):
    """build() on one snapshot (ca-check1 B-4): a Stockbit round committing between two of its statements would pair
    the old events with the new payout rows. The publisher's connection is in autocommit, so a REPEATABLE READ READ ONLY
    transaction holds the reads together; a connection without transactions (the tests' fakes) reads directly."""
    run = lambda sql, params: conn.execute(sql, params).fetchall()   # noqa: E731
    if not hasattr(conn, 'transaction'):
        return build(run)
    with conn.transaction():
        conn.execute('SET TRANSACTION ISOLATION LEVEL REPEATABLE READ, READ ONLY')
        return build(run)


_read = read       # files() takes the family interface's own `read` argument, which hides this module's (ERRORS M653)


def stamp(conn):
    """The stamp of the publication: the file's own content and this module's code (a run builds it once: files()
    reuses the document). A run whose stamp equals state.json `corp_actions_stamp` carries the index forward."""
    doc = read(conn)
    _BUILT.clear()
    _BUILT[id(conn)] = doc
    return [None if doc is None else digest(doc), CODE]


def files(conn, names, lists, stream=None, carry=None, previous=None, present=None, read=None):
    """(files [(name, document, rows, as_of)], kept names, carry). The family interface's other arguments are not needed
    (nothing carried): the whole document, then its two parts (parts(); the older one only when it has rows)."""
    doc = _BUILT.pop(id(conn), None) if id(conn) in _BUILT else (build(stream) if stream else _read(conn))
    if doc is None:
        return [], [], {'code': CODE}
    as_of = doc['events_loaded'] or doc['prices_through']
    out = [(FILE, doc, len(doc['t']), as_of)]
    split = parts(doc)
    if split is not None:
        out += [(name, part, len(part['t']), as_of) for name, part in zip((RECENT, OLDER), split)
                if name == RECENT or part['t']]
    return out, [], {'code': CODE}


def log_fields(files_):
    """What the publisher's log line of this family adds: how many figures each status holds (the hidden ones by reason;
    the user 2026-11-30: counted in the file and in the log on every run)."""
    for name, doc, *_ in files_:
        if name == FILE:
            return {'statuses': doc['statuses'], 'outside': len(doc['outside']), 'left_out': doc.get('left_out', []),
                    'rows': len(doc['t'])}
    return {}
