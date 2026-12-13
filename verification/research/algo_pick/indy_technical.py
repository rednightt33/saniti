# What the technical-only XGBoost read on INDY (2026-12-13): its signal days per test year, mean SHAP, and a depth-2 tree.
#   python indy_technical.py DATA_DIR
import sys, json, numpy as np, pandas as pd
sys.path.insert(0, __import__('os').path.dirname(__file__))
import research as R
from sklearn.tree import DecisionTreeClassifier, export_text
import xgboost as xgb
d = sys.argv[1]
ih = json.load(open(f'{d}/ihsg.json')); ihsg = pd.DataFrame(ih['rows'], columns=ih['columns']); ihsg['date'] = pd.to_datetime(ihsg.date); ihsg = ihsg.set_index('date').astype(float)
for t in ['INDY']:
    px, br = R.load(d, t); px = px[px.index <= br.date.max()]
    f, _ = R.features(px, br, ihsg); lab = R.labels(px); data = f.join(lab); data = data[(data.index >= '2019-01-01') & data.y.notna()]
    tech = [c for c in f.columns if not c.startswith(R.FLOW_PREFIX)]
    # per test year: the technical-only XGBoost's mean SHAP sign and size on the signal days
    rows = []
    for yr in R.TEST_YEARS:
        te = data[data.index.year == yr]; start = data.index.get_loc(te.index[0]); emb = data.index[max(0, start - R.H)]
        tr = data[data.exit < emb]
        m = R.models()['XGBoost'](); m.fit(tr[tech], tr.y.astype(int))
        thr = np.quantile(m.predict_proba(tr[tech])[:, 1], .8); p = m.predict_proba(te[tech])[:, 1]; s = p >= thr
        if s.sum():
            sv = m.get_booster().predict(xgb.DMatrix(te[tech][s]), pred_contribs=True)[:, :-1]
            rows.append(pd.Series(sv.mean(axis=0), index=tech, name=yr))
            print(yr, 'signals', s.sum(), 'hit', round(te.y[s].mean(), 2), 'median on signal days:', te[s][['adx','di_diff','c_ema50','c_ema200','from_52w_high','ihsg_ema50','rsi','atr_pct','ret20']].median().round(3).to_dict())
    sh = pd.DataFrame(rows).mean().sort_values(key=abs, ascending=False).head(10)
    print('mean SHAP on signal days (+ pushes to signal):'); print(sh.round(3).to_string())
    print('all test days medians:', data[data.index.year >= 2021][['adx','di_diff','c_ema50','c_ema200','from_52w_high','ihsg_ema50','rsi','atr_pct','ret20']].median().round(3).to_dict())
    # a readable rule: a depth-2 tree on the training data up to 2020, tested on 2021+
    tr = data[data.exit < pd.Timestamp('2020-12-01')]; te = data[data.index.year >= 2021]
    dt = DecisionTreeClassifier(max_depth=2, min_samples_leaf=40, random_state=0).fit(tr[tech].fillna(tr[tech].median()), tr.y.astype(int))
    print(export_text(dt, feature_names=tech))
    leaf = dt.apply(te[tech].fillna(tr[tech].median()))
    print(pd.DataFrame({'leaf': leaf, 'y': te.y.values, 'ret': te.ret.values}).groupby('leaf').agg(n=('y','size'), hit=('y','mean'), ret=('ret','mean')).round(3))
