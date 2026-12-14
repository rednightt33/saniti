"""XGBoost on BSPA trigger events, walk-forward, against rule-based BSPA picked the same way (the user 2026-12-14: "Bagaimana
kita bisa menerapkan XGBoost dalam case ini? ... silakan masuk ke mode extreme explore"). Rules fixed before the run.

Sample = every price action buy trigger (close(H) > high(H-1)) of every ticker; target = the 10-session return from the
open of H+1 after 0.4% cost (win = above 0); also 5 sessions. Features on H only (point in time):
  Broker Strength, 4 seats (Institutional/Retail x Foreign/Domestic): S50 / (50 x ADV20), its z against the 120 sessions
  before, its 5-session change / (50 x ADV20), below-band flag in the last 5 sessions, back-inside-band in the last 5;
  trend: close / SMA20, 50, 100, 200 - 1, ADX, +DI - -DI, ER20, Supertrend up, SMA20 > 50 > 200; momentum and volatility:
  returns 5, 20, 60, ATR%, distance from the 52-week high, volume / its 20-session average; market: IHSG / EMA50 - 1,
  IHSG 20-session return; the ticker's average daily traded value (log).
Walk-forward by year Y = 2022..2026: train on triggers whose 10 sessions end before Y, test on Y.
  POOLED  one XGBoost for all tickers (features are ticker-relative), fixed hyperparameters (depth 3, 300 trees, lr 0.03).
  TICKER  one XGBoost per ticker (same settings, min 150 training triggers).
  BSPA    the rule-based method: rules per ticker picked on triggers before Y (>= 20 signals, win > 60%, mean >= 0.33 x
          ATR% x sqrt(10)), taken on Y's triggers.
Selection in Y: POOLED and TICKER take a trigger when its predicted win probability is in the top 20% of the training
predictions (a threshold known before Y). Reported against every trigger of Y.
  python xgb_bspa.py DATA_DIR PA_ROWS_PKL OUT_DIR TICKER...
"""
import json, sys, os, warnings
import numpy as np, pandas as pd
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from research import adx
from fs_pa import supertrend_up
warnings.filterwarnings('ignore')
D, PA, OUT = sys.argv[1], sys.argv[2], sys.argv[3]; TICKERS = sys.argv[4:]
cls = {r[0]: r[3] for r in json.load(open(f'{D}/broker_profile.json'))['rows']}
ih = json.load(open(f'{D}/ihsg.json')); ihsg = pd.DataFrame(ih['rows'], columns=ih['columns'])
ihsg['date'] = pd.to_datetime(ihsg.date); ihsg = ihsg.set_index('date').close.astype(float)


SEATN = int(os.environ.get('XGB_SEATS', 0)); TOPB = []
if SEATN:
    tot = {}
    for t in TICKERS:
        b = json.load(open(f'{D}/{t}/br.json')); df = pd.DataFrame(b['rows'], columns=b['columns'])
        v = (pd.to_numeric(df.buy_value) + pd.to_numeric(df.sell_value)).groupby(df.broker).sum()
        for k, x in v.items(): tot[k] = tot.get(k, 0) + x
    TOPB = [k for k, _ in sorted(tot.items(), key=lambda kv: -kv[1])[:SEATN]]


