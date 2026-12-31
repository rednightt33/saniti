# the separate count: numpy on the published files, from what each figure means; none of the page's code
import json,gzip,glob,os,sys,datetime as dt,numpy as np
F=os.environ['REPLAY_FILES']+'/'; OUT=os.environ['REPLAY_OUT']+'/'; sec={'5m':300,'1h':3600,'1D':86400}
def raw(p):
    b=open(glob.glob(F+p+'*')[0],'rb').read(); return json.loads(gzip.decompress(b) if b[:2]==b'\x1f\x8b' else b)
nan=lambda v:np.array([np.nan if x is None else x for x in v],float)
def table(coin,tf):
    D=raw(f'deriv__CRYPTO__{coin}__{tf}-');
    if tf=='1D':
        k=raw(f'pack__CRYPTO__{coin}__price'); t=[x if isinstance(x,(int,float)) else int(dt.datetime.fromisoformat(x+'T00:00:00+00:00').timestamp()) for x in k.get('d') or k['t']]; P={'t':t,'c':k['c']}
    else: P=raw(f'intraday__CRYPTO__{coin}__{tf}-')
    t=np.array(P['t']); ix={x:i for i,x in enumerate(D['t'])}; pick=lambda n:np.array([np.nan if x not in ix or D[n][ix[x]] is None else D[n][ix[x]] for x in t],float)
    return t,np.array(P['c'],float),{**{n:pick(n) for n in ('c','oi','fr','lo','sh','fu','ls','fv','su')},'H':np.array((k if tf=='1D' else P)['h'],float),'L':np.array((k if tf=='1D' else P)['l'],float)}
def figures(coin,tf):
    t,c,d=table(coin,tf); n=len(t); prev=lambda v,k=1:np.concatenate([np.full(k,np.nan),v[:-k]]) if k<n else np.full(n,np.nan)
    sma=np.array([np.nan if i<19 else c[i-19:i+1].mean() for i in range(n)]); liq=d['lo']*d['c']; doi=d['oi']-prev(d['oi']); up=d['c']-prev(d['c']); pct=100*doi/prev(d['oi']); fund=d['fr']*100; oi=(d['oi']/prev(d['oi'],12)-1)*100
    known=~np.isnan(doi)&~np.isnan(up); xl=np.where(known,np.where((doi>0)&(up>0),pct,0),np.nan); xs=np.where(known,np.where((doi>0)&(up<0),1,0),np.nan)
    p97=np.full(n,np.nan); have=[]
    for i,x in enumerate(liq):
        if np.isnan(x): continue
        have.append(x)
        if len(have)>=300: p97[i]=np.percentile(have[-300:],97)
    return t,c,sma,liq,p97,fund,xl,xs,oi
def exhausted(coin,tf):
    # DV20 by its definition (terminal/src/app/lab/deriv/exhaustion.ts), written before the page's own: the signs of a rise that runs out, of a fall, and the first candle of three or more; nan: so few can be told that three cannot be reached. A limit of zero is none: hardly a candle had a liquidation
    t,c,d=table(coin,tf); n=len(t); ok=np.isfinite; back=lambda b,m=5:np.array([b[max(0,i-m+1):i+1].any() for i in range(n)])
    def edge(v,q,N=300,gap=0):      # the percentile of the last N values up to a candle, or up to the one before it (gap)
        o=np.full(n,np.nan); w=[]
        for i in range(n):
            if gap and len(w)>=N: o[i]=np.percentile(w[-N:],q)
            if ok(v[i]):
                w.append(v[i])
                if not gap and len(w)>=N: o[i]=np.percentile(w[-N:],q)
        return o
    z=np.full(n,np.nan)
    for i in range(49,n): w=c[i-49:i+1]; z[i]=(c[i]-w.mean())/w.std() if w.std()>0 else 0
    flow=np.array([np.nan if i<4 or not ok(d['fu'][i-4:i+1]).all() else d['fu'][i-4:i+1].sum() for i in range(n)]); ret=np.r_[np.nan,d['c'][1:]/d['c'][:-1]-1]; both=ok(ret)&ok(d['fu']); at=np.flatnonzero(both); held=np.full(n,np.nan)
    for j in range(300,len(at)):
        i=at[j]; w=at[j-300:j]; x,y=d['fu'][w],ret[w]
        if (x*x).sum()>0 and (x*y).sum()>0: e=(x*y).sum()/(x*x).sum()*d['fu'][i]; held[i]=np.sign(d['fu'][i]) if abs(d['fu'][i])>np.percentile(abs(x),90) and (ret[i]/e if e else 1)<.5 else 0
    doi=np.r_[np.full(10,np.nan),d['oi'][10:]/d['oi'][:-10]-1]; dc=np.r_[np.full(10,np.nan),c[10:]/c[:-10]-1]; low=edge(doi,20); ls=d['ls']/(1+d['ls']); out=[]
    with np.errstate(invalid='ignore'):
        for sg,best,forced in ((1,d['H'],d['sh']*d['c']),(-1,-d['L'],d['lo']*d['c'])):
            fade=np.zeros(n,bool)
            for i in range(20,n): w=best[i-19:i+1]; f=sg*flow[i-19:i+1]; m=np.nanmax(f) if ok(f).any() else 0; fade[i]=ok(flow[i]) and w[-5:].max()>=w.max() and m>0 and f[-1]<=m/2
            hot=edge(forced,97); fr,l=(edge(v,95 if sg>0 else 5) for v in (d['fr'],ls)); crowd=back((sg*d['fr']>sg*fr)|(sg*ls>sg*l)); liq=back((forced>hot)&(hot>0)); near=back(sg*z>=2); hold=back(held==sg)
            known=ok(flow).astype(int)+(ok(held)|hold)+ok(low)+((ok(hot)&((forced==0)|(hot>0)))|liq)+(ok(fr)&ok(l)|crowd); k=fade.astype(int)+hold+((sg*dc>0)&(doi<0)&(doi<low))+liq+crowd; score=np.where(near,k,0.).astype(float); score[known<3]=np.nan; first=np.zeros(n,bool); last=-99
            for i in range(n):
                if near[i] and k[i]>=3: first[i]=i-last>5; last=i
            out+=[score,first]
    return out
