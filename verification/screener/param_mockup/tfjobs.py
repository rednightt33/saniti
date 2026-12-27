import json,re
ids=set(re.findall(r'[A-Za-z0-9_]+',open('../cat/tfids').read())); exec(open('gen.py').read().split("BR=[")[0])
jobs=[];m={}
for f in F:
    if f['id'] in ids and not f['off']:
        m[f['id']]=list(range(len(jobs),len(jobs)+len(f['choices']))); jobs+=[c['test'] for c in f['choices']]
json.dump(jobs,open('jobs-tf.json','w')); json.dump(m,open('tfmap.json','w')); print(len(m),len(jobs))
