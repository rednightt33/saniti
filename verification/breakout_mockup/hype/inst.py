import json,collections,os,statistics as st
S='/tmp/claude-0/s/880491391793/scratchpad/'
B=json.load(open(S+'bq/data/brokers.json')); B=B if isinstance(B,list) else B['rows']; cls={r[0]:r[2] for r in B}; print(collections.Counter(cls.values()))
for k in ('Institutional-heavy','Retail-heavy'): print(k,sorted(b for b,c in cls.items() if c==k))
def pctl(w,q): s=sorted(w); f=(len(s)-1)*q/100; k=int(f); return s[k]+((s[k+1] if k+1<len(s) else s[k])-s[k])*(f-k)
def corr(a,b): return st.correlation(a,b)
def load(px,bk):
    T={r[0]:i for i,r in enumerate(px)}; n=len(px); d={k:[0.]*n for k in ('inst','ret','for','dom_inst','for_inst')}; seen=set(); buy=[0.]*n
    for r in bk:
        t=T.get(r[0]); 
        if t is None or r[3]!='Regular': continue
        v=r[4]-r[5]; c=cls.get(r[1]); seen.add(t); buy[t]+=r[4]
        if c=='Institutional-heavy': d['inst'][t]+=v; d['for_inst' if r[2]=='Foreign' else 'dom_inst'][t]+=v
        if c=='Retail-heavy': d['ret'][t]+=v
        if r[2]=='Foreign': d['for'][t]+=v
    return T,min(seen),max(seen),{k:[sum(v[max(0,i-4):i+1]) for i in range(n)] for k,v in d.items()},[sum(buy[max(0,i-4):i+1]) for i in range(n)]
px=json.load(open(S+'bq/data/px_BBRI.json'))['rows']; bk=json.load(open(S+'bq/data/bk_BBRI.json'))['rows']; T,a,b,W,G=load(px,bk); i=T['2026-12-11']
print('BBRI broker data',px[a][0],px[b][0])
for k in ('inst','ret','for','dom_inst','for_inst'):
    w=W[k][i-119:i+1]; print(k,round(W[k][i]/1e9,1),'p30',round(pctl(w,30)/1e9,1),'p70',round(pctl(w,70)/1e9,1))
w=[W['inst'][j]-W['ret'][j] for j in range(i-119,i+1)]; print('inst-ret',round(w[-1]/1e9,1),'p30',round(pctl(w,30)/1e9,1),'p70',round(pctl(w,70)/1e9,1))
R=[]
for t in sorted(os.listdir(S+'exs/more')):
    p=S+f'exs/more/{t}/'; px=json.load(open(p+f'px_{t}.json'))['rows']; bk=json.load(open(p+f'bk_{t}.json'))['rows']; T,a,b,W,G=load(px,bk); r=range(a+4,b+1)
    f=lambda k:[W[k][j]/(G[j] or 1) for j in r]
    R.append((t,corr(f('inst'),f('for')),corr(f('inst'),f('ret')),corr(f('for'),f('ret')))); print(t,*(round(x,2) for x in R[-1][1:]))
print('median',*(round(st.median(x[k] for x in R),2) for k in (1,2,3)))
print('top 3 against foreign, institutions against foreign')
Q=[]
for t in sorted(os.listdir(S+'exs/more')):
    p=S+f'exs/more/{t}/'; px=json.load(open(p+f'px_{t}.json'))['rows']; bk=json.load(open(p+f'bk_{t}.json'))['rows']; T,a,b,W,G=load(px,bk); D=collections.defaultdict(collections.Counter)
    for r in bk:
        i=T.get(r[0])
        if i is not None and r[3]=='Regular': D[i][r[1]]+=r[4]-r[5]
    top=[]
    for j in range(a+4,b+1):
        s=collections.Counter()
        for k in range(j-4,j+1):
            for x,v in D[k].items(): s[x]+=v
        v=sorted(s.values()); top.append((sum(x for x in v[-3:] if x>0)+sum(x for x in v[:3] if x<0))/(G[j] or 1))
    r=range(a+4,b+1); Q.append((corr(top,[W['for'][j]/(G[j] or 1) for j in r]),corr(top,[W['inst'][j]/(G[j] or 1) for j in r])))
print('median top3-foreign',round(st.median(x[0] for x in Q),2),'top3-inst',round(st.median(x[1] for x in Q),2))
