"""Figures as a person writes them, and the conditions a decision itself carried before the alarms (EXEC-AI-TRADER, until 2026-12-28): the engine still waits for those of the newest decision."""
import re
from decimal import Decimal

from .checks import PRICE

UNIT = {'m': 60, 'h': 3600, 'D': 86400, 'W': 604800}
OPS = {'above': lambda was, now, level: now > level, 'below': lambda was, now, level: now < level,
       'crosses_above': lambda was, now, level: was is not None and was <= level < now, 'crosses_below': lambda was, now, level: was is not None and was >= level > now}
WORDS = {'above': 'above', 'below': 'below', 'crosses_above': 'crosses above', 'crosses_below': 'crosses below'}


def plain(v, digits=6):
    """a figure as a person writes it, never 3.79e-06"""
    return format(Decimal(f'{v:.{digits}g}'), 'f')


def seconds_of(tf):
    n, unit = re.fullmatch(r'(\d+)([mhDW])', tf).groups()
    return int(n) * UNIT[unit]


def value_of(frame, w):
    """(value, the close of the candle it is of) of the condition `w` in one frame of a sheet; None: the sheet has no such reading now. A running sum is read by its change over 20 candles, a flag
    as 1 or 0. A reading that comes late is of its own, earlier candle."""
    if w['indicator'] == PRICE:
        return frame['candle']['close'], frame['closed_at']
    r = (frame['readings'].get(w['indicator']) or {}).get(w['output'])
    if r is None:
        return None
    if w['of'] == 'percentile':
        v = r.get('pct')
    else:
        v = {'running': r.get('change'), 'compound': r.get('change'), 'flag': 1 if r.get('on') else 0}.get(r['kind'], r.get('v'))
    return None if v is None else (v, frame['closed_at'] - (r.get('late') or 0) * seconds_of(frame['tf']))


def said(w, names=None):
    """A condition in words: 'BTC 1h rsi crosses below 40'"""
    what = 'price' if w['indicator'] == PRICE else f'{w["indicator"]}.{w["output"]}' if w['output'] != w['indicator'] else w['indicator']
    return f'{w["ticker"].split(":")[1]} {w["timeframe"]} {what} {WORDS[w["op"]]} {plain(w["level"])}{"% of its 30 days" if w["of"] == "percentile" else ""}'
