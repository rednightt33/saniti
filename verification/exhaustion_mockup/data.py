import json,collections
from proto import *
from proto2 import absR
from make import fade,marks,build
D0='/tmp/claude-0/s/880491391793/scratchpad/l11/look-data/'
def cohort(ks,topn,boards,inv,R):
    day=collections.defaultdict(lambda:collections.defaultdict(float))
    for d,b,i,m,bv,sv,*_ in json.load(open(D0+'bk_BBRI.json'))['rows']:
        if m in boards and i in inv: day[d][b]+=bv-sv
    B,Sx=np.full(len(ks),np.nan),np.full(len(ks),np.nan)
    for i in range(R-1,len(ks)):
        tot=collections.Counter()
        for k in ks[i-R+1:i+1]:
            for b,v in day[k].items(): tot[b]+=v
        v=sorted(tot.values()); B[i]=sum(x for x in v[-topn:] if x>0); Sx[i]=-sum(x for x in v[:topn] if x<0)
    return B,Sx
def fadeR(D,f,s,trend=20,near=5,left=.5):          # f: a size already summed over its rolling days, of the side that pushes the price
    ext=D['h'] if s>0 else -D['l']; n=len(ext); r=np.zeros(n,bool)
    for i in range(trend,n): w=ext[i-trend+1:i+1]; best=np.nanmax(f[i-trend+1:i+1]) if np.isfinite(f[i-trend+1:i+1]).any() else 0; r[i]=w[-near:].max()>=w.max() and best>0 and f[i]<=left*best
    return r
def pack(D,o):
    n=len(D['c']); sc={k:o[k]['score'] for k in o}; mb,ms=marks(sc['buy']),marks(sc['sell'])
    return dict(t=D['t'],b=[int(x) for x in sc['buy']],s=[int(x) for x in sc['sell']],fb=[int(x) for x in o['buy']['far']],fs=[int(x) for x in o['sell']['far']],eb=[[int(v[i]) for v in o['buy']['ev']] for i in range(n)],es=[[int(v[i]) for v in o['sell']['ev']] for i in range(n)],mb=[int(x) for x in mb],ms=[int(x) for x in ms])
out={}
H=coin('HYPE'); CUT=7740; out['HYPE']=pack(H,build(H,'coin'))
S=stock(); base=build(S,'stock')
for name,top,bo,inv in (('3|both',3,('Regular',),('Foreign','Domestic')),('10|both',10,('Regular',),('Foreign','Domestic')),('3|Foreign',3,('Regular',),('Foreign',)),('3|Domestic',3,('Regular',),('Domestic',))):
    B,X=cohort(S['t'],top,bo,inv,5); o={}
    for s,nm,f in ((1,'buy',B),(-1,'sell',X)):
        e=base[nm]['ev']; ev=[e[0],e[1],e[2],fadeR(S,f,s),e[3]]; o[nm]=dict(far=base[nm]['far'],ev=ev,score=np.where(base[nm]['far'],sum(v.astype(int) for v in ev),0))
    out['BBRI|'+name]=pack(S,o); q=out['BBRI|'+name]; W=150; n=len(S['t'])
    print(name,'marks all',[(S['t'][i],q['mb'][i]) for i in range(n) if q['mb'][i]],'sell',[(S['t'][i],q['ms'][i]) for i in range(n) if q['ms'][i]])
json.dump(out,open('data/exh.json','w'))
# the coin's own candles for the page, to the end of the stretch shown
p=json.loads(gzip.open(glob.glob(F+'intraday__CRYPTO__HYPE__1h*')[0]).read()); rows=[[p[k][i] for k in 'tohlcv'] for i in range(CUT)]
json.dump({'rows':rows},open('data/aix_CRYPTO_HYPE_1h.json','w')); d={}
for t,o,h,l,c,v in rows:
    k=dt.datetime.fromtimestamp(t,dt.timezone.utc).strftime('%Y-%m-%d'); x=d.get(k); d[k]=[k,o,h,l,c,v] if not x else [k,x[1],max(x[2],h),min(x[3],l),c,x[5]+v]
json.dump({'rows':list(d.values())},open('data/ax_CRYPTO_HYPE.json','w'))
import shutil,os
for f in ('px_BBRI','px_IHSG','bk_BBRI','brokers','ix_BBRI_1h','ix_BBRI_4h','ix_BBRI_15m','ix_BBRI_5m'): shutil.copy(D0+f+'.json','data/')
