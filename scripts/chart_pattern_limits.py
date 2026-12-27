"""EXEC-CHART-PATTERNS CP102 (the user 2026-12-19: "aturan ini tidak bisa di hardcode ya.. harus terus di adjust
berdasarkan jawaban saya distribusinya dimana"; "terserah dari mana, pokoknya benerin semuanya").

The limits of double and triple tops and bottoms are derived from the user's answers, never typed in. Input:
verification/chart_patterns/labels/reversal.json (written by verification/chart_patterns/reversal_labels.ts from the
answers, the galleries' keys and the user's screenshot cases: an answer and the figures each limit judges, per picture).
Output: apps/edge-bff/chartpatterns/src/calibration.ts, which the profiles read (config.ts).

How a limit is derived, the same for each (a limit passes a figure at or above it, `min`, or at or below it, `max`):
- The answers: Y accepts; N, O and P refuse (no pattern, another pattern, wrong points); R (unsure) counts for neither
  side in Loose and against the picture in Strict (below).
- Loose: the split of the figure that keeps the most Y and the fewest refusals (Y passing minus refusals passing),
  counted over the answers that pass every other limit (so a refusal another limit explains does not move this one);
  the limit sits halfway between the last value it keeps and the next value it refuses. With no refusal beyond the Y,
  the answers give no reason to refuse: the limit is the loosest Y. Repeated until no limit moves.
- Where the answers hold no refusal beyond a limit, it only loosens from the profile's starting value (BASE) to take in
  the accepted pictures: a gallery shows only what the old limits let through, so no picture past a value says nothing.
  It loosens only when SUPPORT accepted gallery pictures or more lie past the starting value: one early picture (W1 w04)
  had moved the wedge's narrowing from 20% to 2%, and channels no gallery had ever shown came through (I1: 7 of 24
  "lebih ke channel", CP132). The user's own cases always count.
- Strict: starts from STRICT_KEEP of the Y that Loose keeps (all of them since gallery R4, where the user accepted in
  Strict what a ninety-percent rule on every limit had dropped): each limit at the furthest accepted picture, never
  looser than Loose; with fewer than MIN_Y_STRICT such Y it equals Loose. Then the majority rule below.
- Strict follows the majority where the answers are mixed (the user 2026-12-24, CP164: "Aturan mayoritas"; before it
  CP159, gallery R8: "Strict tolak ragu"). An unsure answer counts against a picture in Strict only. A limit of Strict
  moves in to an accepted picture when that takes out at least SUPPORT more pictures answered unsure or refused than
  accepted ones, counted over what every limit of Strict shows at that moment. The moves that lose no accepted picture
  come first (CP159: to the furthest accepted one), so what lies beyond every accepted picture never pays for a cut
  among them (the last leg: four pictures out for nothing at 2 bars, then five against three at 3: no move). Then, of
  the moves that lose some, the one with the largest margin, the limit's own best split (of equal ones the fewest
  accepted lost). The count is taken again after each move, so a picture one limit explains moves no other. Why: where
  the user's eye is mixed at the far end of a figure, one accepted picture pinned the limit whatever stood beside it
  (the band after gallery R10, the neckline's two points on R11: ERRORS M1314). Loose is derived without the unsure
  answers and keeps its own split, so every accepted picture Strict gives up stays in Loose. Doubles and triples only
  (UNSURE): the wedge is at the user's checkpoint (CP153) and the continuation on hold.
- The user's own screenshot cases (kind "case", answer Y) pass both profiles whatever the split says; a reading the user
  rejected on their own screenshot (a case answered N, O or P, e.g. a triple where they drew a double) is refused, by
  the one limit that costs the fewest accepted gallery pictures.

A triple's second way to pass (the user 2026-12-24, after galleries R12 and R13: "cara how you detect it ini saja yang
ditambahkan on top of existing engine"; ERRORS M1316). The limits above are derived from the pictures the engine's own
limits showed and the user's cases. A picture that came another way carries `via` in the labels: `eye` (the agent's eye
chose it, gallery R12), `rule` (a rule on the figures chose it outside the limits, gallery R13), `second` (the engine
showed it by its second way). Such pictures set none of the limits above: accepted beyond a limit that all four types
share, they would open it for every double and triple, with no refusal beside them to hold it (M1316: the bars between two
tops from 12 to 4, the height from 3.03 to 1.65 ATR). They set the second way instead, the same derivation run again on a
narrower set: every answered triple the Strict limits above refuse, whatever way it came (the older answers there hold the
refusals), each limit starting from its value above. What comes out is a second set of the same limits; the engine reports
a triple that passes either set (config.ts tripleSecond). One set serves both profiles, the Strict one: the answers of
that region hold no blind picture of a small triple after a weak move (R12's eye asked for a strong one, R13's answers are
its strongest third), so Loose, which counts no unsure answer, would open there on no answer at all. When no accepted
picture passes the set, there is no second way (null). A double has none.

The sideways channel (the user 2026-12-25: "didetek oleh mata kamu, baru nanti diambil fingerprintnya. kita apply ke mesin
pendeteksi sideway"; "zigzagnya harus lebih jelas"; CP221). Its pictures are boxes the agent drew by eye on plain charts
(galleries SE1 to SE8), so no limit of the engine hid any: the starting values (BASE_S) are what the agent looked for. An
answer Y or F ("benar, tapi Lower TF") accepts. First the size that tells the two apart (the box's height against the
range around it, times its bars): the value that puts the most Y at or above it and F under it. Then the same derivation twice, on the
pictures at or above the size (the chart's own timeframe) and on those under it (a lower one): the user calls the zigzag
of the first not clear enough and the second nearly right, so one set cannot serve both. An unsure answer counts against
Strict, as for the doubles. Last, the boxes the agent's eye passed over on the same charts: the engine finds about three
times as many boxes as the eye marked, and no gallery showed the user one of those, so the answers alone let them through
(150 of 162). The unsure, the refused and the passed-over ones then move a few limits further (EYE_S; never the height: the user's
words), one after another and only when it pays: a wrong box counts COST_WRONG_S against an accepted one, a passed-over one, which is
the agent's eye and not the user's answer, COST_PASSED_S; a gallery of what the engine shows replaces them as it is answered.

    python3 scripts/chart_pattern_limits.py --write    # after reversal_labels.ts, with each new answer set
    python3 scripts/chart_pattern_limits.py --check    # the committed file equals what the answers give
"""
import argparse
import json
import math
import re
import sys
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
LABELS = ROOT / 'verification/chart_patterns/labels/reversal.json'
OUT = ROOT / 'apps/edge-bff/chartpatterns/src/calibration.ts'
STRICT_KEEP = 1.0   # gallery R4 (Strict, the pages' default): at 0.9 Strict refused 24 of the 61 pictures the user accepted
MIN_Y_STRICT = 10
SUPPORT = 3         # accepted gallery pictures past a starting value before it loosens without a refusal to set it
REFUSE = {'N', 'O', 'P', 'L'}   # every "Bukan" button of the page (indicator_gallery.ts BTN); `known` fails on a letter no set holds
UNSURE = {'R'}      # answers that count against a picture in Strict only (CP159); empty for the other families (`family`)
TRIPLES = {'triple_bottom', 'triple_top'}
VIA = {'eye', 'rule', 'second'}   # how a picture came to be shown when the engine's first way did not show it (the header)
# name in the profile, figure in the labels, side, whole number, which types it judges, what it is (for the file)
LIMITS = [
    ('minSeparation', 'apart', 'min', True, None, 'bars between the last two tops or bottoms'),
    ('maxLastPast', 'past', 'max', False, None, 'the last top or bottom past the ones before (share of the height)'),
    ('maxLastShort', 'short', 'max', False, None, 'the last top or bottom short of the ones before (share of the height)'),
    ('necklineTol', 'neck_diff', 'max', False, TRIPLES, "a triple's two neckline highs apart (share of the height)"),
    ('extremumTol', 'mid_diff', 'max', False, TRIPLES, "a triple's middle bottom apart from the first or the last (share of the height)"),
    ('dtMinPriorTrend', 'prior', 'min', False, None, 'the move into the pattern (heights)'),
    ('dtMinHeightAtr', 'height_atr', 'min', False, None, 'the height (ATR)'),
    ('dtMaxFormationBars', 'formation', 'max', True, None, 'bars from the first top or bottom to the breakout'),
    ('dtMaxWaitBars', 'wait', 'max', True, None, 'bars from the last top or bottom to the breakout'),
    ('dtMinLegAB', 'leg_ab', 'min', True, None, 'bars from the first bottom to the first neckline high (A to B)'),
    ('dtMinLegBC', 'leg_bc', 'min', True, None, 'bars from the last neckline high to the last bottom (B to C)'),
    # gallery R6, two screenshots: a first leg of 3 bars against a last one of 33 (r15); "terlalujauh titik A ke titik B" (r17)
    ('dtMinLegRatio', 'leg_ratio', 'min', False, None, 'the shorter of the first and the last leg against the longer'),
    ('dtMaxLastLegAtr', 'leg_bc_atr', 'max', False, None, 'bars of the last leg for each ATR of height'),
    # the user's sketch on gallery R8 (A and B: the bars between neighbouring bottoms; X1 and X2: the humps between them; Y
    # is the two legs above): "panjang A B, Y dan X1 X2 juga diperhatikan, on equal footing with other fingerprint"
    ('dtMinPairBars', 'pair_min', 'min', True, TRIPLES, "a triple's closest two neighbouring tops or bottoms (bars)"),
    ('dtMinPairRatio', 'pair_ratio', 'min', False, TRIPLES, "a triple's shorter distance between neighbouring tops or bottoms against the longer"),
    ('dtMinHumpBars', 'hump', 'min', True, None, 'the narrowest hump between two tops or bottoms (bars across its upper half)'),
    ('dtMinHumpRatio', 'hump_ratio', 'min', False, TRIPLES, "a triple's narrower hump against the wider"),
    ('dtMaxBand', 'band', 'max', False, TRIPLES, "a triple's three tops or bottoms, the highest against the lowest (share of the height)"),
]


