"""EXEC-ASSET-DERIVATIVES, the display files of a coin's perpetual contract (the user 2026-12-27: "Ok", to building the six indicators).

The Terminal's derivatives indicators read them beside the candles: one file per timeframe and part, the parts a chart opens with (publisher.py
"Parts": the newest block and the one before), and one file of every UTC day. All are summed from the 5-minute tables, so every timeframe agrees.
The parts before those stand in the manifest as `older`, oldest first, for the timeframes whose older candles are published too (ASSET_OLDER_TIMEFRAMES, ASSET_CONTRACT_OLDER_TIMEFRAMES):
a test on the past reads price and contract over the same years (EXEC-AI-TRADER). `begins`: per timeframe the first candle each column is known of.

  deriv/{CLASS}/{CODE}/{tf}-{part}.<sha>.json.gz   columns COLUMNS, one row per candle, and `paid`: the settled funding rates of the part, `h` the hours each covers

A file ends with the last whole UTC day. What came after is in Redis-Assets (apps/asset-derivative-feed: today and the five days before), which the
page puts over the file: a day published late, up to two, leaves no gap. `through` in the manifest is the end of the file (exclusive).

What is read again: everything from the first candle a new row of asset_derivative_log names, and always the last two published days, whose live
rows may have been corrected since; the older rows come from the published file. A file that is gone reads its part whole.
"""
import datetime as dt
import math
from collections import deque

import board

