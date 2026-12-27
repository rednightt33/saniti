"""EXEC-CHART-PATTERNS, Refine: Falling Wedge (the user 2026-12-19: "Ini tuh bukan hanya masalah jarak candle loh ...
fingerprint bukan hanya jarak antar candle. Coba kau baca MD lagi"; REFINE_HANDOFF section 6 step 4): every figure of the
fingerprint, and the figures derived from the points (legs, wicks, the last low's depth), compared between the user's yes
and not-yes over galleries W1, W2 and W3: the AUC and the single cut that keeps most yes and removes most not-yes. Reads
the galleries' keys in out/wedge_gallery and the dataset (CP_DATASET idx_1d_300); prints only. A hint, never a decision:
W2 and W3 were sampled by distance, so distances are over-represented among the separators.

  python3 verification/chart_patterns/wedge_labels.py"""
import json,sys
d='verification/chart_patterns/datasets/idx_1d_300/'
ANS={'W1':"w01=Y w02=Y w03=R w04=Y w05=Y w06=R w07=Y w08=R w09=Y w10=Y w11=Y w12=R w13=R w14=R w15=Y w16=R w17=Y w18=Y w19=Y w20=Y w21=R w22=R w23=R w24=Y",
'W2':"w01=R w02=R w03=N w04=R w05=N w06=R w07=R w08=R w09=N w10=Y w11=Y w12=Y w13=R w14=R w15=N w16=R w17=Y w18=R w19=N w20=Y w21=N w22=Y w23=Y w24=Y w25=N w26=Y w27=N w28=R w29=Y w30=Y w31=R w32=Y w33=Y w34=R w35=Y",
'W3':"w01=Y w02=Y w03=R w04=Y w05=R w06=Y w07=Y w08=Y w09=Y w10=Y w11=Y w12=R w13=R w14=R w15=Y w16=Y w17=Y w18=Y w19=R w20=Y w21=Y w22=Y w23=R w24=R",
'W4':"w01=Y w02=Y w03=Y w04=Y w05=Y w06=Y w07=Y w08=Y w09=R w10=Y w11=Y w12=Y w13=Y w14=Y w15=Y w16=Y w17=R w18=Y w19=Y w20=Y w21=Y w22=Y w23=Y w24=Y",
'W5':" ".join(f"w{n:02d}=Y" for n in range(1,25))}
rows=[]
for tag,ans in ANS.items():
    a=dict(x.split('=') for x in ans.split())
    for it in json.load(open(f'verification/chart_patterns/out/wedge_gallery/key-{tag}.json'))['items']:
        st=json.load(open(d+it['ticker']+'.json')); R=[r for r in st['rows']]; dates=[str(r[0])[:10] for r in R]
        f={k:v for k,v in it['fingerprint'].items() if isinstance(v,(int,float))}
        ds=it['patternId'].split(':')[1:]; idx=[dates.index(x) for x in ds]; five=int(f['points'])==5
        hi=[idx[1],idx[3]] if five else [idx[0],idx[2]]; lo=[idx[0],idx[2]] if five else [idx[1]]
        ref=idx[0]+round(f['formation_bars']); x4=ref-round(f.get('last_low_age',0))
        pts=idx+([x4] if x4>idx[-1] else [])
        legs=[pts[i+1]-pts[i] for i in range(len(pts)-1)]
        span=R[idx[0]:max(pts)+1]; H=max(r[2] for r in span)-min(r[3] for r in span)
        g=dict(f)
        g['d_last_leg_DE']=x4-hi[1]; g['d_shortest_leg']=min(legs); g['d_upper_points']=hi[1]-hi[0]
        g['d_shortest_other_leg']=min(legs[:-1]) if len(legs)>1 else legs[0]
        g['d_leg_balance_min_over_max']=min(legs)/max(legs)
        g['d_DE_over_length']=(x4-hi[1])/max(1,x4-idx[0])
        g['wick_hi1']=(R[hi[0]][2]-max(R[hi[0]][1],R[hi[0]][4]))/H; g['wick_hi2']=(R[hi[1]][2]-max(R[hi[1]][1],R[hi[1]][4]))/H
        g['wick_max_upper_point']=max(g['wick_hi1'],g['wick_hi2'])
        lows=lo+[x4]; g['wick_max_lower_point']=max((min(R[i][1],R[i][4])-R[i][3])/H for i in lows)
        g['hi_bar_range_over_height']=max((R[i][2]-R[i][3])/H for i in hi)
        # last low depth: how far E retraces of the D height above lower previous low
        g['E_retrace_of_last_up_leg']=(R[hi[1]][2]-R[x4][3])/max(1e-9,R[hi[1]][2]-R[lo[-1]][3])
        g['upper_lower_drift_ratio']=f['lower_drift']/f['upper_drift'] if f.get('upper_drift') else 0
        rows.append((tag+it['id'],a[it['id']],g))
def sep(rows,keys=None,top=14):
    Y=[r for r in rows if r[1]=='Y']; N=[r for r in rows if r[1]!='Y']; out=[]
    for k in sorted({k for r in rows for k in r[2]}):
        y=[r[2][k] for r in Y if k in r[2]]; n=[r[2][k] for r in N if k in r[2]]
        if len(y)<8 or len(n)<8: continue
        auc=sum((a>b)+0.5*(a==b) for a in y for b in n)/(len(y)*len(n))
        best=None
        for c in sorted(set(y+n)):
            for dirn in ('>=','<='):
                ky=sum((v>=c) if dirn=='>=' else (v<=c) for v in y); kn=sum((v>=c) if dirn=='>=' else (v<=c) for v in n)
                sc=ky/len(y)-kn/len(n)
                if best is None or sc>best[0]: best=(sc,dirn,c,ky,len(y),len(n)-kn,len(n))
        out.append((abs(auc-.5),k,auc,best))
    for a,k,auc,b in sorted(out,reverse=True)[:top]:
        print(f"{k:34s} auc {auc:.2f}  keep {b[1]} {b[2]:.3g}: yes kept {b[3]}/{b[4]}, not-yes removed {b[5]}/{b[6]}")
print('ALL',len(rows),'Y',sum(r[1]=='Y' for r in rows)); sep(rows)
r2=[r for r in rows if r[2]['d_last_leg_DE']>=5]; print('\nAFTER D-E>=5:',len(r2),'Y',sum(r[1]=='Y' for r in r2)); sep(r2,top=12)
r3=[r for r in r2 if r[2]['d_upper_points']>=15]; print('\nAFTER D-E>=5 and X>=15:',len(r3),'Y',sum(r[1]=='Y' for r in r3)); sep(r3,top=10)
print('\nremaining not-yes after D-E>=5:')
for r in r2:
    if r[1]!='Y': g=r[2]; print(r[0],r[1],{k:round(g[k],2) for k in ['d_last_leg_DE','d_upper_points','d_shortest_other_leg','wick_max_upper_point','convergence','upper_drift','lower_drift','E_retrace_of_last_up_leg','longest_one_side_share','size_atr','prior_move'] if k in g})
