"""Strategy metrics of a set of signals under LOCK.json version 3 (the user 2026-12-18: "terapkan semua metrik itu untuk H1A
dulu"; the list agreed: win rate with its range, average win and loss, payoff, expectancy after costs, profit factor, alpha
expectancy, holding time, expectancy per day, signals per month, the longest losing streak, the maximum drawdown, the worst
trade, the share of the gains from the five best trades, the expectancy per year and the share of stocks above zero).
Each trade: entry at the open after the Candle A break, exit at the deciding close (2R or below risk), minus the 0.4% cost
(label_v3.py ret3). Drawdown and streaks take every signal in time order with the same size and add the results (signals
that overlap in time are not netted)."""
import math
import numpy as np
import pandas as pd

BARS_PER_DAY = {'1h': 6.99, '4h': 2.0, '1D': 1.0}     # measured on IHSG's bars (the training data)


def wilson(k, n, z=1.96):
    if n == 0: return (np.nan, np.nan)
    p = k / n; d = 1 + z * z / n; c = p + z * z / (2 * n); h = z * math.sqrt(p * (1 - p) / n + z * z / (4 * n * n))
    return (100 * (c - h) / d, 100 * (c + h) / d)


def metrics(S, tf, months=None):
    S = S[S['_ret3'].notna()]
    n = len(S)
    if n == 0: return {'n': 0}
    r = S['_ret3'].to_numpy(float); w = S['_works'].to_numpy(float)
    win, loss = r[w == 1], r[w == 0]
    lo, hi = wilson(int(w.sum()), n)
    gains, losses = r[r > 0].sum(), -r[r < 0].sum()
    hold = S['_w3_bars'].to_numpy(float) / BARS_PER_DAY[tf]
    exp = r.mean()
    order = np.argsort(S['_key'].to_numpy())
    rs = r[order]
    cum = np.cumsum(rs); dd = (np.maximum.accumulate(np.r_[0, cum])[1:] - cum).max()
    streak = best = 0
    for x in rs:
        streak = streak + 1 if x < 0 else 0; best = max(best, streak)
    top5 = np.sort(r)[::-1][:5]; top5 = top5[top5 > 0].sum()
    by_year = S.assign(_r=r).groupby(S['_key'].str[:4])['_r'].mean()
    st = S.assign(_r=r).groupby('_ticker')['_r'].agg(['mean', 'size']); st = st[st['size'] >= 3]
    out = {'n': n, 'win%': 100 * w.mean(), 'win_lo%': lo, 'win_hi%': hi,
           'avg_win%': 100 * win.mean() if len(win) else np.nan, 'avg_loss%': 100 * loss.mean() if len(loss) else np.nan,
           'payoff': (win.mean() / -loss.mean()) if len(win) and len(loss) and loss.mean() < 0 else np.nan,
           'exp%': 100 * exp, 'pf': gains / losses if losses > 0 else np.nan,
           'cmp_exp%': 100 * S['_c3_ret'].mean() if '_c3_ret' in S else np.nan,
           'alpha_exp%': 100 * (exp - S['_c3_ret'].mean()) if '_c3_ret' in S else np.nan,
           'hold_days': hold.mean(), 'exp_per_day%': 100 * exp / hold.mean() if hold.mean() > 0 else np.nan,
           'max_loss_streak': int(best), 'max_dd%': 100 * dd, 'worst%': 100 * r.min(),
           'top5_share%': 100 * top5 / gains if gains > 0 else np.nan,
           'exp_by_year%': {k: round(100 * v, 2) for k, v in by_year.items()},
           'stocks_pos%': 100 * (st['mean'] > 0).mean() if len(st) else np.nan}
    if months: out['per_month'] = n / months
    return {k: (round(v, 2) if isinstance(v, float) and not np.isnan(v) else (None if isinstance(v, float) else v)) for k, v in out.items()}


def months_between(a, b):
    a, b = pd.Timestamp(a), pd.Timestamp(b)
    return max(1e-9, (b - a).days / 30.44)