# the values each profile held before any derivation: a limit the answers give no refusal beyond moves only to take in
# the accepted pictures, never tighter than this (a gallery shows only what the old limits let through, so an absence of
# pictures past a value is no answer against it)
BASE = {'strict': {'minSeparation': 10, 'maxLastPast': 0.15, 'maxLastShort': 0.15, 'necklineTol': 0.25, 'extremumTol': 0.15, 'dtMinPriorTrend': 1.5,
                   'dtMinHeightAtr': 4, 'dtMaxFormationBars': 150, 'dtMaxWaitBars': 5000, 'dtMinLegAB': 1, 'dtMinLegBC': 1, 'dtMinLegRatio': 0, 'dtMaxLastLegAtr': 5000,
                   'dtMinPairBars': 1, 'dtMinPairRatio': 0, 'dtMinHumpBars': 0, 'dtMinHumpRatio': 0, 'dtMaxBand': 1},
        'loose': {'minSeparation': 7, 'maxLastPast': 0.25, 'maxLastShort': 0.25, 'necklineTol': 0.4, 'extremumTol': 0.25, 'dtMinPriorTrend': 1.2,
                  'dtMinHeightAtr': 3, 'dtMaxFormationBars': 250, 'dtMaxWaitBars': 5000, 'dtMinLegAB': 1, 'dtMinLegBC': 1, 'dtMinLegRatio': 0, 'dtMaxLastLegAtr': 5000,
                   'dtMinPairBars': 1, 'dtMinPairRatio': 0, 'dtMinHumpBars': 0, 'dtMinHumpRatio': 0, 'dtMaxBand': 1}}


def looser(lim, a, b):
    return min(a, b) if lim[2] == 'min' else max(a, b)


def tighter(lim, a, b):
    return max(a, b) if lim[2] == 'min' else min(a, b)


def applies(item, lim):
    return item.get(lim[1]) is not None and (lim[4] is None or item['type'] in lim[4])


def passes(item, lim, t):
    if not applies(item, lim):
        return True
    v = item[lim[1]]
    return v >= t - 1e-12 if lim[2] == 'min' else v <= t + 1e-12


def rounded(lim, t):
    """a whole number inward of the split (a split falls between two values), three decimals outward of it (so a value the
    limit keeps, a case above all, is never rounded out)"""
    if lim[3]:
        return int(math.ceil(t - 1e-9)) if lim[2] == 'min' else int(math.floor(t + 1e-9))
    return math.floor(t * 1000 + 1e-9) / 1000 if lim[2] == 'min' else math.ceil(t * 1000 - 1e-9) / 1000


def backed(items, lim, start):
    """enough accepted gallery pictures lie past a starting value to loosen it"""
    return sum(1 for i in items if i['answer'] == 'Y' and i['kind'] == 'gallery' and applies(i, lim) and not passes(i, lim, start)) >= SUPPORT


def split(items, lim):
    """the Loose value of one limit over the items that pass every other limit"""
    pts = [i for i in items if applies(i, lim) and (i['answer'] == 'Y' or i['answer'] in REFUSE)]
    ys = [i[lim[1]] for i in pts if i['answer'] == 'Y']
    if not ys:
        return None, {'y': 0, 'refused': 0}
    vals = sorted({i[lim[1]] for i in pts})
    if lim[2] == 'max':
        vals = vals[::-1]                       # loosest first: a `max` limit loosens upwards
    best, best_t = None, None
    for t in vals:                              # ties keep the looser value (seen first)
        score = sum(1 for i in pts if passes(i, lim, t) and i['answer'] == 'Y') - sum(1 for i in pts if passes(i, lim, t) and i['answer'] in REFUSE)
        if best is None or score > best:
            best, best_t = score, t
    refused = [i for i in pts if not passes(i, lim, best_t) and i['answer'] in REFUSE]
    loosest_y = min(ys) if lim[2] == 'min' else max(ys)
    if not refused:
        t = loosest_y
    else:                                       # halfway to the next value it refuses
        beyond = [i[lim[1]] for i in pts if not passes(i, lim, best_t)]
        nxt = max(beyond) if lim[2] == 'min' else min(beyond)
        t = (best_t + nxt) / 2
    for c in items:                             # the user's cases pass
        if c['kind'] == 'case' and c['answer'] == 'Y' and applies(c, lim):
            t = min(t, c[lim[1]]) if lim[2] == 'min' else max(t, c[lim[1]])
    kept_y = sum(1 for i in pts if i['answer'] == 'Y' and passes(i, lim, t))
    return t, {'y': len(ys), 'y_kept': kept_y, 'refused': sum(1 for i in pts if i['answer'] in REFUSE), 'refused_out': sum(1 for i in pts if i['answer'] in REFUSE and not passes(i, lim, t))}


def refuse_cases(items, loose, evidence):
    """a reading the user rejected on their own screenshot (a case answered N, O or P) is refused: by the one limit that
    refuses it at the least cost, the fewest accepted gallery pictures lost, never a Y case; the limit moves just past it
    (halfway to the nearest value on the kept side)"""
    for c in [i for i in items if i['kind'] == 'case' and i['answer'] in REFUSE]:
        if not all(passes(c, l, loose[l[0]]) for l in LIMITS):
            continue
        best = None
        for lim in LIMITS:
            if not applies(c, lim):
                continue
            v = c[lim[1]]
            inside = [i[lim[1]] for i in items if applies(i, lim) and (i[lim[1]] > v if lim[2] == 'min' else i[lim[1]] < v)]
            if not inside:
                continue
            near = min(inside) if lim[2] == 'min' else max(inside)
            t = rounded(lim, (v + near) / 2)
            if passes(c, lim, t) or any(i['kind'] == 'case' and i['answer'] == 'Y' and not passes(i, lim, t) for i in items):
                continue
            cost = sum(1 for i in items if i['kind'] == 'gallery' and i['answer'] == 'Y' and passes(i, lim, loose[lim[0]]) and not passes(i, lim, t))
            if best is None or cost < best[0]:
                best = (cost, lim, t)
        if best is None:
            sys.exit(f'chart_pattern_limits: no limit refuses the case {c["source"]} without refusing a Y case')
        cost, lim, t = best
        loose[lim[0]] = t
        evidence.setdefault(lim[0], {})['by_case'] = f'{c["source"]} (costs {cost} Y)'


def known(items, name):
    """an answer letter that is neither accepted, a refusal nor unsure would be left out of every count without a word
    (gallery R11: "L", neckline wrong, the first of its kind for a double or triple, ERRORS M1315)"""
    odd = sorted({i['answer'] for i in items} - {'Y'} - REFUSE - UNSURE)
    if odd:
        raise SystemExit(f'chart_pattern_limits: the {name} labels hold answer {", ".join(odd)}, which is neither Y, a refusal {sorted(REFUSE)} nor unsure {sorted(UNSURE)}: add it to the set it belongs to')


def triple_second(items, strict, loose):
    """the second way a triple may pass (the header): the same derivation on the answered triples the Strict limits refuse,
    each limit starting from its value in force. Returns the set (None when no accepted picture passes it), the evidence per
    limit, and the answers of the region and of what the set shows"""
    region = [i for i in items if i['type'] in TRIPLES and not all(passes(i, l, strict[l[0]]) for l in LIMITS)]
    saved = (LIMITS, REFUSE, BASE, UNSURE)
    family(LIMITS, REFUSE, {'strict': dict(strict), 'loose': dict(loose)}, UNSURE)
    try:
        second, _, ev, _ = derive(region)
    finally:
        family(*saved)
    count = lambda xs: {a: sum(1 for i in xs if i['answer'] == a) for a in sorted({i['answer'] for i in xs})}
    shown = [i for i in region if all(passes(i, l, second[l[0]]) for l in LIMITS)]
    return (second if any(i['answer'] == 'Y' for i in shown) else None), ev, count(region), count(shown)


