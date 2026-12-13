"""Per-ticker signals: every rule (ticker x Broker Strength combo x SMA filter x holding 5 or 10) that meets the user's
criteria, and the dates it fired (the user 2026-12-13: "setiap saham punya signal masing-masing ... win rate di atas 60%,
positive return min 5%, min sample 20 ... holding period 5 dan 10, beserta dengan filtering SMA").
Rules with the same signal dates (for example no filter and > SMA200 when every signal was above SMA200) are one rule.
  python pa_signals_excel.py PA_ROWS_PKL OUT_XLSX"""
import sys
import numpy as np, pandas as pd
from openpyxl import Workbook
from openpyxl.styles import Font, PatternFill, Alignment
from openpyxl.utils import get_column_letter
from openpyxl.formatting.rule import CellIsRule

R = pd.read_pickle(sys.argv[1]); OUT = sys.argv[2]
MIN_N, MIN_WIN, MIN_AVG = 20, 0.60, 0.05
NICE = {'inst-F': 'Institusi-Asing', 'inst-D': 'Institusi-Domestik', 'retail-F': 'Ritel-Asing', 'retail-D': 'Ritel-Domestik'}
FN = {'none': 'Tanpa filter', 'SMA20': '> SMA20', 'SMA50': '> SMA50', 'SMA100': '> SMA100', 'SMA200': '> SMA200'}
R = R[R.cond != 'BASE (no BS)']
rules = []
for h, col in ((5, 'f5'), (10, 'f10')):
    for (t, fl, cn), x in R.groupby(['ticker', 'filter', 'cond']):
        v = x[col].dropna()
        if len(v) >= MIN_N and (v > 0).mean() > MIN_WIN and v.mean() >= MIN_AVG:
            rules.append({'ticker': t, 'h': h, 'cond': cn, 'filter': fl, 'dates': tuple(sorted(x.loc[v.index, 'date'])), 'x': x.loc[v.index]})
# merge rules of one ticker, holding and combo that fired on the same dates
merged = {}
for r in rules:
    k = (r['ticker'], r['h'], r['cond'], r['dates'])
    merged.setdefault(k, {**r, 'filters': []})['filters'].append(r['filter'])
order = ['none', 'SMA20', 'SMA50', 'SMA100', 'SMA200']
M = sorted(merged.values(), key=lambda r: (r['ticker'], r['h'], r['cond'], order.index(r['filters'][0])))
A = Font(name='Arial', size=10); AB = Font(name='Arial', size=10, bold=True); AT = Font(name='Arial', size=12, bold=True)
HDR = PatternFill('solid', fgColor='DDE4EE'); POS = PatternFill('solid', fgColor='D9EAD3'); NEG = PatternFill('solid', fgColor='F4CCCC')
PCT = '+0.0%;-0.0%;0.0%'
wb = Workbook(); info = wb.active; info.title = 'Cara baca'
for i, t in enumerate([
        'Sinyal per saham: aturan yang lolos kriteria user dan tanggal-tanggal sinyalnya', '',
        f'Kriteria (user 2026-12-13): minimal {MIN_N} sinyal, menang > {MIN_WIN:.0%}, rata-rata return >= {MIN_AVG:.0%}, holding 5 atau 10 hari, setelah biaya 0,4%.',
        'Sinyal: close hari H > high candle H-1 (price action buy), filter close > SMA (atau tanpa), syarat Broker Strength 50 hari (FL56, semua papan) pada hari H; beli di open H+1.',
        'K1 = BS negatif tapi lebih tinggi dari 5 hari lalu; K2 = dari negatif (5 hari lalu) menjadi positif; K0 = dalam 5 candle sebelumnya BS di bawah rata-rata - 1 SD dari 120 hari.',
        'Aturan dengan tanggal sinyal yang sama (misalnya tanpa filter dan > SMA200) digabung menjadi satu baris; kolom Filter menyebut semuanya.',
        'Data 2019-01-02 s.d. 2026-11-09 (data broker terakhir). Sumber: verification/research/algo_pick/fs_pa.py, pa_signals_excel.py.', '',
        'PERINGATAN: aturan dipilih dengan seluruh data. Uji jujur (pilih dengan 2019-2023, lihat 2024-2026) menunjukkan aturan yang dipilih',
        'begitu tidak bertahan rata-rata (5 hari: -2,0%, menang 44%; 10 hari: -0,7%, menang 47%). Kolom "2024-2026" di Ringkasan menunjukkan hasil periode terakhir',
        'setiap aturan; anggap semua ini kandidat untuk dicek, bukan sinyal yang terbukti.'], 1):
    info.cell(i, 1, t).font = AT if i == 1 else (AB if t.startswith(('PERINGATAN', 'begitu', 'setiap aturan')) else A)