def broke(coin,tf,v2):
    # DV21 by its definition (terminal/src/app/lab/deriv/breakout.ts), written another way: every breakout is found first and followed to its end after, and the events are read off that
    t,c,d=table(coin,tf); n=len(t); c=np.array(c); h,l=d['H'],d['L']; ok=np.isfinite; tr=np.array([max(h[i]-l[i],abs(h[i]-c[max(i-1,0)]),abs(l[i]-c[max(i-1,0)])) for i in range(n)]); atr=lambda i:tr[i-13:i+1].mean() if i>=13 else np.nan
    def side(v,q):
        o=np.full(n,np.nan); w=[]
        for i in range(n):
            if not ok(v[i]): continue
            w.append(v[i]); w=w[-300:]
            if len(w)==300: o[i]=1 if v[i]>np.percentile(w,q) else -1 if v[i]<np.percentile(w,100-q) else 0
        return o
    haka,vol,spot,oi=side(d['fu'],80),side(d['fv'],80),side(d['su'],70),side(np.r_[np.nan,d['oi'][1:]/d['oi'][:-1]-1],70); cand={}
    if v2:       # the swings: a turn of the SMI after an extreme confirms the high (low) before it
        def ema(v,m):
            o=[None]*len(v); s=[]; e=None
            for i,x in enumerate(v):
                if x is None: continue
                if e is None:
                    s.append(x)
                    if len(s)==m: e=sum(s)/m
                else: e+=(x-e)*2/(m+1)
                o[i]=e
            return o
        hh=[None if i<13 else h[i-13:i+1].max() for i in range(n)]; ll=[None if i<13 else l[i-13:i+1].min() for i in range(n)]; a=ema(ema([None if x is None else c[i]-(x+ll[i])/2 for i,x in enumerate(hh)],5),5); b=ema(ema([None if x is None else x-ll[i] for i,x in enumerate(hh)],5),5)
        smi=[None if x is None or a[i] is None else 200*a[i]/x if x else 0. for i,x in enumerate(b)]; smi=[0. if b[i] is None else x for i,x in enumerate(smi)]; sig=ema(smi,5); st=0; sw=opp=None; top=bot=None; free=[False,False]; hi=lo=-1e99
        for i in range(n):
            dn=up=False
            if i and None not in (sig[i],sig[i-1],smi[i],smi[i-1]): dn=smi[i]<sig[i] and smi[i-1]>=sig[i-1]; up=smi[i]>sig[i] and smi[i-1]<=sig[i-1]
            hi=max(hi,smi[i]) if hi>-1e98 else smi[i]; lo=min(lo,smi[i]) if lo>-1e98 else smi[i]; rh=dn and hi>=20; rl=up and lo<=-20
            if dn or up: hi=lo=smi[i]
            if free[0] and c[i]>top and c[i-1]<=top: cand[i]=(1,top); free[0]=False
            if free[1] and c[i]<bot and c[i-1]>=bot: cand.setdefault(i,(-1,bot)); free[1]=False
            if st==0:
                if rh or rl: st=1 if rh else -1; sw=(h if rh else l)[i],i; opp=None
                continue
            hv,lv=(h,l) if st>0 else (-l,-h)       # one side alone: a developing low is a developing high of the prices turned over
            if i>sw[1] and (opp is None or lv[i]<opp[0]): opp=(lv[i],i)
            if (rl if st>0 else rh):
                if st>0: top=sw[0]; free[0]=True
                else: bot=sw[0]; free[1]=True
                q=opp or (lv[i],i); st=-st; sw=((q[0] if st<0 else -q[0]),q[1]); hv2,lv2=(h,l) if st>0 else (-l,-h); sw=(hv2[sw[1]] if st>0 else l[sw[1]],sw[1]); k=[(lv2[j],j) for j in range(i,sw[1],-1)]; opp=min(k,key=lambda x:(x[0],-x[1])) if k else None
            elif (h[i]>sw[0] if st>0 else l[i]<sw[0]): sw=((h if st>0 else l)[i],i); opp=None
    else:
        for i in range(20,n):
            a,b=h[i-20:i].max(),l[i-20:i].min()
            if c[i]>a: cand[i]=(1,a)
            elif c[i]<b: cand[i]=(-1,b)
    ev={f'{k}_{s}':np.zeros(n,bool) for k in ('new','strong','held','failed','retest') for s in ('up','dn')}; w={1:'up',-1:'dn'}; open_=None; beyond={1:-99,-1:-99}; back=None
    for i in range(n):
        got=cand.get(i)
        if open_:      # how the one that runs stands on this close
            i0,s,lv=open_; end='failed' if s*(c[i]-lv)<0 else 'held' if i-i0>=5 else None
        else: end=None
        fresh=got and (v2 or not(open_ and got[0]==open_[1]) and i-beyond[got[0]]>5)
        if end:
            ev[f'{end}_{w[s]}'][i]=True; open_=None
            if end=='failed': beyond[s]=-99
        if fresh:
            s,lv=got; far=s*(c[i]-lv)/atr(i); q=sum(map(int,(haka[i]==s,vol[i]==1,far>=.5-1e-9,oi[i]==1,spot[i]==s))); ev[f'new_{w[s]}'][i]=True; ev[f'strong_{w[s]}'][i]=q>=3; open_=(i,s,lv); back=[i,s,lv,atr(i),far>=.5-1e-9,False]
        elif back:     # the way back to the level: only after half an ATR away, within 20 candles, and not once it has closed inside
            i0,s,lv,a,left,done=back
            if s*(c[i]-lv)<0 or i-i0>20: back=None
            elif not done and left and s*((l if s>0 else h)[i]-lv)<=(.1+1e-9)*a: ev[f'retest_{w[s]}'][i]=True; back[5]=True
            elif s*(c[i]-lv)>=(.5-1e-9)*a: back[4]=True
        if got: beyond[got[0]]=i
    return ev
