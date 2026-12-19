"""The handoff of a drilled setup to another AI (the user 2026-12-19: "Oke coba kirim handoffnya, ini nanti akan jadikan based pembuatan
710 signal, jadi kriteria kondisi harus cukup as clear as possible. Kasih juga result2 lengkap yang tadi sempat dikirim dalam 1 bundle
saja"). Every definition is derived from the code and the frozen files that produced the results, so the spec says what was computed:
- spec JSON: the setup (trigger, entry, exits, costs, sizing), the data and its calendar, how every timeframe and index is read at a
  signal, the scaling of every indicator column, the definition of every feature a condition uses (registry name, output, meaning,
  parameters, unit, scaling, the bar read), and every family that passed the quality step: its leader (the signal to build), its
  members, each condition exactly (feature, operator, threshold, or a value range with its bounds), with all measures and tests;
- conditions CSV: one row per condition of the leaders (aggregates only);
- test vectors (outside Git: they hold stocks and dates): every signal of the setup with its entry, stop, target and outcome, the signals each
  family selects, and the value of every condition feature on every signal, so an implementation can be checked number by number.
  python3 -I handoff.py DICT_DIR IND_DIR DRILL_JSON[,DRILL_JSON...] LOCK_JSON SPEC_DIR VECTOR_DIR"""
import json, os, re, sys
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import numpy as np
import pandas as pd
import fingerprint as fpm
from names import name, IND, FLOW
from dictionary import details_of

out, ind, drill_specs, lock_path, spec_dir, vec_dir = sys.argv[1], sys.argv[2], sys.argv[3].split(','), sys.argv[4], sys.argv[5], sys.argv[6]
drills = [x.partition(':')[0] for x in drill_specs]; models = [x.partition(':')[2] or None for x in drill_specs]   # DRILL_JSON[:MODEL_JSON]
# the setup handed off (default H1a): its name, the tag of its files, the user's words for this handoff; its own conditions are read
# from candidates.py (each condition says its feature, operator and value), so any setup is handed off without writing them here
SETUP = os.environ.get('SETUP', 'H1a'); TAG = os.environ.get('SETUP_TAG', SETUP.replace('+', '_plus'))
from candidates import all_setups, spec_of
_, SETUP_TF, SETUP_NAME, _conds = next(c for c in all_setups() if c[0] == SETUP)
SETUP_CONDS = [spec_of(c) for c in _conds]
DECIDE_BEFORE = '2025-07-01'     # final_test.features_of: each stock's scaling decided on its rows before this date (fingerprint.DECIDE_BEFORE)
DECISION = os.environ.get('SETUP_DECISION', '"Oke coba kirim handoffnya, ini nanti akan jadikan based pembuatan 710 signal, jadi kriteria kondisi harus cukup as clear as possible" (2026-12-19)')
os.makedirs(spec_dir, exist_ok=True); os.makedirs(vec_dir, exist_ok=True)
HERE = os.path.dirname(os.path.abspath(__file__))
REG = {r['key']: r for r in json.load(open(os.path.join(HERE, '../../../apps/edge-bff/terminal/src/data/indRegistry.json')))}
FR = json.load(open(os.path.join(HERE, '../../../apps/edge-bff/terminal/src/data/flowRegistry.json'))); FR = FR['indicators'] if isinstance(FR, dict) else FR
FREG = {r['id']: r for r in FR}
lock = json.load(open(lock_path)); PL = lock['price_level']
pages = [json.load(open(x)) for x in drills]
d = json.load(open(f'{out}/dictionary.json')); flt = json.load(open(f'{out}/filter.json')); tests = json.load(open(f'{out}/tests.json'))
port = {r['family']: r for r in json.load(open(f'{out}/portfolio.json'))['rows']}
groups = pd.read_csv(f'{out}/kelompok_{TAG}.csv').set_index('keluarga')
T = {r['id']: r for r in tests['rows']}

READ = {  # which bar a prefix reads at a signal (fingerprint.known_index, boa.py)
    '1h': 'the signal bar itself (the 1-hour bar whose Candle A break is the trigger), at its close',
    'higher_4h': "the stock's last 4-hour bar closed by the signal bar's close (a 4-hour bar closes at its open + 4 hours, held to that day's session end on the IHSG calendar)",
    'higher_1D': "the stock's last daily session before the signal's date",
    'higher_1W': "the stock's last full week before the signal's week (weekly bars from the daily: ISO weeks, key = the week's last session)",
    'D': "the stock's daily broker flow of the last session before the signal's date",
    'mkt_IHSG_1h': 'the IHSG 1-hour bar closed by the signal bar\'s close (the same hour)',
    'mkt_IHSG_4h': "IHSG's last 4-hour bar closed by the signal bar's close",
    'mkt_IHSG_1D': "IHSG's last daily session before the signal's date",
    'mkt_IHSG_1W': "IHSG's last full week before the signal's week"}
