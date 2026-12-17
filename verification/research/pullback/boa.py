"""B/O/A measurement on the TRAINING data (signals/pullback/README.md "Keluarga B/O/A"; the user 2026-12-17: "Yes ...
Sekarang kamu jalankan dulu pengukuran yang kamu tadi propose"). Every row from 2025-07-01 on (the locked final period,
signals/pullback/LOCK.json) is dropped before anything is read.
- events on the signal timeframe: B = Alpha Extract bull = 1; O = the first bar of each run of Alpha Volatile
  outside_down = 1; A = Alpha Price Action BUY break_a = 1 (its Candle 1 low the invalidation);
- a setup is a Candle A break on bar t with B and/or O at or before t within SPAN bars (the Candle A lookback, 30;
  the user 2026-12-17: B or O before A or on A's bar, A the trigger); classes are the order (ties written with '+'),
  'A only' the reference; one signal per Candle 1 (LOCK.json);
- entry at the open of t + 1 (the bar after A); outcome by LOCK.json (fail at the Candle 1 low, success at entry + 2R, expiry 20 / 30 / 35
  bars, the same bar both: fail, cost 0.4%); a gap through a level fills at the open;
- comparator (LOCK.json): 20 random bars per signal of the same stock and timeframe, same calendar quarter and daily trend
  state (the last completed daily close vs its SMA 50), not a setup bar, the same rules with the invalidation at the
  same distance in ATR(14);
- gates of the higher timeframe at t (1h: 4h and daily; 4h: daily; 1D: weekly from the daily bars), each at its last bar
  known by t (daily: the session before for intraday; weekly: the weeks before the signal's week; 4h for 1h: its close
  at open + 4h held to the session end of the market's IHSG calendar): close above EMA 20/50/100/200, and the same with
  a cross above within its last 5 bars; EMA as the Terminal seeds it (calc/indicators.ts ewm: the SMA of the first n).
Writes signals.csv, comparators summary per signal, and cells.csv (per timeframe x class x gate).
  python3 -I boa.py IND_DIR MARKET_DIR OUT_DIR"""
import glob, json, os, sys
import numpy as np
import pandas as pd

FINAL_START, SPAN, N_PA, K_CMP, SEED, COST = '2025-07-01', 30, 30, 20, 20261217, 0.004
EXPIRY = {'1D': 20, '4h': 30, '1h': 35}
# LOCK.json version 2 (the user 2026-12-17: "A"): works = the highest high within VIEW bars from the entry bar is >= 10%
# above the entry and >= 2x the fall below the entry before it; the 2R rules stay as the trading check
VIEW = {'1D': 60, '4h': 90, '1h': 140}
WORKS_RISE, WORKS_RATIO = 0.10, 2.0
WINDOW = {tf: max(EXPIRY[tf], VIEW[tf]) for tf in EXPIRY}   # bars after t a training signal needs


def works(H, L, t, entry, tf):
    """(works, rise, fall before the peak) of an entry at the open of t + 1"""
    h, l = H[t + 1:t + 1 + VIEW[tf]], L[t + 1:t + 1 + VIEW[tf]]
    pk = int(np.argmax(h)); rise = h[pk] / entry - 1; fall = max(0.0, 1 - l[:pk + 1].min() / entry)
    return bool(rise >= WORKS_RISE and rise >= WORKS_RATIO * fall), rise, fall
HORIZONS = {'1D': (5, 10, 20), '4h': (10, 20, 30), '1h': (7, 14, 35)}
EMAS = (20, 50, 100, 200)
HIGHER = {'1D': ('W',), '4h': ('D',), '1h': ('4h', 'D')}
COLS = ['key', 'open', 'high', 'low', 'close', 'atr.atr', 'alpha_extract.bull', 'alpha_volatile.outside_down',
        'price_action_buy.break_a', 'alpha_sma_band.sma']


def ema_edge(x, n):
    """calc/indicators.ts ema: null until n values, seeded with their mean (n equal values: that value), then prev + a(v - prev)"""
    out, a, prev, s, c = np.full(len(x), np.nan), 2 / (n + 1), None, 0.0, 0
    for i, v in enumerate(x):
        if np.isnan(v):
            if prev is None: s, c = 0.0, 0
            continue
        if prev is None:
            s += v; c += 1
            if c == n: prev = s / n; out[i] = prev
        else:
            prev = prev + a * (v - prev); out[i] = prev
    return out


def load(path):
    d = pd.read_csv(path, usecols=lambda c: c in COLS, low_memory=False)
    return d[d['key'] < FINAL_START].reset_index(drop=True)