if __name__=='__main__':
    what=sys.argv[1]; runs=[x.split(':') for x in sys.argv[2:]]
    if what=='thresholds':
        out={}
        for coin,tf in runs:
            t,c,sma,liq,p97,fund,xl,xs,oi=figures(coin,tf); w=t>=t[-1]-28*86400; q=lambda v,p:float(np.format_float_positional(np.nanpercentile(v[w],p),precision=4,fractional=False)); out[f'{coin}-{tf}']={'liq':q(liq,92),'fund':q(fund,40),'build':q(xl,90),'oi':q(oi,85)}
        json.dump(out,open(OUT+'thresholds.json','w'),indent=1); print(json.dumps(out))
    else:
        T=json.load(open(OUT+'thresholds.json')); bad=0; total=0
        for coin,tf in runs:
            g=json.load(open(OUT+f'got-{coin}-{tf}.json')); t,c,sma,liq,p97,fund,xl,xs,oi=figures(coin,tf); th=T[f'{coin}-{tf}']; s=sec[tf]; key=lambda x:dt.datetime.fromtimestamp(int(x),dt.UTC).strftime('%Y-%m-%d' if tf=='1D' else '%Y-%m-%dT%H:%M')
            P=lambda v:np.concatenate([[np.nan],v[:-1]]); ex=exhausted(coin,tf)
            with np.errstate(invalid='ignore'):
                want={'sma':((c>sma)&(P(c)<=P(sma)),None),'liq':(liq>th['liq'],liq),'liq97':((liq>p97)&(liq>0),None),'fund':((fund<th['fund'])&(P(fund)>=th['fund']),fund),'build':(xl>th['build'],xl),'isxs':(xs==1,None),'oi':(oi>th['oi'],oi),'exbuy':(ex[0]>1.5,ex[0]),'exsell':(ex[2]>1.5,ex[2]),'exmark':(ex[1],None),'exmarks':(ex[3],None),**{f'V{1+v}{k}':(m,None) for v in (0,1) for k,m in broke(coin,tf,v==1).items()}}
            inside=(t+s>g['from'])&(t+s<=g['end']); print(f'{coin} {tf}: {g["cycles"]} closes, twice {g["twice"]}, gaps {g["gaps"]}')
            for n,(m,v) in want.items():
                W={key(x):i for i,x in enumerate(t) if inside[i] and m[i]}; G={x[0]:x for x in g['got'][n] if not x[2]}; off=[k for k in set(W)&set(G) if v is not None and abs(G[k][1]-v[W[k]])>1e-6*max(1,abs(v[W[k]]))]; late=[x for x in g['got'][n] if x[3]]
                print(f'   {n:6} counted {len(W):4} fired {len(G):4} missing {sorted(set(W)-set(G))[:4]} extra {sorted(set(G)-set(W))[:4]} other value {len(off)} {[(k,G[k][1],v[W[k]]) for k in off[:2]]} late {len(late)}')
                total+=len(W); bad+=len(set(W)^set(G))+len(off)+len(late)
            bad+=g['twice']+len(g['gaps'])
        print(total,'firings counted;',bad,'wrong'); sys.exit(bool(bad))
