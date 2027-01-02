"""EDGE's calculator for a test of a trading rule. Plain Python 3, nothing to install. It goes in, goes out, counts costs and judges as EDGE does when it counts a rule for its launch, so that what holds here is measured
with the same measure there. The address register_experiment gives holds this file; save it as edge_stat.py beside your own code:

    import edge_stat as es
    b, fine = es.candles('BTC.csv'), es.candles('BTC_5m.csv')   # a file of register_experiment, and the one of the same address with &fine=1
    met = [z is not None and z > 2 for z in b['dv_ls_zscore.z']]    # yours: whether all of your rule is true at the close of each candle
    T = es.trades(b, es.newly(met), 'short', stop_atr=2, target_atr=5, hours=48, fine=fine)
    row = es.figures('CRYPTO:BTC', T, es.without(b, 'short', stop_atr=2, target_atr=5, hours=48, fine=fine))
    print(es.said(row))                                         # MET or NOT MET, and why
    es.write('figures.json', {'A': [row]}, 'what was seen, and what speaks against it')        # a list of rows a rule, one for each coin; then send the file

R is what a trade made after costs, divided by what it would have lost at its stop, costs included. A launch is judged in R, each coin by itself. What is not in it: how you read your indicators, and funding, which EDGE does not count either.
How EDGE counts, and this file with it:
- A condition by percentile or sd compares a value with the OTHERS of its window: standing() gives it. A rank that counts the value among itself misses one candle in five at "below 5" of 100: a rule on 11 coins had 181 trades where EDGE counts 211.
- A rule goes in when it BECOMES true at a close, not at every candle while it stays true (newly).
- In at the next open; stop and target are laid from that price, in ATR of the candle that closed, and no stop is nearer than what going in and out costs.
- Out at the stop or the target when a candle touches it, the stop first when one candle touches both, and at the open when a candle opens beyond it; else at the end of `hours`.
- Trades stack: a new signal goes in while an older trade is open, unless the rule says one_at_a_time. count_entry always counts one at a time: give one_at_a_time=True to compare with it.
- A trade whose end is not in the candles yet is left out.
- As far back as EDGE has 5-minute candles, a year at most, it goes in one 5-minute candle after the close and follows the trade on those (fine). Without them trades come out otherwise, those of a 15-minute rule most of all: one of them made +0.88 R a
  trade by its own candles and +0.68 R by EDGE's count. On 1h and 4h a few trades differ."""
import bisect
import csv
import json
import math

FEE_PCT = .1                                                # per side, fees and slippage
LEAST_REWARD = 1.2                                          # a target stands at least so many times as far away as the stop
LEAST_ABOVE = 80                                            # so many percent of the 90% interval are above 0 at least
LEAST_CI = 5                                                # trades below which no interval is given
Z, Z90 = 1.959964, 1.644854                                 # of a 95% and of a 90% interval
FINE_S = 300


def student(n, z=Z):
    """how many standard errors an interval reaches with n degrees of freedom, where it reaches z with many (Student's t by Cornish-Fisher; within .01 from n = 4 on)"""
    return z + (z**3 + z) / (4 * n) + (5 * z**5 + 16 * z**3 + 3 * z) / (96 * n**2) + (3 * z**7 + 19 * z**5 + 17 * z**3 - 15 * z) / (384 * n**3)


def above_zero(mean, low):
    """the percent of an interval around `mean`, from `low` on, that is above 0"""
    high = 2 * mean - low
    return 100 if low > 0 else 0 if high <= 0 else 100 * high / (high - low)


def interval(n, total, squares):
    """{trades, mean, low, high, above} of n trades, from their sum and the sum of their squares: the average with its 90% interval, and how many percent of that are above 0. None where there are too few"""
    mean = total / n if n else None
    wide = student(n - 1, Z90) * (max(0, squares - n * mean * mean) / (n - 1) / n)**.5 if n >= LEAST_CI else None
    low, high = (None, None) if wide is None else (mean - wide, mean + wide)
    return {'trades': n, 'mean': mean, 'low': low, 'high': high, 'above': None if wide is None else above_zero(mean, low)}


