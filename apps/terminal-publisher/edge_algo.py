"""FUTURE_PLAN EDGE-ALGO-FLOW (UD274 A: "perhitungan dilakukan di SQL ... publisher langsung memindahkan data all at once
bersama dengan yang lain"; UD275 A; UD276; UD285): the EDGE algo step of the publisher's run.

After the broker files are in, refresh_edge_algo (migration 20261215_100_edge_algo.sql, the one implementation of the
rule) writes the new sessions of every stock (and, on the first session of a month, every stock's new pick); then each
stock whose rows changed gets its file again, in two parts (PAGE_LOAD_ARCHITECTURE.md section 5, a file that grows with
history):

  algo/{TICKER}/recent.<sha256>.json.gz   the sessions from 1 January of the year before the newest one, the picks in force
                                          over them, the newest pick's state (the Terminal's button: on, or "not
                                          available" with its reason) and the details of the marked sessions: the A5
                                          switchers, the A4 break's pick, the A6 members below their cost, the A7 lows
  algo/{TICKER}/older.<sha256>.json.gz    every earlier session and pick

The recent part names the older part it goes with by the digest of the older part's content (`part.older.digest`), and the
older part carries the same digest: the page joins only a matching pair (two publications are never joined), and the older
part is written again only when its own content changes (a correction before `from`, the full build, a new year), not
every day. The manifest names both under `algo` (terminal-api answers them to POST /bundle {"algo": true}).

Modes: daily (refresh daily: new sessions, plus a recompute from the first changed date of a stock whose price history
was pulled again (an older price year changed, UPDATE_TABLE.md part C); a changed corporate-action adjustment the refresh
finds itself); broker-range (a recompute of the range's stocks from TERMINAL_FROM); backfill
(the files of every built stock again, no recompute); edge_algo (manual: the full build of every stock, or
TERMINAL_TICKERS, in batches of FULL_BATCH, each its own transaction, then every file: a large job, AGENTS.md "Postgres
memory after large updates"). Before the migration is applied the step logs edge_algo_unavailable and publishes nothing
(the publisher may be deployed first); before the first full build the daily refresh writes nothing."""
import hashlib
import json

RULE = 1
FORMAT = 1
FAMILY = 'algo'
PARTS = ('recent', 'older')
MAINTAINED_BY = ('daily', 'backfill', 'broker-range', 'edge_algo')
UNAVAILABLE = 'refresh_edge_algo or the edge_algo_* tables not created (migration 20261215_100 not applied yet)'
PROBE_SQL = ("SELECT to_regprocedure('public.refresh_edge_algo(date, text, jsonb, text[])') IS NOT NULL "
             "AND to_regclass('public.edge_algo_day') IS NOT NULL")
REFRESH_SQL = ('SELECT r.ticker, r.changed_from::text, r.sessions, r.picks, r.last_status, r.milliseconds '
               'FROM public.refresh_edge_algo(%s, %s, %s::jsonb, %s) AS r')
# a daily refresh: seconds; the first session of a month reads every stock's 250-session window (about 6.5 M Regular rows,
# 1-2 minutes, the UD274 measurement; 0.2-0.4 s per liquid stock on the local extract of 2026-12-15)
DAILY_TIMEOUT = '20min'
# a batch of the full build (about 4-10 s per liquid stock over 2018-2026 on the local extract)
FULL_TIMEOUT = '60min'
FULL_BATCH = 40
BUILT_SQL = 'SELECT DISTINCT p.ticker FROM public.edge_algo_pick AS p WHERE p.rule_version = %s ORDER BY 1'
UNIVERSE_SQL = 'SELECT u.ticker FROM public.feature_09_universe() AS u ORDER BY 1'
LAST_SQL = 'SELECT max(d.trade_date)::text FROM public.edge_algo_day AS d WHERE d.ticker = %s AND d.rule_version = %s'
NEWEST_PICK_SQL = ('SELECT p.valid_from::text, p.status, p.sessions, p.followers, p.absorbers, p.window_from::text, '
                   'p.window_to::text FROM public.edge_algo_pick AS p WHERE p.ticker = %s AND p.rule_version = %s '
                   'ORDER BY p.valid_from DESC LIMIT 1')
