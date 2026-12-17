"""The movement gallery of the B/O/A family (the user 2026-12-17: "jadi tugasmu adalah kamu melempar kepada saya mana
movement yang kira-kira saya deem works, mana yang tidak agar terlebih dahulu kita bisa tahu mana yang dicari"): training
signals of boa.py shown WITH the bars after the entry (to the expiry), so the owner marks which movements he deems working.
The data's label (success / fail / expired by LOCK.json) is not shown, so his eye is not led by it; the key file keeps it,
to compare his answers with the 2R rule. Per timeframe 16 signals: 6 labelled success, 6 fail, 4 expired by the data,
different stocks, a fixed seed. No ticker, date or price on the charts (market data: kept out of Git).
  python3 -I gallery_moves.py IND_DIR SIGNALS_CSV OUT_DIR"""
import base64, io, json, os, sys
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import numpy as np
import pandas as pd
import matplotlib
matplotlib.use('Agg')
import matplotlib.pyplot as plt
from PIL import Image
from boa import load, EXPIRY, N_PA
from gallery import HTML

SEED, MIX = 20261218, {'success': 6, 'fail': 6, 'expired': 4}
# the bars shown after the entry (the user 2026-12-17: "Saya perlu lihat movement selanjutnya lebih jauh lagi dibanding
# sekarang yg kau kasih"): three times the daily expiry, four times the 1-hour one (about 20 sessions); the 2R rule's own
# window stays shaded. A signal is shown only when all these bars lie in the training data.
VIEW = {'1D': 60, '4h': 90, '1h': 140}
_LEN = {}
def length(ind, tk, tf):
    if (tk, tf) not in _LEN: _LEN[(tk, tf)] = len(load(f'{ind}/{tk}_{tf}.csv.gz'))
    return _LEN[(tk, tf)]
UP, DOWN = '#26a69a', '#ef5350'
HIGH_WORD = {'W': 'mingguan', 'D': 'harian', '4h': '4 jam'}
CTX = {'1D': 'W', '4h': 'D', '1h': 'D'}


_ADV = {}
def tradable(ind, r, tf):
    """the BSPA tradability gate the user approved there ("5M oke"), here for the gallery only: the 20-day average
    value of the last daily bar known at the signal >= Rp 5 bn, and the entry bar not locked (high > low)"""
    if r.ticker not in _ADV:
        d = pd.read_csv(f'{ind}/{r.ticker}_1D.csv.gz', usecols=['key', 'close', 'volume'])
        _ADV[r.ticker] = (d['key'].to_numpy(), (d['close'] * d['volume']).rolling(20).mean().to_numpy())
    keys, adv = _ADV[r.ticker]
    k = np.searchsorted(keys, r.key[:10], side='right' if tf == '1D' else 'left') - 1
    if k < 0 or not adv[k] >= 5e9: return False
    d = load(f'{ind}/{r.ticker}_{tf}.csv.gz')
    return d['high'].iloc[int(r.t) + 1] > d['low'].iloc[int(r.t) + 1]


def pick(sig, tf, rng, ind):
    g = sig[(sig.tf == tf) & (sig.not_entered == 0) & sig.label.notna()]
    big = g['cls'].value_counts(); g = g[g['cls'].isin(big[big >= 50].index)]   # orders with a readable sample only
    out, used = [], set()
    for lab, k in MIX.items():
        pool = g[g.label == lab].sample(frac=1, random_state=int(rng.integers(1 << 31)))
        for _, r in pool.iterrows():
            if r.ticker in used: continue
            if sum(1 for x in out if x.cls == r.cls) >= 3: continue
            if int(r.t) + VIEW[tf] > length(ind, r.ticker, tf) - 1: continue
            if not tradable(ind, r, tf): continue
            out.append(r); used.add(r.ticker)
            if sum(1 for x in out if x.label == lab) == k: break
    return [out[i] for i in rng.permutation(len(out))]