def derive(items):
    doubt = [i for i in items if i['answer'] in UNSURE]
    if UNSURE:                                  # Loose and the rest of Strict are derived without them
        items = [i for i in items if i['answer'] not in UNSURE]
    loose = {}
    for lim in LIMITS:                          # start: no limit
        loose[lim[0]] = -math.inf if lim[2] == 'min' else math.inf
    evidence = {}
    # per limit, which items it refuses now: kept beside the limits, so each round reads it instead of judging anew
    out = {lim[0]: [not passes(i, lim, loose[lim[0]]) for i in items] for lim in LIMITS}
    refused_by = [sum(col) for col in zip(*out.values())]
    for _ in range(20):
        moved = False
        for lim in LIMITS:
            mine = out[lim[0]]
            others = [i for i, n, m in zip(items, refused_by, mine) if n == m]      # no other limit refuses it
            t, ev = split(others, lim)
            if t is None:
                continue
            evidence[lim[0]] = ev
            if t != loose[lim[0]]:
                loose[lim[0]], moved = t, True
                now = [not passes(i, lim, t) for i in items]
                refused_by = [n - m + w for n, m, w in zip(refused_by, mine, now)]
                out[lim[0]] = now
        if not moved:
            break
    for lim in LIMITS:                          # no refusal beyond: only loosen from the starting value
        if evidence.get(lim[0], {}).get('refused_out', 0) == 0:
            start = BASE['loose'][lim[0]]
            loose[lim[0]] = looser(lim, start, loose[lim[0]]) if math.isfinite(loose[lim[0]]) and backed(items, lim, start) else start
            for c in items:                     # the user's cases pass
                if c['kind'] == 'case' and c['answer'] == 'Y' and applies(c, lim):
                    loose[lim[0]] = looser(lim, loose[lim[0]], c[lim[1]])
    loose = {k: rounded(next(l for l in LIMITS if l[0] == k), v) for k, v in loose.items()}
    refuse_cases(items, loose, evidence)
    kept = [i for i in items if i['answer'] == 'Y' and all(passes(i, l, loose[l[0]]) for l in LIMITS)]
    strict = {}
    for lim in LIMITS:
        ys = sorted(i[lim[1]] for i in kept if applies(i, lim))
        t = loose[lim[0]]
        if len(ys) >= MIN_Y_STRICT:
            q = ys[int(math.floor((1 - STRICT_KEEP) * (len(ys) - 1)))] if lim[2] == 'min' else ys[int(math.ceil(STRICT_KEEP * (len(ys) - 1)))]
            if evidence.get(lim[0], {}).get('refused_out', 0) == 0:
                q = looser(lim, BASE['strict'][lim[0]], q) if backed(items, lim, BASE['strict'][lim[0]]) else BASE['strict'][lim[0]]
            t = tighter(lim, t, q)
        for c in items:
            if c['kind'] == 'case' and c['answer'] == 'Y' and applies(c, lim):
                t = min(t, c[lim[1]]) if lim[2] == 'min' else max(t, c[lim[1]])
        strict[lim[0]] = rounded(lim, t)
    while UNSURE:                               # Strict follows the majority where the answers are mixed (the header)
        best = None
        pool = [u for u in items + doubt if all(passes(u, l, strict[l[0]]) for l in LIMITS)]    # what Strict shows now
        for lim in LIMITS:
            if sum(1 for i in kept if applies(i, lim)) < MIN_Y_STRICT:
                continue
            case = None                         # the user's cases pass
            for c in items:
                if c['kind'] == 'case' and c['answer'] == 'Y' and applies(c, lim):
                    case = c[lim[1]] if case is None else looser(lim, case, c[lim[1]])
            for v in sorted({i[lim[1]] for i in pool if i['answer'] == 'Y' and applies(i, lim)}):   # a limit stands at an accepted picture
                q = rounded(lim, v if case is None else looser(lim, v, case))
                if tighter(lim, strict[lim[0]], q) == strict[lim[0]]:
                    continue                    # the limit stands there already, or tighter
                gone = [u['answer'] for u in pool if applies(u, lim) and not passes(u, lim, q)]
                lost, out = sum(1 for a in gone if a == 'Y'), sum(1 for a in gone if a in REFUSE or a in UNSURE)
                if out - lost >= SUPPORT and (best is None or (lost == 0, out - lost, -lost) > best[0]):
                    best = ((lost == 0, out - lost, -lost), lim, q, out, lost)
        if best is None:
            break
        strict[best[1][0]] = best[2]
        e = evidence.setdefault(best[1][0], {})
        e['majority'] = (e.get('majority', (0, 0))[0] + best[3], e.get('majority', (0, 0))[1] + best[4])
    return strict, loose, evidence, len(kept)


# the wedges (CP109, the user 2026-12-20: "Ok, wedge dulu.. galeri"; gallery K1): falling and rising wedge, from
# verification/chart_patterns/labels/wedge.json (wedge_answer_labels.ts); every letter but Y and R refuses there
LABELS_W = ROOT / 'verification/chart_patterns/labels/wedge.json'
LIMITS_W = [
    ('minHeightAtr', 'size', 'min', False, None, 'the width (ATR)'),
    ('minBars', 'bars_min', 'min', True, None, 'bars from the first point to the last high'),
    ('maxBars', 'length', 'max', True, None, 'bars from the first point to the breakout'),
    ('minOpenWidth', 'open', 'min', False, None, 'the width left where the price leaves (share of the first width)'),
    ('minConverge', 'converge', 'min', False, None, 'how much the lines narrow'),
    ('maxOneSide', 'one_side', 'max', False, None, 'the price on one side of the middle (share of the length)'),
    ('containTol', 'below', 'max', False, None, 'the last low under the lower line (share of the width)'),
    ('minLastLeg', 'last_leg_share', 'min', False, None, 'the last leg of four points (share of the width)'),
    ('minAnchorSpan', 'span', 'min', False, None, "the shorter line's two points apart (share of the length)"),
    ('maxDrift', 'drift', 'max', False, None, 'the steeper line (widths)'),
    ('minLegBars', 'shortest_leg', 'min', True, None, 'bars of the shortest leg'),
    ('minLastLegBars', 'last_leg', 'min', True, None, 'bars from the last high to the last low'),
    ('maxLastLowAbove', 'last_low_short', 'max', False, None, 'the last low short of the low before it (share of the height)'),
    ('maxWaitBars', 'wait', 'max', True, None, 'bars from the close that left the wedge to the breakout'),
    # gallery I1, the screenshot of i18: the price left the wedge and wandered longer than it had been inside
    ('maxWaitShare', 'wait_share', 'max', False, None, 'those bars against the bars spent inside the wedge'),
    # gallery I2, the user's X on i20 and i23: "ada gap besar"; gallery I3, on i14: "ada space X besar" (wedge_share below)
    ('maxEmptyRun', 'empty_run', 'max', False, None, 'the longest run of bars leaving over emptyOver of the width empty on one side (share of the bars inside)'),
]


BASE_W = {'strict': {'minHeightAtr': 3, 'minBars': 15, 'maxBars': 120, 'minOpenWidth': 0.25, 'minConverge': 0.2, 'maxOneSide': 0.5, 'containTol': 0.1,
                     'minLastLeg': 0.4, 'minAnchorSpan': 0.3, 'maxDrift': 2, 'minLegBars': 4, 'minLastLegBars': 5, 'maxLastLowAbove': 0.2, 'maxWaitBars': 60, 'maxWaitShare': 5000, 'maxEmptyRun': 1},
          'loose': {'minHeightAtr': 2.5, 'minBars': 12, 'maxBars': 200, 'minOpenWidth': 0.1, 'minConverge': 0.2, 'maxOneSide': 0.65, 'containTol': 0.15,
                    'minLastLeg': 0.3, 'minAnchorSpan': 0.3, 'maxDrift': 2, 'minLegBars': 4, 'minLastLegBars': 5, 'maxLastLowAbove': 0.2, 'maxWaitBars': 60, 'maxWaitShare': 5000, 'maxEmptyRun': 1}}


# continuation type A (CP113, gallery C2): verification/chart_patterns/labels/wave.json (wave_answer_labels.ts); every
# letter but Y and R refuses (K box too short, B type B, O another pattern, N no pattern)
LABELS_A = ROOT / 'verification/chart_patterns/labels/wave.json'
LIMITS_A = [
    ('minBoxBars', 'box_bars', 'min', True, None, "the box's span X (bars)"),
    ('minBoxPole', 'box_pole', 'min', False, None, 'the box against the pole (its bars over the pole\'s)'),
    ('maxBoxSlope', 'slope', 'max', False, None, 'the slope of the box\'s closes (poles)'),
    ('maxBoxDepth', 'depth', 'max', False, None, 'the box\'s low under its top (poles)'),
    ('maxPriorMove', 'prior', 'max', False, None, 'the move against the pole before it (poles)'),
    ('minPoleAtr', 'pole_atr', 'min', False, None, 'the pole (ATR)'),
    ('maxPoleBars', 'pole_bars', 'max', True, None, 'the pole (bars)'),
    # CP120, CP122: the zigzag on both sides, the touches of the box's breakout line and of its far line
    ('minTouchTop', 'touches_top', 'min', True, None, "the touches of the box's breakout line"),
    ('minTouchBottom', 'touches_bottom', 'min', True, None, "the touches of the box's far line"),
    # CP124: the box as a double (2) or triple (3) top or bottom by the reversal rules, 0 none
    ('minBoxShape', 'box_shape', 'min', True, None, 'the box as a double (2) or triple (3) top or bottom'),
    ('minShapeHeightAtr', 'box_shape_height', 'min', False, None, 'the height of that double or triple (ATR)'),
]
BASE_A = {p: {'minBoxBars': 8, 'minBoxPole': 0, 'maxBoxSlope': 0.6, 'maxBoxDepth': 0.6, 'maxPriorMove': 3, 'minPoleAtr': 4, 'maxPoleBars': 250, 'minTouchTop': 0, 'minTouchBottom': 0, 'minBoxShape': 0, 'minShapeHeightAtr': 0} for p in ('strict', 'loose')}


