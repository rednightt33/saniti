#!/usr/bin/env python3
"""EXEC-CHART-PATTERNS CP180, CP183 (the user 2026-12-24: "Ketika dia terdetek juga ada high probability chance that dia akan
continue"; "itu d catat saja internally di mesin agar ketika peluang butuh dikeluarin, then its ready"): how often a
continuation shown inside its pause went on, counted from the outcomes `pullback_gallery.ts --engine --around
--outcomes-out` writes (outside Git: they are read from market data), and kept in Git as counts only: per class of
market and per band of how far the last close is below the pole's end, how many shown corrections there were and how
they ended. No stock, date or price.

A correction counts once per pole and band (a long pause is not counted at each of its bars), at the bars Strict shows
it (the reach of wave.ts at least wave.minReach of calibration.ts). "went_on" is a close beyond the pole's end, "undone"
a low beyond the pole's start, "too_long" a pause that outlasted wave.maxBars.

The box reading has counts of its own (doc['box'], CP205 (3)): another pole and another line to pass. Its files come from
box_outcomes.ts, which writes only the bars the box reading is shown, so no blade limit is read; the box limits those
readings passed are kept beside the counts (`limits`), and the limits script refuses counts of other limits.

  python3 verification/chart_patterns/pullback_outcome_counts.py --train <files,...> [--test <files,...>] --engine <commit> --write
  python3 verification/chart_patterns/pullback_outcome_counts.py --box-train <files,...> [--box-test <files,...>] --engine <commit> --write

scripts/chart_pattern_limits.py turns the training counts into the engine's table (calibration.ts WAVE_CHANCE); the
test part (bars from each dataset's test_from on) is the check out of sample and sets nothing.
"""
import argparse
import json
import math
import re
from pathlib import Path

ROOT = Path(__file__).resolve().parents[2]
OUT = ROOT / 'verification/chart_patterns/labels/pullback_outcomes.json'
CALIBRATION = ROOT / 'apps/edge-bff/chartpatterns/src/calibration.ts'
STEP = 0.1                                                                # the bands' width, in pole heights


def strict_limit():
    m = re.search(r'WAVE_PULLBACK_LIMITS = \{\s*strict: \{ minReach: ([0-9.]+) \}', CALIBRATION.read_text())
    if not m:
        raise SystemExit('pullback_outcome_counts: calibration.ts holds no WAVE_PULLBACK_LIMITS.strict.minReach')
    return float(m.group(1))


def box_limits():
    m = re.search(r'export const WAVE_BOX_LIMITS = \{\s*strict: \{ ([^}]+) \}', CALIBRATION.read_text())
    if not m:
        raise SystemExit('pullback_outcome_counts: calibration.ts holds no WAVE_BOX_LIMITS.strict')
    c = re.search(r'export const WAVE_POLE_CUT = \{ ([^}]+) \}', CALIBRATION.read_text())
    if not c:
        raise SystemExit('pullback_outcome_counts: calibration.ts holds no WAVE_POLE_CUT')
    read = lambda t: {k.strip(): json.loads(v) for k, v in (x.split(':') for x in t.split(','))}
    return {'limits': read(m.group(1)), 'pole_cut': read(c.group(1))}


def count(files, limit):
    bands = round(1 / STEP)
    out, sets = {}, {}
    for f in files:
        for o in json.loads(Path(f).read_text()):
            cls = 'stock' if o['set'].startswith('idx_') else 'crypto'
            sets[o['set']] = sets.get(o['set'], 0) + 1
            seen = set()
            for dt, _low, now in o['sh']:
                if math.hypot((dt - 1) / o['pb'], now) < limit:
                    continue
                b = min(bands - 1, int(now / STEP))
                if b in seen:
                    continue
                seen.add(b)
                row = out.setdefault(cls, [{'shown': 0, 'went_on': 0, 'undone': 0, 'too_long': 0} for _ in range(bands)])[b]
                row['shown'] += 1
                row[o['end']] += 1
    return out, sets


def box(a):
    doc = json.loads(OUT.read_text())
    doc['box'] = {'about': 'the same of the box reading (box_outcomes.ts): the bars it is shown, its pole, its own line to pass (the box\'s highest high); limits, pole_cut: the box limits and the pole reader of the engine read', 'engine': a.engine, **box_limits()}
    for part, files in (('train', a.box_train), ('test', a.box_test)):
        if files:
            counts, sets = count(files.split(','), 0)
            doc['box'][part] = {'poles_by_set': dict(sorted(sets.items())), 'counts': counts}
            for cls, rows in sorted(counts.items()):
                print(part, cls, ' '.join(f"{100 * r['went_on'] / r['shown']:.0f}%" if r['shown'] else '-' for r in rows), '| shown', ' '.join(str(r['shown']) for r in rows))
    if a.write:
        OUT.write_text(json.dumps(doc, indent=1) + '\n')


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument('--train', default='')
    ap.add_argument('--test', default='')
    ap.add_argument('--box-train', default='', help='files of box_outcomes.ts: the box reading\'s counts alone are written, the others stay')
    ap.add_argument('--box-test', default='')
    ap.add_argument('--engine', required=True, help='the commit of the engine the outcomes were read with')
    ap.add_argument('--write', action='store_true')
    a = ap.parse_args()
    if bool(a.train) == bool(a.box_train):
        raise SystemExit('pullback_outcome_counts: give --train or --box-train')
    if a.box_train:
        return box(a)
    limit = strict_limit()
    doc = {
        'about': "How a continuation shown inside its pause ended, counted once per pole and band (EXEC-CHART-PATTERNS CP180, CP183). band k: the last close is k x step to (k + 1) x step pole heights below the pole's end (the last band holds everything from there on). train: bars before each dataset's test_from; test: the poles that start from it on (the check out of sample; it sets nothing). Counts only: no stock, date or price. Written by verification/chart_patterns/pullback_outcome_counts.py; calibration.ts WAVE_CHANCE is derived from train by scripts/chart_pattern_limits.py.",
        'engine': a.engine, 'strict_min_reach': limit, 'step': STEP,
    }
    for part, files in (('train', a.train), ('test', a.test)):
        if not files:
            continue
        counts, sets = count(files.split(','), limit)
        doc[part] = {'poles_by_set': dict(sorted(sets.items())), 'counts': counts}
    if OUT.exists() and 'box' in (old := json.loads(OUT.read_text())):
        doc['box'] = old['box']
    text = json.dumps(doc, indent=1) + '\n'
    if a.write:
        OUT.write_text(text)
    for part in ('train', 'test'):
        for cls, rows in sorted(doc.get(part, {}).get('counts', {}).items()):
            print(part, cls, ' '.join(f"{100 * r['went_on'] / r['shown']:.0f}%" if r['shown'] else '-' for r in rows), '| shown', sum(r['shown'] for r in rows))


if __name__ == '__main__':
    main()
