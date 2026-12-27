"""EXEC UD664 (the user 2026-12-26: "saya tidak mau membuat indikator ini publik in terms of how we visualize it"; "kalau
bubble-nya keluar ke bawah, maka barnya hijau ke atas. Begitupun sebaliknya"; "di indikator edge volatile ini ada dua opsi,
mau display as is atau mendisplay as suhu pasar"; go: "Bangun sekarang"): what EDGE Volatile's display "Market temperature" shows, computed here so that the
page is given bars and nothing they come from.

The file `volatile-levels` of the family volatile/, content-keyed as a page's files are and indexed in state.json `volatile`;
terminal-api presigns it for the EDGE gateway only, and edge-bff reads it and answers from it (app/volatile.py), never the file:
  d, up, dn, n   per market session: the share (%) of the liquid stocks below their band (up: oversold) and above it (dn:
                 overbought), and how many liquid stocks were measured
  tickers        {ticker: {"from": first session measured, "v": [index in d, level, ...]}}: every stock's sessions outside
                 its band, the level 1..5, + below the band (oversold), - above it (overbought); a session left out is 0

The band is the Terminal's own (apps/edge-bff/terminal/src/calc/indicators.ts alpha_volatile at its defaults): the close less its
EMA, against the average of that distance and two population standard deviations; tests/volatile_fixture.json, written from that
formula, holds the two equal (tests/test_volatile.py here, tests/calc/volatile_served.test.ts there). It is computed while the
`price` file is built, from the rows that file holds: nothing more is read from the database."""
from __future__ import annotations

import hashlib
import json
import math
import re
from datetime import date
from pathlib import Path

import restart

FILE = 'volatile-levels'
NAME = re.compile(r'volatile-(levels)')
SCHEMA = 1
CODE = hashlib.md5(Path(__file__).read_bytes()).hexdigest()
MAINTAINED_BY = ('daily', 'backfill', 'packs')      # the modes that build the `price` file, whose rows this is computed from
UNAVAILABLE = 'this run read no prices, or of too few stocks'
USES_PRICES = True                           # publisher.publish_page hands over this run's Heat
MA, LOOKBACK, WIDTH = 26, 100, 2.0          # DEFAULTS.alpha_volatile
EPS = 1e-10                                  # calc/indicators.ts PINE_EPS (IDX prices: its unit is 1)
# how far beyond the band, in standard deviations, a level starts: the quintiles of every session of a liquid stock outside its
# band, July 2018 to 23 December 2026 (51,892 of them). Constants, so a day already shown never changes its level
STEPS = (0.184, 0.429, 0.79, 1.46)
LIQUID_SESSIONS, LIQUID_VALUE = 20, 1e9      # a liquid stock: at least Rp 1 billion a session on average over 20 sessions
LEAST_STOCKS = 30                            # a session with fewer liquid stocks measured has no share


def excess(closes):
    """Per close: how far the distance stands beyond its band in standard deviations (+ above, - below, 0 inside), None before
    MA + LOOKBACK - 1 closes."""
    n, out = len(closes), [None] * len(closes)
    if n < MA + LOOKBACK - 1:
        return out
    ema, k = sum(closes[:MA]) / MA, 2 / (MA + 1)
    window, s, s2 = [], 0.0, 0.0              # the newest LOOKBACK distances (a ring), their sum and the sum of their squares
    for i in range(MA - 1, n):
        if i >= MA:
            ema = closes[i] * k + ema * (1 - k)
        d, at = closes[i] - ema, (i - MA + 1) % LOOKBACK
        if len(window) < LOOKBACK:
            window.append(d)
        else:
            old = window[at]
            s -= old
            s2 -= old * old
            window[at] = d
        s += d
        s2 += d * d
        if len(window) < LOOKBACK:
            continue
        mean, var = s / LOOKBACK, s2 / LOOKBACK - (s / LOOKBACK) ** 2
        if var < 1e-6 * max(1.0, abs(s2)):    # nearly flat (a suspended stock): the running sums are too coarse, summed anew
            s, s2 = math.fsum(window), math.fsum(x * x for x in window)
            mean = s / LOOKBACK
            var = math.fsum((x - mean) ** 2 for x in window) / LOOKBACK
        sd = math.sqrt(max(var, 0.0))
        over, under = d - (mean + WIDTH * sd), (mean - WIDTH * sd) - d
        out[i] = 0.0 if sd <= 0 or max(over, under) <= EPS else over / sd if over > under else -under / sd
    return out


