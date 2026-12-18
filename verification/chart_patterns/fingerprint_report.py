"""EXEC-CHART-PATTERNS: the page of the flag's fingerprint study, for the user (plain Indonesian, pictures).

    python3 verification/chart_patterns/fingerprint_report.py --out PATH

Reads out/fingerprint_study/study-<profile>.json of the loose and the v1-candidate profile (fingerprint_study.py) and
writes one HTML page: how the engine finds a flag today, how the indicators move around the pole, whether they tell a
flag that reached its target from one that failed, and the three options of CP17 drawn. The page holds aggregate
figures of market data only (no ticker, no date, no price): it is kept outside Git all the same.
"""
import argparse
import html
import json
import math
from pathlib import Path

HERE = Path(__file__).resolve().parent
ap = argparse.ArgumentParser()
ap.add_argument('--out', required=True)
args = ap.parse_args()
L = json.loads((HERE / 'out' / 'fingerprint_study' / 'study-flag-v0-loose-uncalibrated.json').read_text())
V = json.loads((HERE / 'out' / 'fingerprint_study' / 'study-flag-v1-candidate.json').read_text())
S = L['summary']
pct = lambda x: f"{x * 100:.0f}%".replace('.', ',')
num = lambda x, d=2: f"{x:.{d}f}".replace('.', ',')
GREEN, RED, INK, MUTED = '#089981', '#f23645', '#1a1a1a', '#6b6b6b'

# ------------------------------------------------------------------ event-time charts
SEG = L['segments']; NPT = SEG['pre'] + SEG['pole'] + SEG['cons']


def event_chart(key, title, unit, ref=None):
    W, H, pl, pr, pt, pb = 330, 190, 40, 8, 26, 34
    g = L['paths'][key]
    vals = [v for grp in g.values() for arr in grp for v in arr if v is not None]
    lo, hi = min(vals), max(vals)
    if ref is not None:
        lo, hi = min(lo, ref), max(hi, ref)
    pad = (hi - lo) * 0.08; lo -= pad; hi += pad
    X = lambda i: pl + i / (NPT - 1) * (W - pl - pr)
    Y = lambda v: pt + (hi - v) / (hi - lo) * (H - pt - pb)
    s = f'<svg viewBox="0 0 {W} {H}" width="{W}" height="{H}" role="img" aria-label="{html.escape(title)}">'
    s += f'<text x="{pl}" y="15" font-size="12.5" font-weight="600" fill="{INK}">{html.escape(title)}</text>'
    a, b = SEG['pre'], SEG['pre'] + SEG['pole'] - 1
    s += f'<rect x="{X(a):.1f}" y="{pt}" width="{X(b) - X(a):.1f}" height="{H - pt - pb}" fill="#f3f6fb"/>'
    for v in (lo + pad, (lo + hi) / 2, hi - pad):
        s += f'<line x1="{pl}" x2="{W - pr}" y1="{Y(v):.1f}" y2="{Y(v):.1f}" stroke="#eee"/><text x="{pl - 4}" y="{Y(v) + 4:.1f}" font-size="10" text-anchor="end" fill="{MUTED}">{num(v, 0 if hi - lo > 20 else 2)}</text>'
    if ref is not None:
        s += f'<line x1="{pl}" x2="{W - pr}" y1="{Y(ref):.1f}" y2="{Y(ref):.1f}" stroke="#bbb" stroke-dasharray="3 3"/>'
    for grp, c in (('failed', RED), ('reached', GREEN)):
        q1, md, q3 = g[grp]
        band = [(X(i), Y(v)) for i, v in enumerate(q3) if v is not None] + [(X(i), Y(v)) for i, v in reversed(list(enumerate(q1))) if v is not None]
        s += '<polygon points="' + ' '.join(f'{x:.1f},{y:.1f}' for x, y in band) + f'" fill="{c}" opacity="0.07"/>'
        s += '<polyline points="' + ' '.join(f'{X(i):.1f},{Y(v):.1f}' for i, v in enumerate(md) if v is not None) + f'" fill="none" stroke="{c}" stroke-width="2"/>'
    for i, lab in ((0, '−20 hari'), (SEG['pre'], 'awal tiang'), (SEG['pre'] + SEG['pole'] - 1, 'ujung tiang'), (NPT - 1, 'breakout')):
        anchor = 'start' if i in (0, SEG['pre']) else 'end' if i == NPT - 1 else 'middle'
        s += f'<line x1="{X(i):.1f}" x2="{X(i):.1f}" y1="{H - pb}" y2="{H - pb + 4}" stroke="#999"/><text x="{X(i):.1f}" y="{H - pb + 16}" font-size="10" text-anchor="{anchor}" fill="{MUTED}">{lab}</text>'
    if unit:
        s += f'<text x="{W - pr}" y="15" font-size="10" text-anchor="end" fill="{MUTED}">{html.escape(unit)}</text>'
    return s + '</svg>'


