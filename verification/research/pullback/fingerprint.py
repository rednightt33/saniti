"""Fingerprints of the B/O/A signals (the user 2026-12-17: "Yes, kita lanjut cari lagi finger print. Dengan catatan kita
harus perhatikan apakah di setiap sampling yang kamu kasih ada bool divergence, dan bagaimana the structure, apakah dia
downtrend apa uptrend. Konstelasinya di time frame yang lebih kecil dan lebih besar seperti apa ... kamu bisa lihat ke alpha
price structure indicator ... Ini hanya salah satu advice on top of bunch of indicator that you capture the fingerprint
from"). Training data only (boa.py's signals; every indicator file cut before 2025-07-01).
Per signal, on its bar t (only data known then):
- every indicator output of its timeframe, put on a scale comparable across stocks by its registry unit (price levels:
  distance to the close in ATR; price differences: in ATR; volumes: over their 20-bar mean; cumulative series: 20-bar
  change over its 120-bar standard deviation; the rest as they are);
- price structure: Alpha Bullish Price Structure (structure 2 bullish HH+HL / 0 bearish LH+LL / 1 mixed, high_class,
  low_class) and the same classes from Alpha Price Structure V2's confirmed swings; Alpha Divergence: bars since the last
  bull / bear divergence and a flag within 30 bars;
- the constellation: the same structure, divergence and a set of trend and oscillator states on the other timeframes,
  each at its last bar known at t (weekly: the weeks before t's week; daily for 4h / 1h: the session before; 4h for 1h: its
  close known; lower timeframes of a daily signal: the last bar of that day);
- the setup's shape (R, depth, leg lengths, gap, break candle, bars from B and O to A, the order), the broker flow of the
  daily bar known (the day itself for 1D, the session before intraday), liquidity, and the IHSG.
Then per timeframe, over the signals with B or O: every feature in quintiles (a categorical one by level), per group the
works share, the comparator's and the points above it; the effect (the points above the comparator of the top group
minus those of the bottom group, a z test);
its sign per sub-period, per liquidity half and on the other timeframes; Benjamini-Hochberg over all tests (the number of
trials). Writes features.parquet-free CSVs: features_<tf>.csv.gz, groups.csv, effects.csv.
  python3 -I fingerprint.py IND_DIR MARKET_DIR SIGNALS_CSV OUT_DIR"""
import glob, json, math, os, sys
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import numpy as np
import pandas as pd
from boa import ema_edge, FINAL_START, N_PA

HERE = os.path.dirname(os.path.abspath(__file__))
REG = json.load(open(os.path.join(HERE, '../../../apps/edge-bff/terminal/src/data/indRegistry.json')))
FREG = json.load(open(os.path.join(HERE, '../../../apps/edge-bff/terminal/src/data/flowRegistry.json')))
FREG = FREG['indicators'] if isinstance(FREG, dict) else FREG
UNIT = {r['key']: r.get('unit', '') for r in REG}
FUNIT = {r['id']: str(r.get('unit', '')) for r in FREG}
PRICE_UNITS = {'price'}
DIFF_UNITS = {'price_difference', 'price_difference_nonnegative'}
VOL_UNITS = {'raw_volume', 'volume_derived', 'price_times_volume'}
CUM_UNITS = {'index_cumulative', 'cumulative_volume', 'cumulative_price_weighted_volume', 'cumulative_volume_weighted'}
PERIODS = {'1D': [('2018', '2020-12-31'), ('2021', '2022-12-31'), ('2023', '2025-06-30')],
           '4h': [('2020', '2021-12-31'), ('2022', '2023-12-31'), ('2024', '2025-06-30')],
           '1h': [('2023', '2023-12-31'), ('2024', '2024-12-31'), ('2025', '2025-06-30')]}
OTHER = {'1D': {'lower': ['4h', '1h'], 'higher': ['1W']}, '4h': {'lower': ['1h'], 'higher': ['1D', '1W']},
         '1h': {'lower': [], 'higher': ['4h', '1D', '1W']}}
