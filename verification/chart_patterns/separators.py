"""EXEC-CHART-PATTERNS (CP42, the tuning round): which fingerprint measure separates the breakouts that reached from those
that failed, against the market-matched entries. Reads the per-breakout files measure_matched.py --mode market --dump
writes (they hold market data and stay out of Git):

    python3 verification/chart_patterns/separators.py DIR types TYPE [TYPE ...]    # every measure of each type
    python3 verification/chart_patterns/separators.py DIR measures NAME [NAME ...] # one measure over every type

DIR holds dump-<dataset>.json for the three datasets. A measure is split at its median per dataset; printed: the excess
(reach - matched, points) of the lower and the upper half, and for `types` the difference upper - lower in the build and
the check period. `types` lists only measures whose halves differ the same way in all three datasets (at most 12, the
largest first); `measures` tags such a type SAME. About 40 measures a type are read: a difference here is a lead to
check against a documented standard and the final test, not a result. In sample; nothing dated in the locked period."""
import json, sys, numpy as np
DIR, MODE, ARGS = sys.argv[1], sys.argv[2], sys.argv[3:]
DS=['idx_1d_300','idx_4h_200','idx_1h_300']
D={d:json.load(open(f'{DIR}/dump-{d}.json')) for d in DS}
types=ARGS if MODE == "types" else []
def ex(R):
    R=[r for r in R if r['stage'] in('reached','failed') and r['matched'] is not None]
    return (np.mean([(r['stage']=='reached')-r['matched'] for r in R])*100 if len(R)>=25 else np.nan, len(R))
for t in types:
    print('\n==',t, ' '.join(f"{ex([r for r in D[d] if r['type']==t])[0]:+.1f}/{ex([r for r in D[d] if r['type']==t])[1]}" for d in DS))
    feats=sorted({k for d in DS for r in D[d] if r['type']==t for k,v in r['fingerprint'].items() if isinstance(v,(int,float)) and not isinstance(v,bool)})
    out=[]
    for f in feats:
        row=[];ok=True
        for d in DS:
            R=[r for r in D[d] if r['type']==t and isinstance(r['fingerprint'].get(f),(int,float))]
            if len(R)<60: ok=False;break
            v=np.array([r['fingerprint'][f] for r in R]); m=np.median(v)
            lo=[r for r,x in zip(R,v) if x<=m]; hi=[r for r,x in zip(R,v) if x>m]
            if len(hi)<25 or len(lo)<25: ok=False;break
            # build/check consistency of the difference
            def diff(sel): 
                a,b=ex([r for r in hi if sel(r)])[0],ex([r for r in lo if sel(r)])[0]; return a-b
            row.append((ex(lo)[0],ex(hi)[0],m,diff(lambda r:r['build']),diff(lambda r:not r['build'])))
        if not ok or any(np.isnan(x[0]) or np.isnan(x[1]) for x in row): continue
        ds=[x[1]-x[0] for x in row]
        if all(x>0 for x in ds) or all(x<0 for x in ds): out.append((abs(np.mean(ds)),f,row))
    for sc,f,row in sorted(out,reverse=True)[:12]:
        print(f"  {f:34s}", ' | '.join(f"med {x[2]:.3g}: lo {x[0]:+5.1f} hi {x[1]:+5.1f} (b {x[3]:+.0f} c {x[4]:+.0f})" for x in row))
def ex2(R):
    R=[r for r in R if r['stage'] in('reached','failed') and r['matched'] is not None]
    return np.mean([(r['stage']=='reached')-r['matched'] for r in R])*100 if len(R)>=25 else np.nan
for f in (ARGS if MODE == "measures" else []):
    print('\n##',f)
    for t in sorted({r['type'] for d in DS for r in D[d]}):
        row=[]
        for d in DS:
            R=[r for r in D[d] if r['type']==t and isinstance(r['fingerprint'].get(f),(int,float))]
            if len(R)<60: row.append(None); continue
            v=np.array([r['fingerprint'][f] for r in R]); m=np.median(v)
            row.append((ex2([r for r,x in zip(R,v) if x<=m]),ex2([r for r,x in zip(R,v) if x>m]),len(R)))
        if all(x is None for x in row): continue
        ds=[x[1]-x[0] for x in row if x and not np.isnan(x[1]-x[0])]
        tag='SAME' if len(ds)==3 and (all(x>0 for x in ds) or all(x<0 for x in ds)) else ''
        print(f"  {t:28s}",' | '.join('      .      ' if x is None else f"{x[0]:+5.1f} {x[1]:+5.1f} n{x[2]:<5d}" for x in row),tag)
