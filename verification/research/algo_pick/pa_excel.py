"""The price action x Broker Strength x SMA matrix per ticker, one Excel tab per ticker (the user 2026-12-13: "Coba
breakdown setiap saham ... Kasih saya dalam bentuk Excel, per tab-nya adalah per ticker"). Reads fs_pa.py's rows.
  python pa_excel.py PA_ROWS_PKL OUT_XLSX"""
import sys
import numpy as np, pandas as pd
from openpyxl import Workbook
from openpyxl.styles import Font, PatternFill, Alignment, Border, Side
from openpyxl.utils import get_column_letter

R = pd.read_pickle(sys.argv[1]); OUT = sys.argv[2]
F = [f for f in ['none', 'SMA20', 'SMA50', 'SMA100', 'SMA200', 'ADX25', 'SMA_ALIGN', 'ER30', 'SUPERTREND'] if f in set(R['filter'])]
FL = [{'none': 'Tanpa filter', 'SMA20': '> SMA20', 'SMA50': '> SMA50', 'SMA100': '> SMA100', 'SMA200': '> SMA200', 'ADX25': 'ADX≥25 & +DI>-DI',
       'SMA_ALIGN': 'SMA20>50>200', 'ER30': 'ER20 ≥ 0,3', 'SUPERTREND': 'Supertrend naik'}[f] for f in F]
CONDS = ['BASE (no BS)'] + [f'{g} {k}' for g in ['inst-F', 'inst-D', 'retail-F', 'retail-D'] for k in ['K1', 'K2', 'K0+K1', 'K0+K2']]
NICE = {'BASE (no BS)': 'Pembanding (tanpa BS)'}
for c in CONDS[1:]:
    g, k = c.split(' '); NICE[c] = {'inst-F': 'Institusi-Asing', 'inst-D': 'Institusi-Domestik', 'retail-F': 'Ritel-Asing', 'retail-D': 'Ritel-Domestik'}[g] + ' ' + k
MIN_N = 5
A = Font(name='Arial', size=10); AB = Font(name='Arial', size=10, bold=True); AT = Font(name='Arial', size=12, bold=True)
AG = Font(name='Arial', size=10, color='999999'); HDR = PatternFill('solid', fgColor='DDE4EE'); BASEF = PatternFill('solid', fgColor='F2F2F2')
POS = PatternFill('solid', fgColor='D9EAD3'); NEG = PatternFill('solid', fgColor='F4CCCC'); thin = Side(style='thin', color='BBBBBB')
PCT = '+0.0%;-0.0%;-'

wb = Workbook(); info = wb.active; info.title = 'Cara baca'
lines = [
    ('Matriks price action buy × Broker Strength × SMA, per saham', AT),
    ('Data harian 2019 s.d. 2026-11-09 (broker summary dan harga dev, hanya dibaca). Sumber: verification/research/algo_pick/fs_pa.py.', A),
    ('', A),
    ('Pemicu (price action buy): close hari ini di atas high candle kemarin; beli di open besok.', A),
    ('Filter tren (diuji satu per satu): tanpa filter; close di atas SMA 20 / 50 / 100 / 200; ADX(14) >= 25 dan +DI > -DI; SMA20 > SMA50 > SMA200;', A),
    ('  Efficiency Ratio Kaufman 20 hari >= 0,3; Supertrend (ATR 10, faktor 3) naik.', A),
    ('Baris 2 setiap tab: kombinasi yang lolos kriteria user (>= 20 sinyal, menang > 60%, rata-rata >= 5%) untuk holding 5 dan 10 hari.', A),
    ('Broker Strength (BS): net beli Rupiah (beli - jual) 50 hari, semua papan (rumus FL56), 4 kombinasi: Institusi/Ritel × Asing/Domestik', A),
    ('  (klasifikasi broker terkini, IDX_Broker_Profile).', A),
    ('K1 = BS 5 hari lalu negatif, hari ini masih negatif tapi lebih tinggi (makin tidak negatif).', A),
    ('K2 = BS 5 hari lalu negatif, hari ini positif (berbalik positif).', A),
    ('K0 = dalam 5 candle sebelumnya BS di bawah rata-rata - 1 SD dari 120 hari sebelumnya (band FL34; sangat negatif).', A),
    ('Pembanding = pemicu + filter yang sama tanpa syarat BS.', A),
    ('', A),
    ('Hasil per sinyal, setelah biaya 0,4% per beli+jual: return 5, 10, 20 hari (close hari ke-n dibanding open beli), dan keluar saat close < low kemarin', A),
    ('  (price action sell; keluar di open besoknya, paling lama 60 hari).', A),
    (f'Sel abu-abu = kurang dari {MIN_N} sinyal (terlalu sedikit untuk dibaca). Hijau/merah di blok selisih = di atas/di bawah pembanding.', A),
    ('Blok "Selisih" memakai rumus (sel BS dikurangi sel pembanding di kolom yang sama).', A),
    ('Peringatan: per saham jumlah sinyal kecil; angka yang tinggi di satu saham bisa kebetulan. Bandingkan dengan tab Ringkasan dan hasil gabungan 54 saham.', AB),
]
for i, (t, f) in enumerate(lines, 1):
    info.cell(i, 1, t).font = f