def lacking(x):
    """what an interval() is short of the least figures a launch asks for: [(which of them, in words)]; empty: it meets them"""
    if x['low'] is None:
        return [('trades', f'{x["trades"]} trade{"s" * (x["trades"] != 1)}, too few for an interval ({LEAST_CI} at least)' if x['trades'] < LEAST_CI else 'its 90% interval is not known')]
    if x['mean'] <= 0:
        return [('mean', 'the expectancy is not above 0')]
    return [('above', f'{math.floor(x["above"])}% of the interval is above 0, not {LEAST_ABOVE}%')] if x['above'] < LEAST_ABOVE else []


def _number(v):
    try:
        v = float(v)
    except (TypeError, ValueError):
        return None
    return v if math.isfinite(v) else None


def _seconds(v):
    from datetime import datetime, timezone
    d = datetime.fromisoformat(v.replace('Z', '+00:00'))
    return int((d if d.tzinfo else d.replace(tzinfo=timezone.utc)).timestamp())


def candles(path):
    """a file of register_experiment -> {'t': when each candle opened (seconds), and every other column by its name: open, high, low, close, volume, atr.atr, ...}, a list each, None where a field is empty"""
    with open(path, newline='') as f:
        rows = list(csv.reader(f))
    head, rows = rows[0], [r for r in rows[1:] if r]
    at = next(i for i, k in enumerate(head) if k in ('time', 't'))
    return {'t': [_seconds(r[at]) for r in rows], **{k: [_number(r[i]) for r in rows] for i, k in enumerate(head) if i != at}}


def standing(values, window):
    """how EDGE reads a condition by percentile or sd: where each value stands among the last `window` values that are there, the OTHERS only, itself not counted among them ->
    [{'above': the percent of the others that are lower, 'below': the percent of them that are lower or equal, 'sd': deviations from the mean of the window, itself included}], None where a candle has no value of its own or
    fewer than `window` came so far. "above percentile 95" is above > 95, "below percentile 5" is below < 5. The window is the indicator's own (100 or 300: list_indicators). A rank of pandas counts a value among itself, so its "below 5" of 100
    lets 4 candles in where EDGE lets 5"""
    values = [_number(v) for v in values]
    out, kept, order = [None] * len(values), [], []                     # the window as it came, and in order
    for i, x in enumerate(values):
        if x is None:
            continue
        kept.append(x)
        bisect.insort(order, x)
        if len(kept) > window:
            del order[bisect.bisect_left(order, kept[-window - 1])]
        if len(order) == window:
            last = kept[-window:]
            m = math.fsum(v - x for v in last) / window                 # from the distances to x: of sums in billions the spread would be lost
            sd = (max(0, math.fsum((v - x)**2 for v in last) / window - m * m))**.5
            out[i] = {'above': 100 * bisect.bisect_left(order, x) / (window - 1), 'below': 100 * (bisect.bisect_right(order, x) - 1) / (window - 1), 'sd': -m / sd if sd > 0 else 0.}
    return out


def newly(met):
    """`met`: of each candle whether the whole rule is true at its close (None: not known) -> the candles at whose close it became true: where EDGE goes in"""
    out, before, seen = [], False, False
    for i, on in enumerate(met):
        if on is not None:
            if on and not before and (seen or i):
                out.append(i)
            before, seen = bool(on), True
    return out


def _met(b, a, price, before, until):
    """(candle, price) an order goes in at, from candle a on; 'over': its time passed first; 'waits': the candles end before either"""
    up = 1 if price >= before else -1
    for k in range(a, len(b['t'])):
        if b['t'][k] >= until:
            return 'over'
        if up * (b['open'][k] - price) >= 0:
            return k, b['open'][k]
        if up * ((b['high'] if up > 0 else b['low'])[k] - price) >= 0:
            return k, price
    return 'waits'


def _inside(b, k, up, stop, goal, rising):
    """the candle an order went in at, somewhere between its open and its close: for the trade counts only what is certain to have come after, against it also what may have"""
    worst, best = (b['low'][k], b['high'][k]) if up > 0 else (b['high'][k], b['low'][k])
    if up * (worst - stop) <= 0 and (up * (b['open'][k] - stop) > 0 or up * (b['close'][k] - stop) <= 0):
        return stop
    return goal if up * ((best if (up > 0) == rising else b['close'][k]) - goal) >= 0 else None


