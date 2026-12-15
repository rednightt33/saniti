#!/usr/bin/env python3
"""EXEC-TERMINAL-FLOW-IND: the Terminal's Flow indicator registry, generated from the agreed spreadsheet.

Reads verification/terminal_api/flow_indicators/FLOW_INDICATORS_SPEC.xlsx (sheets Ringkasan, Parameter_Terminal,
Indicator_SPECS_reviewed, Indikator_baru_dari_Screener; user decisions of 2026-10-30) and writes
apps/edge-bff/terminal/src/data/flowRegistry.json: per indicator its id, name, family (the menu subgroup), place, unit,
outputs, plain-language tip, and per parameter its key, the label the Terminal shows, the control, the options, the
default and the range, all taken from the spreadsheet. Nothing about an indicator is typed here except the mapping of
the spreadsheet's Indonesian labels to the Terminal's keys and English labels (the Terminal is in English).

  python3 scripts/build_flow_registry.py           # writes the registry
  python3 scripts/build_flow_registry.py --check   # fails when the committed registry differs from the spreadsheet
"""
import hashlib
import json
import re
import sys
from pathlib import Path

import openpyxl

ROOT = Path(__file__).resolve().parents[1]
SPEC = ROOT / 'verification/terminal_api/flow_indicators/FLOW_INDICATORS_SPEC.xlsx'
OUT = ROOT / 'apps/edge-bff/terminal/src/data/flowRegistry.json'

# the menu subgroups (user 2026-10-30: "3. OK"), in menu order; an indicator's family is the part of its name before
# " · ", the rest go to "Other"
FAMILIES = ['Share', 'Transaction Size', 'Transactions', 'Concentration', 'Top Brokers', 'Buy VWAP & Implied Cost',
            'Net Flow', 'Ratio', 'Other']
FAMILY_OF = {'Share': 'Share', 'Transaction Size': 'Transaction Size', 'Transactions': 'Transactions', 'Activity Spike': 'Transactions',
             'Concentration HHI': 'Concentration', 'Concentration Top-N': 'Concentration', 'Top Brokers': 'Top Brokers',
             'Buy VWAP': 'Buy VWAP & Implied Cost', 'Sell VWAP': 'Buy VWAP & Implied Cost', 'Implied Cost': 'Buy VWAP & Implied Cost',
             'Flow Ratio': 'Ratio',
             'Net Flow Percentile': 'Net Flow', 'Flow Percentile': 'Net Flow', 'Net Buy Persistence': 'Net Flow'}
NET_FLOW_NAMES = {'Net Flow / Turnover Ratio', 'Net Flow Streak', 'Net Flow / Average Turnover', 'Net Buy Intensity'}

# outputs of each place / side
PLACE = {'Panel sendiri': 'pane', 'Di atas candle': 'price', 'Tanda di bawah candle': 'marker'}

# Indonesian option text -> (value, English label)
OPTIONS = {
    'Semua broker': ('all', 'All brokers'), 'Broker terpilih': ('selected', 'Selected brokers'),
    'Top-N cohort': ('topn', 'Top-N cohort'),
    # an indicator without a Side: Rank says who (EXEC-TERMINAL-IND-EDIT, user 2026-11-05 "ganti labelnya")
    'Net beli (Rp)': ('net_buy', 'Top net buyers'), 'Beli kotor (Rp)': ('gross_buy', 'Top gross buyers'),
    'Net jual (Rp)': ('net_sell', 'Top net sellers'),
    # an indicator with a Side: Rank is Net or Gross, the Side says buyers or sellers (R1, user 2026-11-05)
    'Net (Rp)': ('net_buy', 'Net'), 'Kotor (Rp)': ('gross_buy', 'Gross'),
    'Buy': ('buy', 'Buy'), 'Sell': ('sell', 'Sell'), 'Both': ('both', 'Both'),
    'Histogram': ('hist', 'Histogram'), 'Garis': ('line', 'Line'),
    'Volume papan terpilih (semua investor)': ('board', 'Board volume, all investors'),
    'Volume papan + jenis investor terpilih': ('filter', 'Board and investor volume'),
    'Turnover papan terpilih (semua investor)': ('board', 'Board turnover, all investors'),
    'Turnover papan + jenis investor terpilih': ('filter', 'Board and investor turnover'),
    'Sama dengan hari rolling': ('window', 'Same as rolling days (no overlap)'), '1 sesi': ('1', '1 session back'), '5 sesi': ('5', '5 sessions back'),
    '20 sesi': ('20', '20 sessions back'),
    'Lot': ('lot', 'Lot'), 'Value': ('value', 'Value'), 'Rupiah': ('value', 'Rupiah'),
    'Net': ('net', 'Net'), 'Beli kotor': ('gross_buy', 'Gross buy'), 'Jual kotor': ('gross_sell', 'Gross sell'),
    'Persen broker aktif': ('pct', '% of active brokers'), 'Jumlah broker': ('count', 'Number of brokers'),
    'Persentil': ('pct', 'Percentile'), 'Z-score': ('z', 'Z-score'),
    'Transaksi': ('tx', 'Transactions'), 'Nilai (Rp)': ('value', 'Value (Rp)'),
    'Net beli': ('net_buy', 'Net buy'), 'Net jual': ('net_sell', 'Net sell'), 'Jual kotor (Rp)': ('gross_sell', 'Top gross sellers'),
    'Nilai (%)': ('value', 'Value (%)'), 'Imbalance': ('imbalance', 'Imbalance (B − S) ÷ (B + S)'), 'Rasio': ('ratio', 'Ratio B ÷ S'), 'Kumulatif': ('cum', 'Cumulative'), 'Harian': ('daily', 'Daily'),
    'Ya': (True, 'Yes'), 'Tidak': (False, 'No'),
}
BOARDS, INVESTORS = ['Regular', 'Nego', 'Cash'], ['Foreign', 'Domestic']

