"""EXEC-CHART-PATTERNS step 1.12 (CP47): read the claims of final_test_claims.json on the dumps measure_matched.py wrote
(--mode market --dump FILE), one dump a dataset, in the order of the file's `datasets`.

    python3 verification/chart_patterns/final_claims.py DUMP_1D DUMP_4H DUMP_1H

The same script reads training dumps (the in-sample side) and the final-test dumps (measure_matched.py --final-test,
once). It prints per claim the reading of each timeframe and the verdict by the file's rule; no pattern is printed."""
import json, sys
from pathlib import Path
import numpy as np
doc = json.loads((Path(__file__).parent / 'final_test_claims.json').read_text()); N = doc['min_n']
dumps = [json.loads(Path(f).read_text()) for f in sys.argv[1:]]
assert len(dumps) == len(doc['datasets']), 'one dump a dataset'
def pick(rows, c, flag=None):
    out = []
    for r in rows:
        if r['stage'] not in ('reached', 'failed') or r['matched'] is None: continue
        if 'types' in c and r['type'] not in c['types']: continue
        if r['type'] in c.get('not_types', ()): continue
        if 'dir' in c and r['dir'] != c['dir']: continue
        if flag is not None and r['flags'].get(c['flag']) is not flag: continue      # a type that never carries the mark has neither side
        out.append((r['stage'] == 'reached') - r['matched'])
    return np.array(out) * 100
def reading(rows, c):
    """(holds or None when not readable, text)"""
    if c['kind'] == 'mark':
        a, b = pick(rows, c, c['better']), pick(rows, c, not c['better'])
        if min(len(a), len(b)) < N: return None, f'n {len(a)} / {len(b)}'
        return bool(a.mean() - b.mean() > 0), f'{a.mean():+.1f} (n {len(a)}) vs {b.mean():+.1f} (n {len(b)})'
    e = pick(rows, c)
    if len(e) < N: return None, f'n {len(e)}'
    m = e.mean(); half = 1.645 * e.std(ddof=1) / np.sqrt(len(e)); t = f'{m:+.1f} ({m - half:+.1f}..{m + half:+.1f}), n {len(e)}'
    return bool(m > 0 if c['kind'] == 'above' else m < 0 if c['kind'] == 'below' else m + half >= 0), t
print('| klaim | ' + ' | '.join(doc['datasets']) + ' | putusan |\n|---|' + '---|' * (len(dumps) + 1))
for c in doc['claims']:
    R = [reading(d, c) for d in dumps]; ok = sum(r[0] is True for r in R); seen = sum(r[0] is not None for r in R)
    verdict = 'HOLDS' if ok >= 2 else 'NOT READABLE' if seen < 2 else 'FAILS'
    print(f"| {c['id']} {c['say']} | " + ' | '.join(('ya: ' if r[0] else 'tidak terbaca: ' if r[0] is None else 'tidak: ') + r[1] for r in R) + f' | {verdict} |')