TFOF = {'1h': '1h', 'higher_4h': '4h', 'higher_1D': '1D', 'higher_1W': '1W', 'D': '1D', 'mkt_IHSG_1h': '1h', 'mkt_IHSG_4h': '4h', 'mkt_IHSG_1D': '1D', 'mkt_IHSG_1W': '1W'}
SHAPE = {
    'shape_R_pct': ('100 x (entry - stop) / entry', 'the risk of the trade in %, entry = the open of the bar after the signal, stop = the Candle 1 low'),
    'shape_R_atr': ('(entry - stop) / ATR(14) of the signal bar', 'the risk in ATR'),
    'shape_depth_atr': ('(high of Candle A - stop) / ATR(14)', 'the depth of the pullback in ATR'),
    'shape_bars_A_to_1': ('bars from Candle A to Candle 1', 'the length of the falling leg'),
    'shape_bars_1_to_break': ('bars from Candle 1 to the signal bar', 'the bars from the low to the break'),
    'shape_gap_atr': ('(entry - high of Candle A) / ATR(14)', 'how far above the broken level the entry is, in ATR'),
    'shape_break_close_pos': ('(close - low) / (high - low) of the signal bar', '0 = closed at the low, 1 = at the high'),
    'shape_break_body': ('|close - open| / (high - low) of the signal bar', 'the body of the break candle over its range'),
    'shape_bars_B_to_A': ('signal bar - bar of the last B', 'bars from B to A (empty without B)'),
    'shape_bars_O_to_A': ('signal bar - bar of the last O', 'bars from O to A (empty without O)'),
    'liq_log_adv20': ('log10 of the 20-session mean of close x volume, daily, last session before the signal', 'liquidity'),
    'price_log': ('log10 of the signal bar close', 'the price level'),
    'ihsg_vs_sma50': ("100 x (IHSG close / SMA50 - 1), IHSG daily, last session before the signal", 'IHSG against its SMA 50 in %'),
    'ihsg_vs_sma200': ("100 x (IHSG close / SMA200 - 1), last session before the signal", 'IHSG against its SMA 200 in %'),
    'ihsg_ret20': ('100 x (IHSG close / close 20 sessions earlier - 1)', 'IHSG 20-session return in %'),
    'ihsg_ret60': ('100 x (IHSG close / close 60 sessions earlier - 1)', 'IHSG 60-session return in %'),
    'cls': ('the order of B, O and A on their bars ("->" later, "+" the same bar), e.g. O->B->A', 'the B/O/A order')}
EXTRA = {
    'v2_structure': ('2 when the last confirmed swing high of Alpha Price Structure V2 is above the one before AND the last confirmed swing low is above the one before; 0 when both are below; 1 otherwise', 'structure: 2 up, 1 mixed, 0 down'),
    'v2_high_class': ('1 when the last confirmed swing high (Alpha Price Structure V2) is above the one before (HH), 0 when below (LH)', 'swing high class'),
    'v2_low_class': ('1 when the last confirmed swing low is above the one before (HL), 0 when below (LL)', 'swing low class'),
    'div_bull_since': ('bars since the last Alpha Divergence bull_div = 1, capped at 60', 'bars since a bull divergence'),
    'div_bear_since': ('bars since the last Alpha Divergence bear_div = 1, capped at 60', 'bars since a bear divergence'),
    'div_bull_30': ('1 when div_bull_since <= 30', 'a bull divergence within 30 bars'),
    'div_bear_30': ('1 when div_bear_since <= 30', 'a bear divergence within 30 bars')}
DIFF, VOL, CUM = fpm.DIFF_UNITS, fpm.VOL_UNITS, fpm.CUM_UNITS


def scaling(tf, col):
    """the scaling of an indicator column (fingerprint.normalize), with the frozen price-level decision of its timeframe"""
    rule = (f'Per stock, from its rows before {DECIDE_BEFORE}: a column with fewer than 30 values there is left out (empty); one with at most 6 '
            'distinct values there is used as it is (a flag or a code); otherwise: ')
    u = fpm.unit_of(col); pl = PL.get(f'{tf}|{col}')
    if pl: s = 'a price level: (value - close) / ATR(14) of the same bars (distance to the close in ATR; negative = below the close)'
    elif pl is None and u == 'price': s = ('a price level when the stock\'s own training rows say so (|value|/close median between 0.5 and 2 and '
                                          'correlation with the close > 0.8): (value - close) / ATR(14); else as it is')
    elif u in DIFF: s = 'a price difference: value / ATR(14)'
    elif u in VOL: s = 'a volume: value / the 20-bar mean of its absolute value'
    elif u in CUM: s = 'a cumulative series: (value - value 20 bars earlier) / its 120-bar standard deviation'
    elif u == 'flow:IDR': s = 'rupiah flow: value / the 20-session mean of close x volume'
    elif u == 'flow:lot': s = 'lot flow: value x 100 / the 20-session mean volume'
    else: s = f'as it is (unit {u or "none"})'
    raw_level = (pl is False and u == 'price')
    return rule + s, raw_level


