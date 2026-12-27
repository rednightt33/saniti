#!/usr/bin/env python3
"""EXEC-TERMINAL-FLOW-IND: the Terminal's Flow indicator registry, generated from the agreed spreadsheet.

Reads verification/terminal_api/flow_indicators/FLOW_INDICATORS_SPEC.xlsx (sheets Ringkasan, Parameter_Terminal,
Indicator_SPECS_reviewed, Indikator_baru_dari_Screener; user decisions of 2026-10-30) and writes
apps/edge-bff/terminal/src/data/flowRegistry.json: per indicator its id, name, family (the menu subgroup), place, unit,
outputs, plain-language tip, and per parameter its key, the label the Terminal shows, the control, the options, the
default and the range, all taken from the spreadsheet. Nothing about an indicator is typed here except the mapping of
the spreadsheet's Indonesian labels to the Terminal's keys and English labels (the Terminal is in English), and the
indicators' texts (TEXTS: the definition is the registry's `tip`; the list line and the "Arti angka ini" templates go to
apps/edge-bff/terminal/src/data/flowTexts.json, the Terminal's alone; EXEC-TERMINAL-REFINE R7).

  python3 scripts/build_flow_registry.py           # writes the registry
  python3 scripts/build_flow_registry.py --check   # fails when the committed registry or texts file differs from them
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
# EXEC-TERMINAL-REFINE R7: the Terminal's own texts of each indicator (the list line and the "Arti angka ini" templates), a
# file of their own so that a change of them moves no Screener or Backtest version (flowRegistry.json is one of their
# sources; its `tip` is the definition they show)
OUT_TEXTS = ROOT / 'apps/edge-bff/terminal/src/data/flowTexts.json'

# the menu subgroups (user 2026-10-30: "3. OK"), in menu order; an indicator's family is the part of its name before
# " · ", the rest go to "Other"
FAMILIES = ['Share', 'Transaction Size', 'Transactions', 'Concentration', 'Top Brokers', 'Buy VWAP & Implied Cost',
            'Net Flow', 'Trade Flow', 'Ratio', 'Other']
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


# EXEC-TERMINAL-REFINE R7 (the user 2026-12-15: "Bisa nggak kamu refine definisi dari indikator tersebut agar user beginner
# friendly? ... hindari kata kelompok broker ... broker group ... market board ... investor type. Buat maksimal 3 kalimat";
# UD279 "Sudah OK pakai A"; UD281 "Setuju A hapus"; UD286: the writer's draft as it stands, reviewed by the user on the
# beta): every Flow indicator's texts, in plain Indonesian with the English terms of its dialog.
# - 'list': the line of the indicator list (Add indicator), one sentence of at most 95 characters, the definition's first;
# - 'tip': the definition (the settings dialog, the list's tooltip, the Screener's and the Backtest's description), at
#   most three sentences;
# - 'meaning': "Arti angka ini", the dialog's two sentences built from its choices and the latest value: one template per
#   broker scope (topn, selected, all) or per line or choice (change, nopos, line, ...); the slots in braces are filled by
#   apps/edge-bff/terminal/src/data/flowMeaning.ts (its SLOTS list says each one; tests/data/flow_meaning.test.ts fails on a
#   slot it does not know). At most two sentences each.
# check_texts() refuses a text that breaks these rules. Corrections after the formulas and the data were read (S2,
# 2026-12-15): FL27 the price volume is the Regular board's (verification/screener/AUDIT.md item 16, 21 of 21 samples);
# FL31 the insider rows are IDX insider reports and KSEI's 5% holders (UPDATE_TABLE.md part B); FL51 the box lists 3 loaders
# and 3 sellers by default (Show Both, Top 3: calc/flow.ts loadersTable); FL56 a Default switch, not a reset button, sets a
# list back to the classification (UD185).
TEXTS = {
    'FL01': {
        'list': 'Rata-rata lot per transaksi beli (atau jual) dari broker pilihan Anda.',
        'tip': ('Rata-rata lot per transaksi beli (atau jual) dari broker pilihan Anda. Angkanya adalah total lot dibagi '
                'jumlah transaksi, jadi makin besar angkanya, makin besar ukuran tiap order. Pilihan bawaan memakai 3 broker '
                'dengan net buy terbesar tiap hari; perhatikan naik-turunnya antar hari, bukan angkanya saja.'),
        'meaning': {
            'topn': ('{v} artinya setiap transaksi {noun} oleh {N} broker dengan {rank} terbesar {rank_when} ({codes}) rata-rata '
                     'berisi {v} {period}, di market board {board} ({investor}). Makin besar angkanya, makin besar order yang '
                     'mereka pasang per transaksi.'),
            'selected': ('{v} artinya setiap transaksi {noun} oleh {brokers} rata-rata berisi {v} {period}, di market board {board} '
                         '({investor}). Makin besar angkanya, makin besar order yang mereka pasang per transaksi.'),
        },
    },
    'FL02': {
        'list': 'Rata-rata nilai Rupiah per transaksi beli (atau jual) dari broker pilihan Anda.',
        'tip': ('Rata-rata nilai Rupiah per transaksi beli (atau jual) dari broker pilihan Anda. Angkanya adalah total nilai '
                'dibagi jumlah transaksi, jadi makin besar angkanya, makin besar uang di tiap order. Pilihan bawaan memakai 3 '
                'broker dengan net buy terbesar tiap hari; perhatikan naik-turunnya antar hari, bukan angkanya saja.'),
        'meaning': {
            'topn': ('{v} artinya setiap transaksi {noun} oleh {N} broker dengan {rank} terbesar {rank_when} ({codes}) rata-rata '
                     'bernilai {v} {period}, di market board {board} ({investor}). Makin besar angkanya, makin besar uang yang '
                     'mereka pakai per transaksi.'),
            'selected': ('{v} artinya setiap transaksi {noun} oleh {brokers} rata-rata bernilai {v} {period}, di market board {board} '
                         '({investor}). Makin besar angkanya, makin besar uang yang mereka pakai per transaksi.'),
        },
    },
    'FL03': {
        'list': 'Persentase lot beli (atau jual) yang berasal dari broker pilihan Anda.',
        'tip': ('Persentase lot beli (atau jual) yang berasal dari broker pilihan Anda. Pembandingnya adalah semua broker di '
                'market board dan investor type yang sama. Pilihan bawaan memakai 3 broker dengan net buy terbesar tiap hari, '
                'jadi angkanya cenderung tinggi; perhatikan naik-turunnya antar hari.'),
        'meaning': {
            'topn': ('{v} artinya {v} dari semua lot yang {side_pass} {period} di market board {board} ({investor}) {side_pass} '
                     'oleh {N} broker dengan {rank} terbesar {rank_when} ({codes}). Makin tinggi angkanya, makin besar porsi '
                     '{noun} yang terpusat di broker-broker teratas itu.'),
            'selected': ('{v} artinya {brokers} {side_act} {v} dari semua lot yang {side_pass} {period} di market board {board} '
                         '({investor}). Makin tinggi angkanya, makin besar porsi {noun} yang terpusat di broker pilihan Anda.'),
        },
    },
    'FL04': {
        'list': 'Persentase jumlah transaksi beli (atau jual) yang berasal dari broker pilihan Anda.',
        'tip': ('Persentase jumlah transaksi beli (atau jual) yang berasal dari broker pilihan Anda. Pembandingnya adalah '
                'semua transaksi di market board dan investor type yang sama. Pilihan bawaan memakai 3 broker dengan net buy '
                'terbesar tiap hari, jadi angkanya cenderung tinggi; perhatikan naik-turunnya antar hari.'),
        'meaning': {
            'topn': ('{v} artinya {v} dari semua transaksi {noun} {period} di market board {board} ({investor}) dilakukan oleh {N} '
                     'broker dengan {rank} terbesar {rank_when} ({codes}). Bila porsi transaksinya lebih kecil dari porsi lotnya '
                     '(Share · Volume), mereka bertransaksi dalam ukuran besar.'),
            'selected': ('{v} artinya {v} dari semua transaksi {noun} {period} di market board {board} ({investor}) dilakukan oleh '
                         '{brokers}. Bila porsi transaksinya lebih kecil dari porsi lotnya (Share · Volume), mereka bertransaksi dalam '
                         'ukuran besar.'),
        },
    },
    'FL05': {
        'list': 'Ukuran transaksi broker pilihan Anda dibanding rata-rata semua broker (1 = sama besar).',
        'tip': ('Ukuran transaksi broker pilihan Anda dibanding rata-rata semua broker (1 = sama besar). Angkanya adalah '
                'porsi lot dibagi porsi jumlah transaksi, di market board dan investor type yang sama. Di atas 1 berarti '
                'mereka bertransaksi lebih besar dari rata-rata pasar; pilihan bawaan memakai 3 broker dengan net buy '
                'terbesar tiap hari.'),
        'meaning': {
            'topn': ('{v} artinya setiap transaksi {noun} oleh {N} broker dengan {rank} terbesar {rank_when} ({codes}) rata-rata '
                     '{v_num} kali ukuran transaksi {noun} semua broker {period}, di market board {board} ({investor}). Di atas 1 '
                     'berarti mereka memasang order lebih besar dari rata-rata pasar, di bawah 1 lebih kecil.'),
            'selected': ('{v} artinya setiap transaksi {noun} oleh {brokers} rata-rata {v_num} kali ukuran transaksi {noun} semua '
                         'broker {period}, di market board {board} ({investor}). Di atas 1 berarti mereka memasang order lebih besar '
                         'dari rata-rata pasar, di bawah 1 lebih kecil.'),
        },
    },
    'FL06': {
        'list': 'Ukuran rata-rata transaksi beli dibanding transaksi jual dari broker pilihan Anda.',
        'tip': ('Ukuran rata-rata transaksi beli dibanding transaksi jual dari broker pilihan Anda. Ukuran diukur dalam lot '
                'per transaksi; di atas 1 berarti order beli mereka lebih besar dari order jualnya, di bawah 1 sebaliknya. '
                'Pilihan bawaan memakai 3 broker dengan net buy terbesar tiap hari, jadi angkanya condong ke sisi beli; '
                'bandingkan besar-kecilnya antar hari.'),
        'meaning': {
            'topn': ('{v} artinya transaksi beli {N} broker dengan {rank} terbesar {rank_when} ({codes}) rata-rata {v_num} kali '
                     'ukuran transaksi jual mereka {period}, di market board {board} ({investor}). Di atas 1 berarti mereka '
                     'membeli dengan order lebih besar daripada saat menjual, di bawah 1 sebaliknya.'),
            'selected': ('{v} artinya transaksi beli {brokers} rata-rata {v_num} kali ukuran transaksi jual mereka {period}, di market '
                         'board {board} ({investor}). Di atas 1 berarti mereka membeli dengan order lebih besar daripada saat '
                         'menjual, di bawah 1 sebaliknya.'),
        },
    },
    'FL07': {
        'list': 'Persentase seluruh lot saham ini yang dibeli oleh broker pilihan Anda.',
        'tip': ('Persentase seluruh lot saham ini yang dibeli oleh broker pilihan Anda. Bedanya dengan Share · Volume: '
                'pembandingnya semua lot di market board itu dari kedua investor type (bisa diubah di Denominator). Pilihan '
                'bawaan memakai 3 broker dengan net buy terbesar tiap hari, jadi angkanya cenderung tinggi; perhatikan '
                'naik-turunnya antar hari.'),
        'meaning': {
            'topn': ('{v} artinya {N} broker dengan {rank} terbesar {rank_when} ({codes}) membeli {v} dari semua lot yang '
                     'diperdagangkan {period} di market board {board} ({denom}). Pembelian mereka yang dihitung hanya transaksi '
                     '{investor}.'),
            'selected': ('{v} artinya {brokers} membeli {v} dari semua lot yang diperdagangkan {period} di market board {board} '
                         '({denom}). Pembelian mereka yang dihitung hanya transaksi {investor}.'),
        },
    },
    'FL08': {
        'list': 'Seberapa besar ukuran transaksi hari ini dibanding riwayat saham ini sendiri, skala 0-100.',
        'tip': ('Seberapa besar ukuran transaksi hari ini dibanding riwayat saham ini sendiri, skala 0-100. Ukurannya adalah '
                'lot per transaksi broker pilihan Anda, dibandingkan dengan hari-hari sebelumnya (bawaan 250 hari). Angka 90 '
                'berarti lebih besar dari 90% hari sebelumnya; pilihan bawaan memakai 3 broker dengan net buy terbesar tiap '
                'hari.'),
        'meaning': {
            'topn': ('{v} artinya ukuran transaksi {noun} {N} broker dengan {rank} terbesar {rank_when} ({codes}) {period} lebih '
                     'besar dari sekitar {v}% hari dalam {baseline} hari sebelumnya, di market board {board} ({investor}). Di atas '
                     '90 berarti transaksinya luar biasa besar untuk saham ini.'),
            'selected': ('{v} artinya ukuran transaksi {noun} {brokers} {period} lebih besar dari sekitar {v}% hari dalam {baseline} '
                         'hari sebelumnya, di market board {board} ({investor}). Di atas 90 berarti transaksinya luar biasa besar '
                         'untuk saham ini.'),
        },
    },
    'FL09': {
        'list': 'Tanda di candle saat broker pilihan Anda membeli dalam ukuran besar dan beli bersih.',
        'tip': ('Tanda di candle saat broker pilihan Anda membeli dalam ukuran besar dan beli bersih. Tanda muncul bila semua '
                'syarat terpenuhi bersamaan: ukuran transaksi beli lebih besar dari 90% hari sebelumnya, minimal 2 kali '
                'rata-rata pasar, porsi beli minimal 5% dan net buy di atas 0. Semua ambang bisa diubah; pilihan bawaan '
                'memakai 3 broker dengan net buy terbesar tiap hari.'),
        'meaning': {
            'topn': ('Tanda {period} artinya {N} broker dengan {rank} terbesar {rank_when} ({codes}) memenuhi semua syarat: ukuran '
                     'transaksi beli lebih besar dari {pct_min}% dari {baseline} hari sebelumnya, minimal {ratio_min} kali '
                     'rata-rata pasar, porsi beli minimal {part_min}% dan net buy di atas {flow_min}% nilai transaksi{imb_clause}. '
                     'Ini tanda kemungkinan pembelian besar yang terarah, bukan kepastian.'),
            'selected': ('Tanda {period} artinya {brokers} memenuhi semua syarat: ukuran transaksi beli lebih besar dari {pct_min}% '
                         'dari {baseline} hari sebelumnya, minimal {ratio_min} kali rata-rata pasar, porsi beli minimal {part_min}% '
                         'dan net buy di atas {flow_min}% nilai transaksi{imb_clause}. Ini tanda kemungkinan pembelian besar yang '
                         'terarah, bukan kepastian.'),
            'off': 'Tanpa tanda {period} artinya setidaknya satu syarat belum terpenuhi.',
        },
    },
    'FL10': {
        'list': 'Selisih jumlah transaksi beli dan jual broker pilihan Anda, dari -1 sampai 1.',
        'tip': ('Selisih jumlah transaksi beli dan jual broker pilihan Anda, dari -1 sampai 1. Angkanya adalah (transaksi '
                'beli − transaksi jual) ÷ total transaksi: 1 berarti hanya membeli, -1 hanya menjual, 0 seimbang. Yang '
                'dihitung jumlah transaksi, bukan lot; pilihan bawaan memakai 3 broker dengan net buy terbesar tiap hari, '
                'jadi angkanya condong positif.'),
        'meaning': {
            'topn': ('{v} artinya dari semua transaksi {N} broker dengan {rank} terbesar {rank_when} ({codes}) {period}, sekitar '
                     '{buy_share} adalah transaksi beli dan {sell_share} transaksi jual (market board {board}, {investor}). Di '
                     'atas 0 berarti mereka lebih sering membeli daripada menjual, di bawah 0 sebaliknya.'),
            'selected': ('{v} artinya dari semua transaksi {brokers} {period}, sekitar {buy_share} adalah transaksi beli dan '
                         '{sell_share} transaksi jual (market board {board}, {investor}). Di atas 0 berarti mereka lebih sering '
                         'membeli daripada menjual, di bawah 0 sebaliknya.'),
        },
    },
    'FL11': {
        'list': 'Net buy broker pilihan Anda sebagai persentase dari seluruh nilai transaksi saham ini.',
        'tip': ('Net buy broker pilihan Anda sebagai persentase dari seluruh nilai transaksi saham ini. Net buy adalah nilai '
                'beli dikurangi nilai jual: positif berarti mereka lebih banyak membeli, negatif lebih banyak menjual. '
                'Pilihan bawaan memakai 3 broker dengan net buy terbesar tiap hari sehingga angkanya selalu positif, jadi '
                'bandingkan besar-kecilnya antar hari; garis Change menunjukkan perubahannya.'),
        'meaning': {
            'topn': ('{v} artinya net buy {N} broker dengan {rank} terbesar {rank_when} ({codes}) {period} setara {v} dari seluruh '
                     'nilai transaksi di market board {board}. Yang dihitung hanya transaksi {investor} mereka; angka negatif '
                     'berarti mereka menjual bersih.'),
            'selected': ('{v} artinya net buy {brokers} {period} setara {v} dari seluruh nilai transaksi di market board {board} '
                         '({investor}). Angka negatif berarti mereka menjual bersih.'),
            'all': ('{v} artinya net buy semua broker untuk {investor} {period} setara {v} dari seluruh nilai transaksi di market '
                    'board {board}. Positif berarti investor type itu membeli bersih, negatif menjual bersih.'),
            'change': '{c} artinya angkanya {up_down} {c_abs} poin dibanding {lag} hari sebelumnya.',
        },
    },
    'FL12': {
        'list': 'Persentase hari dalam periode ketika broker pilihan Anda menjadi pembeli bersih.',
        'tip': ('Persentase hari dalam periode ketika broker pilihan Anda menjadi pembeli bersih. Contohnya, 80% dengan '
                'periode 5 hari berarti pada 4 dari 5 hari mereka membeli lebih banyak daripada menjual. Pilihan bawaan '
                'memakai 3 broker dengan net buy terbesar selama periode itu, jadi angkanya cenderung tinggi.'),
        'meaning': {
            'topn': ('{v} artinya {N} broker dengan {rank} terbesar selama {W} hari terakhir sampai {date} ({codes}) membeli '
                     'bersih pada {k} dari {W} hari itu, di market board {board} ({investor}). Makin tinggi angkanya, makin '
                     'konsisten mereka membeli setiap hari, bukan hanya sekali besar.'),
            'selected': ('{v} artinya {brokers} membeli bersih pada {k} dari {W} hari terakhir sampai {date}, di market board {board} '
                         '({investor}). Makin tinggi angkanya, makin konsisten mereka membeli setiap hari, bukan hanya sekali besar.'),
            'all': ('{v} artinya semua broker untuk {investor} membeli bersih pada {k} dari {W} hari terakhir sampai {date}, di '
                    'market board {board}. Makin tinggi angkanya, makin konsisten investor type itu membeli bersih.'),
        },
    },
    'FL13': {
        'list': 'Seberapa terpusat pembelian (atau penjualan) di sedikit broker, dari 0 sampai 1 (HHI).',
        'tip': ('Seberapa terpusat pembelian (atau penjualan) di sedikit broker, dari 0 sampai 1 (HHI). HHI dihitung dari '
                'porsi tiap broker yang dikuadratkan lalu dijumlah: mendekati 1 berarti hampir semuanya oleh satu broker, '
                'mendekati 0 berarti tersebar ke banyak broker. Sebagai patokan, 0.25 sama dengan 4 broker yang porsinya sama '
                'besar, dan 0.10 sama dengan 10 broker.'),
        'meaning': {
            'all': ('{v} artinya {noun} {period} di market board {board} ({investor}) sama terpusatnya dengan bila dibagi rata '
                    'oleh sekitar {eq_n} broker. Makin mendekati 1, makin besar {noun} dikuasai segelintir broker.'),
            'topn': ('{v} artinya {N} broker dengan {rank} terbesar {rank_when} ({codes}) menyumbang {v} ke HHI {noun} {period} '
                     '(porsi tiap broker dalam {unit_word} dikuadratkan lalu dijumlah), di market board {board} ({investor}). '
                     'Makin mendekati 1, makin besar {noun} yang terpusat di broker-broker itu.'),
            'selected': ('{v} artinya {brokers} menyumbang {v} ke HHI {noun} {period} (porsi tiap broker dalam {unit_word} '
                         'dikuadratkan lalu dijumlah), di market board {board} ({investor}). Makin mendekati 1, makin besar {noun} '
                         'yang terpusat di broker pilihan Anda.'),
        },
    },
    'FL14': {
        'list': 'Keterpusatan pembelian dikurangi keterpusatan penjualan (HHI beli − HHI jual).',
        'tip': ('Keterpusatan pembelian dikurangi keterpusatan penjualan (HHI beli − HHI jual). Positif berarti pembelian '
                'lebih terpusat di sedikit broker daripada penjualan, bisa jadi tanda pembeli besar sedang aktif; negatif '
                'berarti penjualan yang lebih terpusat. HHI mengukur keterpusatan dari 0 sampai 1: porsi tiap broker '
                'dikuadratkan lalu dijumlah.'),
        'meaning': {
            'all': ('{v} artinya {period}, pembelian di market board {board} ({investor}) {dir} daripada penjualan, dengan '
                    'selisih HHI {v_abs}. Makin jauh dari 0, makin besar beda keterpusatan kedua sisi.'),
            'topn': ('{v} artinya {period}, porsi {N} pembeli dengan {rank_buy} terbesar ({codes_buy}) di sisi beli {dir} daripada '
                     'porsi {N} penjual dengan {rank_sell} terbesar ({codes_sell}) di sisi jual, di market board {board} '
                     '({investor}). Positif berarti pembeli teratas lebih menguasai pembelian daripada penjual teratas menguasai '
                     'penjualan.'),
            'selected': ('{v} artinya {period}, porsi {brokers} di sisi beli {dir} daripada porsi mereka di sisi jual, di market board '
                         '{board} ({investor}). Positif berarti mereka lebih menguasai pembelian daripada penjualan.'),
        },
    },
    'FL15': {
        'list': 'Persentase pembelian yang dikuasai N broker dengan pembelian (gross buy) terbesar.',
        'tip': ('Persentase pembelian yang dikuasai N broker dengan pembelian (gross buy) terbesar. Pembelian dihitung kotor, '
                'tanpa dikurangi penjualan broker yang sama, dalam lot atau Rupiah. Opsi Minus the even share mengurangi '
                'porsi wajar bila semua broker pembeli membeli sama banyak, sehingga angkanya menunjukkan kelebihan porsi '
                'dalam poin.'),
        'meaning': {
            'all': ('{v} artinya {N} broker dengan gross buy terbesar ({codes}) membeli {v} dari semua pembelian {period} '
                    '(dihitung dalam {unit_word}), di market board {board} ({investor}). Makin tinggi angkanya, makin terpusat '
                    'pembelian di segelintir broker.'),
            'all_even': ('{v} artinya porsi {N} broker dengan gross buy terbesar ({codes}) {period} adalah {v_abs} poin {above_below} '
                         'porsi wajarnya bila {k} broker pembeli membeli sama banyak (market board {board}, {investor}). Positif '
                         'berarti pembelian lebih terpusat daripada pembagian rata.'),
        },
    },
    'FL16': {
        'list': 'Persentase net buy yang berasal dari N broker dengan net buy terbesar.',
        'tip': ('Persentase net buy yang berasal dari N broker dengan net buy terbesar. Pembandingnya adalah jumlah net buy '
                'semua broker yang membeli bersih; broker yang menjual bersih tidak dihitung. Opsi Minus the even share '
                'mengurangi porsi wajar bila semua pembeli bersih membeli sama banyak, sehingga angkanya menunjukkan '
                'kelebihan porsi dalam poin.'),
        'meaning': {
            'all': ('{v} artinya {N} broker dengan net buy terbesar ({codes}) menyumbang {v} dari total net buy semua pembeli '
                    'bersih {period}, di market board {board} ({investor}, dihitung dalam {unit_word}). Makin tinggi angkanya, '
                    'makin terpusat beli bersih di segelintir broker.'),
            'all_even': ('{v} artinya porsi {N} broker dengan net buy terbesar ({codes}) {period} adalah {v_abs} poin {above_below} '
                         'porsi wajarnya bila {k} pembeli bersih membeli sama banyak (market board {board}, {investor}). Positif '
                         'berarti beli bersih lebih terpusat daripada pembagian rata.'),
        },
    },
    'FL17': {
        'list': 'Harga rata-rata pembelian broker pilihan Anda selama beberapa hari terakhir (VWAP).',
        'tip': ('Harga rata-rata pembelian broker pilihan Anda selama beberapa hari terakhir (VWAP). VWAP adalah harga '
                'rata-rata yang dibayar, ditimbang dengan jumlah lot yang dibeli di tiap harga. Bila harga sekarang di atas '
                'garis ini, pembelian mereka dalam periode itu rata-rata sedang untung; pilihan bawaan memakai 3 broker '
                'dengan net buy terbesar selama periode itu (bawaan 20 hari).'),
        'meaning': {
            'topn': ('{v} artinya {N} broker dengan {rank} terbesar selama {W} hari terakhir sampai {date} ({codes}) membeli '
                     'rata-rata di harga {v} per saham, di market board {board} ({investor}). Bila harga sekarang di atas angka '
                     'ini, pembelian mereka dalam periode itu rata-rata sedang untung.'),
            'selected': ('{v} artinya {brokers} membeli rata-rata di harga {v} per saham selama {W} hari terakhir sampai {date}, di '
                         'market board {board} ({investor}). Bila harga sekarang di atas angka ini, pembelian mereka dalam periode itu '
                         'rata-rata sedang untung.'),
        },
    },
    'FL18': {
        'list': 'Harga rata-rata pembelian broker pilihan Anda sejak tanggal awal yang dipilih (VWAP).',
        'tip': ('Harga rata-rata pembelian broker pilihan Anda sejak tanggal awal yang dipilih (VWAP). Dengan Top N, broker '
                'diurutkan sekali untuk seluruh periode dari tanggal awal sampai hari terakhir, lalu dipakai tetap. Karena '
                'urutan itu memakai data sampai hari terakhir, nilai di hari-hari awal ikut dipengaruhi data sesudahnya.'),
        'meaning': {
            'topn': ('{v} artinya {N} broker dengan {rank} terbesar dari {anchor} sampai {last_date} ({codes}) membeli rata-rata '
                     'di harga {v} per saham dari {anchor} sampai {date}, di market board {board} ({investor}). Bila harga '
                     'sekarang di atas angka ini, pembelian mereka sejak {anchor} rata-rata sedang untung.'),
            'selected': ('{v} artinya {brokers} membeli rata-rata di harga {v} per saham dari {anchor} sampai {date}, di market board '
                         '{board} ({investor}). Bila harga sekarang di atas angka ini, pembelian mereka sejak {anchor} rata-rata '
                         'sedang untung.'),
        },
    },
    'FL19': {
        'list': 'Perkiraan harga modal rata-rata dari posisi yang masih dipegang broker pilihan Anda.',
        'tip': ('Perkiraan harga modal rata-rata dari posisi yang masih dipegang broker pilihan Anda. Dihitung sejak tanggal '
                'awal dengan posisi awal dianggap 0: beli bersih menambah posisi di harga beli hari itu, jual bersih '
                'mengurangi posisi tanpa mengubah harga modal rata-ratanya. Garis terputus saat posisi bersih mereka 0 atau '
                'negatif; ini perkiraan, bukan kepemilikan sebenarnya.'),
        'meaning': {
            'topn': ('{v} artinya {N} broker dengan {rank} terbesar dari {anchor} sampai {last_date} ({codes}) diperkirakan masih '
                     'memegang posisi bersih dengan harga modal rata-rata {v} per saham pada {date}, di market board {board} '
                     '({investor}). Bila harga sekarang di atas angka ini, posisi itu diperkirakan sedang untung.'),
            'selected': ('{v} artinya {brokers} diperkirakan masih memegang posisi bersih dengan harga modal rata-rata {v} per saham '
                         'pada {date}, dihitung sejak {anchor}, di market board {board} ({investor}). Bila harga sekarang di atas '
                         'angka ini, posisi itu diperkirakan sedang untung.'),
            'nopos': ('Tanpa nilai pada {date} artinya posisi bersih mereka sejak {anchor} sedang 0 atau negatif, jadi tidak ada '
                      'harga modal.'),
        },
    },
    'FL20': {
        'list': 'Jarak harga penutupan dari perkiraan harga modal broker pilihan Anda, dalam persen.',
        'tip': ('Jarak harga penutupan dari perkiraan harga modal broker pilihan Anda, dalam persen. Harga modal diambil dari '
                'Implied Cost · Anchored: harga rata-rata posisi yang masih mereka pegang sejak tanggal awal. Positif '
                'berarti posisi itu diperkirakan untung, negatif rugi; kosong saat posisi bersih mereka 0 atau negatif.'),
        'meaning': {
            'topn': ('{v} artinya harga penutupan {date} berada {v_abs} {above_below} perkiraan harga modal {N} broker dengan '
                     '{rank} terbesar sejak {anchor} ({codes}), di market board {board} ({investor}). Positif berarti posisi '
                     'mereka diperkirakan sedang untung, negatif sedang rugi.'),
            'selected': ('{v} artinya harga penutupan {date} berada {v_abs} {above_below} perkiraan harga modal {brokers} sejak '
                         '{anchor}, di market board {board} ({investor}). Positif berarti posisi mereka diperkirakan sedang untung, '
                         'negatif sedang rugi.'),
        },
    },
    'FL21': {
        'list': 'Seberapa tinggi net buy broker pilihan Anda dibanding riwayat saham ini sendiri (0-100).',
        'tip': ('Seberapa tinggi net buy broker pilihan Anda dibanding riwayat saham ini sendiri (0-100). Yang dibandingkan '
                'adalah net buy (atau gross buy atau gross sell, di Measure) sebagai persen dari nilai transaksi, terhadap '
                '250 hari sebelumnya. Angka 95 berarti lebih tinggi dari 95% hari sebelumnya; pilihan bawaan memakai 3 broker '
                'dengan net buy terbesar tiap hari.'),
        'meaning': {
            'topn': ('{v} artinya {measure} {N} broker dengan {rank} terbesar {rank_when} ({codes}) {period}, dibanding nilai '
                     'transaksi, lebih tinggi dari sekitar {v}% hari dalam {baseline} hari sebelumnya (market board {board}, '
                     '{investor}). Di atas 90 berarti angkanya luar biasa tinggi untuk saham ini, di bawah 10 luar biasa rendah.'),
            'selected': ('{v} artinya {measure} {brokers} {period}, dibanding nilai transaksi, lebih tinggi dari sekitar {v}% hari '
                         'dalam {baseline} hari sebelumnya (market board {board}, {investor}). Di atas 90 berarti angkanya luar biasa '
                         'tinggi untuk saham ini, di bawah 10 luar biasa rendah.'),
            'all': ('{v} artinya {measure} semua broker untuk {investor} {period}, dibanding nilai transaksi, lebih tinggi dari '
                    'sekitar {v}% hari dalam {baseline} hari sebelumnya (market board {board}). Di atas 90 berarti angkanya luar '
                    'biasa tinggi untuk saham ini, di bawah 10 luar biasa rendah.'),
        },
    },
    'FL22': {
        'list': 'Persentase broker aktif yang menjadi pembeli bersih.',
        'tip': ('Persentase broker aktif yang menjadi pembeli bersih. Broker aktif adalah broker yang membeli atau menjual '
                'dalam periode itu; pembeli bersih membeli lebih banyak daripada menjual. Di atas 50% berarti lebih banyak '
                'broker yang membeli bersih daripada yang menjual bersih; pilihan Number of brokers menampilkan jumlahnya.'),
        'meaning': {
            'all': ('{v} artinya {v} dari semua broker yang aktif {period} di market board {board} ({investor}) adalah pembeli '
                    'bersih. Di atas 50% berarti jumlah pembeli bersih lebih banyak daripada penjual bersih.'),
            'all_count': ('{v} artinya ada {v} yang membeli bersih {period} di market board {board} ({investor}). Makin banyak broker '
                          'yang membeli bersih, makin luas minat beli di saham ini.'),
        },
    },
    'FL23': {
        'list': 'Perkiraan posisi bersih (lot atau Rupiah) tiap broker sejak candle pertama yang terlihat.',
        'tip': ('Perkiraan posisi bersih (lot atau Rupiah) tiap broker sejak candle pertama yang terlihat. Posisi bersih '
                'adalah total beli dikurangi total jual sejak awal periode; ini perkiraan dari data broker, bukan kepemilikan '
                'sebenarnya. Broker bawaan dipilih otomatis dari 20 broker teraktif: 3 pembeli bersih yang pembeliannya '
                'paling searah dengan harga dan 2 penjual bersih terbesar, sampai 7 garis.'),
        'meaning': {
            'line': ('{v} artinya dari {start} sampai {date}, {broker} {net_act} {v_abs} di market board {board} ({investor}). '
                     'Garis yang naik berarti broker itu sedang menambah posisi, garis turun berarti mengurangi.'),
            'daily': '{v} artinya pada {date}, {broker} {net_act} {v_abs} di market board {board} ({investor}).',
            'total': ('{v} artinya dari {start} sampai {date}, semua broker di daftar ini bersama-sama {net_act} {v_abs} di market '
                      'board {board} ({investor}).'),
        },
    },
    'FL24': {
        'list': 'Kekuatan N pembeli bersih terbesar dibanding N penjual bersih terbesar, dalam persen.',
        'tip': ('Kekuatan N pembeli bersih terbesar dibanding N penjual bersih terbesar, dalam persen. Angkanya adalah (net '
                'buy N pembeli terbesar − net sell N penjual terbesar) ÷ nilai beli semua broker di market board dan investor '
                'type yang dipilih. Positif berarti pembeli besar lebih kuat, negatif penjual besar lebih kuat; garis bantu '
                'bawaan ada di ±6% dan ±10%.'),
        'meaning': {
            'all': ('{v} artinya {period}, net buy {N} pembeli terbesar ({codes_buy}) {more_less} net sell {N} penjual terbesar '
                    '({codes_sell}) dengan selisih setara {v_abs} dari nilai beli di market board {board} ({investor}). Positif '
                    'berarti pembeli besar lebih kuat, negatif penjual besar lebih kuat.'),
        },
    },
    'FL25': {
        'list': 'Selisih Rupiah antara net buy N pembeli terbesar dan net sell N penjual terbesar.',
        'tip': ('Selisih Rupiah antara net buy N pembeli terbesar dan net sell N penjual terbesar. Sama dengan Top Brokers · '
                '%, tetapi dalam Rupiah dan tidak dibagi nilai transaksi. Positif berarti pembeli besar lebih kuat, negatif '
                'penjual besar lebih kuat.'),
        'meaning': {
            'all': ('{v} artinya {period}, net buy {N} pembeli terbesar ({codes_buy}) {more_less} net sell {N} penjual terbesar '
                    '({codes_sell}) sebesar {v_abs}, di market board {board} ({investor}). Positif berarti pembeli besar lebih '
                    'kuat, negatif penjual besar lebih kuat.'),
        },
    },
    'FL26': {
        'list': 'Berapa hari berturut-turut broker pilihan Anda membeli bersih atau menjual bersih.',
        'tip': ('Berapa hari berturut-turut broker pilihan Anda membeli bersih atau menjual bersih. Angka positif menghitung '
                'hari beli bersih berturut-turut, angka negatif hari jual bersih berturut-turut; hitungan berhenti di batas '
                'hari yang dipilih (bawaan 60). Pilihan bawaan memakai semua broker dengan investor type Foreign, jadi '
                'angkanya adalah rentetan beli atau jual bersih investor asing.'),
        'meaning': {
            'all': ('{v} artinya sampai {date}, semua broker untuk {investor} sudah {v_abs} berturut-turut {net_act} di market '
                    'board {board}. Angka 0 berarti hari itu tidak ada beli atau jual bersih.'),
            'topn': ('{v} artinya sampai {date}, {N} broker dengan {rank} terbesar dalam {W} hari terakhir ({codes}) sudah {v_abs} '
                     'berturut-turut {net_act} di market board {board} ({investor}). Angka 0 berarti hari itu mereka tidak '
                     'membeli atau menjual bersih.'),
            'selected': ('{v} artinya sampai {date}, {brokers} sudah {v_abs} berturut-turut {net_act} di market board {board} '
                         '({investor}). Angka 0 berarti hari itu mereka tidak membeli atau menjual bersih.'),
        },
    },
    'FL27': {
        'list': 'Tanda saat volume naik tetapi harga hampir tidak bergerak.',
        'tip': ('Tanda saat volume naik tetapi harga hampir tidak bergerak. Tanda muncul bila rata-rata volume (market board '
                'Regular) 5 hari terakhir minimal 1.5 kali rata-rata 20 hari sebelumnya, sementara harga bergerak paling '
                'banyak 3%; tanda ini tidak membaca broker, jadi bisa berarti akumulasi atau distribusi. Dua tanda tambahan '
                '(nyalakan di tab Style) muncul saat N pembeli terbesar jauh lebih besar dari N penjual terbesar, dihitung '
                'dari net atau gross.'),
        'meaning': {
            'on': ('Tanda pada {date} artinya rata-rata volume market board Regular {recent} hari terakhir minimal {volx} kali '
                   'rata-rata {baseline} hari sebelumnya, sementara harga hanya bergerak paling banyak {move}% dalam {recent} '
                   'hari itu. Cek data broker untuk memastikan apakah ini akumulasi atau distribusi.'),
            'net': ('Tanda Net trigger pada {date} artinya net buy {n_net} pembeli terbesar hari itu minimal {x_net} kali net '
                    'sell {n_net} penjual terbesar (semua market board dan investor type).'),
            'gross': ('Tanda Gross trigger pada {date} artinya total pembelian {n_gross} pembeli terbesar hari itu minimal '
                      '{x_gross} kali total penjualan {n_gross} penjual terbesar (semua market board dan investor type).'),
            'off': 'Tanpa tanda pada {date} artinya syarat volume atau syarat harga belum terpenuhi.',
        },
    },
    'FL28': {
        'list': 'Rata-rata nilai Rupiah yang diperdagangkan per hari (harga penutupan × volume).',
        'tip': ('Rata-rata nilai Rupiah yang diperdagangkan per hari (harga penutupan × volume). Angka ini menunjukkan '
                'seberapa likuid saham ini: makin besar, makin mudah membeli atau menjual dalam jumlah besar tanpa banyak '
                'menggeser harga. Bawaannya rata-rata 20 hari, dihitung dari market board Regular.'),
        'meaning': {
            'all': ('{v} artinya selama {W} hari terakhir sampai {date}, rata-rata nilai transaksi saham ini adalah {v} per hari. '
                    'Makin besar angkanya, makin mudah saham ini diperjualbelikan dalam jumlah besar.'),
        },
    },
    'FL29': {
        'list': 'Persentase hari dalam periode ketika pembeli besar lebih kuat dari penjual besar.',
        'tip': ('Persentase hari dalam periode ketika pembeli besar lebih kuat dari penjual besar. Satu hari dihitung bila '
                'net buy N pembeli terbesar hari itu melebihi net sell N penjual terbesar, dengan selisih di atas ambang '
                '(bawaan 0% dari nilai beli). Garis Balance % menunjukkan besar selisih itu selama periode, sebagai persen '
                'dari nilai beli di market board dan investor type yang dipilih.'),
        'meaning': {
            'value': ('{v} artinya pada {k} dari {W} hari terakhir sampai {date}, net buy {N} pembeli terbesar hari itu melebihi '
                      'net sell {N} penjual terbesar dengan selisih di atas {threshold}% dari nilai beli (market board {board}, '
                      '{investor}). Makin tinggi angkanya, makin sering pembeli besar menguasai hari perdagangan.'),
            'balance': ('{b} artinya selama {W} hari terakhir sampai {date}, selisih net buy pembeli terbesar dan net sell penjual '
                        'terbesar tiap hari, bila dijumlahkan, setara {b} dari nilai beli. Positif berarti secara keseluruhan pembeli '
                        'besar lebih kuat dalam periode itu.'),
        },
    },
    'FL30': {
        'list': 'Persentase nilai transaksi yang terjadi di market board Nego dan Cash, bukan Regular.',
        'tip': ('Persentase nilai transaksi yang terjadi di market board Nego dan Cash, bukan Regular. Transaksi di market '
                'board Nego adalah kesepakatan langsung antar pihak dan sering dalam jumlah besar. Angka tinggi berarti '
                'banyak perpindahan saham terjadi lewat kesepakatan langsung, bukan lewat antrean harga biasa.'),
        'meaning': {
            'all': ('{v} artinya {period}, {v} dari seluruh nilai transaksi {investor} terjadi di market board Nego dan Cash. '
                    'Sisanya terjadi di market board Regular.'),
        },
    },
    'FL31': {
        'list': 'Nilai pembelian dikurangi penjualan oleh orang dalam (insider) selama periode.',
        'tip': ('Nilai pembelian dikurangi penjualan oleh orang dalam (insider) selama periode. Orang dalam adalah pihak yang '
                'wajib melaporkan transaksi sahamnya, seperti direksi, komisaris atau pemegang saham 5% ke atas; hanya aksi '
                'BUY dan SELL yang dihitung. Banyak transaksi memakai harga perkiraan Stockbit, jadi nilainya perkiraan.'),
        'meaning': {
            'all': ('{v} artinya {period}, orang dalam {net_act} saham ini senilai sekitar {v_abs}. Angka 0 biasanya berarti '
                    'tidak ada laporan beli atau jual orang dalam dalam periode itu.'),
        },
    },
    'FL32': {
        'list': 'Aktivitas hari ini dibanding rata-rata hari-hari sebelumnya (1 = biasa saja).',
        'tip': ('Aktivitas hari ini dibanding rata-rata hari-hari sebelumnya (1 = biasa saja). Aktivitas bisa diukur dari '
                'jumlah transaksi, nilai Rupiah atau lot, untuk sisi beli, jual atau keduanya; garis bantu bawaan 2.5 '
                'menandai lonjakan. Dengan kedua investor type, sisi beli dan jual adalah transaksi yang sama, jadi pilih '
                'Foreign atau Domestic saja untuk membandingkan kedua sisi.'),
        'meaning': {
            'all': ('{v} artinya {measure_side} pada {date} di market board {board} ({investor}) adalah {v_num} kali rata-rata '
                    '{baseline} hari sebelumnya. Di atas 2.5 berarti aktivitas melonjak jauh di atas biasanya.'),
        },
    },
    'FL33': {
        'list': 'Perubahan nilai Rupiah per transaksi beberapa hari terakhir dibanding periode sebelumnya.',
        'tip': ('Perubahan nilai Rupiah per transaksi beberapa hari terakhir dibanding periode sebelumnya. Bawaannya '
                'membandingkan 5 hari terakhir dengan 20 hari sebelumnya, untuk semua broker. Positif berarti order yang '
                'masuk makin besar, negatif makin kecil.'),
        'meaning': {
            'all': ('{v} artinya nilai rata-rata per transaksi {noun} dalam {recent} hari terakhir sampai {date} {up_down} '
                    '{v_abs} dibanding {baseline} hari sebelumnya, di market board {board} ({investor}). Positif berarti order '
                    '{noun} makin besar.'),
            'topn': ('{v} artinya nilai rata-rata per transaksi {noun} oleh {N} broker dengan {rank} terbesar tiap hari, dalam '
                     '{recent} hari terakhir sampai {date}, {up_down} {v_abs} dibanding {baseline} hari sebelumnya (market board '
                     '{board}, {investor}). Positif berarti order mereka makin besar.'),
            'selected': ('{v} artinya nilai rata-rata per transaksi {noun} oleh {brokers} dalam {recent} hari terakhir sampai {date} '
                         '{up_down} {v_abs} dibanding {baseline} hari sebelumnya, di market board {board} ({investor}). Positif '
                         'berarti order mereka makin besar.'),
        },
    },
    'FL34': {
        'list': 'Siapa yang lebih dominan membeli bersih: broker institusi atau broker ritel.',
        'tip': ('Siapa yang lebih dominan membeli bersih: broker institusi atau broker ritel. Angkanya adalah (net buy broker '
                'institusi − net buy broker ritel) ÷ nilai transaksi, dalam persen; positif berarti institusi lebih dominan, '
                'negatif ritel. Daftar institusi dan ritel memakai klasifikasi broker terkini untuk semua tanggal dan bisa '
                'diubah.'),
        'meaning': {
            'all': ('{v} artinya {period}, net buy broker institusi dikurangi net buy broker ritel setara {v} dari nilai '
                    'transaksi di market board {board} ({investor}). Positif berarti institusi lebih dominan membeli bersih, '
                    'negatif ritel yang lebih dominan.'),
            'change': '{c} artinya angkanya {up_down} {c_abs} poin dibanding {lag} hari sebelumnya.',
            'band': ('Batang pekat berarti nilainya di luar rentang biasa (rata-rata ± 1 simpangan baku dari {sd_len} hari '
                     'sebelumnya), batang pudar berarti masih dalam rentang itu.'),
        },
    },
    'FL35': {
        'list': 'Apakah pembeli bersih terbesar membeli terus setiap hari, atau hanya sekali besar.',
        'tip': ('Apakah pembeli bersih terbesar membeli terus setiap hari, atau hanya sekali besar. Angkanya adalah '
                'persentase hari dalam periode ketika broker dengan net buy terbesar periode itu juga membeli bersih. Angka '
                'tinggi berarti pembeliannya dicicil hampir setiap hari; angka rendah berarti dibeli dalam satu atau dua hari '
                'besar.'),
        'meaning': {
            'all': ('{v} artinya {top_broker}, broker dengan net buy terbesar selama {W} hari terakhir sampai {date}, membeli '
                    'bersih pada {k} dari {W} hari itu (market board {board}, {investor}). Makin tinggi angkanya, makin rutin '
                    'pembeliannya.'),
        },
    },
    'FL36': {
        'list': 'Seberapa besar broker pilihan Anda ikut dalam semua transaksi, dari sisi beli dan jual.',
        'tip': ('Seberapa besar broker pilihan Anda ikut dalam semua transaksi, dari sisi beli dan jual. Angkanya adalah '
                '(nilai beli + nilai jual mereka) ÷ (2 × seluruh nilai transaksi), jadi 50% berarti mereka ada di separuh '
                'dari semua sisi transaksi. Pilihan bawaan memakai 3 broker dengan net buy terbesar selama 20 hari, dan hanya '
                'transaksi investor type Foreign.'),
        'meaning': {
            'topn': ('{v} artinya {N} broker dengan {rank} terbesar {rank_when} ({codes}), lewat transaksi {investor}, ada di {v} '
                     'dari semua sisi beli dan jual {period} di market board {board}. Makin tinggi angkanya, makin besar peran '
                     'mereka dalam perdagangan saham ini.'),
            'selected': ('{v} artinya {brokers} ada di {v} dari semua sisi beli dan jual {period} di market board {board} '
                         '({investor}). Makin tinggi angkanya, makin besar peran mereka dalam perdagangan saham ini.'),
            'all': ('{v} artinya transaksi {investor} ada di {v} dari semua sisi beli dan jual {period} di market board {board}. '
                    'Makin tinggi angkanya, makin besar peran investor type itu dalam perdagangan saham ini.'),
        },
    },
    'FL37': {
        'list': 'Seberapa luar biasa net buy saat ini dibanding kebiasaan saham ini sendiri (0-100).',
        'tip': ('Seberapa luar biasa net buy saat ini dibanding kebiasaan saham ini sendiri (0-100). Net buy Rupiah selama '
                'periode (bawaan 20 hari) dibandingkan dengan nilai yang sama di 250 hari sebelumnya; 90 berarti lebih tinggi '
                'dari 90% riwayatnya. Pilihan Z-score menunjukkan seberapa jauh dari rata-ratanya, diukur dengan besar '
                'naik-turun yang biasa (simpangan baku); di atas 2 tergolong sangat tinggi.'),
        'meaning': {
            'topn': ('{v} artinya net buy {N} broker dengan {rank} terbesar selama {W} hari terakhir sampai {date} ({codes}) lebih '
                     'tinggi dari sekitar {v}% nilai yang sama dalam {baseline} hari sebelumnya (market board {board}, '
                     '{investor}). Di atas 90 berarti luar biasa tinggi untuk saham ini, di bawah 10 luar biasa rendah.'),
            'selected': ('{v} artinya net buy {brokers} selama {W} hari terakhir sampai {date} lebih tinggi dari sekitar {v}% nilai '
                         'yang sama dalam {baseline} hari sebelumnya (market board {board}, {investor}). Di atas 90 berarti luar biasa '
                         'tinggi untuk saham ini, di bawah 10 luar biasa rendah.'),
            'all': ('{v} artinya net buy semua broker untuk {investor} selama {W} hari terakhir sampai {date} lebih tinggi dari '
                    'sekitar {v}% nilai yang sama dalam {baseline} hari sebelumnya (market board {board}). Di atas 90 berarti '
                    'pembelian bersih investor type itu luar biasa besar, di bawah 10 penjualan bersihnya luar biasa besar.'),
            'topn_z': ('{v} artinya net buy {N} broker dengan {rank} terbesar selama {W} hari terakhir sampai {date} ({codes}) '
                       'berada {v_abs} simpangan baku {above_below} rata-ratanya dalam {baseline} hari sebelumnya. Di atas 2 atau di '
                       'bawah -2 tergolong luar biasa.'),
            'selected_z': ('{v} artinya net buy {brokers} selama {W} hari terakhir sampai {date} berada {v_abs} simpangan baku '
                           '{above_below} rata-ratanya dalam {baseline} hari sebelumnya. Di atas 2 atau di bawah -2 tergolong luar '
                           'biasa.'),
            'all_z': ('{v} artinya net buy semua broker untuk {investor} selama {W} hari terakhir sampai {date} berada {v_abs} '
                      'simpangan baku {above_below} rata-ratanya dalam {baseline} hari sebelumnya. Di atas 2 atau di bawah -2 '
                      'tergolong luar biasa.'),
        },
    },
    'FL38': {
        'list': 'Seberapa terpusat net buy di sedikit broker, dari 0 sampai 1 (HHI).',
        'tip': ('Seberapa terpusat net buy di sedikit broker, dari 0 sampai 1 (HHI). Hanya broker yang membeli bersih yang '
                'dihitung: porsi net buy tiap broker dikuadratkan lalu dijumlah. Mendekati 1 berarti beli bersih dikuasai '
                'satu broker; sebagai patokan, 0.25 sama dengan 4 broker yang porsinya sama besar.'),
        'meaning': {
            'all': ('{v} artinya net buy {period} di market board {board} ({investor}) sama terpusatnya dengan bila dibagi rata '
                    'oleh sekitar {eq_n} pembeli bersih. Makin mendekati 1, makin besar beli bersih dikuasai segelintir broker.'),
            'topn': ('{v} artinya {N} broker dengan {rank} terbesar {rank_when} ({codes}) menyumbang {v} ke HHI net buy {period} '
                     '(porsi net buy tiap broker dikuadratkan lalu dijumlah), di market board {board} ({investor}). Makin '
                     'mendekati 1, makin besar beli bersih yang terpusat di broker-broker itu.'),
            'selected': ('{v} artinya {brokers} menyumbang {v} ke HHI net buy {period} (porsi net buy tiap broker dikuadratkan lalu '
                         'dijumlah), di market board {board} ({investor}). Makin mendekati 1, makin besar beli bersih yang terpusat di '
                         'broker pilihan Anda.'),
        },
    },
    'FL39': {
        'list': 'Jarak harga penutupan dari harga rata-rata beli broker pilihan Anda, dalam persen.',
        'tip': ('Jarak harga penutupan dari harga rata-rata beli broker pilihan Anda, dalam persen. Harga rata-rata beli '
                'diambil dari Buy VWAP · Rolling: harga rata-rata pembelian mereka selama periode (bawaan 20 hari). Positif '
                'berarti harga sekarang di atas harga beli mereka (pembelian itu rata-rata untung), negatif di bawahnya; '
                'pilihan bawaan memakai 3 broker dengan net buy terbesar.'),
        'meaning': {
            'topn': ('{v} artinya harga penutupan {date} berada {v_abs} {above_below} harga rata-rata beli {N} broker dengan '
                     '{rank} terbesar selama {W} hari terakhir ({codes}), di market board {board} ({investor}). Positif berarti '
                     'pembelian mereka dalam periode itu rata-rata sedang untung, negatif sedang rugi.'),
            'selected': ('{v} artinya harga penutupan {date} berada {v_abs} {above_below} harga rata-rata beli {brokers} selama {W} '
                         'hari terakhir, di market board {board} ({investor}). Positif berarti pembelian mereka dalam periode itu '
                         'rata-rata sedang untung, negatif sedang rugi.'),
        },
    },
    'FL40': {
        'list': 'Lonjakan sisi beli dibagi lonjakan sisi jual hari ini (1 = seimbang).',
        'tip': ('Lonjakan sisi beli dibagi lonjakan sisi jual hari ini (1 = seimbang). Lonjakan adalah aktivitas hari ini '
                'dibanding rata-rata hari-hari sebelumnya, seperti di Activity Spike; di atas 1 berarti sisi beli lebih '
                'menonjol dari biasanya dibanding sisi jual. Hanya bermakna dengan satu investor type (bawaan Foreign), '
                'karena dengan keduanya angkanya selalu 1.'),
        'meaning': {
            'all': ('{v} artinya pada {date}, lonjakan {measure_word} beli {investor} adalah {v_num} kali lonjakan sisi jualnya, '
                    'masing-masing dibanding rata-rata {baseline} hari sebelumnya (market board {board}). Di atas 1 berarti sisi '
                    'beli lebih menonjol dari biasanya, di bawah 1 sisi jual.'),
        },
    },
    'FL41': {
        'list': 'Net buy broker pilihan Anda dibanding nilai transaksi rata-rata harian, dalam persen.',
        'tip': ('Net buy broker pilihan Anda dibanding nilai transaksi rata-rata harian, dalam persen. Pembandingnya adalah '
                'rata-rata nilai transaksi hari-hari sebelumnya (bawaan 20 hari), bukan hari itu saja, sehingga hari yang '
                'sangat ramai tidak mengecilkan angkanya. Pilihan bawaan memakai 3 broker dengan net buy terbesar tiap hari '
                'sehingga angkanya selalu positif; bandingkan besar-kecilnya antar hari.'),
        'meaning': {
            'topn': ('{v} artinya net buy {N} broker dengan {rank} terbesar {rank_when} ({codes}) {period} setara {v} dari nilai '
                     'transaksi normal untuk periode itu, yaitu rata-rata {baseline} hari sebelumnya (market board {board}, '
                     '{investor}). Angka negatif berarti mereka menjual bersih.'),
            'selected': ('{v} artinya net buy {brokers} {period} setara {v} dari nilai transaksi normal untuk periode itu, yaitu '
                         'rata-rata {baseline} hari sebelumnya (market board {board}, {investor}). Angka negatif berarti mereka '
                         'menjual bersih.'),
        },
    },
    'FL42': {
        'list': 'Harga rata-rata beli para pembeli bersih terbesar tiap hari, selama beberapa hari terakhir.',
        'tip': ('Harga rata-rata beli para pembeli bersih terbesar tiap hari, selama beberapa hari terakhir. Pembeli '
                'terbesarnya diurutkan ulang setiap hari dan boleh berganti, berbeda dengan Buy VWAP · Rolling yang memakai '
                'broker yang sama untuk seluruh periode. Garis kosong bila ada hari dalam periode dengan pembeli bersih '
                'kurang dari N.'),
        'meaning': {
            'all': ('{v} artinya {period}, {N} pembeli bersih terbesar tiap hari membeli rata-rata di harga {v} per saham (market '
                    'board {board}, {investor}). Bila harga sekarang di atas angka ini, pembelian mereka rata-rata sedang '
                    'untung.'),
        },
    },
    'FL43': {
        'list': 'Harga rata-rata penjualan broker pilihan Anda selama beberapa hari terakhir (VWAP).',
        'tip': ('Harga rata-rata penjualan broker pilihan Anda selama beberapa hari terakhir (VWAP). VWAP di sini adalah '
                'harga jual rata-rata, ditimbang dengan jumlah lot yang dijual di tiap harga. Pilihan bawaan memakai 3 broker '
                'dengan net buy terbesar selama periode itu; pilih Top net sellers di Rank untuk melihat harga jual para '
                'penjual besar.'),
        'meaning': {
            'topn': ('{v} artinya {N} broker dengan {rank} terbesar selama {W} hari terakhir sampai {date} ({codes}) menjual '
                     'rata-rata di harga {v} per saham, di market board {board} ({investor}). Bila harga sekarang di bawah angka '
                     'ini, mereka sudah menjual di harga yang lebih tinggi dari sekarang.'),
            'selected': ('{v} artinya {brokers} menjual rata-rata di harga {v} per saham selama {W} hari terakhir sampai {date}, di '
                         'market board {board} ({investor}). Bila harga sekarang di bawah angka ini, mereka sudah menjual di harga '
                         'yang lebih tinggi dari sekarang.'),
        },
    },
    'FL44': {
        'list': 'Harga rata-rata penjualan broker pilihan Anda sejak tanggal awal yang dipilih (VWAP).',
        'tip': ('Harga rata-rata penjualan broker pilihan Anda sejak tanggal awal yang dipilih (VWAP). Dengan Top N, broker '
                'diurutkan sekali untuk seluruh periode dari tanggal awal sampai hari terakhir, lalu dipakai tetap. Karena '
                'urutan itu memakai data sampai hari terakhir, nilai di hari-hari awal ikut dipengaruhi data sesudahnya.'),
        'meaning': {
            'topn': ('{v} artinya {N} broker dengan {rank} terbesar dari {anchor} sampai {last_date} ({codes}) menjual rata-rata '
                     'di harga {v} per saham dari {anchor} sampai {date}, di market board {board} ({investor}). Bila harga '
                     'sekarang di bawah angka ini, mereka sudah menjual di harga yang lebih tinggi dari sekarang.'),
            'selected': ('{v} artinya {brokers} menjual rata-rata di harga {v} per saham dari {anchor} sampai {date}, di market board '
                         '{board} ({investor}). Bila harga sekarang di bawah angka ini, mereka sudah menjual di harga yang lebih '
                         'tinggi dari sekarang.'),
        },
    },
    'FL45': {
        'list': 'Jarak harga penutupan dari harga rata-rata beli broker pilihan Anda sejak tanggal awal.',
        'tip': ('Jarak harga penutupan dari harga rata-rata beli broker pilihan Anda sejak tanggal awal. Harga rata-rata beli '
                'diambil dari Buy VWAP · Anchored, dengan tanggal awal dan broker yang sama. Positif berarti harga sekarang '
                'di atas harga beli mereka (rata-rata untung), negatif di bawahnya (rata-rata rugi).'),
        'meaning': {
            'topn': ('{v} artinya harga penutupan {date} berada {v_abs} {above_below} harga rata-rata beli {N} broker dengan '
                     '{rank} terbesar sejak {anchor} ({codes}), di market board {board} ({investor}). Positif berarti pembelian '
                     'mereka sejak tanggal itu rata-rata sedang untung, negatif sedang rugi.'),
            'selected': ('{v} artinya harga penutupan {date} berada {v_abs} {above_below} harga rata-rata beli {brokers} sejak '
                         '{anchor}, di market board {board} ({investor}). Positif berarti pembelian mereka sejak tanggal itu rata-rata '
                         'sedang untung, negatif sedang rugi.'),
        },
    },
    'FL46': {
        'list': 'Rasio bebas: pembilang dan penyebutnya Anda pilih sendiri, hasilnya dalam persen.',
        'tip': ('Rasio bebas: pembilang dan penyebutnya Anda pilih sendiri, hasilnya dalam persen. Tiap sisi punya ukurannya '
                'sendiri (gross buy, gross sell, net buy atau net sell), brokernya (semua, pilihan Anda atau Top N), market '
                'board dan investor type. Bawaannya: gross buy 3 broker dengan net buy terbesar lewat investor type Foreign, '
                'dibagi gross buy semua broker.'),
        'meaning': {
            'all': ('{v} artinya {num_desc} setara {v} dari {den_desc} {period}, dihitung dalam {unit_word}. Hari dengan penyebut '
                    '0 atau negatif tidak punya nilai.'),
        },
    },
    'FL47': {
        'list': 'Dari setiap Rp100 yang dibeli, berapa yang benar-benar menjadi beli bersih.',
        'tip': ('Dari setiap Rp100 yang dibeli, berapa yang benar-benar menjadi beli bersih. Angkanya adalah jumlah net buy '
                'semua broker yang membeli bersih ÷ total nilai beli; sisanya tertutup oleh penjualan broker yang sama (beli '
                'lalu jual lagi). Pilihan Percentile menampilkan posisinya dibanding 252 hari sebelumnya, skala 0-100.'),
        'meaning': {
            'all': ('{v} artinya {period}, dari setiap Rp100 yang dibeli, sekitar Rp{v_num} adalah beli bersih (market board '
                    '{board}, {investor}). Makin tinggi angkanya, makin banyak broker yang benar-benar menambah posisi, bukan '
                    'hanya beli lalu jual lagi.'),
            'all_pct': ('{v} artinya intensitas net buy {period} lebih tinggi dari sekitar {v}% hari dalam {baseline} hari sebelumnya '
                        '(market board {board}, {investor}). Di atas 90 berarti beli bersihnya luar biasa kuat untuk saham ini.'),
        },
    },
    'FL48': {
        'list': 'Net buy N pembeli terbesar dibanding net sell N penjual terbesar, dari -1 sampai 1.',
        'tip': ('Net buy N pembeli terbesar dibanding net sell N penjual terbesar, dari -1 sampai 1. Angkanya adalah (B − S) '
                '÷ (B + S), dengan B net buy pembeli terbesar dan S net sell penjual terbesar: 1 berarti hanya pembeli besar '
                'yang aktif, -1 hanya penjual besar. Pilihan Ratio B ÷ S menampilkan perbandingannya langsung: 2 berarti net '
                'buy pembeli besar dua kali net sell penjual besar.'),
        'meaning': {
            'all': ('{v} artinya {period}, dari gabungan net buy {N} pembeli terbesar ({codes_buy}) dan net sell {N} penjual '
                    'terbesar ({codes_sell}), sekitar {buy_share} adalah sisi beli dan {sell_share} sisi jual (market board '
                    '{board}, {investor}). Positif berarti pembeli besar lebih kuat, negatif penjual besar lebih kuat.'),
            'all_ratio': ('{v} artinya {period}, net buy {N} pembeli terbesar ({codes_buy}) adalah {v_num} kali net sell {N} penjual '
                          'terbesar ({codes_sell}), di market board {board} ({investor}). Di atas 1 berarti pembeli besar lebih kuat, '
                          'di bawah 1 penjual besar lebih kuat.'),
        },
    },
    'FL49': {
        'list': 'Warna tiap hari menunjukkan arah net investor asing dan domestik di broker-broker terbesar.',
        'tip': ('Warna tiap hari menunjukkan arah net investor asing dan domestik di broker-broker terbesar. Net N pembeli '
                'dan N penjual bersih terbesar dipecah menjadi transaksi Foreign dan Domestic lalu dibagi total nilai beli; '
                'tinggi batang adalah jumlah keduanya tanpa tanda. Hijau: keduanya beli bersih; oranye: domestik menyerap '
                'jualan asing; biru: asing menyerap jualan domestik; merah: keduanya jual bersih; abu-abu: salah satunya '
                'datar.'),
        'meaning': {
            'all': ('{v} artinya {period}, net Foreign ({x}) dan net Domestic ({y}) di {N} pembeli dan {N} penjual bersih '
                    'terbesar, dijumlah tanpa tanda, setara {v} dari total nilai beli (market board {board}). Warna {color} '
                    'berarti {quadrant_text}.'),
        },
    },
    'FL50': {
        'list': 'Porsi asing dan porsi domestik dari net broker-broker terbesar, dalam persen.',
        'tip': ('Porsi asing dan porsi domestik dari net broker-broker terbesar, dalam persen. Net N pembeli dan N penjual '
                'bersih terbesar selama periode dipecah menjadi transaksi Foreign dan Domestic, lalu dibagi total nilai beli '
                'semua broker; jumlah keduanya sama dengan Top Brokers · %. Domestik di atas 0 dan asing di bawah 0 berarti '
                'investor domestik menyerap saham yang dilepas investor asing.'),
        'meaning': {
            'foreign': ('{x} artinya {period}, transaksi Foreign di {N} pembeli dan {N} penjual bersih terbesar {net_act} setara '
                        '{x_abs} dari total nilai beli (market board {board}). Garis Domestic dibaca dengan cara yang sama.'),
            'domestic': ('{y} artinya {period}, transaksi Domestic di {N} pembeli dan {N} penjual bersih terbesar {net_act} setara '
                         '{y_abs} dari total nilai beli (market board {board}).'),
            'verdict': ('{r} artinya {period}, gabungan Foreign dan Domestic di broker-broker terbesar itu {net_act} setara {r_abs} '
                        'dari total nilai beli; angka ini sama dengan Top Brokers · %.'),
        },
    },
    'FL51': {
        'list': 'Kotak di chart: broker yang paling banyak menambah dan mengurangi posisi dalam periode.',
        'tip': ('Kotak di chart: broker yang paling banyak menambah dan mengurangi posisi dalam periode. Untuk tiap broker '
                'ditampilkan net lot, harga pokok (harga rata-rata beli atau perkiraan modal posisi yang masih dipegang), '
                'jarak harga sekarang dari harga pokok, dan jumlah hari beli bersih. Bawaannya 3 penambah dan 3 pengurang '
                'terbesar dari candle yang terlihat di chart; ini perkiraan dari data broker, bukan kepemilikan nasabah '
                'sebenarnya.'),
        'meaning': {
            'row': ('{lots} artinya dari {start} sampai {end}, {broker} {net_act} {lots_abs} dengan harga pokok {cost}, dan harga '
                    'terakhir {dist_abs} {above_below} harga pokok itu. Broker ini membeli bersih pada {buy_days} dari {days} '
                    'hari dalam periode itu.'),
            'share': ('{share} artinya {nl} loader teratas menyumbang {share} dari semua lot yang ditambah broker pembeli bersih '
                      'dari {start} sampai {end}.'),
        },
    },
    'FL52': {
        'list': 'Posisi bersih kumulatif tiap broker, digambar langsung di chart harga (sumbu kanan).',
        'tip': ('Posisi bersih kumulatif tiap broker, digambar langsung di chart harga (sumbu kanan). Dihitung sejak candle '
                'pertama yang terlihat atau tanggal yang dipilih di chart, dalam lot atau Rupiah; ini perkiraan, bukan '
                'kepemilikan sebenarnya. Selama Auto-pick menyala, broker pilihan aturan 3 + 2 (3 pembeli yang paling searah '
                'dengan harga dan 2 penjual terbesar) ditambahkan dengan tanda A sampai 10 garis; broker yang Anda pilih '
                'tidak pernah diganti.'),
        'meaning': {
            'line': ('{v} artinya dari {start} sampai {date}, {broker} {net_act} {v_abs} di market board {board} ({investor}). '
                     'Garis yang naik berarti broker itu sedang menambah posisi, garis turun berarti mengurangi.'),
        },
    },
    'FL53': {
        'list': 'Frequency Analyzer: tinggi berarti volume besar masuk lewat sedikit transaksi.',
        'tip': ('Frequency Analyzer: tinggi berarti volume besar masuk lewat sedikit transaksi. Angkanya adalah volume '
                '(lembar) dibagi jumlah transaksi pangkat tiga, dikali pengali tampilan (bawaan 100 juta), dari semua broker '
                'per sesi; tidak menunjukkan arah beli atau jual. Garis rata-rata (bawaan 20 sesi) dan garis persentil '
                '(bawaan: angka yang hanya dilampaui 10% dari 40 sesi terakhir) membantu melihat kapan FA di atas '
                'kebiasaannya.'),
        'meaning': {
            'all': ('{v} artinya FA pada {date} {cmp_avg} garis rata-rata {avg} sesi ({avg_v}) dan {cmp_pct} garis persentil '
                    '({pctl_v}). Angkanya sendiri tidak bersatuan; FA di atas garis berarti volume yang masuk lewat sedikit '
                    'transaksi lebih besar dari biasanya, tanda kemungkinan order besar.'),
        },
    },
    'FL54': {
        'list': 'FA dari data broker, dengan batang oranye saat terjadi lonjakan (block money).',
        'tip': ('FA dari data broker, dengan batang oranye saat terjadi lonjakan (block money). FA adalah volume dibagi '
                'jumlah transaksi pangkat tiga, seperti di EDGE Frequency Analyzer; batang oranye muncul menurut Spike '
                'Method: FA lebih dari 3 kali rata-ratanya, volume jauh di atas biasanya (z-score di atas 2), atau keduanya. '
                'Gunanya untuk dibandingkan dengan EDGE Block Money Anomaly, yang memakai harga penutupan sebagai pengganti '
                'jumlah transaksi.'),
        'meaning': {
            'spike': ('{v} artinya FA pada {date} adalah {fa_ratio} kali rata-rata {average_length} sesinya, dan batangnya oranye '
                      'karena {spike_reason}. Ini tanda kemungkinan masuknya order besar (block money); arah beli atau jualnya '
                      'tidak terbaca dari indikator ini.'),
            'normal': ('{v} artinya FA pada {date} adalah {fa_ratio} kali rata-rata {average_length} sesinya, tanpa lonjakan menurut '
                       'metode {spike_method}.'),
        },
    },
    'FL55': {
        'list': 'Jumlah Rupiah net buy investor asing (Foreign) selama periode bergulir.',
        'tip': ('Jumlah Rupiah net buy investor asing (Foreign) selama periode bergulir. Net buy asing adalah nilai beli '
                'dikurangi nilai jual oleh investor type Foreign, di semua broker. Di atas 0 (hijau) berarti asing membeli '
                'bersih dalam periode itu, di bawah 0 (merah) menjual bersih.'),
        'meaning': {
            'all': ('{v} artinya selama {W} sesi terakhir sampai {date}, investor asing {net_act} saham ini senilai {v_abs} di '
                    'market board {board}. Makin jauh dari 0, makin kuat arah investor asing.'),
        },
    },
    'FL56': {
        'list': 'Jumlah Rupiah net buy satu broker group (institusi atau ritel) selama periode bergulir.',
        'tip': ('Jumlah Rupiah net buy satu broker group (institusi atau ritel) selama periode bergulir. Daftar broker '
                'institusi dan ritel memakai klasifikasi broker terkini untuk semua tanggal; daftar itu bisa diubah dan '
                'saklar Default mengembalikannya ke klasifikasi bawaan. Di atas 0 (hijau) berarti broker group itu membeli '
                'bersih dalam periode itu, di bawah 0 (merah) menjual bersih.'),
        'meaning': {
            'all': ('{v} artinya selama {W} sesi terakhir sampai {date}, broker group {group} {net_act} saham ini senilai {v_abs} '
                    'di market board {board} ({investor}). Makin jauh dari 0, makin kuat arah broker group itu.'),
        },
    },
    'FL57': {
        'list': 'Gelembung di candle saat group pilihan Anda membeli atau menjual bersih dalam jumlah besar.',
        'tip': ('Gelembung di candle saat group pilihan Anda membeli atau menjual bersih dalam jumlah besar. Group bisa '
                'berupa investor type, broker institusi, broker ritel atau broker pilihan Anda; gelembung hijau di bawah '
                'candle berarti beli bersih, merah di atas candle jual bersih, dan makin besar net lot makin besar '
                'gelembungnya. Gelembung muncul menurut Show when: net lot termasuk X% terbesar dari N candle sebelumnya '
                '(bawaan 20% dari 120), minimal sejumlah lot, atau setiap hari tanpa ambang.'),
        'meaning': {
            'relative': ('{v} artinya pada {date}, {group} {net_act} {v_abs} di market board {board}; jumlah ini termasuk {top_pct}% '
                         'terbesar dari {lookback} candle sebelumnya, jadi gelembung muncul. Makin besar gelembungnya, makin besar net '
                         'lot hari itu.'),
            'min': ('{v} artinya pada {date}, {group} {net_act} {v_abs} di market board {board}; jumlah ini minimal {min_lots} '
                    'lot, jadi gelembung muncul.'),
            'none': ('{v} artinya pada {date}, {group} {net_act} {v_abs} di market board {board}. Gelembung muncul setiap hari '
                     'yang punya beli atau jual bersih, makin besar net lot makin besar gelembungnya.'),
            'hidden': 'Tanpa gelembung pada {date} artinya net lot {group} hari itu belum memenuhi aturan Show when.',
        },
    },
    # EXEC-TRADE-FLOW-IND: "beli agresif" is a trade whose buy order came last (the buyer took the offer), "jual agresif"
    # one whose sell order came last; Regular board, the whole day (the opening and closing auctions included)
    'FL58': {
        'list': 'Selisih beli agresif dan jual agresif dibanding seluruh transaksi agresif, dalam persen.',
        'tip': ('Selisih beli agresif dan jual agresif dibanding seluruh transaksi agresif, dalam persen. Beli agresif adalah '
                'transaksi yang order belinya datang belakangan (pembeli mengambil harga offer), jual agresif sebaliknya; '
                'dihitung dari nilai Rupiah di pasar reguler selama periode bergulir. Di atas 0 berarti pembeli lebih agresif, '
                'di bawah 0 penjual lebih agresif; angka ini menjelaskan tekanan hari itu, bukan ramalan harga.'),
        'meaning': {
            'all': ('{v} artinya {period} nilai beli agresif {more_less} nilai jual agresif sebesar {v_abs} dari seluruh '
                    'transaksi agresif saham ini. Makin jauh dari 0, makin berat sebelah tekanannya.'),
        },
    },
    'FL59': {
        'list': 'Selisih beli dan jual agresif yang dihitung hanya pada hari harga naik (atau hari turun).',
        'tip': ('Selisih beli dan jual agresif yang dihitung hanya pada hari harga naik (atau hari turun). Garis Up days '
                'memakai hari-hari yang ditutup lebih tinggi dari hari sebelumnya dalam periode, garis Down days hari-hari yang '
                'ditutup lebih rendah; keduanya dalam persen dari transaksi agresif di hari-hari itu. Up days yang tinggi berarti '
                'saat harga naik pembeli benar-benar mengejar harga, bukan hanya penjual yang menipis.'),
        'meaning': {
            'all': ('{v} artinya pada hari-hari harga naik dalam {W} hari terakhir sampai {date}, nilai beli agresif {more_less} '
                    'nilai jual agresif sebesar {v_abs} dari transaksi agresif hari-hari itu. Bandingkan dengan garis Down days '
                    'untuk melihat siapa yang lebih agresif saat harga turun.'),
        },
    },
    'FL60': {
        'list': 'Selisih harga rata-rata pembeli agresif dan penjual agresif, dalam persen.',
        'tip': ('Selisih harga rata-rata pembeli agresif dan penjual agresif, dalam persen. Tiap hari harga rata-rata beli '
                'agresif dibagi harga rata-rata jual agresif, lalu dirata-ratakan selama periode dengan bobot nilai transaksi '
                'hari itu. Angka yang jauh di atas biasanya saham ini sendiri berarti pembeli membayar jauh lebih mahal dari '
                'yang diterima penjual; pakai Reference line (misalnya Percentile 50) untuk melihat nilai biasanya.'),
        'meaning': {
            'all': ('{v} artinya {period} pembeli agresif membayar rata-rata {v_abs} {above_below} harga yang diterima penjual '
                    'agresif. Bandingkan dengan nilai biasanya saham ini, bukan dengan saham lain.'),
        },
    },
    'FL61': {
        'list': 'Seberapa jauh harga bergerak melebihi yang bisa dijelaskan oleh trade flow-nya sendiri.',
        'tip': ('Seberapa jauh harga bergerak melebihi yang bisa dijelaskan oleh trade flow-nya sendiri. Hubungan antara '
                'perubahan harga harian dan selisih beli-jual agresif diukur dari sesi-sesi sebelumnya (Baseline sessions), lalu '
                'selisih antara perubahan harga yang terjadi dan yang diperkirakan dijumlahkan dan dinyatakan dalam simpangan '
                'baku (SD). Di atas garis atas berarti harga naik lebih jauh dari flow-nya, di bawah garis bawah turun lebih '
                'jauh; pergerakan seperti itu sering sebagian berbalik dalam beberapa hari.'),
        'meaning': {
            'all': ('{v} artinya {period} harga saham ini bergerak {v_abs} simpangan baku {above_below} yang dijelaskan oleh '
                    'trade flow-nya, diukur dari {baseline} sesi sebelumnya. Makin jauh dari 0, makin besar bagian pergerakan '
                    'harga yang tidak didukung flow.'),
        },
    },
    'FL62': {
        'list': 'Ukuran rata-rata satu transaksi beli agresif dibanding satu transaksi jual agresif.',
        'tip': ('Ukuran rata-rata satu transaksi beli agresif dibanding satu transaksi jual agresif. Nilai Rupiah beli agresif '
                'dibagi jumlah transaksinya, lalu dibagi angka yang sama di sisi jual, selama periode bergulir. Di atas 1 '
                'berarti pembeli agresif bertransaksi dalam ukuran lebih besar daripada penjual agresif, di bawah 1 sebaliknya.'),
        'meaning': {
            'all': ('{v} artinya {period} satu transaksi beli agresif rata-rata {v_num} kali ukuran satu transaksi jual agresif. '
                    'Di atas 1 pembeli yang bertransaksi lebih besar, di bawah 1 penjual.'),
        },
    },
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
PLOT_OPTIONS = {'FL26': [['hist', 'Histogram'], ['strip', 'Strip'], ['cells', 'Cell columns'], ['line', 'Line'],
                         ['blocks', 'Blocks']]}   # UD665 (the user 2026-12-26: "pakai balok 2 jalur ... ditambahkan menjadi opsi. Ditaruh di bagian plot ini")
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
                # band solid, inside it faded. The band and its look-back are the Terminal's only (the Screener keeps FL34 as is).
                # UD456 A (the user 2026-12-18, "yes" to "saat FL34 ditambahkan, Display langsung STD band"): added with the band
                'FL34': [{'key': 'display', 'label': 'Display', 'status': 'DECIDED', 'kind': 'select',
                          'options': [['rolling', 'Rolling'], ['std', 'STD band']], 'default': 'std', 'terminal_only': True},
                         {'key': 'sd_len', 'label': 'STD look-back (sessions)', 'status': 'DECIDED', 'kind': 'int', 'default': 120,
                          'min': 20, 'max': 250, 'terminal_only': True}]}
# UD186 (the user 2026-12-10, a table of 28 Flow indicators, columns Bar and Average; "Kalau kolom barnya N, berarti leave
# as is"; "kalau batangnya sel, dibuat saja turun ke bawah"; the line's contrast "kalau diatas maka orange, tapi kalau dibawah
# jadi grey saja"): each listed indicator has a reference line, Off, an Average of the last N sessions or a rolling
# Percentile (its percentile and its sessions), and a contrast colour for the bars (or the line) above it. BAR_DEFAULT are
# the indicators the table marks Bar Y: drawn as bars by default, with a Plot choice to draw a line; the others keep the
# chart type they have. The ids are the user's own table ("Share volume" FL07, "Share transactions" FL04, confirmed 2026-12-10).
# EXEC-FL-SD-REF (the user 2026-12-15): a third choice, Standard deviation, two lines at the mean ± k standard deviations
# of the n values before the candle (UD282: "Pakai 1 SD 120 sesi"; the candle not counted, "tidak"), the contrast on both
# sides ("atas bawah"), for every indicator with the reference line (derived here, so a new one gets it too); and the
# Screener and the Backtest test the lines ("ya, termasuk diatas percentile dan average line juga"): the choice and its
# numbers are no longer Terminal-only (calc/flow.ts computeFlow answers `<series>_above`, `_below`, `_out`); the Plot
# choice and the contrast colour only draw, so they stay the Terminal's (terminal_only: the Screener skips them).
BAR_DEFAULT = {'FL07', 'FL04', 'FL01', 'FL02', 'FL03', 'FL06', 'FL08', 'FL32', 'FL40', 'FL13', 'FL15', 'FL16', 'FL38', 'FL24', 'FL48',
               'FL37', 'FL47', 'FL46'}
REF_LINE = BAR_DEFAULT | {'FL33', 'FL10', 'FL14', 'FL25', 'FL11', 'FL21', 'FL41', 'FL22', 'FL28', 'FL34'}
REF_AVG_DEFAULT = {'FL14': 10}
# CHK1210-A4-5: a reference line that took the place of an indicator's own on/off line (UD186 "A": FL14's 10-day average):
# a layout saved with that line on opens with the reference line on that choice, its colour kept (Terminal dropStale)
REF_REPLACES = {'FL14': {'from': 'avg', 'value': 'avg'}}
# EXEC-FL-SD-REF: the one flag that keeps the Standard deviation choice off an indicator's reference line (empty: every
# indicator with the reference line has it, FL34 included, whose own STD band stays as it is, UD282 "Pertahankan pita FL34").
# Whether FL34 keeps both is the open question of EXEC-FL-SD-REF; an id put here loses the choice everywhere (the Terminal,
# the Screener and the Backtest read it from this parameter's options).
REF_NO_SD = set()
# the words of each reference line in a Screener or Backtest condition ("Above the Average line", "Outside the SD band"),
# and the choices that are a band (two lines: above its upper line, below its lower line, outside it on either side)
REF_LINE_WORDS = {'avg': 'Average line', 'pctl': 'Percentile line', 'sd': 'SD band'}
REF_BANDS = ['sd']


def ref_params(fid, ps):
    """the Plot choice (Bar Y without one) and the reference line's settings of an indicator of REF_LINE"""
    out = []
    if fid in BAR_DEFAULT and not any(q['key'] == 'plot' for q in ps):
        out.append({'key': 'plot', 'label': 'Plot', 'status': 'DECIDED', 'kind': 'select', 'options': [['hist', 'Histogram'], ['line', 'Line']],
                    'default': 'hist', 'terminal_only': True})
    options = [['off', 'Off'], ['avg', 'Average'], ['pctl', 'Percentile']] + ([] if fid in REF_NO_SD else [['sd', 'Standard deviation']])
    chosen = [o[0] for o in options if o[0] != 'off']
    bands = [b for b in REF_BANDS if b in chosen]
    return out + [
        {'key': 'ref', 'label': 'Reference line', 'status': 'DECIDED', 'kind': 'select',
         'options': options, 'default': 'off', 'lines': {k: REF_LINE_WORDS[k] for k in chosen}, **({'bands': bands} if bands else {}),
         **({'replaces': REF_REPLACES[fid]} if fid in REF_REPLACES else {})},
        {'key': 'ref_avg', 'label': 'Average of the last (sessions)', 'status': 'DECIDED', 'kind': 'int', 'default': REF_AVG_DEFAULT.get(fid, 20),
         'min': 2, 'max': 250, 'when': {'ref': ['avg']}},
        {'key': 'ref_pct', 'label': 'Percentile', 'status': 'DECIDED', 'kind': 'num', 'default': 90, 'min': 1, 'max': 99,
         'when': {'ref': ['pctl']}},
        {'key': 'ref_window', 'label': 'Percentile over the last (sessions)', 'status': 'DECIDED', 'kind': 'int', 'default': 40,
         'min': 5, 'max': 250, 'when': {'ref': ['pctl']}},
    ] + ([
        {'key': 'ref_sd', 'label': 'Standard deviations', 'status': 'DECIDED', 'kind': 'num', 'default': 1, 'min': 0.5, 'max': 5,
         'when': {'ref': ['sd']}},
        {'key': 'ref_sd_len', 'label': 'SD over the last (sessions)', 'status': 'DECIDED', 'kind': 'int', 'default': 120,
         'min': 5, 'max': 250, 'when': {'ref': ['sd']}},
    ] if 'sd' in chosen else []) + [
        {'key': 'ref_color', 'label': 'Contrast colour above the line', 'status': 'DECIDED', 'kind': 'bool', 'default': False,
         'terminal_only': True, 'when': {'ref': chosen}, **({'label_by': {'ref': {b: 'Contrast colour outside the band' for b in bands}}} if bands else {})},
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
         'tip': tip('FL49'),
         'params': [top, boards, take('FL22', 'window', default=1)]},
        {'id': 'FL50', 'name': 'Foreign × Domestic · Rotation', 'family': 'Top Brokers', 'place': 'pane', 'unit': '%',
         'needs_frequency': False, 'outputs': ['foreign', 'domestic', 'verdict'], 'terminal_only': True,   # verdict: drawn while its parameter is on
         'tip': tip('FL50'),
         'params': [top, boards, take('FL24', 'window', default=5),
                    {'key': 'verdict', 'label': 'Verdict line (Foreign + Domestic)', 'status': 'DECIDED', 'kind': 'bool', 'default': False, 'line': True}]},
        {'id': 'FL51', 'name': 'Loaders', 'family': 'Other', 'place': 'price', 'unit': 'price', 'needs_frequency': False,
         'outputs': ['lines'], 'terminal_only': True,
         'tip': tip('FL51'),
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
         'tip': tip('FL52'),
         # its own list of up to 10 (user 2026-11-08: "10 broker hanya untuk indikator broker inventory saja yang overlay"),
         # starting from the panel's brokers ('panel'); a broker picked in the panel joins it
         # its box (user 2026-11-08, "a. FL52 / b. ok"): the start is the first candle in view or a date picked on the chart
         'params': [take('FL23', 'brokers', default='panel', max=10), take('FL23', 'unit'), boards, investors,
                    {'key': 'start', 'label': 'From', 'status': 'DECIDED', 'kind': 'date', 'default': 'view'},
                    {'key': 'box', 'label': 'Show box', 'status': 'DECIDED', 'kind': 'bool', 'default': True}]},
    ] + alpha_indicators(take) + bubble_indicators(take) + trade_flow_indicators()