def gates_of(close):
    """per bar of a higher timeframe: above EMA n, and above with a cross within the last 5 bars"""
    out = {}
    for n in EMAS:
        e = ema_edge(close, n)
        above = close > e
        crossed = np.zeros(len(close), bool)
        below = (close <= e) & ~np.isnan(e)
        for j in range(1, 6):
            if len(close) > j: crossed[j:] |= below[:-j]
        out[f'>EMA{n}'] = above & ~np.isnan(e)
        out[f'xEMA{n}'] = above & crossed & ~np.isnan(e)
    return out


def weekly(d1):
    k = pd.to_datetime(d1['key'])
    wk = (k.dt.isocalendar().year * 100 + k.dt.isocalendar().week).to_numpy()
    g = pd.DataFrame({'wk': wk, 'close': d1['close'].to_numpy()}).groupby('wk', sort=True)['close'].last()
    return g.index.to_numpy(), g.to_numpy(), wk


def session_end_map(market_dir):
    keys = [r[0] for r in json.load(open(f'{market_dir}/IHSG/i_1h.json'))['rows']]
    ends = {}
    for k in keys:
        c = (pd.Timestamp(k) + pd.Timedelta(minutes=60)).strftime('%Y-%m-%dT%H:%M')
        if ends.get(k[:10], '') < c: ends[k[:10]] = c
    return ends


def plus(k, minutes, ends):
    c = (pd.Timestamp(k) + pd.Timedelta(minutes=minutes)).strftime('%Y-%m-%dT%H:%M')
    e = ends.get(k[:10])
    return e if e is not None and e < c else c


def candle1(L, t):
    c1 = 1
    for i in range(2, N_PA + 1):
        if L[t - i] < L[t - c1]: c1 = i
    return c1


def walk(O, H, L, C, t, entry, cut, tf):
    """outcome of an entry at the open of t + 1 (LOCK.json)"""
    ex = EXPIRY[tf]; tgt = entry + 2 * (entry - cut)
    label, exit_px = 'expired', C[t + ex]
    for j in range(t + 1, t + ex + 1):
        if L[j] <= cut: label, exit_px = 'fail', min(O[j], cut) if j > t + 1 else min(O[j], cut); break
        if H[j] >= tgt: label, exit_px = 'success', max(O[j], tgt) if j > t + 1 else max(O[j], tgt); break
    fwd = [C[t + h] / entry - 1 - COST for h in HORIZONS[tf]]
    return label, exit_px / entry - 1 - COST, fwd


def setups(d, tf):
    """Setups on the Candle A breaks (the user 2026-12-17: "either B atau O harus terjadi dulu sebelum A... B/O terjadi
    bareng A. A yang jadi trigger utama. Stick with that dulu"): on a break bar t, the latest B and O at or before t within
    SPAN bars give its class (the order of B, O and A, ties on one bar written with '+'; B or O alone: B→A, B+A, O→A, O+A;
    neither: 'A only', the reference); one signal per Candle 1 (the first break of that pullback, LOCK.json); causal."""
    O_, H, L, C = (d[c].to_numpy(float) for c in ('open', 'high', 'low', 'close'))
    n = len(d); last_t = n - 1 - WINDOW[tf]
    bull = d['alpha_extract.bull'].fillna(0).to_numpy() == 1
    od = d['alpha_volatile.outside_down'].fillna(0).to_numpy() == 1
    first_o = od & ~np.r_[False, od[:-1]]
    brk = d['price_action_buy.break_a'].fillna(0).to_numpy() == 1
    brk[:N_PA] = False
    lastB = lastO = -10**9
    seen_c1, out, setup_bars = set(), [], set()
    for t in range(n):
        if bull[t]: lastB = t
        if first_o[t]: lastO = t
        if not brk[t] or t > last_t: continue
        c1 = candle1(L, t)
        if not any(H[t - i] > H[t - c1] for i in range(c1 + 1, N_PA + 1)) or (t - c1) in seen_c1: continue
        seen_c1.add(t - c1)
        hasB, hasO = t - lastB <= SPAN, t - lastO <= SPAN
        ev = [('A', t)] + ([('B', lastB)] if hasB else []) + ([('O', lastO)] if hasO else [])
        ev.sort(key=lambda e: (e[1], 'OBA'.index(e[0])))
        cls = ev[0][0]
        for (k0, t0), (k1, t1) in zip(ev, ev[1:]): cls += ('+' if t1 == t0 else '→') + k1
        if cls == 'A': cls = 'A only'
        setup_bars.add(t)
        out.append({'cls': cls, 't': t, 'tA': t, 'tB': lastB if hasB else -1, 'tO': lastO if hasO else -1, 'c1': c1,
                    'entry': O_[t + 1], 'cut': L[t - c1]})
    return out, setup_bars


