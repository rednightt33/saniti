"""ready.json: the ready choices of every filter (../../param_catalog.json) with their English labels, for the new Screener."""
import json, os
os.chdir(os.path.dirname(os.path.abspath(__file__)))
C = json.load(open('../../param_catalog.json'))['filters']; EN = [x.strip() for x in open('../../param_mockup/en.txt').read().split('¦')]
M = {m['id']: m['ref'] for m in json.load(open('../../../../apps/edge-bff/screener/src/core/screener-metrics.json'))['metrics'] if 'ref' in m}
u = dict(zip(dict.fromkeys(c['label'] for f in C for c in f['choices']), EN)); out = {}
def test(t):
    if isinstance(t, list): return {'kind': 'value', 'op': t[2], 'value': t[3], 'metric': M[t[1]]} if t[0] == 'metric' and t[1] in M else None
    return t
for f in C:
    if f.get('unavailable'): continue
    xs = [[u[c['label']], test(c['test'])] for c in f['choices']]
    if xs: out[f['id']] = [x for x in xs if x[1]]
json.dump(out, open('ready.json', 'w'), ensure_ascii=False, separators=(',', ':')); print(len(out), sum(map(len, out.values())))
