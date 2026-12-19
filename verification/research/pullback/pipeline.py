"""The merged process: drill and dictionary in one, on all the data (signals/pullback/README.md "Drill dan kamus digabung, drill
diulang"; the user 2026-12-19: "Kenapa nggak langsung drill dan kamus langsung dijadikan satu?", "Catat ya, kalau gitu drillnya
mesti diulang.", then "H1C+.").
  population  every 1h B/O/A signal of the whole data (boa.setups; entry at the open of the bar after; the version 3 label read
              to the end of the data, an unresolved trade set aside; the condition-matched comparator), with its features as the
              drill reads them (fingerprint.build on the full files; the scaling decided on each stock's rows before
              fingerprint.DECIDE_BEFORE with the frozen price-level decisions of the lock; the index constellation from
              MARKET_IND). The drill's score model learns on this population, so it holds every setup's signals.
  select      one setup's signals of the population (candidates.mask_of with the setup's own conditions) as OUT/signals_full.pkl,
              the file dictionary.py run and the later steps read
  MARKET_IND=<folder> python3 -I pipeline.py population LOCK_JSON IND_DIR MARKET_DIR OUT_PKL
  python3 -I pipeline.py select POP_PKL SETUP_ID OUT_DIR
Then drill.py with FP_DIR = the population pickle and DRILL_START / DRILL_SPLIT / DRILL_END (search part, check part), twice
(DROP_MKT=1 for the version without the index), and the dictionary steps on OUT_DIR (SETUP_TEST_METHOD.md)."""
import glob, json, os, sys
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import numpy as np
import pandas as pd

TF = '1h'
POP_SEED = 20261219           # the comparator's draws of the population (the final test used final_test.CMP_SEED)


def population(lock_path, ind, market, out_pkl):
    import final_test as ft
    lock = json.load(open(lock_path))
    tickers = sorted(os.path.basename(p)[:-len(f'_{TF}.csv.gz')] for p in glob.glob(f'{ind}/*_{TF}.csv.gz'))
    rows = ft.signals_of(ind, tickers, keep=lambda k: True)
    sig = ft.label_and_compare(rows, lock['comparator']['tercile_cuts_1h'], None, np.random.default_rng(POP_SEED))
    counts = {'signals': len(sig), 'entered': int((sig.not_entered == 0).sum()), 'resolved': int(sig.w3.notna().sum()),
              'unresolved': int(((sig.not_entered == 0) & sig.w3.isna()).sum()), 'with_comparator': int(sig.c3_works.notna().sum())}
    sig = sig[sig.not_entered == 0]
    F = ft.features_of(ind, market, sig, lock)
    F = F[F['_c2_works'].notna()].reset_index(drop=True)
    F.to_pickle(out_pkl)
    counts.update(population=len(F), first=F['_key'].min(), last=F['_key'].max(), columns=F.shape[1],
                  index_columns=sum(c.startswith('mkt_') for c in F.columns), market_ind=os.environ.get('MARKET_IND'))
    json.dump(counts, open(out_pkl[:-4] + '.json', 'w'), indent=1)
    print(counts)


def select(pop_pkl, sid, out):
    from candidates import all_setups, mask_of
    _, tf, sname, conds = next(c for c in all_setups() if c[0] == sid)
    assert tf == TF, f'{sid} is a {tf} setup; the population holds {TF} signals'
    P = pd.read_pickle(pop_pkl)
    S = P[mask_of(P, conds)].reset_index(drop=True)
    os.makedirs(out, exist_ok=True)
    S.to_pickle(f'{out}/signals_full.pkl')
    info = {'setup': sid, 'name': sname, 'population': pop_pkl, 'signals': len(S), 'first': S['_key'].min(), 'last': S['_key'].max()}
    json.dump(info, open(f'{out}/build.json', 'w'), indent=1)
    print(info)


if __name__ == '__main__':
    cmd = sys.argv[1]
    if cmd == 'population': population(*sys.argv[2:6])
    elif cmd == 'select': select(*sys.argv[2:5])
    else: raise SystemExit(__doc__)
