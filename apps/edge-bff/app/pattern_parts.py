"""What Pattern Scan does with a large result (app/pattern_scan.py, app/pattern_table.py): the pure functions, and the three jobs made of
them that run in a process of their own (app/aside.py; ERRORS M1713). The standard library and app/strict_json.py alone.

  scan    meta {tf, profile, previous_as_of, new_max, pack_bytes}, blob: the worker's answer, gzip (or plain JSON, meta.plain)
          -> meta {result: without its patterns and candles, patterns: how many, new, truncated, tickers}, blobs: the result as it is
             stored (gzip, without the candles), then each ticker's pack
  merge   meta {profile, key, extra}, blobs: stored results (gzip) -> meta {etag}, blob: {state: done, key, result} (gzip)
  rows    blob: one stored result -> meta {rows}: as the Screener's service takes them (short_rows)
Each meta holds answer_bytes too, the most a blob may be once inflated."""
import gzip
import hashlib
import json
import re
import sys
import zlib
from datetime import datetime, timezone

from .strict_json import dumps, frame, inflate_to, loads, unframe

TIMEFRAMES = ('1D', '4h', '1h', '15m')
DAILY = '1D'                                        # the timeframe read from the price file; every other one has an intraday-{tf} file
PROFILES = ('strict', 'loose')                      # also the scheduled scans' order: Strict first (CP72 (b): both)
CANDLE_TICKER = re.compile(r'[A-Z0-9][A-Z0-9.-]{0,19}')


def moment(text):
    """An ISO time (state.json finished_at, a result's published_at) as an aware datetime, or None."""
    if not isinstance(text, str):
        return None
    try:
        m = datetime.fromisoformat(text.replace('Z', '+00:00'))
    except ValueError:
        return None
    return m if m.tzinfo else m.replace(tzinfo=timezone.utc)


NEW_FIELDS = ('ticker', 'tf', 'id', 'type', 'dir', 'stage', 'textbook', 'close', 'breakout', 'target', 'invalidation',
              't_start', 't_seen', 't_complete', 't_confirmed')


def new_patterns(rows, as_of, previous_as_of):
    """The patterns of a scan new since the previous scan of the same timeframe and profile, whose newest bar was
    previous_as_of: newly confirmed (confirmed after it, still confirmed or already at its target) and newly forming
    (first seen after it, not confirmed, forming or awaiting its breakout). The engine is causal, so a pattern first seen
    or confirmed after that bar was not so in the previous scan. Without a previous scan, those of the newest bar
    (as_of). Bar keys compare as text (YYYY-MM-DD, YYYY-MM-DD HH:MM)."""
    def after(k):
        return isinstance(k, str) and (k > previous_as_of if previous_as_of else k >= (as_of or ''))
    out = []
    for r in rows:
        if not isinstance(r, dict):
            continue
        if r.get('t_confirmed') is not None:
            change = 'confirmed' if after(r['t_confirmed']) and r.get('stage') in ('confirmed', 'reached') else None
        else:
            change = 'forming' if r.get('stage') in ('forming', 'awaiting') and after(r.get('t_seen')) else None
        if change:
            out.append({'change': change, **{k: r.get(k) for k in NEW_FIELDS}})
    return out


def merged_result(profile, results):
    """One result of several timeframes' results (each the worker's one-timeframe result), in the page's order."""
    results = sorted(results, key=lambda r: TIMEFRAMES.index(next(iter(r['timeframes']))))
    engines = sorted({r.get('engine') for r in results if r.get('engine')})
    published = sorted((r.get('published_at') for r in results if r.get('published_at')), key=lambda x: moment(x) or datetime.min.replace(tzinfo=timezone.utc))
    return {'profile': profile, 'engine': engines[0] if len(engines) == 1 else ','.join(engines),
            'published_at': published[-1] if published else None,
            'timeframes': {tf: meta for r in results for tf, meta in r['timeframes'].items()},
            'patterns': [p for r in results for p in r.get('patterns', [])]}


def packs_of(candles, tf, most):
    """[(ticker, zlib of its JSON)] of a worker result's `candles` {tf: {ticker: pack}} (CP241); what is not of that form is left
    out (a worker before the change sends none), and so is a pack over `most` bytes: the chart then reads the published files."""
    packs = candles.get(tf) if isinstance(candles, dict) else None
    out = []
    for ticker, pack in (packs.items() if isinstance(packs, dict) else ()):
        if isinstance(pack, dict) and CANDLE_TICKER.fullmatch(str(ticker)):
            data = zlib.compress(json.dumps(pack, separators=(',', ':'), allow_nan=False).encode(), 6)
            if len(data) <= most:
                out.append((ticker, data))
    return out