info.column_dimensions['A'].width = 150

summ = wb.create_sheet('Ringkasan')

def block(ws, r0, title, metric, kind):
    ws.cell(r0, 1, title).font = AB
    ws.cell(r0 + 1, 1, 'Kombinasi').font = AB; ws.cell(r0 + 1, 1).fill = HDR
    for j, fl in enumerate(FL):
        c = ws.cell(r0 + 1, 2 + j, fl); c.font = AB; c.fill = HDR; c.alignment = Alignment(horizontal='center')
    return r0 + 2

tickers = sorted(R.ticker.unique(), key=lambda t: (R[R.ticker == t].set.iloc[0], t))
srows = []
for t in tickers:
    x = R[R.ticker == t]; ws = wb.create_sheet(t); st = x.set.iloc[0]
    ws.cell(1, 1, f'{t} · kelompok saham {st} · {x.year.min()}–{x.year.max()}').font = AT
    ws.column_dimensions['A'].width = 30
    ok = []
    for hh in (5, 10):
        for (cn, fl), v in x.groupby(['cond', 'filter'])[f'f{hh}']:
            v = v.dropna()
            if cn != 'BASE (no BS)' and len(v) >= 20 and (v > 0).mean() > 0.6 and v.mean() >= 0.05:
                ok.append(f"{hh}h: {NICE[cn]} · {FL[F.index(fl)]} ({len(v)} sinyal, {(v > 0).mean():.0%}, {v.mean():+.1%})")
    ws.cell(2, 1, 'Lolos kriteria: ' + ('; '.join(ok) if ok else 'tidak ada')).font = AB
    for j in range(len(F)): ws.column_dimensions[get_column_letter(2 + j)].width = 14
    g = x.groupby(['cond', 'filter'])
    stats = {m: g[m].mean() for m in ('f5', 'f10', 'f20', 'pa_exit')}; cnt = g.size(); win = g.f20.apply(lambda s: (s.dropna() > 0).mean())
    r = 3; pos = {}
    for metric, title, fmt in (('n', 'Jumlah sinyal', '#,##0;-;-'), ('f5', 'Return 5 hari (rata-rata per sinyal)', PCT), ('f10', 'Return 10 hari', PCT),
                               ('f20', 'Return 20 hari', PCT), ('win', 'Tingkat menang 20 hari', '0%;-0%;-'),
                               ('pa_exit', 'Keluar saat close < low kemarin (price action sell)', PCT)):
        r = block(ws, r, title, metric, fmt); pos[metric] = r
        for i, cnd in enumerate(CONDS):
            ws.cell(r + i, 1, NICE[cnd]).font = AB if i == 0 else A
            if i == 0: ws.cell(r + i, 1).fill = BASEF
            for j, f in enumerate(F):
                n = int(cnt.get((cnd, f), 0))
                v = n if metric == 'n' else (win.get((cnd, f), np.nan) if metric == 'win' else stats[metric].get((cnd, f), np.nan))
                cell = ws.cell(r + i, 2 + j)
                if not (isinstance(v, float) and np.isnan(v)): cell.value = float(v) if metric != 'n' else v
                cell.number_format = fmt; cell.font = AG if (n < MIN_N and metric != 'n') else A
                if i == 0: cell.fill = BASEF
        r += len(CONDS) + 2
    # the difference to the baseline, as formulas that find their rows by name (absolute ranges), so sorting or filtering
    # the block in Excel keeps every cell right; the colours are conditional formats, so they follow the values
    from openpyxl.formatting.rule import FormulaRule
    for metric, title in (('f20', 'Selisih return 20 hari terhadap pembanding (rumus)'), ('pa_exit', 'Selisih keluar price action sell terhadap pembanding (rumus)')):
        r = block(ws, r, title, metric, PCT); src = pos[metric]; a0, a1 = src, src + len(CONDS) - 1
        for i, cnd in enumerate(CONDS[1:]):
            ws.cell(r + i, 1, NICE[cnd]).font = A
            for j in range(len(F)):
                col = get_column_letter(2 + j); cell = ws.cell(r + i, 2 + j)
                look = f'INDEX(${col}${a0}:${col}${a1},MATCH($A{r + i},$A${a0}:$A${a1},0))'
                cell.value = f'=IF(OR({look}="",${col}${a0}=""),"",{look}-${col}${a0})'
                cell.number_format = PCT
                n = int(cnt.get((cnd, F[j]), 0)); cell.font = AG if n < MIN_N else A
        rng = f'B{r}:{get_column_letter(1 + len(F))}{r + len(CONDS) - 2}'
        # colour only where the combination has at least MIN_N signals (looked up by name in the count block)
        nb0, nb1 = pos['n'], pos['n'] + len(CONDS) - 1
        enough = f'INDEX(B${nb0}:B${nb1},MATCH($A{r},$A${nb0}:$A${nb1},0))>={MIN_N}'
        ws.conditional_formatting.add(rng, FormulaRule(formula=[f'AND(ISNUMBER(B{r}),B{r}>0,{enough})'], fill=POS))
        ws.conditional_formatting.add(rng, FormulaRule(formula=[f'AND(ISNUMBER(B{r}),B{r}<0,{enough})'], fill=NEG))
        r += len(CONDS) + 1
    ws.freeze_panes = 'B3'
    # summary: the best and the worst combination by 20 sessions (at least MIN_N signals), and the pooled favourite
    d = pd.DataFrame({'f20': stats['f20'], 'n': cnt}).reset_index()
    b20 = d[(d.cond == 'BASE (no BS)')].set_index('filter').f20
    d = d[(d.cond != 'BASE (no BS)') & (d.n >= MIN_N)].copy(); d['ex'] = d.f20 - d['filter'].map(b20)
    best = d.sort_values('ex', ascending=False).head(1); worst = d.sort_values('ex').head(1)
    fav = stats['f20'].get(('retail-D K2', 'SMA100'), np.nan); favn = int(cnt.get(('retail-D K2', 'SMA100'), 0))
    srows.append([t, st, int(cnt.get(('BASE (no BS)', 'none'), 0)), b20.get('none', np.nan), b20.get('SMA200', np.nan),
                  (NICE[best.cond.iloc[0]] + ' · ' + FL[F.index(best['filter'].iloc[0])]) if len(best) else '-', best.f20.iloc[0] if len(best) else np.nan,
                  best.ex.iloc[0] if len(best) else np.nan, int(best.n.iloc[0]) if len(best) else 0,
                  (NICE[worst.cond.iloc[0]] + ' · ' + FL[F.index(worst['filter'].iloc[0])]) if len(worst) else '-', worst.ex.iloc[0] if len(worst) else np.nan,
                  fav, favn])