def indicator_def(base):
    """registry definition of an indicator column key.output (or FLxx[group.investor].output)"""
    m = re.match(r'^([^.\[]+)(\[[^\]]*\])?\.(.*)$', base)
    if not m: return {}
    key, seat, outk = m.group(1), m.group(2), m.group(3)
    if key.startswith('FL'):
        r = FREG.get(key, {})
        return {'registry': 'flowRegistry', 'id': key, 'name': r.get('name'), 'output': outk, 'unit': r.get('unit'), 'meaning': r.get('tip'),
                'parameters': {p.get('key'): p.get('default', p.get('def')) for p in r.get('params', [])},
                'computed_with': 'defaults, side = both where the indicator takes it' + (f'; seat {seat[1:-1]} (group.investor type)' if seat else '')}
    r = REG.get(key, {}); o = next((x for x in r.get('outs', []) if x['k'] == outk), {})
    return {'registry': 'indRegistry', 'id': r.get('id'), 'name': r.get('name'), 'output': outk, 'output_label': o.get('label'), 'meaning': o.get('cond'),
            'unit': r.get('unit'), 'parameters': {p['k']: p.get('def') for p in r.get('params', [])}, 'computed_with': 'defaults (calc/indicators.ts DEFAULTS)'}


def feature_def(fe):
    if fe.startswith('model_score:'):
        return {'feature': fe, 'plain_name': f'score of the frozen model of {fe.split(":")[1]}', 'formula': 'see the condition\'s "model" block (file, columns in order, text codes)', 'read': 'the signal bar, every feature as the drill read it'}
    out_ = {'feature': fe, 'plain_name': name(fe)}
    if fe in SHAPE:
        out_.update(formula=SHAPE[fe][0], meaning=SHAPE[fe][1], read='the signal (shape) or the last daily session before the signal (liquidity, IHSG)')
        return out_
    if fe.startswith('flowpath:'):
        col = fe.split(':')[1]
        if fe.endswith('delta8_adv'):
            out_.update(formula=f'({col} on the last session before the signal - {col} 8 sessions earlier) / the 20-session mean of close x volume', read=READ['D'])
        else:
            out_.update(formula=(f'{col} on the last session before the signal (v0) against 5 (v5) and 8 (v8) sessions earlier: "membaik" when v0 > v5 > v8, '
                                 'else "tidak_membaik"; "_positif" when v0 >= 0, else "_negatif"'), read=READ['D'])
        out_['indicator'] = indicator_def(col)
        return out_
    if fe.startswith('leg:'):
        _, col, kind = fe.split(':')
        out_['read'] = 'the 1-hour bars of the pullback leg: from Candle A to the signal bar'
        out_['formula'] = {'min': f'the lowest {col} over the leg', 'max': f'the highest {col} over the leg',
                           'from_c1': f'{col} on the signal bar - {col} on the Candle 1 bar'}[kind]
        out_['indicator'] = indicator_def(col); out_['scaling'], _ = scaling('1h', col)
        out_['note'] = 'only for oscillator-like units with more than 6 distinct values on the stock\'s training rows'
        return out_
    m = re.match(r'^((?:lower|higher)_(?:1h|4h|1D|1W)|mkt_IHSG_(?:1h|4h|1D|1W)|1h|4h|1D|1W|D):(.*)$', fe)
    pre, base = m.group(1), m.group(2)
    tf = TFOF.get(pre, pre)
    out_.update(instrument='IHSG' if pre.startswith('mkt_') else 'the stock', timeframe=tf, read=READ.get(pre, pre))
    mm = re.match(r'^ma:(ema|sma)(\d+)_(above|dist_atr|slope5_atr)$', base)
    if mm:
        kind, L, what = mm.group(1), int(mm.group(2)), mm.group(3)
        ma = (f'EMA({L}) of the close, seeded with the mean of the first {L} closes, then prev + 2/({L}+1) x (close - prev)' if kind == 'ema'
              else f'SMA({L}) of the close')
        out_['formula'] = {'above': f'1 when close > {ma}, else 0', 'dist_atr': f'(close - {ma}) / ATR(14)',
                           'slope5_atr': f'({ma} now - {ma} 5 bars earlier) / ATR(14)'}[what]
        return out_
    if base in EXTRA:
        out_.update(formula=EXTRA[base][0], meaning=EXTRA[base][1]); return out_
    out_['indicator'] = indicator_def(base)
    out_['scaling'], raw = scaling('1D' if pre == 'D' else tf, base)
    if raw and pre.startswith('mkt_'): out_['warning'] = 'an index price level left unscaled: its value is the index level itself and marks a period of time, not a condition'
    return out_


