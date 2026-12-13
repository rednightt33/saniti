"""Algo pick research (brainstorm phase, the user 2026-12-13: "coba ANTM, INDY BULL", "Pakai container kamu").

Question: per ticker, does the buying of a broker group (foreign, domestic, or a "bandar" group found from the broker data
alone), together with technical conditions of the markup phase, predict that price reaches an upper barrier before a lower
one? Compared: the user's hand rule (close > EMA50, ADX > 40, +DI > -DI), L1 logistic, a depth-3 tree, XGBoost, CatBoost,
LightGBM. Everything is point-in-time: features use data up to day t, entry is day t+1's open, the bandar group is found
again every 21 sessions from the 250 sessions before, and each test year is predicted by models trained only on labels that
ended before it (purged, 20-session embargo). Hyperparameters are fixed in advance (no tuning), so every test year is
out of sample.

Input: the files of verification/backtest/lookahead/export.sh (read-only pgweb) for each ticker, plus IHSG's daily prices.
  python research.py DATA_DIR ANTM INDY BULL
"""
import json, sys, warnings
import numpy as np, pandas as pd
warnings.filterwarnings('ignore')

H = 20            # barrier horizon, sessions
K = 1.0           # barrier width in sigma * sqrt(H)
GROUP_EVERY, GROUP_LOOK = 21, 250
TEST_YEARS = [2021, 2022, 2023, 2024, 2025, 2026]


def load(d, t):
    p = json.load(open(f'{d}/{t}/px.json')); px = pd.DataFrame(p['rows'], columns=p['columns'])
    px['date'] = pd.to_datetime(px.date); px = px.set_index('date').astype(float)
    b = json.load(open(f'{d}/{t}/br.json')); br = pd.DataFrame(b['rows'], columns=b['columns'])
    br = br[br.market_board == 'Regular']                        # the regular board (nego crossings left out)
    br['date'] = pd.to_datetime(br.trade_date)
    for c in ['buy_value', 'sell_value']: br[c] = br[c].astype(float)
    br['net'] = br.buy_value - br.sell_value
    return px, br


def ema(s, n): return s.ewm(span=n, adjust=False, min_periods=n).mean()


def adx(px, n=14):
    h, l, c = px.high, px.low, px.close
    up, dn = h.diff(), -l.diff()
    pdm = np.where((up > dn) & (up > 0), up, 0.0); mdm = np.where((dn > up) & (dn > 0), dn, 0.0)
    tr = pd.concat([h - l, (h - c.shift()).abs(), (l - c.shift()).abs()], axis=1).max(axis=1)
    atr = tr.ewm(alpha=1 / n, adjust=False, min_periods=n).mean()
    pdi = 100 * pd.Series(pdm, index=px.index).ewm(alpha=1 / n, adjust=False).mean() / atr
    mdi = 100 * pd.Series(mdm, index=px.index).ewm(alpha=1 / n, adjust=False).mean() / atr
    dx = 100 * (pdi - mdi).abs() / (pdi + mdi)
    return dx.ewm(alpha=1 / n, adjust=False, min_periods=n).mean(), pdi, mdi, atr


def rolling_pct(s, n):
    """the share of the n earlier values below today's (point-in-time percentile)"""
    a = s.values; out = np.full(len(a), np.nan)
    for i in range(n, len(a)):
        w = a[i - n:i]; w = w[~np.isnan(w)]
        if len(w) >= n // 2 and not np.isnan(a[i]): out[i] = (w < a[i]).mean()
    return pd.Series(out, index=s.index)


def bandar_groups(nb, gross):
    """every GROUP_EVERY sessions: from the GROUP_LOOK sessions before, the brokers whose daily nets move with the
    broker that accumulated most (correlation > 0.3, at most 6), among the 20 most active. Uses no price or return."""
    dates = nb.index; groups = pd.Series([None] * len(dates), index=dates, dtype=object)
    cur = None
    for i in range(len(dates)):
        if i >= GROUP_LOOK and (i - GROUP_LOOK) % GROUP_EVERY == 0:
            w = nb.iloc[i - GROUP_LOOK:i]; g = gross.iloc[i - GROUP_LOOK:i].sum()
            top = g.sort_values(ascending=False).index[:20]
            w = w[top]; lead = w.sum().idxmax()
            cor = w.corr()[lead].drop(lead).sort_values(ascending=False)
            cur = [lead] + list(cor[cor > 0.3].index[:5])
        groups.iloc[i] = cur
    return groups


