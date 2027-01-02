"""The calculator the AI traders test their rules with (app/edge_stat.py) against EDGE's own count (asset-indicator-worker src/replay.ts): the cases of walked.json were made by that count (its tests/walked.test.ts), and a
launch is judged by it. So what an AI measures and what EDGE decides by are one measure (the user 2027-01-02: "AI harus tahu kriteria edge agar ketika dia craft strategy take into account bagaimana edge menilai")."""
import json
import random
from pathlib import Path

import pytest

from app import cases, checks, replayed
from app import edge_stat as es

CASES = json.loads((Path(__file__).parent / 'walked.json').read_text())
BARS = ('t', 'open', 'high', 'low', 'close')


def bars(rows, atr=None):
    return {**{k: [r[i] for r in rows] for i, k in enumerate(BARS)}, 'atr.atr': atr}


@pytest.mark.parametrize('c', CASES, ids=lambda c: c['name'])
def test_it_goes_in_and_out_as_the_count_a_launch_is_judged_by(c):
    got = es.trades(bars(c['rows'], c['atr']), c['at'], c['side'], c['stop_atr'], c['target_atr'], c['hours'], one_at_a_time=c['one_at_a_time'], fine=c['fine'] and bars(c['fine']), stop_line=c['stop_line'], target_line=c['target_line'],
                    stop_gap_atr=c['stop_gap_atr'], target_gap_atr=c['target_gap_atr'], order=c['order'], within=c['within'])
    assert [x['at'] for x in got] == [w[0] for w in c['want']]
    assert [x['pct'] for x in got] == pytest.approx([w[1] for w in c['want']], abs=2e-6) and [x['r'] for x in got] == pytest.approx([w[2] for w in c['want']], abs=1e-9)


def test_it_judges_as_a_launch_is_judged():
    dice, seen = random.Random(3), set()
    for _ in range(400):
        rs = [round(dice.choice((-1, -1, 1.8)) + dice.gauss(0, .3) + dice.choice((-.2, 0, .3)), 3) for _ in range(dice.choice((0, 1, 4, 5, 9, 30, 120)))]
        row = es.figures('CRYPTO:BTC', [{'pct': 2 * r, 'r': r} for r in rs], [{'pct': -99, 'r': -99}])
        edge = replayed.unproven(replayed.proof(replayed.sums([[r] for r in rs], rs))) if rs else ['no trade']
        assert es.judged(row) == edge and cases.weak(cases.CoinResult(**row).model_dump()) == edge, rs
        assert es.said(row).startswith('CRYPTO:BTC: ' + ('no trade' if not rs else 'NOT MET' if edge else 'MET'))
        seen.add((edge or ['met'])[0].split('%')[-1])
    assert len(seen) == 6, 'met, no trade, too few, not above 0 and not enough of it above 0 all came by'
    assert (checks.FEE_PCT, checks.LEAST_REWARD, replayed.LEAST_ABOVE, replayed.LEAST_CI) == (es.FEE_PCT, es.LEAST_REWARD, es.LEAST_ABOVE, es.LEAST_CI), 'the figures stand in one place'


def test_a_rule_goes_in_when_it_becomes_true():
    assert es.newly([True, True, False, True, True, None, True, False, None, True]) == [3, 9], 'not at the first candle, not while it stays true, and a candle that is not known changes nothing'


def test_from_the_file_of_a_coin_to_the_file_of_a_test(tmp_path):
    """the way the head of the calculator describes, on files as they come and go"""
    c = next(x for x in CASES if x['name'] == 'short, stacked, ATR, next open, hours')
    f = tmp_path / 'BTC.csv'
    f.write_text('time,open,high,low,close,atr.atr,dv_ls_zscore.z\n' + '\n'.join(f'{es_time(r[0])},{r[1]},{r[2]},{r[3]},{r[4]},{"" if a is None else a},{"" if i % 7 == 0 else i % 5}' for i, (r, a) in enumerate(zip(c['rows'], c['atr'], strict=True))))
    b = es.candles(f)
    assert b['t'] == [r[0] for r in c['rows']] and b['atr.atr'] == c['atr'] and b['dv_ls_zscore.z'][:3] == [None, 1, 2]
    way = dict(stop_atr=2, target_atr=5, hours=48)
    T, base = es.trades(b, es.newly([z is not None and z > 2 for z in b['dv_ls_zscore.z']]), 'short', **way), es.without(b, 'short', **way)
    assert T and len(base) > len(T) and {'at', 'over', 'pct', 'r'} == set(T[0]) and all(x['over'] > x['at'] for x in T)
    es.write(tmp_path / 'figures.json', {'A': [es.figures('CRYPTO:BTC', T, base), es.figures('CRYPTO:HYPE', [])]}, 'what was seen')
    sent = json.loads((tmp_path / 'figures.json').read_text())
    assert sent['note'] == 'what was seen' and [cases.RuleResult(**r).rule for r in sent['results']] == ['A'] and cases.checked([cases.RuleResult(**r) for r in sent['results']], ['CRYPTO:BTC', 'CRYPTO:HYPE'])


def es_time(s):
    from datetime import datetime, timezone
    return datetime.fromtimestamp(s, timezone.utc).strftime('%Y-%m-%dT%H:%M:%SZ')


def test_a_percentile_and_a_deviation_are_those_a_condition_is_judged_by():
    """the cases of asset-indicator-worker's own reading (its tests/standing.test.ts). Claude-3 and claude-2 ranked a value among itself: 32 trades where EDGE counts 35, 181 where it counts 211 (2027-01-02)"""
    cases = json.loads((Path(__file__).parent / 'standing.json').read_text())
    assert len(cases) == 8
    for c in cases:
        got = es.standing(c['values'], c['window'])
        for i, (g, w) in enumerate(zip(got, c['want'], strict=True)):
            assert (g is None) == (w is None), (c['name'], i)
            assert g is None or [g['above'], g['below'], g['sd']] == pytest.approx(w, abs=2e-6), (c['name'], i)
    low = es.standing([float(v) for v in range(100, 0, -1)] + [4.5], 100)[-1]
    assert low['below'] == pytest.approx(100 * 4 / 99) and low['below'] < 5, 'four of the other 99 are lower: below 5, where a rank of pandas says 5'
