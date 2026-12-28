"""The paper account's arithmetic: sizes, the way through a candle, the result. No database, no clock, no network. What is assumed, always to the trade's disadvantage where a 5-minute candle leaves it open:

- In at the open of the first 5-minute candle after the decision; out at the stop or target when a candle touches it, the stop first when it touches both, and at the open when a candle opens past it.
- FEE_PCT per side for fees and slippage. Funding by the rate at each candle, on the position's value: a long pays a rate above zero.
- The risk is what is lost at the stop, both sides' costs included; the size follows from it, so a near stop means leverage. All positions together stay within max_leverage x the balance."""
import math

from ..checks import FEE_PCT

FEE, YEAR_S, STEP_S = FEE_PCT / 100, 365 * 86400, 300


class NotOpened(Exception):
    pass


def sign(side):
    return 1 if side == 'long' else -1


def sized(balance, risk_pct, entry, stop, in_use, max_leverage):
    """-> (quantity, risk in dollars, leverage). `in_use`: the value of the other open positions"""
    lost, room = abs(entry - stop) + FEE * (entry + stop), balance * max_leverage - in_use
    if balance <= 0:
        raise NotOpened('the balance is used up')
    if room <= 0:
        raise NotOpened(f'the open positions use the whole leverage of {max_leverage:g}x already')
    quantity = min(balance * risk_pct / 100 / lost, room / entry)
    if not (math.isfinite(quantity) and quantity * lost > 0):
        raise NotOpened('its stop and its risk give no size that can be traded')
    return quantity, quantity * lost, quantity * entry / balance


def past(side, price, stop, target):
    """whether a price is already where the trade would end"""
    d = sign(side)
    return 'stop' if d * (price - stop) <= 0 else 'target' if target is not None and d * (price - target) >= 0 else None


def through(side, stop, target, candle, first):
    """(exit, why) when the trade ends inside this closed candle, else None. `first`: it was entered at this candle's open"""
    d = sign(side)
    if not first:
        at_open = past(side, candle['open'], stop, target)
        if at_open:
            return candle['open'], 'gap' if at_open == 'stop' and candle['open'] != stop else at_open
    worst, best = (candle['low'], candle['high']) if d > 0 else (candle['high'], candle['low'])
    if d * (worst - stop) <= 0:
        return stop, 'stop'
    if target is not None and d * (best - target) >= 0:
        return target, 'target'
    return None


def funding(side, quantity, price, rate_pct_year):
    """what one candle of holding costs (above zero) or brings"""
    return 0.0 if rate_pct_year is None else sign(side) * quantity * price * rate_pct_year / 100 * STEP_S / YEAR_S


def result(side, quantity, entry, exit_, paid, risk):
    """-> (fees, dollars, R)"""
    fees = FEE * quantity * (entry + exit_)
    usd = sign(side) * quantity * (exit_ - entry) - fees - paid
    return fees, usd, usd / risk


def open_value(side, quantity, entry, price, paid):
    """what an open trade would give if it ended at `price` now"""
    return sign(side) * quantity * (price - entry) - FEE * quantity * (entry + price) - paid