# spreadsheet parameter label -> (key, English label); per indicator where the same label means another key
LABELS = {
    'Cakupan broker': ('scope', 'Broker scope'), 'Broker': ('brokers', 'Brokers'), 'Top N': ('top', 'Top N'),
    'Urutkan Top-N berdasarkan': ('rank', 'Rank Top-N by'), 'Ranking Top-N': ('ranking', 'Top-N ranking'),
    'Papan (Market board)': ('boards', 'Market board'), 'Jenis investor (Investor type)': ('investors', 'Investor type'),
    'Sisi (Side)': ('side', 'Side'), 'Hari rolling (1 = harian)': ('window', 'Rolling days (1 = daily)'),
    'Hari rolling': ('window', 'Rolling days'), 'Hari (N)': ('window', 'Days'), 'Hari': ('window', 'Days'),
    'Batas hari': ('window', 'Limit (days)'), 'Sessions': ('window', 'Sessions'), 'Jendela net': ('window', 'Net window'),
    'Recent sessions': ('recent', 'Recent sessions'), 'Baseline sessions': ('baseline', 'Baseline sessions'),
    'Jendela histori (baseline)': ('baseline', 'Baseline sessions'), 'Garis acuan': ('levels', 'Reference lines'),
    'Bentuk': ('plot', 'Plot'), 'Penyebut': ('denom', 'Denominator'), 'Dasar': ('basis', 'Basis'),
    'Ambang percentile ukuran transaksi >=': ('pct_min', 'Size percentile at least'),
    'Ambang Size Ratio (Buy) >=': ('ratio_min', 'Size ratio (buy) at least'),
    'Ambang Buy Participation >=': ('part_min', 'Buy participation (%) at least'),
    'Ambang Net Flow / Turnover >': ('flow_min', 'Net flow / turnover (%) above'),
    'Pakai Frequency Imbalance': ('use_imb', 'Use buy/sell imbalance'),
    'Ambang Frequency Imbalance >=': ('imb_min', 'Buy/sell imbalance at least'),
    'Tanggal awal (anchor)': ('anchor', 'Anchor date'), 'Posisi awal inventori': ('opening', 'Opening inventory'),
    'Aturan validitas': ('validity', 'Validity rule'), 'Satuan': ('unit', 'Unit'), 'Tampilan': ('view', 'View'),
    'Show cohort total': ('total', 'Show cohort total'), 'Mulai hitung': ('start', 'Counts from'),
    'Volume x': ('volx', 'Volume x'), 'Max move %': ('move', 'Max move %'),
    'Ambang Bandar Balance harian (%)': ('threshold', 'Daily balance above (%)'),
    'Broker institusi': ('inst', 'Institutional brokers'), 'Broker ritel': ('retail', 'Retail brokers'),
    'Kembalikan ke klasifikasi bawaan': ('reset', 'Back to the default classification'),
    'Garis perubahan: dibanding': ('lag', 'Change line vs'),
    'Kurangi bagian merata (N/k)': ('even', 'Minus the even share (N/k)'),
    'Ukuran (pembilang)': ('measure', 'Measure'), 'Tampilkan sebagai': ('measure', 'Show as'), 'Ukuran statistik': ('stat', 'Statistic'),
    'Ukuran': ('measure', 'Measure'),
    'Jendela rata-rata turnover (N sesi)': ('baseline', 'Average turnover over (sessions)'),
    'Satuan (kedua sisi)': ('unit', 'Unit (both sides)'), 'Hitung sebagai': ('form', 'Show as'),
    **{f'{pre}: {lab}': (f'{key}_{k}', f'{en}: {e}') for pre, key, en in (('Pembilang', 'num', 'Numerator'), ('Penyebut', 'den', 'Denominator'))
       for lab, k, e in (('ukuran', 'measure', 'measure'), ('cakupan broker', 'scope', 'broker scope'), ('broker', 'brokers', 'brokers'),
                         ('Top N', 'top', 'Top N'), ('urutkan Top-N', 'rank', 'rank Top-N by'), ('ranking Top-N', 'ranking', 'Top-N ranking'),
                         ('papan', 'boards', 'market board'), ('jenis investor', 'investors', 'investor type'))},
    'Pemicu net: N broker': ('n_net', 'Net trigger: N brokers'), 'Pemicu net: rasio X': ('x_net', 'Net trigger: ratio at least'),
    'Pemicu gross: N broker': ('n_gross', 'Gross trigger: N brokers'), 'Pemicu gross: rasio X': ('x_gross', 'Gross trigger: ratio at least'),
}
FIXED_TEXT = {'Dihitung ulang tiap hari': 'Recomputed every day',
              'Beku: diurutkan sekali dari tanggal awal sampai hari ini': 'Frozen: ranked once from the anchor to the last day',
              'Lot': 'Lot', '0': '0 (assumed)', 'Harga rata-rata kosong bila inventori model <= 0': 'No cost while the modelled inventory is 0 or less',
              'Candle pertama yang terlihat': 'The first visible candle'}
UNIT = {'lot per transaksi': 'lot/tx', 'Rp per transaksi': 'IDR/tx', '%': '%', 'x': 'x', '0-100': '0-100',
        'tanda': 'flag', '-1 s/d +1': '-1..1', '0-1': '0-1', 'selisih': 'diff', 'harga': 'price', 'lot atau Rp': 'lot|IDR',
        'Rp': 'IDR', 'hari': 'days'}


def number(text):
    v = float(text)
    return int(v) if v.is_integer() and '.' not in text else v


def span(text):
    """'1 - 20', '20 - 1000 sesi', '-100 - 100', '> 0' -> (min, max)."""
    t = text.replace('sesi', '').replace('broker', '').strip()
    if t.startswith('>'):
        return number(t[1:].strip()), None
    m = re.fullmatch(r'(-?[\d.]+)\s*-\s*(-?[\d.]+)', t)
    return (number(m.group(1)), number(m.group(2))) if m else (None, None)


def param(row):
    _, _, _, label, control, choices, default, status, note = row
    key, en = LABELS[label]
    p = {'key': key, 'label': en, 'status': status}
    default = '' if default is None else str(default)
    if control == 'Pilihan':
        opts = [OPTIONS[o.strip()] for o in choices.split(' / ')]
        p.update(kind='select', options=[[v, t] for v, t in opts], default=OPTIONS[default][0])
    elif control.startswith('Pilih banyak'):
        if key.endswith('boards'):               # FL46's num_boards and den_boards too
            p.update(kind='multi', options=BOARDS, default=BOARDS if default == 'Semua' else [default])
        elif key.endswith('investors'):
            p.update(kind='multi', options=INVESTORS, default=INVESTORS if default == 'Semua' else [default])
        elif key.endswith('brokers'):
            lo, hi = span(choices)
            p.update(kind='brokers', default='auto_c' if default.startswith('2 net buyer + 1 net seller') else 'top3_net_buy_20' if default.startswith('3 net buyer') else [],
                     **({'min': lo, 'max': hi} if hi else {}))
        else:                                                # inst, retail: a classification's brokers by default
            p.update(kind='brokers', default='class:' + re.search(r'(Institutional-heavy|Retail-heavy)', default).group(1))
    elif control == 'Angka bulat':
        lo, hi = span(choices)
        p.update(kind='int', default=number(default), min=lo, max=hi)
    elif control.startswith('Angka (boleh'):
        p.update(kind='levels', default='' if default in ('', 'None') else default)
    elif control.startswith('Angka'):
        lo, hi = span(choices)
        p.update(kind='num', default=number(default), **({'min': lo} if lo is not None else {}), **({'max': hi} if hi is not None else {}),
                 # '> 0' excludes its bound (Reviewer A, A5: FL09's size-ratio threshold accepted 0)
                 **({'min_exclusive': True} if str(choices).strip().startswith('>') else {}))
    elif control == 'Centang':
        p.update(kind='bool', default=OPTIONS[default][0])
    elif control.startswith('Tanggal'):
        p.update(kind='date', default='view')
    elif control == 'Tombol':
        p.update(kind='button')
    elif control == 'Tetap':
        p.update(kind='fixed', text=FIXED_TEXT.get(choices, FIXED_TEXT.get(default, choices)),
                 default={'Ulang tiap hari': 'daily', 'Beku': 'frozen'}.get(default, default))
    else:
        raise SystemExit(f'unknown control {control!r} for {label!r}')
    return p