UTC = dt.timezone.utc
DAY = 86400
AGAIN_S = 2 * DAY
DAILY = '1D'
FORMAT = 5                                                     # 5: `every`, whether a missing 5 minutes is a hole; 4: `paid` with the hours each rate covers, no sum of a candle known in part; a file of another form is written again whole
# t: the open of the candle; c: the contract's last price; f, fu: taker buy minus taker sell on futures, in coins and USDT; s, su: the same on spot
# (null for a coin whose spot price is not Binance's); oi: open interest in coins; ls: long accounts per short account; fr: the running funding rate;
# lo, sh: long and short positions liquidated, in coins; tp: the top traders' long positions per short one, by size (Binance's daily files
# only, so never live). oi, ls, fr and tp are the candle's last readings.
# fv, sv: the volume on futures and on spot, in USDT (taker buy is half of volume and net).
# xl, xs, yl, ys (the user 2026-12-27: "Long open", "Short", "Long close", "short close"): longs and shorts opened, longs and shorts closed, in coins, summed from
# the 5 minutes. Open interest up while buyers hit: longs open; up while sellers hit: shorts open; down while sellers hit: longs close; down while buyers hit: shorts
# close. A reading of the side in a hurry, for every contract has a long and a short. Five minutes without open interest at both ends say nothing.
# tl, ts, el, es (the user 2026-12-27: "Long trap, short trap, seberapa besar"): what is still open at the candle's end of the longs and shorts opened in the 3 days
# before (each closing takes the same part of every one that is open): the value of those now at a loss, in USDT at the price they came in, and the mean price all of
# them came in at (`trapped`).
# The page reads its live candles by the same rules (apps/edge-bff/terminal/src/data/derivatives.ts)
COLUMNS = ['t', 'c', 'f', 'fu', 's', 'su', 'oi', 'ls', 'fr', 'lo', 'sh', 'tp', 'fv', 'sv', 'xl', 'xs', 'yl', 'ys', 'tl', 'ts', 'el', 'es']
DATASETS = "ARRAY['FUTURES_5M', 'SPOT_TAKER_5M', 'LONG_CANDLES', 'FUNDING']"
CONTRACTS_SQL = f"""SELECT k.asset_key, k.contract_key, k.contract, k.venue, extract(epoch FROM min(l.first_time) FILTER (WHERE l.dataset IN ('FUTURES_5M', 'SPOT_TAKER_5M')))::bigint,
       max(l.load_id), bool_or(l.dataset = 'SPOT_TAKER_5M'), extract(epoch FROM max(l.last_time) FILTER (WHERE l.dataset = 'FUTURES_5M'))::bigint + 300,
       extract(epoch FROM max(l.last_time) FILTER (WHERE l.dataset = 'SPOT_TAKER_5M'))::bigint + 300
FROM asset_derivative_contract k JOIN asset_derivative_log l USING (asset_key)
WHERE k.status = 'active' AND l.status = 'SUCCESS' AND l.dataset = ANY ({DATASETS})
GROUP BY k.asset_key, k.contract_key, k.contract, k.venue HAVING bool_or(l.dataset = 'FUTURES_5M')"""
# a month's funding file corrects the rates recorded live, in closed parts too; a day's readings file ends the candle before the day (5 minutes earlier)
CHANGED_SQL = f"""SELECT extract(epoch FROM min(first_time))::bigint - 300 FROM asset_derivative_log
WHERE asset_key = %s AND load_id > %s AND status = 'SUCCESS' AND dataset = ANY ({DATASETS})"""
FIRST_READING_SQL = 'SELECT extract(epoch FROM bar_time)::bigint FROM asset_derivative_5m WHERE contract_key = %s AND open_interest IS NOT NULL ORDER BY bar_time LIMIT 1'
NEWEST_SQL = 'SELECT extract(epoch FROM max(bar_time))::bigint FROM asset_derivative_5m WHERE contract_key = %s'
LAST = '(array_agg({0} ORDER BY bar_time DESC) FILTER (WHERE {0} IS NOT NULL))[1]'
# who bought and who sold is not known of a candle the live service filled from TradingView (price and volume alone, until Binance's file of the day): what is summed from one
# like it is empty too, never the sum of the others under the whole candle's name (ERRORS M1521; the page's data/derivatives.ts sumRows is the same rule)
KNOWN = 'CASE WHEN count(*) FILTER (WHERE close IS NOT NULL AND taker_buy_volume IS NULL) = 0 THEN {0} END'
FORCED = 'CASE WHEN count(*) FILTER (WHERE close IS NOT NULL AND liquidated_long_volume IS NULL) = 0 THEN sum({0}) END'      # the same of the liquidations: 0 is "none", a part nobody wrote down is not
FLOW = KNOWN.format('sum(CASE WHEN moved IS NULL THEN NULL WHEN {0} THEN abs(moved) ELSE 0 END)')
FUTURES_SQL = f"""WITH five AS (
  SELECT bar_time, close, volume, volume_usdt, taker_buy_volume, taker_buy_usdt, open_interest, global_account_ratio, funding_rate, liquidated_long_volume, liquidated_short_volume,
         top_position_ratio, 2 * taker_buy_volume - volume AS net,
         CASE WHEN lag(bar_time) OVER w = bar_time - interval '5 minutes' THEN open_interest - lag(open_interest) OVER w END AS moved
  FROM asset_derivative_5m WHERE contract_key = %(key)s AND bar_time >= to_timestamp(%(lo)s - 300) AND bar_time < to_timestamp(%(hi)s) WINDOW w AS (ORDER BY bar_time))
SELECT extract(epoch FROM bar_time)::bigint / %(step)s * %(step)s, {LAST.format('close')}, {KNOWN.format('sum(2 * taker_buy_volume - volume)')}, {KNOWN.format('sum(2 * taker_buy_usdt - volume_usdt)')},
       {LAST.format('open_interest')}, {LAST.format('global_account_ratio')}, {LAST.format('funding_rate')}, {FORCED.format('liquidated_long_volume')}, {FORCED.format('liquidated_short_volume')},
       {LAST.format('top_position_ratio')}, {KNOWN.format('sum(volume_usdt)')}, {FLOW.format('moved > 0 AND net > 0')}, {FLOW.format('moved > 0 AND net < 0')}, {FLOW.format('moved < 0 AND net < 0')},
       {FLOW.format('moved < 0 AND net > 0')}, count(*)
FROM five WHERE bar_time >= to_timestamp(%(lo)s) GROUP BY 1"""
SPOT_SQL = """SELECT extract(epoch FROM bar_time)::bigint / %(step)s * %(step)s, sum(2 * taker_buy_volume - volume), sum(2 * taker_buy_usdt - volume_usdt), sum(volume_usdt), count(*)
FROM asset_taker_5m WHERE asset_key = %(key)s AND bar_time >= to_timestamp(%(lo)s) AND bar_time < to_timestamp(%(hi)s) GROUP BY 1"""
# the 5-minute candles of `trapped`: the close, and the longs and shorts opened (above zero) or the part of all that was closed (below)
LOTS_SQL = """SELECT extract(epoch FROM bar_time)::bigint, close, 2 * taker_buy_volume - volume, open_interest FROM asset_derivative_5m
WHERE contract_key = %(key)s AND bar_time >= to_timestamp(%(lo)s) AND bar_time < to_timestamp(%(hi)s) ORDER BY 1"""
HELD_S = 3 * DAY
UNKNOWN_MOST = 0.02             # of what open interest moved in the 3 days, the part whose buyers and sellers may be unknown
# the running funding rate and the liquidations before their 5 minutes begin: the longer candle's own (ERRORS M1497)
LONG = {900: '15m', 1800: '30m', 3600: '1h', 14400: '4h', DAY: '1D'}
LONG_SQL = """SELECT extract(epoch FROM bar_time)::bigint, funding_rate, liquidated_long_volume, liquidated_short_volume
FROM asset_derivative_long WHERE contract_key = %(key)s AND timeframe = %(tf)s AND bar_time >= to_timestamp(%(lo)s) AND bar_time < to_timestamp(%(hi)s)"""
PAID_SQL = """SELECT extract(epoch FROM funding_time)::bigint, rate, interval_hours FROM asset_funding_rate
WHERE contract_key = %s AND funding_time >= to_timestamp(%s) AND funding_time < to_timestamp(%s) ORDER BY 1"""


