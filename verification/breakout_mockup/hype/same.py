import json,numpy as np, valid as V
P=json.load(open('same.json')); t0=1767225600; V.R['1h']=[r for r in V.R['1h'] if t0<=r[0]<=1798585200]; ev_all=[]
r=V.R['1h']; ev,(T,O,H,L,C)=V.events('1h')     # those with every figure known and an end
mine={int(e['t']):(e['s'],[int(x) for x in (e['a'][0],e['a'][1],e['d']>=.5,e['a'][3])],None if np.isnan(e['spot']) else int(e['spot']==1),round(e['d'],6),1 if e['held'] else -1) for e in ev}; bad=0;n=0
for t,s,b,m,d,st,rk,rn in P:
    if t not in mine or st==0: continue
    n+=1; a=mine[t]; page=(s,[b>>k&1 for k in range(4)],None if m>>4&1 else b>>4&1,round(d,6),st); bad+=page[0]!=a[0] or page[1]!=a[1] or page[2]!=a[2] or abs(page[3]-a[3])>1e-5 or page[4]!=a[4]
k=[[0,0],[0,0]]; badrec=0
for t,s,b,m,d,st,rk,rn in P:
    g=int(bin(b).count('1')>=3); badrec+=[rk,rn]!=k[g]
    if st: k[g][1]+=1; k[g][0]+=st==1
print('breakouts of the page',len(P),'compared',n,'differ',bad,'| record of the ones before: differ',badrec)