def outputs(fid, params):
    side = next((p for p in params if p['key'] == 'side'), None)
    if side and any(o[0] == 'both' for o in side['options']):
        return ['buy', 'sell']
    band = BAND_OUTPUTS if any(p['key'] == 'sd_len' for p in params) else []
    if any(p['key'] == 'lag' for p in params):          # a change line beside the value (EXEC-TERMINAL-IND-EDIT)
        return ['value', 'change'] + band
    return {'FL06': ['ratio'], 'FL14': ['asym'], 'FL23': ['lines', 'total'], 'FL27': ['value', 'net', 'gross'],
            'FL29': ['value', 'balance']}.get(fid, ['value']) + [p['key'] for p in params if p.get('line')] + band


# The tooltip in plain Indonesian, like the 53 price indicators' tips. FL24-FL39 take the meaning the Screener sheet
# gives; FL01-FL23 the spec's Definition column, which mixes languages ("Rata-rata purchase price frozen cohort sejak
# accumulation episode dimulai"), so their sentence is restated here with the same meaning (front-end audit V8,
# 2026-10-30). An id missing here falls back to the Definition column.
PLAIN = {
    'FL01': 'Rata-rata lot per transaksi beli (atau jual) dari broker atau kelompok broker yang dipilih.',
    'FL02': 'Rata-rata nilai Rupiah per transaksi beli (atau jual) dari broker atau kelompok broker yang dipilih.',
    # EXEC-QA5-FIX (QA 2026-11-07, Q6, F2-04, F2-05, F2-02, F2-06, F2-09, F2-11, F12): each tip names its denominator and
    # what its data is; FL46 unchanged (the user decides on FL46)
    'FL03': 'Porsi lot beli (atau jual) yang berasal dari broker atau kelompok broker yang dipilih, dibanding semua broker pada papan dan jenis investor yang sama.',
    'FL04': 'Porsi jumlah transaksi beli (atau jual) yang berasal dari broker atau kelompok broker yang dipilih.',
    'FL05': 'Porsi lot dibagi porsi jumlah transaksi: di atas 1 berarti ukuran transaksinya lebih besar dari rata-rata semua broker pada papan dan jenis investor yang sama.',
    'FL06': 'Ukuran rata-rata transaksi beli dibanding ukuran rata-rata transaksi jual dari kelompok yang sama.',
    'FL07': 'Porsi pembelian broker atau kelompok broker terhadap seluruh volume saham.',
    'FL08': 'Posisi ukuran transaksi hari ini dibanding riwayat saham itu sendiri (0-100).',
    'FL09': 'Tanda saat pembelian berukuran besar, berporsi berarti dan berarus bersih positif terjadi bersamaan.',
    'FL10': 'Selisih jumlah transaksi beli dan jual dibagi totalnya (-1 sampai 1) untuk broker atau kelompok yang dipilih.',
    'FL11': 'Pembelian bersih broker atau kelompok broker dibanding seluruh nilai transaksi saham.',
    'FL12': 'Persentase hari dalam jendela ketika broker atau kelompok broker menjadi pembeli bersih.',
    'FL13': 'Seberapa terpusat pembelian (atau penjualan) pada sedikit broker (0-1).',
    'FL14': 'Keterpusatan sisi beli dikurangi keterpusatan sisi jual.',
    'FL15': 'Persentase pembelian yang dikuasai N broker pembeli terbesar.',
    'FL16': 'Persentase pembelian bersih positif yang berasal dari N pembeli bersih terbesar.',
    'FL17': 'Harga rata-rata pembelian kelompok broker selama N hari terakhir.',
    'FL18': 'Harga rata-rata pembelian kelompok broker tetap sejak tanggal awal.',
    'FL19': 'Perkiraan harga pokok rata-rata posisi yang masih dipegang kelompok broker sejak tanggal awal.',
    'FL20': 'Jarak harga penutupan dari perkiraan harga pokok rata-rata, dalam persen.',
    'FL21': 'Posisi arus bersih dibanding nilai transaksi hari ini terhadap riwayat saham itu sendiri (0-100).',
    'FL22': 'Persentase broker aktif yang menjadi pembeli bersih.',
    # EXEC-TERMINAL-INV-UI (user 2026-12-07, "Opsi B: FL23 juga diubah"; "A, ketiganya"): the default brokers are the
    # 3 + 2 rule of the 20 most active (apps/edge-bff/terminal/src/calc/invPick.ts; 4 + 3 until the user 2026-12-07, "1A OK",
    # UD150), the list growing to 7 in the Terminal; the Terminal keeps the user's own brokers and adds the rule's as the
    # chart moves
    'FL23': 'Perkiraan posisi bersih (lot atau Rupiah) sampai 7 broker sejak tanggal awal; bukan kepemilikan sebenarnya. '
            'Broker bawaan: dari 20 broker teraktif periode itu, 3 pembeli bersih yang pembeliannya paling searah dengan harga '
            '(Corr., seperti di halaman Broker P&L), ditambah 2 penjual bersih terbesar; pembeli bersih terbesar berikutnya dari '
            '20 broker itu mengisi tempat yang kosong. Di Terminal broker yang dipilih pengguna tetap, dan broker pilihan aturan '
            'ini ditambahkan (bertanda A) saat chart digeser selama Auto-pick menyala, sampai 7; di Backtest broker dipilih '
            'ulang setiap hari dari tanggal awal sampai hari itu.',
    'FL24': 'Apakah broker besar di sisi beli lebih kuat dari broker besar di sisi jual: (net beli N pembeli terbesar − net jual N penjual terbesar) ÷ nilai beli semua broker pada papan dan jenis investor yang dipilih (dengan satu jenis investor, penyebutnya hanya jenis itu).',
    'FL26': 'Berapa hari berturut-turut kelompok (misalnya asing) membeli bersih atau menjual bersih; hitungan dibatasi sampai batas hari yang dipilih.',
    'FL28': 'Rata-rata nilai Rupiah yang diperdagangkan per hari di papan Regular (harga penutupan × volume).',
    'FL31': 'Arah transaksi orang dalam (hanya aksi BUY dan SELL). Banyak transaksi memakai harga perkiraan Stockbit (sebagian besar baris KSEI), jadi nilainya perkiraan.',
    'FL34': 'Siapa yang dominan: broker institusi atau broker ritel. Daftar institusi dan ritel memakai klasifikasi broker terkini untuk semua tanggal.',
    # EXEC-TERMINAL-IND-EDIT (2026-11-05): indicators whose meaning grew; the Screener sheet's sentence no longer covers it
    'FL27': 'Tanda saat volume (papan Regular) naik tetapi harga hampir diam; bisa akumulasi atau distribusi, tanda ini tidak membaca broker. Pilihan dua tanda lain saat pembeli terbesar jauh lebih besar dari penjual terbesar (net atau kotor).',
    'FL29': 'Seberapa sering akumulasi bandar terjadi dalam periode (persen hari), dan seberapa besar akumulasinya terhadap nilai beli pada papan dan jenis investor yang dipilih (persen).',
    'FL32': 'Lonjakan aktivitas hari ini (jumlah transaksi, nilai atau lot) dibanding rata-rata hari-hari sebelumnya, sisi beli, jual atau keduanya. Dengan kedua jenis investor, sisi beli dan jual adalah transaksi yang sama (garisnya sama); pilih Asing atau Domestik untuk membandingkan sisi.',
    'FL33': 'Perubahan nilai rata-rata per transaksi (beli atau jual) beberapa hari terakhir dibanding periode sebelumnya, untuk semua broker atau kelompok broker.',
    'FL40': 'Lonjakan sisi beli dibagi lonjakan sisi jual hari ini: di atas 1 sisi beli lebih menonjol dari biasanya, di bawah 1 sisi jual. Bermakna dengan filter investor (bawaan asing).',
    'FL41': 'Pembelian bersih broker atau kelompok broker dibanding nilai transaksi rata-rata (bukan hari itu saja), sehingga hari ramai tidak mengencerkan nilainya.',
    'FL42': 'Harga rata-rata pembelian para pembeli bersih terbesar setiap hari selama N hari terakhir (pembelinya boleh berganti tiap hari).',
    'FL43': 'Harga rata-rata penjualan kelompok broker selama N hari terakhir.',
    'FL44': 'Harga rata-rata penjualan kelompok broker tetap sejak tanggal awal.',
    'FL45': 'Jarak harga penutupan dari harga rata-rata pembelian kelompok broker sejak tanggal awal, dalam persen.',
    'FL46': 'Rasio bebas: pembilang dan penyebut dipilih sendiri (beli atau jual, kotor atau net, oleh siapa, papan dan jenis investor).',
    'FL47': 'Dari setiap Rp100 yang dibeli, berapa yang bersih (tidak dibatalkan penjualan broker yang sama); atau posisinya dibanding riwayat saham itu sendiri.',
    'FL48': 'Pembeli bersih terbesar dibanding penjual bersih terbesar selama jendela: (B − S) ÷ (B + S) dari -1 sampai 1, atau B ÷ S.',
}


