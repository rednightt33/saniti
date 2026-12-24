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
    strict, loose, _, _ = L.derive([i for i in items if not i.get('via')])
    second = L.triple_second(items, strict, loose)[0]
    for prof in (strict, loose):
        for c in (i for i in items if i['kind'] == 'case'):
            ok = all(L.passes(c, lim, prof[lim[0]]) for lim in L.LIMITS)
            assert ok == (c['answer'] == 'Y'), (c['source'], c['answer'], prof)
            # a reading the user rejected on their own screenshot passes by no way
            if second and c['answer'] != 'Y' and c['type'] in L.TRIPLES:
                assert not all(L.passes(c, lim, second[lim[0]]) for lim in L.LIMITS), (c['source'], second)


def test_every_wedge_case_passes_and_every_rejected_one_is_refused():
    sys.path.insert(0, str(ROOT / 'scripts'))
    import json
    import chart_pattern_limits as L
    _, items = L.wedge_share(json.loads(L.LABELS_W.read_text())['items'])
    saved = (L.LIMITS, L.REFUSE, L.BASE, L.UNSURE)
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
    """M1102: one accepted picture past the starting value moves nothing, SUPPORT of them do"""
    sys.path.insert(0, str(ROOT / 'scripts'))
    import chart_pattern_limits as L
    lim = ('minConverge', 'converge', 'min', False, None, '')
    saved = (L.LIMITS, L.REFUSE, L.BASE, L.UNSURE)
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


def test_an_unsure_answer_counts_against_a_picture_in_strict_only():
    """CP159 (the user 2026-12-24: "Strict tolak ragu"): SUPPORT unsure pictures beyond every accepted one move Strict to
    the furthest accepted picture, fewer move nothing, Loose never moves, and a family that does not count them (the
    wedge, the continuation) is derived as before"""
    sys.path.insert(0, str(ROOT / 'scripts'))
    import chart_pattern_limits as L
    lim = ('dtMinPairBars', 'pair_min', 'min', True, None, '')
    saved = (L.LIMITS, L.REFUSE, L.BASE, L.UNSURE)
    try:
        def limits(unsure_at, unsure=('R',)):
            L.family([lim], {'N'}, {'strict': {'dtMinPairBars': 1}, 'loose': {'dtMinPairBars': 1}}, unsure)
            item = lambda answer, v: {'answer': answer, 'kind': 'gallery', 'type': 'triple_top', 'source': '', 'pair_min': v}
            strict, loose, _, _ = L.derive([item('Y', v) for v in [7] * 4 + [12] * 16] + [item('R', v) for v in unsure_at])
            return strict['dtMinPairBars'], loose['dtMinPairBars']
        assert limits([5] * (L.SUPPORT - 1)) == (1, 1)
        assert limits([5] * L.SUPPORT) == (7, 1)
        assert limits([9] * L.SUPPORT) == (1, 1)            # unsure pictures among the accepted ones move nothing
        assert limits([5] * L.SUPPORT, ()) == (1, 1)        # a family without the rule
    finally:
        L.family(*saved)


def test_strict_follows_the_majority_where_the_answers_are_mixed():
    """CP164 (the user 2026-12-24: "Aturan mayoritas"): Strict gives up accepted pictures when at least SUPPORT more
    unsure or refused ones go with them; what lies beyond every accepted picture never pays for a cut among them; the
    user's screenshot cases pass; Loose and a family without the rule keep every accepted picture"""
    sys.path.insert(0, str(ROOT / 'scripts'))
    import chart_pattern_limits as L
    lim = ('dtMinPairBars', 'pair_min', 'min', True, None, '')
    saved = (L.LIMITS, L.REFUSE, L.BASE, L.UNSURE)
    try:
        item = lambda answer, v, kind='gallery': {'answer': answer, 'kind': kind, 'type': 'triple_top', 'source': '', 'pair_min': v}
        def limits(accepted_low, unsure_at, unsure=('R',), cases=()):
            L.family([lim], {'N'}, {'strict': {'dtMinPairBars': 1}, 'loose': {'dtMinPairBars': 1}}, unsure)
            strict, loose, _, _ = L.derive([item('Y', 12) for _ in range(16)] + [item('Y', 7) for _ in range(accepted_low)]
                                           + [item('R', v) for v in unsure_at] + [item('Y', v, 'case') for v in cases])
            return strict['dtMinPairBars'], loose['dtMinPairBars']
        assert limits(1, [9] * (L.SUPPORT + 1)) == (12, 1)              # one accepted lost for SUPPORT + 1 unsure
        assert limits(1, [9] * (L.SUPPORT + 1), ()) == (1, 1)           # a family without the rule
        assert limits(1, [9] * L.SUPPORT) == (1, 1)                     # a margin under SUPPORT moves nothing
        assert limits(2, [5] * (L.SUPPORT + 1) + [9] * L.SUPPORT) == (7, 1)     # the free move first; the rest is 3 against 2
        assert limits(2, [5] * (L.SUPPORT + 1) + [9] * (L.SUPPORT + 2)) == (12, 1)
        assert limits(1, [9] * (L.SUPPORT + 1), cases=[8]) == (1, 1)    # the user's case at 8 holds the limit: nothing to gain at 8
        assert limits(1, [6] * (L.SUPPORT + 1), cases=[8]) == (7, 1)    # beyond every accepted picture: out for nothing, the case untouched
    finally:
        L.family(*saved)