# the continuation as a pullback to buy (CP173 to CP177, galleries P1 to P4; the user 2026-12-24: "yang saya mau adalah
# kepala cangkul itu panjang enough, baru ke titik dia terdetek oleh filter kita"): verification/chart_patterns/labels/
# pullback.json. The limit is of main's reading of the continuation (wave.ts, a pole of pole.ts), so only the pictures
# whose pole that reader read judge it: pole_reader `engine` (what the engine showed) and `flag` (scanPoles); a picture
# drawn on the box reading's pole (`move`, from the start of the whole move) measures the pause against another pole and
# is the box reading's (its own minBoxPole). Every "Bukan" letter refuses; an unsure answer counts against a picture in
# Strict only and Strict follows the majority (CP159, CP164, applied here as for the doubles and triples: the user's
# unsure pictures are the pauses of the smallest reach). Loose keeps its own split.
LABELS_P = ROOT / 'verification/chart_patterns/labels/pullback.json'
READERS_P = {'engine', 'flag'}
LIMITS_P = [
    ('minReach', 'reach', 'min', False, None, "the blade main's reading needs to show a correction, from the pole's end to the price now: the pause's bars over the pole's bars and the last close's depth under the pole's end over the pole's height, as one distance (CP179 \"A: lama dan dalam\", CP182 \"A: sembunyikan dulu\")"),
]
REFUSE_P = {'P', 'L', 'D', 'T', 'N'}
BASE_P = {p: {'minReach': 0} for p in ('strict', 'loose')}


# how often a shown continuation went on (CP180, CP183; the user 2026-12-24: "itu d catat saja internally di mesin agar
# ketika peluang butuh dikeluarin, then its ready"): counts per class of market and band of the last close's depth under
# the pole's end (verification/chart_patterns/labels/pullback_outcomes.json, written by pullback_outcome_counts.py from
# the training sets). The table is the share that went on in each band; a band with fewer shown corrections than
# CHANCE_MIN_SHOWN is read together with the band before it. The counts are of the corrections Strict shows, so they
# stand for one limit: when the answers move wave.minReach, the outcomes are counted again before the table is written.
OUTCOMES_P = ROOT / 'verification/chart_patterns/labels/pullback_outcomes.json'
CHANCE_MIN_SHOWN = 1000


PENDING_MARK = 'PENDING: '


def wait_or_stop(pending, message):
    """a part of the file that waits for labels another tool reads from this very file (the outcomes counted at the blade
    limit, the box labels read with the pole reader): refused, or with --first written from the labels as they are and
    marked, so that the tools can read the new values and refresh their labels (re-check rc1 A3-1: the refusal came before
    the write, and the tools read the old values: no way through)"""
    if pending is None:
        raise SystemExit(message)
    pending.append(message)


def chance_shares(doc):
    """per class of market the share of the shown corrections that went on, one per band; a band under CHANCE_MIN_SHOWN takes the share of the one before it together"""
    out, notes = {}, []
    for cls, rows in sorted(doc['train']['counts'].items()):
        share, groups = [], []
        for r in rows:
            if groups and r['shown'] < CHANCE_MIN_SHOWN:
                groups[-1].append(r)
            else:
                groups.append([r])
        for g in groups:
            shown, on = sum(r['shown'] for r in g), sum(r['went_on'] for r in g)
            share += [round(on / shown, 2) if shown else None] * len(g)
        out[cls] = share
        notes.append(f"{cls}: {sum(r['shown'] for r in rows)} shown corrections of {sum(n for s, n in doc['train']['poles_by_set'].items() if s.startswith('idx_') == (cls == 'stock'))} poles")
    return out, notes


def chance_gaps(doc, out):
    """out of sample: per class the distance of each band's share from the table's, where the band holds CHANCE_MIN_SHOWN"""
    return {cls: [abs(t['went_on'] / t['shown'] - out[cls][k]) for k, t in enumerate(rows) if t['shown'] >= CHANCE_MIN_SHOWN] for cls, rows in doc.get('test', {}).get('counts', {}).items()}


def chance_block(doc, strict_min_reach, pending=None, box_read=None):
    if doc['strict_min_reach'] != strict_min_reach:
        wait_or_stop(pending, f"chart_pattern_limits: the outcomes of {OUTCOMES_P.relative_to(ROOT)} were counted at wave.minReach {doc['strict_min_reach']}, the answers now give {strict_min_reach}: "
                         'write this file with --write --first, collect them again (verification/chart_patterns/pullback_gallery.ts --engine --around --outcomes-out, then pullback_outcome_counts.py --write), then --write (CHART_PATTERNS.md section 6)')
    out, notes = chance_shares(doc)
    gaps = chance_gaps(doc, out)
    box = doc.get('box')
    if box is None or (box_read is not None and {'limits': box['limits'], 'pole_cut': box['pole_cut']} != box_read):
        wait_or_stop(pending, f"chart_pattern_limits: the box reading's outcomes of {OUTCOMES_P.relative_to(ROOT)} " + ('are missing' if box is None else f"were counted with {box['limits']} and the pole reader {box['pole_cut']}, the answers now give {box_read}") + ': '
                         'write this file with --write --first, collect them again (verification/chart_patterns/box_outcomes.ts, then pullback_outcome_counts.py --box-train --box-test --write), then --write')
    bout, bnotes = chance_shares(box) if box else ({c: [] for c in out}, ['no counts yet'])
    def spread(g):
        return '; '.join(f"{c} at most {100 * max(x):.1f} points, on average {100 * sum(x) / len(x):.1f}" for c, x in sorted(g.items()) if x) or 'none recorded'
    lines = ['/* How often a continuation shown inside its pause went on (a close beyond the pole\'s end), by how far the last close is below the pole\'s end:',
             f"   band k is k x step to (k + 1) x step pole heights, the last band everything from there on. From the counts of {OUTCOMES_P.relative_to(ROOT)}",
             f"   (CP180, CP183; the training sets, the engine of {doc['engine']}, the corrections Strict shows at wave.minReach {doc['strict_min_reach']}): " + '; '.join(notes) + '.',
             f"   Out of sample (the poles from each dataset's test_from on), a band's distance from this table: {spread(gaps)}.",
             '   box: the same of the box reading (CP205 (3), the user 2026-12-25: "Catatan internal dilengkapi untuk semua pola continuation"), by its own counts: another pole, and to go on is a close beyond',
             "   the box's highest high" + (f" (the engine of {box['engine']}): " + '; '.join(bnotes) + f'. Out of sample: {spread(chance_gaps(box, bout))}.' if box else ': no counts yet.'),
             '   Internal: no page shows it; the engine states it in a pattern\'s fingerprint (wave.ts chance_goes_on). */',
             'export const WAVE_CHANCE = {',
             f"  step: {doc['step']},"]
    lines += [f"  {cls}: [{', '.join(str(x) for x in share)}]," for cls, share in out.items()]
    lines += ['  box: {'] + [f"    {cls}: [{', '.join(str(x) for x in share)}]," for cls, share in bout.items()] + ['  },']
    return lines + ['} as const;']


POLE_CUT_P = ROOT / 'verification/chart_patterns/labels/pole_cut.json'
POLE_FINE, POLE_REFUSED, CUT_FINE, CUT_REFUSED = {'Y', 'V'}, {'Z', 'S', 'N'}, {'B', 'K'}, {'L', 'S'}


def pole_cut(doc):
    """the continuation's own pole reader (wave.ts poleCuts and boxPole; CP185 to CP188), from labels/pole_cut.json alone:
    no limit of the box enters, so the box's limits can be derived from labels read with this pole without a loop.
    1. The floor (cutMinAtr): the smallest pole, in average ranges, that the user called right or fine in gallery T3
       among the poles the cut made; every pole the user refused there for the old one ("tiang lama yang benar") has to
       be under it. A cut is taken only down to a pole of at least the floor.
    2. The form: every form of the table is read with that floor (the last start of its chain when that pole is at
       or above the floor, else the whole move) on the judged poles of the box reader. A pole left whole is right when the user
       accepted the whole move and wrong when they refused it; a pole cut to the one T3 showed is right when the user
       called it right or fine there and wrong otherwise; a pole of one of the user's named cases (drawn or
       called exact by the user) that is cut is wrong; any other pole cut elsewhere is unknown. Most right minus wrong wins;
       among equals the fewest unknown, then the form T3 showed (its poles are the ones judged)."""
    odd = sorted({p['answer'] for p in doc['poles']} - POLE_FINE - POLE_REFUSED) + sorted({t['answer'] for t in doc['t3']} - CUT_FINE - CUT_REFUSED - {'R'})
    if odd:
        raise SystemExit(f'chart_pattern_limits: {POLE_CUT_P.relative_to(ROOT)} holds answer {", ".join(odd)}, which no set of the pole reader holds')
    seen = [t for t in doc['t3'] if t['reader'] == 'box']
    fine, old = [t['new_atr'] for t in seen if t['answer'] in CUT_FINE], [t['new_atr'] for t in seen if t['answer'] == 'L']
    floor = math.floor(min(fine) * 100) / 100
    if any(x >= floor for x in old):
        raise SystemExit(f'chart_pattern_limits: in gallery T3 a cut pole the user refused for the old one ({max(old)} average ranges) is not under the smallest one accepted ({min(fine)}): '
                         'the size of the pole does not separate them, the floor of the pole reader needs another figure')
    shown = {(t['from'], t['from_id']): t for t in doc['t3']}
    box = [p for p in doc['poles'] if p['reader'] == 'box']

    def bars(p, k):
        chain = p['chains'][k]
        return chain[-1][0] if chain and chain[-1][1] >= floor else p['pole_bars']

    def score(k):
        right = wrong = unknown = 0
        for p in box:
            b, t = bars(p, k), shown.get((p['from'], p['id']))
            if b == p['pole_bars']:
                right, wrong = right + (p['answer'] in POLE_FINE), wrong + (p['answer'] in POLE_REFUSED)
            elif t and b == t['new_bars'] and t['answer'] != 'R':
                right, wrong = right + (t['answer'] in CUT_FINE), wrong + (t['answer'] in CUT_REFUSED)
            elif p['from'] == 'case':
                wrong += 1                 # a pole the user drew or called exact, cut
            else:
                unknown += 1
        return right, wrong, unknown
    scores = [score(k) for k in range(len(doc['forms']))]
    best = max(range(len(scores)), key=lambda k: (scores[k][0] - scores[k][1], -scores[k][2], doc['forms'][k] == doc['t3_form'], -k))
    share, nbars, size = doc['forms'][best].split('|')
    whole = (sum(p['answer'] in POLE_FINE for p in box), sum(p['answer'] in POLE_REFUSED for p in box))
    main = [p for p in doc['poles'] if p['reader'] == 'main']
    values = {'cutShare': float(share), 'cutBars': int(nbars), 'cutSize': float(size), 'cutMinAtr': floor}
    return values, [
        "/* The continuation's own pole reader (wave.ts poleCuts and boxPole; CP185 to CP188): the rule that starts the box reading's pole after the last long move against it,",
        f"   from {POLE_CUT_P.relative_to(ROOT)} alone (no limit of the box enters: the box's limits below are derived from labels read WITH this pole, one way).",
        f"   cutMinAtr (a cut is taken only down to a pole of this many average ranges): the smallest cut pole the user called right or fine in gallery T3 ({min(fine)}; {len(fine)} such poles of the box reader),",
        f"   above the {len(old)} they refused for the old pole (at most {max(old) if old else '-'}).",
        f"   The form: of {len(doc['forms'])} forms read with that floor on the {len(box)} judged poles of the box reader (galleries P5, T1, T2 and the user's {sum(p['from'] == 'case' for p in box)} named cases: {whole[0]} accepted, {whole[1]} refused as the whole move),",
        f"   this one is right on {scores[best][0]}, wrong on {scores[best][1]}, not judged on {scores[best][2]}; the whole move alone: right on {whole[0]}, wrong on {whole[1]}."
        f" {sum(1 for k in scores if k[0] - k[1] == scores[best][0] - scores[best][1] and k[2] == scores[best][2])} forms score the same: the one gallery T3 showed is kept.",
        f"   The {len(main)} judged poles of main's reading (pole.ts, {sum(p['answer'] in POLE_REFUSED for p in main)} refused) are not cut. */",
        'export const WAVE_POLE_CUT = { ' + ', '.join(f'{k}: {v}' for k, v in values.items()) + ' } as const;']


