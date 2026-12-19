"""The filtered dictionary in groups (the user 2026-12-19: "Pisahkan hasilnya ya. Grup by time frame tertinggi yg dipakai, dan grup
antara yang pakai ISG dan yang tidak pakai ISG sama sekali. dan group juga by expentancy, win rate dan holding period"): the setup
details that passed step 1 of dictionary_filter.py, each with the highest timeframe its conditions read (derived from the feature
names: the signal's own 1h, the stock's higher 4h / daily / weekly, the daily broker flow, an index's timeframe) and whether any
condition reads an index (IHSG); then bands of expectancy, win rate and holding time. A model third reads every feature: its own
group. Writes kelompok_<setup>.csv and kelompok_<setup>.html beside the filter's files.
  python3 -I dictionary_groups.py DICT_DIR DRILL_JSON[,DRILL_JSON...]"""
import json, os, re, sys
SETUP = os.environ.get('SETUP', 'H1a'); TAG = SETUP.replace('+', '_plus')
import pandas as pd

out, drills = sys.argv[1], [x.partition(':')[0] for x in sys.argv[2].split(',')]
f = json.load(open(f'{out}/filter.json'))
RULES = {k: json.load(open(dj))['rules'] for k, dj in enumerate(drills, 1)}
RANK = {'1h': 0, '4h': 1, '1D': 2, '1W': 3}
TFN = {'1h': '1 jam', '4h': '4 jam', '1D': 'harian', '1W': 'mingguan', 'model': 'model (semua ciri)'}


def features_of(sid, kind):
    if kind == 'peta': return [sid.split('-peta-', 1)[1].rsplit('-k', 1)[0]]
    if kind == 'aturan':
        k = int(sid.split('-')[0][5:]); i = int(sid.split('aturan')[1])
        return [x[0] for x in RULES[k][i - 1]['defs']]
    return None


def tf_of(feat):
    """the timeframe a feature column reads, from its name (fingerprint.py's prefixes); a column without one is the signal's
    own bar (1h: shape, leg, price) unless it is daily by construction (flow, liquidity, the IHSG summary)"""
    m = re.match(r'^(?:(?:lower|higher)_|mkt_[A-Za-z0-9]+_)?(1D|4h|1h|1W|D):', feat)
    if m: return '1D' if m.group(1) == 'D' else m.group(1)
    if feat.startswith(('flowpath:', 'liq_', 'ihsg_')): return '1D'
    return '1h'


def uses_index(feat):
    return feat.startswith('mkt_') or feat.startswith('ihsg_')


def band(x, edges, labels):
    if x is None: return '–'
    for e, l in zip(edges, labels):
        if x < e: return l
    return labels[-1]


rows = []
for r in f['rows']:
    feats = features_of(r['id'], r['kind'])
    if feats is None: top, idx = 'model', 'model'
    else:
        top = max((tf_of(x) for x in feats), key=RANK.get)
        idx = 'pakai IHSG' if any(uses_index(x) for x in feats) else 'tanpa IHSG'
    m, rb = r['m'], r['robust'] or {}
    rows.append({'keluarga': f"K{r['family']}", 'jenis': r['kind'], 'syarat': r['desc'], 'tf_tertinggi': TFN[top], 'ihsg': idx,
                 'sinyal': r['n'], 'win_rate%': m.get('win%'), 'rr': m.get('payoff'), 'expectancy%': m.get('exp%'),
                 'ci_bawah%': (rb.get('exp_ci%') or [None])[0], 'ci_atas%': (rb.get('exp_ci%') or [None, None])[1], 'hold_hari': m.get('hold_days'),
                 'pf': m.get('pf'), 'lolos_kondisi_pasar': r['p2'], 'q': r['q'],
                 'ember_expectancy': band(m.get('exp%'), [2, 4, 6], ['< 2%', '2–4%', '4–6%', '≥ 6%']),
                 'ember_win_rate': band(m.get('win%'), [50, 55, 60], ['< 50%', '50–55%', '55–60%', '≥ 60%']),
                 'ember_hold': band(m.get('hold_days'), [5, 10, 15], ['< 5 hari', '5–10 hari', '10–15 hari', '≥ 15 hari'])})
D = pd.DataFrame(rows)
D.to_csv(f'{out}/kelompok_{TAG}.csv', index=False)
TF_ORDER = ['1 jam', '4 jam', 'harian', 'mingguan', 'model (semua ciri)']; IX = ['tanpa IHSG', 'pakai IHSG', 'model']
def fmt(x, nd=2, plus=False):
    return '–' if pd.isna(x) else ((f'{x:+.{nd}f}' if plus else f'{x:.{nd}f}').replace('.', ','))