# the constellation read on the other timeframes (the user's structure and divergence, and trend / oscillator states)
CONST = ['alpha_price_structure.structure', 'alpha_price_structure.high_class', 'alpha_price_structure.low_class',
         'alpha_extract.positive', 'alpha_extract.bdo', 'alpha_volatile.decile', 'alpha_volatile.direction', 'alpha_stochastic.wt1',
         'rsi.rsi', 'adx.adx', 'supertrend.direction', 'alpha_sma_band.distance_pct']


def load(path):
    d = pd.read_csv(path, low_memory=False)
    return d[d['key'] < FINAL_START].reset_index(drop=True)


def unit_of(col):
    k = col.split('.')[0]
    if k.startswith('FL'): return 'flow:' + FUNIT.get(k.split('[')[0], '')
    return UNIT.get(k, '')


# which columns are price levels, decided once per timeframe and column over every stock (decide_price_levels): a choice
# made per stock let one column hold ATR distances for some stocks and raw prices for others (found 2026-12-18 in the H1a
# drill-down: a weekly swing low read "<= 643")
PRICE_LEVEL = {}
# the final test reads the price files in full; the scaling decisions made on a stock's own series (enough values, a code of at
# most 6 levels, a price level not decided globally, the oscillators of the leg) are then made on its rows before
# DECIDE_BEFORE, as the training run made them on its cut files (final_test.py; found 2026-12-18 when a short-history stock's
# swing high read 9800 in training and 3.05 ATR rebuilt). None: the whole series read (the training run).
DECIDE_BEFORE = None
OWN_DECISION = set()          # stocks without rows before DECIDE_BEFORE: their own series decides


def decide_rows(d, tf=None):
    if DECIDE_BEFORE is None: return np.ones(len(d), bool)
    m = (d['key'] < DECIDE_BEFORE).to_numpy()
    if not m.any(): OWN_DECISION.add(tf); return np.ones(len(d), bool)
    return m


def is_price_level(v, C):
    ok = v.notna() & C.notna() & (C > 0)
    if ok.sum() < 30 or v[ok].nunique() <= 6: return None
    ratio = (v[ok].abs() / C[ok]).median()
    return bool(0.5 <= ratio <= 2 and np.corrcoef(v[ok], C[ok])[0, 1] > 0.8)


def decide_price_levels(ind, tickers):
    """per timeframe and column: a price level when the test above holds for most stocks"""
    votes = {}
    for tk in tickers:
        for tf in ('1D', '4h', '1h', '1W'):
            p = f'{ind}/{tk}_{tf}.csv.gz'
            if not os.path.exists(p): continue
            d = load(p)
            if len(d) < 60: continue
            C = d['close'].astype(float)
            for c in d.columns[6:]:
                r = is_price_level(pd.to_numeric(d[c], errors='coerce'), C)
                if r is not None: votes.setdefault((tf, c), []).append(r)
    PRICE_LEVEL.clear()
    PRICE_LEVEL.update({k: sum(v) > len(v) / 2 for k, v in votes.items()})
    print('price-level columns:', {tf: sum(1 for (t, c), b in PRICE_LEVEL.items() if t == tf and b) for tf in ('1D', '4h', '1h', '1W')}, flush=True)