def pullback_items(doc):
    """the flat items of labels/pullback.json: the gallery pictures of the readers that judge the limit, and the cases. A
    gallery marked `held` (with the reason and the register row that releases it) sets no limit yet"""
    # a gallery of the final test period (its tag F<n>, its key and its entry say set test; CP191) never sets a limit
    # nor does a redraw (set redraw, gallery Q1; CP204 (4)): its pictures were judged before, some of them of that period
    odd = [g['tag'] for g in doc['galleries'] if g['tag'][:1].upper() == 'F' and g.get('set') != 'test' or g.get('set') == 'test' and re.fullmatch(r'F\d+', g['tag']) is None]
    if odd:
        raise SystemExit(f'chart_pattern_limits: the pullback galleries {", ".join(odd)} disagree between their tag (F<n> is the final test period) and their set')
    out = [{**i, 'kind': 'gallery', 'type': 'continuation', 'gallery': g['tag']} for g in doc['galleries'] if not g.get('held') and g.get('set') not in ('test', 'redraw') for i in g['items'] if i['pole_reader'] in READERS_P]
    return out + [{**c, 'kind': 'case', 'type': 'continuation'} for c in doc['cases']]


# the sideways channel (the header); figures of labels/sideways.json, written by verification/chart_patterns/sideways_answer_labels.ts
LABELS_S = ROOT / 'verification/chart_patterns/labels/sideways.json'
PASSED_S = ROOT / 'verification/chart_patterns/labels/sideways_passed.json'     # the boxes the agent's eye passed over (sideways_passed.ts)
LIMITS_S = [
    ('minBars', 'bars', 'min', True, None, 'bars of the box'),
    ('maxBars', 'bars', 'max', True, None, 'bars of the box'),
    ('minTouches', 'touches', 'min', True, None, 'touches of its two lines together'),
    ('minEach', 'each', 'min', True, None, 'touches of the less touched line'),
    ('minSwings', 'swings', 'min', True, None, 'the times its closes come to its two sides in turn: the zigzag'),
    ('maxOneSide', 'one_side', 'max', False, None, 'the longest stretch before the closes pass from one side to the other (share of the bars): the zigzag'),
    ('minCross', 'cross', 'min', True, None, 'crossings of its middle: the zigzag'),
    ('maxSlope', 'slope', 'max', False, None, 'the lean of its closes (share of the height)'),
    ('maxBow', 'bow', 'max', False, None, 'the bend of its closes (share of the height)'),
    ('minHeightAtr', 'height_atr', 'min', False, None, 'the height (ATR)'),
    ('maxShare', 'share', 'max', False, None, 'the height against the range of its bars and the ones before it'),
    # gallery SM1, two screenshots: "harga naik dulu, kemudian baru ada channel di bawahnya candle peak"
    ('minEntryBars', 'entry', 'min', True, None, 'bars from under the box over a peak above it and down to its start (60: no such peak)'),
    ('maxHead', 'head', 'max', False, None, 'the share of the height only its first bars hold'),
    # gallery SE8: "garis horizontal tidak sejajar dengan titik"; the sketch: "berapa banyak candlenya" from line to line
    ('maxHalves', 'halves', 'max', False, None, 'how far each half of the box stays from the two lines, together (share of the height)'),
    ('minTurns', 'turns', 'min', True, None, 'its turns: the price goes from one line to the other, at least legShare of the height'),
    # gallery SM4: "hampir ada kaya double top + double bottom besar kalau fat sideways"; 0 for a box less high than fatFrom
    ('maxLevel', 'level', 'max', False, None, 'a fat box: how far its second top or its second bottom stays from the line (share of the height)'),
    # the sketch of gallery SM5: "baik high/ close atau wick 1 dan 2 sejajar dengan jarak 1 dan 2 (X) yang proper"
    ('maxStep', 'step', 'max', False, None, 'the greatest step from one top at the breakout line to the next (share of the height)'),
    # gallery SM6: "A dan B biasanya tidak menyentuh (either close atau wicknya) garis horizontal yang sama"
    ('maxFar', 'far', 'max', False, None, 'the same at the other line'),
    # gallery SM7: "titik A kurang jelas that they are a swing high"
    ('minReal', 'real', 'min', True, None, 'its real swings: turns the price came to and left again'),
    # gallery SM8: "kalau titik ini touch ke horizontal line bawah, baru pantas disebut sideways"
    ('maxSecond', 'second', 'max', False, None, 'how far its second top or its second bottom stays from the line, any box'),
    ('minPrices', 'prices', 'min', True, None, 'the different prices its bodies stand at'),
    ('minLeg', 'leg', 'min', False, None, 'the bars from one line to the other, on average'),
]
ACCEPT_S = {'Y', 'F'}
REFUSE_S = {'A', 'L', 'M', 'C', 'N'}
# maxShare 1: its start had been .6, the tallest the agent had looked for, and stood as a limit no answer had set; of the 11 answered
# boxes higher than half the range around them 10 were accepted (EXEC CP227)
BASE_S = {p: {'minBars': 20, 'maxBars': 80, 'minTouches': 4, 'minEach': 2, 'minSwings': 3, 'maxOneSide': 0.6, 'minCross': 3, 'maxSlope': 0.6, 'maxBow': 0.3, 'minHeightAtr': 1, 'maxShare': 1, 'minEntryBars': 0, 'maxHead': 0.1, 'maxHalves': 2, 'minTurns': 0, 'maxLevel': 1, 'maxStep': 1, 'maxFar': 1, 'minReal': 0, 'maxSecond': 1, 'minPrices': 0, 'minLeg': 0} for p in ('strict', 'loose')}
# the limits the boxes passed over may move: what they differ in from the accepted ones. Not the height (maxShare), though the eye
# passed tall boxes over: the user on gallery SE7, "Kalau semakin tinggi atau gapnya semakin tinggi, then it's likely a main time
# frame sideways", so only an answer may bound it
# the bend too: the user's answer M is "miring atau melengkung", and the eye passed bent boxes over
# and since gallery SM5 the bars of a leg (half the X of the user's sketch), the step from top 1 to top 2 and the touches
EYE_S = {n: ('minBars', 'minCross', 'maxBow', 'minLeg', 'maxStep', 'minTouches') for n in ('SIDEWAYS_LIMITS', 'SIDEWAYS_LOW_LIMITS')}
# how much a wrong box counts against a right one. A half until gallery SM5 (14 of 24 accepted, after 22 and 17): the limits had grown
# wider from round to round. Of 48 ways tried (weights, least gain, number of moves) these are among those that hold best in galleries
# left out: 39 of the 49 engine's boxes of the chart's own timeframe they show are right, against 44 of 60 without them (EXEC CP229)
COST_WRONG_S, COST_PASSED_S, PAY_S, MOVES_S = 1.5, 0.5, 2, 3
NEAR_S = 2
# three real swings: A, the turn at the other line, B (the user's sketches of galleries SM5 and SM6 and the words on SM7)
REAL_S = 3
# the Strict limits of the last gallery that met its target (SM8, 20 of 24 accepted, EXEC CP233; SM6 before it): the derivation may only tighten them.
# After SM3 (22 of 24) each new answer set widened some, nobody had judged the boxes that then came in, and SM4 gave 17 and SM5 14.
# Replace them when a later gallery meets its target, with the limits it was drawn with
HELD_S = {
    'SIDEWAYS_LIMITS': {'minBars': 32, 'maxBars': 89, 'minTouches': 4, 'minEach': 2, 'minSwings': 4, 'maxOneSide': 1.0, 'minCross': 3, 'maxSlope': 0.6, 'maxBow': 0.339, 'minHeightAtr': 1.0, 'maxShare': 1.0, 'minEntryBars': 7, 'maxHead': 0.334, 'maxHalves': 0.568, 'minTurns': 4, 'maxLevel': 0.158, 'maxStep': 0.137, 'maxFar': 0.218, 'minReal': 3, 'minLeg': 0.0},
    'SIDEWAYS_LOW_LIMITS': {'minBars': 27, 'maxBars': 80, 'minTouches': 4, 'minEach': 2, 'minSwings': 2, 'maxOneSide': 0.97, 'minCross': 1, 'maxSlope': 0.6, 'maxBow': 0.354, 'minHeightAtr': 1.0, 'maxShare': 1.0, 'minEntryBars': 6, 'maxHead': 0.556, 'maxHalves': 0.568, 'minTurns': 3, 'maxLevel': 0.158, 'maxStep': 1.0, 'maxFar': 1.0, 'minReal': 0, 'minLeg': 0.0},
}
# a definition in the user's own words and not a split of the answers: "menyentuh ... BEBERAPA KALI" (2026-12-16), "zigzagnya harus
# lebih jelas" (2026-12-25, of the chart's own timeframe): the price comes to each side of the box at least twice. A V or a bowl is 3
# and turns at least four times, two highs and two lows (the public minimum; of the answered boxes with three turns more were doubted
# or refused than accepted, EXEC CP227)
# a lower timeframe's box: three, so one line is come back to; two turns are one leg, and touch nothing "beberapa kali" (of the answered
# boxes with two, 4 accepted and 3 not: the answers do not decide it)
FLOOR_S = {'SIDEWAYS_LIMITS': {'minSwings': 4, 'minTurns': 4}, 'SIDEWAYS_LOW_LIMITS': {'minTurns': 3}}
# the public rule under the answers' own limits (the user 2026-12-25: "tetap ada panjang minimal. Dan sesuai dengan aturan yang tadi
# kamu research, ataupun berdasarkan sampel-sampel kita"; EXEC CP223): two highs and two lows at least, and three weeks (15 bars), under
# which a range is a flag (StockCharts ChartSchool). The answers are stricter on the length: what they derive stands above it
PUBLIC_S = {'minEach': 2, 'minBars': 15}