# EXEC-QA5-FIX (QA 2026-11-07, Q8): an option that can never give a value for an indicator. FL09 needs a positive net
# flow of its cohort; a cohort of net sellers never has one (0 of 180 days on BBRI), so the choice is not offered.
DROP_OPTIONS = {('FL09', 'rank'): {'net_sell'}}
# EXEC-TERMINAL-INV-UI (user 2026-12-07, "Opsi B: FL23 juga diubah ... maksimal 7"): a parameter decided after the
# spreadsheet (its Parameter_Terminal row for FL23 Broker still reads "1 - 5 broker" and the earlier 2 + 1 default text;
# the token auto_c now names the rule of calc/invPick.ts, 3 + 2 since 2026-12-07)
PARAM_OVER = {('FL23', 'brokers'): {'max': 7}}
# EXEC-RP-LOOK-2 C (user 2026-11-08: "Buat 3 opsi... pertama opsi existing di main ... kedua opsi Strip ... yg ketiga Kolom
# kotak tanpa ruang kosong ... default opsi existing yang di main"; "Empat opsi"): Net Flow Streak's plot choices, the
# spreadsheet's default (Histogram) kept.
PLOT_OPTIONS = {'FL26': [['hist', 'Histogram'], ['strip', 'Strip'], ['cells', 'Cell columns'], ['line', 'Line']]}
# EXEC-FLOW-NEW-3 (user 2026-11-08: FL14 "boleh sebagai opsi di settings"): a 10-day average line over the bars
# A bool parameter with 'line' adds an output of its own key, drawn only while the parameter is on.
# 'terminal_only' (user 2026-11-08, "A"): an indicator, parameter or output the Terminal draws but the Screener does not
# offer (scripts/build-screener-registry.mjs skips it), so the Screener stays as its unit-B QA left it until decided.
# UD186 (the user 2026-12-10, "Ok untuk peryanyaan 4 ya go with A"): FL14's 10-day average switch is replaced by the reference
# line every listed indicator has (REF_LINE below), its Average default 10 sessions so it reads as before.
EXTRA_PARAMS = {
                # UD185 (the user 2026-12-10: "Boleh tambahkan juga R8 di indikator existing FL34?", "B", "di drop down setting ada
                # opsi saja mau untuk atur rolling STDnya mau berapa hari"): FL34 drawn as its rolling bars or with a band of
                # its mean ± 1 standard deviation over the sessions before each day (never a later one); the bars outside the
                # band solid, inside it faded. The band and its look-back are the Terminal's only (the Screener keeps FL34 as is)
                'FL34': [{'key': 'display', 'label': 'Display', 'status': 'DECIDED', 'kind': 'select',
                          'options': [['rolling', 'Rolling'], ['std', 'STD band']], 'default': 'rolling', 'terminal_only': True},
                         {'key': 'sd_len', 'label': 'STD look-back (sessions)', 'status': 'DECIDED', 'kind': 'int', 'default': 120,
                          'min': 20, 'max': 250, 'terminal_only': True}]}
# UD186 (the user 2026-12-10, a table of 28 Flow indicators, columns Bar and Average; "Kalau kolom barnya N, berarti leave
# as is"; "kalau batangnya sel, dibuat saja turun ke bawah"; the line's contrast "kalau diatas maka orange, tapi kalau dibawah
# jadi grey saja"): each listed indicator has a reference line, Off, an Average of the last N sessions or a rolling
# Percentile (its percentile and its sessions), and a contrast colour for the bars (or the line) above it. BAR_DEFAULT are
# the indicators the table marks Bar Y: drawn as bars by default, with a Plot choice to draw a line; the others keep the
# chart type they have. The line and the colour are the Terminal's only (terminal_only: the Screener keeps them as they
# are). The ids are the user's own table ("Share volume" FL07, "Share transactions" FL04, confirmed 2026-12-10).
BAR_DEFAULT = {'FL07', 'FL04', 'FL01', 'FL02', 'FL03', 'FL06', 'FL08', 'FL32', 'FL40', 'FL13', 'FL15', 'FL16', 'FL38', 'FL24', 'FL48',
               'FL37', 'FL47', 'FL46'}