def level(x):
    """The signed level of an excess: + oversold (below the band), - overbought (above it), 0 inside, None not measured."""
    if not x:
        return x if x is None else 0
    step = 1 + sum(abs(x) > q for q in STEPS)
    return step if x < 0 else -step


def days_apart(a, b):
    """Calendar days from ISO date a to b."""
    return (date.fromisoformat(b[:10]) - date.fromisoformat(a[:10])).days


class Heat:
    """Fed with each stock's rows as the `price` file is built (d, o, h, l, c, v; oldest first), then asked for the document."""

    def __init__(self):
        self.days, self.stocks = {}, {}       # date -> [liquid stocks, below, above]; ticker -> (first date, [(date, level)])

    def add(self, ticker, rows):
        levels = [level(x) for x in excess([float(r[4]) for r in rows])]
        value, traded, start = 0.0, [float(r[4]) * float(r[5] or 0) for r in rows], 0
        first, seen = None, []
        for i, r in enumerate(rows):
            # UD670: after a long suspension the 20 days of the liquidity start again (restart.py; by the calendar here: the
            # market's days are not read by this module)
            if i and days_apart(rows[i - 1][0], r[0]) > restart.GAP * 7 // 5:
                value, start = 0.0, i
            value += traded[i] - (traded[i - LIQUID_SESSIONS] if i - start >= LIQUID_SESSIONS else 0.0)
            lv = levels[i]
            if lv is None:
                continue
            first = first or r[0]
            if lv:
                seen.append((r[0], lv))
            if value >= LIQUID_VALUE * LIQUID_SESSIONS:
                day = self.days.setdefault(r[0], [0, 0, 0])
                day[0] += 1
                if lv:
                    day[1 if lv > 0 else 2] += 1
        if first:
            self.stocks[ticker] = (first, seen)

    def enough(self):
        """Whether some session has a share."""
        return any(v[0] >= LEAST_STOCKS for v in self.days.values())

    def doc(self):
        """(document, sessions, as_of); None when no session has enough stocks."""
        if not self.enough():
            return None
        known = {d for first, seen in self.stocks.values() for d, _ in [(first, 0), *seen]} | set(self.days)
        d = sorted(known)
        at = {x: i for i, x in enumerate(d)}
        cells = [self.days.get(x, (0, 0, 0)) for x in d]
        share = lambda k: [round(100 * c[k] / c[0], 2) if c[0] >= LEAST_STOCKS else None for c in cells]   # noqa: E731
        tickers = {t: {'from': first, 'v': [x for day, lv in seen for x in (at[day], lv)]}
                   for t, (first, seen) in sorted(self.stocks.items())}
        return ({'schema_version': SCHEMA, 'name': FILE, 'd': d, 'up': share(1), 'dn': share(2), 'n': [c[0] for c in cells],
                 'tickers': tickers}, len(d), d[-1])


def available(conn):
    return True


def busy(conn):
    return None                                # the price file has just been read whole


def stamp(conn, heat):
    """The code and what it gives: a run whose prices change no bar writes nothing."""
    made = heat.made = heat.doc()
    return [CODE, hashlib.sha256(json.dumps(made and made[0], separators=(',', ':')).encode()).hexdigest()]


def files(conn, names, lists, heat, stream=None, carry=None, previous=None, present=None, read=None):
    made = heat.made
    return ([(FILE, *made)] if made else []), [], None


def log_fields(files_):
    doc = files_[0][1]
    return {'as_of': doc['d'][-1], 'stocks': len(doc['tickers']), 'liquid': doc['n'][-1], 'oversold_pct': doc['up'][-1],
            'overbought_pct': doc['dn'][-1]}