def model_scores(S_, k):
    """the drill's frozen score model on every signal (dictionary.details_of's way): its columns in order, its text columns as codes"""
    import xgboost as xgb
    fr = pages[k - 1]['model']['frozen']
    X = pd.DataFrame({c: (S_[c] if c in S_.columns else np.nan) for c in fr['features']})
    for c in X.columns:
        if c in fr['categories']:
            X[c] = pd.Categorical(X[c].astype(str).where(X[c].notna(), None), categories=fr['categories'][c]).codes.astype(float); X.loc[X[c] < 0, c] = np.nan
    X = X.apply(pd.to_numeric, errors='coerce').astype(float); X.columns = [f'f{i}' for i in range(len(fr['features']))]
    b = xgb.Booster(); b.load_model(models[k - 1]); return b.predict(xgb.DMatrix(X)).astype(np.float64)   # float64: the written value reads back exactly


def conditions_of(sid):
    """the exact conditions of a setup detail, as its drill page froze them"""
    k = int(sid.split('-')[0][5:]); page = pages[k - 1]
    if '-model-' in sid:
        third = int(sid.rsplit('-', 1)[1]); cuts = page['model']['frozen']['cuts']['setup']; lo = None if third == 1 else cuts[third - 2]; hi = None if third == 3 else cuts[third - 1]
        return [{'feature': f'model_score:drill{k}', 'type': 'range', 'from_inclusive': lo, 'to_exclusive': hi,
                 'rule': ('value >= %r' % lo if lo is not None else '') + (' and ' if lo is not None and hi is not None else '') + ('value < %r' % hi if hi is not None else ''),
                 'model': {'file': f'model_drill{k}.json', 'columns_in_order': page['model']['frozen']['features'], 'text_columns_codes': page['model']['frozen']['categories'],
                           'how': 'XGBoost booster; the columns renamed f0..fN in this order; a text column turned into its code by this category list (others empty); a column the setup lacks is empty; the score = predicted probability of "works"'}}]
    if '-peta-' in sid:
        feat, kk = sid.split('-peta-', 1)[1].rsplit('-k', 1); row = next(m for m in page['map'] if m['f'] == feat); b = row['bins'][int(kk) - 1]
        df = row['def']
        if df['kind'] == 'edges':
            e = df['edges']; lab = [f'≤ {e[0]:.3g}'] + [f'{e[i - 1]:.3g} – {e[i]:.3g}' for i in range(1, len(e))] + [f'> {e[-1]:.3g}']
            g = lab.index(b['bin']); lo = None if g == 0 else e[g - 1]; hi = None if g == len(e) else e[g]
            return [{'feature': feat, 'type': 'range', 'from_inclusive': lo, 'to_exclusive': hi, 'page_label': b['bin'],
                     'rule': ('value >= %r' % lo if lo is not None else '') + (' and ' if lo is not None and hi is not None else '') + ('value < %r' % hi if hi is not None else '')}]
        if df['kind'] == 'word': return [{'feature': feat, 'type': 'equals_text', 'value': b['bin'], 'rule': f'value == "{b["bin"]}"'}]
        # a level of a column with few values: the drill matched the value written with 6 significant digits (%g), so 7833.2734 is
        # "7833.27"; for a code (0, 1, -1) this is plain equality
        return [{'feature': feat, 'type': 'equals_g6', 'value': float(b['bin']), 'value_text': b['bin'], 'rule': f'format(value, "g") == "{b["bin"]}"'}]
    rule = page['rules'][int(sid.split('aturan')[1]) - 1]
    sym = {'le': '<=', 'ge': '>=', 'eq': '==', 'is': '=='}
    return [{'feature': c, 'type': op, 'value': th, 'rule': f'value {sym[op]} {th!r}', 'page_text': t} for (c, op, th), t in zip(rule['defs'], rule['conditions'])]


fams = {r['family'] for r in flt['rows']}
members = {}
for r in d['details']:
    if r['family'] in fams: members.setdefault(r['family'], []).append(r)
