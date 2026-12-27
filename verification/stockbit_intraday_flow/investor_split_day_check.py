import json; from investor_split import run
d='2026-12-21'; I=json.load(open('inv.json')); A,F,D=(I[k+'|REGULER'] for k in('ALL','FOREIGN','DOMESTIC')); P=json.load(open(f'pas_{d}.json')); g=lambda o,s,t,k=0:o[s].get(t,[0]*4)[k]
S=sorted({t for s in(0,1) for t in A[s]}); bad=0; R={}
for t in S:
    fb,fs=g(F,0,t)-g(P,0,t),g(F,1,t)-g(P,1,t); R[t]=(fb,fs); ab,as_=g(A,0,t),g(A,1,t); db=g(D,0,t)-(as_-(g(P,0,t))) if False else ab-fb
    bad+=not(-1<fb<=ab+1 and -1<fs<=as_+1 and g(P,0,t)<=as_+1 and g(P,1,t)<=ab+1)
    # frequencies: foreign aggressive count must be a count between 0 and the flow's
    bad+=not(0<=g(F,0,t,2)-g(P,0,t,2)<=g(A,0,t,2) and 0<=g(F,1,t,2)-g(P,1,t,2)<=g(A,1,t,2))
print('codes',len(S),'impossible results (must be 0)',bad)
b=lambda x:round(x/1e9,1); T4=[t for t in S if len(t)==4]; print('market bn: foreign flow buy',b(sum(R[t][0] for t in T4)),'sell',b(sum(R[t][1] for t in T4)),'of total',b(sum(g(A,0,t) for t in T4)),b(sum(g(A,1,t) for t in T4)))
for t in ('CDIA','GOTO','ANTM'):
    for k,s in (('BUY',0),('SELL',1)):
        r=run(k,t,maxs=40); v=r[0].get((t,k.lower(),'F'),0); print(t,k,'read directly',v,'by subtraction',R[t][s],'whole',r[3],'EQUAL' if abs(v-R[t][s])<1 else 'DIFFERENT',flush=True)
print('BBRI',[b(x) for x in R['BBRI']],'of',b(g(A,0,'BBRI')),b(g(A,1,'BBRI')))
