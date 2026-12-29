"""EXEC-INDICATOR-BOARD stage 2 (the user 2026-12-29: "Pakai cara B"): the short file of a coin, for the Indicators tab of the Strategy Monitor.

A table of eleven coins that opened what a chart opens with would read 44 MB. This is one file for each coin with a perpetual contract, about 0.25 MB: the newest candles
of five timeframes and the contract's rows on them, the very rows of the files it stands beside, so a cell reads what a chart reads. A page that needs more (an average of
200 candles) opens those.

  deriv/{CLASS}/{CODE}/board-all.<sha>.json.gz   {"candles": {timeframe: {t, o, h, l, c, v}}, "contract": {timeframe: {derivatives.py COLUMNS}}, "paid", "every", "through"}

The manifest names it as `derivatives.files.board.all`. It is written with the contract's files (once a day, and when Binance's file of the day corrects them), its candles also
when they alone changed.
"""
import datetime as dt

DAY = 86400
FORMAT = 1                                                     # the form of the file; a change writes every coin's again
STEPS = {'5m': 300, '15m': 900, '1h': 3600, '4h': 14400, '1D': DAY}      # the timeframes a column can have
# candles before a cell: what the indicators need for the figure a chart shows, measured 2026-12-29 on 5,000 hours of BTC: 300 for every column as it is first set, 400 for EDGE
# Stochastic; the percentiles ask 300
CELL = 400
# and of 5 minutes at least the 3 days the trap is counted over (derivatives.py HELD_S): the page counts today's from them, or it would ask the live service for 3 days more of every coin.
# Two candles more: what opened in the first one is known only beside the one before it (terminal app/lab/board/coin.ts `short`)
HELD = 3 * DAY + 2 * 300
CANDLES = ('t', 'o', 'h', 'l', 'c', 'v')
CANDLES_SQL = """SELECT extract(epoch FROM bar_time)::bigint, open, high, low, close, volume FROM asset_price
WHERE asset_key = %s AND timeframe = %s AND bar_time >= to_timestamp(%s) ORDER BY bar_time"""


def length(step):
    """The candles of a timeframe: a cell's own, and a day of them more, since the tab's map of 24 hours reads a cell at each."""
    return max(CELL + DAY // step, HELD // step)


def since(tf, end):
    return end - length(STEPS[tf]) * STEPS[tf]


def columns_of(names, rows):
    return {n: [r[i] for r in rows] for i, n in enumerate(names)}


def candles(pub, asset_key, end):
    return {tf: columns_of(CANDLES, pub.rows(CANDLES_SQL, (asset_key, tf, since(tf, end)))) for tf in STEPS}


def newest(tf, end, parts):
    """The rows of `tf` from `since` on, from its parts, the newest first: [a function that gives a part's rows]. An older part is read only where the newer ones begin too late."""
    out, lo = [], since(tf, end)
    for rows in parts:
        out = [r for r in rows() if r[0] >= lo] + out
        if out and out[0][0] <= lo:
            break
    return out


def write(pub, a, old, doc, encode):
    """Uploads the file unless its bytes are the ones published -> its entry in the manifest."""
    body, sha = encode(doc)
    key = pub.store_file(old, f"deriv/{a['code'].replace(':', '/')}/board-all.{sha}.json.gz", body, sha)
    iso = lambda t: dt.datetime.fromtimestamp(t, dt.timezone.utc).isoformat()   # noqa: E731
    return {'key': key, 'sha256': sha, 'bytes': len(body), 'rows': sum(len(c['t']) for c in doc['contract'].values()), 'part': 'all',
            'from': iso(min(since(tf, doc['through']) for tf in STEPS)), 'to': iso(doc['through'])}


def doc_of(code, every, through, own, contract, paid):
    return {'schema_version': 1, 'dataset': 'board', 'format': FORMAT, 'ticker': code, 'every': every, 'through': through, 'candles': own, 'contract': contract, 'paid': paid}


def candles_anew(pub, a, m, encode):
    """The coin's own candles changed and its contract did not: the same file with the new ones."""
    files = (m.get('derivatives') or {}).get('files') or {}
    old = (files.get('board') or {}).get('all')
    doc = old and pub.store.get_json(old['key'].split('/', 2)[2])
    if doc:
        files['board'] = {'all': write(pub, a, old, {**doc, 'candles': candles(pub, a['key'], doc['through'])}, encode)}