features = set(); families = []
for x in flt['rows']:
    fam = x['family']; lead = next(r for r in members[fam] if r['leader'])
    if lead['kind'] == 'setup': continue                      # the setup itself: described in the setup block, not a setup detail
    sid = lead['id'] if any(t in lead['id'] for t in ('-peta-', 'aturan', '-model-')) else lead['aliases'][0]
    conds = conditions_of(sid)
    for c in conds: features.add(c['feature'])
    mem = []
    for r in members[fam]:
        if r['leader']: continue
        s2 = r['id'] if any(t in r['id'] for t in ('-peta-', 'aturan', '-model-')) else (r['aliases'] or [r['id']])[0]
        try: cc = conditions_of(s2)
        except Exception: cc = []
        for c in cc: features.add(c['feature'])
        mem.append({'id': r['id'], 'identical_sets': r['aliases'], 'signals': r['n'], 'expectancy%': r['m'].get('exp%'), 'conditions': cc})
    t = T.get(x['id'], {}); pr = port.get(fam, {}); g = groups.loc[f'K{fam}'] if f'K{fam}' in groups.index else None
    families.append({
        'signal_id': f'{SETUP}-K{fam}', 'family': fam, 'leader_setup_detail': lead['id'], 'identical_sets': lead['aliases'], 'kind': x['kind'],
        'plain': x['desc'], 'base_setup': SETUP, 'conditions_all_must_hold': conds,
        'highest_timeframe': None if g is None else g['tf_tertinggi'], 'uses_ihsg': None if g is None else g['ihsg'] == 'pakai IHSG',
        'measures': {'signals': lead['n'], 'win%': lead['m'].get('win%'), 'payoff': lead['m'].get('payoff'), 'expectancy%': lead['m'].get('exp%'),
                     'expectancy_ci95%': (lead['robust'] or {}).get('exp_ci%'), 'profit_factor': lead['m'].get('pf'), 'alpha_vs_matched_random%': lead['m'].get('alpha_exp%'),
                     'hold_days_mean': lead['m'].get('hold_days'), 'expectancy_by_year%': lead['m'].get('exp_by_year%'), 'concentration': lead['conc'],
                     'overlap': {k: (lead['robust'] or {}).get(k) for k in ('unique_dates', 'overlap%', 'same_ticker_overlap%', 'avg_concurrent', 'max_concurrent', 'ess', 'rejection%', 'capital_use%', 'exp_without_top5%')},
                     'ihsg_states': x['states'], 'nearest_other_family': lead['near']},
        'capital_10m': {k: pr.get(k) for k in ('final', 'return%', 'cagr%', 'max_dd%', 'loss_streak', 'months_pos%', 'taken', 'skip_full', 'skip_lot')},
        'tests': {'step1_quality': True, 'step2_ihsg_states': x['p2'], 'p_vs_random_dates': x['p'], 'q_bh': x['q'], 'step4_sense': x['p4'], 'step4_note': x['why4'],
                  'test1_t_vs_setup': t.get('t_vs_h1a'), 'test1_t_vs_zero': t.get('t_vs_0'), 'test1_romano_wolf_pass_vs_setup': t.get('rw_vs_h1a'),
                  'test1_romano_wolf_pass_vs_zero': t.get('rw_vs_0'), 'test1_critical_t': tests['test1']['H1a']['rw_critical_first'],
                  'test4_sensitivity_pass': (t.get('sens') or {}).get('pass'), 'test4': t.get('sens')},
        'status': (f'profitable beyond chance after the correction for every setup detail tried (test 1, Romano-Wolf against zero); NOT proven better than {SETUP} itself; a candidate for a forward test'
                   if t.get('rw_vs_0') else 'passed the random-date step (q <= 0.10) but not test 1; a hypothesis for a forward test' if x.get('p3')
                   else 'passed the quality step only; NOT proven better than chance (test 1); a hypothesis for a forward test'),
        'members': mem})
families.sort(key=lambda f_: -(f_['measures']['expectancy%'] or -99))
for c in SETUP_CONDS: features.add(c['feature']) if c['feature'] != 'cls' else None     # cls is the B/O/A order, defined in the setup block
# the top 10 (the user 2026-12-19: "top 10 ... yang likely, balance, win rate, ekspektansi bagus tapi juga bukan merupakan kebetulan"):
# tier A = the evidence that it is not chance (test 1 against zero, or the random-date step); tier B = t against zero >= 3 with the
# IHSG states, sense and sensitivity passed; within a tier the balanced score = the mean percentile of the win rate, the lower end of
# the 95% interval of the expectancy and t against zero; a family entering on > 70% of the entry dates of one already listed is skipped
S_all = pd.read_pickle(f'{out}/signals_full.pkl'); S_all = S_all[S_all['_ret3'].notna()].reset_index(drop=True)
_m = {}
for k, dj in enumerate(drills, 1):
    for sid_, kind_, desc_, m_ in details_of(S_all, dj, models[k - 1], f'drill{k}'): _m[sid_] = m_