def chart(d, r, tf):
    O, H, L, C = (d[c].to_numpy(float) for c in ('open', 'high', 'low', 'close'))
    t, tA, c1 = int(r.t), int(r.tA), int(r.c1)
    a = next((i for i in range(c1 + 1, N_PA + 1) if H[tA - i] > H[tA - c1]), c1 + 1)
    first = min(x for x in (tA - a, int(r.tB), int(r.tO)) if x >= 0)
    lo, hi = max(0, first - 20), min(len(d) - 1, t + VIEW[tf])
    x = np.arange(lo, hi + 1)
    fig = plt.figure(figsize=(12.8, 7.6), dpi=100)
    ax = fig.add_axes([0.01, 0.03, 0.98, 0.94])
    for i in x:
        col = UP if C[i] >= O[i] else DOWN
        ax.vlines(i, L[i], H[i], color=col, lw=1)
        ax.add_patch(plt.Rectangle((i - 0.3, min(O[i], C[i])), 0.6, max(abs(C[i] - O[i]), 1e-9), color=col))
    span = np.nanmax(H[lo:hi + 1]) - np.nanmin(L[lo:hi + 1])
    entry, cut = float(r.entry), float(r.cut)
    tgt = entry + 2 * (entry - cut)
    ax.axvspan(t + 0.5, min(hi, t + EXPIRY[tf]) + 0.5, color='#ececec', lw=0, zorder=0)
    ax.axvline(t + 0.5, color='#888888', ls='--', lw=1)
    ax.hlines(H[tA - a], tA - a, tA, color='#111111', lw=2)
    ax.plot([tA - c1], [L[tA - c1]], 'o', color='#1e6fff', ms=9)
    ax.plot([tA], [L[tA] - 0.05 * span], '^', color='#7b2cbf', ms=12)
    ax.text(tA, L[tA] - 0.10 * span, 'A', ha='center', va='top', color='#7b2cbf', fontsize=13, weight='bold')
    if r.tB >= 0: ax.text(int(r.tB), L[int(r.tB)] - 0.10 * span, 'B', ha='center', va='top', color='#0a9d6e', fontsize=13, weight='bold')
    if r.tO >= 0: ax.text(int(r.tO), L[int(r.tO)] - 0.16 * span, 'O', ha='center', va='top', color='#d62828', fontsize=13, weight='bold')
    ax.hlines(entry, t + 0.5, hi + 0.5, color='#555555', lw=1.2)
    ax.hlines(cut, t + 0.5, hi + 0.5, color='#d62828', lw=1.2, ls='--')
    ax.hlines(tgt, t + 0.5, hi + 0.5, color='#0a9d6e', lw=1.2, ls='--')
    ax.set_ylim(min(np.nanmin(L[lo:hi + 1]), cut) - 0.22 * span, max(np.nanmax(H[lo:hi + 1]), tgt) + 0.05 * span)
    ax.set_xlim(lo - 1, hi + 2); ax.set_xticks([]); ax.set_yticks([])
    for sp in ax.spines.values(): sp.set_visible(False)
    buf = io.BytesIO(); fig.savefig(buf, format='png'); plt.close(fig)
    out = io.BytesIO(); Image.open(buf).convert('RGB').save(out, format='JPEG', quality=82)
    return base64.b64encode(out.getvalue()).decode()


def context(r, tf):
    h = CTX[tf]
    parts = [f'EMA {n} {"✓" if r.get(f"{h}>EMA{n}") is True or r.get(f"{h}>EMA{n}") == 1 else "✗"}' for n in (20, 50, 200)]
    return f'{HIGH_WORD[h]} close di atas: ' + ', '.join(parts)


INTRO = ("__N__ gambar dari data harga nyata periode latihan (tanpa nama saham, tanggal atau harga), kali ini LENGKAP dengan "
         "gerakan sesudah entri. Huruf di bawah candle: B = label BULL Alpha Extract (BDO), O = outlier Alpha Volatile (titik merah "
         "di bawah pita), A = candle tembus Candle A (segitiga ungu; garis hitam = level Candle A, titik biru = Candle 1). Garis "
         "putus-putus abu = entri (open candle sesudah A; B/O terjadi sebelum A atau di candle A); garis abu tebal = harga entri; merah putus-putus "
         "= titik batal (low Candle 1); hijau putus-putus = target 2R; area abu muda = jendela aturan 2R (__EXP__ candle), sesudahnya gerakan lanjutan sampai __VIEW__ candle sesudah entri. Judul menyebut "
         "urutannya dan posisi timeframe besar terhadap EMA. Nilai gerakannya sendiri: apakah ini gerakan yang Anda anggap works? "
         "Bila tidak atau ragu, tulis alasannya.")

if __name__ == '__main__':
    ind, signals, outdir = sys.argv[1:4]
    os.makedirs(outdir, exist_ok=True)
    sig = pd.read_csv(signals, low_memory=False)
    rng = np.random.default_rng(SEED)
    for tf, tag, word in (('1D', 'BOA1D', 'harian'), ('1h', 'BOA1H', '1jam')):
        items, key = [], {}
        for k, r in enumerate(pick(sig, tf, rng, ind), 1):
            d = load(f'{ind}/{r.ticker}_{tf}.csv.gz')
            iid = f'{"d" if tf == "1D" else "h"}{k:02d}'
            items.append({'id': iid, 'dir': f'{r.cls} · {context(r, tf)}', 'img': chart(d, r, tf)})
            key[iid] = {'ticker': r.ticker, 'key': r.key, 'cls': r.cls, 'label': r.label, 'ret': round(float(r.ret), 4)}
        html = (HTML.replace('__TITLE__', f'Galeri gerakan B/O/A ({"harian" if tf == "1D" else "1 jam"})')
                .replace('__INTRO__', INTRO.replace('__N__', str(len(items))).replace('__EXP__', str(EXPIRY[tf])).replace('__VIEW__', str(VIEW[tf])))
                .replace('__QUESTION__', 'Lihat gerakan sesudah entri: apakah ini gerakan yang Anda anggap works?')
                .replace('Ya, pullback<kbd>1</kbd>', 'Works<kbd>1</kbd>').replace('Bukan<kbd>2</kbd>', 'Tidak<kbd>2</kbd>')
                .replace("'pb-g1-'", "'boa-g3-'").replace('__ITEMS__', json.dumps(items)).replace('__TAG__', tag))
        open(f'{outdir}/galeri_gerakan_boa_{word}.html', 'w').write(html)
        json.dump(key, open(f'{outdir}/{tag}_key.json', 'w'), indent=1)
        print(tf, len(items), 'images', dict(pd.Series([v['label'] for v in key.values()]).value_counts()))