def frame(t):
    b = json.load(open(f'{D}/{t}/br.json')); br = pd.DataFrame(b['rows'], columns=b['columns'])
    br['date'] = pd.to_datetime(br.trade_date)
    for c in ['buy_value', 'sell_value']: br[c] = pd.to_numeric(br[c]).fillna(0.0)
    br['net'] = br.buy_value - br.sell_value; br['cls'] = br.broker.map(cls)
    p = json.load(open(f'{D}/{t}/px.json')); px = pd.DataFrame(p['rows'], columns=p['columns'])
    px['date'] = pd.to_datetime(px.date); px = px.set_index('date').astype(float)
    px = px[px.index <= br.date.max()]; idx = px.index; c, h, l, o = px.close, px.high, px.low, px.open
    adv = (c * px.volume).rolling(20, min_periods=10).mean().shift(1)
    f = pd.DataFrame(index=idx)
    for g, gl in (('inst', 'Institutional-heavy'), ('ret', 'Retail-heavy')):
        for inv in ('Foreign', 'Domestic'):
            k = f'{g}{inv[0]}'
            S = br[(br.cls == gl) & (br.investor_type == inv)].groupby('date').net.sum().reindex(idx).fillna(0.0).rolling(50).sum()
            m = S.rolling(120).mean().shift(1); sd = S.rolling(120).std(ddof=0).shift(1); lo = m - sd
            f[f'bs_{k}'] = S / (50 * adv); f[f'bsz_{k}'] = (S - m) / sd; f[f'bsd_{k}'] = (S - S.shift(5)) / (50 * adv)
            f[f'bsbelow_{k}'] = ((S < lo) & (S < 0)).astype(float).shift(1).rolling(5).max()
            f[f'bsback_{k}'] = ((S.shift(1) < lo.shift(1)) & (S >= lo)).astype(float).rolling(6, min_periods=1).max()
    if TOPB:
        seat = br[br.broker.isin(TOPB)].assign(seat=lambda d: d.broker + '_' + d.investor_type.str[0])
        P = seat.pivot_table(index='date', columns='seat', values='net', aggfunc='sum').reindex(idx).fillna(0.0)
        for b_ in TOPB:
            for i_ in ('F', 'D'):
                k = f'{b_}_{i_}'; x = (P[k] if k in P.columns else pd.Series(0.0, index=idx)).rolling(50).sum()
                f[f'seat_{k}'] = x / (50 * adv); f[f'seatd_{k}'] = (x - x.shift(5)) / (50 * adv)
    for k in (20, 50, 100, 200): f[f'c_sma{k}'] = c / c.rolling(k).mean() - 1
    a, pdi, mdi, atr = adx(px); f['adx'] = a; f['di'] = pdi - mdi; f['atrp'] = atr / c
    f['er20'] = (c - c.shift(20)).abs() / c.diff().abs().rolling(20).sum()
    f['st_up'] = supertrend_up(h.values, l.values, c.values).astype(float)
    s20, s50, s200 = (c.rolling(k).mean() for k in (20, 50, 200)); f['sma_align'] = ((s20 > s50) & (s50 > s200)).astype(float)
    for k in (5, 20, 60): f[f'ret{k}'] = c.pct_change(k)
    f['from_hi'] = c / h.rolling(252, min_periods=120).max() - 1; f['vol_rel'] = px.volume / px.volume.rolling(20).mean().shift(1)
    ix = ihsg.reindex(idx).ffill(); f['ihsg_ema50'] = ix / ix.ewm(span=50, adjust=False).mean() - 1; f['ihsg_ret20'] = ix.pct_change(20)
    f['ladv'] = np.log10(adv)
    f['trig'] = c > h.shift(1)
    for k in (5, 10): f[f'y{k}'] = c.shift(-k) / o.shift(-1) - 1 - 0.004
    f['end10'] = pd.Series(idx, index=idx).shift(-10)
    f['ticker'] = t
    return f[f.trig & (idx >= '2019-01-01')]


F = pd.concat([frame(t) for t in TICKERS]); F = F[F.y10.notna()]; F = F.replace([np.inf, -np.inf], np.nan)
F['date'] = F.index; F = F.reset_index(drop=True)
FEATS = [c for c in F.columns if c not in ('trig', 'y5', 'y10', 'end10', 'ticker', 'date')]
DROP = os.environ.get('XGB_DROP', '')            # ablation: 'bs' drops the Broker Strength features, 'mkt' the IHSG ones
if DROP == 'bs': FEATS = [c for c in FEATS if not c.startswith('bs')]
if DROP == 'mkt': FEATS = [c for c in FEATS if not c.startswith('ihsg')]
if DROP == 'onlybs': FEATS = [c for c in FEATS if c.startswith('bs')] + ['ladv']
if DROP == 'onlyseat': FEATS = [c for c in FEATS if c.startswith('seat')] + ['ladv']
TOP = float(os.environ.get('XGB_TOP', 0.8))
print(f'{len(F)} trigger events, {F.ticker.nunique()} tickers, {len(FEATS)} features; all events: mean 10d {F.y10.mean():+.4f}, win {(F.y10 > 0).mean():.3f}')
from xgboost import XGBClassifier
mk = lambda: XGBClassifier(n_estimators=300, max_depth=3, learning_rate=0.03, subsample=0.8, colsample_bytree=0.7, min_child_weight=20,
                          reg_lambda=5, verbosity=0, n_jobs=4, random_state=0)
