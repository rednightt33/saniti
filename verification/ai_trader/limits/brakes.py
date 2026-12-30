import sys; sys.path.insert(0,__import__('os').path.dirname(__file__))
from sim import *; import math,random
S0=int(dt.datetime(2025,3,4,tzinfo=dt.timezone.utc).timestamp())
random.seed(7)
def shifted(T,edge):
    if edge is None: return T
    out={}
    for t,tr in T.items():
        m=collections.defaultdict(list)
        for x in tr: m[x['s']].append(x['R'])
        m={k:st.mean(v) for k,v in m.items()}
        out[t]=[dict(x,R=x['R']-m[x['s']]+edge(x['s'])) for x in tr]
    return out
def run2(tr,cap=1e9,coin=False,top=3,young=None,proof=20,half=None,halt=None,kill=None,streak=None):
    """top: most risk %; young: risk of a strategy with fewer than `proof` live trades or not above 0 R since; half: from this drop on half the risk; halt: from this drop on nothing more; kill: R a strategy may give back from its best"""
    eq=peak=100.; dd=0; op=[]; hist=[]; w24=0; cum=collections.Counter(); best=collections.Counter(); num=collections.Counter(); dead=set(); n=0; stopped=False
    def settle(u):
        nonlocal eq,peak,dd,w24
        op.sort(key=lambda x:x['z'])
        while op and op[0]['z']<=u:
            x=op.pop(0); eq+=x['usd']; peak=max(peak,eq); dd=max(dd,100*(peak-eq)/peak); hist.append((x['z'],100*x['usd']/x['eq0'])); w24=min(w24,sum(p for t,p in hist[-60:] if t>x['z']-86400))
            s=x['s']; cum[s]+=x['R']; num[s]+=1; best[s]=max(best[s],cum[s])
            if kill and best[s]-cum[s]>=kill: dead.add(s)
    for x in tr:
        if x['a']<S0: continue
        settle(x['a']); fall=100*(peak-eq)/peak
        if halt and fall>=halt: stopped=True
        if stopped or x['s'] in dead: continue
        r=min(x['r'],top)
        if young and not(num[x['s']]>=proof and cum[x['s']]>0): r=min(r,young)
        if half and fall>=half: r/=2
        if sum(o['r_'] for o in op)+r>cap+1e-9 or coin and any(o['c']==x['c'] and o['side']==x['side'] for o in op): continue
        op.append(dict(x,r_=r,usd=eq*r*x['R']/100,eq0=eq)); n+=1
    settle(1e12); return dict(eq=eq,dd=dd,w24=w24,n=n,stop=stopped,dead=len(dead))
V=[('as now',{}),('risk 2%',dict(top=2)),('risk 1.5%',dict(top=1.5)),('risk 1%',dict(top=1)),('young 1%',dict(young=1)),('young 1.5%',dict(young=1.5)),('half at -10%',dict(half=10)),('halt at -15%',dict(halt=15)),('halt at -20%',dict(halt=20)),('halt at -25%',dict(halt=25)),('kill 5R',dict(kill=5)),('kill 8R',dict(kill=8)),('kill 10R',dict(kill=10)),('cap9',dict(cap=9)),
 ('young1 cap9',dict(young=1,cap=9)),('young1 halt20',dict(young=1,halt=20)),('young1 cap9 coin halt20',dict(young=1,cap=9,coin=True,halt=20)),('young1 cap9 halt20 kill8',dict(young=1,cap=9,halt=20,kill=8)),('cap9 halt20 kill8',dict(cap=9,halt=20,kill=8)),('cap9 halt20',dict(cap=9,halt=20)),('cap12 halt20',dict(cap=12,halt=20))]
ed={i:random.Random(i).choice([0,.2]) for i in live}
for name,edge in (('no edge at all',lambda s:0),('half of the strategies have 0.2R, half none',lambda s:ed[s]),('as counted on the dates they were picked on',None)):
    Q=shifted(T,edge); print('\n##',name,'| DD med, worst | end med, worst | worst 24h | halted')
    for k,v in V:
        q=[run2(t,**v) for t in Q.values()]; print(f"{k:26} {st.median(x['dd'] for x in q):5.1f} {max(x['dd'] for x in q):5.1f} | {st.median(x['eq'] for x in q):7.1f} {min(x['eq'] for x in q):6.1f} | {min(x['w24'] for x in q):6.1f} | {sum(x['stop'] for x in q)} | n {sum(x['n'] for x in q)} dead {sum(x['dead'] for x in q)}")