N3 = sum(bool(x.get('p3')) for x in f['rows'])
html = ['<!doctype html><html lang="id"><head><meta charset="utf-8"><title>Kamus ' + SETUP + ' per kelompok</title><style>'
        'body{font:13px/1.45 Inter,system-ui,sans-serif;margin:0;background:#fafafa;color:#1a1a1a}main{padding:18px 16px 60px;max-width:1300px}'
        'h1{font-size:20px;margin:0 0 6px}h2{font-size:16px;margin:22px 0 6px}p{color:#444}table{border-collapse:collapse;background:#fff;margin:4px 0 10px}'
        'th,td{border-bottom:1px solid #eee;padding:5px 8px;text-align:left;vertical-align:top}th{background:#f3f3f3;font-weight:600}'
        'td.n{text-align:right;font-variant-numeric:tabular-nums;white-space:nowrap}.pos{color:#0a7d55}.neg{color:#c0392b}details{margin:4px 0}summary{cursor:pointer;font-weight:600}'
        '</style></head><body><main><h1>Kamus ' + SETUP + f' per kelompok: {len(f["rows"])} keluarga yang lolos saringan kualitas</h1>'
        f'<p>Setiap keluarga diwakili pemimpinnya. <b>Timeframe tertinggi</b> = timeframe paling besar yang dibaca syaratnya (1 jam = candle sinyal sendiri; '
        'flow broker, likuiditas dan ringkasan IHSG dibaca harian). <b>Pakai IHSG</b> = minimal satu syarat membaca IHSG. Model skor membaca semua ciri, jadi '
        f'kelompoknya sendiri. Acuan {SETUP} sendiri: expectancy {fmt(f["base_exp"], plus=True)}%. ' + (f'{N3} keluarga lolos langkah "bukan kebetulan" (q ≤ 0,10).' if N3 else 'Belum ada yang lolos langkah "bukan kebetulan" (q ≤ 0,10).') + '</p>']
g = D.groupby(['tf_tertinggi', 'ihsg'])
html.append('<h2>1. Ringkasan per timeframe tertinggi dan IHSG</h2><table><tr><th>Timeframe tertinggi</th><th>IHSG</th><th>Keluarga</th><th>Lolos kondisi pasar</th>'
            '<th>Median expectancy</th><th>Terbaik</th><th>Median win rate</th><th>Median hold (hari)</th><th>Median sinyal</th></tr>')
for tf in TF_ORDER:
    for ix in IX:
        if (tf, ix) not in g.groups: continue
        x = g.get_group((tf, ix))
        html.append(f"<tr><td>{tf}</td><td>{ix}</td><td class='n'>{len(x)}</td><td class='n'>{int(x['lolos_kondisi_pasar'].sum())}</td>"
                    f"<td class='n'>{fmt(x['expectancy%'].median(), 2, True)}%</td><td class='n'>{fmt(x['expectancy%'].max(), 2, True)}%</td>"
                    f"<td class='n'>{fmt(x['win_rate%'].median(), 1)}%</td><td class='n'>{fmt(x['hold_hari'].median(), 1)}</td><td class='n'>{int(x['sinyal'].median())}</td></tr>")
html.append('</table>')
for col, title, order in (('ember_expectancy', 'expectancy', ['< 2%', '2–4%', '4–6%', '≥ 6%']), ('ember_win_rate', 'win rate', ['< 50%', '50–55%', '55–60%', '≥ 60%']),
                          ('ember_hold', 'holding period', ['< 5 hari', '5–10 hari', '10–15 hari', '≥ 15 hari'])):
    html.append(f'<h2>{2 + ["ember_expectancy", "ember_win_rate", "ember_hold"].index(col)}. Jumlah keluarga per {title}</h2><table><tr><th>Timeframe tertinggi</th><th>IHSG</th>'
                + ''.join(f'<th>{o}</th>' for o in order) + '</tr>')
    for tf in TF_ORDER:
        for ix in IX:
            if (tf, ix) not in g.groups: continue
            x = g.get_group((tf, ix))[col].value_counts()
            html.append(f"<tr><td>{tf}</td><td>{ix}</td>" + ''.join(f"<td class='n'>{int(x.get(o, 0))}</td>" for o in order) + '</tr>')
    html.append('</table>')
html.append('<h2>5. Daftar per kelompok (klik untuk membuka; urut expectancy)</h2>')
for tf in TF_ORDER:
    for ix in IX:
        if (tf, ix) not in g.groups: continue
        x = g.get_group((tf, ix)).sort_values('expectancy%', ascending=False)
        html.append(f"<details><summary>{tf} · {ix} ({len(x)} keluarga)</summary><table><tr><th>Keluarga</th><th>Jenis</th><th>Syarat (ditambahkan ke " + SETUP + ")</th><th>Sinyal</th>"
                    "<th>Win rate</th><th>RR</th><th>Expectancy</th><th>Rentang 95%</th><th>Hold (hari)</th><th>Kondisi pasar</th><th>q</th></tr>")
        for _, r in x.iterrows():
            html.append(f"<tr><td>{r['keluarga']}</td><td>{r['jenis']}</td><td>{r['syarat']}</td><td class='n'>{r['sinyal']}</td><td class='n'>{fmt(r['win_rate%'], 1)}%</td>"
                        f"<td class='n'>{fmt(r['rr'])}</td><td class='n pos'><b>{fmt(r['expectancy%'], 2, True)}%</b></td>"
                        f"<td class='n'>{fmt(r['ci_bawah%'], 2, True)} s/d {fmt(r['ci_atas%'], 2, True)}</td><td class='n'>{fmt(r['hold_hari'], 1)}</td>"
                        f"<td>{'lolos' if r['lolos_kondisi_pasar'] else 'tidak'}</td><td class='n'>{fmt(r['q'])}</td></tr>")
        html.append('</table></details>')
html.append('</main></body></html>')
open(f'{out}/kelompok_{TAG}.html', 'w').write('\n'.join(html))
print(D.groupby(['tf_tertinggi', 'ihsg']).agg(n=('sinyal', 'size'), exp=('expectancy%', 'median'), wr=('win_rate%', 'median'), hold=('hold_hari', 'median')).round(2).to_string())
