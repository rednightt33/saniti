import json
C='../cat/'; rows={}
for n in ('res.json','res-direct.json','res-cut.json'):
    for x in json.load(open(C+n)):
        if 'm' in x and not x.get('err'): rows[(x['id'],x['label'])]=(n,x)
for n in('res-p1.json','res-p2.json'):
    for x in json.load(open(C+n)):
        if 'm' in x: rows[(x['id'],x['label'])]=(n,x)
F={f['id']:f for f in json.load(open(C+'fixed.json'))}; S=json.load(open('settings.json')); jobs=json.load(open('jobs.json'))
allx={}; ex={}
for s in S:
    if not s['keys']: continue
    k0='.'.join(str(x['d']) for x in s['st'])
    for k,c in enumerate(F[s['id']]['choices']):
        r=rows.get((s['id'],c['label'])); j=s['keys'].get(f'{k0}|{k}')
        if r is None or j is None: print('no',s['id'],c['label'],j); continue
        o={'m':r[1]['m'],'v':[None]*len(r[1]['m'])}; allx[str(j)]=o
json.dump(allx,open('r-extra.json','w')); print(len(allx))
import os
if not os.path.exists('r-day.json'): json.dump([None]*len(jobs),open('r-day.json','w'))