info.column_dimensions['A'].width = 160
summ = wb.create_sheet('Ringkasan')
tickers = sorted({r['ticker'] for r in M})
srow = 4
hdr = ['ID', 'Ticker', 'Holding (hari)', 'Kombinasi BS', 'Filter SMA', 'Sinyal', 'Menang', 'Rata-rata return', 'Median', 'Sinyal pertama', 'Sinyal terakhir',
       'Sinyal 2024-2026', 'Rata-rata 2024-2026']
summ.cell(1, 1, f'Aturan per saham yang lolos kriteria ({len(M)} aturan, {len(tickers)} saham)').font = AT
for j, hh in enumerate(hdr, 1):
    c = summ.cell(3, j, hh); c.font = AB; c.fill = HDR; c.alignment = Alignment(wrap_text=True, vertical='top')
for t in tickers:
    ws = wb.create_sheet(t); ws.cell(1, 1, f'{t}: tanggal sinyal per aturan').font = AT
    th = ['ID', 'Tanggal sinyal (H)', 'Beli (open H+1)', 'Holding (hari)', 'Kombinasi BS', 'Filter SMA', 'Return holding', 'Return 5 hari', 'Return 10 hari']
    for j, hh in enumerate(th, 1):
        c = ws.cell(3, j, hh); c.font = AB; c.fill = HDR; c.alignment = Alignment(wrap_text=True)
    r = 4
    for k, rule in enumerate([m for m in M if m['ticker'] == t], 1):
        rid = f"{t}-{rule['h']}D-{k}"; g, kk = rule['cond'].split(' ')
        combo = f"{NICE[g]} {kk}"; flt = ', '.join(FN[f] for f in sorted(rule['filters'], key=order.index))
        first = r
        for _, s in rule['x'].sort_values('date').iterrows():
            vals = [rid, s.date.to_pydatetime(), 'open hari bursa berikutnya', rule['h'], combo, flt, float(s[f"f{rule['h']}"]), float(s.f5) if not np.isnan(s.f5) else None,
                    float(s.f10) if not np.isnan(s.f10) else None]
            for j, v in enumerate(vals, 1):
                c = ws.cell(r, j, v); c.font = A
                if j == 2: c.number_format = 'yyyy-mm-dd'
                if j >= 7: c.number_format = PCT
            r += 1
        last = r - 1
        # the summary row: formulas over this tab's rows of the rule
        q = f"'{t}'" if ' ' in t else t
        rng = lambda col: f"{q}!${col}${first}:${col}${last}"
        row = [rid, t, rule['h'], combo, flt, f'=COUNTA({rng("B")})', f'=COUNTIF({rng("G")},">0")/F{srow}', f'=AVERAGE({rng("G")})', f'=MEDIAN({rng("G")})',
               f'=MIN({rng("B")})', f'=MAX({rng("B")})', f'=COUNTIF({rng("B")},">="&DATE(2024,1,1))',
               f'=IFERROR(AVERAGEIF({rng("B")},">="&DATE(2024,1,1),{rng("G")}),"")']
        fm = [None, None, '0', None, None, '0', '0%', PCT, PCT, 'yyyy-mm-dd', 'yyyy-mm-dd', '0', PCT]
        for j, v in enumerate(row, 1):
            c = summ.cell(srow, j, v); c.font = A
            if fm[j - 1]: c.number_format = fm[j - 1]
        srow += 1; r += 1
    for j, w in enumerate([16, 13, 16, 9, 26, 26, 11, 11, 11], 1): ws.column_dimensions[get_column_letter(j)].width = w
    ws.conditional_formatting.add(f'G4:I{r}', CellIsRule(operator='greaterThan', formula=['0'], fill=POS))
    ws.conditional_formatting.add(f'G4:I{r}', CellIsRule(operator='lessThan', formula=['0'], fill=NEG))
    ws.freeze_panes = 'A4'
summ.conditional_formatting.add(f'M4:M{srow}', CellIsRule(operator='greaterThan', formula=['0'], fill=POS))
summ.conditional_formatting.add(f'M4:M{srow}', CellIsRule(operator='lessThan', formula=['0'], fill=NEG))
for j, w in enumerate([14, 8, 9, 24, 30, 8, 8, 10, 9, 12, 12, 10, 11], 1): summ.column_dimensions[get_column_letter(j)].width = w
summ.row_dimensions[3].height = 32; summ.freeze_panes = 'C4'
wb.move_sheet('Ringkasan', offset=1 - wb.sheetnames.index('Ringkasan'))
wb.save(OUT); print('saved', OUT, len(M), 'rules', len(tickers), 'tickers')
