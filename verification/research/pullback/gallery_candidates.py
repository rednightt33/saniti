"""Movement galleries of the candidate setups (the user 2026-12-17: "Ciri yang lolos jadi setup kandidat, lalu ukur dan beri
galeri"): per timeframe, training signals of each candidate (candidates.py) drawn at random (not by the data's label, so the
owner sees each candidate as it is), shown with the bars after the entry as in gallery_moves.py (60 daily, 90 four-hour,
140 hourly), the data's label hidden, tradable stocks only (the BSPA gate). The key file keeps each id's ticker, date,
candidate and labels.
  python3 -I gallery_candidates.py IND_DIR FP_DIR SIGNALS_CSV OUT_DIR"""
import json, os, sys
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import numpy as np
import pandas as pd
from boa import load
from gallery import HTML
from gallery_moves import chart, tradable, length, VIEW, INTRO, context
from candidates import CANDIDATES

SEED = 20261219
PER = {'1D': {'D2': 12}, '4h': {'H4c': 6, 'H4a': 5, 'H4b': 5}, '1h': {'H1a': 6, 'H1b': 5, 'H1c': 5}}
WORD = {'1D': 'harian', '4h': '4 jam', '1h': '1 jam'}

if __name__ == '__main__':
    ind, fp, signals, out = sys.argv[1:5]
    os.makedirs(out, exist_ok=True)
    sig = pd.read_csv(signals, low_memory=False)
    rng = np.random.default_rng(SEED)
    for tf, want in PER.items():
        F = pd.read_csv(f'{fp}/features_{tf}.csv.gz', low_memory=False)
        items, key, used = [], {}, set()
        for cid, ctf, name, conds in CANDIDATES:
            if cid not in want: continue
            m = np.ones(len(F), bool)
            for c in conds: m &= c(F).to_numpy()
            pool = F[m].sample(frac=1, random_state=int(rng.integers(1 << 31)))
            k = 0
            for _, f in pool.iterrows():
                r = sig[(sig.ticker == f['_ticker']) & (sig.tf == tf) & (sig.key == f['_key']) & (sig.cls == f['cls'])]
                if not len(r) or f['_ticker'] in used: continue
                r = r.iloc[0]
                if int(r.t) + VIEW[tf] > length(ind, r.ticker, tf) - 1 or not tradable(ind, r, tf): continue
                d = load(f'{ind}/{r.ticker}_{tf}.csv.gz')
                items.append({'cid': cid, 'dir': f'{cid}: {name} · urutan {r.cls}', 'img': chart(d, r, tf)})
                key[cid + str(k)] = {'ticker': r.ticker, 'key': r.key, 'cid': cid, 'cls': r.cls, 'label': r.label, 'works': int(r.works)}
                used.add(r.ticker); k += 1
                if k == want[cid]: break
        order = rng.permutation(len(items))
        items = [items[i] for i in order]; keys = list(key.values()); keys = [keys[i] for i in order]
        pre = {'1D': 'c', '4h': 'f', '1h': 'g'}[tf]
        final, fkey = [], {}
        for j, (it, kv) in enumerate(zip(items, keys), 1):
            iid = f'{pre}{j:02d}'
            final.append({'id': iid, 'dir': it['dir'], 'img': it['img']}); fkey[iid] = kv
        tag = f'CAND{tf.upper()}'
        html = (HTML.replace('__TITLE__', f'Galeri setup kandidat ({WORD[tf]})')
                .replace('__INTRO__', INTRO.replace('__N__', str(len(final))).replace('__EXP__', {'1D': '20', '4h': '30', '1h': '35'}[tf]).replace('__VIEW__', str(VIEW[tf]))
                         + ' Judul menyebut setup kandidatnya.')
                .replace('__QUESTION__', 'Lihat gerakan sesudah entri: apakah ini gerakan yang Anda anggap works?')
                .replace('Ya, pullback<kbd>1</kbd>', 'Works<kbd>1</kbd>').replace('Bukan<kbd>2</kbd>', 'Tidak<kbd>2</kbd>')
                .replace("'pb-g1-'", "'cand-g1-'").replace('__ITEMS__', json.dumps(final)).replace('__TAG__', tag))
        open(f'{out}/galeri_kandidat_{WORD[tf].replace(" ", "")}.html', 'w').write(html)
        json.dump(fkey, open(f'{out}/{tag}_key.json', 'w'), indent=1)
        print(tf, len(final), 'images', pd.Series([v['cid'] for v in fkey.values()]).value_counts().to_dict(),
              'works by data:', sum(v['works'] for v in fkey.values()))