def short(v):
    """Nine figures: far under what a pane can draw, and half the bytes of a sum's own digits."""
    return None if v is None else float(f'{v:.9g}')


def trapped(bars, ends, first=None):
    """{end: (tl, ts, el, es)} for the candles that end at `ends` (the open of the first 5 minutes after them), from `bars`: (time, close, net taker volume, open
    interest) per 5 minutes, oldest first. None until open interest is known for 3 days (`first`: the contract's first reading, where `bars` begin after it)."""
    lots, before, out, want, start = [[], []], None, {}, set(ends), 0
    moves, sums = deque(), [0.0, 0.0]                            # what open interest moved in the 3 days, and the part of it nobody knows the side of
    kept = [0.0, 0.0]                                            # the logarithm of what is left of a lot opened before everything
    for t, close, net, oi in bars:
        if oi is not None and before is not None and before[0] == t - 300 and before[1] > 0:
            moved = oi - before[1]
            if moved:
                moves.append((t, abs(moved), abs(moved) if net is None else 0.0))
                sums = [sums[0] + moves[-1][1], sums[1] + moves[-1][2]]
            if moved and net:
                side = 0 if (moved > 0) == (net > 0) else 1      # opened: buyers are longs; closed: sellers were longs
                if moved > 0:
                    lots[side].append((t, close, moved, kept[side]))
                else:
                    kept[side] += math.log1p(-min(-moved / before[1], 0.999))
        elif oi is not None and before is not None:              # over a hole: what moved in it, nobody knows how
            a = abs(oi - before[1])
            moves.append((t, a, a))
            sums = [sums[0] + a, sums[1] + a]
        if oi is not None:
            before, first = (t, oi), t if first is None else first
        while moves and moves[0][0] <= t - HELD_S:
            _, a, u = moves.popleft()
            sums = [sums[0] - a, sums[1] - u]
        if t + 300 not in want or first is None or t - first < HELD_S - 300 or sums[1] > UNKNOWN_MOST * sums[0]:
            continue
        row = []
        for side, sign in ((0, 1), (1, -1)):
            held = lots[side]
            start = next((i for i, x in enumerate(held) if x[0] > t - HELD_S), len(held))
            del held[:start]
            loss = value = coins = 0.0
            for _, p, n, k in held:
                n *= math.exp(kept[side] - k)
                coins += n
                value += n * p
                if (p - close) * sign > 0:
                    loss += n * p
            row += [loss, value / coins if coins else None]
        out[t + 300] = (row[0], row[2], row[1], row[3])
    return out


def contracts(conn):
    """{asset_key: its contract} of every contract whose 5-minute history is loaded; none where the tables are not made yet."""
    if conn.execute("SELECT to_regclass('asset_derivative_5m')").fetchone()[0] is None:
        return {}
    return {a: {'key': k, 'contract': c, 'venue': v, 'since': since, 'load': load, 'spot': spot, 'asset': a, 'known': {'asset_derivative_5m': futures, 'asset_taker_5m': of_spot}}
            for a, k, c, v, since, load, spot, futures, of_spot in conn.execute(CONTRACTS_SQL).fetchall()}