REF_LINE = BAR_DEFAULT | {'FL33', 'FL10', 'FL14', 'FL25', 'FL11', 'FL21', 'FL41', 'FL22', 'FL28', 'FL34'}
REF_AVG_DEFAULT = {'FL14': 10}
# CHK1210-A4-5: a reference line that took the place of an indicator's own on/off line (UD186 "A": FL14's 10-day average):
# a layout saved with that line on opens with the reference line on that choice, its colour kept (Terminal dropStale)
REF_REPLACES = {'FL14': {'from': 'avg', 'value': 'avg'}}


def ref_params(fid, ps):
    """the Plot choice (Bar Y without one) and the reference line's settings of an indicator of REF_LINE"""
    out = []
    if fid in BAR_DEFAULT and not any(q['key'] == 'plot' for q in ps):
        out.append({'key': 'plot', 'label': 'Plot', 'status': 'DECIDED', 'kind': 'select', 'options': [['hist', 'Histogram'], ['line', 'Line']],
                    'default': 'hist', 'terminal_only': True})
    on = {'ref': ['avg', 'pctl']}
    return out + [
        {'key': 'ref', 'label': 'Reference line', 'status': 'DECIDED', 'kind': 'select',
         'options': [['off', 'Off'], ['avg', 'Average'], ['pctl', 'Percentile']], 'default': 'off', 'terminal_only': True,
         **({'replaces': REF_REPLACES[fid]} if fid in REF_REPLACES else {})},
        {'key': 'ref_avg', 'label': 'Average of the last (sessions)', 'status': 'DECIDED', 'kind': 'int', 'default': REF_AVG_DEFAULT.get(fid, 20),
         'min': 2, 'max': 250, 'terminal_only': True, 'when': {'ref': ['avg']}},
        {'key': 'ref_pct', 'label': 'Percentile', 'status': 'DECIDED', 'kind': 'num', 'default': 90, 'min': 1, 'max': 99,
         'terminal_only': True, 'when': {'ref': ['pctl']}},
        {'key': 'ref_window', 'label': 'Percentile over the last (sessions)', 'status': 'DECIDED', 'kind': 'int', 'default': 40,
         'min': 5, 'max': 250, 'terminal_only': True, 'when': {'ref': ['pctl']}},
        {'key': 'ref_color', 'label': 'Contrast colour above the line', 'status': 'DECIDED', 'kind': 'bool', 'default': False,
         'terminal_only': True, 'when': on},
    ]


# UD185: the outputs of a band over the indicator's own earlier values (a parameter `sd_len`): the band's edges and, per
# day, where the value is (0 outside and >= 0, 1 outside and < 0, 2 inside and >= 0, 3 inside and < 0: the bar's colour)
BAND_OUTPUTS = ['upper', 'lower', 'band']


def extra_indicators(by_id):
    """EXEC-FLOW-NEW-3, EXEC-RP-LOOK-2 (user 2026-11-08): Flow indicators decided after the spreadsheet, numbered after it.
    Their shared parameters are copied from the indicators that already have them, so labels, limits and defaults match."""
    def take(fid, key, **over):
        q = next(dict(q) for q in by_id[fid]['params'] if q['key'] == key)
        q.update(over)
        return q
    top, boards, investors = take('FL24', 'top'), take('FL24', 'boards'), take('FL23', 'investors')
    return [
        {'id': 'FL49', 'name': 'Foreign × Domestic · Daily Quadrant', 'family': 'Top Brokers', 'place': 'pane', 'unit': 'quadrant',
         'needs_frequency': False, 'outputs': ['value'], 'terminal_only': True,
         'tip': 'Kuadran peta Foreign × Domestic setiap sesi: Top N pembeli dan penjual bersih, net mereka dipecah menjadi transaksi '
                'asing dan domestik, dibagi total nilai beli. Satu sel per sesi; warnanya kuadran hari itu (hijau keduanya '
                'akumulasi, oranye domestik menyerap, biru asing menyerap, merah keduanya distribusi, abu-abu datar).',
         'params': [top, boards, take('FL22', 'window', default=1)]},
        {'id': 'FL50', 'name': 'Foreign × Domestic · Rotation', 'family': 'Top Brokers', 'place': 'pane', 'unit': '%',
         'needs_frequency': False, 'outputs': ['foreign', 'domestic', 'verdict'], 'terminal_only': True,   # verdict: drawn while its parameter is on
         'tip': 'Porsi asing dan porsi domestik dari net Top N pembeli dan penjual bersih, dalam persen total nilai beli semua broker '
                '(periode bergulir). Asing + domestik = verdict Top brokers. Domestik di atas nol dan asing di bawah nol: '
                'domestik menyerap barang yang dilepas asing.',
         'params': [top, boards, take('FL24', 'window', default=5),
                    {'key': 'verdict', 'label': 'Verdict line (Foreign + Domestic)', 'status': 'DECIDED', 'kind': 'bool', 'default': False, 'line': True}]},
        {'id': 'FL51', 'name': 'Loaders', 'family': 'Other', 'place': 'price', 'unit': 'price', 'needs_frequency': False,
         'outputs': ['lines'], 'terminal_only': True,
         'tip': 'Kotak di chart: tiga broker yang paling banyak menambah posisi bersih (lot) dan dua penjual bersih terbesar dalam '
                'periode, dengan harga pokok, jarak harga sekarang dari harga pokok dan jumlah hari beli bersih. Periode: candle '
                'yang terlihat di chart, atau rentang yang dipilih di chart. Harga pokok: harga rata-rata beli, atau perkiraan '
                'modal posisi yang masih dipegang. Bukan kepemilikan nasabah sebenarnya.',
         'params': [boards, investors,
                    {'key': 'cost', 'label': 'Cost', 'status': 'DECIDED', 'kind': 'select',
                     'options': [['avg', 'Average buy price'], ['model', 'Cost of the position held']], 'default': 'avg'},
                    {'key': 'lines', 'label': 'Cost lines on the price chart', 'status': 'DECIDED', 'kind': 'bool', 'default': False},
                    # the box's × hides the box only (user 2026-11-08: "sembunyikan kotak"); shown again here
                    {'key': 'box', 'label': 'Show box', 'status': 'DECIDED', 'kind': 'bool', 'default': True},
                    # option E (user 2026-11-08: "Opsi E sudah oke"): which side the box lists, and how many
                    {'key': 'side', 'label': 'Show', 'status': 'DECIDED', 'kind': 'select',
                     'options': [['load', 'Loaders'], ['sell', 'Sellers'], ['both', 'Both']], 'default': 'both'},
                    {'key': 'top', 'label': 'Top N', 'status': 'DECIDED', 'kind': 'select',
                     'options': [['3', 'Top 3'], ['5', 'Top 5'], ['10', 'Top 10']], 'default': '3'},
                    {'key': 'start', 'label': 'From', 'status': 'DECIDED', 'kind': 'date', 'default': 'view'},
                    {'key': 'end', 'label': 'To', 'status': 'DECIDED', 'kind': 'date', 'default': 'view'}]},
        {'id': 'FL52', 'name': 'Broker Inventory · Price Chart', 'family': 'Other', 'place': 'price', 'unit': 'lot|IDR',
         'needs_frequency': False, 'outputs': ['lines'], 'terminal_only': True,
         # EXEC-TERMINAL-INV-UI (user 2026-12-07, "B, B"; "Tetap hormati daftar tersimpan + ... will auto add"; "1. A",
         # "2. B"): the 3 + 2 rule of its period (4 + 3 until "1A OK"), added to the user's own list (kept) until 10 lines; then (Opsi B) the
         # oldest auto broker gives its place to a new one
         'tip': 'Posisi bersih kumulatif sampai 10 broker, digambar di chart harga dengan sumbu kanan sendiri (lot atau Rupiah), '
                'sejak candle pertama yang terlihat atau sejak tanggal yang dipilih di chart; bukan kepemilikan sebenarnya. '
                'Broker yang dipilih pengguna (atau yang tersimpan di layout) selalu tetap. Setiap chart berhenti digeser atau '
                'periode baru dipilih, selama Auto-pick menyala, aturan 3 + 2 berjalan untuk periode itu (dari 20 broker '
                'teraktif: 3 pembeli bersih yang pembeliannya paling searah dengan harga, Corr. seperti di halaman Broker P&L, '
                'ditambah 2 penjual bersih terbesar) dan broker pilihannya yang belum ada ditambahkan dengan tanda A, menumpuk '
                'sampai 10 garis; bila penuh, broker A yang paling lama (dan tidak dipilih lagi) diganti broker baru, broker '
                'tersimpan tidak pernah diganti. Klik tanda A untuk menyimpannya; broker yang dihapus tidak ditambahkan lagi.',
         # its own list of up to 10 (user 2026-11-08: "10 broker hanya untuk indikator broker inventory saja yang overlay"),
         # starting from the panel's brokers ('panel'); a broker picked in the panel joins it
         # its box (user 2026-11-08, "a. FL52 / b. ok"): the start is the first candle in view or a date picked on the chart
         'params': [take('FL23', 'brokers', default='panel', max=10), take('FL23', 'unit'), boards, investors,
                    {'key': 'start', 'label': 'From', 'status': 'DECIDED', 'kind': 'date', 'default': 'view'},
                    {'key': 'box', 'label': 'Show box', 'status': 'DECIDED', 'kind': 'bool', 'default': True}]},
    ] + alpha_indicators(take) + bubble_indicators(take)


