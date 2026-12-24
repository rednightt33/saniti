"""EXEC-CHART-PATTERNS CP130 (ERRORS M1101): does an indicator tell the pictures the user accepted from the ones they
refused? The plan of 2026-12-14 ("Sidik jari"): an indicator is recorded per pattern and becomes a rule only when it
separates on the training set and holds on the final test set; "banyak ciri dengan sampel kecil memberi temuan palsu".

  python3 verification/chart_patterns/indicator_study.py [--top 12] [--write report.md]

Reads out/indicators/<family>.json (reversal_labels.ts and wedge_answer_labels.ts with --indicators). For each figure:
  auc      how often an accepted picture reads higher than a refused one of the SAME gallery (0.5 = no difference). The
           galleries were drawn by different engines and sampled differently, so pictures are compared inside one gallery;
  p        how often answers shuffled inside each gallery separate as well (20,000 shuffles);
  p_all    the same against the best of ALL the figures in each shuffle: the chance that so many indicators give one
           this good by luck. A figure separates when p_all <= 0.05;
  holds    in how many galleries (of those with both answers) it points the same way.
The engine's own geometry goes through the same test as a check that the test can find a real difference. Then the same
on the pictures every current Loose limit passes: the errors that are left, which a new rule would have to remove. A
second reading sets the accepted against the pictures the user was unsure of (R), which no limit was ever set from.

Last, each figure as a rule, as chart_pattern_limits.py would set it: over every picture the limits pass, the split that
refuses the most wrong ones beyond the accepted ones it loses (`gain`); a figure with no split above 0 is no rule."""
import argparse
import json
import re
import sys
from math import comb
from pathlib import Path

import numpy as np

HERE = Path(__file__).resolve().parent
sys.path.insert(0, str(HERE.parents[1] / 'scripts'))
import chart_pattern_limits as L  # noqa: E402

FAMILIES = {'reversal': ('Double / triple top-bottom', L.LIMITS, 'REVERSAL_DT_LIMITS'), 'wedge': ('Falling / rising wedge', L.LIMITS_W, 'WEDGE_LIMITS')}
SHUFFLES = 20000


def limits(name):
    text = (HERE.parents[1] / 'apps/edge-bff/chartpatterns/src/calibration.ts').read_text()
    body = re.search(name + r' = \{.*?loose: \{(.*?)\}', text, re.S).group(1)
    return {k: float(v) for k, v in re.findall(r'(\w+): (-?[\d.]+)', body)}


def ranks(x):
    """average ranks, centred; a missing value weighs nothing"""
    out, ok = np.zeros(len(x)), ~np.isnan(x)
    v = x[ok]
    if len(v) > 1:
        _, inv, n = np.unique(v, return_inverse=True, return_counts=True)
        r = (np.cumsum(n) - (n - 1) / 2)[inv]
        out[ok] = r - r.mean()
    return out


def gains(rows, key):
    """(gain, wrong refused, accepted lost, figure, side, split) of each figure's best split, the best first"""
    out = []
    y = np.array([r['answer'] == 'Y' for r in rows])
    for k in rows[0][key]:
        v = np.array([float(r[key][k]) if isinstance(r[key].get(k), (int, float)) else np.nan for r in rows])
        best = None
        for t in np.unique(v[~np.isnan(v)]):
            for side, cut in (('above', v > t), ('below', v < t)):
                g = (int((cut & ~y).sum()), int((cut & y).sum()))
                if best is None or (g[0] - g[1], -g[1]) > (best[0], -best[2]):
                    best = (g[0] - g[1], g[0], g[1], k, side, float(t))
        if best:
            out.append(best)
    return sorted(out, key=lambda b: (-b[0], b[2]))


def study(rows, key, seed=1):
    names = [k for k in rows[0][key] if any(isinstance(r[key].get(k), (int, float)) and not isinstance(r[key].get(k), bool) for r in rows)]
    X = np.array([[float(r[key][k]) if isinstance(r[key].get(k), (int, float)) and not isinstance(r[key].get(k), bool) else np.nan for k in names] for r in rows])
    y = np.array([r['answer'] == 'Y' for r in rows])
    tag = np.array([r['source'].split()[0] if r['kind'] == 'gallery' else 'case' for r in rows])
    strata = [np.where(tag == t)[0] for t in sorted(set(tag)) if 0 < y[tag == t].sum() < (tag == t).sum()]
    R = np.zeros_like(X)
    for s in strata:
        for j in range(X.shape[1]):
            R[s, j] = ranks(X[s, j])
    rng = np.random.default_rng(seed)
    P = np.zeros((SHUFFLES, len(rows)), np.float32)
    for s in strata:
        P[:, s] = rng.permuted(np.tile(y[s].astype(np.float32), (SHUFFLES, 1)), axis=1)
    null = P @ R.astype(np.float32)
    mu, sd = null.mean(0), null.std(0)
    use = sd > 1e-6
    z0 = np.abs((null[:, use] - mu[use]) / sd[use])
    z = np.abs((y[None, :] * 1.0 @ R - mu)[0][use] / sd[use])
    best = np.sort(z0.max(1))
    out = []
    for n, j in enumerate(np.where(use)[0]):
        up = pairs = 0.0
        same = []
        for s in strata:
            a, b = X[s, j][y[s]], X[s, j][~y[s]]
            a, b = a[~np.isnan(a)], b[~np.isnan(b)]
            if len(a) and len(b):
                w = (a[:, None] > b[None, :]).sum() + 0.5 * (a[:, None] == b[None, :]).sum()
                up, pairs = up + w, pairs + len(a) * len(b)
                same.append(w / (len(a) * len(b)))
        if not pairs:
            continue
        auc = up / pairs
        out.append({'name': names[j], 'auc': auc, 'p': (1 + (z0[:, n] >= z[n] - 1e-6).sum()) / (1 + SHUFFLES),
                    'p_all': (1 + len(best) - np.searchsorted(best, z[n] - 1e-6)) / (1 + SHUFFLES),
                    'holds': f'{sum((v > 0.5) == (auc > 0.5) and v != 0.5 for v in same)}/{len(same)}',
                    'y': float(np.nanmedian(X[y, j])) if (~np.isnan(X[y, j])).any() else None, 'n': float(np.nanmedian(X[~y, j])) if (~np.isnan(X[~y, j])).any() else None})
    out.sort(key=lambda r: r['p'])
    used = np.concatenate(strata) if strata else np.array([], int)
    return out, int(y[used].sum()), int((~y[used]).sum())