# the picks a part shows: those valid from its first day on, and for the recent part the one in force on its first day
PICKS_SQL = ('SELECT p.valid_from::text, p.window_from::text, p.window_to::text, p.sessions, p.pool, p.status, p.fit_a, '
             'p.fit_b, p.fit_sd, p.fit_n FROM public.edge_algo_pick AS p WHERE p.ticker = %(t)s AND p.rule_version = %(r)s '
             'AND p.valid_from >= coalesce((SELECT max(q.valid_from) FROM public.edge_algo_pick AS q WHERE q.ticker = %(t)s '
             'AND q.rule_version = %(r)s AND q.valid_from <= %(lo)s), %(lo)s) AND p.valid_from < %(hi)s ORDER BY p.valid_from')
MEMBERS_SQL = ('SELECT m.valid_from::text, m.role, m.broker, m.investor_type, m.corr, m.gross_share '
               'FROM public.edge_algo_member AS m WHERE m.ticker = %(t)s AND m.rule_version = %(r)s '
               'AND m.valid_from >= coalesce((SELECT max(q.valid_from) FROM public.edge_algo_pick AS q WHERE q.ticker = %(t)s '
               'AND q.rule_version = %(r)s AND q.valid_from <= %(lo)s), %(lo)s) AND m.valid_from < %(hi)s '
               'ORDER BY m.valid_from, m.role, m.rank')
DAYS_SQL = ('SELECT d.trade_date::text, d.ret, d.ret_note, d.traded_value, d.followers_value, d.absorbers_value, '
            'd.expected_value, d.gap_z, d.gap_mark, d.price_z20, d.switch_share, d.switch_mark, d.switch_members, '
            'd.price_z10, d.break_z, d.break_mark, d.under_mark, d.valley_mark, d.break_pick::text, d.break_r20, '
            'd.break_r60, d.under_share, d.under_cost, d.under_members, d.valley_low1::text, d.valley_low2::text, '
            'd.valley_move, d.valley_net '
            'FROM public.edge_algo_day AS d WHERE d.ticker = %(t)s AND d.rule_version = %(r)s AND d.trade_date >= %(lo)s '
            'AND d.trade_date < %(hi)s ORDER BY d.trade_date')
# the sessions' columns; A4-A7 (UD309): pz10 the 10-session price move in SD units, bz A4's Fisher z, bm/um/vm the A4/A6/A7
# marks
DAY_COLUMNS = ['d', 'r', 'note', 'tv', 'fol', 'abs', 'exp', 'gz', 'gm', 'pz', 'ss', 'sm', 'pz10', 'bz', 'bm', 'um', 'vm']
PICK_COLUMNS = ['from', 'window_from', 'window_to', 'sessions', 'pool', 'status', 'a', 'b', 'sd', 'n', 'F', 'A', 'S']
SIDE = {'Foreign': 'F', 'Domestic': 'D'}
# A6: the members below their cost a file carries per marked session (the largest buyers first; the table keeps them all):
# the Members window shows these and counts the rest
UNDER_SHOWN = 6
FIRST, LAST = '0001-01-01', '9999-12-31'
# the button's words when the newest pick is not ok (the Terminal shows them as they are: plain English)
# (the pick's own counts, named with its date: the stock has more sessions since, check round agents_20261217-edgealgo-r1 C-09)
REASONS = {'short_history': 'Needs 120 sessions of broker data before a pick; the pick of {date} had {sessions}. '
                            'The next pick is on the first session of next month.',
           'few_members': 'Fewer than 3 members followed the price over the {sessions} sessions before the pick of {date} '
                          '({followers}).'}
MONTHS = ('Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec')


