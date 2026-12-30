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
    return t,np.array(P['c'],float),{**{n:pick(n) for n in ('c','oi','fr','lo','sh','fu','ls')},'H':np.array((k if tf=='1D' else P)['h'],float),'L':np.array((k if tf=='1D' else P)['l'],float)}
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
                want={'sma':((c>sma)&(P(c)<=P(sma)),None),'liq':(liq>th['liq'],liq),'liq97':((liq>p97)&(liq>0),None),'fund':((fund<th['fund'])&(P(fund)>=th['fund']),fund),'build':(xl>th['build'],xl),'isxs':(xs==1,None),'oi':(oi>th['oi'],oi),'exbuy':(ex[0]>1.5,ex[0]),'exsell':(ex[2]>1.5,ex[2]),'exmark':(ex[1],None),'exmarks':(ex[3],None)}
            inside=(t+s>g['from'])&(t+s<=g['end']); print(f'{coin} {tf}: {g["cycles"]} closes, twice {g["twice"]}, gaps {g["gaps"]}')
            for n,(m,v) in want.items():
                W={key(x):i for i,x in enumerate(t) if inside[i] and m[i]}; G={x[0]:x for x in g['got'][n] if not x[2]}; off=[k for k in set(W)&set(G) if v is not None and abs(G[k][1]-v[W[k]])>1e-6*max(1,abs(v[W[k]]))]; late=[x for x in g['got'][n] if x[3]]
                print(f'   {n:6} counted {len(W):4} fired {len(G):4} missing {sorted(set(W)-set(G))[:4]} extra {sorted(set(G)-set(W))[:4]} other value {len(off)} {[(k,G[k][1],v[W[k]]) for k in off[:2]]} late {len(late)}')
                total+=len(W); bad+=len(set(W)^set(G))+len(off)+len(late)
            bad+=g['twice']+len(g['gaps'])
        print(total,'firings counted;',bad,'wrong'); sys.exit(bool(bad))
