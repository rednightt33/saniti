"""Block money: the candidate rule on daily broker rows (Regular board).
A day is judged against the stock's normal day, measured on the 60 sessions before it (no look-ahead).
  step day : |broker net| >= HI x normal day value of the stock, and >= FLOOR rupiah
  quiet day: |broker net| <= LO x normal day value (a day without a trade is quiet)
A broker is a staircase in a window of W sessions when it has a step day, at least QUIET of the days are quiet and at least CONC of
its whole net movement (the sum of |net|) sits on its step days. Block money of a stock = the sum of the step-day nets of its staircase brokers."""
import numpy as np, pandas as pd
P = dict(HI=0.05, LO=0.01, FLOOR=1e9, QUIET=0.5, CONC=0.8, BASE=60)
def panels(rows, tot, BASE=60):
    df = pd.DataFrame(rows, columns=['d','t','b','n','g']); tv = pd.DataFrame(tot, columns=['d','t','v'])
    days = sorted(tv.d.unique())
    V = tv.pivot_table(index='d', columns='t', values='v', aggfunc='sum').reindex(days).fillna(0.0)
    ADV = V.rolling(BASE, min_periods=BASE).median().shift(1)
    return df, days, ADV
def window(df, days, ADV, end, W=60, **kw):
    """Every (stock, broker) of the W sessions ending at `end`: its counts, its step days and whether it is a staircase."""
    p = {**P, **kw}; i1 = days.index(end); i0 = i1 - W + 1; assert i0 >= 0; span = days[i0:i1+1]
    w = df[(df.d >= span[0]) & (df.d <= span[-1])]; out = []; steps = []
    for t, x in w.groupby('t'):
        if t not in ADV.columns: continue
        adv = ADV[t].reindex(span).to_numpy()
        if not np.isfinite(adv).all() or (adv <= 0).any(): continue
        N = x.pivot_table(index='d', columns='b', values='n', aggfunc='sum').reindex(span).fillna(0.0); n = N.to_numpy(); a = np.abs(n)
        st = (a >= p['HI'] * adv[:,None]) & (a >= p['FLOOR']); qt = a <= p['LO'] * adv[:,None]
        mv = a.sum(0); smv = (a * st).sum(0); k = st.sum(0); q = qt.mean(0)
        conc = np.divide(smv, mv, out=np.zeros_like(mv), where=mv > 0)
        ok = (k > 0) & (q >= p['QUIET']) & (conc >= p['CONC'])
        out.append(pd.DataFrame({'t':t, 'b':N.columns, 'k':k, 'quiet':q, 'conc':conc, 'mv':mv, 'net_steps':(n * st).sum(0), 'in':(np.clip(n,0,None) * st).sum(0), 'out':(np.clip(n,None,0) * st).sum(0), 'net_all':n.sum(0), 'adv':np.median(adv), 'stair':ok}))
        ii, jj = np.nonzero(st)
        if len(ii): steps.append(pd.DataFrame({'t':t, 'b':N.columns.to_numpy()[jj], 'd':np.array(span)[ii], 'n':n[ii,jj], 'share':a[ii,jj] / adv[ii]}))
    return pd.concat(out, ignore_index=True), (pd.concat(steps, ignore_index=True) if steps else pd.DataFrame(columns=['t','b','d','n','share'])), span