TRADED_ALWAYS = 0.998                                          # at most 4 candles without a trade in the week: measured 2026-12-27, 17 of 19 series have 99.95 to 100 %, spot RAY 97.3 % and CVX 78.3 %


def wants_all(conn, contract, table):
    """The end of the days Binance's files have been read of, if a missing 5 minutes after it is a hole and not a candle nobody traded in: the coin traded in nearly every one
    of the week before. Up to that end a candle that is missing had no trade: the files say so. None: a quiet coin, of which a hole cannot be told."""
    if table not in contract.setdefault('dense', {}):
        known, owner = contract['known'][table], 'contract_key' if table == 'asset_derivative_5m' else 'asset_key'
        n = known and conn.execute(f'SELECT count(*) FROM {table} WHERE {owner} = %s AND bar_time >= to_timestamp(%s) AND bar_time < to_timestamp(%s)',
                                   (contract['key'] if owner == 'contract_key' else contract['asset'], known - 7 * DAY, known)).fetchone()[0]
        contract['dense'][table] = known if n and n >= TRADED_ALWAYS * 7 * DAY / 300 else None
    return contract['dense'][table]


def end_of(conn, contract, now):
    """The end of the last whole UTC day stored (a day's last candle opens at 23:55); a day the live service still writes is not one."""
    newest = conn.execute(NEWEST_SQL, (contract['key'],)).fetchone()[0]
    return None if newest is None else min((newest + 300) // DAY * DAY, int(now) // DAY * DAY)


def due(conn, contract, held, now, older):
    """Whether the files of a contract are to be written: none yet, another form or contract, newly loaded rows, or a day more."""
    if not contract:
        return bool(held)                                       # no longer active: its files go
    if not held or held.get('format') != FORMAT or held.get('contract') != contract['contract'] or held.get('load') != contract['load'] or held.get('depth') != sorted(older):
        return True
    if held.get('board') != board.FORMAT:                       # the short file of the Indicators tab: not there yet, or of another form
        return True
    end = end_of(conn, contract, now)
    return end is not None and end > held['through']


def trapped_of(conn, contract, candles, step, lo, hi):
    """{open of a candle: tl, ts, el, es}; the 5 minutes are read as they come, so a coin's whole history is never held."""
    ends = {t + step if t + step <= hi else hi for t in candles}
    first = conn.execute(FIRST_READING_SQL, (contract['key'],)).fetchone()
    with conn.transaction(), conn.cursor(name='lots') as cur:    # a server's cursor: needs a transaction
        cur.itersize = 20_000
        cur.execute(LOTS_SQL, {'key': contract['key'], 'lo': lo - HELD_S - 300, 'hi': hi})
        found = trapped(cur, ends, first and first[0])
    return {end - step: v for end, v in found.items()}


def rows_of(conn, asset_key, contract, step, lo, hi):
    """One row per candle that opened in [lo, hi), from the 5-minute tables."""
    at = {'step': step, 'lo': lo, 'hi': hi}
    spot = {r[0]: r[1:] for r in conn.execute(SPOT_SQL, {**at, 'key': asset_key}).fetchall()} if contract['spot'] else {}
    futures = {r[0]: r[1:] for r in conn.execute(FUTURES_SQL, {**at, 'key': contract['key']}).fetchall()}
    lots = trapped_of(conn, contract, futures, step, lo, hi)
    whole = {name: wants_all(conn, contract, name) for name in (('asset_derivative_5m', 'asset_taker_5m') if contract['spot'] else ('asset_derivative_5m',))}
    hole = lambda name, t, n: whole[name] is not None and t >= whole[name] and n < step // 300   # noqa: E731
    before = {r[0]: r[1:] for r in conn.execute(LONG_SQL, {**at, 'key': contract['key'], 'tf': LONG[step]}).fetchall()} if step in LONG else {}
    out = []
    for t in sorted(futures.keys() | spot.keys()):
        c, f, fu, *readings, n = futures.get(t, (None,) * 15)
        if n is not None and hole('asset_derivative_5m', t, n):  # a sum with a part missing is not known (audit-3, A3-2)
            f = fu = None
            readings[3:5], readings[6:] = [None] * 2, [None] * 5
        if t in before:                                         # fr, lo, sh: a candle stored there is whole there only
            readings[2:5] = [r if r is not None else x for r, x in zip(before[t], readings[2:5])]
        s, su, sv, n = spot.get(t, (None,) * 4)
        if n is not None and hole('asset_taker_5m', t, n):
            s = su = sv = None
        out.append((t, *map(short, (c, f, fu, s, su, *readings[:7], sv, *readings[7:], *lots.get(t, (None,) * 4)))))
    return out


def doc_of(code, timeframe, part, rows, paid, every):
    return {'schema_version': 1, 'every': every, 'dataset': 'derivatives', 'ticker': code, 'timeframe': timeframe, 'part': part, 'columns': COLUMNS,
            **{n: [r[i] for r in rows] for i, n in enumerate(COLUMNS)}, 'paid': paid_of(paid)}


def paid_of(paid):
    return {'t': [t for t, _, _ in paid], 'rate': [r for _, r, _ in paid], 'h': [h for _, _, h in paid]}


def parts(contract, end, timeframes, months, parts_between, older):
    """[(timeframe, the name a manifest gives the file, None: one of `older`, part id, seconds of a candle, from, to)]: what is published."""
    out = [(DAILY, 'all', 'all', DAY, contract['since'] // DAY * DAY, end)]
    for tf, step in timeframes.items():
        blocks = parts_between(contract['since'], end - 1, months[tf])
        names = [None] * (len(blocks) - 2) + ['archive', 'current'][-len(blocks):]
        out += [(tf, name, pid, step, lo, min(hi, end)) for name, (pid, lo, hi) in zip(names, blocks) if name or tf in older]
    return out


def entries_of(held, tf):
    """every part a manifest's derivatives name of a timeframe"""
    return [*((held or {}).get('older', {}).get(tf) or []), *((held or {}).get('files', {}).get(tf) or {}).values()]


def publish(pub, a, m, contract, timeframes, parts_between, encode, iso):
    """Writes the files of one coin that changed and names them in its manifest."""
    end = contract and end_of(pub.conn, contract, pub.clock().timestamp())
    if not contract or not end or end <= contract['since']:
        m.pop('derivatives', None)
        return
    held = m.get('derivatives') or {}
    if held.get('format') != FORMAT or held.get('contract') != contract['contract'] or held.get('spot') != contract['spot']:
        held = {}
    changed = pub.conn.execute(CHANGED_SQL, (a['key'], held['load'])).fetchone()[0] if held else None
    again = min(changed if changed is not None else end, held['through'] - AGAIN_S) // DAY * DAY if held else None
    # the page lays live candles over the files and asks the same of them: is one that is missing a hole, or a moment nobody traded in
    every = {'futures': wants_all(pub.conn, contract, 'asset_derivative_5m') is not None, 'spot': bool(contract['spot']) and wants_all(pub.conn, contract, 'asset_taker_5m') is not None}
    files, older, begins, short = {}, {}, dict(held.get('begins') or {}), {tf: [] for tf in board.STEPS}      # short: {timeframe: [its parts' rows, the newest first]}, for board.py
    keep = lambda tf, rows: short[tf].insert(0, rows) if tf in short else None   # noqa: E731
    of_file = lambda e: lambda: list(zip(*((pub.store.get_json(e['key'].split('/', 2)[2]) or {}).get(c, []) for c in COLUMNS)))   # noqa: E731

    def take(tf, name, entry):
        if name:
            files.setdefault(tf, {})[name] = entry
        else:
            older.setdefault(tf, []).append(entry)
    for tf, name, pid, step, lo, hi in parts(contract, end, timeframes, pub.months, parts_between, pub.older_of(a['key'])):
        old = next((e for e in entries_of(held, tf) if e['part'] == pid), None) if tf in (held.get('begins') or {}) else None
        if old and again >= hi and hi <= held['through']:       # a closed part nothing touched
            take(tf, name, old)
            keep(tf, of_file(old))
            continue
        start, kept = lo, []
        if old and again > lo:
            doc = pub.store.get_json(old['key'].split('/', 2)[2])
            if doc and doc.get('columns') == COLUMNS:
                start = again // step * step
                kept = [r for r in zip(*(doc[c] for c in COLUMNS)) if r[0] < start]
        rows = kept + rows_of(pub.conn, a['key'], contract, step, start, hi)
        if not rows:
            continue
        first = {c: next((r[0] for r in rows if r[i] is not None), None) for i, c in enumerate(COLUMNS) if i}
        begins[tf] = {c: min(t for t in (first[c], begins.get(tf, {}).get(c)) if t is not None) for c in first if first[c] is not None or c in begins.get(tf, {})}
        paid = pub.conn.execute(PAID_SQL, (contract['key'], lo - DAY, hi)).fetchall()      # and the day before: what was paid last at the first candle
        pub.read_rows += len(rows)
        body, sha = encode(doc_of(a['code'], tf, pid, rows, paid, every))
        key = pub.store_file(old, f"deriv/{a['code'].replace(':', '/')}/{tf}-{pid}.{sha}.json.gz", body, sha)
        take(tf, name, {'key': key, 'sha256': sha, 'bytes': len(body), 'rows': len(rows), 'part': pid, 'from': iso(lo), 'to': iso(hi)})
        keep(tf, lambda last=rows[-board.length(step):]: last)   # its last rows alone: a coin's every part at once would be 60 MB
    contract_rows = {tf: board.columns_of(COLUMNS, board.newest(tf, end, short[tf])) for tf in board.STEPS}
    settled = pub.conn.execute(PAID_SQL, (contract['key'], min(board.since(tf, end) for tf in board.STEPS) - DAY, end)).fetchall()
    files['board'] = {'all': board.write(pub, a, (held.get('files', {}).get('board') or {}).get('all'),
                                         board.doc_of(a['code'], every, end, board.candles(pub, a['key'], end), contract_rows, paid_of(settled)), encode)}
    m['derivatives'] = {'format': FORMAT, 'board': board.FORMAT, 'contract': contract['contract'], 'venue': contract['venue'], 'spot': contract['spot'], 'load': contract['load'],
                        'since': contract['since'], 'through': end, 'files': files, 'depth': sorted(pub.older_of(a['key'])), 'older': older, 'begins': begins}


def differences(conn, store, a, m, contract):
    """The published files against the database, candle by candle -> what differs."""
    held, code = m.get('derivatives'), a['code']
    if not held or not contract:
        return [] if bool(held) == bool(contract) else [f'{code} derivatives: ' + ('files without a contract' if held else 'a contract without files')]
    out = []
    steps = {DAILY: DAY, '5m': 300, '15m': 900, '30m': 1800, '1h': 3600, '4h': 14400}
    for tf in held['files']:
        for e in entries_of(held, tf):
            doc = store.get_json(e['key'].split('/', 2)[2])
            if tf == 'board':
                out += board_differences(conn, a, contract, doc)
                continue
            lo, hi = (int(dt.datetime.fromisoformat(e[k]).timestamp()) for k in ('from', 'to'))
            want = rows_of(conn, a['key'], contract, steps[tf], lo, hi)
            got = [tuple(r) for r in zip(*(doc[c] for c in COLUMNS))] if doc else None
            if got != want:
                out.append(f"{code} derivatives {tf} {e['part']}: " + ('the file is not in the bucket' if got is None else f'{len(got)} candles published, {len(want)} in the database, not the same'))
    return out


def board_differences(conn, a, contract, doc):
    """The short file (board.py) against the database: the contract's rows and the coin's own candles of every timeframe."""
    if not doc:
        return [f"{a['code']} board: the file is not in the bucket"]
    out, end = [], doc['through']
    for tf, step in board.STEPS.items():
        lo = max(board.since(tf, end), contract['since'] // step * step)
        got = {'contract': [tuple(r) for r in zip(*(doc['contract'][tf][c] for c in COLUMNS))], 'candles': [tuple(r) for r in zip(*(doc['candles'][tf][c] for c in board.CANDLES))]}
        want = {'contract': rows_of(conn, a['key'], contract, step, lo, end), 'candles': conn.execute(board.CANDLES_SQL, (a['key'], tf, board.since(tf, end))).fetchall()}
        out += [f"{a['code']} board {tf} {k}: {len(got[k])} rows published, {len(want[k])} in the database, not the same" for k in got if got[k] != [tuple(r) for r in want[k]]]
    return out
