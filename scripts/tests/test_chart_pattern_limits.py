"""CP102 (the user 2026-12-19: "aturan ini tidak bisa di hardcode ya.. harus terus di adjust berdasarkan jawaban saya
distribusinya dimana"): apps/edge-bff/chartpatterns/src/calibration.ts is what scripts/chart_pattern_limits.py derives
from verification/chart_patterns/labels/reversal.json now. A red run: rebuild the labels if the answers changed
(verification/chart_patterns/reversal_labels.ts), then `python3 scripts/chart_pattern_limits.py --write`."""
import subprocess
import sys
from pathlib import Path

import pytest

pytestmark = pytest.mark.generated_file
ROOT = Path(__file__).resolve().parents[2]


def test_calibration_equals_what_the_answers_give():
    r = subprocess.run([sys.executable, 'scripts/chart_pattern_limits.py', '--check'], cwd=ROOT, capture_output=True, text=True)
    assert r.returncode == 0, r.stdout + r.stderr


def test_every_screenshot_case_passes_and_every_rejected_reading_is_refused():
    sys.path.insert(0, str(ROOT / 'scripts'))
    import json
    import chart_pattern_limits as L
    items = json.loads(L.LABELS.read_text())['items']
    strict, loose, _, _ = L.derive(items)
    for prof in (strict, loose):
        for c in (i for i in items if i['kind'] == 'case'):
            ok = all(L.passes(c, lim, prof[lim[0]]) for lim in L.LIMITS)
            assert ok == (c['answer'] == 'Y'), (c['source'], c['answer'], prof)


def test_every_wedge_case_passes_and_every_rejected_one_is_refused():
    sys.path.insert(0, str(ROOT / 'scripts'))
    import json
    import chart_pattern_limits as L
    _, items = L.wedge_share(json.loads(L.LABELS_W.read_text())['items'])
    _, items, _ = L.wedge_level(items)
    saved = (L.LIMITS, L.REFUSE, L.BASE)
    L.family(L.LIMITS_W, L.wedge_refuse(items), L.BASE_W)
    try:
        strict, loose, _, _ = L.derive(items)
        for prof in (strict, loose):
            for c in (i for i in items if i['kind'] == 'case'):
                ok = all(L.passes(c, lim, prof[lim[0]]) for lim in L.LIMITS_W)
                assert ok == (c['answer'] == 'Y'), (c['source'], c['answer'], prof)
    finally:
        L.family(*saved)


def test_a_limit_without_a_refusal_loosens_only_on_enough_accepted_pictures():
    """M1014: one accepted picture past the starting value moves nothing, SUPPORT of them do"""
    sys.path.insert(0, str(ROOT / 'scripts'))
    import chart_pattern_limits as L
    lim = ('minConverge', 'converge', 'min', False, None, '')
    saved = (L.LIMITS, L.REFUSE, L.BASE)
    L.family([lim], {'N'}, {'strict': {'minConverge': 0.2}, 'loose': {'minConverge': 0.2}})
    try:
        def limits(low):
            items = [{'answer': 'Y', 'kind': 'gallery', 'type': 'falling_wedge', 'source': '', 'converge': v} for v in [0.5] * 20 + [0.02] * low]
            strict, loose, _, _ = L.derive(items)
            return strict['minConverge'], loose['minConverge']
        assert limits(L.SUPPORT - 1) == (0.2, 0.2)
        assert limits(L.SUPPORT) == (0.02, 0.02)
    finally:
        L.family(*saved)


def test_the_share_that_counts_as_empty_is_the_one_that_parts_the_answers():
    """M1015, CP136: at 0.20 a refused picture passes among the accepted, at 0.30 it stands apart"""
    sys.path.insert(0, str(ROOT / 'scripts'))
    import chart_pattern_limits as L
    base = {l[1]: v for l in L.LIMITS_W for v in [(L.BASE_W['strict'][l[0]])]}
    item = lambda answer, a, b: {**base, 'answer': answer, 'kind': 'gallery', 'type': 'falling_wedge', 'source': '', 'empty_runs': {'0.20': a, '0.30': b}}
    items = [item('Y', 0.5 + i / 100, 0.3 + i / 100) for i in range(30)] + [item('N', 0.6, 0.8)]
    share, at = L.wedge_share(items)
    assert share == 0.3 and at[-1]['empty_run'] == 0.8


def test_the_floor_that_counts_as_level_is_the_one_that_parts_the_answers():
    """M1018, CP147: tall wedges on a level floor are refused, as tall on a floor that slopes are accepted: the cut falls
    between the two floors and the height between the accepted and the refused; answers no cut parts set no limit"""
    sys.path.insert(0, str(ROOT / 'scripts'))
    import chart_pattern_limits as L
    base = {l[1]: v for l in L.LIMITS_W for v in [(L.BASE_W['strict'][l[0]])] if l[1] != 'level_size'}
    item = lambda answer, size, fall: {**base, 'answer': answer, 'kind': 'gallery', 'type': 'falling_wedge', 'source': '', 'size': size, 'floor_fall': fall}
    low = [item('Y', 4 + i / 10, 0.05 + i / 200) for i in range(20)]                 # level floor, low: accepted
    slope = [item('Y', 12 + i / 10, 0.5 + i / 100) for i in range(20)]               # tall, the floor slopes: accepted
    tall = [item('N', 12 + i, 0.05 + i / 100) for i in range(8)]                     # tall on a level floor: refused
    cut, at, _ = L.wedge_level(low + slope + tall)
    assert 0.145 < cut < 0.5, cut
    assert [i['level_size'] for i in at[-8:]] == [12 + i for i in range(8)] and all(i['level_size'] is None for i in at[20:40])
    saved = (L.LIMITS, L.REFUSE, L.BASE)
    L.family(L.LIMITS_W, {'N'}, L.BASE_W)
    try:
        strict, loose, _, _ = L.derive(at)
    finally:
        L.family(*saved)
    assert 5.9 <= strict['maxLevelHeight'] <= loose['maxLevelHeight'] < 12, (strict['maxLevelHeight'], loose['maxLevelHeight'])
    cut, at, said = L.wedge_level(low + slope)
    assert cut == 0.0 and all(i['level_size'] is None for i in at) and said == 'no cut parts the answers'
