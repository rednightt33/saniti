import json,re
n=0; agree=0; dif=[]; nc=[]
for l in open('/tmp/claude-0/s/462163595906/scratchpad/mk/rpr.log'):
    if l.startswith('OUT'): print(l.strip())
    if not l.startswith('ROW'): continue
    t,name,v,la,wrong,test,a,s,fr,own,coins=json.loads(l[4:]); n+=1
    both=[c for c,x in (coins or {}).items() if x[1] is not None and own and c in own]
    if wrong: print('WRONG',t,name,v,wrong[:200])
    if not both: nc.append(f'{t} {name} {test} n={a and a[0]}'); continue
    e,o=sum(coins[c][1] for c in both),sum(own[c][0] for c in both); on=sum(own[c][0]*(own[c][1] or 0) for c in both)/max(o,1)
    if abs(e-o)>=3 and abs(e-o)>.1*max(e,o): dif.append((t,name,v,'L' if la else '-',test,'edge',e,s and s[4],'ai',o,round(on,2)))
    else: agree+=1
print(n,'agree',agree,'differ',len(dif),'not compared',len(nc)); [print(d) for d in dif]; print(nc)
