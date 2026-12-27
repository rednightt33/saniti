"""what the page must show, worked out apart from it: the worker's own lists for the ready choices, and typed limits from the worker's values"""
import json,random
random.seed(7); d=json.load(open('data.json')); S={x['id']:x for x in json.load(open('settings.json'))}; jobs=json.load(open('jobs.json')); day=json.load(open('r-day.json')); ex=json.load(open('r-extra.json')); V=json.load(open('r-v.json')); cols=json.load(open('cols-v.json')); T=set(d['T'])
J=lambda m: json.dumps(m,sort_keys=True); ready={}; typed=[]
for f in d['F']:
    if f.get('off') or f['id'] not in S or not S[f['id']]['keys']: continue
    s=S[f['id']]; dk='.'.join(str(x['d']) for x in s['st']); seen={}
    n=len(s['keys'] and [k for k in s['keys'] if k.startswith(dk+'|')])
    for k in range(n):
        j=s['keys'][f'{dk}|{k}']; r=day[j]
        if not r or 'e' in r: r=ex.get(str(j))
        if f.get('two') and k>8: continue
        if r: ready[f"{f['id']}|{k}"]=len([t for t in r['m'] if t in T])
        t=f.get('t',[])[k] if k<len(f.get('t',[])) else None
        if t and t[1][0]!='x': seen[t[0]]=cols[J(jobs[j]['metric'])]
    for m,c in seen.items():
        M=f['m'][m]
        if not M.get('w'): continue
        v=sorted(x[1] for t,x in zip(V[c]['m'],V[c]['v']) if t in T and x)
        if len(v)<20: continue
        for op in('hi','lo','between'):
            if M.get('x')=='rank' and op=='between': continue
            q=lambda p: float(f'{v[int(p*len(v))]:.3g}'); a,b=q(random.uniform(.1,.45)),q(random.uniform(.55,.9)); inc=M.get('i')
            z=lambda x: float(f'{x:.6g}')
            n=sum(1 for x in v if (z(x)>a or inc and z(x)==a if op=='hi' else z(x)<b or inc and z(x)==b if op=='lo' else a<=z(x)<=b))
            typed.append(dict(id=f['id'],m=m,op=op,a=a,b=b,n=n))
json.dump(dict(ready=ready,typed=typed),open('want.json','w')); print('ready',len(ready),'typed',len(typed))