def confirm(rows):
    """the final test set (indicator_gallery.ts): were the strong breakouts accepted more often than the weak? One figure and
    one direction, fixed before the answers: Fisher's exact test, one-sided, holds at p <= 0.05"""
    strong = [r['answer'] == 'Y' for r in rows if (r['indicators'].get('ema20_ref') or 0) >= 2.4]
    weak = [r['answer'] == 'Y' for r in rows if r['indicators'].get('ema20_ref') is not None and r['indicators']['ema20_ref'] <= 1.8]
    a, n, b, m = sum(strong), len(strong), sum(weak), len(weak)
    p = sum(comb(n, k) * comb(m, a + b - k) for k in range(a, min(n, a + b) + 1) if a + b - k <= m) / comb(n + m, a + b)
    return ['### The final test set', '', f'Strong breakouts (ema20_ref >= 2.4) accepted {a} of {n}, weak ones (<= 1.8) {b} of {m}; one-sided p {p:.3f}: {"holds" if p <= 0.05 else "does not hold"}.']


def table(res, top):
    lines = ['| figure | auc | p | p_all | holds | median accepted | median refused |', '|---|---|---|---|---|---|---|']
    return lines + [f"| {r['name']} | {r['auc']:.2f} | {r['p']:.4f} | {r['p_all']:.3f} | {r['holds']} | {r['y']:.3g} | {r['n']:.3g} |" for r in res[:top]]


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument('--top', type=int, default=12)
    ap.add_argument('--write')
    a = ap.parse_args()
    out = ['# Do the indicators tell the accepted pictures from the refused ones?', '',
           'Written by `verification/chart_patterns/indicator_study.py --write` (its header says how to read auc, p, p_all, holds and gain);',
           'answers and figures only, no stock, date or price. Suffixes: `_a` and `_e` the first and the last extreme on the far side (a',
           "bottom's lows), `_div` their difference, `_ref` the breakout bar, `_pattern` over the whole pattern.", '']
    for fam, (title, lims, block) in FAMILIES.items():
        every = json.loads((HERE / 'out/indicators' / f'{fam}.json').read_text())
        final, every = [r for r in every if r.get('set') == 'test'], [r for r in every if r.get('set') != 'test']
        rows, sure = [r for r in every if r['answer'] != 'R'], [r for r in every if r['answer'] in 'YR']
        loose = limits(block)
        for r in every + final:                 # the empty space at the share of the width the answers picked
            if 'empty_runs' in r['figures']:
                r['figures']['empty_run'] = (r['figures']['empty_runs'] or {}).get(f"{loose['emptyOver']:.2f}")
        # a figure a limit reads must be in the rows: a missing one passes its limit without a word
        gone = [lim[1] for lim in lims if not any(lim[1] in r['figures'] for r in rows)]
        if gone:
            sys.exit(f'{fam}: the pictures carry no figure for the limits on {gone}')
        left = [r for r in rows if all(L.passes({**r['figures'], 'type': r['type']}, lim, loose[lim[0]]) for lim in lims)]
        out += [f'## {title}', '']
        for what, group, key in [('Geometry the engine already judges (the check of the test)', rows, 'figures'), ('Indicators, every answered picture', rows, 'indicators'),
                                 ('Indicators, only the pictures the current Loose limits pass', left, 'indicators'),
                                 ('Indicators, accepted against unsure (R)', sure, 'indicators')]:
            res, ny, nn = study(group, key)
            hit = [r['name'] for r in res if r['p_all'] <= 0.05]
            out += [f'### {what}', '', f"Pictures compared: {ny} accepted, {nn} refused; {len(res)} figures. Separate (p_all <= 0.05): {', '.join(hit) if hit else 'none'}.", '']
            out += table(res, a.top) + ['']
        wrong = sum(r['answer'] != 'Y' for r in left)
        out += ['### Each indicator as a rule', '', f'{len(left) - wrong} accepted and {wrong} wrong pictures pass every current Loose limit.', '',
                '| indicator | refuse when | wrong refused | accepted lost | gain |', '|---|---|---|---|---|']
        out += [f'| {k} | {side} {t:.3g} | {c} | {lost} | {g:+d} |' for g, c, lost, k, side, t in gains(left, 'indicators')[:a.top]] + ['']
        if final:
            out += confirm(final) + ['']
    text = '\n'.join(out)
    print(text)
    if a.write:
        Path(a.write).write_text(text + '\n')


if __name__ == '__main__':
    main()
