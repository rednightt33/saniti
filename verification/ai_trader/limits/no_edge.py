import sys; sys.path.insert(0,__import__('os').path.dirname(__file__))
from sim import *; import random,math
S0=int(dt.datetime(2025,3,4,tzinfo=dt.timezone.utc).timestamp())
def demean(T,edge):
    out={}
    for t,tr in T.items():
        m=collections.defaultdict(list)
        for x in tr: m[x['s']].append(x['R'])
        m={k:st.mean(v) for k,v in m.items()}
        out[t]=[dict(x,R=x['R']-m[x['s']]+edge,pnl=x['r']*(x['R']-m[x['s']]+edge)) for x in tr]
    return out
V={'none':{},'cap15':dict(cap=15),'cap12':dict(cap=12),'cap9':dict(cap=9),'cap6':dict(cap=6),'coin+side':dict(coin='side'),'cap12+cs':dict(cap=12,coin='side'),'cap9+cs':dict(cap=9,coin='side'),'cap6+cs':dict(cap=6,coin='side'),'brake9':dict(brake=9),'brake6':dict(brake=6)}
for edge in (0,.1):
    Q=demean(T,edge); print('\nedge',edge,'R a trade | DD median, worst | end value median, worst | worst 24h')
    for k,v in V.items():
        q=[run(t,since=S0,**v) for t in Q.values()]; print(f"{k:10} {st.median(x['dd'] for x in q):5.1f} {max(x['dd'] for x in q):5.1f} | {st.median(x['eq'] for x in q):6.1f} {min(x['eq'] for x in q):6.1f} | {min(x['w24'] for x in q):6.1f} | n {sum(x['n'] for x in q)}")
# seen and unseen
print('\nlaunched: first test')
a=collections.Counter()
for i in live:
    f=SS[i]['first'] or {}
    for k in('in','out'):
        if f.get(k) and f[k][0]: a[k+'n']+=f[k][0]; a[k+'s']+=f[k][0]*f[k][4]; a[k+'w']+=f[k][0]*f[k][1]/100
print({k:(a[k+'n'],round(a[k+'s']/a[k+'n'],2),round(100*a[k+'w']/a[k+'n'],1)) for k in('in','out') if a[k+'n']})
# how many at once lose together
def seen(i,c,t):
    s=SS[i]; f=s['first'] or {}
    if 'from' not in f: return None
    return ('CRYPTO:'+c) in (s['seen'] or []) and f['from']<=t<f['to']
# does the count on this coin until then say anything of the next trade: all strategies
G=collections.defaultdict(list)
for i,c,a_,z,net,stop in sorted(D['trades'],key=lambda x:x[2]): G[(i,c)].append((a_,z,net/(stop+.2)))
for scope in('all','launched'):
  for need in(10,20):
    B={'none yet':[], 'was +':[], 'was -':[]}; U={'none yet':[], 'was +':[], 'was -':[]}
    for (i,c),v in G.items():
        if scope=='launched' and i not in live: continue
        for k,(a_,z,R) in enumerate(v):
            p=[x[2] for x in v[:k] if x[1]<=a_]; key='none yet' if len(p)<need else 'was +' if st.mean(p)>0 else 'was -'
            B[key].append(R)
            if seen(i,c,a_) is False: U[key].append(R)
    print(scope,need,'every date',{k:(len(v),round(st.mean(v),3)) for k,v in B.items() if v},'| unseen',{k:(len(v),round(st.mean(v),3)) for k,v in U.items() if v})
# strategy level: EDGE's count on the unseen part of all coins until then
H=collections.defaultdict(list)
for i,c,a_,z,net,stop in sorted(D['trades'],key=lambda x:x[2]):
    if seen(i,c,a_) is False: H[i].append((a_,z,net/(stop+.2)))
B={'<20':[], '+':[], '-':[]}
for i,v in H.items():
    for k,(a_,z,R) in enumerate(v):
        p=[x[2] for x in v[:k] if x[1]<=a_]; B['<20' if len(p)<20 else '+' if st.mean(p)>0 else '-'].append(R)
print('unseen, by its own unseen past',{k:(len(v),round(st.mean(v),3)) for k,v in B.items() if v}, 'strategies',len(H))
