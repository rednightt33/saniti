"""The causal check of the pullback research's indicators (handoff rule 1, user 2026-12-17: "Wajib ada uji: fingerprint
dari data yang dipotong di t sama dengan fingerprint dari data penuh"): for each ticker and timeframe, every column
compute_all.ts wrote on the full data is compared, bar by bar before the cut, with the same column computed on the data cut
at t (CUT runs). A column that differs on any bar before the cut reads later data. Prints per column the bars compared
and the first difference; read-only.
  python3 -I causality_check.py FULL_DIR CUT_DIR..."""
import sys
import numpy as np
import pandas as pd

full_dir, cut_dirs = sys.argv[1], sys.argv[2:]
import glob, os
leaks, compared, cols_seen = {}, 0, set()
for cd in cut_dirs:
    for f in sorted(glob.glob(f'{cd}/*.csv.gz')):
        name = os.path.basename(f)
        a = pd.read_csv(f'{full_dir}/{name}', low_memory=False)
        b = pd.read_csv(f, low_memory=False)
        n = len(b)
        assert (a['key'].iloc[:n].values == b['key'].values).all(), name
        for c in b.columns[6:]:
            cols_seen.add(c)
            x, y = a[c].iloc[:n], b[c]
            xn, yn = pd.to_numeric(x, errors='coerce'), pd.to_numeric(y, errors='coerce')
            num = x.dtype != object and y.dtype != object
            if num:
                same = (xn.isna() & yn.isna()) | (np.isclose(xn, yn, rtol=1e-9, atol=1e-12) & xn.notna() & yn.notna())
            else:
                same = (x.isna() & y.isna()) | (x.astype(str) == y.astype(str))
            compared += n
            if not same.all():
                i = int(np.argmax(~same.values))
                leaks.setdefault(c, []).append(f'{name} cut {b["key"].iloc[-1]}: first at {b["key"].iloc[i]} full={x.iloc[i]} cut={y.iloc[i]}')
print(f'columns checked: {len(cols_seen)}; values compared: {compared}')
print(f'columns that read later data: {len(leaks)}')
for c, l in sorted(leaks.items()):
    print(f'  {c}: {len(l)} cuts; e.g. {l[0]}')