def eye_passed(limits, items, gone, may):
    """move the limits `may`, one after another and MOVES_S of them at most, so that the wrong boxes go and the right ones stay (the
    header): each time the move that brings the most, as long as it brings PAY_S accepted boxes' worth. A box unsure or refused
    counts COST_WRONG_S against, one the eye passed over COST_PASSED_S. A move stands at the value of an accepted box and never loses a box
    the user drew or praised (kind case)"""
    by = {l[0]: l for l in LIMITS_S}
    ok = lambda i, m: all(passes(i, l, m[l[0]]) for l in LIMITS_S)
    good, bad = [i for i in items if i['answer'] == 'Y'], [i for i in items if i['answer'] != 'Y']
    seen = [i for i in gone if ok(i, limits)]
    shown = lambda xs, m: sum(1 for i in xs if ok(i, m))
    pool = [(1, i) for i in good if ok(i, limits)] + [(-COST_WRONG_S, i) for i in bad if ok(i, limits)] + [(-COST_PASSED_S, i) for i in seen]
    best = dict(limits)
    for _ in range(MOVES_S):
        top = (0, None)
        for name in may:
            lim = by[name]
            for v in sorted({i[lim[1]] for w, i in pool if w == 1}, reverse=lim[2] == 'max'):
                q = tighter(lim, best[name], rounded(lim, v))
                out = [(w, i) for w, i in pool if not passes(i, lim, q)]
                if any(i['kind'] == 'case' for w, i in out if w == 1):
                    break
                brings = -sum(w for w, _ in out)
                if brings > top[0] + 1e-9:
                    top = (brings, name, q)
        if top[0] < PAY_S:
            break
        best[top[1]] = top[2]
        pool = [(w, i) for w, i in pool if passes(i, by[top[1]], top[2])]
    if best == limits:
        return limits, None
    pc = lambda xs, m: f'{shown(xs, m)} of {len(xs)}'
    return best, f'accepted {pc(good, best)} (by the limits above {pc(good, limits)}), unsure or refused {pc(bad, best)} ({pc(bad, limits)}), passed over {pc(seen, best)} ({len(seen)})'


