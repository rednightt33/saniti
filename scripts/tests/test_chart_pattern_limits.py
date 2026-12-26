"""CP102 (the user 2026-12-19: "aturan ini tidak bisa di hardcode ya.. harus terus di adjust berdasarkan jawaban saya
distribusinya dimana"): apps/edge-bff/chartpatterns/src/calibration.ts is what scripts/chart_pattern_limits.py derives
from verification/chart_patterns/labels/reversal.json now. A red run: rebuild the labels if the answers changed
(verification/chart_patterns/reversal_labels.ts), then `python3 scripts/chart_pattern_limits.py --write`."""
import re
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
    """M1306: one accepted picture past the starting value moves nothing, SUPPORT of them do"""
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
    """M1307, CP136: at 0.20 a refused picture passes among the accepted, at 0.30 it stands apart"""
    sys.path.insert(0, str(ROOT / 'scripts'))
    import chart_pattern_limits as L
    base = {l[1]: v for l in L.LIMITS_W for v in [(L.BASE_W['strict'][l[0]])]}
    item = lambda answer, a, b: {**base, 'answer': answer, 'kind': 'gallery', 'type': 'falling_wedge', 'source': '', 'empty_runs': {'0.20': a, '0.30': b}}
    items = [item('Y', 0.5 + i / 100, 0.3 + i / 100) for i in range(30)] + [item('N', 0.6, 0.8)]
    share, at = L.wedge_share(items)
    assert share == 0.3 and at[-1]['empty_run'] == 0.8