def normalize(d, tf=None):
    """every indicator column on a scale comparable across stocks; which scale is derived from the column's own values and
    its registry unit, so a new indicator is covered: a price level (its values near the close and moving with it,
    whatever the indicator's unit: a swing low of Alpha Divergence as an SMA): distance to the close in ATR; a price
    difference (unit price_difference*): in ATR; volumes (raw_volume, volume_derived, price_times_volume): over their
    20-bar mean; cumulative series: 20-bar change over the 120-bar standard deviation; Flow rupiah: over the 20-day
    average value; Flow lots: over the 20-bar mean volume; flags, codes, oscillators, percents and ratios as they are"""
    out = {}
    dm = decide_rows(d, tf)
    C = d['close'].astype(float); atr = d['atr.atr'].astype(float).replace(0, np.nan)
    vol20 = d['volume'].astype(float).rolling(20).mean()
    adv20 = (d['close'] * d['volume']).astype(float).rolling(20).mean()
    for c in d.columns[6:]:
        v = pd.to_numeric(d[c], errors='coerce'); vd = v[dm]
        if vd.notna().sum() < 30: continue
        u = unit_of(c)
        if vd.dropna().nunique() <= 6: out[c] = v; continue
        price_level = PRICE_LEVEL.get((tf, c)) if (tf, c) in PRICE_LEVEL else is_price_level(vd, C[dm])
        if price_level: out[c] = (v - C) / atr
        elif u in DIFF_UNITS: out[c] = v / atr
        elif u in VOL_UNITS: out[c] = v / v.abs().rolling(20).mean().replace(0, np.nan)
        elif u in CUM_UNITS: out[c] = (v - v.shift(20)) / v.rolling(120).std().replace(0, np.nan)
        elif u == 'flow:IDR': out[c] = v / adv20.replace(0, np.nan)
        elif u == 'flow:lot': out[c] = v * 100 / vol20.replace(0, np.nan)
        else: out[c] = v
    return pd.DataFrame(out)


def structure_v2(d):
    """HH/LH and HL/LL from Alpha Price Structure V2's confirmed swings (the last confirmed level against the one before)"""
    res = {}
    for side, cls in (('high', 'v2_high_class'), ('low', 'v2_low_class')):
        s = pd.to_numeric(d[f'alpha_price_structure_v2.swing_{side}'], errors='coerce').to_numpy(float)
        out, prev, last = np.full(len(s), np.nan), np.nan, np.nan
        for i, x in enumerate(s):
            if not np.isnan(x) and x != last:
                prev, last = last, x
            if not np.isnan(prev) and not np.isnan(last): out[i] = 1.0 if last > prev else 0.0
        res[cls] = out
    hi, lo = res['v2_high_class'], res['v2_low_class']
    res['v2_structure'] = np.where(np.isnan(hi) | np.isnan(lo), np.nan, np.where((hi == 1) & (lo == 1), 2, np.where((hi == 0) & (lo == 0), 0, 1)))
    return pd.DataFrame(res)


def since(flag, cap=60):
    out, last = np.full(len(flag), float(cap)), -10**9
    for i, f in enumerate(flag):
        if f == 1: last = i
        out[i] = min(cap, i - last)
    return out


MA_LENGTHS = (9, 10, 13, 20, 21, 26, 34, 50, 55, 89, 100, 144, 150, 200, 250)
# oscillator-like units of the registry: their lowest and highest value during the pullback leg are read too
OSC_UNITS = {'oscillator', 'index_0_100', 'index_minus100_0', 'index_minus100_100', 'percent_signed', 'ratio_signed'}


def ema_fast(x, n):
    """the Terminal's EMA (calc/indicators.ts ewm: the mean of the first n values as the seed, then prev + a(v - prev)) by a
    linear filter; the Python loop ema_edge where the series has a gap"""
    from scipy.signal import lfilter
    x = np.asarray(x, float)
    if np.isnan(x).any() or len(x) < n: return ema_edge(x, n)
    a = 2 / (n + 1); out = np.full(len(x), np.nan); out[n - 1] = x[:n].mean()
    if len(x) > n:
        y, _ = lfilter([a], [1, -(1 - a)], x[n:], zi=[(1 - a) * out[n - 1]])
        out[n:] = y
    return out