def _out(b, j, a, p, up, stop, goal, rising, late=False):
    """the price a trade that went in at p in candle a ends at in candle j; None: it goes on"""
    o, worst, best = b['open'][j], (b['low'] if up > 0 else b['high'])[j], (b['high'] if up > 0 else b['low'])[j]
    if j == a and p != o:
        return _inside(b, j, up, stop, goal, rising)
    if j > a and (late or up * (o - stop) <= 0 or up * (o - goal) >= 0):
        return o
    return stop if up * (worst - stop) <= 0 else goal if up * (best - goal) >= 0 else None


def _followed(f, up, close, step, hours, place, order):
    """a trade on 5-minute candles: (price in, price out or None, when it was over); None: they do not hold its entry"""
    t = f['t']
    a = bisect.bisect_left(t, close + FINE_S)
    if not t or close < t[0] or a == len(t) or t[a] >= close + max(step, 2 * FINE_S):
        return None
    at = _met(f, a, *order) if order else (a, f['open'][a])
    if isinstance(at, str):
        return None, None, -math.inf if at == 'over' else math.inf
    a, p = at
    stop, goal = place(p)
    until = t[a] + hours * 3600
    if up * (p - stop) <= 0 or up * (goal - p) <= 0:
        return None, None, -math.inf
    for j in range(a, len(t)):
        late = t[j] >= until
        x = _out(f, j, a, p, up, stop, goal, order and order[0] >= order[1], late)
        if x is not None:
            return p, x, t[j] if late else t[j] + FINE_S
    return p, None, math.inf


def trades(b, at, side, stop_atr, target_atr, hours, one_at_a_time=False, fine=None, atr='atr.atr', stop_line=None, target_line=None, stop_gap_atr=0, target_gap_atr=0, order=None, within=1):
    """the trades of a rule that became true at the close of each candle of `at` (newly) -> [{'at': that close (seconds), 'over': when it ended, 'pct': what it made in percent, 'r': in R}], after costs.
    `atr`: the name of its column, or a list. `stop_line`, `target_line`: a price a candle (a swing, a VWAP), taken where it stands on its side of the price and nearer than the distance in ATR; `stop_gap_atr` beyond it, `target_gap_atr` before it.
    `order`: a price a candle at which an order waits for `within` candles, in place of going in at the next open"""
    t, up = b['t'], {'long': 1, 'short': -1}[side]
    if min(stop_atr, target_atr, hours) <= 0:
        raise ValueError('stop_atr, target_atr and hours are above 0')
    a_ = b[atr] if isinstance(atr, str) else atr
    step = min((y - x for x, y in zip(t, t[1:])), default=0)
    opens, hold, out, free = {x: i for i, x in enumerate(t)}, max(1, math.floor(hours * 3600 / step + .5)) if step else 1, [], -math.inf
    for k in at:
        close = t[k] + step
        i, width = opens.get(close), a_[k]
        if i is None or not width or one_at_a_time and close < free:
            continue
        now = b['close'][k] if order is None else order[k]
        if not now or now <= 0:
            continue
        waits = None if order is None else (now, b['close'][k], close + within * step)
        # where stop and target go: in ATR, no stop nearer than the costs, the target as many times farther; or at their line where that is nearer
        cost = now * 2 * FEE_PCT / 100
        wide = max(1, cost / (width * stop_atr))
        far, lined, room = {'stop': width * stop_atr * wide, 'target': width * target_atr * wide}, set(), True
        for kind, way, line, gap in (('stop', -up, stop_line, stop_gap_atr), ('target', up, target_line, target_gap_atr)):
            away = way * (line[k] - now) if line is not None and line[k] else 0
            there = max(cost, away + gap * width) if kind == 'stop' else away - gap * width
            if away > 0 and there < far[kind]:
                room = room and not (kind == 'target' and math.floor(100 * there / far['stop'] + .5) / 100 < LEAST_REWARD)
                far[kind] = there
                lined.add(kind)
        if not room:
            continue
        place = lambda p: ((now if 'stop' in lined else p) - up * far['stop'], (now if 'target' in lined else p) + up * far['target'])      # noqa: E731, B023
        got = _followed(fine, up, close, step, hours, place, waits) if fine else None
        if got is None:
            first = _met(b, i, *waits) if waits else (i, b['open'][i])
            if isinstance(first, str):
                got = None, None, -math.inf if first == 'over' else math.inf
            else:
                j, p = first
                stop, goal = place(p)
                if up * (p - stop) <= 0 or up * (goal - p) <= 0:
                    continue
                got, last = (p, None, math.inf), j + hold
                for q in range(j, min(last, len(t))):
                    x = _out(b, q, j, p, up, stop, goal, waits and waits[0] >= waits[1])
                    x = b['close'][q] if x is None and q == last - 1 else x
                    if x is not None:
                        got = p, x, t[q] + step
                        break
        p, x, over = got
        free = max(free, over)
        if x is not None:
            pct = 100 * (up * (x - p) - FEE_PCT / 100 * (x + p)) / p
            out.append({'at': close, 'over': over, 'pct': pct, 'r': math.floor(1000 * pct / (100 * abs(p - place(p)[0]) / p + 2 * FEE_PCT) + .5) / 1000})
    return out