def main(ind, market, outdir):
    os.makedirs(outdir, exist_ok=True)
    rng = np.random.default_rng(SEED)
    ends = session_end_map(market)
    rows = []
    for p in sorted(glob.glob(f'{ind}/*_1D.csv.gz')):
        tk = os.path.basename(p)[:-len('_1D.csv.gz')]
        d1 = load(p)
        if len(d1) <= N_PA + WINDOW['1D'] + 2: print(tk, 'no training data (listed later)'); continue
        dkeys = d1['key'].to_numpy()
        dtrend = (d1['close'] > d1['alpha_sma_band.sma']).to_numpy()
        gD = gates_of(d1['close'].to_numpy(float))
        wks, wclose, wk_of_day = weekly(d1)
        gW = gates_of(wclose)
        frames = {'1D': d1}
        for tf in ('4h', '1h'):
            f = f'{ind}/{tk}_{tf}.csv.gz'
            if os.path.exists(f): frames[tf] = load(f)
        g4 = None
        if '4h' in frames:
            k4 = frames['4h']['key'].to_numpy()
            known4 = np.array([plus(k, 240, ends) for k in k4])
            g4 = gates_of(frames['4h']['close'].to_numpy(float))
        for tf, d in frames.items():
            if len(d) <= N_PA + WINDOW[tf] + 2: continue
            keys = d['key'].to_numpy()
            O_, H, L, C = (d[c].to_numpy(float) for c in ('open', 'high', 'low', 'close'))
            atr = d['atr.atr'].to_numpy(float)
            # the daily bar known at each bar: the bar itself on 1D, the session before intraday
            day = np.array([k[:10] for k in keys])
            kd = np.searchsorted(dkeys, day, side='right' if tf == '1D' else 'left') - 1
            trend = np.where(kd >= 0, dtrend[np.clip(kd, 0, None)], False)
            # higher timeframe index per bar
            hidx = {}
            if tf == '1D':
                wk_day = wk_of_day[np.arange(len(d))]
                hidx['W'] = np.searchsorted(wks, wk_day, side='left') - 1          # the weeks before this one
            else:
                hidx['D'] = kd
                if tf == '1h' and g4 is not None:
                    close1 = np.array([plus(k, 60, ends) for k in keys])
                    hidx['4h'] = np.searchsorted(known4, close1, side='right') - 1
            gsrc = {'W': gW, 'D': gD, '4h': g4}
            sigs, setup_bars = setups(d, tf)
            if not sigs: continue
            quarter = np.array([k[:4] + str((int(k[5:7]) - 1) // 3) for k in keys])
            last_t = len(d) - 1 - WINDOW[tf]
            ok = np.array([i >= N_PA and i <= last_t and i not in setup_bars and np.isfinite(atr[i]) and atr[i] > 0 for i in range(len(d))])
            pools = {}
            for i in np.flatnonzero(ok): pools.setdefault((quarter[i], bool(trend[i])), []).append(i)
            for s in sigs:
                t = s['t']
                row = {'ticker': tk, 'tf': tf, 'key': keys[t], **s, 'atr': atr[t], 'trend': bool(trend[t])}
                row['not_entered'] = int(s['entry'] <= s['cut'])
                for h in HIGHER[tf]:
                    k = hidx[h][t]
                    for gname, arr in gsrc[h].items(): row[f'{h}{gname}'] = bool(k >= 0 and arr[k])
                if not row['not_entered']:
                    lab, ret, fwd = walk(O_, H, L, C, t, s['entry'], s['cut'], tf)
                    wk, rise, fall = works(H, L, t, s['entry'], tf)
                    row.update(label=lab, ret=ret, works=int(wk), rise=rise, fall=fall, **{f'fwd{j}': v for j, v in enumerate(fwd)})
                    r_atr = (s['entry'] - s['cut']) / atr[t] if np.isfinite(atr[t]) and atr[t] > 0 else np.nan
                    pool = pools.get((quarter[t], bool(trend[t])), [])
                    if pool and np.isfinite(r_atr):
                        pick = rng.choice(pool, size=K_CMP, replace=len(pool) < K_CMP)
                        cl, cr, cf, cw = [], [], [], []
                        for i in pick:
                            e = O_[i + 1]; cut = e - r_atr * atr[i]
                            lab_i, ret_i, fwd_i = walk(O_, H, L, C, i, e, cut, tf)
                            cl.append(lab_i == 'success'); cr.append(ret_i); cf.append(fwd_i); cw.append(works(H, L, i, e, tf)[0])
                        row.update(c_success=float(np.mean(cl)), c_ret=float(np.mean(cr)), c_works=float(np.mean(cw)),
                                   **{f'c_fwd{j}': float(v) for j, v in enumerate(np.mean(cf, axis=0))})
                rows.append(row)
        print(tk, len(rows), flush=True)
    sig = pd.DataFrame(rows)
    sig.to_csv(f'{outdir}/signals.csv', index=False)
    return sig


if __name__ == '__main__':
    main(*sys.argv[1:4])