def sideways_blocks(doc, passed):
    """the share that parts Y from F, then the limits of each side of it (the header)"""
    items = doc['items']
    odd = sorted({i['answer'] for i in items} - ACCEPT_S - REFUSE_S - {'R'})
    if odd:
        raise SystemExit(f'chart_pattern_limits: the sideways labels hold answer {", ".join(odd)}, which is neither accepted {sorted(ACCEPT_S)}, a refusal {sorted(REFUSE_S)} nor unsure')
    told = [i for i in items if i['answer'] in ACCEPT_S]
    vals = sorted({i['size'] for i in told})
    right = lambda t: sum(1 for i in told if (i['size'] < t) == (i['answer'] == 'F'))
    # the middle of the cuts that are right for as many boxes as the best one but for NEAR_S of them: the curve is flat around
    # its top, and one gallery (SM1, 24 answers) had moved the single best cut from 0.255 to 0.201
    cuts = [(vals[n - 1] + vals[n]) / 2 for n in range(1, len(vals))]
    most = max(right(c) for c in cuts)
    near = [c for c in cuts if right(c) >= most - NEAR_S]
    size = round((min(near) + max(near)) / 2, 3)
    # the spike before a box is the user's rule for every size (one of the two screenshots is a small box): one value, the
    # shortest an accepted box has
    spike = min(i['entry'] for i in told)
    # a box the user refused with a reason (`named`, sideways_answer_labels.ts): the limit on the figure that reads it stands just
    # past it, halfway to the nearest accepted box, for every size
    said = {}
    for i in items:
        lim = next((l for l in LIMITS_S if l[1] == i.get('named')), None)
        if lim:
            inside = [j[lim[1]] for j in told if (j[lim[1]] > i[lim[1]] if lim[2] == 'min' else j[lim[1]] < i[lim[1]])]
            near = min(inside) if lim[2] == 'min' else max(inside)
            said[lim[0]] = tighter(lim, said.get(lim[0], BASE_S['loose'][lim[0]]), round((i[lim[1]] + near) / 2, 3))
    level = said.pop('maxFar', None)      # tops and bottoms A and B level: asked of the chart's own timeframe alone (below)
    # a channel complete on both lines (`channel_full`, the user on HYPE/USDT with gallery SM7): the boxes the user drew that are longer,
    # more bent or less level at one more turn than a common box may be. Their four real swings in a row stand on the lines; as near to
    # them (maxFull), a box is excused from those three limits and may be as long as the longest of them (fullBars). The derivation
    # reads such a box as if it kept them
    common = HELD_S['SIDEWAYS_LIMITS']
    over = [i for i in items if i.get('drawn') and (i['bars'] > common['maxBars'] or i['bow'] > common['maxBow'] or level is not None and i['far'] > level)]
    full = {'maxFull': rounded(('maxFull', 'full', 'max', False), max(i['full'] for i in over)), 'fullBars': max(i['bars'] for i in over)} if over else {'maxFull': 0, 'fullBars': 0}
    if full['maxFull'] >= 1:
        raise SystemExit('chart_pattern_limits: a box the user drew passes neither as a common channel nor as a complete one')
    excused = lambda i: i if i['full'] > full['maxFull'] else {**i, 'bars': min(i['bars'], common['maxBars']), 'bow': min(i['bow'], common['maxBow']), 'far': min(i['far'], level if level is not None else 1)}
    items, seen = [excused(i) for i in items], [excused(i) for i in passed['items']]
    count = lambda a: sum(1 for i in told if i['answer'] == a)
    lines = [f'/* The sideways channel (CP221 to CP233): galleries SE1 to SE8 (boxes the agent drew by eye), SM1 to SM8 (the engine\'s own; labels/sideways.json), and the {len(passed["items"])} boxes its eye passed over on the same charts',
             f'   (labels/sideways_passed.json). size: a box whose height, as a share of the range of its bars and the ones before it, times its bars is under {size} is a lower timeframe\'s; right for {right(size)} of {len(told)} accepted boxes (Y {count("Y")}, F {count("F")}). */']
    fmt = lambda d: '{ ' + ', '.join(f'{k}: {v}' for k, v in d.items()) + ' }'
    # the lower timeframe's first: a box of the chart's own timeframe is the greater one, so its least length is no shorter
    least = {'strict': 0, 'loose': 0}
    for name, title, side in (('SIDEWAYS_LOW_LIMITS', 'A box that reads as one of a lower timeframe.', lambda i: i['size'] < size), ('SIDEWAYS_LIMITS', "A box of the chart's own timeframe.", lambda i: i['size'] >= size)):
        part = [{**i, 'answer': 'Y' if i['answer'] in ACCEPT_S else i['answer'], 'type': 'sideways'} for i in items if side(i)]
        text = block(name, title, part, LIMITS_S, REFUSE_S, BASE_S, unsure={'R'})
        limits = {p: {k: json.loads(v) for k, v in (x.split(': ') for x in re.search(rf'  {p}: {{ ([^}}]+) }}', '\n'.join(text)).group(1).split(', '))} for p in ('strict', 'loose')}
        gone, notes = [i for i in seen if side(i)], []
        for p in limits:
            floor = {**PUBLIC_S, **FLOOR_S.get(name, {}), 'minEntryBars': spike, **said}
            floor['minBars'] = max(floor['minBars'], least[p])
            limits[p].update({l[0]: tighter(l, limits[p][l[0]], floor[l[0]]) for l in LIMITS_S if l[0] in floor})
        was = limits['strict']
        limits['strict'], note = eye_passed(was, part, gone, EYE_S[name])
        # what moved in Strict moves in Loose too: a box Strict shows is always one Loose shows
        moved = {k: limits['strict'][k] for k in EYE_S[name] if limits['strict'][k] != was[k]}
        limits['loose'].update({l[0]: tighter(l, limits['loose'][l[0]], moved[l[0]]) for l in LIMITS_S if l[0] in moved})
        # the user's own definition of the chart's own timeframe (the sketches of galleries SM5 and SM6: A and B on one horizontal line).
        # At the breakout line Strict asks tops as level as in the boxes the user drew or praised; at the other line the step stands just
        # under the boxes the user refused for it (`named`), and Loose asks what the drawn ones have. A lower timeframe's box is asked
        # neither: 29 of the engine's 31 are right without (EXEC CP230)
        drawn = [i for i in part if i['kind'] == 'case' and i['answer'] == 'Y']
        if name == 'SIDEWAYS_LIMITS' and drawn:
            by = {l[0]: l for l in LIMITS_S}
            most = {k: rounded(by[k], max(i[by[k][1]] for i in drawn)) for k in ('maxStep', 'maxFar')}
            limits['strict']['maxStep'] = tighter(by['maxStep'], limits['strict']['maxStep'], most['maxStep'])
            limits['strict']['maxFar'] = tighter(by['maxFar'], limits['strict']['maxFar'], level if level is not None else most['maxFar'])
            limits['loose']['maxFar'] = tighter(by['maxFar'], limits['loose']['maxFar'], looser(by['maxFar'], most['maxFar'], limits['strict']['maxFar']))
            left = lambda f: sum(1 for i in part if f(i) and all(passes(i, l, limits['strict'][l[0]]) for l in LIMITS_S))
            mine = lambda i: i['gallery'].startswith('SM')
            notes.append(f'   A and B on one line, from the {len(drawn)} boxes the user drew or praised and the ones refused for it: Strict {{ maxStep: {limits["strict"]["maxStep"]}, maxFar: {limits["strict"]["maxFar"]} }}, Loose {{ maxFar: {limits["loose"]["maxFar"]} }}; Strict shows {left(lambda i: i["answer"] == "Y")} accepted and {left(lambda i: i["answer"] != "Y")} unsure or refused, of the engine\'s own galleries {left(lambda i: i["answer"] == "Y" and mine(i))} and {left(lambda i: i["answer"] != "Y" and mine(i))}.')
        if name == 'SIDEWAYS_LIMITS':
            limits['strict']['minReal'] = REAL_S
            # each line touched twice, by the second swing too, as near as in the boxes the user drew or praised (w24, gallery SM8)
            limits['strict']['maxSecond'] = tighter(by['maxSecond'], limits['strict']['maxSecond'], rounded(by['maxSecond'], max(i['second'] for i in drawn)))
            show = lambda want: sum(1 for i in part if (i['answer'] == 'Y') == want and all(passes(i, l, limits['strict'][l[0]]) for l in LIMITS_S))
            notes.append(f'   Strict alone, the user\'s words (galleries SM7 and SM8): {{ minReal: {REAL_S}, maxSecond: {limits["strict"]["maxSecond"]} }}, A, the turn at the other line and B, and each line reached by a second swing; {show(True)} accepted and {show(False)} unsure or refused boxes left as they were drawn. A complete channel: {fmt(full)}, from the {len(over)} boxes the user drew that a common one\'s limits refuse.')
        held = {l[0]: HELD_S[name][l[0]] for l in LIMITS_S if l[0] in HELD_S.get(name, {}) and tighter(l, limits['strict'][l[0]], HELD_S[name][l[0]]) != limits['strict'][l[0]]}
        limits['strict'].update(held)
        if held:
            notes.append(f'   Held as in the last gallery that met its target (Strict): {fmt(held)}.')
        least = {p: limits[p]['minBars'] for p in limits}
        notes.append(f'   By the user\'s words (the script): {fmt(floor)}; the spike\'s bars are the fewest any of the {len(told)} accepted boxes has.')
        notes.append('   The boxes the eye passed over: ' + (f'{fmt(moved)} in both profiles; {note}.' if moved else 'no limit moved.'))
        head = [x for x in text if not x.startswith(('export', '  strict', '  loose', '}'))]
        head[-1] = head[-1].removesuffix(' */')
        notes[-1] += ' */'
        lines += head + notes + [f'export const {name} = {{', f'  strict: {fmt({**limits["strict"], **(full if name == "SIDEWAYS_LIMITS" else {"maxFull": 0, "fullBars": 0})})},', f'  loose: {fmt({**limits["loose"], **(full if name == "SIDEWAYS_LIMITS" else {"maxFull": 0, "fullBars": 0})})},'] + ([f'  size: {size},'] if name == 'SIDEWAYS_LOW_LIMITS' else []) + ['} as const;']
    return lines


def family(limits, refuse, base, unsure=frozenset()):
    """derive with another family's limits, refusals and starting values (the functions above read the globals); only the
    doubles and triples count an unsure answer against Strict (UNSURE)"""
    global LIMITS, REFUSE, BASE, UNSURE
    LIMITS, REFUSE, BASE, UNSURE = limits, refuse, base, set(unsure)


def block(name, title, items, limits, refuse, base, more=None, notes=(), unsure=frozenset()):
    saved = (LIMITS, REFUSE, BASE, UNSURE)
    family(limits, refuse, base, unsure)
    try:
        strict, loose, ev, kept = derive(items)
    finally:
        family(*saved)
    n = {a: sum(1 for i in items if i['answer'] == a) for a in sorted({i['answer'] for i in items})}
    lines = [f'/* {title} Answers read: ' + ', '.join(f'{k} {v}' for k, v in n.items()) + f'; Y kept by Loose: {kept}.']
    for lim in limits:
        e = ev.get(lim[0], {})
        lines.append(f'   {lim[0]} ({lim[5]}): Strict {strict[lim[0]]}, Loose {loose[lim[0]]}; Y {e.get("y", 0)}, kept {e.get("y_kept", 0)}; refusals {e.get("refused", 0)}, refused here {e.get("refused_out", 0)}'
                     + (f'; moved to refuse {e["by_case"]}' if 'by_case' in e else '')
                     + (f'; Strict moved in by the majority: {e["majority"][0]} unsure or refused pictures beyond it, {e["majority"][1]} accepted' if 'majority' in e else '') + '.')
    lines += [f'   {x}' for x in notes]
    lines[-1] += ' */'
    fmt = lambda d: '{ ' + ', '.join(f'{k}: {v}' for k, v in {**d, **(more or {})}.items()) + ' }'
    return lines + [f'export const {name} = {{', f'  strict: {fmt(strict)},', f'  loose: {fmt(loose)},', '} as const;']


def wedge_refuse(items):
    return {i['answer'] for i in items} - {'Y', 'R'}


def wedge_share(items):
    """the share of the width that counts as empty (emptyOver), and the items with their empty_run at that share: of the
    shares the labels carry, the one whose limit keeps the most accepted and passes the fewest refused, and then leaves the
    widest room between the last accepted and the next refused (typed as a third at first, it let I3 i14 through, CP136)"""
    best = None
    for share in sorted({k for i in items for k in (i.get('empty_runs') or {})}):
        at = [{**i, 'empty_run': (i.get('empty_runs') or {}).get(share)} for i in items]
        saved = (LIMITS, REFUSE, BASE, UNSURE)
        family(LIMITS_W, wedge_refuse(items), BASE_W)
        try:
            _, loose, _, kept = derive(at)
            others = [i for i in at if i['empty_run'] is not None and all(passes(i, l, loose[l[0]]) for l in LIMITS if l[0] != 'maxEmptyRun')]
        finally:
            family(*saved)
        t, wrong = loose['maxEmptyRun'], [i['empty_run'] for i in others if i['answer'] in wedge_refuse(items)]
        inside = [i['empty_run'] for i in others if i['answer'] == 'Y' and i['empty_run'] <= t]
        room = min([w for w in wrong if w > t], default=1) - max(inside, default=0)
        score = (kept - sum(1 for w in wrong if w <= t), round(room, 6))
        if best is None or score > best[0]:
            best = (score, share, at)
    return float(best[1]), best[2]


def line_tol(items):
    """how far past a line (share of the width there) a close may be and still stand on it (lineTol), and the evidence. From
    the user's own cases: for each, the drawings of the same breakout the engine picks from (consolidation.ts `fit`: fewest
    closes past the lines by more than the tolerance, then most touches, then longest) and the one the user drew. Of the
    tolerances, the span that shows the user's drawing in the most cases (the lowest such span), at its middle, so
    neither the case below it nor the one above it sits on the edge"""
    groups = [(i['source'], prof, g) for i in items if i.get('drawings') for prof, g in i['drawings'].items() if g and len(g) > 1]
    rank = lambda q, t: (sum(1 for x in q['past'] if x > t), -q['touches'], -q['bars'])

    def right(t):
        return sum(1 for _, _, g in groups if min(g, key=lambda q: rank(q, t))['wanted'] and sum(1 for q in g if rank(q, t) == min(rank(z, t) for z in g)) == 1)
    steps = sorted({0.0} | {x for _, _, g in groups for q in g for x in q['past'] if x < 1})
    scores = [right(t) for t in steps]
    if not steps or not scores:
        return 0.0, 'no case'
    a = b = scores.index(max(scores))
    while b + 1 < len(steps) and scores[b + 1] == scores[a]:
        b += 1
    lo, hi = steps[a], steps[b + 1] if b + 1 < len(steps) else steps[b]
    return round((lo + hi) / 2, 3), f'{max(scores)} of {len(groups)} drawings of the user\'s cases shown from {lo:.3f} to {hi:.3f}, {scores[0]} at 0'