def alpha_indicators(take):
    """EXEC-ALPHA-INDICATORS (the user 2026-12-06): FL53-FL56, at the lab stage. The board choice defaults to every board
    (the user: "All, tapi bisa ada opsi filter"; "Semua papan"). `draw` is how the Terminal draws each output (the
    registry's way, as indRegistry.json `outs`: r, label, colors, palette, paletteFrom); `fills` an area between two
    outputs (Foreign and Broker Strength: green above 0, red below, the screenshot's zones); `guides` reference lines;
    `terminal_only_outputs` an output drawn and never offered by the Screener (the zero line the zones are filled to).
    EXEC-ALPHA-GROUP (the user 2026-12-06): `collections` the extra groups the pickers list an indicator in ("Alpha":
    FL53 and FL54, as I54 and I56-I62 in indRegistry.json; answered "10 indikator Alpha", "Muncul di keduanya"); FL53's
    "Colour bars above" (answered "Setiap batang di atas garis") colours each FA bar above the line picked in the Style
    tab's second colour, its palette chosen by that parameter (`paletteFrom: {param}`): a display choice, no value
    changes."""
    boards = take('FL24', 'boards', default=list(BOARDS), status='DECIDED')
    multiplier = {'key': 'multiplier', 'label': 'Display multiplier', 'status': 'PROPOSED', 'kind': 'num', 'default': 100000000,
                  'min': 0, 'min_exclusive': True}
    hist = lambda label, **kw: {'r': 'histogram', 'label': label, **kw}
    line = lambda label, color: {'r': 'line', 'label': label, 'colors': [color]}
    state = lambda label: {'r': 'state', 'label': label}
    window = {'key': 'window', 'label': 'Period (sessions)', 'status': 'PROPOSED', 'kind': 'int', 'default': 50, 'min': 1, 'max': 250}
    zones = [{'a': 'value', 'b': 'zero', 'color': '#089981', 'color2': '#f23645', 'opacity': 0.2}]
    strength_draw = {'value': line('Net', '#171717'), 'zero': {'r': 'line', 'label': 'Zero', 'colors': ['#8f8f8f'], 'w': 1}}
    return [
        {'id': 'FL53', 'name': 'Alpha Frequency Analyzer', 'family': 'Transactions', 'collections': ['Alpha'], 'place': 'pane', 'unit': 'index', 'needs_frequency': True,
         'outputs': ['fa', 'average', 'pctl', 'above_avg', 'above_pctl'],
         'tip': 'Frequency Analyzer: volume dibagi jumlah transaksi pangkat tiga, per sesi, dari data broker (setiap transaksi '
                'dihitung sekali). Tinggi berarti volume besar dengan sedikit transaksi. Garis rata-rata dan garis persentil '
                'bergulir bisa diatur; tanda saat FA di atas masing-masing garis. "Colour bars above" mewarnai setiap batang FA '
                'yang berada di atas garis yang dipilih (Average atau Percentile line) dengan warna kedua di tab Style; hanya '
                'tampilan, nilainya tidak berubah. Tidak menunjukkan arah beli atau jual.',
         'params': [boards, multiplier,
                    {'key': 'avg', 'label': 'Average line (sessions)', 'status': 'PROPOSED', 'kind': 'int', 'default': 20, 'min': 1, 'max': 250},
                    {'key': 'pct_window', 'label': 'Percentile line: sessions', 'status': 'PROPOSED', 'kind': 'int', 'default': 40, 'min': 2, 'max': 250},
                    {'key': 'pct', 'label': 'Percentile line: percentile', 'status': 'PROPOSED', 'kind': 'num', 'default': 90, 'min': 0, 'max': 100},
                    {'key': 'bar_color', 'label': 'Colour bars above', 'status': 'DECIDED', 'kind': 'select',
                     'options': [['none', 'Off'], ['above_avg', 'Average'], ['above_pctl', 'Percentile line']], 'default': 'none'}],
         'draw': {'fa': hist('FA', colors=['#8f8f8f', '#ffa500'], palette=['#8f8f8f', '#ffa500'], paletteFrom={'param': 'bar_color'},
                             paletteLabels=['Bars', 'Above the line']), 'average': line('Average', '#e53935'), 'pctl': line('Percentile line', '#0070f3'),
                  'above_avg': state('FA above the average'), 'above_pctl': state('FA above the percentile line')}},
        {'id': 'FL54', 'name': 'Alpha Block Frequency Anomaly', 'family': 'Transactions', 'collections': ['Alpha'], 'place': 'pane', 'unit': 'index', 'needs_frequency': True,
         'outputs': ['fa', 'average', 'spike', 'fa_spike', 'z_spike', 'vol_z', 'fa_ratio'],
         'tip': 'Alpha Block Money Anomaly dengan jumlah transaksi sebenarnya dari data broker (bukan harga close): FA, garis '
                'rata-rata, dan bar oranye saat lonjakan menurut metode terpilih (FA di atas kelipatan rata-ratanya, z-score '
                'volume, atau keduanya). Untuk dibandingkan dengan Alpha Block Money Anomaly.',
         'params': [boards, multiplier,
                    {'key': 'average_length', 'label': 'FA Average Length', 'status': 'DECIDED', 'kind': 'int', 'default': 55, 'min': 1, 'max': 250},
                    {'key': 'accumulation_multiplier', 'label': 'Accumulation Multiplier', 'status': 'DECIDED', 'kind': 'num', 'default': 3, 'min': 0.1},
                    {'key': 'z_length', 'label': 'Z-Score Lookback', 'status': 'DECIDED', 'kind': 'int', 'default': 60, 'min': 5, 'max': 250},
                    {'key': 'z_threshold', 'label': 'Z Threshold (Extreme)', 'status': 'DECIDED', 'kind': 'num', 'default': 2, 'min': 0.5},
                    {'key': 'spike_method', 'label': 'Spike Method', 'status': 'DECIDED', 'kind': 'select',
                     'options': [['FA Multiplier', 'FA Multiplier'], ['Volume Z-Score', 'Volume Z-Score'], ['Combined (AND)', 'Combined (AND)']],
                     'default': 'Volume Z-Score'}],
         'draw': {'fa': hist('FA', colors=['#b0b8b4', '#ffa500'], palette=['#b0b8b4', '#ffa500'], paletteFrom='spike', paletteLabels=['Normal', 'Spike']),
                  'average': line('FA Average', '#e53935'), 'spike': state('Block money (orange bar)'),
                  'fa_spike': state('FA multiplier spike'), 'z_spike': state('Volume z-score spike'),
                  'vol_z': state('Volume z-score'), 'fa_ratio': state('FA / FA average')}},
        {'id': 'FL55', 'name': 'Foreign Strength', 'family': 'Net Flow', 'place': 'pane', 'unit': 'IDR', 'needs_frequency': False,
         'outputs': ['value', 'zero'], 'terminal_only_outputs': ['zero'],
         'tip': 'Jumlah rupiah net buy asing (beli dikurangi jual oleh investor asing, semua broker) selama periode bergulir. '
                'Di atas 0 (hijau) asing akumulasi bersih dalam periode itu, di bawah 0 (merah) distribusi bersih.',
         'params': [boards, window], 'draw': strength_draw, 'fills': zones},
        {'id': 'FL56', 'name': 'Broker Strength', 'family': 'Net Flow', 'place': 'pane', 'unit': 'IDR', 'needs_frequency': False,
         'outputs': ['value', 'zero'], 'terminal_only_outputs': ['zero'],
         'tip': 'Jumlah rupiah net buy satu kelompok broker (institusi atau ritel) selama periode bergulir. Daftar institusi dan '
                'ritel memakai klasifikasi broker terkini untuk semua tanggal dan bisa diubah; tombolnya mengembalikan ke '
                'klasifikasi bawaan.',
         'params': [boards, window, take('FL34', 'investors'),
                    {'key': 'group', 'label': 'Broker group', 'status': 'DECIDED', 'kind': 'select',
                     'options': [['inst', 'Institutional brokers'], ['retail', 'Retail brokers']], 'default': 'inst'},
                    take('FL34', 'inst'), take('FL34', 'retail'), take('FL34', 'reset')],
         'draw': strength_draw, 'fills': zones},
    ]