def test_the_share_that_counts_as_empty_is_the_one_that_parts_the_answers():
    """M1103, CP136: at 0.20 a refused picture passes among the accepted, at 0.30 it stands apart"""
    sys.path.insert(0, str(ROOT / 'scripts'))
    import chart_pattern_limits as L
    base = {l[1]: v for l in L.LIMITS_W for v in [(L.BASE_W['strict'][l[0]])]}
    item = lambda answer, a, b: {**base, 'answer': answer, 'kind': 'gallery', 'type': 'falling_wedge', 'source': '', 'empty_runs': {'0.20': a, '0.30': b}}
    items = [item('Y', 0.5 + i / 100, 0.3 + i / 100) for i in range(30)] + [item('N', 0.6, 0.8)]
    share, at = L.wedge_share(items)
    assert share == 0.3 and at[-1]['empty_run'] == 0.8


def test_an_answer_letter_no_set_holds_stops_the_derivation():
    """ERRORS M1111 (gallery R11, the first "L", neckline wrong, of a double or triple): every "Bukan" button of the page
    is a refusal, and a letter that is neither accepted, a refusal nor unsure fails loudly instead of being left out"""
    sys.path.insert(0, str(ROOT / 'scripts'))
    import re
    import chart_pattern_limits as L
    page = (ROOT / 'verification/chart_patterns/indicator_gallery.ts').read_text()
    buttons = re.findall(r"\['([A-Z])', '", page.split(": [['Y', 'Ya, layak']", 1)[1].split('\n', 1)[0])
    assert buttons and set(buttons) <= L.REFUSE | L.UNSURE, buttons      # the page's own list of a double's or triple's buttons
    item = lambda a: {'answer': a, 'kind': 'gallery', 'type': 'triple_top', 'source': ''}
    L.known([item(a) for a in ['Y', *buttons]], 'double and triple')
    with pytest.raises(SystemExit, match='answer Z'):
        L.known([item('Y'), item('Z')], 'double and triple')


def test_a_picture_chosen_another_way_sets_the_triples_second_way_only():
    """ERRORS M1112 (galleries R12 and R13; the user 2026-12-24: "cara how you detect it ini saja yang ditambahkan on top of
    existing engine"): accepted pictures another judge chose, closer together than the limits allow, move none of the
    limits all four types share; the same derivation on the triples those limits refuse gives the second way, which opens
    the distance and asks the larger move the answers of that region show; a double is no part of it"""
    sys.path.insert(0, str(ROOT / 'scripts'))
    import chart_pattern_limits as L
    limits = [('minSeparation', 'apart', 'min', True, None, ''), ('dtMinPriorTrend', 'prior', 'min', False, None, '')]
    base = {p: {'minSeparation': 10, 'dtMinPriorTrend': 1} for p in ('strict', 'loose')}
    saved = (L.LIMITS, L.REFUSE, L.BASE, L.UNSURE)
    try:
        L.family(limits, {'N'}, base, {'R'})
        item = lambda answer, apart, prior, via=None, type='triple_top': {'answer': answer, 'kind': 'gallery', 'type': type, 'source': '', 'apart': apart, 'prior': prior, **({'via': via} if via else {})}
        shown = [item('Y', 20, 1.5) for _ in range(12)] + [item('Y', 20, 1.5, type='double_top') for _ in range(12)] + [item('N', 6, 1.2) for _ in range(4)]
        picked = [item('Y', 5, 3.0, 'eye') for _ in range(6)] + [item('Y', 6, 2.6, 'rule') for _ in range(4)]
        old = [item('R', 7, 1.4) for _ in range(5)] + [item('Y', 7, 1.4)]      # the region's older answers: mostly unsure after a small move
        every = shown + picked + old
        strict, loose, _, _ = L.derive([i for i in every if not i.get('via')])
        # the first way keeps its starting value (one accepted picture beyond it is no support); M1112: with the picked ones in, it opens for all
        assert strict['minSeparation'] == 10 and L.derive(every)[0]['minSeparation'] == 5
        second, _, region, seen = L.triple_second(every, strict, loose)
        assert region == {'N': 4, 'R': 5, 'Y': 11} and seen == {'Y': 10}
        assert second == {'minSeparation': 5, 'dtMinPriorTrend': 2.6}
        # no accepted picture in the region: no second way; and a double sets none
        assert L.triple_second(shown + old[:5], strict, loose)[0] is None
        assert L.triple_second(shown + [{**i, 'type': 'double_top'} for i in picked], strict, loose)[0] is None
    finally:
        L.family(*saved)
    with pytest.raises(SystemExit, match='via guess'):
        L.render([{'answer': 'Y', 'kind': 'gallery', 'type': 'triple_top', 'source': '', 'via': 'guess'}])