def alpha_indicators(take):
    """EXEC-ALPHA-INDICATORS (the user 2026-12-06): FL53-FL56, at the lab stage. The board choice defaults to every board
    (the user: "All, tapi bisa ada opsi filter"; "Semua papan"). `draw` is how the Terminal draws each output (the
    registry's way, as indRegistry.json `outs`: r, label, colors, palette, paletteFrom); `fills` an area between two
    outputs (Foreign and Broker Strength: green above 0, red below, the screenshot's zones); `guides` reference lines;
    `terminal_only_outputs` an output drawn and never offered by the Screener (the zero line the zones are filled to).
    EXEC-ALPHA-GROUP (the user 2026-12-06): `collections` the extra groups the pickers list an indicator in ("EDGE", named "Alpha" until 2026-12-23:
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
        {'id': 'FL53', 'name': 'EDGE Frequency Analyzer', 'family': 'Transactions', 'collections': ['EDGE'], 'place': 'pane', 'unit': 'index', 'needs_frequency': True,
         'outputs': ['fa', 'average', 'pctl', 'above_avg', 'above_pctl'],
         'tip': tip('FL53'),
         'params': [boards, multiplier,
                    {'key': 'avg', 'label': 'Average line (sessions)', 'status': 'PROPOSED', 'kind': 'int', 'default': 20, 'min': 1, 'max': 250},
                    {'key': 'pct_window', 'label': 'Percentile line: sessions', 'status': 'PROPOSED', 'kind': 'int', 'default': 40, 'min': 2, 'max': 250},
                    {'key': 'pct', 'label': 'Percentile line: percentile', 'status': 'PROPOSED', 'kind': 'num', 'default': 90, 'min': 0, 'max': 100},
                    {'key': 'bar_color', 'label': 'Colour bars above', 'status': 'DECIDED', 'kind': 'select',
                     'options': [['none', 'Off'], ['above_avg', 'Average'], ['above_pctl', 'Percentile line']], 'default': 'none'}],
         'draw': {'fa': hist('FA', colors=['#8f8f8f', '#ffa500'], palette=['#8f8f8f', '#ffa500'], paletteFrom={'param': 'bar_color'},
                             paletteLabels=['Bars', 'Above the line']), 'average': line('Average', '#e53935'), 'pctl': line('Percentile line', '#0070f3'),
                  'above_avg': state('FA above the average'), 'above_pctl': state('FA above the percentile line')}},
        {'id': 'FL54', 'name': 'EDGE Block Frequency Anomaly', 'family': 'Transactions', 'collections': ['EDGE'], 'place': 'pane', 'unit': 'index', 'needs_frequency': True,
         'outputs': ['fa', 'average', 'spike', 'fa_spike', 'z_spike', 'vol_z', 'fa_ratio'],
         'tip': tip('FL54'),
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
         'tip': tip('FL55'),
         'params': [boards, window], 'draw': strength_draw, 'fills': zones},
        {'id': 'FL56', 'name': 'Broker Strength', 'family': 'Net Flow', 'place': 'pane', 'unit': 'IDR', 'needs_frequency': False,
         'outputs': ['value', 'zero'], 'terminal_only_outputs': ['zero'],
         'tip': tip('FL56'),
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
         'tip': tip('FL57'),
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


def trade_flow_indicators():
    """EXEC-TRADE-FLOW-IND (the user 2026-12-24: "kita bisa mulai dulu dari indikator trade flow yang tadi sudah kamu buat
    mockupnya ... ready di terminal, screener Dan backtest"; "untuk setiap indikator, kalau kita klik setting, metric
    parameter yang mau di set apa saja? yang penting yang saya SS juga include ya", the screenshot: Reference line,
    Percentile, Percentile over the last (sessions), Contrast colour above the line): FL58-FL62, at the lab stage. They
    read a stock's trade flow (`needs: 'trade_flow'`: the dataset of that name, the Regular board's trades of the whole day
    by the side whose order came last), not the broker rows, so they have no broker, market board or investor type
    choice. Every one has the Reference line with all its choices (ref_params; `ref_outputs` names the series it is drawn
    for, where the indicator draws more than its own); `draw` as alpha_indicators; `guides_param` a parameter whose value,
    and its negative, are guide levels; `guides` fixed guide levels; `decimals` the digits the Terminal writes a small percentage with. The settings are proposed defaults (status PROPOSED)
    until the user confirms them."""
    def window(default, lo=1, label='Sessions'):
        return {'key': 'window', 'label': label, 'status': 'PROPOSED', 'kind': 'int', 'default': default, 'min': lo, 'max': 250}
    hist = lambda label, **kw: {'r': 'histogram', 'label': label, **kw}
    line = lambda label, color, **kw: {'r': 'line', 'label': label, 'colors': [color], **kw}
    plot = lambda default: {'key': 'plot', 'label': 'Plot', 'status': 'PROPOSED', 'kind': 'select', 'options': [['hist', 'Histogram'], ['line', 'Line']],
                            'default': default, 'terminal_only': True}
    UP, DOWN, INK, GREY = '#089981', '#f23645', '#171717', '#b0b8b4'
    def entry(fid, name, unit, outs, params, **more):
        ps = params + ref_params(fid, params)
        return {'id': fid, 'name': 'Trade Flow · ' + name, 'family': 'Trade Flow', 'place': 'pane', 'unit': unit, 'needs_frequency': False,
                'needs': 'trade_flow', 'outputs': outs, 'ref_outputs': ['value'], 'tip': tip(fid), 'params': ps, **more}
    return [
        entry('FL58', 'Net Ratio', '%', ['value', 'slow'],
              [window(5), plot('hist'),
               {'key': 'slow', 'label': 'Slow line', 'status': 'PROPOSED', 'kind': 'bool', 'default': True, 'line': True},
               {'key': 'slow_window', 'label': 'Slow line over (sessions)', 'status': 'PROPOSED', 'kind': 'int', 'default': 20, 'min': 2, 'max': 250,
                'when': {'slow': ['true']}}],
              guides=[0]),
        entry('FL59', 'Up-Day Net', '%', ['value', 'down'], [window(20, 2)],
              draw={'value': line('Up days', UP), 'down': line('Down days', DOWN)}, guides=[0]),
        entry('FL60', 'Price Gap', '%', ['value'], [window(20), plot('line')], decimals=2),
        entry('FL61', 'Unexplained Move', 'sd', ['value', 'zone'],
              [window(5, 1, 'Sum over (sessions)') | {'max': 60},
               {'key': 'baseline', 'label': 'Baseline sessions', 'status': 'PROPOSED', 'kind': 'int', 'default': 60, 'min': 20, 'max': 250},
               {'key': 'level', 'label': 'Highlight beyond (SD)', 'status': 'PROPOSED', 'kind': 'num', 'default': 1.5, 'min': 0.5, 'max': 5,
                'terminal_only': True}],
              terminal_only_outputs=['zone'], guides_param='level',
              draw={'value': hist('Unexplained move', colors=[GREY, DOWN, UP], palette=[GREY, DOWN, UP], paletteFrom='zone',
                                  paletteLabels=['Inside', 'Above', 'Below']), 'zone': {'r': 'state', 'label': 'Zone'}}),
        entry('FL62', 'Ticket Size Ratio', 'x', ['value'], [window(20), plot('line')], guides=[1]),
    ]


def build():
    wb = openpyxl.load_workbook(SPEC, data_only=True)
    params = {}
    for row in wb['Parameter_Terminal'].iter_rows(min_row=2, values_only=True):
        if row[0]:
            params.setdefault(row[0], []).append(param(row))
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
               'tip': tip(fid), 'params': ps}   # a new id needs its texts in TEXTS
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
    check_texts([i['id'] for i in indicators])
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
        'tip': 'the indicator\'s texts: add the id to TEXTS (its list line, definition and "Arti angka ini" templates)'}


class SpecWordError(SystemExit):
    pass


def MAPS_HINT(e):
    """The map a KeyError's word comes from, read from where it was raised."""
    import traceback
    line = traceback.extract_tb(e.__traceback__)[-1].line or ''
    for name in ('LABELS', 'OPTIONS', 'UNIT', 'PLACE', 'PLOT_OPTIONS'):
        if name + '[' in line:
            return MAPS.get(name, f'a key of {name}')
    if 'TEXTS[' in line:
        return MAPS['tip']
    return f'a word the script does not know (line: {line.strip()})'