def tf_table(path):
    d = load(path)
    if not len(d): return None, None
    n = normalize(d, os.path.basename(path).rsplit('_', 1)[1].split('.')[0])
    s2 = structure_v2(d)
    for k in ('bull', 'bear'):
        f = pd.to_numeric(d[f'alpha_divergence.{k}_div'], errors='coerce').fillna(0).to_numpy()
        n[f'div_{k}_since'] = since(f); n[f'div_{k}_30'] = (n[f'div_{k}_since'] <= 30).astype(float)
    for c in s2.columns: n[c] = s2[c].to_numpy()
    # the moving-average grid (the user 2026-12-17: "untuk memfilter tren semua level EMA sudah dicoba. Misalkan yang common
    # 250 ataupun 26 across time frame"; "Sisir ulang dulu baru setup candidate"): EMA and SMA of the close, each length:
    # close above it, its distance in ATR, and its slope over 5 bars in ATR; EMA seeded as the Terminal seeds it
    C = d['close'].to_numpy(float); atr = d['atr.atr'].replace(0, np.nan).to_numpy(float)
    grid = {}
    for L in MA_LENGTHS:
        for kind, m in (('ema', ema_fast(C, L)), ('sma', pd.Series(C).rolling(L).mean().to_numpy())):
            grid[f'ma:{kind}{L}_above'] = np.where(np.isnan(m), np.nan, (C > m).astype(float))
            grid[f'ma:{kind}{L}_dist_atr'] = (C - m) / atr
            grid[f'ma:{kind}{L}_slope5_atr'] = (m - np.r_[np.full(5, np.nan), m[:-5]]) / atr
    n = pd.concat([n, pd.DataFrame(grid)], axis=1)
    return d, n


def known_index(keys_other, tf_other, keys_sig, tf_sig, market_ends=None):
    """per signal bar, the index of the other timeframe's last bar known at its close"""
    ks = np.asarray(keys_sig)
    if tf_other == '1W':
        mon = (pd.to_datetime(pd.Series(ks).str[:10]) - pd.to_timedelta(pd.to_datetime(pd.Series(ks).str[:10]).dt.day_of_week, unit='D')).dt.strftime('%Y-%m-%d').to_numpy()
        return np.searchsorted(np.asarray(keys_other), mon, side='left') - 1
    if tf_other == '1D':
        return np.searchsorted(np.asarray(keys_other), pd.Series(ks).str[:10].to_numpy(), side='right' if tf_sig == '1D' else 'left') - 1
    if tf_sig == '1D':   # a lower timeframe of a daily signal: the day's last bar (known by the day's close)
        return np.searchsorted(np.asarray(keys_other), np.array([k[:10] + '~' for k in ks]), side='right') - 1
    # intraday from intraday: the other bar's close (open + its length, held to the session end) at or before this close
    mins = {'1h': 60, '4h': 240}
    def close_key(k, m):
        c = (pd.Timestamp(k) + pd.Timedelta(minutes=m)).strftime('%Y-%m-%dT%H:%M'); e = market_ends.get(k[:10])
        return e if e is not None and e < c else c
    ko = np.array([close_key(k, mins[tf_other]) for k in keys_other]); kc = np.array([close_key(k, mins[tf_sig]) for k in ks])
    return np.searchsorted(ko, kc, side='right') - 1


def session_ends(market):
    keys = [r[0] for r in json.load(open(f'{market}/IHSG/i_1h.json'))['rows']]
    ends = {}
    for k in keys:
        c = (pd.Timestamp(k) + pd.Timedelta(minutes=60)).strftime('%Y-%m-%dT%H:%M')
        if ends.get(k[:10], '') < c: ends[k[:10]] = c
    return ends


def ihsg(market):
    rows = json.load(open(f'{market}/IHSG/d1.json'))['rows']
    d = pd.DataFrame(rows, columns=['key', 'open', 'high', 'low', 'close', 'volume'])
    c = d['close'].astype(float)
    return pd.DataFrame({'key': d['key'], 'ihsg_vs_sma50': 100 * (c / c.rolling(50).mean() - 1), 'ihsg_vs_sma200': 100 * (c / c.rolling(200).mean() - 1),
                         'ihsg_ret20': 100 * (c / c.shift(20) - 1), 'ihsg_ret60': 100 * (c / c.shift(60) - 1)})