charts = ''.join(f'<figure>{event_chart(*c)}</figure>' for c in [
    ('price', 'Harga (0 = awal tiang, 1 = ujung tiang)', '', None),
    ('pctb', 'Bollinger %B (1 = pita atas)', '', 1.0),
    ('rsi', 'RSI 14', '', 70),
    ('volume', 'Volume ÷ rata-rata 20 hari sebelum tiang', '', 1.0),
    ('bandwidth', 'Lebar Bollinger ÷ lebar di awal tiang', '', 1.0),
    ('adx', 'ADX (kekuatan tren)', '', 25),
])

# ------------------------------------------------------------------ the tables
F = {f['key']: f for f in L['features']}
PLAIN = {
    'width_to_pole': 'Lebar saluran ÷ tinggi tiang', 'pctb_at_breakout': 'Bollinger %B di bar breakout', 'duration_ratio': 'Lama konsolidasi ÷ lama tiang',
    'rollback': 'Dalamnya koreksi (porsi tiang)', 'rvol_at_ref': 'Volume relatif di bar breakout', 'pole_atr': 'Tinggi tiang (dalam ATR)',
    'rsi_pole_max': 'RSI tertinggi selama tiang', 'bb_pctb_pole_max': '%B tertinggi selama tiang (tembus pita)', 'adx_pole_end': 'ADX di ujung tiang',
    'volume_pole_to_before': 'Volume tiang ÷ volume sebelumnya', 'volume_consolidation_to_pole': 'Volume konsolidasi ÷ volume tiang (mengering)',
    'bb_width_ratio': 'Lebar Bollinger menyempit saat konsolidasi', 'position_52w': 'Posisi di rentang 52 minggu', 'trend_vs_ema50_atr': 'Awal tiang dibanding EMA50',
    'breakout_thrust_atr': 'Dorongan bar breakout', 'last_low_age': 'Umur low terakhir saat breakout', 'pole_wick_share': 'Porsi sumbu di ujung tiang',
}
ROWS = ['bb_pctb_pole_max', 'rsi_pole_max', 'adx_pole_end', 'volume_pole_to_before', 'volume_consolidation_to_pole', 'bb_width_ratio', 'rvol_at_ref',
        'pctb_at_breakout', 'position_52w', 'pole_atr', 'rollback', 'width_to_pole']


def terc_cells(f):
    out = ''
    for t in f['terc']:
        d = t['win'] - t['p0']
        cls = 'up' if d >= 0.04 else 'down' if d <= -0.04 else ''
        out += f'<td class="num">{pct(t["win"])} <span class="muted">/ {pct(t["p0"])}</span> <span class="{cls}">{"+" if d >= 0 else "−"}{abs(d) * 100:.0f}</span></td>'
    return out


table = ''
for k in ROWS:
    f = F[k]
    verdict = 'ikut jarak target' if abs(f['corr_p0']) >= 0.35 else ('stabil, lemah' if f['stable'] else 'tidak stabil')
    table += f'<tr><td>{html.escape(PLAIN[k])}</td>{terc_cells(f)}<td class="num">{num(f["early"])} / {num(f["late"])}</td><td>{verdict}</td></tr>'

M = S['models']
models = ''.join(f'<tr><td>{html.escape(n)}</td><td class="num">{num(M[n]["train"])}</td><td class="num"><b>{num(M[n]["test"])}</b></td><td class="num muted">{num(M[n]["test_ci"][0])}–{num(M[n]["test_ci"][1])}</td></tr>'
                 for n in ['p0 saja', 'p0 + indikator', 'p0 + indikator + geometri', 'indikator saja (tanpa p0)'])

