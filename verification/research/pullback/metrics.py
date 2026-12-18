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
# the training data per timeframe (LOCK.json periods.train), its end, and the check part of the per-setup test (the last part
# of the training data, never used to search): see signals/pullback/SETUP_TEST_METHOD.md
TRAIN = {'1h': '2023-01-01', '4h': '2020-01-01', '1D': '2018-01-01'}
TRAIN_END = '2025-07-01'
SPLIT = {'1h': '2025-01-01', '4h': '2024-01-01', '1D': '2023-01-01'}
FINAL_MONTHS = 18          # the locked final period: July 2025 - December 2026
SLOTS, BOOT = 10, 2000     # capital: 10 equal positions of 10%; bootstrap draws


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


_KEYS = {}     # the bar keys of a stock's file, read once per (folder, stock, timeframe)


def intervals(S, ind, tf, end=TRAIN_END):
    """entry and exit time of each trade: the bar after the signal, and the deciding bar (label_v3.py w3_bars); the bars
    read end before `end` (the training data; the final test passes its own end)"""
    ent, ext, keys = [], [], {}
    for tk, key, bars in zip(S['_ticker'], S['_key'], S['_w3_bars']):
        if tk not in keys:
            if (ind, tk, tf) not in _KEYS: _KEYS[(ind, tk, tf)] = pd.read_csv(f'{ind}/{tk}_{tf}.csv.gz', usecols=['key'])['key'].to_numpy()
            k = _KEYS[(ind, tk, tf)]
            keys[tk] = k[k < end]
        kk = keys[tk]; t = int(np.searchsorted(kk, key))
        ent.append(kk[min(t + 1, len(kk) - 1)]); ext.append(kk[min(t + int(bars), len(kk) - 1)])
    return np.array(ent), np.array(ext)


def overlap(S, ent, ext, days):
    """trade overlap and capital: a trade overlaps another when their open periods meet; positions open on a trading day;
    every signal taken in entry order with SLOTS equal positions, a position busy until the close of its exit bar, a signal
    arriving with every slot busy rejected; capital use = the average share of slots in use per trading day"""
    n = len(S)
    ov = (ent[:, None] <= ext[None, :]) & (ent[None, :] <= ext[:, None]); np.fill_diagonal(ov, False)
    tk = S['_ticker'].to_numpy()
    same = ov & (tk[:, None] == tk[None, :])
    d0, d1 = np.array([x[:10] for x in ent]), np.array([x[:10] for x in ext])
    open_per_day = np.array([((d0 <= d) & (d1 >= d)).sum() for d in days])
    order = np.argsort(ent, kind='stable'); busy, taken = [], np.zeros(n, bool)
    for i in order:
        busy = [e for e in busy if e >= ent[i]]          # still open at this entry
        if len(busy) < SLOTS: busy.append(ext[i]); taken[i] = True
    used = np.array([((d0[taken] <= d) & (d1[taken] >= d)).sum() for d in days])
    r = S['_ret3'].to_numpy(float)
    return {'unique_dates': int(len(set(d0))), 'overlap%': round(100 * ov.any(1).mean(), 1), 'same_ticker_overlap%': round(100 * same.any(1).mean(), 1),
            'avg_concurrent': round(float(open_per_day.mean()), 2), 'max_concurrent': int(open_per_day.max()) if len(days) else 0,
            'rejection%': round(100 * (1 - taken.mean()), 1), 'capital_use%': round(100 * float(np.minimum(used, SLOTS).mean()) / SLOTS, 1),
            'taken_exp%': round(100 * float(r[taken].mean()), 2) if taken.any() else None}


def boot_ci(S, rng):
    """95% interval of the expectancy, resampling whole entry dates (signals of one day move together), and the effective
    sample size: the variance of one trade over the variance of the mean"""
    r = S['_ret3'].to_numpy(float); day = S['_key'].str[:10].to_numpy()
    u, inv = np.unique(day, return_inverse=True)
    sums = np.bincount(inv, weights=r); cnt = np.bincount(inv)
    means = np.array([sums[p].sum() / cnt[p].sum() for p in (rng.integers(0, len(u), len(u)) for _ in range(BOOT))])
    lo, hi = np.percentile(means, [2.5, 97.5])
    return round(100 * lo, 2), round(100 * hi, 2), round(float(r.var(ddof=1) / means.var(ddof=1)), 1) if means.var() > 0 else None


def robustness(S, tf, ind, market, rng, start=None, end=TRAIN_END, keys_end=None):
    """the confidence interval, the effective sample size, overlap and capital, the expectancy without the five best trades
    and the signals expected in the final period; over the training data unless a period is given (the final test). The
    trading days counted are start..end; a trade's exit is read on the bars before keys_end (default end), so a trade of the
    discovery part that closes in the check part keeps its true length."""
    import json
    start = start or TRAIN[tf]
    days = np.array([r[0] for r in json.load(open(f'{market}/IHSG/d1.json'))['rows']])
    days = days[(days >= start) & (days < end)]
    lo, hi, ess = boot_ci(S, rng)
    ent, ext = intervals(S, ind, tf, keys_end or end)
    r = np.sort(S['_ret3'].to_numpy(float))[::-1]
    per_month = len(S) / months_between(start, end)
    return {'exp_ci%': [lo, hi], 'ess': ess, **overlap(S, ent, ext, days),
            'exp_without_top5%': round(100 * r[5:].mean(), 2) if len(r) > 5 else None, 'final_signals_est': round(per_month * FINAL_MONTHS)}
