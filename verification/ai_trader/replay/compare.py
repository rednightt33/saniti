import re,json,random,sys
p='/tmp/claude-0/s/462163595906/scratchpad/mk/'; t=open(p+'rep4.log').read(); s=json.load(open(p+'state_rep3.json')); random.seed(7); H1,M15=int(sys.argv[1]),int(sys.argv[2])
def say(v,since):
    W,L=[x for x in v if x>0],[x for x in v if x<=0]; n=len(v)
    if not n: return [since or 0,0]+[None]*7
    B=sorted(sum(random.choices(v,k=n))/n for _ in range(4000)) if n>=5 else None; r=lambda x:None if x is None else round(x,2)
    return [since or 0,n,r(100*len(W)/n),r(sum(W)/len(W)) if W else None,r(sum(L)/len(L)) if L else None,r(sum(v)/n),r(B[100]) if B else None,r(B[3899]) if B else None,r(sum(W)/-sum(L)) if L and sum(L) else None]
tf={m[1]+'|'+m[2]:m[3] for m in re.finditer(r'^RULE (\S+) (\S+) \S+ (\S+) signals',t,re.M)}; R={}
for m in re.finditer(r'^TRADES (\[.*\])$',t,re.M): who,name,ver,coin,since,v=json.loads(m[1]); R.setdefault(f'{who}|{name}|{ver}',{})[coin]=(since,v)
own={}
for tr in s['traders']:
    for q in tr['strategies']+(tr.get('before') or []):
        o=(q.get('own') or [None])[0]; e=o and next((x for x in tr['experiments'] if x['experiment_id']==o['experiment_id']),None); own[f"{tr['trader']}|{q['name']}|{q['version']}"]=o and (o['experiment_id'],o['trades'],round(o['win_rate_pct'],1),round(o['average_net_pct'],2),{c[7:]:x[:3] for c,x in zip(e['tickers'],dict(e['grid'])[o['rule']]) if x} if e and e.get('grid') and o['rule'] in dict(e['grid']) else {})
out={}
for k,C in R.items():
    f=tf.get('|'.join(k.split('|')[:2]),''); o=own.get(k); past=o and o[0]<190; begin=(M15 if f=='15m' else H1) if past else 0
    cut={c:[x for h,x in v if h*3600>=begin] for c,(b,v) in C.items()}; first=max(begin,min((b for b,_ in C.values() if b),default=0))
    out[k]={'tf':f,'coins':{c:say([x for _,x in v],b) for c,(b,v) in C.items()},'all':say([x for _,v in C.values() for _,x in v],min((b for b,_ in C.values() if b),default=0)),'same':{'since':first,'coins':{c:say(v,first) for c,v in cut.items()},'all':say([x for v in cut.values() for x in v],first)}}
    print(k,f,'ALL',out[k]['all'][1:],'| SAME',out[k]['same']['all'][1:],'| AI',o and o[:4]); [print('    ',c,out[k]['coins'][c][1],'same',out[k]['same']['coins'][c][1:3]+out[k]['same']['coins'][c][5:8],'AI',(o or [0]*5)[4] and o[4].get(c)) for c in C]
json.dump(out,open(p+'rp4.json','w'))
