from proto import *
import proto
def absR(x,c,R,N,q,moved):
    X=roll(x,R); r=np.r_[np.full(R,np.nan),c[R:]/c[:-R]-1]; return absorbed(X,r,N,q,moved)
for name,D,k,N in (('HYPE',coin('HYPE'),'coin',300),('BBRI',stock(),'stock',120)):
    c=D['c']; o=score(D,k)
    for R,q,mv in ((1,95,.25),(1,90,.25),(1,90,.5),(5,90,.25),(5,90,.5),(5,80,.5)):
        b=absR(D['fu'],c,R,N,q,mv); print(name,'held',R,q,mv,'share of all',round(100*(b!=0).mean(),1),'in far buy',round(100*recent(b==1,5)[o['buy']['far']].mean()),'far sell',round(100*recent(b==-1,5)[o['sell']['far']].mean()))
D=stock(); f=roll(D['fo'],5); t=roll(D['top'],5); o=score(D,'stock')
print('foreign days negative',np.mean(f<0),'top10 net neg',np.nanmean(t<0))
for s,nm in ((1,'buy'),(-1,'sell')):
    far=o[nm]['far']; a=(s*f<0); b=(s*t<0); held=recent(absR(D['fu'],D['c'],5,120,80,.5)==s,5); vol=o[nm]['volume']; fade=o[nm]['fading']
    sc=np.where(far,a.astype(int)+b+held+vol+fade,0); print(nm,'far',far.sum(),'foreign against',a[far].mean().round(2),'top against',b[far].mean().round(2),'held',held[far].mean().round(2),'score',np.bincount(sc,minlength=6))
    ep=[D['t'][i] for i in range(1,len(sc)) if sc[i]>=3 and sc[i-1]<3]; print(ep)