# EXEC-FL-UPDATE (the user 2026-12-15; UD267 = A, UD270): the broker lists that may give each broker its own investor type
# or name a group (shared/broker-entries.ts: "AK:F", "@inst:D"): the list of a Selected scope (FL46's numerator and
# denominator each), FL23's and FL52's lines, FL57's chosen brokers. FL34's and FL56's class lists stay codes.
TYPED_LISTS = {('FL23', 'brokers'), ('FL52', 'brokers'), ('FL57', 'list')}


def tip(fid):
    return TEXTS[fid]['tip']


# How the dialog reads an indicator for its "Arti angka ini" (flowTexts.json, beside its templates): `how` the reading
# (terminal/src/data/flowMeaning.ts: 'cohort' one value of a broker scope, the default; 'sided' a Buy and a Sell line;
# 'side_one' one side by Side; 'spike' FL32's measure per side; 'flag' a mark of a cohort; 'streak' a run of days;
# 'signal' FL27's marks; 'ratio_sides' FL46's two sides; 'quadrant', 'fd_parts' the Foreign x Domestic parts; 'loaders'
# FL51's box; 'broker_lines' a line per broker; 'fa_lines', 'fa_spike' FA against its lines; 'strength_group' FL56's
# group; 'bubbles' FL57), `main` the output read (default 'value'), `facts` how calc/flow.ts flowFacts names the brokers it
# reads ('cohort' the Top-N of the window, the default; 'sided' the line's own side; 'sided_day' the side's Top-N of the
# day; 'both_sides' the top buyers and the top sellers; 'frozen' ranked once from the anchor; 'bandar' the N largest net
# buyers and sellers; 'gross_top', 'net_top', 'top_buyer', 'ratio_sides'). Kept here, so the shipped code names no
# indicator id (a lab one would be published: apps/edge-bff/tests/test_releases.py); terminal/tests/calc/flow_facts.test.ts
# holds each `facts` to its formula.
READING = {
    **{f: {'how': 'sided', 'facts': 'sided'} for f in ('FL01', 'FL02', 'FL03', 'FL04', 'FL05', 'FL13')},
    'FL33': {'how': 'sided', 'facts': 'sided_day'},
    'FL08': {'how': 'side_one', 'facts': 'sided'}, 'FL32': {'how': 'spike', 'facts': 'none'}, 'FL09': {'how': 'flag'},
    'FL06': {'main': 'ratio'}, 'FL14': {'main': 'asym', 'facts': 'both_sides'},
    'FL15': {'facts': 'gross_top'}, 'FL16': {'facts': 'net_top'}, 'FL35': {'facts': 'top_buyer'},
    **{f: {'facts': 'frozen'} for f in ('FL18', 'FL19', 'FL20', 'FL44', 'FL45')},
    **{f: {'facts': 'bandar'} for f in ('FL24', 'FL25', 'FL48')},
    'FL26': {'how': 'streak'}, 'FL27': {'how': 'signal', 'facts': 'none'},
    'FL46': {'how': 'ratio_sides', 'facts': 'ratio_sides'}, 'FL49': {'how': 'quadrant', 'facts': 'none'},
    'FL50': {'how': 'fd_parts', 'main': 'foreign', 'facts': 'none'}, 'FL51': {'how': 'loaders', 'main': 'lines', 'facts': 'none'},
    **{f: {'how': 'broker_lines', 'main': 'lines', 'facts': 'none'} for f in ('FL23', 'FL52')},
    'FL53': {'how': 'fa_lines', 'main': 'fa', 'facts': 'none'}, 'FL54': {'how': 'fa_spike', 'main': 'fa', 'facts': 'none'},
    'FL56': {'how': 'strength_group', 'facts': 'none'}, 'FL57': {'how': 'bubbles', 'main': 'net', 'facts': 'none'},
    **{f: {'facts': 'none'} for f in ('FL58', 'FL59', 'FL60', 'FL61', 'FL62')},     # EXEC-TRADE-FLOW-IND: no broker is read
}


