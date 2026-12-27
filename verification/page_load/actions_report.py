"""actions.cjs's lines as a table: python3 actions_report.py <out.jsonl>: the median of each action on the two sites, milliseconds"""
import collections, json, statistics as st, sys
G, order = collections.defaultdict(list), []
for r in map(json.loads, open(sys.argv[1])):
    k = (r['tab'], r.get('name', 'open'))
    order += [k] if k not in order else []
    G[k + (r['site'],)].append(r)
for k in order:
    cell = []
    for s in ('beta', 'live'):
        g = G[k + (s,)]
        v = [r['ms'] for r in g if r.get('ms') is not None]
        cell.append((f'{st.median(v):5.0f} ({min(v)}-{max(v)})' if v else 'no answer', st.median([r['req'] for r in g if 'req' in r] or [0]), sum(r.get('failed', 0) for r in g), [r['error'][:40] for r in g if r.get('error')][:1]))
    print(f"{k[0]:13} {k[1]:30} beta {cell[0][0]:20} live {cell[1][0]:20} requests {cell[0][1]}/{cell[1][1]} failed {cell[0][2]}/{cell[1][2]}", *(c[3][0] for c in cell if c[3]))