# BSPA rules, walk-forward
R = pd.read_pickle(PA); R = R[(R.cond != 'BASE (no BS)') & ~R.cond.str.endswith('K3F')]
atrp = F.set_index(['ticker', 'date']).atrp
R = R.join(atrp, on=['ticker', 'date'])
rows = []; imp = []
for Y in range(2022, 2027):
    start = pd.Timestamp(f'{Y}-01-01')
    tr = F[F.end10 < start]; te = F[F.date.dt.year == Y]
    if te.empty: continue
    m = mk(); m.fit(tr[FEATS], (tr.y10 > 0).astype(int))
    thr = np.quantile(m.predict_proba(tr[FEATS])[:, 1], TOP); p = m.predict_proba(te[FEATS])[:, 1]
    imp.append(pd.Series(m.feature_importances_, index=FEATS))
    sel_pool = te[p >= thr]
    # per ticker models
    sel_t = []
    for t, x in (te.groupby('ticker') if not (DROP or TOP != 0.8) else []):
        xt = tr[tr.ticker == t]
        if len(xt) < 150 or (xt.y10 > 0).nunique() < 2: continue
        mt = mk(); mt.fit(xt[FEATS], (xt.y10 > 0).astype(int))
        th = np.quantile(mt.predict_proba(xt[FEATS])[:, 1], 0.8); pt = mt.predict_proba(x[FEATS])[:, 1]
        sel_t.append(x[pt >= th])
    sel_t = pd.concat(sel_t) if sel_t else te.iloc[:0]
    # BSPA rules picked on triggers before Y (10 sessions ended)
    old = R[R.date < start - pd.Timedelta(days=20)]
    keep = []
    for (t, c, fl), x in old.groupby(['ticker', 'cond', 'filter']):
        v = x.f10.dropna()
        if len(v) >= 20 and (v > 0).mean() > 0.6 and v.mean() >= 0.33 * (x.atrp * np.sqrt(10)).mean(): keep.append((t, c, fl))
    K = pd.DataFrame(keep, columns=['ticker', 'cond', 'filter'])
    new = R[R.date.dt.year == Y].merge(K, on=['ticker', 'cond', 'filter']).drop_duplicates(['ticker', 'date'])
    sel_b = te.merge(new[['ticker', 'date']], on=['ticker', 'date'])
    for name, s in (('ALL triggers', te), ('POOLED XGB top 20%', sel_pool), ('TICKER XGB top 20%', sel_t), ('BSPA rules (picked before Y)', sel_b)):
        rows.append({'year': Y, 'method': name, 'n': len(s), 'tickers': s.ticker.nunique(), 'mean10': s.y10.mean(), 'win10': (s.y10 > 0).mean(),
                     'median10': s.y10.median(), 'mean5': s.y5.mean(), 'win5': (s.y5 > 0).mean()})
Rr = pd.DataFrame(rows); Rr.to_csv(f"{OUT}/xgb_bspa_walkforward{('_seats' + str(SEATN)) if SEATN else ''}{('_' + DROP) if DROP else ''}{('_top' + str(int(round((1 - TOP) * 100)))) if TOP != 0.8 else ''}.csv", index=False)
pd.set_option('display.width', 220)
print('\n=== walk-forward by year (selected triggers in the test year) ===')
print(Rr.round(4).to_string(index=False))
print('\n=== pooled over 2022-2026 (event-weighted) ===')
agg = Rr.groupby('method').apply(lambda x: pd.Series({'n': x.n.sum(), 'mean10': np.average(x.mean10, weights=x.n) if x.n.sum() else np.nan,
                                                      'win10': np.average(x.win10, weights=x.n) if x.n.sum() else np.nan,
                                                      'mean5': np.average(x.mean5, weights=x.n) if x.n.sum() else np.nan,
                                                      'years_beat_all': int(sum(x.mean10.values > Rr[(Rr.method == 'ALL triggers') & Rr.year.isin(x.year)].mean10.values))}))
print(agg.round(4).to_string())
print('\nPOOLED XGB feature importance (mean over years, top 15):')
I = pd.concat(imp, axis=1).mean(axis=1).sort_values(ascending=False)
print(I.head(15).round(4).to_string())
if SEATN:
    si = I[I.index.str.startswith('seat')]
    print(f'\nseat features: {len(si)}, their share of the importance {si.sum():.0%}; top 15 seats:')
    print(si.head(15).round(4).to_string())
