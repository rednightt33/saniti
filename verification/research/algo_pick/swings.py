"""Clear swings on the weekly chart (the user 2026-12-13: train only where "swing high dan swing low-nya jelas ... instead of
sideways ... inspect it visually. Atau menggunakan data weekly chart"). A zigzag on weekly closes: a pivot is confirmed
when price reverses at least REV from the last extreme; a leg between two pivots is CLEAR when it moves at least MOVE
and lasts at least MINW weeks, otherwise sideways. Charts for the user's visual check.  python swings.py DATA_DIR OUT TICKER..."""
import json, sys
import pandas as pd, matplotlib
matplotlib.use('Agg'); import matplotlib.pyplot as plt
REV, MOVE, MINW = 0.30, 0.40, 4


def weekly(d, t):
    p = json.load(open(f'{d}/{t}/px.json')); px = pd.DataFrame(p['rows'], columns=p['columns'])
    px['date'] = pd.to_datetime(px.date); px = px.set_index('date').astype(float)
    w = px.resample('W-FRI').agg({'open': 'first', 'high': 'max', 'low': 'min', 'close': 'last', 'volume': 'sum'}).dropna()
    return px, w


def zigzag(w):
    """pivots on weekly closes: a high is confirmed when the close falls REV below the highest close since the last low,
    and the other way round: (date, price, 'H' or 'L')"""
    c = w.close; piv = []; trend = 0; hi_i = lo_i = c.index[0]; hi = lo = c.iloc[0]
    for i, v in c.items():
        if v > hi: hi, hi_i = v, i
        if v < lo: lo, lo_i = v, i
        if trend >= 0 and v <= hi * (1 - REV):
            piv.append((hi_i, hi, 'H')); trend = -1; lo, lo_i = v, i
        elif trend <= 0 and v >= lo * (1 + REV):
            piv.append((lo_i, lo, 'L')); trend = 1; hi, hi_i = v, i
    return piv


def legs(piv):
    out = []
    for (d0, p0, k0), (d1, p1, k1) in zip(piv, piv[1:]):
        mv = p1 / p0 - 1; wk = (d1 - d0).days / 7
        out.append({'start': d0.date(), 'end': d1.date(), 'dir': 'up' if p1 > p0 else 'down', 'move': mv, 'weeks': round(wk),
                    'clear': abs(mv) >= MOVE and wk >= MINW})
    return pd.DataFrame(out)


if __name__ == '__main__':
    d, out = sys.argv[1], sys.argv[2]
    for t in sys.argv[3:]:
        px, w = weekly(d, t); piv = zigzag(w); L = legs(piv)
        L.to_csv(f'{out}/{t}_legs.csv', index=False)
        print(f'\n{t}: {len(piv)} pivots, {len(L)} legs, {int(L.clear.sum())} clear (move >= {MOVE:.0%}, >= {MINW} weeks)')
        print(L.assign(move=L.move.map(lambda x: f'{x:+.0%}')).to_string(index=False))
        fig, ax = plt.subplots(figsize=(14, 5.5)); ax.plot(w.index, w.close, color='#222', lw=1)
        for _, r in L.iterrows():
            col = ('#1a9850' if r.dir == 'up' else '#d73027') if r.clear else '#bbbbbb'
            ax.axvspan(pd.Timestamp(r.start), pd.Timestamp(r.end), color=col, alpha=.18 if r.clear else .10, lw=0)
        for dd, pp, k in piv: ax.scatter([dd], [pp], color='#1a9850' if k == 'L' else '#d73027', s=22, zorder=3)
        ax.set_yscale('log'); ax.set_title(f'{t} mingguan: swing jelas (hijau naik, merah turun; gerak >= {MOVE:.0%}, >= {MINW} minggu; titik balik dari close mingguan, balik >= {REV:.0%}) vs sideways (abu-abu)', loc='left', fontsize=11)
        fig.tight_layout(); fig.savefig(f'{out}/{t}_swings.png', dpi=110); plt.close(fig)
