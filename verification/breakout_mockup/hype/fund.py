import json,gzip,glob,datetime as dt,numpy as np, valid as V
S='/tmp/claude-0/s/880491391793/scratchpad/bq/hype/'; d=json.loads(gzip.open(glob.glob(S+'f/deriv__CRYPTO__HYPE__1h-2026*')[0]).read()); at={t:i for i,t in enumerate(d['t'])}; P=json.load(open('v2.json'))['1h']; R=V.R['1h']; T=[r[0] for r in R]; C=[r[4] for r in R]
fr=[np.nan if x is None else x for x in d['fr']]; oi=d['oi']; ch=[np.nan]+[oi[i]/oi[i-1]-1 for i in range(1,len(oi))]; FR=V.line(fr,70); OI=V.line(ch,70); print('funding now',fr[-1],'median',np.nanmedian(fr),'max',np.nanmax(fr))
for e in P['ev']:
    i,s,lev=e[0],e[1],e[2]; j=at.get(T[i])
    if j is None or T[i]<1788220800: continue
    end=next((k for k in range(i+1,min(i+6,len(C))) if s*(C[k]-lev)<0),None)
    print(dt.datetime.fromtimestamp(T[i],dt.UTC).strftime('%d %b %H:%M'),'up' if s>0 else 'down',lev,'funding',fr[j],'crowded' if FR[j]==s and OI[j]==1 else '-', 'OI %+.2f%%'%(100*ch[j]),'failed' if end else 'held','24h',round(100*s*(C[min(i+24,len(C)-1)]/C[i]-1),1))
