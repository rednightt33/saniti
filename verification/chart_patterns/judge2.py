"""EXEC-CHART-PATTERNS, the combined round: the jury by code (no model).

    python3 verification/chart_patterns/judge2.py --journal <the workflow's journal.jsonl> [--round 2] [--user "R2 w001=Y ..."]

Reads the verifiers' and the scouts' answers from the workflow's journal, out/round<N>/key.json and the training
candidates; writes out/round<N>/judged.json and summary.json (outside Git) and prints the figures.
- A candidate is ELIGIBLE when both verifiers say eligible, NOT ELIGIBLE when both say not eligible, else DISPUTED.
  Precision of a pattern type = eligible / candidates (strict), disputed counted as half (mid), as eligible (lenient).
- Traps must be refused and controls accepted: per verifier vote.
- TEXTBOOK = both verifiers tick it (of the eligible ones).
- Recall: each scout mark against the engine's patterns on the same stock (strict and loose profile, any stage): the
  same group and direction, the spans overlapping by at least half of the shorter; "with a breakout" when the engine's
  breakout bar lies inside the mark (to 5 bars past its end). A scout's mark is itself unverified.
- --user: the user's own answers; agreement with the jury per answer."""
import argparse, json, collections
from pathlib import Path
import numpy as np

HERE = Path(__file__).resolve().parent
ap = argparse.ArgumentParser(); ap.add_argument('--journal', required=True); ap.add_argument('--round', default='2'); ap.add_argument('--user', default='')
a = ap.parse_args(); D = HERE / 'out' / f'round{a.round}'; KD = json.loads((D / 'key.json').read_text()); K = KD['items']
L = [json.loads(l) for l in open(a.journal) if l.strip()]
label = {l['agentId']: l.get('label') for l in L if l.get('type') == 'started'}
res = [(label.get(l.get('agentId'), str(l.get('label'))), l.get('result') or l.get('value')) for l in L if l.get('type') == 'result']
GROUP = lambda t: ('tight_flag' if 'tight' in t else 'pennant' if 'pennant' in t else 'flag' if t.endswith('flag') else 'double' if t.startswith('double') else 'triple' if t.startswith('triple')
                   else 'head_and_shoulders' if 'head' in t else 'cup_and_handle' if 'cup' in t else 'triangle' if 'triangle' in t else 'rectangle' if 'rectangle' in t else 'wedge' if 'wedge' in t else 'base')
votes = collections.defaultdict(list)
for lb, v in res:
    if lb and lb.startswith('verify:') and v:
        for it in v.get('items', []): votes[it['id']].append((lb[-1], it))
judged, per = [], collections.defaultdict(collections.Counter)
CHECKS = ['structure_right', 'lines_on_swings', 'proportion_ok', 'breakout_real']
for i, k in K.items():
    if not i.startswith('w'): continue
    vs = votes.get(i, [])
    if len(vs) < 2: per['missing'][k['kind']] += 1; continue
    vd = [x[1]['verdict'] for x in vs[:2]]
    jury = 'eligible' if vd == ['eligible'] * 2 else 'not_eligible' if vd == ['not_eligible'] * 2 else 'disputed'
    tb = all(x[1].get('textbook') for x in vs[:2])
    judged.append({'id': i, **{q: k.get(q) for q in ('kind', 'type', 'profile', 'ticker', 'patternId', 'stage', 'textbook')}, 'group': GROUP(k['type']), 'jury': jury, 'verdicts': vd, 'both_textbook': tb,
                   'plain': [x[1]['plain_seen'] for x in vs[:2]], 'reasons': [x[1]['main_reason'] for x in vs[:2]], 'checks': {c: [bool(x[1].get(c)) for x in vs[:2]] for c in CHECKS}})
    for w, it in vs[:2]:
        per[f'{k["kind"]} votes'][it['verdict']] += 1
        if k['kind'] == 'candidate' and it['verdict'] != 'eligible':
            for c in CHECKS:
                if not it.get(c): per['why not (votes)'][c] += 1
    if k['kind'] == 'candidate':
        per['type ' + k['type']][jury] += 1; per['group ' + GROUP(k['type'])][jury] += 1; per['all'][jury] += 1
        per['agreement']['same' if vd[0] == vd[1] else 'opposite' if set(vd) == {'eligible', 'not_eligible'} else 'one unsure'] += 1
        if jury == 'eligible': per['textbook of eligible ' + GROUP(k['type'])]['both' if tb else 'not both'] += 1
        if k.get('textbook') is not None: per['engine textbook mark vs jury'][f'mark {k["textbook"]} / {jury}'] += 1