def test_an_answer_letter_no_set_holds_stops_the_derivation():
    """ERRORS M1315 (gallery R11, the first "L", neckline wrong, of a double or triple): every "Bukan" button of the page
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
    """ERRORS M1316 (galleries R12 and R13; the user 2026-12-24: "cara how you detect it ini saja yang ditambahkan on top of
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
        # the first way keeps its starting value (one accepted picture beyond it is no support); M1316: with the picked ones in, it opens for all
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


def _docs():
    """the label files as main() reads them, and the script"""
    import copy
    import json
    sys.path.insert(0, str(ROOT / 'scripts'))
    import chart_pattern_limits as L
    read = lambda p: json.loads(p.read_text())
    wave = read(L.LABELS_A)
    return L, copy.deepcopy, {'items': read(L.LABELS)['items'], 'witems': read(L.LABELS_W)['items'], 'aitems': wave['items'], 'pull': read(L.LABELS_P),
                               'outcomes': read(L.OUTCOMES_P), 'pole': read(L.POLE_CUT_P), 'with': wave.get('pole_cut'), 'sideways': (read(L.LABELS_S), read(L.PASSED_S))}


def _render(L, d, pending=None, **over):
    k = {**d, **over}
    return L.render(k['items'], k['witems'], k['aitems'], L.pullback_items(k['pull']), k['outcomes'], k['pole'], k['with'], pending, k['sideways'])


def test_box_labels_read_with_another_pole_reader_or_with_none_named_are_refused():
    """re-check rc1 A3-3, A3-4 (ERRORS M1332): the box limits are derived from labels read WITH the pole reader the answers
    give; labels read with another one, or that do not say, stop the derivation"""
    L, copy, d = _docs()
    assert d['with'] is not None and _render(L, d) == L.OUT.read_text()
    other = {**d['with'], 'cutBars': d['with']['cutBars'] + 1}
    with pytest.raises(SystemExit, match='was read with the pole reader'):
        _render(L, d, **{'with': other})
    with pytest.raises(SystemExit, match='was read with the pole reader'):
        _render(L, d, **{'with': None})


def test_outcomes_counted_at_another_blade_limit_are_refused():
    L, copy, d = _docs()
    stale = copy(d['outcomes']); stale['strict_min_reach'] = round(stale['strict_min_reach'] + 0.05, 3)
    with pytest.raises(SystemExit, match='were counted at wave.minReach'):
        _render(L, d, outcomes=stale)


def test_first_writes_a_marked_file_the_check_refuses_so_the_tools_can_read_the_new_values():
    """re-check rc1 A3-1 (ERRORS M1332): when answers move the blade limit or the pole reader, the outcomes and the box
    labels wait to be read again by tools that read this file. --first writes it from the labels as they are, marked; the
    file is not what --check accepts, and it carries the new values the tools need"""
    L, copy, d = _docs()
    stale = copy(d['outcomes']); stale['strict_min_reach'] = round(stale['strict_min_reach'] + 0.05, 3)
    other = {**d['with'], 'cutBars': d['with']['cutBars'] + 1}
    pending = []
    text = _render(L, d, pending, outcomes=stale, **{'with': other})
    assert len(pending) == 2 and text.startswith('/* ' + L.PENDING_MARK), pending
    assert text != L.OUT.read_text() and L.PENDING_MARK not in L.OUT.read_text(), 'the committed file is never a pending one'
    for name in ('WAVE_PULLBACK_LIMITS', 'WAVE_POLE_CUT', 'WAVE_CHANCE', 'WAVE_BOX_LIMITS'):
        assert f'export const {name} = ' in text, name
    assert _render(L, d, []) == L.OUT.read_text(), 'nothing waiting: --first writes the same file'


def test_a_final_test_gallery_sets_nothing_whatever_else_its_entry_says():
    """re-check rc1 A3-3: F2 is both `held` and of the test period; taking `held` away must still leave it out"""
    L, copy, d = _docs()
    base = L.pullback_items(d['pull'])
    doc = copy(d['pull'])
    finals = [g for g in doc['galleries'] if g.get('set') in ('test', 'redraw')]      # a redraw holds pictures of the test period (Q1)
    assert {g['set'] for g in finals} == {'test', 'redraw'}
    assert finals, 'the labels hold a final-test gallery'
    for g in finals:
        g.pop('held', None)
        for i in g['items']:
            i['answer'] = 'P'; i['pole_reader'] = sorted(L.READERS_P)[0]
    assert L.pullback_items(doc) == base
    # the tag and the set must agree: a final-test tag without the set, and the set under another tag, both stop it
    for tag, st in (('F2b', None), ('f3', None), ('P9', 'test')):
        bad = copy(d['pull']); g = copy(bad['galleries'][0]); g['tag'] = tag; g.pop('set', None)
        if st:
            g['set'] = st
        bad['galleries'].append(g)
        with pytest.raises(SystemExit, match='disagree between their tag'):
            L.pullback_items(bad)


def test_a_held_gallery_sets_nothing_until_it_is_released():
    """re-check rc1 A3-3: the held galleries' readers are not the ones that judge the limit today, so nothing showed that
    `held` is read; here a held training gallery is given a picture of a judging reader"""
    L, copy, d = _docs()
    base = L.pullback_items(d['pull'])
    doc = copy(d['pull']); g = next(g for g in doc['galleries'] if g.get('held') and g.get('set') != 'test')
    g['items'][0]['pole_reader'] = sorted(L.READERS_P)[0]
    assert L.pullback_items(doc) == base, 'held: its picture sets nothing'
    g.pop('held')
    assert len(L.pullback_items(doc)) == len(base) + 1, 'released: it sets one'


def test_an_unknown_letter_of_the_pullback_or_the_pole_answers_stops_the_derivation():
    L, copy, d = _docs()
    doc = copy(d['pull']); g = next(g for g in doc['galleries'] if not g.get('held') and g.get('set') != 'test'); i = next(i for i in g['items'] if i['pole_reader'] in L.READERS_P); i['answer'] = 'Q'
    with pytest.raises(SystemExit, match='answer Q'):
        _render(L, d, pull=doc)
    for part in ('poles', 't3'):
        pole = copy(d['pole']); pole[part][0]['answer'] = 'Q'
        with pytest.raises(SystemExit, match='holds answer Q'):
            L.pole_cut(pole)


def test_the_pole_floor_must_part_the_accepted_cut_poles_from_the_refused():
    L, copy, d = _docs()
    pole = copy(d['pole'])
    fine = min(t['new_atr'] for t in pole['t3'] if t['reader'] == 'box' and t['answer'] in L.CUT_FINE)
    old = next(t for t in pole['t3'] if t['reader'] == 'box' and t['answer'] == 'L')
    old['new_atr'] = fine + 1
    with pytest.raises(SystemExit, match='floor of the pole reader'):
        L.pole_cut(pole)


def test_box_outcomes_counted_with_other_box_limits_or_another_pole_reader_are_refused():
    """EXEC-CHART-PATTERNS CP205 (3): the box reading's chance stands for the box limits it was counted with"""
    L, copy, d = _docs()
    text = _render(L, d)
    assert re.search(r"  box: \{\n    crypto: \[0\.\d+.*\],\n    stock: \[0\.\d+.*\],\n  \},\n\} as const;", text)
    for part, name in (('limits', 'maxBoxSlope'), ('pole_cut', 'cutMinAtr')):
        stale = copy(d['outcomes']); stale['box'][part][name] = round(stale['box'][part][name] + 0.01, 3)
        with pytest.raises(SystemExit, match="the box reading's outcomes"):
            _render(L, d, outcomes=stale)
    gone = copy(d['outcomes']); del gone['box']
    with pytest.raises(SystemExit, match='are missing'):
        _render(L, d, outcomes=gone)
    pending = []
    assert 'box: {\n    crypto: [],\n    stock: [],' in _render(L, d, pending, outcomes=gone) and pending


def test_a_thin_band_of_the_chance_table_takes_the_share_of_the_band_before_it_together():
    L, copy, d = _docs()
    doc = copy(d['outcomes']); cls = sorted(doc['train']['counts'])[0]; rows = doc['train']['counts'][cls]
    rows[3]['shown'], rows[3]['went_on'] = L.CHANCE_MIN_SHOWN - 1, L.CHANCE_MIN_SHOWN - 1      # a thin band where every correction went on
    text = '\n'.join(L.chance_block(doc, doc['strict_min_reach']))
    import re
    share = [float(x) for x in re.search(cls + r': \[([^\]]+)\]', text).group(1).split(', ')]
    both = round((rows[2]['went_on'] + rows[3]['went_on']) / (rows[2]['shown'] + rows[3]['shown']), 2)
    assert share[2] == share[3] == both and both != 1.0, share


def _sideways(text, name):
    import json
    body = re.search(rf'{name} = \{{\n  strict: \{{ (.+?) \}},\n  loose: \{{ (.+?) \}},', text)
    return [{k: json.loads(v) for k, v in (x.split(': ') for x in part.split(', '))} for part in body.groups()]


def test_the_sideways_limits_hold_the_users_definition_and_loose_shows_all_strict_shows():
    """CP221: the zigzag of a box of the chart's own timeframe is the user's word, whatever the answers would allow, and a
    limit the passed-over boxes move in Strict moves in Loose too, so a box Strict shows is always one Loose shows"""
    L, copy, d = _docs()
    for doc in (d['sideways'], ({'items': [{**i, 'swings': 1} if i['answer'] == 'Y' else i for i in d['sideways'][0]['items']]}, d['sideways'][1])):
        text = '\n'.join(L.sideways_blocks(*doc))
        for name in ('SIDEWAYS_LIMITS', 'SIDEWAYS_LOW_LIMITS'):
            strict, loose = _sideways(text, name)
            for lim in L.LIMITS_S:
                assert L.looser(lim, strict[lim[0]], loose[lim[0]]) == loose[lim[0]], (name, lim[0], strict, loose)
        assert all(p['minSwings'] >= 4 and p['minTurns'] >= 4 for p in _sideways(text, 'SIDEWAYS_LIMITS')) and all(p['minTurns'] >= 3 for p in _sideways(text, 'SIDEWAYS_LOW_LIMITS'))
        # the public rule under both sizes: two touches a line, three weeks; the height is never bounded by the agent's eye
        assert all(p['minEach'] >= 2 and p['minBars'] >= 15 for n in ('SIDEWAYS_LIMITS', 'SIDEWAYS_LOW_LIMITS') for p in _sideways(text, n)) and not any('maxShare' in v for v in L.EYE_S.values())
        # a box the user refused with a reason passes neither profile on the figure that reads it (gallery SE8 g04); a box of the
        # chart's own timeframe is asked no fewer bars than a lower one's
        named = [i for i in doc[0]['items'] if i.get('named') and i['named'] != 'far']
        level = [i for i in doc[0]['items'] if i.get('named') == 'far']
        assert level and all(i['far'] > _sideways(text, 'SIDEWAYS_LIMITS')[0]['maxFar'] for i in level)      # gallery SM6: A and B level, Strict
        both = [p for n in ('SIDEWAYS_LIMITS', 'SIDEWAYS_LOW_LIMITS') for p in _sideways(text, n)]
        assert named and all(not L.passes(i, l, p[l[0]]) for i in named for l in L.LIMITS_S if l[1] == i['named'] for p in both)
        assert all(m['minBars'] >= w['minBars'] for m, w in zip(_sideways(text, 'SIDEWAYS_LIMITS'), _sideways(text, 'SIDEWAYS_LOW_LIMITS')))
        # Strict asks tops as level as in the boxes the user drew or praised (gallery SM5's sketch)
        level = [i['step'] for i in doc[0]['items'] if i['kind'] == 'case' and i['answer'] == 'Y']
        assert max(level) <= _sideways(text, 'SIDEWAYS_LIMITS')[0]['maxStep'] <= max(level) + 0.002
        # Strict is never wider than in the last gallery that met its target
        assert all(L.tighter(l, _sideways(text, n)[0][l[0]], held[l[0]]) == _sideways(text, n)[0][l[0]] for n, held in L.HELD_S.items() for l in L.LIMITS_S if l[0] in held)
        # every box the user drew with lines of their own passes Strict (galleries SE8 to SM7, HYPE/USDT), as a common channel or as a
        # complete one; the ones they praised pass Loose
        main = _sideways(text, 'SIDEWAYS_LIMITS')
        EXCUSED = {'bars': 'fullBars', 'bow': None, 'far': None}

        def holds(i, p):
            full = i['full'] <= p['maxFull']
            return all(L.passes(i, l, p[l[0]]) or full and l[1] in EXCUSED and (EXCUSED[l[1]] is None or i[l[1]] <= p[EXCUSED[l[1]]]) for l in L.LIMITS_S)
        drawn = [i for i in doc[0]['items'] if i.get('drawn')]
        if all(i['swings'] >= 4 for i in drawn):                 # not in the copy this test spoils above
            assert len(drawn) >= 5 and all(holds(i, main[0]) for i in drawn), [i['id'] for i in drawn if not holds(i, main[0])]
            assert all(holds(i, main[1]) for i in doc[0]['items'] if i['kind'] == 'case' and i['answer'] == 'Y')
        assert main[0]['minReal'] >= 3 and 0 < main[0]['maxFull'] < main[0]['maxStep'] and main[0]['fullBars'] >= main[0]['maxBars']
        spike = min(i['entry'] for i in doc[0]['items'] if i['answer'] in L.ACCEPT_S)
        assert spike >= 3 and all(p['minEntryBars'] >= spike for n in ('SIDEWAYS_LIMITS', 'SIDEWAYS_LOW_LIMITS') for p in _sideways(text, n))


def test_a_sideways_answer_letter_no_set_holds_stops_the_derivation():
    L, copy, d = _docs()
    doc = copy(d['sideways'][0])
    doc['items'][0]['answer'] = 'Q'
    with pytest.raises(SystemExit, match='Q'):
        L.sideways_blocks(doc, d['sideways'][1])
