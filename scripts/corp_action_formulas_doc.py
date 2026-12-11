#!/usr/bin/env python3
"""Keeps CORP_ACTION_FORMULAS.md equal to the Corporate Actions formulas (EXEC-CORP-ACTION; the Overview's rule, AGENTS.md
"Mandatory workflow", applied to the Corporate Actions page).

The Corporate Actions figures live in three PostgreSQL functions of migration 20261130_002
(public.corporate_action_on_price_grid, public.corporate_action_price_basis, public.corporate_action_payout: the price
traded on an action's day from the split-adjusted history, the dividend yield, the tender premium, the bonus percent,
each figure's status) and in the publisher module apps/terminal-publisher/corp_actions.py (which rows the file holds,
the "New" mark, the counts). The page (apps/edge-bff/corporate-actions, F5) picks the figure by the event's status. So:

CORP_ACTION_FORMULAS.md has two parts:
  * the explanation, written by hand, in plain Indonesian with real examples; its line
    `<!-- explained-for: corp_actions.py=..., corporate_action_on_price_grid=..., ... -->` names the version it explains;
  * the section between `<!-- corp-action-live:start -->` and `<!-- corp-action-live:end -->`, written by this script from
    the repository: the constants of corp_actions.py and the fingerprints (md5 of corp_actions.py, md5 of each function body
    in its newest migration, the text between the dollar quotes, as pg_proc.prosrc keeps it).

  python3 scripts/corp_action_formulas_doc.py --write   rewrite the generated section from the repository (no database)
  python3 scripts/corp_action_formulas_doc.py --repo    exit 1 when the document differs from the repository
  python3 scripts/corp_action_formulas_doc.py --check   --repo, and the three functions as dev holds them equal the
                                                        document's (read-only: DATABASE_URL, else pgweb)

corp_actions.py's fingerprint is also the publisher's CODE (the last element of state.json `corp_actions_stamp`).
scripts/tests/test_corp_action_formulas_doc.py runs --repo on every push; .github/workflows/database-schema-docs.yml runs
--check every day (the migration is applied on dev since 2026-11-30). After a formula change: change the code, run
--write, update the explanation and its explained-for line, commit them together.
"""
import argparse
import ast
import hashlib
import re
import sys
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
sys.path.insert(0, str(ROOT / 'scripts'))
import radar_formulas_doc as radar  # noqa: E402  (the read-only query helper and the function-body pattern)

DOC = ROOT / 'CORP_ACTION_FORMULAS.md'
PUBLISHER = ROOT / 'apps/terminal-publisher/corp_actions.py'
MIGRATIONS = ROOT / 'database/migrations'
FUNCTIONS = ('corporate_action_on_price_grid', 'corporate_action_price_basis', 'corporate_action_payout')
START, END = '<!-- corp-action-live:start -->', '<!-- corp-action-live:end -->'
CONSTANTS = (('SCHEMA', 'versi format file'),
             ('FILE', 'nama file halaman (utuh, seluruh riwayat)'),
             ('RECENT', 'nama bagian terbaru file (yang dibaca halaman lebih dulu)'),
             ('OLDER', 'nama bagian riwayat file (baris sebelum bagian terbaru)'),
             ('RECENT_MONTHS', 'bagian terbaru mulai dari tanggal 1 pada bulan sekian bulan sebelum bulan harga terakhir'),
             ('STOCK', '"Security Type" saham di IDX_Stock_Universe (reksa dana dan indeks tidak dimuat)'),
             ('MAINTAINED_BY', 'mode publisher yang membangun ulang file bila isinya berubah'))


def md5(path):
    return hashlib.md5(path.read_bytes()).hexdigest()


def publisher_constants():
    """The module-level constants of corp_actions.py, read without importing it."""
    tree = ast.parse(PUBLISHER.read_text())
    own = {n.targets[0].id: n.value for n in tree.body
           if isinstance(n, ast.Assign) and len(n.targets) == 1 and isinstance(n.targets[0], ast.Name)}
    found = {}
    for name, _ in CONSTANTS:
        if name not in own:
            raise SystemExit(f'corp_actions.py no longer defines {name}: update CONSTANTS in this script')
        found[name] = ast.literal_eval(own[name])
    return found