def dmy(iso):
    """'2026-12-01' -> '01 Dec 2026' (the Terminal's date format)"""
    y, m, d = str(iso)[:10].split('-')
    return f'{d} {MONTHS[int(m) - 1]} {y}'


def available(conn):
    return bool(conn.execute(PROBE_SQL).fetchone()[0])


def refresh(conn, through, mode='daily', recompute=None, tickers=None, timeout=None):
    """refresh_edge_algo in a READ WRITE transaction (the publisher's login defaults to read-only) with the limits it
    needs; -> [(ticker, changed_from, sessions, picks, last_status, milliseconds)]."""
    params = (through, mode, json.dumps(recompute, sort_keys=True) if recompute else None, list(tickers) if tickers else None)
    if not hasattr(conn, 'transaction'):
        return conn.execute(REFRESH_SQL, params).fetchall()
    with conn.transaction():
        conn.execute('SET TRANSACTION READ WRITE')
        conn.execute(f"SET LOCAL statement_timeout = '{timeout or (FULL_TIMEOUT if mode == 'full' else DAILY_TIMEOUT)}'")
        conn.execute("SET LOCAL lock_timeout = '60s'")
        conn.execute("SET LOCAL work_mem = '64MB'")
        return conn.execute(REFRESH_SQL, params).fetchall()


def recent_from(last):
    """1 January of the year before the newest session's year (the broker files' recent years, PAGE_LOAD section 5)."""
    return f'{int(str(last)[:4]) - 1}-01-01'


def num(v, places):
    return None if v is None else round(float(v), places)


def rupiah(v):
    return None if v is None else int(round(float(v)))


def status_of(row):
    """The newest pick's state, the Terminal's button: {state, from, sessions, followers, absorbers, window, reason}."""
    if not row:
        return {'state': 'none', 'reason': 'No pick yet.'}
    valid_from, state, sessions, followers, absorbers, wfrom, wto = row
    out = {'state': state, 'from': valid_from, 'sessions': sessions, 'followers': followers, 'absorbers': absorbers,
           'window': [wfrom, wto] if wfrom else None}
    if state != 'ok':
        out['reason'] = REASONS.get(state, 'Not available.').format(sessions=sessions, followers=followers, date=dmy(valid_from))
    return out


def part_doc(ticker, picks, members, days, through=None):
    """One part's content (without `part`): a member dictionary ("AK:F"), the picks with their members as [member index,
    Corr., share of activity] by role (rank order), the sessions columnar, and by marked session: the A5 switchers
    (`switch`), the pick whose followers the A4 break read and their Corr. over the last 20 sessions and the 60 before
    (`break`), the A6 members' combined cost, their share, their
    number and the UNDER_SHOWN largest buyers below their cost as [code, side, own cost, share] (`under`), the A7 lows, the
    move and the followers' net between them (`valley`)."""
    names, index = [], {}

    def key(broker, investor):
        k = f'{broker}:{SIDE.get(investor, investor[:1])}'
        if k not in index:
            index[k] = len(names)
            names.append(k)
        return index[k]

    roles = {}
    for valid_from, role, broker, investor, corr, share in members:
        roles.setdefault((valid_from, role), []).append([key(broker, investor), num(corr, 4), num(share, 4)])
    rows = [[f, wf, wt, s, pool, st, num(a, 7), num(b, 6), num(sd, 7), n, roles.get((f, 'F'), []), roles.get((f, 'A'), []),
             roles.get((f, 'S'), [])] for f, wf, wt, s, pool, st, a, b, sd, n in picks]
    cols = {c: [] for c in DAY_COLUMNS}
    switch, brk, under, valley = {}, {}, {}, {}
    listed = lambda v: json.loads(v) if isinstance(v, str) else v
    for (d, r, note, tv, fol, ab, ex, gz, gm, pz, ss, sm, who, pz10, bz, bm, um, vm, bpick, br, bp, us, uc, uwho, v1, v2,
         vmove, vnet) in days:
        for c, v in zip(DAY_COLUMNS, (d, num(r, 6), note, rupiah(tv), rupiah(fol), rupiah(ab), rupiah(ex), num(gz, 3),
                                      1 if gm else 0, num(pz, 3), num(ss, 5), 1 if sm else 0, num(pz10, 3), num(bz, 3),
                                      1 if bm else 0, 1 if um else 0, 1 if vm else 0)):
            cols[c].append(v)
        if sm and who:
            switch[d] = [[w[0], SIDE.get(w[1], w[1][:1]), w[2], w[3], w[4]] for w in listed(who)]
        if bm and bpick:
            brk[d] = [bpick, num(br, 4), num(bp, 4)]
        if um and uwho:
            who_all = listed(uwho)
            under[d] = [num(uc, 2), num(us, 5), len(who_all),
                        [[w[0], SIDE.get(w[1], w[1][:1]), w[2], w[3]] for w in who_all[:UNDER_SHOWN]]]
        if vm and v1:
            valley[d] = [v1, v2, num(vmove, 5), rupiah(vnet)]
    return {'schema_version': FORMAT, 'dataset': FAMILY, 'ticker': ticker, 'rule': RULE,
            **({'through': through} if through else {}), 'members': names,
            'picks': {'columns': PICK_COLUMNS, 'rows': rows}, 'days': {'columns': DAY_COLUMNS, **cols}, 'switch': switch,
            'break': brk, 'under': under, 'valley': valley}