hdr = ['Ticker', 'Kelompok', 'Sinyal pembanding (tanpa filter)', 'Pembanding 20 hari (tanpa filter)', 'Pembanding 20 hari (> SMA200)',
       f'Kombinasi terbaik (>= {MIN_N} sinyal)', 'Return 20 hari', 'Selisih vs pembanding', 'Sinyal', 'Kombinasi terburuk', 'Selisih vs pembanding',
       'Ritel-Domestik K2 · > SMA100 (20 hari)', 'Sinyal']
summ.cell(1, 1, f'Ringkasan per saham: kombinasi dengan selisih return 20 hari terbaik dan terburuk terhadap pembanding (minimal {MIN_N} sinyal)').font = AT
for j, h in enumerate(hdr, 1):
    c = summ.cell(3, j, h); c.font = AB; c.fill = HDR; c.alignment = Alignment(wrap_text=True, vertical='top')
fmts = [None, None, '#,##0', PCT, PCT, None, PCT, PCT, '#,##0', None, PCT, PCT, '#,##0']
for i, row in enumerate(srows, 4):
    for j, v in enumerate(row, 1):
        c = summ.cell(i, j); c.font = A
        if not (isinstance(v, float) and np.isnan(v)): c.value = v
        if fmts[j - 1]: c.number_format = fmts[j - 1]
    summ.cell(i, 12).font = AG if row[12] < MIN_N else A
widths = [9, 10, 14, 14, 14, 34, 11, 12, 8, 34, 12, 16, 8]
for j, w in enumerate(widths, 1): summ.column_dimensions[get_column_letter(j)].width = w
summ.row_dimensions[3].height = 45; summ.freeze_panes = 'B4'
n = len(srows); last = 3 + n
summ.cell(last + 2, 1, 'Rata-rata').font = AB
for j in (4, 5, 7, 8, 11, 12):
    col = get_column_letter(j); c = summ.cell(last + 2, j, f'=AVERAGE({col}4:{col}{last})'); c.number_format = PCT; c.font = AB
summ.cell(last + 3, 1, f'Saham dengan Ritel-Domestik K2 · > SMA100 di atas pembanding > SMA100: dihitung di tab masing-masing (blok Selisih).').font = A
wb.save(OUT); print('saved', OUT, len(tickers), 'ticker tabs')
