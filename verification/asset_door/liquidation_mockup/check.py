import json
S='/tmp/claude-0/s/880491391793/scratchpad/liq/'; R=json.load(open(S+'store.json'))['HYPE']['1h'][-900:]; P=json.load(open(S+'data/aix_CRYPTO_HYPE_1h.json'))['rows'][-900:]; n=len(R); end=R[-1][0]+3600; out={}
for i in range(1,n):
    t=R[i][0]; rise=R[i][14]+R[i][15]
    if rise<=0 or end-t>7*86400 : continue
    left=rise/R[i][6]
    for j in range(i+1,n): up,dn=R[j][14]+R[j][15],R[j][16]+R[j][17]; left*=1-dn/(R[j][6]-up+dn)
    e=(R[i-1][1]+R[i][1])/2
    for L in(25,50,100):
        q=e*(1-1/L)/.995; s=e*(1+1/L)/1.005
        if all(P[j][3]>q for j in range(i+1,n)): out['0|%.6f'%q]=out.get('0|%.6f'%q,0)+left
        if all(P[j][2]<s for j in range(i+1,n)): out['1|%.6f'%s]=out.get('1|%.6f'%s,0)+left
m=dict(json.load(open(S+'mine.json'))); miss=set(m)^set(out); print('levels',len(m),len(out),'only in one:',len(miss),list(miss)[:3],'worst difference',max(abs(m[k]/out[k]-1) for k in m if k in out))
