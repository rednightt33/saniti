"""The value columns: one always-true test per measure and combination of settings, so every stock's value is read once and a limit
can be any number. Also the tests that check the page's own SMA, EMA and RSI at thirteen lengths against the worker."""
import json,copy
J=lambda m: json.dumps(m,sort_keys=True)
def all_values(jobs):
    cols={}
    for t in jobs:
        if t and t['kind']=='value': cols.setdefault(J(t['metric']),len(cols))
    return cols
ALWAYS={'kind':'value','op':'gt','value':-1e15}
jobs=json.load(open('jobs.json')); tf=json.load(open('jobs-tf.json'))
for src,name in((jobs,'v'),(tf,'v-tf')):
    c=all_values(src); json.dump(c,open(f'cols-{name}.json','w')); json.dump([{**ALWAYS,'metric':json.loads(m)} for m in c],open(f'jobs-{name}.json','w')); print(name,len(c))
# the check of the typed lengths
L=[1,2,3,5,9,14,20,37,50,63,100,137,200,250]; W=[1,3,20]; out=[]
P=lambda i,o,n:{'kind':'indicator','indicator':i,'output':o,'params':{'length':n}}
close={'kind':'price','field':'close'}
ev=lambda a,op,b,w:{'kind':'event','signal':{'lhs':a,'op':op,'rhs':b},'within':w}
for i,o in(('I01','sma'),('I02','ema')):
    for n in L:
        x=P(i,o,n); add=lambda k,t,**kw: out.append(dict(ind=i,n=n,k=k,t=t,**kw))
        if n>1:
            add(0,{'kind':'state','lhs':close,'op':'gt','rhs':x}); add(1,{'kind':'state','lhs':close,'op':'lt','rhs':x})
            for w in W: add(2,ev(close,'crosses_above',x,w),w=w); add(3,ev(close,'crosses_below',x,w),w=w)
            add('dist',{**ALWAYS,'metric':{'kind':'transform','fn':'pct_distance','of':x,'args':{}}}); add(7,{'kind':'value','op':'gt','value':0,'metric':{'kind':'transform','fn':'change','of':x,'args':{'bars':5}}})
        for n2 in(50,200):
            if n2==n: continue
            y=P(i,o,n2); add(8,{'kind':'state','lhs':x,'op':'gt','rhs':y},n2=n2); add(9,{'kind':'state','lhs':x,'op':'lt','rhs':y},n2=n2)
            for w in(3,20): add(10,ev(x,'crosses_above',y,w),n2=n2,w=w); add(11,ev(x,'crosses_below',y,w),n2=n2,w=w)
for n in L:
    x=P('I13','rsi',n); add=lambda k,t,**kw: out.append(dict(ind='I13',n=n,k=k,t=t,**kw))
    add('val',{**ALWAYS,'metric':x})
    for v in(30,50,70,27.5,61.3):
        for w in W: add('xa',ev(x,'crosses_above',{'value':v},w),v=v,w=w); add('xb',ev(x,'crosses_below',{'value':v},w),v=v,w=w)
    for w in(3,20): add(11,ev(x,'crosses_above',{**P('I13','smooth_ma',n)},w),w=w)
json.dump(out,open('chk.json','w')); json.dump([o['t'] for o in out],open('jobs-chk.json','w')); print('checks',len(out))
