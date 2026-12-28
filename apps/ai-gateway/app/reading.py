"""Figures as a person writes them, and one figure out of a sheet."""
import re
from decimal import Decimal

from .checks import PRICE

UNIT = {'m': 60, 'h': 3600, 'D': 86400, 'W': 604800}


def plain(v, digits=6):
    """a figure as a person writes it, never 3.79e-06"""
    return format(Decimal(f'{v:.{digits}g}'), 'f')


def seconds_of(tf):
    n, unit = re.fullmatch(r'(\d+)([mhDW])', tf).groups()
    return int(n) * UNIT[unit]


def value_of(frame, indicator, output):
    """(value, percentile) of one figure in a frame of a sheet; None: it has no such reading now. Of a price line it is how far the price stands from it in %, of a running sum its change over 20 candles, of a flag 1 or 0"""
    if indicator == PRICE:
        return frame['candle']['close'], None
    r = (frame['readings'].get(indicator) or {}).get(output)
    v = r and {'line': r.get('away'), 'running': r.get('change'), 'compound': r.get('change'), 'flag': 1 if r.get('on') else 0}.get(r['kind'], r.get('v'))
    return None if v is None else (v, r.get('pct'))
