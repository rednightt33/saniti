import json,collections,statistics as st,heapq,datetime as dt
D=json.load(open(__import__('os').environ['TRADES'])); SS={s['strategy_id']:s for s in D['strategies']}
new={}
for s in SS.values(): new[(s['trader'],s['name'])]=max(new.get((s['trader'],s['name']),0),s['version'])
live={i for i,s in SS.items() if s['launched'] and s['status']=='active' and s['version']==new[(s['trader'],s['name'])]}
def risk(s,c,stop):
    e=s['entry']; asked=(e.get('risks') or {}).get('CRYPTO:'+c) or e.get('risk_pct') or 0
    return min(3,max(asked,stop))
T=collections.defaultdict(list)
for i,c,a,z,net,stop in D['trades']:
    if i in live:
        s=SS[i]; r=risk(s,c,stop); T[s['trader']].append(dict(s=i,c=c,a=a+300,z=max(z,a+600),r=r,lev=r/stop,pnl=r*net/(stop+.2),side=s['entry']['side'],R=net/(stop+.2)))
for t in T.values(): t.sort(key=lambda x:(x['a'],x['z']))
def run(tr,cap=1e9,coin=None,side=1e9,brake=None,batch=None,lev=25,since=0,skipR=None):
    eq=peak=100.; dd=0; openp=[]; n=0; mxr=0; mxn=0; taken=[]; hist=[]; worst24=0; mdl=0
    def settle(until):
        nonlocal eq,peak,dd,worst24
        openp.sort(key=lambda x:x['z'])
        while openp and openp[0]['z']<=until:
            x=openp.pop(0); g=x['usd']; eq+=g; peak=max(peak,eq); dd=max(dd,100*(peak-eq)/peak); hist.append((x['z'],100*g/x['eq0']))
            w=sum(p for t,p in hist[-60:] if t>x['z']-86400); worst24=min(worst24,w)
    lasta=None; k=0
    for x in tr:
        if x['a']<since: continue
        settle(x['a'])
        if eq<=1: break
        k=k+1 if x['a']==lasta else 0
        if x['a']!=lasta: lasta=x['a']; k=0
        if batch is not None and k>=batch: continue
        R=sum(o['r'] for o in openp)
        if R+x['r']>cap+1e-9 or sum(o['lev'] for o in openp)+x['lev']>lev: continue
        if sum(o['r'] for o in openp if o['side']==x['side'])+x['r']>side+1e-9: continue
        if coin=='coin' and any(o['c']==x['c'] for o in openp): continue
        if coin=='side' and any(o['c']==x['c'] and o['side']==x['side'] for o in openp): continue
        if brake and sum(p for t,p in hist[-60:] if t>x['a']-86400)<=-brake: continue
        y=dict(x,usd=eq*x['pnl']/100,eq0=eq); openp.append(y); n+=1; taken.append(x); mxr=max(mxr,R+x['r']); mxn=max(mxn,len(openp))
    settle(1e12)
    return dict(n=n,eq=eq,dd=dd,w24=worst24,mxr=mxr,mxn=mxn,avg=st.mean([x['R'] for x in taken]) if taken else 0)
if __name__=='__main__':
    print('launched',len(live)); S0=int(dt.datetime(2025,3,4,tzinfo=dt.timezone.utc).timestamp())
    print('NONE since Mar 2025')
    for t in sorted(T,key=lambda x:int(x.split('-')[1])):
        r=run(T[t],since=S0); print(t,'strat',len({x['s'] for x in T[t]}),{k:round(v,2) if isinstance(v,float) else v for k,v in r.items()})
    V={'none':{},'cap15':dict(cap=15),'cap12':dict(cap=12),'cap9':dict(cap=9),'cap6':dict(cap=6),'one per coin':dict(coin='coin'),'one per coin+side':dict(coin='side'),'side9':dict(side=9),'brake6':dict(brake=6),'brake9':dict(brake=9),'batch3':dict(batch=3),'batch2':dict(batch=2),'lev10':dict(lev=10),'lev5':dict(lev=5),'cap9+coin':dict(cap=9,coin='side'),'cap9+coin+brake9':dict(cap=9,coin='side',brake=9),'cap12+coin':dict(cap=12,coin='side')}
    print('variant | median DD, worst DD | worst 24h | max open risk | trades kept | avg R')
    base=sum(run(t,since=S0)['n'] for t in T.values())
    for k,v in V.items():
        q=[run(t,since=S0,**v) for t in T.values()]; n=sum(x['n'] for x in q)
        print(f"{k:18} DD med {st.median(x['dd'] for x in q):5.1f} max {max(x['dd'] for x in q):5.1f} | 24h {min(x['w24'] for x in q):6.1f} | open {max(x['mxr'] for x in q):5.1f} n {max(x['mxn'] for x in q):3} | kept {100*n/base:5.1f}% | avgR {sum(x['avg']*x['n'] for x in q)/n:.3f} | logret/DD med {st.median((__import__('math').log(max(x['eq'],.01)/100))/max(x['dd'],1) for x in q):.3f}")
