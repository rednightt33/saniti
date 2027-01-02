"""Two snapshots of check_job.py side by side: python3 compare.py <before.log> <after.log>"""
import json, re, sys
def read(p):
    parts = {int(m[1]): m[2] for m in (re.search(r'SNAP (\d+) (.*)$', l.rstrip('\n')) for l in open(p)) if m}
    return json.loads(''.join(parts[i] for i in sorted(parts)))
a, b = read(sys.argv[1]), read(sys.argv[2]); bad = 0
def line(name, same, more=''):
    global bad; bad += not same; print('same ' if same else 'OTHER', name, more)
print('seconds between', b['at'] - a['at'], '| the version after knows moved levels:', b['moves'])
gone = [k for k in a['over'] if b['over'].get(k) != a['over'][k]]; line('trades and passed-over signals that were over', not gone, f"{len(a['over'])} then, {len(b['over'])} now {gone[:5]}")
held = [k for k, v in a['held'].items() if v[2] in ('open', 'entering') and v[3] is not None and b['held'].get(k, [None] * 10)[3:] != v[3:]]; line('levels, size and risk of the trades that were open', not held, f"{[k for k, v in a['held'].items() if v[2] == 'open']} {[(a['held'][k], b['held'].get(k)) for k in held][:3]}")
sig = [k for k, v in a['signals'].items() if b['signals'].get(k) != v]; line('signals', not sig, f"{len(a['signals'])} then, {len(b['signals'])} now {sig[:5]}")
line('settings', a['settings'] == b['settings']); line('strategies on the table', a['added'] == b['added'])
new = {v[0] + '|' + v[1] for k, v in b['held'].items() if v[2] == 'closed' and a['held'].get(k, [0, 0, ''])[2] != 'closed'}
st = [k for k, v in a['stats'].items() if b['stats'].get(k, [None])[:3] != v[:3] and k not in new]; line('Stats of every row', not st and a['stats'].keys() == b['stats'].keys(), f"{len(b['stats'])} rows; a trade ended since on {sorted(new)}; {[(k, a['stats'][k], b['stats'].get(k)) for k in st][:3]}")
print('with two sides now:', [(k, v) for k, v in b['stats'].items() if v[3]])
for k, v in a['ms'].items(): print('ms', k, 'before', v, 'after', b['ms'].get(k))
print('sum of a loop (median)', round(sum(a['ms'][k][0] for k in ('the trades that run', 'the totals')), 1), round(sum(b['ms'][k][0] for k in ('the trades that run', 'the totals')), 1)); print('OTHER LINES', bad)
