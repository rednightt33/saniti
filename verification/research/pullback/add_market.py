"""Add the market's constellation (fingerprint.market_columns: every index in MARKET_IND, every EDGE indicator and the
moving-average grid, each timeframe at its last bar known at the signal's close) to feature files already built, so the
features the earlier steps used stay exactly as they were and the index columns are added beside them (the user 2026-12-18:
"include konstelasi IHSG accross timeframe, diatas atau dibawah EMA tertentu"). The price-level decisions are made as
fingerprint.build makes them (the signals' stocks, the training data).
  MARKET_IND=<folder of <NAME>_<tf>.csv.gz> python3 -I add_market.py FP_DIR IND_DIR MARKET_DIR SIGNALS_CSV OUT_DIR TF..."""
import os, sys
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import pandas as pd
import fingerprint as fpm

fp, ind, market, signals, out, *tfs = sys.argv[1:]
os.makedirs(out, exist_ok=True)
sig = pd.read_csv(signals, low_memory=False)
sig = sig[(sig['not_entered'] == 0) & sig['c_works'].notna()]
fpm.decide_price_levels(ind, sorted(sig['ticker'].unique()))
mkt = fpm.market_tables()
assert mkt, 'MARKET_IND holds no index file'
ends = fpm.session_ends(market)
for tf in tfs:
    F = pd.read_csv(f'{fp}/features_{tf}.csv.gz', low_memory=False)
    M = fpm.market_columns(mkt, F['_key'].to_numpy(), tf, ends)
    F = pd.concat([F, M], axis=1)
    F.to_csv(f'{out}/features_{tf}.csv.gz', index=False)
    print(tf, len(F), 'rows;', M.shape[1], 'market columns added;', int(M.notna().any().sum()), 'with values')