def without(b, side, stop_atr, target_atr, hours, **more):
    """going in without the signal, at every candle there is, with the same stop, target and time: the trades. They are the same for every rule with that way out: count them once"""
    return trades(b, range(len(b['t'])), side, stop_atr, target_atr, hours, **more)


def _mean(rows, k):
    return sum(x[k] for x in rows) / len(rows) if rows else None


def figures(ticker, rows, base=()):
    """one coin of a rule as finish_experiment asks for it. `rows`: its trades; `base`: those without the signal"""
    n, won, lost = len(rows), [x['pct'] for x in rows if x['pct'] > 0], [x['pct'] for x in rows if x['pct'] <= 0]
    if not n:
        return {'ticker': ticker, 'trades': 0}
    two = lambda v: None if v is None else round(v, 4)      # noqa: E731
    low = {k: interval(n, sum(x[k] for x in rows), sum(x[k]**2 for x in rows))['low'] for k in ('pct', 'r')}
    return {'ticker': ticker, 'trades': n, 'average_r': two(_mean(rows, 'r')), 'ci_low_r': two(low['r']), 'without_signal_r': two(_mean(base, 'r')), 'win_rate_pct': two(100 * len(won) / n), 'average_net_pct': two(_mean(rows, 'pct')),
            'without_signal_pct': two(_mean(base, 'pct')), 'average_win_pct': two(sum(won) / len(won)) if won else None, 'average_loss_pct': two(sum(lost) / len(lost)) if lost else None, 'ci_low_pct': two(low['pct'])}


def judged(row):
    """what a row of figures() is short of: by the least figures a launch asks for, and by going in without the signal. Empty: it meets them all"""
    n, mean, low = row['trades'], row.get('average_r'), row.get('ci_low_r')
    if not n:
        return ['no trade']
    lacks = [w for _, w in lacking({'trades': n, 'mean': mean, 'low': low, 'above': None if low is None else above_zero(mean, low)})]
    return lacks + (['without_signal_r is not given'] if row.get('without_signal_r') is None else ['no better than without the signal'] * (mean <= row['without_signal_r']))


def said(row):
    lacks, n, low = judged(row), row['trades'], row.get('ci_low_r')
    if not n:
        return f'{row["ticker"]}: no trade'
    wide = '' if low is None else f', its 90% interval {low:+.2f} to {2 * row["average_r"] - low:+.2f} R, {math.floor(above_zero(row["average_r"], low))}% of it above 0 ({LEAST_ABOVE}% at least)'
    return f'{row["ticker"]}: {"NOT MET (" + "; ".join(lacks) + ")" if lacks else "MET"}: {row["average_r"]:+.2f} R a trade in {n}{wide}' + ('' if row.get('without_signal_r') is None else f'; without the signal {row["without_signal_r"]:+.2f} R')


def write(path, rules, note):
    """the file register_experiment asks for. `rules`: {the name of a rule: [a row of figures() for every coin of the experiment]}"""
    with open(path, 'w') as f:
        json.dump({'results': [{'rule': k, 'coins': rows} for k, rows in rules.items()], 'note': note}, f)