def features(px, br, ihsg):
    f = pd.DataFrame(index=px.index)
    c = px.close
    for n in (20, 50, 200): f[f'c_ema{n}'] = c / ema(c, n) - 1
    f['ema20_gt_50'] = (ema(c, 20) > ema(c, 50)).astype(float)
    a, pdi, mdi, atr = adx(px); f['adx'] = a; f['di_diff'] = pdi - mdi; f['atr_pct'] = atr / c
    d = c.diff(); g = d.clip(lower=0).ewm(alpha=1 / 14, adjust=False).mean(); l_ = (-d.clip(upper=0)).ewm(alpha=1 / 14, adjust=False).mean()
    f['rsi'] = 100 - 100 / (1 + g / l_)
    macd = ema(c, 12) - ema(c, 26); f['macd_hist'] = (macd - ema(macd, 9)) / c
    sd = c.rolling(20).std(); f['bb_width'] = 4 * sd / c.rolling(20).mean(); f['bb_width_pct'] = rolling_pct(f.bb_width, 252)
    f['atr_chg'] = atr / atr.shift(10) - 1
    f['don20'] = c / px.high.rolling(20).max().shift(1) - 1; f['don55'] = c / px.high.rolling(55).max().shift(1) - 1
    f['vol_rel'] = px.volume / px.volume.rolling(20).mean().shift(1)
    for n in (5, 20, 60): f[f'ret{n}'] = c.pct_change(n)
    f['from_52w_high'] = c / px.high.rolling(252).max() - 1
    ih = ihsg.close.reindex(px.index).ffill(); f['ihsg_ema50'] = ih / ema(ih, 50) - 1; f['ihsg_ret20'] = ih.pct_change(20)

    # broker flows (Rupiah, regular board), scaled by the 20-session average of the stock's traded value
    nb = br.pivot_table(index='date', columns='broker', values='net', aggfunc='sum').reindex(px.index).fillna(0.0)
    gross = br.assign(g=br.buy_value + br.sell_value).pivot_table(index='date', columns='broker', values='g', aggfunc='sum').reindex(px.index).fillna(0.0)
    has = br.groupby('date').size().reindex(px.index).notna()
    adv = (gross.sum(axis=1) / 2).where(has).rolling(20, min_periods=10).mean().shift(1)
    inv = br.groupby(['date', 'investor_type']).net.sum().unstack().reindex(px.index).fillna(0.0)
    grp = bandar_groups(nb, gross)
    bandar = pd.Series([nb.iloc[i][g].sum() if g else np.nan for i, g in enumerate(grp)], index=px.index)
    breadth = pd.Series([(nb.iloc[i][g] > 0).mean() if g else np.nan for i, g in enumerate(grp)], index=px.index)
    flows = {'foreign': inv.get('Foreign', 0.0), 'domestic': inv.get('Domestic', 0.0), 'bandar': bandar}
    for k, s in flows.items():
        s = s.where(has)
        f[f'{k}_1d'] = s / adv
        for n in (5, 20, 60): f[f'{k}_{n}d'] = s.rolling(n, min_periods=n // 2).sum() / adv
        f[f'{k}_1d_pct'] = rolling_pct(s, 120)
        # accumulation divergence: the group bought over 60 sessions while the price fell
        f[f'{k}_div60'] = f[f'{k}_60d'] * (-f.ret60)
    f['bandar_breadth'] = breadth
    # the bandar group's average buy price over 60 sessions (the closes weighted by the Rupiah it bought: lots would need
    # the broker basis), and the distance of today's close to it
    gbuy = br.assign(b=br.buy_value).pivot_table(index='date', columns='broker', values='b', aggfunc='sum').reindex(px.index).fillna(0.0)
    gb = pd.Series([gbuy.iloc[i][g].sum() if g else np.nan for i, g in enumerate(grp)], index=px.index)
    w = gb.rolling(60, min_periods=20).sum(); f['bandar_cost_dist'] = c / ((gb * c).rolling(60, min_periods=20).sum() / w) - 1
    f['accum_state'] = ((f.bandar_60d > 0) & (rolling_pct(f.bandar_60d, 250) > 0.7)).astype(float).where(f.bandar_60d.notna())
    return f, grp


def labels(px):
    """triple barrier from t+1's open: 1 when the upper barrier is hit first within H sessions, else 0; also the
    return at the exit (barrier or the H-th close) and the exit's index"""
    o, h, l, c = px.open.values, px.high.values, px.low.values, px.close.values
    sig = pd.Series(c, index=px.index).pct_change().ewm(span=20).std().values
    n = len(c); y = np.full(n, np.nan); ret = np.full(n, np.nan); ex = np.full(n, -1)
    for t in range(n - H - 1):
        e = o[t + 1]; w = K * sig[t] * np.sqrt(H)
        if not (e > 0 and w > 0): continue
        up, dn = e * (1 + w), e * (1 - w)
        for j in range(t + 1, t + 1 + H):
            if h[j] >= up and l[j] <= dn: y[t], ret[t], ex[t] = 0, -w, j; break   # both in a day: the worse
            if h[j] >= up: y[t], ret[t], ex[t] = 1, w, j; break
            if l[j] <= dn: y[t], ret[t], ex[t] = 0, -w, j; break
        else: y[t], ret[t], ex[t] = 0, c[t + H] / e - 1, t + H
    exd = [px.index[j] if j >= 0 else pd.NaT for j in ex]
    return pd.DataFrame({'y': y, 'ret': ret, 'exit': exd}, index=px.index)


def models():
    from sklearn.linear_model import LogisticRegression
    from sklearn.pipeline import make_pipeline
    from sklearn.preprocessing import StandardScaler
    from sklearn.impute import SimpleImputer
    from sklearn.tree import DecisionTreeClassifier
    from xgboost import XGBClassifier
    from catboost import CatBoostClassifier
    from lightgbm import LGBMClassifier
    imp = lambda m: make_pipeline(SimpleImputer(strategy='median'), m)
    return {
        'Lasso logistic': lambda: make_pipeline(SimpleImputer(strategy='median'), StandardScaler(), LogisticRegression(l1_ratio=1.0, C=0.05, solver='saga', max_iter=5000)),
        'Decision tree': lambda: imp(DecisionTreeClassifier(max_depth=3, min_samples_leaf=60, random_state=0)),
        'XGBoost': lambda: XGBClassifier(n_estimators=200, max_depth=3, learning_rate=0.03, subsample=0.8, colsample_bytree=0.7, min_child_weight=20, reg_lambda=5, verbosity=0, random_state=0),
        'CatBoost': lambda: CatBoostClassifier(iterations=300, depth=4, learning_rate=0.03, l2_leaf_reg=10, verbose=0, random_seed=0),
        'LightGBM': lambda: LGBMClassifier(n_estimators=200, num_leaves=7, learning_rate=0.03, subsample=0.8, subsample_freq=1, colsample_bytree=0.7, min_child_samples=40, reg_lambda=5, verbose=-1, random_state=0),
    }


def trades(sig, lab):
    """take a signal, hold to its exit, then the next signal after it: non-overlapping trades"""
    out = []; nxt = pd.Timestamp.min
    for t in np.where(sig)[0]:
        if lab.index[t] <= nxt or np.isnan(lab.ret.iloc[t]): continue
        out.append(lab.ret.iloc[t]); nxt = lab.exit.iloc[t]
    return np.array(out)


FLOW_PREFIX = ('foreign_', 'domestic_', 'bandar_', 'accum_state')


def shift_p(sig, ev, stat, n=2000, seed=0):
    """block-preserving chance test: the signal series shifted round the test period by a random offset keeps how the
    signals cluster; p = the share of shifts whose statistic is at least the real one"""
    rng = np.random.default_rng(seed); s = sig.values; real = stat(s)
    if np.isnan(real): return np.nan
    sims = [stat(np.roll(s, rng.integers(H, len(s) - H))) for _ in range(n)]
    return float(np.mean([x >= real for x in sims if not np.isnan(x)]))


def run(d, t, ihsg):
    from sklearn.metrics import roc_auc_score
    px, br = load(d, t)
    px = px[px.index <= br.date.max()]
    f, grp = features(px, br, ihsg); lab = labels(px)
    data = f.join(lab); data = data[data.index >= '2019-01-01']
    cols = list(f.columns)
    tech = [c for c in cols if not c.startswith(FLOW_PREFIX)]; flow = [c for c in cols if c.startswith(FLOW_PREFIX)]
    sets = {name: cols for name in models()}
    sets['XGBoost technical only'] = tech; sets['XGBoost flow only'] = flow
    mk_all = dict(models()); mk_all['XGBoost technical only'] = mk_all['XGBoost']; mk_all['XGBoost flow only'] = mk_all['XGBoost']
    preds = {m: pd.Series(np.nan, index=data.index) for m in mk_all}; signals = {m: pd.Series(False, index=data.index) for m in mk_all}
    shap_acc = []
    for yr in TEST_YEARS:
        te = data[(data.index.year == yr) & data.y.notna()]
        if te.empty: continue
        start = data.index.get_loc(te.index[0]); emb = data.index[max(0, start - H)]
        tr = data[data.y.notna() & (data.exit < emb)]       # purged: labels end before the test year, with an embargo of H sessions
        for name, mk in mk_all.items():
            fc = sets[name]
            m = mk(); m.fit(tr[fc], tr.y.astype(int))
            p_tr = m.predict_proba(tr[fc])[:, 1]; thr = np.quantile(p_tr, 0.8)   # the top 20% by the training data
            p = m.predict_proba(te[fc])[:, 1]
            preds[name].loc[te.index] = p; signals[name].loc[te.index] = p >= thr
            if name == 'XGBoost':
                import xgboost as xgb
                sv = m.get_booster().predict(xgb.DMatrix(te[cols]), pred_contribs=True)[:, :-1]
                shap_acc.append(np.abs(sv).mean(axis=0))
    ev = data[data.y.notna() & (data.index.year >= TEST_YEARS[0])]
    base_y, base_ret = ev.y.mean(), ev.ret.mean()
    rule = (ev.c_ema50 > 0) & (ev.adx > 40) & (ev.di_diff > 0)
    rule_acc = rule & (ev.accum_state == 1)
    rows = []
    hit = lambda s: ev.y.values[s.astype(bool)].mean() if s.sum() else np.nan
    def add(name, sig, auc=np.nan):
        sr = sig.reindex(ev.index).fillna(False).astype(bool); s = sr.values
        tr_ = trades(s, ev)
        rows.append({'model': name, 'auc': auc, 'signal_days': int(s.sum()), 'hit': ev.y[s].mean() if s.sum() else np.nan,
                     'avg_ret_signal_days': ev.ret[s].mean() if s.sum() else np.nan,
                     'trades': len(tr_), 'trade_win': (tr_ > 0).mean() if len(tr_) else np.nan,
                     'trade_avg': tr_.mean() if len(tr_) else np.nan, 'trade_sum': tr_.sum() if len(tr_) else 0.0,
                     'p_hit': shift_p(sr, ev, hit) if 0 < s.sum() < len(s) else np.nan})
    add('All days (baseline)', pd.Series(True, index=ev.index))
    add('Rule EMA50+ADX40+DI', rule)
    add('Rule + bandar accumulating', rule_acc)
    for name in mk_all:
        p = preds[name].reindex(ev.index)
        add(name, signals[name], roc_auc_score(ev.y, p))
    tab = pd.DataFrame(rows)
    imp = pd.Series(np.mean(shap_acc, axis=0), index=cols).sort_values(ascending=False) if shap_acc else None
    # per test year: AUC of each model (stability)
    yr_auc = {}
    for name in models():
        p = preds[name].reindex(ev.index)
        yr_auc[name] = {y: round(roc_auc_score(ev.y[ev.index.year == y], p[ev.index.year == y]), 3) for y in TEST_YEARS
                        if (ev.index.year == y).sum() > 30 and ev.y[ev.index.year == y].nunique() == 2}
    last = [g for g in grp if g][-1]
    return tab, imp, yr_auc, base_y, base_ret, last, len(ev), ev.index[0].date(), ev.index[-1].date()


if __name__ == '__main__':
    d = sys.argv[1]
    ih = json.load(open(f'{d}/ihsg.json')); ihsg = pd.DataFrame(ih['rows'], columns=ih['columns'])
    ihsg['date'] = pd.to_datetime(ihsg.date); ihsg = ihsg.set_index('date').astype(float)
    pd.set_option('display.width', 200); pd.set_option('display.max_columns', 20)
    for t in sys.argv[2:]:
        tab, imp, yr_auc, by, bret, last, n, a, b = run(d, t, ihsg)
        print(f'\n===== {t}: {n} test days {a}..{b}; base hit rate {by:.3f}, base avg return {bret:+.4f}; bandar group now {last}')
        print(tab.round(3).to_string(index=False))
        print('AUC per test year:'); print(pd.DataFrame(yr_auc).round(3).to_string())
        if imp is not None: print('XGBoost top features (mean |SHAP|):'); print(imp.head(10).round(4).to_string())
