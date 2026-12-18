"""Plain Indonesian names of the fingerprint features (fingerprint.py's columns), from EDGE's own registries (the indicator's
name and the output's label), so a new indicator is named without a change here."""
import json, os, re

HERE = os.path.dirname(os.path.abspath(__file__))
REG = json.load(open(os.path.join(HERE, '../../../apps/edge-bff/terminal/src/data/indRegistry.json')))
FREG = json.load(open(os.path.join(HERE, '../../../apps/edge-bff/terminal/src/data/flowRegistry.json')))
FREG = FREG['indicators'] if isinstance(FREG, dict) else FREG
IND = {r['key']: (r['name'], {o['k']: o.get('label', o['k']) for o in r.get('outs', [])}) for r in REG}
FLOW = {r['id']: r.get('name', r['id']) for r in FREG}
TF = {'1D': 'Harian', '4h': '4 jam', '1h': '1 jam', '1W': 'Mingguan', 'D': 'Harian'}
SHAPE = {'shape_R_pct': 'Risk (jarak entri ke low Candle 1, %)', 'shape_R_atr': 'Risk dalam ATR',
         'shape_depth_atr': 'Kedalaman pullback (high Candle A − low Candle 1, ATR)', 'shape_bars_A_to_1': 'Candle dari Candle A ke Candle 1',
         'shape_bars_1_to_break': 'Candle dari Candle 1 ke tembus', 'shape_gap_atr': 'Gap entri di atas level A (ATR)',
         'shape_break_close_pos': 'Posisi close di range candle tembus (0 bawah, 1 atas)', 'shape_break_body': 'Badan candle tembus / range',
         'shape_bars_B_to_A': 'Candle dari B ke A', 'shape_bars_O_to_A': 'Candle dari O ke A', 'liq_log_adv20': 'Likuiditas (log nilai transaksi 20 hari)',
         'price_log': 'Level harga (log)', 'ihsg_vs_sma50': 'IHSG vs SMA 50 (%)', 'ihsg_vs_sma200': 'IHSG vs SMA 200 (%)',
         'ihsg_ret20': 'Return IHSG 20 hari (%)', 'ihsg_ret60': 'Return IHSG 60 hari (%)', 'cls': 'Urutan B/O/A'}
EXTRA = {'v2_structure': 'Struktur V2 (0 turun, 1 campur, 2 naik)', 'v2_high_class': 'Swing high V2 (1 HH, 0 LH)',
         'v2_low_class': 'Swing low V2 (1 HL, 0 LL)', 'div_bull_since': 'Candle sejak bull divergence', 'div_bear_since': 'Candle sejak bear divergence',
         'div_bull_30': 'Bull divergence dalam 30 candle', 'div_bear_30': 'Bear divergence dalam 30 candle',
         'close_vs_ema20_atr': 'Jarak close ke EMA 20 (ATR)', 'close_vs_ema50_atr': 'Jarak close ke EMA 50 (ATR)', 'close_vs_ema200_atr': 'Jarak close ke EMA 200 (ATR)'}


def name(f):
    if f in SHAPE: return SHAPE[f]
    m = re.match(r'^(?:(lower|higher)_|mkt_([A-Za-z0-9]+)_)?(1D|4h|1h|1W|D):(.*)$', f)
    pre, rest = '', f
    if m: pre, rest = (f'{m.group(2)} ' if m.group(2) else '') + TF[m.group(3)] + ': ', m.group(4)
    if rest.startswith('leg:'):
        _, col, kind = rest.split(':')
        return pre + f"selama kaki pullback, {name(col)} {'terendah' if kind == 'min' else 'tertinggi' if kind == 'max' else 'perubahan sejak Candle 1'}"
    if f.startswith('flowpath:'):
        col = f.split(':')[1]; extra = ' (perubahan 8 hari / nilai transaksi)' if f.endswith('delta8_adv') else ' (membaik/tidak, positif/negatif)'
        mk = re.match(r'^([^.\[]+(?:\[[^\]]*\])?)', col); k = mk.group(1); seat = re.search(r'\[(.*)\]', k)
        return f"Jalur flow {FLOW.get(k.split('[')[0], k)}{' ' + seat.group(1) if seat else ''}{extra}"
    if rest in EXTRA: return pre + EXTRA[rest]
    mm = re.match(r'^ma:(ema|sma)(\d+)_(above|dist_atr|slope5_atr)$', rest)
    if mm:
        what = {'above': 'close di atas', 'dist_atr': 'jarak close (ATR)', 'slope5_atr': 'kemiringan 5 candle (ATR)'}[mm.group(3)]
        return pre + f'{mm.group(1).upper()} {mm.group(2)}: {what}'
    mb = re.match(r'^([^.\[]+(?:\[[^\]]*\])?)\.(.*)$', rest)      # a key may carry [group.investor] before its output
    k, out = (mb.group(1), mb.group(2)) if mb else (rest, '')
    kb = k.split('[')[0]
    if kb.startswith('FL'):
        seat = re.search(r'\[(.*)\]', k)
        return pre + f"{FLOW.get(kb, kb)}{' ' + seat.group(1) if seat else ''} · {out}"
    if k in IND: return pre + f'{IND[k][0]} · {IND[k][1].get(out, out)}'
    return pre + rest