_days = S_all['_key'].str[:10].to_numpy()
def _dates(f_):
    sid_ = f_['leader_setup_detail'] if f_['leader_setup_detail'] in _m else f_['identical_sets'][0]
    return set(_days[_m[sid_]])
# the merged process (drill pages with a period): each family's search part and check part apart; rules and model thirds were chosen
# on the search part, so the check part is the only part not used to choose them (SETUP_TEST_METHOD.md section 11)
_pg = json.load(open(drills[0]))['summary'].get('period')
if _pg:
    _k = S_all['_key'].str[:10]
    _parts = {'search_part': (_pg[0], _pg[1], ((_k >= _pg[0]) & (_k < _pg[1])).to_numpy()),
              'check_part': (_pg[1], _pg[2], ((_k >= _pg[1]) & (_k < _pg[2])).to_numpy())}
    for f_ in families:
        sid_ = f_['leader_setup_detail'] if f_['leader_setup_detail'] in _m else f_['identical_sets'][0]
        for nm, (a_, b_, pm) in _parts.items():
            X = S_all[_m[sid_] & pm]
            f_['measures'][nm] = {'from': a_, 'before': b_, 'signals': len(X), 'win%': round(100 * X['_works'].mean(), 1) if len(X) else None,
                                  'expectancy%': round(100 * X['_ret3'].mean(), 2) if len(X) else None}
pool = []
for f_ in families:
    t_ = f_['tests']; mm = f_['measures']
    tierA = bool(t_['test1_romano_wolf_pass_vs_zero'] or (f_['tests']['q_bh'] is not None and f_['tests']['q_bh'] <= 0.10))
    tierB = bool((t_['test1_t_vs_zero'] or 0) >= 3 and t_['step2_ihsg_states'] and t_['step4_sense'] and t_['test4_sensitivity_pass'])
    if tierA or tierB: pool.append((f_, 'A' if tierA else 'B'))
P = pd.DataFrame([{'win': f_['measures']['win%'], 'lo': (f_['measures']['expectancy_ci95%'] or [None])[0], 't0': f_['tests']['test1_t_vs_zero']} for f_, _ in pool])
score = P.rank(pct=True).mean(axis=1).to_numpy() if len(P) else []
def _weak(f_):
    t_ = f_['tests']; return [w for w, ok in (('IHSG states', t_['step2_ihsg_states']), ('sense', t_['step4_sense']), ('sensitivity', t_['test4_sensitivity_pass'])) if not ok]
order = sorted(range(len(pool)), key=lambda i: (pool[i][1], len(_weak(pool[i][0])), -score[i]))   # tier, then fewer weak points, then the score
top, taken = [], []
for i in order:
    f_, tier = pool[i]; dts = _dates(f_)
    if any(len(dts & d0) / max(len(dts), 1) > 0.70 for d0 in taken): continue
    taken.append(dts)
    t_ = f_['tests']; mm = f_['measures']
    top.append({'rank': len(top) + 1, 'tier': tier, 'signal_id': f_['signal_id'], 'plain': f_['plain'], 'signals': mm['signals'], 'win%': mm['win%'], 'payoff': mm['payoff'],
                'expectancy%': mm['expectancy%'], 'expectancy_ci95%': mm['expectancy_ci95%'], 't_vs_zero': t_['test1_t_vs_zero'], 't_vs_setup': t_['test1_t_vs_setup'],
                'not_chance_evidence': ('test 1 against zero passed (Romano-Wolf)' if t_['test1_romano_wolf_pass_vs_zero'] else 'random-date step passed (q %.3f)' % t_['q_bh'] if tier == 'A'
                                        else 't against zero >= 3 (not corrected for the number tried)'),
                'weak_points': _weak(f_),
                'balanced_score': round(float(score[i]), 3),
                **({'check_part': mm['check_part']} if 'check_part' in mm else {})})
    if len(top) == 10: break