def bubble_indicators(take):
    """UD185 (the user 2026-12-09/10: "ketika ada satu investor group atau broker atau the broker group, membeli atau menjual,
    maka ada bubble di candle"; "B8 dan B1 (dengan toggle)"; "seberapa besar mereka net buy dan net sell in LOT ... Kalau
    besar maka makin besar"; "ambang relatif bisa di adjust top X % dan X prev sessions ... Minimal lot. Tanpa ambang."):
    FL57 at the lab stage. Its value is the group's net lots of the day; `shown` says whether the day passes the chosen
    rule (relative: |net| in the top X% of the N sessions before it, never a later one; a minimum of lots; or every day
    with a net). The style (a bubble under / over the candle, or the candle's column tinted) is the Terminal's only.
    `when` shows a field only for one choice of another (the field of the rule chosen)."""
    group = {'key': 'group', 'label': 'Group', 'status': 'DECIDED', 'kind': 'select',
             'options': [['investor', 'Investor type'], ['inst', 'Institutional brokers'], ['retail', 'Retail brokers'], ['list', 'Chosen brokers']],
             'default': 'investor'}
    chosen = {**take('FL34', 'inst'), 'key': 'list', 'label': 'Chosen brokers', 'default': []}
    rule = {'key': 'rule', 'label': 'Show when', 'status': 'DECIDED', 'kind': 'select',
            'options': [['relative', 'Relative (top X%)'], ['min', 'Minimum lots'], ['none', 'No threshold']], 'default': 'relative'}
    return [
        {'id': 'FL57', 'name': 'Group Activity Bubbles', 'family': 'Net Flow', 'place': 'price', 'unit': 'lot', 'needs_frequency': False,
         'outputs': ['net', 'shown'],
         'tip': 'Gelembung di candle saat kelompok yang dipilih (jenis investor, broker institusi atau ritel, atau broker pilihan) '
                'membeli atau menjual bersih dalam lot: beli bersih di bawah candle (hijau), jual bersih di atasnya (merah), makin '
                'besar net lot makin besar gelembungnya. Muncul menurut aturan yang dipilih: relatif (net lot hari itu termasuk X% '
                'terbesar dari N candle sebelumnya yang punya data; di chart mingguan atau bulanan N dihitung dalam minggu atau '
                'bulan, tanpa melihat hari sesudahnya), minimal lot, atau setiap hari tanpa ambang. '
                'Gaya Column mewarnai kolom candle itu sebagai ganti gelembung.',
         'params': [take('FL34', 'boards'), {**take('FL34', 'investors'), 'default': ['Foreign']}, group,
                    take('FL34', 'inst'), take('FL34', 'retail'), chosen,
                    # the reset only beside a classification list (the user 2026-12-10, its screenshot: shown on "Investor type")
                    {**take('FL34', 'reset'), 'when': {'group': ['inst', 'retail']}}, rule,
                    {'key': 'top_pct', 'label': 'Top X% (largest net)', 'status': 'PROPOSED', 'kind': 'num', 'default': 20, 'min': 1, 'max': 100,
                     'when': {'rule': ['relative']}},
                    {'key': 'lookback', 'label': 'Past candles (N)', 'status': 'PROPOSED', 'kind': 'int', 'default': 120, 'min': 10, 'max': 250,
                     'when': {'rule': ['relative']}},
                    {'key': 'min_lots', 'label': 'Minimum net lots', 'status': 'PROPOSED', 'kind': 'num', 'default': 100000, 'min': 0,
                     'when': {'rule': ['min']}},
                    {'key': 'style', 'label': 'Style', 'status': 'DECIDED', 'kind': 'select',
                     'options': [['bubble', 'Bubble'], ['column', 'Column']], 'default': 'bubble', 'terminal_only': True}],
         'draw': {'net': {'r': 'bubble', 'label': 'Net lots', 'colors': ['#089981', '#f23645']}, 'shown': {'r': 'state', 'label': 'Shown'}}},
    ]


