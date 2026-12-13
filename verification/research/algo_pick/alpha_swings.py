"""Swing highs and lows of the Terminal's I61 Alpha Bullish Price Structure on the weekly chart (the user 2026-12-13: "Buka
chart weekly, kemudian apply indikator alpha price structure. Dan you identify swing high dan swing low dari situ").
A port of apps/edge-bff/terminal/src/lab/index.ts structureRun (defaults K 14, D 5, E 5, threshold 40; ema seeded with the
SMA of its first n values as calc/indicators.ts ewm). Each swing: the bar of its extreme, its price, its class against the
swing of its side before it (HH/LH, HL/LL), and the bar it is confirmed on (SMI crosses back through the threshold).
  python alpha_swings.py DATA_DIR OUT_DIR TICKER..."""
import json, sys
import numpy as np, pandas as pd, matplotlib
matplotlib.use('Agg'); import matplotlib.pyplot as plt
K, D, E, TH = 14, 5, 5, 40.0


def ema(x, n):
    a = 2 / (n + 1); o = np.full(len(x), np.nan); prev = None; s = c = 0
    for i, v in enumerate(x):
        if np.isnan(v):
            if prev is None: s = c = 0
            continue
        if prev is None:
            s += v; c += 1
            if c == n: prev = s / n; o[i] = prev
        else: prev = a * v + (1 - a) * prev; o[i] = prev
    return o


def weekly(d, t):
    p = json.load(open(f'{d}/{t}/px.json')); px = pd.DataFrame(p['rows'], columns=p['columns'])
    px['date'] = pd.to_datetime(px.date); px = px.set_index('date').astype(float)
    return px.resample('W-FRI').agg({'open': 'first', 'high': 'max', 'low': 'min', 'close': 'last', 'volume': 'sum'}).dropna()


def swings(w):
    H, L, C = w.high.values, w.low.values, w.close.values; n = len(C)
    hh = pd.Series(H).rolling(K).max().values; ll = pd.Series(L).rolling(K).min().values
    a = ema(ema(C - (hh + ll) / 2, D), E); b = ema(ema(hh - ll, D), E)
    smi = np.where((b == 0) | np.isnan(b), np.nan, 200 * a / b)
    ev = []; trH = trL = False; tH = tL = np.nan; tHB = tLB = -1; lastSH = lastSL = None
    for t in range(1, n):
        s, s1 = smi[t], smi[t - 1]
        if np.isnan(s) or np.isnan(s1): continue
        if s > TH and s1 <= TH: trH, tH, tHB = True, H[t], t
        if trH and s > TH and H[t] > tH: tH, tHB = H[t], t
        if trH and s < TH and s1 >= TH:
            cls = None if lastSH is None else ('HH' if tH > lastSH else 'LH')
            ev.append({'kind': 'H', 'bar': w.index[tHB], 'price': tH, 'cls': cls, 'confirmed': w.index[t]}); lastSH = tH; trH = False
        if s < -TH and s1 >= -TH: trL, tL, tLB = True, L[t], t
        if trL and s < -TH and L[t] < tL: tL, tLB = L[t], t
        if trL and s > -TH and s1 <= -TH:
            cls = None if lastSL is None else ('HL' if tL > lastSL else 'LL')
            ev.append({'kind': 'L', 'bar': w.index[tLB], 'price': tL, 'cls': cls, 'confirmed': w.index[t]}); lastSL = tL; trL = False
    return pd.DataFrame(ev).sort_values('bar').reset_index(drop=True), pd.Series(smi, index=w.index)


def legs(S):
    """from each swing to the next swing of the other side (a run of same-side swings keeps its most extreme)"""
    keep = []
    for _, r in S.iterrows():
        if keep and keep[-1]['kind'] == r.kind:
            if (r.kind == 'H' and r.price > keep[-1]['price']) or (r.kind == 'L' and r.price < keep[-1]['price']): keep[-1] = r.to_dict()
        else: keep.append(r.to_dict())
    out = []
    for a, b in zip(keep, keep[1:]):
        out.append({'from': f"{a['kind']}{'/' + a['cls'] if isinstance(a['cls'], str) else ''}", 'start': a['bar'].date(), 'to': f"{b['kind']}{'/' + b['cls'] if isinstance(b['cls'], str) else ''}",
                    'end': b['bar'].date(), 'dir': 'up' if b['kind'] == 'H' else 'down', 'move': b['price'] / a['price'] - 1,
                    'weeks': round((b['bar'] - a['bar']).days / 7)})
    return pd.DataFrame(out), keep


if __name__ == '__main__':
    d, out = sys.argv[1], sys.argv[2]
    for t in sys.argv[3:]:
        w = weekly(d, t); S, smi = swings(w); Lg, keep = legs(S)
        S.to_csv(f'{out}/{t}_alpha_swings.csv', index=False); Lg.to_csv(f'{out}/{t}_alpha_legs.csv', index=False)
        print(f'\n{t}: {len(S)} swings ({(S.kind == "H").sum()} high, {(S.kind == "L").sum()} low), {len(Lg)} legs between alternating swings')
        print(Lg.assign(move=Lg.move.map(lambda x: f'{x:+.0%}')).to_string(index=False))
        fig, ax = plt.subplots(2, 1, figsize=(15, 7), sharex=True, gridspec_kw={'height_ratios': [3, 1]})
        for i, r in w.iterrows():
            col = '#26a69a' if r.close >= r.open else '#ef5350'
            ax[0].vlines(i, r.low, r.high, color=col, lw=.7); ax[0].vlines(i, min(r.open, r.close), max(r.open, r.close), color=col, lw=2.6)
        for a, b in zip(keep, keep[1:]):
            ax[0].axvspan(a['bar'], b['bar'], color='#1a9850' if b['kind'] == 'H' else '#d73027', alpha=.08, lw=0)
        for _, r in S.iterrows():
            up = r.kind == 'H'; txt = ('Swing High' if up else 'Swing Low') + (f' {r.cls}' if isinstance(r.cls, str) else '')
            ax[0].annotate(txt, (r.bar, r.price), xytext=(0, 9 if up else -9), textcoords='offset points', ha='center', va='bottom' if up else 'top',
                           fontsize=6.5, color='white', bbox=dict(boxstyle='round,pad=0.2', fc='#e53935' if up else '#1e63d6', ec='none'))
        ax[0].set_yscale('log'); ax[0].set_title(f'{t} mingguan + Alpha Bullish Price Structure (SMI {K}/{D}/{E}, ambang {TH:.0f}): swing high merah, swing low biru', loc='left', fontsize=11)
        ax[1].plot(smi.index, smi.values, color='#444', lw=.9); ax[1].axhline(TH, color='#e53935', lw=.6); ax[1].axhline(-TH, color='#1e63d6', lw=.6); ax[1].set_ylabel('SMI')
        fig.tight_layout(); fig.savefig(f'{out}/{t}_alpha_swings.png', dpi=110); plt.close(fig)