def digest(doc):
    return hashlib.sha256(json.dumps(doc, separators=(',', ':'), sort_keys=True, allow_nan=False).encode()).hexdigest()


def parts(ticker, recent, older, through, status, cut):
    """(recent document, older document): `recent` and `older` are each (picks, members, days) as read; the older part
    is identified by the digest of its content, which the recent part names."""
    old = part_doc(ticker, *older)
    old_digest = digest(old)
    old_doc = {**old, 'part': {'name': 'older', 'to': cut, 'rows': len(old['days']['d']), 'digest': old_digest}}
    new = part_doc(ticker, *recent, through=through)
    new_doc = {**new, 'status': status,
               'part': {'name': 'recent', 'from': cut, 'rows': len(new['days']['d']),
                        'older': {'digest': old_digest, 'rows': len(old['days']['d'])}}}
    return new_doc, old_doc


def read_rows(conn, ticker, lo, hi):
    p = {'t': ticker, 'r': RULE, 'lo': lo, 'hi': hi}
    return (conn.execute(PICKS_SQL, p).fetchall(), conn.execute(MEMBERS_SQL, p).fetchall(),
            conn.execute(DAYS_SQL, p).fetchall())


def read(conn, ticker, older=True):
    """(through, cut, status, recent rows, older rows or None) on one snapshot; None when the stock has no row."""
    def run():
        last = conn.execute(LAST_SQL, (ticker, RULE)).fetchone()[0]
        if last is None:
            return None
        cut = recent_from(last)
        status = status_of(conn.execute(NEWEST_PICK_SQL, (ticker, RULE)).fetchone())
        return (last, cut, status, read_rows(conn, ticker, cut, LAST), read_rows(conn, ticker, FIRST, cut) if older else None)
    if not hasattr(conn, 'transaction'):
        return run()
    with conn.transaction():
        conn.execute('SET TRANSACTION ISOLATION LEVEL REPEATABLE READ, READ ONLY')
        return run()


def recompute_plan(todo, last_year):
    """{ticker: first date} from the run's file plan: a price year before the last one changed (a history pulled again,
    UPDATE_TABLE.md part C) -> from 1 January of that year. (A changed corporate-action adjustment is found by
    refresh_edge_algo itself: edge_algo_day.ret_basis against the basis of the day.)"""
    out = {}
    for dataset, ticker, year, _ in todo:
        if dataset == 'price' and isinstance(year, int) and year < last_year:
            d = f'{year}-01-01'
            out[ticker] = min(out.get(ticker, d), d)
    return out