fdefs = {fe: feature_def(fe) for fe in sorted(features)}
spec = {
    'what': f'{SETUP} and its {len(families)} setup details (families passing the quality step of the strategy dictionary): everything needed to compute each signal exactly as the research computed it',
    'version': '2026-12-19', 'source_commit_note': 'verification/research/pullback (dictionary.py, dictionary_filter.py, dictionary_tests.py, portfolio.py, handoff.py)',
    'user_decisions': [DECISION,
                       '"Waktu yang dipakai juga semua yang ada. Bukan dipisah2 ya" (2026-12-18)', 'label version 3 "Benar" (2026-12-17)'],
    'universe': 'KOMPAS100 members as of 2026-12-16 (Stock_List INDEX:555); the list is in the bundle (universe_KOMPAS100.txt)',
    'data': {'stock_bars': 'public.price_stock_idx_intraday (1h from 2023-01-02, 4h from 2020-01-02, keys = the bar\'s open time in WIB) and "Price_Stock_Indonesia_IDX" Daily (from 2018)',
             'index': 'IHSG from the same tables (no volume: its volume indicators are empty)', 'broker': 'IDX_Broker_Summary (daily flow indicators)',
             'calendar': 'session ends from IHSG\'s 1-hour bars (a bar closes at open + its length, held to the session end of its day)',
             'weekly': 'built from the daily bars: ISO weeks, open = first open, high = highest, low = lowest, close = last close, volume = sum, key = the week\'s last session',
             'indicators': 'EDGE\'s own code (apps/edge-bff/terminal/src/calc/indicators.ts F, at DEFAULTS; Flow through apps/backtest-worker grammar seriesOfRef); causality checked: 0 values read the future (stocks 40.6M values, IHSG 4.3M)',
             'period_measured': f"{S_all['_key'].min()[:10]} to {S_all['_key'].max()[:10]}, {len(S_all)} resolved {SETUP} signals, {S_all['_ticker'].nunique()} stocks"},
    f'setup_{SETUP}': {
        'name': SETUP_NAME, 'timeframe': SETUP_TF,
        'trigger_A': 'Alpha Price Action BUY (I56; lookback 30, break source High) break_a = 1 on bar t. Candle 1 = the lowest low of the 30 completed bars before t (a tie: the most recent); Candle A = the first older bar whose high is above Candle 1\'s high; the break = the high of bar t above Candle A\'s high',
        'B': 'Alpha Extract (I59, defaults) bull = 1 (BDO crosses above -Upper or -Extreme)',
        'O': 'Alpha Volatile (I54, defaults) outside_down = 1: the first bar of each run counts',
        'order': ('the class of the signal (feature cls): "A only" when neither B nor O is on bar t or within the 30 bars before it (the latest B '
                  'and the latest O), otherwise B, O or both before or on A; the setup conditions below say which classes count'),
        'setup_conditions_all_must_hold': [{**c, 'plain_name': 'class of the signal (B/O/A order)' if c['feature'] == 'cls' else name(c['feature']),
                                            'definition': 'see the features block' if c['feature'] != 'cls' else 'see order'} for c in SETUP_CONDS],
        'one_signal_per_move': 'one signal per stock and Candle 1 bar: the first break of that pullback',
        'entry': 'the open of bar t + 1; no trade when entry <= the Candle 1 low',
        'stop': 'the first 1-hour close below the Candle 1 low', 'target': 'the first 1-hour close at or above entry + 2 x (entry - Candle 1 low)',
        'exit': 'at that close, whichever comes first, no time limit; cost 0.4% round trip', 'long_only': True,
        'conditions_evaluated': 'at the close of bar t (shape features that use the entry price: at the open of t + 1, before the order)',
},
    'portfolio_rule_used_in_results': '10% of the capital at the entry (cash plus open positions at cost), whole lots of 100 shares, at most 10 open positions; a signal arriving with 10 open or too dear for one lot is skipped',
    'open_decisions': [f"a new signal on a stock whose position is still open: the results open a second position ({(next(r for r in d['details'] if r['kind'] == 'setup')['robust'] or {}).get('same_ticker_overlap%')}% of {SETUP} trades overlap another on the same stock)",
                       'per-stock history in the signal card: three levels (this stock as examples, similar stocks with >= 20 signals, all stocks) - proposed, to be confirmed'],
    'condition_semantics': {'range': 'value >= from_inclusive and value < to_exclusive (a missing bound is open); the drill page wrote the first group as "≤ a" and the last as "> b": the computation is < a and >= b',
                            'equals_g6': 'the value written with 6 significant digits (Python format(value, "g")) equals value_text; for a code or a flag this is plain equality',
                            'le': 'value <= threshold', 'ge': 'value >= threshold', 'eq / equals': 'value == threshold (a code or a flag)', 'is / equals_text': 'the text equals the value',
                            'missing value': 'a condition on an empty value is false', 'thresholds': 'frozen numbers: never recomputed from new data'},
    'reading_rules': READ, 'frozen_price_level_decisions': PL,
    'comparator': lock['comparator'], 'label': lock['label_rule'],
    'features': fdefs, 'families': families,
    'top10': {'rule': 'tier A = not chance by test 1 against zero or by the random-date step; tier B = t against zero >= 3 with the IHSG states, sense and sensitivity passed; within a tier, fewer weak points first (IHSG states, sense, sensitivity failed), then the mean percentile of win rate, the lower end of the 95% interval of the expectancy and t against zero; a family sharing > 70% of its entry dates with one listed above is skipped', 'list': top},
    'vector_files': {'signals': f'{TAG}_signals.csv', 'family_signals': f'{TAG}_family_signals.csv', 'feature_values': f'{TAG}_feature_values.csv'},
    'results_summary': {'families': len(families), 'funnel': tests['funnel'], 'pbo': tests['test2'], 'romano_wolf': {k: {kk: vv for kk, vv in v.items() if kk != 'rejected_ids'} for k, v in tests['test1'].items()}}}