# the market's constellation (the user 2026-12-18: "include konstelasi IHSG accross timeframe, diatas atau dibawah EMA
# tertentu"; "B": every EDGE indicator and the moving-average grid): every index whose indicator files lie in MARKET_IND
# (<NAME>_<tf>.csv.gz, computed by compute_all.ts as a stock is), each timeframe at its last bar known at the signal's close,
# in columns mkt_<NAME>_<tf>:<column>. An index added to the folder (a sector index, later macro series) enters without a
# change here.
MARKET_IND = os.environ.get('MARKET_IND')


def market_tables(folder=None):
    folder = folder or MARKET_IND
    out = {}
    if not folder: return out
    for p in sorted(glob.glob(f'{folder}/*_*.csv.gz')):
        nm, tf = os.path.basename(p)[:-len('.csv.gz')].rsplit('_', 1)
        out[(nm, tf)] = tf_table(p)
    return out


def market_columns(mkt, keys, tf_sig, ends):
    """per signal (its bar key on tf_sig), every column of every index table at the index bar known by the signal's close"""
    cols = []
    for (nm, o), (od, on) in sorted(mkt.items()):
        if od is None: continue
        ki = known_index(od['key'].to_numpy(), o, keys, tf_sig, ends)
        oc = on[[c for c in on.columns if not c.startswith('FL')]].iloc[np.clip(ki, 0, None)].reset_index(drop=True).add_prefix(f'mkt_{nm}_{o}:')
        oc[ki < 0] = np.nan
        cols.append(oc)
    return pd.concat(cols, axis=1) if cols else pd.DataFrame(index=range(len(keys)))


