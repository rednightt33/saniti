import json,numpy as np, valid as V
D=json.load(open('/tmp/claude-0/s/880491391793/scratchpad/bq/hype/shares.json')); y=[];k=[];d=[];ch=[];r10=[]
for K,x in D.items():
    O,H,L,C=np.array(x['px'],float).T; n=len(C); p=np.r_[C[0],C[:-1]]; tr=np.maximum(H-L,np.maximum(abs(H-p),abs(L-p))); atr=np.array([np.nan if i<14 else tr[i-13:i+1].mean() for i in range(n)]); I=np.arange(max(20,n-900),n-6); W=np.array([(C[I+q]-C[I])/atr[I] for q in range(1,6)]); lo,hi=W.min(0),W.max(0)
    for i,s,lev,b,h in x['ev']:
        if not atr[i]>0: continue
        q=s*(C[i]-lev)/atr[i]; y.append(h); k.append(bin(b).count('1')); d.append(q); ch.append(np.mean(lo>=-q) if s>0 else np.mean(hi<=q)); r10.append(s*(C[i+10]/O[i+1]-1)-.004 if i+10<n else np.nan)
y,k,d,ch,r10=map(np.array,(y,k,d,ch,r10)); b,z=V.logit(np.c_[k,np.minimum(d,5)],y.astype(float)); print('17 shares',len(y),'held',round(100*y.mean(),1),'chance',round(100*ch.mean(),1),'| AUC supports',round(V.auc(k,y),3),'distance',round(V.auc(d,y),3),'| beside distance: supports z',round(z[0],1),'distance z',round(z[1],1))
for lab,m in (('0-2',k<3),('3',k==3),('4-5',k>3)): print(lab,'n',m.sum(),'held',round(100*y[m].mean()),'chance',round(100*ch[m].mean()),'| 10 days',V.fmt(V.stat(r10[m])))