def tidy_max(items):
    """the mark `tidy` (CP144): the median, over the wedges the user accepted, of the longest over the shortest distance
    between their points; never a gate"""
    v = sorted(i['gap_ratio'] for i in items if i['answer'] == 'Y' and i.get('gap_ratio') is not None)
    if not v:
        return 1.0, 0
    return round((v[(len(v) - 1) // 2] + v[len(v) // 2]) / 2, 2), len(v)


def render(items, witems=None, aitems=None, pitems=None, outcomes=None, pole_cut_doc=None, wave_read_with=None, pending=None, sideways_doc=None):
    known(items, 'double and triple')
    odd = sorted({i['via'] for i in items if i.get('via')} - VIA)
    if odd:
        raise SystemExit(f'chart_pattern_limits: the double and triple labels hold via {", ".join(odd)}, which is none of {sorted(VIA)}')
    every, items = items, [i for i in items if not i.get('via')]       # the first way: the pictures its own limits showed, and the cases
    strict, loose, ev, kept = derive(items)
    second, ev2, region, shown = triple_second(every, strict, loose)
    n = {a: sum(1 for i in items if i['answer'] == a) for a in sorted({i['answer'] for i in items})}
    lines = [
        '/* GENERATED by scripts/chart_pattern_limits.py from verification/chart_patterns/labels/reversal.json: do not edit.',
        '   The limits of double and triple tops and bottoms derived from the user\'s gallery answers and screenshot cases',
        '   (CP102, the user 2026-12-19: "aturan ini tidak bisa di hardcode ya.. harus terus di adjust berdasarkan jawaban saya',
        '   distribusinya dimana"). How: the script\'s header. Answers read: ' + ', '.join(f'{k} {v}' for k, v in n.items()) + f'; Y kept by Loose: {kept}.',
    ]
    for lim in LIMITS:
        e = ev.get(lim[0], {})
        lines.append(f'   {lim[0]} ({lim[5]}): Strict {strict[lim[0]]}, Loose {loose[lim[0]]}; Y {e.get("y", 0)}, kept {e.get("y_kept", 0)}; refusals {e.get("refused", 0)}, refused here {e.get("refused_out", 0)}'
                     + (f'; moved to refuse {e["by_case"]}' if 'by_case' in e else '')
                     + (f'; Strict moved in by the majority: {e["majority"][0]} unsure or refused pictures beyond it, {e["majority"][1]} accepted' if 'majority' in e else '') + '.')
    lines[-1] += ' */'
    fmt = lambda d: '{ ' + ', '.join(f'{k}: {v}' for k, v in d.items()) + ' }'
    lines += ['export const REVERSAL_DT_LIMITS = {', f'  strict: {fmt(strict)},', f'  loose: {fmt(loose)},', '} as const;']
    say = lambda d: ', '.join(f'{k} {v}' for k, v in d.items()) or 'none'
    via = {v: sum(1 for i in every if i.get('via') == v) for v in sorted(VIA)}
    lines += [
        "/* A triple's second way to pass (the script's header; the user 2026-12-24: \"cara how you detect it ini saja yang",
        '   ditambahkan on top of existing engine\"): the same derivation on the answered triples the Strict limits above refuse,',
        f'   each limit starting from its value above. Those triples: {say(region)}; of them chosen another way than by the limits',
        f'   above: {say(via)}. The set shows: {say(shown)}. One set for both profiles (the header).' + ('' if second else ' No accepted picture passes it: no second way.'),
    ]
    for lim in LIMITS:
        e = ev2.get(lim[0], {})
        if second and second[lim[0]] != strict[lim[0]]:
            lines.append(f'   {lim[0]}: {second[lim[0]]} (above {strict[lim[0]]}); Y {e.get("y", 0)}, kept {e.get("y_kept", 0)}; refusals {e.get("refused", 0)}, refused here {e.get("refused_out", 0)}'
                         + (f'; moved in by the majority: {e["majority"][0]} unsure or refused pictures beyond it, {e["majority"][1]} accepted' if 'majority' in e else '') + '.')
    lines[-1] += ' */'
    lines += ['export const REVERSAL_TRIPLE_SECOND = {', f'  strict: {fmt(second) if second else "null"},', f'  loose: {fmt(second) if second else "null"},', '} as const;']
    if witems is not None:
        share, witems = wedge_share(witems)
        (tol, tol_from), (tidy, tidy_n) = line_tol(witems), tidy_max(witems)
        lines += block('WEDGE_LIMITS', 'The limits of falling and rising wedges, the same way, from verification/chart_patterns/labels/wedge.json (CP109, gallery K1).',
                       witems, LIMITS_W, wedge_refuse(witems), BASE_W, {'emptyOver': share, 'lineTol': tol, 'tidyMax': tidy},
                       [f'lineTol (a close this far past a line stands on it (share of the width)): {tol}; {tol_from}.',
                        f'tidyMax (the longest over the shortest of the distances A-C, B-D, C-E, a mark): {tidy}, the median of {tidy_n} accepted wedges.'])
    if aitems is not None:
        lines += block('WAVE_BOX_LIMITS', "The limits of continuation type A, the same way, from verification/chart_patterns/labels/wave.json (CP113, gallery C2; CP188: every picture read on the pole the box reading's own reader gives, WAVE_POLE_CUT below, and gallery T3's accepted pictures added).",
                       aitems, LIMITS_A, wedge_refuse(aitems), BASE_A)
    if pitems is not None:
        odd = sorted({i['answer'] for i in pitems} - {'Y'} - REFUSE_P - {'R'})
        if odd:
            raise SystemExit(f'chart_pattern_limits: the pullback labels hold answer {", ".join(odd)}, which is neither Y, a refusal {sorted(REFUSE_P)} nor unsure')
        lines += block('WAVE_PULLBACK_LIMITS', "The limits of the continuation's main reading as a pullback to buy, the same way, from verification/chart_patterns/labels/pullback.json (CP177, galleries P1 to P4; the pictures of the readers " + ', '.join(sorted(READERS_P)) + ').',
                       pitems, LIMITS_P, REFUSE_P, BASE_P, unsure={'R'})
        if outcomes is not None:
            text = '\n'.join(lines)
            boxes = re.search(r'export const WAVE_BOX_LIMITS = \{\s*strict: \{ ([^}]+) \}', text)
            box_read = {'limits': {k.strip(): json.loads(v) for k, v in (x.split(':') for x in boxes.group(1).split(','))}, 'pole_cut': pole_cut(pole_cut_doc)[0]} if boxes and pole_cut_doc is not None else None
            lines += chance_block(outcomes, float(re.findall(r'strict: \{ minReach: ([0-9.]+) \}', text)[-1]), pending, box_read)
    if pole_cut_doc is not None:
        values, text = pole_cut(pole_cut_doc)
        lines += text
        # the box labels say which pole reader they were read with; labels that do not say are not current either
        if aitems is not None and wave_read_with != {'cut': 1, **values}:
            wait_or_stop(pending, f"chart_pattern_limits: {LABELS_A.relative_to(ROOT)} was read with the pole reader {wave_read_with}, the answers to gallery T3 give {values} (and wave.box.cut 1): "
                             'write this file with --write --first, read the labels again (verification/chart_patterns/wave_answer_labels.ts), then --write (CHART_PATTERNS.md section 6)')
    if sideways_doc is not None:
        lines += sideways_blocks(*sideways_doc)
    if pending:
        lines = [f'/* {PENDING_MARK}this file was written with --first and is NOT the answers\' own yet. Still to do, then --write again:'] + [f'   - {m}' for m in pending] + ['*/'] + lines
    return '\n'.join(lines) + '\n'


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument('--write', action='store_true')
    ap.add_argument('--check', action='store_true')
    ap.add_argument('--first', action='store_true', help='with --write: write also when the outcomes or the box labels wait to be read again with the new values; the file is marked and --check refuses it until they are')
    a = ap.parse_args()
    pending = [] if a.write and a.first else None
    text = render(json.loads(LABELS.read_text())['items'], json.loads(LABELS_W.read_text())['items'], json.loads(LABELS_A.read_text())['items'], pullback_items(json.loads(LABELS_P.read_text())), json.loads(OUTCOMES_P.read_text()), json.loads(POLE_CUT_P.read_text()), json.loads(LABELS_A.read_text()).get('pole_cut'), pending, (json.loads(LABELS_S.read_text()), json.loads(PASSED_S.read_text())))
    if a.write:
        OUT.write_text(text)
        print(text)
        if pending:
            print('\n'.join(['chart_pattern_limits: written with --first; still to do, then --write again:'] + [f'  - {m}' for m in pending]), file=sys.stderr)
    elif a.check:
        if OUT.read_text() != text:
            sys.exit(f'{OUT.relative_to(ROOT)} differs from what the answers give: run python3 scripts/chart_pattern_limits.py --write')
        print('ok')
    else:
        print(text)


if __name__ == '__main__':
    main()
