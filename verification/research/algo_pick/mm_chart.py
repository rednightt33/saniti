"""Charts of the groups mm_detect.py found over 2021-2026: the price and each group's cumulative net (Rupiah), with the
insider trades of idx_event_annotation marked (reference only).  python mm_chart.py DATA_DIR OUT_DIR TICKER..."""
import json, sys
import numpy as np, pandas as pd, matplotlib
matplotlib.use('Agg'); import matplotlib.pyplot as plt
import mm_detect as M

d, out = sys.argv[1], sys.argv[2]
for t in sys.argv[3:]:
    br, px = M.load(d, t); P = M.panels(br); m = P['V'].index >= '2021-01-01'; P = {k: v.loc[m] for k, v in P.items()}
    comms, *_ = M.svn(P['net'], P['V'])
    rows = sorted([(M.behaviour(P, px, c), c) for c in comms], key=lambda r: -r[0]['share'])[:4]
    # the phases (data up to each day) of the largest group that is not a retail herd, shaded on the price
    lead = next(((b, g) for b, g in rows if M.role(b) != 'retail herd'), None)
    if lead:
        ph = M.phases(P, px, lead[1]); shade = {'ACC': '#fee08b', 'MARKUP': '#a6d96a', 'DIST': '#f4a582'}
        for k, col in shade.items():
            on = (ph == k).values; ix = ph.index
            i = 0
            while i < len(on):
                if on[i]:
                    j = i
                    while j + 1 < len(on) and on[j + 1]: j += 1
                    ax[0].axvspan(ix[i], ix[j], color=col, alpha=.55, lw=0, label=k if not any(l.get_label() == k for l in ax[0].patches) else None)
                    i = j + 1
                else: i += 1
    fig, ax = plt.subplots(2, 1, figsize=(13, 7.5), sharex=True, gridspec_kw={'height_ratios': [1.1, 1]})
    c = px.close[px.index >= '2021-01-01']; ax[0].plot(c.index, c.values, color='#222', lw=1)
    ax[0].set_title(f'{t}: harga dan kelompok kursi (broker × jenis investor) yang ditemukan dari data broker saja, 2021–2026', fontsize=11, loc='left')
    try:
        j = json.load(open(f'{d}/insider.json')); ins = pd.DataFrame(j['rows'], columns=j['columns'])
        ins = ins[(ins.ticker == t) & ins.broker_code.notna()]; ins['d'] = pd.to_datetime(ins.d)
        for act, col in (('BUY', '#1a9850'), ('SELL', '#d73027')):
            dd = ins[ins.action == act].d.unique(); dd = [x for x in dd if x in c.index]
            ax[0].scatter(dd, c.reindex(dd), s=14, color=col, zorder=3, label=f'insider {act.lower()} (broker tercatat)')
    except FileNotFoundError: pass
    if lead: ax[0].text(0.99, 0.97, 'arsir = fase kelompok ' + ' '.join(lead[1][:5]) + (' …' if len(lead[1]) > 5 else '') + ' (ACC kuning, MARKUP hijau, DIST oranye)',
                        transform=ax[0].transAxes, ha='right', va='top', fontsize=8)
    ax[0].legend(fontsize=8, loc='upper left')
    cols = ['#2166ac', '#b2182b', '#4dac26', '#7b3294']
    for (b, g), col in zip(rows, cols):
        cum = P['net'][g].sum(axis=1).cumsum() / 1e9
        lab = (' '.join(g) if len(g) <= 6 else ' '.join(g[:6]) + f' +{len(g) - 6}')
        ax[1].plot(cum.index, cum.values, color=col, lw=1.2,
                   label=f'[{M.role(b)}] {lab}  | porsi {b["share"]:.0%}, jual/beli {b["spread"]:+.0%}, lot/transaksi {b["lot_per_trade"]:.1f}×')
    ax[1].axhline(0, color='#999', lw=.6); ax[1].set_ylabel('net kumulatif (Rp miliar)'); ax[1].legend(fontsize=7.5, loc='lower left')
    fig.tight_layout(); fig.savefig(f'{out}/{t}_groups.png', dpi=110); plt.close(fig); print('wrote', f'{out}/{t}_groups.png')