CNAME = {}
for c in L['clusters']:
    p = c['profile']
    if p['adx_pole_end'] > 35:
        CNAME[c['i']] = 'Tiang sangat kuat: tembus pita ±6 bar, RSI ±83, ADX ±44, volume tiang 1,5×, dekat puncak 52 minggu'
    elif p['bb_pctb_pole_max'] < 1:
        CNAME[c['i']] = 'Tiang lunak: tidak tembus pita, RSI ±58, harga di bawah EMA50, di tengah rentang 52 minggu'
    elif p['bb_width_ratio'] > 0.8:
        CNAME[c['i']] = 'Tiang sedang, konsolidasi tidak menyempit (lebar Bollinger tetap), volume breakout kecil'
    else:
        CNAME[c['i']] = 'Tiang sedang: tembus pita ±3 bar, RSI ±72, konsolidasi menyempit kuat'
clusters = ''
for c in sorted(L['clusters'], key=lambda c: -(c['win_early'] - c['p0_early'])):
    de, dl = c['win_early'] - c['p0_early'], c['win_late'] - c['p0_late']
    cl = lambda d: 'up' if d >= 0.04 else 'down' if d <= -0.04 else ''
    clusters += (f'<tr><td>{html.escape(CNAME[c["i"]])}</td><td class="num">{c["n_early"]}</td><td class="num">{pct(c["win_early"])} <span class="muted">/ {pct(c["p0_early"])}</span> <span class="{cl(de)}">{"+" if de >= 0 else "−"}{abs(de) * 100:.0f}</span></td>'
                 f'<td class="num">{c["n_late"]}</td><td class="num">{pct(c["win_late"])} <span class="muted">/ {pct(c["p0_late"])}</span> <span class="{cl(dl)}">{"+" if dl >= 0 else "−"}{abs(dl) * 100:.0f}</span></td></tr>')

# ------------------------------------------------------------------ options A, B, C drawn


def option_svg(kind):
    W, H = 360, 230
    X = lambda i: 16 + i * 8.6
    Y = lambda v: 212 - v * 1.4
    if kind == 'A':
        pts = [(0, 10), (3, 14), (5, 10), (8, 28), (11, 50), (14, 74), (17, 100), (19, 112), (22, 96), (24, 88), (27, 104), (30, 92), (32, 80), (34, 76), (35, 86), (36, 98), (37, 120)]
    else:
        pts = [(0, 10), (3, 14), (5, 10), (8, 28), (11, 50), (14, 74), (17, 100), (19, 112), (21, 104), (23, 96), (25, 90), (27, 88), (28, 94), (30, 104), (31, 120)]
    s = f'<svg viewBox="0 0 {W} {H}" width="{W}" height="{H}">'
    s += '<polyline points="' + ' '.join(f'{X(i):.1f},{Y(v):.1f}' for i, v in pts) + f'" fill="none" stroke="{INK}" stroke-width="2"/>'
    s += f'<line x1="{X(5)}" y1="{Y(10)}" x2="{X(19)}" y2="{Y(112)}" stroke="#2962ff" stroke-width="5" opacity="0.18"/>'
    s += f'<text x="{X(8) - 6}" y="{Y(70)}" font-size="11" fill="#2962ff" text-anchor="end">tiang</text>'
    if kind == 'A':
        # the channel: through the two highs (19, 27) and the two lows (24, 34)
        mU = (104 - 112) / (27 - 19); mD = (76 - 88) / (34 - 24)
        s += f'<line x1="{X(19)}" y1="{Y(112)}" x2="{X(37)}" y2="{Y(112 + mU * 18)}" stroke="{INK}" stroke-dasharray="5 3"/>'
        s += f'<line x1="{X(19)}" y1="{Y(88 + mD * (19 - 24))}" x2="{X(37)}" y2="{Y(88 + mD * 13)}" stroke="{INK}" stroke-dasharray="5 3"/>'
        for i, v, lab in ((19, 112, 'puncak 1'), (27, 104, 'puncak 2'), (24, 88, 'lembah 1'), (34, 76, 'lembah 2')):
            up = lab.startswith('puncak')
            s += f'<circle cx="{X(i)}" cy="{Y(v)}" r="4" fill="#2962ff"/><text x="{X(i)}" y="{Y(v) + (-9 if up else 17)}" font-size="10.5" text-anchor="middle" fill="{MUTED}">{lab}</text>'
        s += f'<path d="M{X(36.6)},{Y(108)} l-5,9 h10 z" fill="{GREEN}"/><text x="{X(36.6) - 8}" y="{Y(108) + 10}" font-size="11" text-anchor="end" fill="{GREEN}">sinyal</text>'
    else:
        s += f'<line x1="{X(19)}" y1="{Y(112)}" x2="{X(31)}" y2="{Y(112 - 1.6 * 12)}" stroke="{INK}" stroke-dasharray="5 3"/>'
        for i, v, lab in ((19, 112, 'puncak tiang'), (27, 88, 'satu lembah')):
            up = lab.startswith('puncak')
            s += f'<circle cx="{X(i)}" cy="{Y(v)}" r="4" fill="#2962ff"/><text x="{X(i)}" y="{Y(v) + (-9 if up else 17)}" font-size="10.5" text-anchor="middle" fill="{MUTED}">{lab}</text>'
        s += f'<path d="M{X(30.6)},{Y(100)} l-5,9 h10 z" fill="{GREEN}"/><text x="{X(30.6) + 9}" y="{Y(100) + 10}" font-size="11" text-anchor="start" fill="{GREEN}">sinyal</text>'
    return s + '</svg>'