# the rules of the texts (EXEC-TERMINAL-REFINE R7, the user 2026-12-15): words the user replaced, the sentence counts and
# the list line's length; a sentence ends at ". " (or "!", "?") before a capital, a digit, a sign or a slot, so "1.5" and
# "Rp100" stay inside theirs
AVOID = {'kelompok broker': 'broker group', 'papan': 'market board', 'jenis investor': 'investor type',
         'kelompok bawaan': 'Pilihan bawaan ...', 'bandar': 'pembeli/penjual terbesar'}
LIST_MAX = 95
sentences = lambda t: [x for x in re.split(r'(?<=[.!?])\s+(?=[A-Z0-9{(\-\u2212+])', t.strip()) if x]


def check_texts(ids):
    bad = []
    for fid in ids:
        t = TEXTS.get(fid)
        if not t:
            bad.append(f'{fid}: no texts (add the id to TEXTS: list, tip, meaning)')
            continue
        if len(t['list']) > LIST_MAX or len(sentences(t['list'])) != 1:
            bad.append(f'{fid}: the list line is one sentence of at most {LIST_MAX} characters ({len(t["list"])})')
        if not t['tip'].startswith(t['list']):
            bad.append(f'{fid}: the definition starts with the list line')
        if len(sentences(t['tip'])) > 3:
            bad.append(f'{fid}: the definition has at most 3 sentences ({len(sentences(t["tip"]))})')
        if not t['meaning']:
            bad.append(f'{fid}: no "Arti angka ini" template')
        for k, m in t['meaning'].items():
            if len(sentences(m)) > 2:
                bad.append(f'{fid} meaning {k}: at most 2 sentences ({len(sentences(m))})')
        for text in [t['list'], t['tip'], *t['meaning'].values()]:
            for w, use in AVOID.items():
                if re.search(r'\b' + w + r'\b', text, re.I):
                    bad.append(f'{fid}: "{w}" is a word the user replaced: write "{use}"')
    gone = sorted(set(TEXTS) - set(ids))
    if gone:
        bad.append(f'TEXTS names indicators the registry does not have: {gone}')
    if bad:
        raise SystemExit('build_flow_registry.py: the texts break their rules (TEXTS):\n  - ' + '\n  - '.join(bad))


