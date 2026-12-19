"""EXEC-CHART-PATTERNS CP102 (the user 2026-12-19: "aturan ini tidak bisa di hardcode ya.. harus terus di adjust
berdasarkan jawaban saya distribusinya dimana"; "terserah dari mana, pokoknya benerin semuanya").

The limits of double and triple tops and bottoms are derived from the user's answers, never typed in. Input:
verification/chart_patterns/labels/reversal.json (written by verification/chart_patterns/reversal_labels.ts from the
answers, the galleries' keys and the user's screenshot cases: an answer and the figures each limit judges, per picture).
Output: apps/edge-bff/chartpatterns/src/calibration.ts, which the profiles read (config.ts).

How a limit is derived, the same for each (a limit passes a figure at or above it, `min`, or at or below it, `max`):
- The answers: Y accepts; N, O and P refuse (no pattern, another pattern, wrong points); R (unsure) counts for neither.
- Loose: the split of the figure that keeps the most Y and the fewest refusals (Y passing minus refusals passing),
  counted over the answers that pass every other limit (so a refusal another limit explains does not move this one);
  the limit sits halfway between the last value it keeps and the next value it refuses. With no refusal beyond the Y,
  the answers give no reason to refuse: the limit is the loosest Y. Repeated until no limit moves.
- Strict: keeps STRICT_KEEP of the Y that Loose keeps (all of them since gallery R4, where the user accepted in Strict
  what the ninety-percent rule had dropped): it never refuses a picture the user accepted and refuses beyond the furthest
  one, never looser than Loose; with fewer than MIN_Y_STRICT such Y it equals Loose.
- The user's own screenshot cases (kind "case", answer Y) pass both profiles whatever the split says; a reading the user
  rejected on their own screenshot (a case answered N, O or P, e.g. a triple where they drew a double) is refused, by
  the one limit that costs the fewest accepted gallery pictures.

    python3 scripts/chart_pattern_limits.py --write    # after reversal_labels.ts, with each new answer set
    python3 scripts/chart_pattern_limits.py --check    # the committed file equals what the answers give
"""
import argparse
import json
import math
import sys
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
LABELS = ROOT / 'verification/chart_patterns/labels/reversal.json'
OUT = ROOT / 'apps/edge-bff/chartpatterns/src/calibration.ts'
STRICT_KEEP = 1.0   # gallery R4 (Strict, the pages' default): at 0.9 Strict refused 24 of the 61 pictures the user accepted
MIN_Y_STRICT = 10
REFUSE = {'N', 'O', 'P'}
TRIPLES = {'triple_bottom', 'triple_top'}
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
]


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


def derive(items):
    loose = {}
    for lim in LIMITS:                          # start: no limit
        loose[lim[0]] = -math.inf if lim[2] == 'min' else math.inf
    evidence = {}
    for _ in range(20):
        moved = False
        for lim in LIMITS:
            others = [i for i in items if all(passes(i, o, loose[o[0]]) for o in LIMITS if o[0] != lim[0])]
            t, ev = split(others, lim)
            if t is None:
                continue
            evidence[lim[0]] = ev
            if t != loose[lim[0]]:
                loose[lim[0]], moved = t, True
        if not moved:
            break
    loose = {k: rounded(next(l for l in LIMITS if l[0] == k), v) for k, v in loose.items()}
    refuse_cases(items, loose, evidence)
    kept = [i for i in items if i['answer'] == 'Y' and all(passes(i, l, loose[l[0]]) for l in LIMITS)]
    strict = {}
    for lim in LIMITS:
        ys = sorted(i[lim[1]] for i in kept if applies(i, lim))
        t = loose[lim[0]]
        if len(ys) >= MIN_Y_STRICT:
            q = ys[int(math.floor((1 - STRICT_KEEP) * (len(ys) - 1)))] if lim[2] == 'min' else ys[int(math.ceil(STRICT_KEEP * (len(ys) - 1)))]
            t = max(t, q) if lim[2] == 'min' else min(t, q)
        for c in items:
            if c['kind'] == 'case' and c['answer'] == 'Y' and applies(c, lim):
                t = min(t, c[lim[1]]) if lim[2] == 'min' else max(t, c[lim[1]])
        strict[lim[0]] = rounded(lim, t)
    return strict, loose, evidence, len(kept)


def render(items):
    strict, loose, ev, kept = derive(items)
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
                     + (f'; moved to refuse {e["by_case"]}' if 'by_case' in e else '') + '.')
    lines[-1] += ' */'
    fmt = lambda d: '{ ' + ', '.join(f'{k}: {v}' for k, v in d.items()) + ' }'
    lines += ['export const REVERSAL_DT_LIMITS = {', f'  strict: {fmt(strict)},', f'  loose: {fmt(loose)},', '} as const;', '']
    return '\n'.join(lines)


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument('--write', action='store_true')
    ap.add_argument('--check', action='store_true')
    a = ap.parse_args()
    text = render(json.loads(LABELS.read_text())['items'])
    if a.write:
        OUT.write_text(text)
        print(text)
    elif a.check:
        if OUT.read_text() != text:
            sys.exit(f'{OUT.relative_to(ROOT)} differs from what the answers give: run python3 scripts/chart_pattern_limits.py --write')
        print('ok')
    else:
        print(text)


if __name__ == '__main__':
    main()