V_S = V['summary']
page = f'''<!doctype html><html lang="id"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<title>Flag: sidik jari indikator dan opsi CP17</title>
<style>
body{{font:14px/1.55 Inter,system-ui,-apple-system,Segoe UI,sans-serif;color:{INK};background:#fafafa;margin:0}}
main{{max-width:1080px;margin:0 auto;padding:28px 22px 60px}}
h1{{font-size:22px;margin:0 0 4px}} h2{{font-size:17px;margin:34px 0 8px;padding-top:14px;border-top:1px solid #e6e6e6}}
.lead{{color:{MUTED};margin:0 0 18px}} .muted{{color:{MUTED}}} .up{{color:{GREEN};font-weight:600}} .down{{color:{RED};font-weight:600}}
.box{{background:#fff;border:1px solid #e6e6e6;border-radius:10px;padding:14px 18px;margin:12px 0}}
.key{{background:#fff8e6;border-color:#f3dca0}}
.grid{{display:grid;grid-template-columns:repeat(auto-fill,minmax(330px,1fr));gap:10px}} figure{{margin:0;background:#fff;border:1px solid #e6e6e6;border-radius:10px;padding:8px}}
table{{border-collapse:collapse;width:100%;background:#fff;font-size:13px}} th,td{{padding:7px 10px;border-bottom:1px solid #eee;text-align:left;vertical-align:top}}
th{{font-weight:600;color:{MUTED};font-size:12px}} td.num,th.num{{text-align:right;font-variant-numeric:tabular-nums;white-space:nowrap}}
.legend span{{display:inline-block;width:14px;height:3px;vertical-align:middle;margin:0 6px 0 14px}}
.opts{{display:grid;grid-template-columns:repeat(auto-fill,minmax(330px,1fr));gap:12px}} .opt h3{{margin:2px 0 6px;font-size:15px}}
.tag{{display:inline-block;font-size:11px;padding:1px 8px;border-radius:10px;background:#eef3ff;color:#1e4bd8;margin-left:6px}}
ul{{margin:6px 0;padding-left:20px}} li{{margin:3px 0}}
</style></head><body><main>
<h1>Flag: perilaku indikator di sekitar tiang, dan opsi CP17</h1>
<p class="lead">Data latih saja (100 saham likuid, harian, 2018 sampai 2024). Set ujian akhir tidak disentuh. Tidak ada nama saham, tanggal atau harga di halaman ini.</p>

<div class="box key"><b>Ringkasnya</b><ul>
<li><b>Ya, mesin sekarang mendeteksi flag hanya dari bentuk</b> (titik ayunan dan garis). Indikator sudah dihitung untuk setiap flag (sidik jari), tetapi belum dipakai sebagai syarat.</li>
<li><b>Polanya sesuai dugaan Anda:</b> saat tiang naik, Bollinger %B naik dan menembus pita atas. RSI naik ke sekitar 65 sampai 70, dan volume melonjak di awal dan di ujung tiang. Saat konsolidasi, %B turun kembali ke tengah pita, lebar Bollinger menyempit, dan volume mengering.</li>
<li><b>Tetapi indikator itu belum membedakan flag yang berhasil dari yang gagal.</b> Dari flag mesin longgar, {pct(S["win"])} mencapai target, padahal titik masuk acak dengan jarak target dan stop yang sama diharapkan {pct(S["p0"])}. Jadi belum ada keunggulan. Indikator yang tampak membedakan ternyata kebanyakan hanya "ikut jarak target". Model yang memakai semua indikator tidak lebih baik daripada model yang hanya tahu jarak target dan stop.</li>
<li><b>Klaster ada, tetapi tidak bertahan.</b> Satu klaster tampak bagus di 2018 sampai 2021 (+9 poin di atas acak), lalu kalah di 2022 sampai 2024 (−3 poin).</li>
<li><b>Sebab paling mungkin:</b> 90% kandidat longgar ini bukan flag menurut verifikator, dan sidik jari yang paling khas EDGE (broker/Flow, timeframe kecil, konteks pasar) belum dihitung. Langkah berikutnya ada di bagian 4.</li>
</ul></div>

<h2>1. Cara mesin mendeteksi flag sekarang</h2>
<p>Mesin membaca candle satu per satu, dari kiri ke kanan, tanpa melihat masa depan. Langkahnya:</p>
<ul>
<li>Mencari <b>titik ayunan</b> (pivot): puncak dan lembah yang lebih tinggi atau lebih rendah dari beberapa candle di kiri dan kanannya.</li>
<li>Menyusun <b>tiang</b> (lembah ke puncak) lalu <b>saluran</b> (dua puncak dan dua lembah sesudahnya).</li>
<li>Mengukur <b>geometri</b>: tinggi tiang dalam ATR, dalamnya koreksi, lebar dan kesejajaran saluran.</li>
<li>Memberi sinyal saat <b>close menembus garis atas</b>.</li>
</ul>
<p>Indikator (Bollinger, RSI, volume, ADX, posisi 52 minggu, dan lainnya) dihitung pada saat yang sama dan disimpan sebagai <b>sidik jari</b>. Indikator itu sengaja belum dijadikan syarat. Aturannya (EXEC.md, "Sidik jari"): sebuah ciri baru dinaikkan menjadi syarat setelah terbukti membedakan di data latih dan dikonfirmasi di set ujian akhir. Halaman ini adalah ujian pertama itu.</p>

<h2>2. Perilaku indikator dari sebelum tiang sampai breakout</h2>
<p class="legend"><span style="background:{GREEN};margin-left:0"></span>Hijau = nilai tengah (median) dari {S["stages"]["reached"]} flag yang mencapai target. <span style="background:{RED}"></span>Merah = {S["stages"]["failed"]} flag yang gagal (menyentuh invalidation). Bayangan = setengah flag di tengah. Area biru = tiang. Sumbu datar = waktu kejadian: 20 hari sebelum tiang, tiang, konsolidasi, lalu bar breakout. Semua flag disejajarkan di titik-titik itu.</p>
<div class="grid">{charts}</div>
<div class="box"><b>Cara membacanya</b><ul>
<li><b>Tiang:</b> dimulai dari pita bawah (%B ±0,15, RSI ±40) dan berakhir di pita atas (%B ±0,93; separuh flag menembusnya, %B tertinggi median {num(L['all_median']['bb_pctb_pole_max'])}). RSI di ujung tiang ±65 sampai 67. Volume melonjak ±1,25× di candle pertama dan terakhir tiang. Di tengah tiang, volume justru biasa saja.</li>
<li><b>Konsolidasi:</b> %B turun ke ±0,55, lebar Bollinger menyempit sampai ±0,8× lebar awalnya, volume mengering ke ±0,7×, dan ADX melemah. Ini persis ciri "Bollinger tembus ke atas lalu turun" yang Anda sebut.</li>
<li><b>Berhasil dibanding gagal:</b> garisnya hampir menumpuk. Flag yang gagal justru punya tiang yang sedikit lebih "panas": lebar Bollinger melebar lebih jauh (1,36× lawan 1,17×), ADX lebih tinggi, RSI lebih tinggi. Flag yang berhasil punya volume dan %B sedikit lebih tinggi di bar breakout. Bedanya kecil dibanding sebarannya (bayangan saling menutup).</li>
</ul></div>

<h2>3. Apakah indikator membedakan flag yang berhasil dan yang gagal?</h2>
<div class="box"><b>Pembanding yang adil: titik masuk acak.</b> Flag mengukur target dari tinggi tiang dan stop dari lembah saluran. Flag dengan target dekat dan stop jauh akan "berhasil" lebih sering karena hitungan saja, bukan karena polanya. Untuk setiap flag dihitung peluang mencapai target lebih dulu bila harga bergerak acak dari close breakout. Peluang itu ditulis <b>p0</b>. Contoh: target 10% di atas dan stop 5% di bawah memberi p0 = 5 ÷ 15 = 33%. Sebuah ciri baru berguna bila flag-flagnya berhasil <i>lebih sering dari p0-nya sendiri</i>.</div>
<p><b>Hasil keseluruhan:</b> {S["labelled"]} flag yang selesai (mesin longgar). Target tercapai {pct(S["win"])}, sedangkan acak diharapkan {pct(S["p0"])}. Bullish {pct(S["by_dir"]["bullish"]["win"])} lawan {pct(S["by_dir"]["bullish"]["p0"])}, bearish {pct(S["by_dir"]["bearish"]["win"])} lawan {pct(S["by_dir"]["bearish"]["p0"])}. Profil kandidat V1 (lebih ketat, {V_S["labelled"]} flag): {pct(V_S["win"])} lawan {pct(V_S["p0"])}. Dengan ukuran kedua, gerak 20 hari sesudah breakout dibanding gerak biasa saham yang sama, hasilnya +{num(S["fwd20"]["mean_excess"])} ATR. Itu terdiri dari +{num(S["fwd20"]["mean_early"])} di 2018 sampai 2021 dan {num(S["fwd20"]["mean_late"])} di 2022 sampai 2024, jadi tidak stabil.</p>

<p><b>Per indikator</b> (flag dibagi tiga sama banyak menurut nilai indikatornya, dari rendah ke tinggi). Isi sel: berhasil / <span class="muted">p0</span> dan selisihnya dalam poin. Hijau berarti lebih baik dari acak. "Pemisahan" diukur dengan AUC: 0,50 berarti tidak memisahkan sama sekali, 1 berarti sempurna. Angkanya ditulis untuk 2018 sampai 2021 / 2022 sampai 2024.</p>
<table><tr><th>Indikator</th><th class="num">sepertiga rendah</th><th class="num">sepertiga tengah</th><th class="num">sepertiga tinggi</th><th class="num">pemisahan (AUC)</th><th>catatan</th></tr>{table}</table>
<p class="muted">"Ikut jarak target": indikator itu naik-turun bersama p0, jadi "keunggulannya" sudah dijelaskan oleh jarak target dan stop. Contohnya %B di bar breakout: close yang jauh di atas garis membuat target terasa dekat. Tiang yang tinggi (ATR, RSI, %B tertinggi) memberi target jauh, sehingga berhasil lebih jarang, tetapi p0-nya juga lebih rendah. Hampir semua selisih berada dalam ±5 poin.</p>

<p><b>Semua indikator digabung</b> (model dilatih di 2018 sampai 2021, diuji di 2022 sampai 2024):</p>
<table><tr><th>Model</th><th class="num">AUC di data latih model</th><th class="num">AUC di 2022 sampai 2024</th><th class="num">rentang 90%</th></tr>{models}</table>
<p class="muted">Menambah indikator membuat model tampak lebih baik di tahun yang dipakai melatihnya, tetapi lebih buruk di tahun sesudahnya. Itu tanda menghafal, bukan menemukan pola.</p>

<p><b>Klaster</b> (k-means, 4 kelompok, dari 12 indikator tiang dan konsolidasi; dibentuk dari 2018 sampai 2021, lalu flag 2022 sampai 2024 dimasukkan ke kelompok yang sama):</p>
<table><tr><th>Kelompok (ciri tengahnya)</th><th class="num">n 2018-21</th><th class="num">berhasil / p0</th><th class="num">n 2022-24</th><th class="num">berhasil / p0</th></tr>{clusters}</table>
<p class="muted">Kelompok "tiang lunak" unggul +9 poin di periode pertama, tetapi kalah −3 poin di periode kedua. Kelompok "tiang sangat kuat" (tembus pita lama, RSI ±83) konsisten di bawah acak, karena tiang yang terlalu panas cenderung gagal. Tidak ada kelompok yang bertahan di kedua periode.</p>

<h2>4. Kenapa hasilnya begini, dan apa langkah berikutnya</h2>
<ul>
<li><b>Bahan ujinya kotor.</b> 996 flag ini dari mesin longgar, dan verifikator menilai sekitar 90% di antaranya bukan flag. Sidik jari flag yang sebenarnya bisa tenggelam di antara segitiga, wedge dan koreksi biasa. Uji yang sama perlu diulang setelah geometrinya diperbaiki (putaran perbaikan 1, menunggu jawaban galeri dan CP17).</li>
<li><b>Sidik jari yang paling khas EDGE belum dihitung:</b> broker dan Flow (akumulasi, net buy asing, konsentrasi broker), timeframe lebih kecil di dalam konsolidasi (volume mengering di 1 jam, squeeze di 15 menit), dan konteks pasar (tren IHSG, kekuatan sektor). Indikator harga dan volume biasa dipakai banyak orang, jadi wajar bila hampir tidak menyimpan keunggulan. Data broker adalah keunggulan EDGE.</li>
<li><b>Usulan saya:</b> (1) perbaiki geometri dulu (putaran 1), (2) tambahkan sidik jari broker/Flow dan konteks pasar ke sidik jari flag, (3) ulangi uji ini dengan pembanding p0 yang sama. Sebuah ciri baru dinaikkan menjadi syarat atau skor hanya bila bertahan di kedua periode dan kemudian di set ujian akhir.</li>
<li><b>Kejujuran angka:</b> sekitar 40 indikator diuji. Secara kebetulan, 2 sampai 3 di antaranya akan tampak "signifikan". Karena itu syaratnya dua periode yang sepakat, bukan satu angka bagus.</li>
</ul>

<h2>5. Opsi CP17: apa yang dianggap flag</h2>
<p>Pertanyaannya: apakah flag harus berupa <b>saluran penuh</b>, atau <b>satu koreksi</b> setelah tiang sudah cukup? Gambar di bawah adalah skema, bukan data.</p>
<div class="opts">
<div class="box opt"><h3>A. Flag saluran <span class="tag">aturan sekarang</span></h3>{option_svg('A')}
<ul><li>Sesudah tiang harus ada <b>dua puncak dan dua lembah</b>, sehingga garis atas dan garis bawah sama-sama nyata.</li>
<li>Sinyal datang lebih lambat (menunggu puncak dan lembah kedua). Bentuknya paling "buku teks".</li>
<li>Data latih: 141 sinyal dengan ambang usulan V1. Dari 40 flag yang ditandai pengintai, yang ditemukan tepat <b>0 sampai 4</b>.</li></ul></div>
<div class="box opt"><h3>B. Flag ketat / pullback</h3>{option_svg('B')}
<ul><li>Sesudah tiang cukup <b>satu koreksi pendek</b>. Garis atas ditarik dari puncak tiang menyusuri puncak-puncak kecil sesudahnya.</li>
<li>Sinyal lebih awal: harga sering sudah breakout sebelum puncak kedua terbentuk. Inilah bentuk yang banyak ditandai pengintai.</li>
<li>Data latih (purwarupa analis, belum dibangun): 932 sinyal, menemukan <b>17 dari 40</b> tanda pengintai. Akurasinya belum diukur, dan karena garis bawahnya hanya punya satu lembah, "sejajar" tidak bisa diperiksa.</li></ul></div>
<div class="box opt"><h3>C. Keduanya, diberi nama berbeda <span class="tag">usulan saya</span></h3>
<div style="display:flex;gap:8px;margin:6px 0 4px">{option_svg('A').replace('width="360" height="230"', 'width="50%" height="auto"')}{option_svg('B').replace('width="360" height="230"', 'width="50%" height="auto"')}</div>
<div style="display:flex;gap:8px;font-size:12px;color:#6b6b6b"><div style="width:50%;text-align:center">tipe "flag saluran"</div><div style="width:50%;text-align:center">tipe "flag ketat"</div></div>
<ul><li>Mesin mendeteksi keduanya sebagai dua tipe: <b>flag saluran</b> dan <b>flag ketat</b>. Di halaman Chart Patterns bisa difilter.</li>
<li>Akurasi dan sidik jari masing-masing diukur terpisah, sehingga yang lemah tidak mencemari yang kuat.</li>
<li>Biayanya satu tipe tambahan di putaran verifikasi. Flag ketat juga dekat dengan <b>pennant</b>, jadi keduanya dibangun bersama.</li></ul></div>
</div>
<p class="muted">Galeri 41 gambar yang sedang Anda nilai semuanya bertipe A (saluran penuh). Pilihan antara A, B dan C tidak bisa dijawab dari galeri itu, jadi perlu keputusan Anda.</p>
</main></body></html>'''
Path(args.out).write_text(page)
print('wrote', args.out, len(page))
