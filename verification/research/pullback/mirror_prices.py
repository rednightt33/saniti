"""The mirror of the price files for the sell-side check of the fingerprints (handoff "Fingerprint" section 5.4: a feature
separates only when its effect has the same direction on the rising and the falling side): every bar's prices become
K / price with high and low swapped (K = the square of the ticker's median daily close, so the mirrored prices stay near the
original scale); volume is kept. Buying after a deep fall on the mirrored prices is selling after a sharp rise on the real
ones, and every indicator is computed again on them by EDGE's own code (compute_all.ts). Broker files are not mirrored (a
broker's net buy has no mirror), so the mirror carries no Flow indicator. Reads and writes the scratch data only.
  python3 -I mirror_prices.py DATA_DIR OUT_DIR"""
import json, os, sys
import numpy as np

src, dst = sys.argv[1:3]
for t in sorted(os.listdir(src)):
    d1 = f'{src}/{t}/d1.json'
    if not os.path.exists(d1): continue
    rows = json.load(open(d1))['rows']
    K = float(np.median([r[4] for r in rows])) ** 2
    os.makedirs(f'{dst}/{t}', exist_ok=True)
    for f in ('d1.json', 'i_4h.json', 'i_1h.json'):
        p = f'{src}/{t}/{f}'
        if not os.path.exists(p): continue
        doc = json.load(open(p))
        doc['rows'] = [[r[0], K / r[1], K / r[3], K / r[2], K / r[4], r[5]] for r in doc['rows']]
        json.dump(doc, open(f'{dst}/{t}/{f}', 'w'))
print('mirrored', len(os.listdir(dst)), 'tickers')