cand = [j for j in judged if j['kind'] == 'candidate']
def rate(c):
    n = sum(c.values())
    return None if not n else {'n': n, 'eligible': c['eligible'], 'disputed': c['disputed'], 'not_eligible': c['not_eligible'],
                               'strict': round(c['eligible'] / n, 3), 'mid': round((c['eligible'] + 0.5 * c['disputed']) / n, 3), 'lenient': round((c['eligible'] + c['disputed']) / n, 3)}
# kappa
cats = ['eligible', 'not_eligible', 'unsure']; M = np.zeros((3, 3))
for j in cand: M[cats.index(j['verdicts'][0]), cats.index(j['verdicts'][1])] += 1
n = M.sum(); po = np.trace(M) / n if n else 0; pe = (M.sum(0) * M.sum(1)).sum() / n ** 2 if n else 0
kappa = None if not n or pe == 1 else round(float((po - pe) / (1 - pe)), 3)

# recall against the scouts
def pool(profile):
    f = HERE / 'out' / f'candidates-{KD["snapshot_id"]}-{profile}-train.json'
    by = collections.defaultdict(list)
    for p in json.loads(f.read_text())['patterns']: by[p['ticker']].append(p)
    return by
POOLS = {'strict': pool('flag-v0-uncalibrated'), 'loose': pool('flag-v0-loose-uncalibrated')}
marks, rec = [], collections.defaultdict(collections.Counter)
for lb, v in res:
    if lb and lb.startswith('scout:') and v:
        for w in v.get('windows', []):
            k = K.get(w['id'])
            if not k: continue
            for m in w.get('patterns', []):
                a0, a1, d = k['i0'] + m['start'], k['i0'] + m['end'], 1 if m['direction'] == 'up' else -1; found = {}
                for prof, by in POOLS.items():
                    best = 'missed'
                    for p in by.get(k['ticker'], []):
                        if p['dir'] != d or GROUP(p['type']) != m['group']: continue
                        e0 = p['times']['start']; e1 = p['times']['confirmed'] if p['times']['confirmed'] is not None else (p['times']['outcome'] or p['anchors'][-1]['index'])
                        ov = min(a1, e1) - max(a0, e0); sh = min(a1 - a0, e1 - e0)
                        if sh > 0 and ov / sh >= 0.5:
                            if p['times']['confirmed'] is not None and a0 < p['times']['confirmed'] <= a1 + 5: best = 'found with a breakout'; break
                            best = 'found, no breakout in the mark'
                    found[prof] = best; rec[f'{prof} {m["group"]}'][best] += 1; rec[f'{prof} all'][best] += 1
                    if m['confidence'] != 'low': rec[f'{prof} all, medium or high confidence'][best] += 1
                marks.append({'window': w['id'], **m, 'found': found})
out = {'round': a.round, 'agents': sorted(lb for lb, _ in res), 'judged': len(judged), 'candidates': len(cand), 'missing': dict(per['missing']), 'cohen_kappa': kappa,
       'agreement': dict(per['agreement']), 'trap_votes': dict(per['trap votes']), 'control_votes': dict(per['control votes']),
       'precision': {'all': rate(per['all']), 'by_group': {g[6:]: rate(c) for g, c in sorted(per.items()) if g.startswith('group ')}, 'by_type': {g[5:]: rate(c) for g, c in sorted(per.items()) if g.startswith('type ')}},
       'textbook_of_eligible': {g[21:]: dict(c) for g, c in sorted(per.items()) if g.startswith('textbook of eligible ')}, 'engine_textbook_mark': dict(per['engine textbook mark vs jury']),
       'why_not_votes': dict(per['why not (votes)'].most_common()), 'scout_marks': len(marks), 'recall': {g: dict(c) for g, c in sorted(rec.items())}}
if a.user:
    U = dict(x.split('=') for x in a.user.split()[1:]); J = {j['id']: j for j in judged}; t = collections.Counter(); tg = collections.defaultdict(collections.Counter)
    for i, ans in U.items():
        if i in J: t[f'{J[i]["kind"]} {J[i]["jury"]} / user {ans}'] += 1; tg[J[i]['group']][f'{J[i]["kind"][:4]} user {ans}'] += 1
    out['user'] = {'answers': len(U), 'against_jury': dict(sorted(t.items())), 'by_group': {g: dict(c) for g, c in sorted(tg.items())}}
(D / 'judged.json').write_text(json.dumps({'items': judged, 'scout_marks': marks}, indent=1)); (D / 'summary.json').write_text(json.dumps(out, indent=1))
print(json.dumps(out, indent=1))
