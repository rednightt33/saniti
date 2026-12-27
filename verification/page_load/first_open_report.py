import json,statistics as st,collections,sys
R=[json.loads(l) for l in open(sys.argv[1])]
G=collections.defaultdict(list)
for r in R: G[(r['key'],r['net'],r['cond'])].append(r)
keys=[]; [keys.append(r['key']) for r in R if r['key'] not in keys]
def rng(v): v=[x for x in v if x is not None]; return '—' if not v else f"{min(v)/1000:.2f}" if len(v)==1 else f"{st.median(v)/1000:.2f} ({min(v)/1000:.2f}–{max(v)/1000:.2f})"
def steps(r):
    """serial waits: the chain of requests each of which started after the one before it ended"""
    a=sorted([x for x in r.get('all',[]) if x[4]!='cache'],key=lambda x:x[2]); chain=[]; t=None
    cur=max(a,key=lambda x:x[2]) if a else None
    while cur and len(chain)<12:
        chain.append(cur); prev=[x for x in a if x[2]<=cur[1]+15 and x[2]<cur[2] and x[1]<cur[1]]
        cur=max(prev,key=lambda x:x[2]) if prev else None
    return list(reversed(chain))
print('page | net | cond | shown | complete | n | errors')
for k in keys:
    for net in('near','far'):
        for cond in('warm','cold'):
            g=G.get((k,net,cond),[])
            if not g: continue
            print(k,net,cond,'| shown',rng([r.get('shown') for r in g]),'| done',rng([r.get('done') for r in g]),'| long ms',rng([r.get('long') for r in g]),'| req',g[0].get('req'),'cached',g[0].get('cached'),'|',{a:(b['n'],b['kb']) for a,b in (g[0].get('by') or {}).items()},[r.get('error') for r in g if r.get('error')] or '', [bool(r.get('stuck')) for r in g].count(True) or '')
if len(sys.argv)>2:
    for k in keys:
        for net,cond in(('far','warm'),('far','cold')):
            g=G.get((k,net,cond),[])
            if not g: continue
            r=sorted(g,key=lambda r:r.get('done') or 9e9)[len(g)//2]
            print('\n==',k,net,cond,'shown',r.get('shown'),'done',r.get('done'),'lastMut',r.get('lastMut'),'long',r.get('long'))
            print('   chain:',' -> '.join(f"{x[0].split('/')[-1][:28]}[{x[1]}-{x[2]}]" for x in steps(r)))
            lastreq=max([x[2] for x in r.get('all',[])] or [0]); print('   last request ends',lastreq,'| after it until complete',(r.get('done') or 0)-lastreq)
