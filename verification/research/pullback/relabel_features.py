"""Put the version 3 label (label_v3.py) on the fingerprint features already built (fingerprint.py's features_<tf>.csv.gz:
the features do not depend on the label): _works becomes w3 and the comparator columns c3_works; a signal unresolved under
version 3 is set aside. The version 1 2R columns (_label, _ret, _c_ret) stay as the trading check.
  python3 -I relabel_features.py FP_DIR SIGNALS_V3_CSV OUT_DIR"""
import glob, os, sys
import pandas as pd

fp, signals, out = sys.argv[1:4]
os.makedirs(out, exist_ok=True)
s = pd.read_csv(signals, low_memory=False)
s = s[['ticker', 'tf', 'key', 'cls', 'w3', 'w3_bars', 'c3_works', 'c3_resolved'] + [c for c in ('ret3', 'c3_ret', 'c3_bars') if c in s.columns]]
s = s.rename(columns={'ticker': '_ticker', 'tf': '_tf', 'key': '_key'})
for f in sorted(glob.glob(f'{fp}/features_*.csv.gz')):
    F = pd.read_csv(f, low_memory=False)
    n0 = len(F)
    F = F.merge(s, on=['_ticker', '_tf', '_key', 'cls'], how='left')
    F = F[F['w3'].notna()].copy()
    F['_works'] = F.pop('w3'); F['_c2_works'] = F['c3_works']; F['_c_works'] = F.pop('c3_works')
    F['_w3_bars'] = F.pop('w3_bars'); F['_c3_resolved'] = F.pop('c3_resolved')
    for c in ('ret3', 'c3_ret', 'c3_bars'):
        if c in F.columns: F['_' + c] = F.pop(c)
    F.to_csv(f'{out}/{os.path.basename(f)}', index=False)
    print(os.path.basename(f), n0, '->', len(F))