def migration_functions():
    """{function: (migration file, fingerprint)} of the newest migration (by name) that defines each function."""
    best = {}
    for path in sorted(MIGRATIONS.glob('*.sql')):
        text = path.read_text(errors='replace')
        if 'corporate_action_' not in text:
            continue
        for fn, _, body in radar.BODY.findall(text):
            if fn in FUNCTIONS:
                best[fn] = (path.name, hashlib.md5(body.encode()).hexdigest())
    return best


def fingerprints():
    fns = migration_functions()
    return {'corp_actions.py': md5(PUBLISHER), **{f: (fns.get(f) or (None, None))[1] for f in FUNCTIONS}}


def fmt(v):
    return ', '.join(map(str, v)) if isinstance(v, tuple) else str(v)


def section():
    c, fps, fns = publisher_constants(), fingerprints(), migration_functions()
    lines = [START, '', 'Ditulis oleh `scripts/corp_action_formulas_doc.py --write` dari kode di repo; jangan diedit dengan tangan.', '',
             '| Konstanta publisher (`corp_actions.py`) | Nilai | Arti |', '|---|---|---|']
    lines += [f'| `{n}` | {fmt(c[n])} | {meaning} |' for n, meaning in CONSTANTS]
    lines += ['', '| Kode | Sumber | Sidik jari (md5) |', '|---|---|---|',
              f'| `corp_actions.py` | `apps/terminal-publisher/corp_actions.py` (= `CODE` publisher) | `{fps["corp_actions.py"]}` |']
    lines += [f'| `{f}` | isi fungsi di `database/migrations/{(fns.get(f) or ("TIDAK ADA",))[0]}` | `{fps[f] or "TIDAK ADA"}` |'
              for f in FUNCTIONS]
    return '\n'.join(lines + ['', END])


def written(text):
    m = re.search(re.escape(START) + '.*?' + re.escape(END), text, re.S)
    return m.group(0) if m else None


def explained_for(text):
    m = re.search(r'<!-- explained-for: (.*?) -->', text)
    return dict(x.strip().split('=', 1) for x in m.group(1).split(',')) if m else {}


def problems(text):
    """Every way the document differs from the repository (empty when it is current)."""
    out = []
    block, fps = written(text), fingerprints()
    if block is None:
        out.append(f'CORP_ACTION_FORMULAS.md has no generated section ({START} ... {END}): run --write')
    elif block != section():
        out.append('the generated section differs from the code (a constant or a fingerprint changed): run '
                   'scripts/corp_action_formulas_doc.py --write')
    stale = [k for k in fps if explained_for(text).get(k) != fps[k]]
    if stale:
        out.append('the explanation was written for another version of ' + ', '.join(stale) + ': read the new code, update '
                   'the explanation and set its explained-for line to the fingerprints of the generated section')
    return out


def main():
    p = argparse.ArgumentParser(description=__doc__.splitlines()[0])
    g = p.add_mutually_exclusive_group(required=True)
    g.add_argument('--write', action='store_true')
    g.add_argument('--repo', action='store_true')
    g.add_argument('--check', action='store_true')
    a = p.parse_args()
    text = DOC.read_text()
    if a.write:
        old, new = written(text), section()
        DOC.write_text(text.replace(old, new) if old else text.rstrip('\n') + '\n\n' + new + '\n')
        print('CORP_ACTION_FORMULAS written:', ', '.join(f'{k}={v}' for k, v in fingerprints().items()))
        return 0
    bad = problems(text)
    if a.check:
        rows = radar.query("SELECT p.proname, md5(p.prosrc) FROM pg_proc AS p JOIN pg_namespace AS n ON n.oid = p.pronamespace "
                           "WHERE n.nspname = 'public' AND p.proname IN ('" + "', '".join(FUNCTIONS) + "')")
        live, fps = dict(rows), fingerprints()
        for f in FUNCTIONS:
            if live.get(f) != fps[f]:
                bad.append(f'{f} on dev is {live.get(f) or "absent"}, the newest migration defines {fps[f]}: apply the '
                           'migration on dev (with the user\'s go) or revert it')
    for b in bad:
        print('CORP_ACTION_FORMULAS_DRIFT ' + b)
    print('CORP_ACTION_FORMULAS ' + ('OK' if not bad else 'DIFFERS'))
    return 1 if bad else 0


if __name__ == '__main__':
    raise SystemExit(main())
