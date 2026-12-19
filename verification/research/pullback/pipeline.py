"""The merged process: drill and dictionary in one, on all the data (signals/pullback/README.md "Drill dan kamus digabung, drill
diulang"; the user 2026-12-19: "Kenapa nggak langsung drill dan kamus langsung dijadikan satu?", "Catat ya, kalau gitu drillnya
mesti diulang.", then "H1C+.").
  population  every B/O/A signal of one timeframe over the whole data (boa.setups; entry at the open of the bar after; the version 3 label read
              to the end of the data, an unresolved trade set aside; the condition-matched comparator), with its features as the
              drill reads them (fingerprint.build on the full files; the scaling decided on each stock's rows before
              fingerprint.DECIDE_BEFORE with the frozen price-level decisions of the lock; the index constellation from
              MARKET_IND). The drill's score model learns on this population, so it holds every setup's signals.
  select      one setup's signals of the population (candidates.mask_of with the setup's own conditions) as OUT/signals_full.pkl,
              the file dictionary.py run and the later steps read
  MARKET_IND=<folder> python3 -I pipeline.py population LOCK_JSON IND_DIR MARKET_DIR OUT_PKL [TF [TRAINING_SIGNALS_CSV]]
  python3 -I pipeline.py select POP_PKL SETUP_ID OUT_DIR
TF is 1h (default), 4h or 1D. The comparator's depth and volatility tercile cuts are the lock's when it holds them for TF (1h), else
computed by label_v3.py's recipe: over the rows before boa.FINAL_START of the stocks with a training signal of TF in
TRAINING_SIGNALS_CSV (pb/boa3/signals_v3.csv; every stock with a TF file when it is not given).
Then drill.py with FP_DIR = the population pickle and DRILL_START / DRILL_SPLIT / DRILL_END (search part, check part), twice
(DROP_MKT=1 for the version without the index), and the dictionary steps on OUT_DIR (SETUP_TEST_METHOD.md)."""
import glob, json, os, sys
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import numpy as np
import pandas as pd

POP_SEED = 20261219           # the comparator's draws of the population (the final test used final_test.CMP_SEED)


def comparator_cuts(ind, tf, training_signals=None):
    """label_v3.py's tercile cuts of depth and volatility for one timeframe: the 1/3 and 2/3 percentiles over the rows before
    boa.FINAL_START of every stock with a training signal of that timeframe"""
    import boa
    from label_v3 import COLS
    if training_signals:
        s = pd.read_csv(training_signals, usecols=['ticker', 'tf'], low_memory=False)
        tickers = sorted(s.loc[s.tf == tf, 'ticker'].unique())
    else:
        tickers = sorted(os.path.basename(p)[:-len(f'_{tf}.csv.gz')] for p in glob.glob(f'{ind}/*_{tf}.csv.gz'))
    frames = []
    for tk in tickers:
        p = f'{ind}/{tk}_{tf}.csv.gz'
        if not os.path.exists(p): continue
        d = pd.read_csv(p, usecols=COLS, low_memory=False)
        frames.append(d[d['key'] < boa.FINAL_START])
    allv = pd.concat(frames)
    return {c: [float(x) for x in np.nanpercentile(allv[c], [100 / 3, 200 / 3])] for c in ('alpha_sma_band.distance_pct', 'natr.natr')}


def population(lock_path, ind, market, out_pkl, tf='1h', training_signals=None):
    import boa
    import final_test as ft
    boa.WINDOW[tf] = 1            # a signal needs only the bar after it (the entry); the label reads to the end of the data
    lock = json.load(open(lock_path))
    cuts = lock['comparator'].get(f'tercile_cuts_{tf}') or comparator_cuts(ind, tf, training_signals)
    tickers = sorted(os.path.basename(p)[:-len(f'_{tf}.csv.gz')] for p in glob.glob(f'{ind}/*_{tf}.csv.gz'))
    rows = ft.signals_of(ind, tickers, keep=lambda k: True, tf=tf)
    sig = ft.label_and_compare(rows, cuts, None, np.random.default_rng(POP_SEED), tf=tf)
    counts = {'signals': len(sig), 'entered': int((sig.not_entered == 0).sum()), 'resolved': int(sig.w3.notna().sum()),
              'unresolved': int(((sig.not_entered == 0) & sig.w3.isna()).sum()), 'with_comparator': int(sig.c3_works.notna().sum())}
    sig = sig[sig.not_entered == 0]
    F = ft.features_of(ind, market, sig, lock)
    F = F[F['_c2_works'].notna()].reset_index(drop=True)
    F.to_pickle(out_pkl)
    counts.update(tf=tf, comparator_cuts=cuts, population=len(F), first=F['_key'].min(), last=F['_key'].max(), columns=F.shape[1],
                  index_columns=sum(c.startswith('mkt_') for c in F.columns), market_ind=os.environ.get('MARKET_IND'))
    json.dump(counts, open(out_pkl[:-4] + '.json', 'w'), indent=1)
    print(counts)


def select(pop_pkl, sid, out):
    from candidates import all_setups, mask_of
    _, tf, sname, conds = next(c for c in all_setups() if c[0] == sid)
    P = pd.read_pickle(pop_pkl)
    assert set(P['_tf'].unique()) == {tf}, f'{sid} is a {tf} setup; the population holds {sorted(P["_tf"].unique())} signals'
    S = P[mask_of(P, conds)].reset_index(drop=True)
    os.makedirs(out, exist_ok=True)
    S.to_pickle(f'{out}/signals_full.pkl')
    info = {'setup': sid, 'name': sname, 'population': pop_pkl, 'signals': len(S), 'first': S['_key'].min(), 'last': S['_key'].max()}
    json.dump(info, open(f'{out}/build.json', 'w'), indent=1)
    print(info)


if __name__ == '__main__':
    cmd = sys.argv[1]
    if cmd == 'population': population(*sys.argv[2:8])
    elif cmd == 'select': select(*sys.argv[2:5])
    else: raise SystemExit(__doc__)