json.dump(spec, open(f'{spec_dir}/{TAG}_spec.json', 'w'), ensure_ascii=False, indent=1)
rows = []
for f_ in families:
    for i, c in enumerate(f_['conditions_all_must_hold'], 1):
        fd = fdefs[c['feature']]
        rows.append({'signal_id': f_['signal_id'], 'condition': i, 'feature': c['feature'], 'plain_name': fd.get('plain_name'), 'rule': c['rule'],
                     'instrument': fd.get('instrument', 'the stock'), 'timeframe': fd.get('timeframe', '1h'), 'read': fd.get('read'),
                     'signals': f_['measures']['signals'], 'win%': f_['measures']['win%'], 'expectancy%': f_['measures']['expectancy%'], 'warning': fd.get('warning', '')})
pd.DataFrame(rows).to_csv(f'{spec_dir}/{TAG}_conditions.csv', index=False)
print('spec:', len(families), 'families,', len(fdefs), 'features,', len(rows), 'conditions')

# ---------------------------------------------------------------- test vectors (stocks and dates: outside Git)
S = pd.read_pickle(f'{out}/signals_full.pkl'); S = S[S['_ret3'].notna()].reset_index(drop=True)
cache, vec = {}, []
for i, (tk, key, bars) in enumerate(zip(S['_ticker'], S['_key'], S['_w3_bars'])):
    if tk not in cache:
        x = pd.read_csv(f'{ind}/{tk}_1h.csv.gz', usecols=['key', 'open', 'close']); cache[tk] = (x['key'].to_numpy(), x['open'].to_numpy(float), x['close'].to_numpy(float))
    keys, o, c = cache[tk]; t = int(np.searchsorted(keys, key)); entry = o[t + 1]
    stop = entry * (1 - S['shape_R_pct'].iat[i] / 100)
    vec.append({'signal_no': i + 1, 'ticker': tk, 'signal_bar': key, 'order': S['cls'].iat[i], 'entry_bar': keys[t + 1], 'entry': round(entry, 4), 'stop_candle1_low': round(stop, 4),
                'target_2R': round(entry + 2 * (entry - stop), 4), 'exit_bar': keys[t + int(bars)], 'exit_close': round(c[t + int(bars)], 4),
                'outcome': 'target' if S['_works'].iat[i] == 1 else 'stop', 'result_after_cost%': round(100 * S['_ret3'].iat[i], 3)})
pd.DataFrame(vec).to_csv(f'{vec_dir}/{TAG}_signals.csv', index=False)
masks = {}
for k, dj in enumerate(drills, 1):
    for sid, kind, desc, m in details_of(S, dj, models[k - 1], f'drill{k}'): masks[sid] = m
    if models[k - 1] and any(c.startswith(f'model_score:drill{k}') for c in features): S[f'model_score:drill{k}'] = model_scores(S, k)
mem_rows = []
for f_ in families:
    sid = f_['leader_setup_detail'] if f_['leader_setup_detail'] in masks else f_['identical_sets'][0]
    mem_rows.append({'signal_id': f_['signal_id'], 'signal_nos': ' '.join(str(j + 1) for j in np.flatnonzero(masks[sid]))})
pd.DataFrame(mem_rows).to_csv(f'{vec_dir}/{TAG}_family_signals.csv', index=False)
fv = S[[c for c in sorted(features) if c in S.columns]].copy(); fv.insert(0, 'signal_no', np.arange(1, len(S) + 1))
fv.to_csv(f'{vec_dir}/{TAG}_feature_values.csv', index=False)
open(f'{vec_dir}/stocks_with_{TAG}_signals.txt', 'w').write('\n'.join(sorted(S['_ticker'].unique())) + '\n')
print('vectors:', len(vec), 'signals;', len(mem_rows), 'families;', fv.shape[1] - 1, 'feature columns')
