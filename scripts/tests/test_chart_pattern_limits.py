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


def test_every_wedge_case_passes_both_profiles():
    sys.path.insert(0, str(ROOT / 'scripts'))
    import json
    import chart_pattern_limits as L
    items = json.loads(L.LABELS_W.read_text())['items']
    saved = (L.LIMITS, L.REFUSE, L.BASE)
    L.family(L.LIMITS_W, L.wedge_refuse(items), L.BASE_W)
    try:
        strict, loose, _, _ = L.derive(items)
        for prof in (strict, loose):
            for c in (i for i in items if i['kind'] == 'case'):
                assert all(L.passes(c, lim, prof[lim[0]]) for lim in L.LIMITS_W), (c['source'], prof)
    finally:
        L.family(*saved)