def build(ind, market, sig):
    ends, ih = session_ends(market), ihsg(market)
    decide_price_levels(ind, sorted(sig['ticker'].unique()))
    mkt = market_tables()
    rows = []
    for tk, gt in sig.groupby('ticker'):
        tabs = {}
        for tf in ('1D', '4h', '1h', '1W'):
            p = f'{ind}/{tk}_{tf}.csv.gz'
            if os.path.exists(p): tabs[tf] = tf_table(p)
        if '1D' not in tabs or tabs['1D'][0] is None: continue
        d1 = tabs['1D'][0]
        adv20 = (d1['close'] * d1['volume']).astype(float).rolling(20).mean().to_numpy()
        flow_cols = [c for c in tabs['1D'][1].columns if c.startswith('FL')]
        for tf, g in gt.groupby('tf'):
            d, n = tabs[tf]
            t = g['t'].to_numpy(int)
            f = n.iloc[t].reset_index(drop=True).add_prefix(f'{tf}:')
            f = f[[c for c in f.columns if not c.split(':', 1)[1].startswith('FL')]]
            keys = d['key'].to_numpy()[t]
            # the daily bar known: flow, liquidity, IHSG
            kd = known_index(d1['key'].to_numpy(), '1D', keys, tf)
            ok = kd >= 0
            fl = tabs['1D'][1][flow_cols].iloc[np.clip(kd, 0, None)].reset_index(drop=True).add_prefix('D:')
            fl[~ok] = np.nan
            f = pd.concat([f, fl], axis=1)
            f['liq_log_adv20'] = np.where(ok, np.log10(np.maximum(adv20[np.clip(kd, 0, None)], 1)), np.nan)
            # the flow's path into Candle A (the user 2026-12-17: "perhatikan indikator institutional versus individual FL.
            # Perhatikan value tersebut ketika di posisi candle A dan bandingkan dengan value sebelum candle A ... -40 ...
            # 5 candle sebelumnya adalah minus 45 ... value sebelumnya ternyata -50 artinya ada perbaikan dr sisi flow juga /
            # bisa juga kebaikan kalo ternyata sudah diatas: value candle A 20, 5 candle sblm A 15, 8 candle sblm A 10"):
            # on the daily bar known at A (the day itself for 1D, the session before intraday) against 5 and 8 daily bars
            # before; FL34 Institutional vs Retail Net, and Broker Strength (FL56, its four seats) the same way
            for fc in [c for c in d1.columns if c in ('FL34.value', 'FL56.value') or c.startswith('FL56[')]:
                raw = pd.to_numeric(d1[fc], errors='coerce').to_numpy(float)
                k0 = np.clip(kd, 0, None); k5 = kd - 5; k8 = kd - 8
                v0 = raw[k0]; v5 = np.where(k5 >= 0, raw[np.clip(k5, 0, None)], np.nan); v8 = np.where(k8 >= 0, raw[np.clip(k8, 0, None)], np.nan)
                up = (v0 > v5) & (v5 > v8)
                lab = np.where(np.isnan(v0) | np.isnan(v5) | np.isnan(v8) | ~ok, None,
                               np.where(up, np.where(v0 >= 0, 'membaik_positif', 'membaik_negatif'), np.where(v0 >= 0, 'tidak_membaik_positif', 'tidak_membaik_negatif')))
                f[f'flowpath:{fc}'] = lab
                f[f'flowpath:{fc}:delta8_adv'] = np.where(ok, (v0 - v8) / np.maximum(adv20[k0], 1), np.nan)
            f['price_log'] = np.log10(d['close'].to_numpy(float)[t])
            if mkt: f = pd.concat([f, market_columns(mkt, keys, tf, ends)], axis=1)
            ihk = np.searchsorted(ih['key'].to_numpy(), d1['key'].to_numpy()[np.clip(kd, 0, None)], side='right') - 1
            for c in ('ihsg_vs_sma50', 'ihsg_vs_sma200', 'ihsg_ret20', 'ihsg_ret60'): f[c] = np.where(ok, ih[c].to_numpy()[ihk], np.nan)
            # the constellation on the other timeframes
            for side in ('lower', 'higher'):
                for o in OTHER[tf][side]:
                    if o not in tabs or tabs[o][0] is None: continue
                    od, on = tabs[o]
                    ki = known_index(od['key'].to_numpy(), o, keys, tf, ends)
                    # every column of the other timeframe (the full sweep), its flow aside (daily flow is read once, above)
                    want = [c for c in on.columns if not c.startswith('FL')]
                    oc = on[want].iloc[np.clip(ki, 0, None)].reset_index(drop=True).add_prefix(f'{side}_{o}:')
                    oc[ki < 0] = np.nan
                    f = pd.concat([f, oc], axis=1)
            # the setup's shape
            H, L, O_, C = (d[c].to_numpy(float) for c in ('high', 'low', 'open', 'close'))
            atr = d['atr.atr'].to_numpy(float)[t]
            a = np.array([next((i for i in range(c1 + 1, N_PA + 1) if H[tt - i] > H[tt - c1]), c1 + 1) for tt, c1 in zip(t, g['c1'].astype(int))])
            # oscillators during the pullback leg (bars t - a .. t): lowest, highest, and the change from Candle 1 to the break
            leg = {}
            dm = decide_rows(d, tf)
            for c in [c for c in n.columns if UNIT.get(c.split('.')[0], '') in OSC_UNITS and n[c][dm].dropna().nunique() > 6]:
                v = n[c].to_numpy(float)
                leg[f'leg:{c}:min'] = [np.nanmin(v[tt - aa:tt + 1]) if np.isfinite(v[tt - aa:tt + 1]).any() else np.nan for tt, aa in zip(t, a)]
                leg[f'leg:{c}:max'] = [np.nanmax(v[tt - aa:tt + 1]) if np.isfinite(v[tt - aa:tt + 1]).any() else np.nan for tt, aa in zip(t, a)]
                leg[f'leg:{c}:from_c1'] = v[t] - v[t - g['c1'].to_numpy(int)]
            f = pd.concat([f, pd.DataFrame(leg)], axis=1)
            entry, cut = g['entry'].to_numpy(float), g['cut'].to_numpy(float)
            f['shape_R_pct'] = 100 * (entry - cut) / entry
            f['shape_R_atr'] = (entry - cut) / atr
            f['shape_depth_atr'] = (H[t - a] - cut) / atr
            f['shape_bars_A_to_1'] = a - g['c1'].to_numpy(int)
            f['shape_bars_1_to_break'] = g['c1'].to_numpy(int)
            f['shape_gap_atr'] = (entry - H[t - a]) / atr
            rng = np.maximum(H[t] - L[t], 1e-9)
            f['shape_break_close_pos'] = (C[t] - L[t]) / rng
            f['shape_break_body'] = np.abs(C[t] - O_[t]) / rng
            f['shape_bars_B_to_A'] = np.where(g['tB'].to_numpy() >= 0, t - g['tB'].to_numpy(), np.nan)
            f['shape_bars_O_to_A'] = np.where(g['tO'].to_numpy() >= 0, t - g['tO'].to_numpy(), np.nan)
            f['cls'] = g['cls'].to_numpy()
            for c in [c for c in g.columns if 'EMA' in c]: f[f'gate:{c}'] = g[c].astype(str).to_numpy()
            for c in ('ticker', 'tf', 'key', 'works', 'c_works', 'label', 'ret', 'c_ret') + (('c2_works', 'c2_level') if 'c2_works' in g.columns else ()): f[f'_{c}'] = g[c].to_numpy()
            rows.append(f)
        print(tk, flush=True)
    return pd.concat(rows, ignore_index=True)