def result_of(raw):
    """The one-timeframe result of a worker answer's JSON bytes ({state: done, key, result}), checked enough to store:
    one timeframe with its data version and as_of; ValueError otherwise."""
    answer = loads(raw)
    result = answer.get('result') if isinstance(answer, dict) else None
    tfs = result.get('timeframes') if isinstance(result, dict) else None
    if not isinstance(tfs, dict) or len(tfs) != 1 or next(iter(tfs)) not in TIMEFRAMES:
        raise ValueError('a stored result names one timeframe')
    meta = next(iter(tfs.values()))
    if not isinstance(meta, dict) or not re.fullmatch(r'[0-9a-f]{32}', str(meta.get('data_version'))) or not isinstance(meta.get('as_of'), str):
        raise ValueError('a stored result names its data version and its newest bar')
    if not isinstance(result.get('patterns'), list) or result.get('profile') not in PROFILES:
        raise ValueError('a stored result has its patterns and profile')
    return result


# the stages a condition can ask for (apps/screener-table/src/patterns.ts); a pattern that ended another way is no longer one to find
KEPT = ('forming', 'awaiting', 'confirmed', 'reached')
# the lines Pattern Scan's own chart draws (pattern_scan/src/model.ts DRAWN_LINES; tests/test_ai_screener.py compares them)
DRAWN = ('pole', 'upper', 'lower', 'neckline')


def shape_of(row):
    """What a pattern looks like on the chart (UD957): [its first bar, the bar it broke out on or None, [[role, bar, price, bar, price], ...]]."""
    at = lambda p: [p.get('t'), p.get('price')]  # noqa: E731
    return [row.get('t_start'), row.get('t_confirmed'), [[x['role'], *at(x.get('a') or {}), *at(x.get('b') or {})] for x in row.get('lines') or []
                                                         if isinstance(x, dict) and x.get('role') in DRAWN]]


def short_rows(result):
    """A stored result's patterns as the service takes them: [ticker, type, stage, breakout, target, to_breakout, age_bars, shape]."""
    return [[r.get('ticker'), r.get('type'), r.get('stage'), r.get('breakout'), r.get('target'), r.get('to_breakout'), r.get('age_bars'), shape_of(r)]
            for r in result.get('patterns') or [] if isinstance(r, dict) and r.get('stage') in KEPT]


def scan(meta, blobs):
    result = result_of(blobs[0] if meta.get('plain') else inflate_to(blobs[0], meta['answer_bytes']))
    (tf, facts), = result['timeframes'].items()
    if (tf, result['profile']) != (meta['tf'], meta['profile']):
        raise ValueError(f"the scan of {tf} {result['profile']} in place of the one asked, {meta['tf']} {meta['profile']}")
    packs = packs_of(result.pop('candles', None), tf, meta['pack_bytes'])                    # kept beside the result, never in it
    new = new_patterns(result['patterns'], facts['as_of'], meta['previous_as_of'])
    stored = gzip.compress(dumps(result), 6)
    count = len(result.pop('patterns'))
    return {'result': result, 'patterns': count, 'new': new[:meta['new_max']], 'found_new': len(new), 'tickers': [t for t, _ in packs]}, [stored, *(p for _, p in packs)]


def merge(meta, blobs):
    results = [loads(inflate_to(b, meta['answer_bytes'])) for b in blobs]
    raw = dumps({'state': 'done', 'key': meta['key'], 'result': merged_result(meta['profile'], results), **(meta['extra'] or {})})
    return {'etag': '"' + hashlib.sha256(raw).hexdigest() + '"'}, [gzip.compress(raw, 6)]


def rows(meta, blobs):
    return {'rows': short_rows(loads(inflate_to(blobs[0], meta['answer_bytes'])))}, []


JOBS = {'scan': scan, 'merge': merge, 'rows': rows}

if __name__ == '__main__':
    try:
        answer = JOBS[sys.argv[1]](*unframe(sys.stdin.buffer.read()))
    except ValueError as e:                              # what the job refuses: said to the asker, not a failure of this process
        answer = {'refused': str(e)[:300]}, []
    sys.stdout.buffer.write(frame(*answer))