def build():
    wb = openpyxl.load_workbook(SPEC, data_only=True)
    params = {}
    for row in wb['Parameter_Terminal'].iter_rows(min_row=2, values_only=True):
        if row[0]:
            params.setdefault(row[0], []).append(param(row))
    # a tip in the reader's language: the spec's definition (FL01-FL23), the Screener sheet's meaning (FL24-FL39)
    tips = {}
    for r in wb['Indicator_SPECS_reviewed'].iter_rows(min_row=2, values_only=True):
        tips.setdefault(r[0], r[10])
    for r in wb['Indikator_baru_dari_Screener'].iter_rows(min_row=2, values_only=True):
        if r[0]:
            tips[r[0]] = r[4]
    indicators = []
    for r in wb['Ringkasan'].iter_rows(min_row=2, values_only=True):
        if not (r[0] and str(r[0]).startswith('FL')):
            continue
        fid, name, _, _, place, unit, freq = r[:7]
        head = name.split(' · ')[0]
        family = FAMILY_OF.get(head) or ('Net Flow' if name in NET_FLOW_NAMES else 'Other')
        ps = params[fid]
        for q in ps:
            drop = DROP_OPTIONS.get((fid, q['key']))
            if drop:
                q['options'] = [o for o in q['options'] if o[0] not in drop]
            q.update(PARAM_OVER.get((fid, q['key']), {}))
            if q['key'] == 'plot' and fid in PLOT_OPTIONS:
                q['options'] = [list(o) for o in PLOT_OPTIONS[fid]]
        ps = ps + [dict(q) for q in EXTRA_PARAMS.get(fid, [])]
        if fid in REF_LINE:
            ps = ps + ref_params(fid, ps)
        ind = {'id': fid, 'name': name, 'family': family, 'place': PLACE[place.split(' (')[0]],
               'unit': UNIT[unit], 'needs_frequency': freq == 'Ya', 'outputs': outputs(fid, ps),
               'tip': PLAIN[fid] if fid in PLAIN else tips[fid], 'params': ps}   # a new id needs one of them
        if fid in BAR_DEFAULT:
            ind['bar_ink'] = True        # UD186: drawn as bars in its line's colour (Bar Y of the user's table)
        only = [q['key'] for q in ps if q.get('line') and q.get('terminal_only')]
        only += [k for k in BAND_OUTPUTS if any(q['key'] == 'sd_len' for q in ps)]
        if only:
            ind['terminal_only_outputs'] = only
        indicators.append(ind)
    indicators += extra_indicators({i['id']: i for i in indicators})
    # by number (step 3 of 2026-11-23, the lab Flow dry run): a row the spreadsheet adds after FL48 (FL53) came before the
    # indicators this script adds (FL49-FL52); the order is the menu's and the registries' (no output changes today)
    indicators.sort(key=lambda i: int(i['id'][2:]))
    mark_typed(indicators)
    return {'schema_version': 1, 'generated_by': 'scripts/build_flow_registry.py',
            'source': {'file': str(SPEC.relative_to(ROOT)), 'sha256': hashlib.sha256(SPEC.read_bytes()).hexdigest()},
            'families': FAMILIES, 'indicators': indicators}


# check of steps 2-3 (2026-11-23, F9): a word the maps above do not know stopped the script with a bare KeyError ('FL54');
# each lookup of a spreadsheet word now names its map and the fix (a new Flow indicator, INDICATOR_BETA_TO_LIVE.md
# "A lab Flow indicator" step 1)
MAPS = {'LABELS': 'a parameter label (Parameter_Terminal column D): add it to LABELS with its key and English label',
        'OPTIONS': 'a choice or default (Parameter_Terminal columns F and G): add it to OPTIONS with its value and label',
        'UNIT': 'a unit (Ringkasan column F): add it to UNIT', 'PLACE': 'a place (Ringkasan column E): add it to PLACE',
        'tip': 'the indicator\'s tip: add the id to PLAIN (a plain Indonesian sentence) or a row to Indikator_baru_dari_Screener'}


class SpecWordError(SystemExit):
    pass


def MAPS_HINT(e):
    """The map a KeyError's word comes from, read from where it was raised."""
    import traceback
    line = traceback.extract_tb(e.__traceback__)[-1].line or ''
    for name in ('LABELS', 'OPTIONS', 'UNIT', 'PLACE', 'PLOT_OPTIONS'):
        if name + '[' in line:
            return MAPS.get(name, f'a key of {name}')
    if 'tips[' in line:
        return MAPS['tip']
    return f'a word the script does not know (line: {line.strip()})'


# EXEC-FL-UPDATE (the user 2026-12-15; UD267 = A, UD270): the broker lists that may give each broker its own investor type
# or name a group (shared/broker-entries.ts: "AK:F", "@inst:D"): the list of a Selected scope (FL46's numerator and
# denominator each), FL23's and FL52's lines, FL57's chosen brokers. FL34's and FL56's class lists stay codes.
TYPED_LISTS = {('FL23', 'brokers'), ('FL52', 'brokers'), ('FL57', 'list')}


def mark_typed(indicators):
    for ind in indicators:
        for q in ind['params']:
            if q.get('kind') != 'brokers':
                continue
            pre = q['key'][:-len('brokers')] if q['key'].endswith('brokers') else None
            scope = next((x for x in ind['params'] if pre is not None and x['key'] == pre + 'scope'), None)
            selected = scope is not None and any(o[0] == 'selected' for o in scope.get('options', []))
            if selected or (ind['id'], q['key']) in TYPED_LISTS:
                q['typed'] = True


def main(argv):
    try:
        doc = build()
    except KeyError as e:
        raise SpecWordError(f'build_flow_registry.py: {e.args[0]!r} is not known: it is {MAPS_HINT(e)}') from None
    text = json.dumps(doc, ensure_ascii=False, indent=1) + '\n'
    if '--check' in argv:
        if not OUT.exists() or OUT.read_text() != text:
            raise SystemExit(f'{OUT.relative_to(ROOT)} is stale: run python3 scripts/build_flow_registry.py')
        print('flow registry current')
        return
    OUT.write_text(text)
    print(f'wrote {OUT.relative_to(ROOT)}: {text.count(chr(34) + "id" + chr(34))} indicators')


if __name__ == '__main__':
    main(sys.argv[1:])