def z_two(p1, n1, p2, n2):
    p = (p1 * n1 + p2 * n2) / (n1 + n2)
    se = math.sqrt(max(p * (1 - p) * (1 / n1 + 1 / n2), 1e-12))
    return (p1 - p2) / se


def bh(p):
    p = np.asarray(p, float); m = len(p); order = np.argsort(p); q = np.empty(m); prev = 1.0
    for rank, i in reversed(list(enumerate(order, 1))):
        prev = min(prev, p[i] * m / rank); q[i] = prev
    return q


def groups_of(x):
    x = pd.Series(x)
    if x.dropna().nunique() <= 6 or x.dtype == object: return x.astype(str).where(x.notna(), None), True
    try: return pd.qcut(x.rank(method='first'), 5, labels=['Q1', 'Q2', 'Q3', 'Q4', 'Q5']).astype(str).where(x.notna(), None), False
    except ValueError: return None, False


CMPCOL = '_' + os.environ.get('CMP', 'c_works')


def analyse(F, out):
    eff, grp = [], []
    for tf, A in F.groupby('_tf'):
        A = A[A['cls'] != 'A only'].copy()          # the B/O/A signals (B or O before or on A)
        A = A[A[CMPCOL].notna()]
        A['_c_works'] = A[CMPCOL]
        A['_d'] = A['_works'] - A['_c_works']
        liq_med = A['liq_log_adv20'].median()
        feats = [c for c in A.columns if not c.startswith('_')]
        for c in feats:
            gser, cat = groups_of(A[c])
            if gser is None: continue
            A['_g'] = gser
            st = A.groupby('_g').agg(n=('_works', 'size'), works=('_works', 'mean'), cmp=('_c_works', 'mean'), d=('_d', 'mean'), dv=('_d', 'var')).reset_index()
            st = st[st['n'] >= 30]
            if len(st) < 2: continue
            for r in st.itertuples(): grp.append({'tf': tf, 'feature': c, 'group': r._1, 'n': r.n, 'works%': 100 * r.works, 'cmp_works%': 100 * r.cmp, 'd_pp': 100 * (r.works - r.cmp)})
            # the effect is read on the points above the matched random entries of the same stock (works minus the
            # comparator), not on the works share itself: a 10% rise is easier on a volatile stock, which the comparator
            # of that stock carries too (a feature that only marks volatile stocks has no effect here)
            if cat: top, bot = st.loc[st['d'].idxmax()], st.loc[st['d'].idxmin()]
            else:
                if not {'Q1', 'Q5'} <= set(st['_g']): continue
                top, bot = st[st['_g'] == 'Q5'].iloc[0], st[st['_g'] == 'Q1'].iloc[0]
            effect = top['d'] - bot['d']
            z = effect / math.sqrt(max(top['dv'] / top['n'] + bot['dv'] / bot['n'], 1e-12))
            signs = []
            for start, end in PERIODS[tf]:
                sub = A[(A['_key'].str[:10] >= start) & (A['_key'].str[:10] <= end)]
                a1, b1 = sub[sub['_g'] == top['_g']]['_d'], sub[sub['_g'] == bot['_g']]['_d']
                if len(a1) >= 10 and len(b1) >= 10: signs.append(np.sign(a1.mean() - b1.mean()) == np.sign(effect))
            liq = []
            for half in (A['liq_log_adv20'] >= liq_med, A['liq_log_adv20'] < liq_med):
                sub = A[half]
                a1, b1 = sub[sub['_g'] == top['_g']]['_d'], sub[sub['_g'] == bot['_g']]['_d']
                if len(a1) >= 10 and len(b1) >= 10: liq.append(np.sign(a1.mean() - b1.mean()) == np.sign(effect))
            eff.append({'tf': tf, 'feature': c, 'categorical': cat, 'top': top['_g'], 'bottom': bot['_g'], 'n_top': int(top['n']), 'n_bottom': int(bot['n']),
                        'works_top%': 100 * top['works'], 'works_bottom%': 100 * bot['works'], 'effect_pp': 100 * effect,
                        'd_top_pp': 100 * (top['works'] - top['cmp']), 'd_bottom_pp': 100 * (bot['works'] - bot['cmp']),
                        'z': z, 'p': math.erfc(abs(z) / math.sqrt(2)), 'periods_same': f'{sum(signs)}/{len(signs)}', 'liquidity_same': f'{sum(liq)}/{len(liq)}'})
    E = pd.DataFrame(eff)
    E['q'] = bh(E['p'].values)
    # the same feature's direction on the other timeframes (a numeric feature: Q5 vs Q1)
    base = E.assign(name=E['feature'].str.replace(r'^(1D|4h|1h):', 'X:', regex=True))
    E['tfs_same'] = [f"{int(sum(np.sign(o.effect_pp) == np.sign(r.effect_pp) for o in base[(base.name == bn) & (base.tf != r.tf) & (~base.categorical)].itertuples()))}/"
                     f"{int(((base.name == bn) & (base.tf != r.tf) & (~base.categorical)).sum())}"
                     if not r.categorical else '-' for r, bn in zip(E.itertuples(), base['name'])]
    tag = '' if CMPCOL == '_c_works' else '_' + CMPCOL[1:]
    E.to_csv(f'{out}/effects{tag}.csv', index=False)
    pd.DataFrame(grp).to_csv(f'{out}/groups{tag}.csv', index=False)
    return E


if __name__ == '__main__':
    ind, market, signals, out = sys.argv[1:5]
    os.makedirs(out, exist_ok=True)
    if os.environ.get('REUSE'):     # the analysis again on the features already written
        F = pd.concat([pd.read_csv(f, low_memory=False) for f in sorted(glob.glob(f'{out}/features_*.csv.gz'))], ignore_index=True)
    else:
        sig = pd.read_csv(signals, low_memory=False)
        sig = sig[(sig['not_entered'] == 0) & sig['c_works'].notna()]
        F = build(ind, market, sig)
        for tf, g in F.groupby('_tf'): g.to_csv(f'{out}/features_{tf}.csv.gz', index=False)
    E = analyse(F, out)
    print(f'signals with B or O: {(F["cls"] != "A only").sum()}; tests (features x timeframes): {len(E)}; q <= 0.10: {(E.q <= 0.10).sum()}')
