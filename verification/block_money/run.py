"""Applies blk.py to every stock and broker for the W sessions ending at a date. Usage: BLOCK_DIR=... python3 run.py 2026-12-23 60"""
import os
import json, glob, sys, pandas as pd, numpy as np
sys.path.insert(0,os.path.dirname(os.path.abspath(__file__))); import blk
os.chdir(os.environ['BLOCK_DIR'])
END=sys.argv[1]; W=int(sys.argv[2]) if len(sys.argv)>2 else 60
tot=json.load(open('tot.json')); days=sorted({x[0] for x in tot}); i1=days.index(END); span=days[i1-W+1:i1+1]
rows=[]
for f in sorted(glob.glob('rows/*.json')):
    a=f.split('/')[-1][:10]
    if a<=span[-1] and a>=days[max(0,days.index(span[0])-5)]: rows+= [r for r in json.load(open(f)) if span[0]<=r[0]<=span[-1]]
df,days,ADV=blk.panels(rows,tot); o,s,span=blk.window(df,days,ADV,END,W)
o.to_pickle(f'o_{END}_{W}.pkl'); s.to_pickle(f's_{END}_{W}.pkl')
print(END,W,span[0],'pairs',len(o),'with a step',int((o.k>0).sum()),'staircase',int(o.stair.sum()),'stocks with a staircase broker',o[o.stair].t.nunique(),'of',o.t.nunique())