def texts_doc(indicators):
    return {'schema_version': 1, 'generated_by': 'scripts/build_flow_registry.py',
            'about': 'EXEC-TERMINAL-REFINE R7: the Terminal\'s texts of each Flow indicator: `list`, the line of the indicator list; '
                     '`meaning`, the templates of the settings dialog\'s "Arti angka ini" (filled by src/data/flowMeaning.ts). The '
                     'definition is flowRegistry.json `tip`.',
            'indicators': {i['id']: {'list': TEXTS[i['id']]['list'], **READING.get(i['id'], {}), 'meaning': TEXTS[i['id']]['meaning']}
                           for i in indicators}}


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
    texts = json.dumps(texts_doc(doc['indicators']), ensure_ascii=False, indent=1) + '\n'
    if '--check' in argv:
        for out, want in ((OUT, text), (OUT_TEXTS, texts)):
            if not out.exists() or out.read_text() != want:
                raise SystemExit(f'{out.relative_to(ROOT)} is stale: run python3 scripts/build_flow_registry.py')
        print('flow registry current')
        return
    OUT.write_text(text)
    OUT_TEXTS.write_text(texts)
    print(f'wrote {OUT.relative_to(ROOT)}: {text.count(chr(34) + "id" + chr(34))} indicators; {OUT_TEXTS.relative_to(ROOT)}')


if __name__ == '__main__':
    main(sys.argv[1:])
