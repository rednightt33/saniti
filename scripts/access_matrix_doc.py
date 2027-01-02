#!/usr/bin/env python3
"""ACCESS_MATRIX.md: what each kind of user may open on the live site (EXEC-SYNC-15DES step 6).

The user, 2026-12-15: "kalau bisa ini terus kita simpan dan perlu diupdate agar kita tahu hak akses setiap paket ada
apa saja." The document has a part written by hand (the rights the user decided and the notes of each module) and a
generated section: what the plans grant now, derived from

- verification/records/plan_rights.json: the plans, the capabilities and each plan's rights as the migrations leave
  them (written by --snapshot from a database that has every edge_bff migration; apps/edge-bff/tests/
  test_plan_rights_snapshot.py compares it with the migrated test database on every push);
- apps/edge-bff/catalog/releases.json: the stage of every tab;
- apps/edge-bff/app/principal.py: the pages the live site never offers (BETA_ONLY_PAGES).

No module, plan or capability is listed in this script: a new tab, plan or right appears by itself.

  python3 scripts/access_matrix_doc.py --check      the generated section equals what the sources give now
  python3 scripts/access_matrix_doc.py --write      rewrite the generated section
  ACCESS_MATRIX_DATABASE_URL=... python3 scripts/access_matrix_doc.py --snapshot
                                                    rewrite plan_rights.json from that database (read-only), then --write

Where it runs: scripts/tests/test_access_matrix_doc.py on every push (generated-files workflow). After a migration that
changes a plan, a capability, a tab's stage or BETA_ONLY_PAGES: --snapshot (a plan or capability change) and --write,
then update the hand-written part where the change touches it, in the same commit.
"""
import argparse
import ast
import json
import os
import re
import sys
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
DOC = ROOT / 'ACCESS_MATRIX.md'
SNAPSHOT = ROOT / 'verification/records/plan_rights.json'
RELEASES = ROOT / 'apps/edge-bff/catalog/releases.json'
PRINCIPAL = ROOT / 'apps/edge-bff/app/principal.py'
START, END = '<!-- access-matrix:start -->', '<!-- access-matrix:end -->'
EVERYTHING = '*'
SNAPSHOT_NOTE = ('The plans, the capabilities and what each plan grants, as the edge_bff migrations leave them. Written '
                 'by scripts/access_matrix_doc.py --snapshot; compared with the migrated test database by '
                 'apps/edge-bff/tests/test_plan_rights_snapshot.py. A change made on the admin page of a deployed '
                 'database is not in this file.')


def snapshot(connection):
    """The snapshot of one database (any DB-API connection whose rows are sequences), in a stable order."""
    def rows(sql):
        return connection.execute(sql).fetchall()
    plans = [{'plan_key': r[0], 'display_name': r[1], 'is_default': bool(r[2]), 'for_guests': bool(r[3])}
             for r in rows('SELECT plan_key, display_name, is_default, for_guests FROM edge_bff.plans ORDER BY plan_key')]
    capabilities = {r[0]: {'kind': r[1], 'unit': r[2], 'display_name': r[3]} for r in rows(
        'SELECT capability_key, kind, unit, display_name FROM edge_bff.capabilities ORDER BY capability_key')}
    rights = {p['plan_key']: {} for p in plans}
    for plan, key, value in rows('SELECT plan_key, capability_key, value::text FROM edge_bff.plan_capabilities '
                                 'ORDER BY plan_key, capability_key'):
        rights[plan][key] = json.loads(value)
    return {'note': SNAPSHOT_NOTE, 'plans': plans, 'capabilities': capabilities, 'rights': rights}


def snapshot_text(data):
    return json.dumps(data, indent=1, ensure_ascii=False, sort_keys=True) + '\n'


def sources():
    data = json.loads(SNAPSHOT.read_text())
    tabs = json.loads(RELEASES.read_text())['tabs']
    found = re.search(r'^BETA_ONLY_PAGES = frozenset\((\{[^}]*\})\)', PRINCIPAL.read_text(), re.M)
    if not found:
        raise SystemExit('apps/edge-bff/app/principal.py no longer assigns BETA_ONLY_PAGES as a frozenset literal')
    return data, tabs, set(ast.literal_eval(found.group(1)))


def columns(data):
    """The audiences, in the order a person meets them: the guest plan, the default plan, every other plan, and last
    the plan that holds everything."""
    def rank(p):
        if EVERYTHING in data['rights'][p['plan_key']]:
            return 3
        return 0 if p['for_guests'] else 1 if p['is_default'] else 2
    ordered = sorted(data['plans'], key=lambda p: (rank(p), p['plan_key']))
    heads = {0: 'Tidak login', 1: 'Login tanpa langganan', 3: 'Admin'}
    return [(p['plan_key'], f"{heads.get(rank(p), p['display_name'])} (paket `{p['plan_key']}`)", p) for p in ordered]


def cell(tab, stage, plan, rights, capabilities, beta_only):
    """What one plan gets of one tab on the live site: the rule of apps/edge-bff/app/principal.py tab_state (the first of
    view, example and teaser it holds; none: the tab is absent), with the live site's masks (a beta-only page and a lab
    tab are never opened there, '*' included; a teaser of a released tab is shown even for a beta-only page)."""
    everything = EVERYTHING in rights
    if stage == 'released' and not any(k.split('.', 1)[0] == tab for k in capabilities):      # an address the plan decides nothing about (plans: where a Free account chooses one)
        return 'tanpa hak sendiri'
    held = sorted(k.split('.', 1)[1] for k, v in rights.items()
                  if k.split('.', 1)[0] == tab and '.' in k and capabilities.get(k, {}).get('kind') == 'flag' and v is True)
    if f'{tab}.view' not in capabilities and stage == 'released' and tab not in beta_only:     # a tab without a page of its own: the flags it holds
        return 'penuh' if everything else 'ya (' + ', '.join(held) + ')' if held else 'tidak'
    served = stage == 'released' and tab not in beta_only
    if served and everything:
        return 'penuh'
    if served and 'view' in held:
        # a right of the tab that names its items one by one (a list, or {"ids": [...]}) narrows the page to them
        narrow = [f"{capabilities[k]['display_name']}: {shown(v)}" for k, v in sorted(rights.items())
                  if k.split('.', 1)[0] == tab and (isinstance(v, list) or isinstance(v, dict) and 'ids' in v)]
        return 'terbatas (' + '; '.join(narrow) + ')' if narrow else 'penuh'
    if served and 'example' in held:
        return 'contoh'
    if stage == 'released' and 'teaser' in held and not everything:
        return 'terkunci (kartu Sign in)' if plan['for_guests'] else 'terkunci (kotak upgrade)'
    return 'tidak ada' + (' (hanya beta)' if tab in beta_only else ' (tahap lab)' if stage != 'released' else '')


def shown(value):
    if value is True:
        return 'ya'
    if value is False:
        return 'tidak'
    if isinstance(value, dict):
        if value.get('all'):
            return 'semua'
        if 'stages' in value:
            return 'tahap ' + ', '.join(value['stages'])
        if 'ids' in value:
            return ', '.join(value['ids']) if value['ids'] else 'tidak ada'
    if isinstance(value, list):
        return ', '.join(str(v) for v in value) if value else 'tidak ada'
    return str(value)


def section():
    data, tabs, beta_only = sources()
    cols = columns(data)
    caps = data['capabilities']
    stages = {t['id']: t['stage'] for t in tabs}
    for tab in sorted(beta_only - set(stages)):
        stages[tab] = 'released'
    name = lambda tab: (caps.get(f'{tab}.view') or {}).get('display_name') or tab    # noqa: E731
    lines = [START, '', 'Ditulis oleh `scripts/access_matrix_doc.py --write`; jangan diedit dengan tangan.', '',
             '### Hak per modul di situs live, menurut data paket sekarang', '',
             '| Modul (tab) | ' + ' | '.join(h for _, h, _ in cols) + ' |', '|---|' + '---|' * len(cols)]
    for tab in stages:
        lines.append(f'| {name(tab)} (`{tab}`) | ' + ' | '.join(
            cell(tab, stages[tab], p, data['rights'][key], caps, beta_only) for key, _, p in cols) + ' |')
    lines += ['', 'Aturannya (`apps/edge-bff/app/principal.py` `tab_state`): yang pertama dipegang dari `<tab>.view` ("penuh"; '
              '"terbatas" bila ada hak yang menyebut isinya satu per satu; admin lewat `*`), `<tab>.example` ("contoh") dan '
              '`<tab>.teaser` ("terkunci": tab tetap di menu dan membuka kartu Sign in atau kotak upgrade). Tidak memegang '
              'satu pun: "tidak ada", tab hilang dari menu dan alamatnya. Halaman hanya-beta dan tab tahap lab tidak pernah '
              'dibuka di live, juga untuk admin.',
              '', '### Setiap hak yang dipegang sebuah paket', '',
              '| Hak | Arti singkat | ' + ' | '.join(f'`{key}`' for key, _, _ in cols) + ' |', '|---|---|' + '---|' * len(cols)]
    held = sorted({k for r in data['rights'].values() for k in r})
    for key in held:
        meta = caps.get(key, {})
        label = meta.get('display_name') or ('semua hak' if key == EVERYTHING else '')
        if meta.get('unit'):
            label += f" ({meta['unit']})"
        lines.append(f'| `{key}` | {label} | ' + ' | '.join(
            shown(data['rights'][p][key]) if key in data['rights'][p] else '-' for p, _, _ in cols) + ' |')
    unheld = sorted(k for k in caps if k not in held)
    lines += ['', 'Hak yang ada tetapi tidak dipegang paket mana pun (hanya admin lewat `*`, di luar yang hanya-beta atau lab): '
              + ', '.join(f'`{k}`' for k in unheld) + '.', '', END]
    return '\n'.join(lines)


def written(text):
    m = re.search(re.escape(START) + '.*?' + re.escape(END), text, re.S)
    return m.group(0) if m else None


def problems(text):
    now = written(text)
    if now is None:
        return [f'ACCESS_MATRIX.md has no generated section ({START} ... {END}): run scripts/access_matrix_doc.py --write']
    if now != section():
        return ['the generated section of ACCESS_MATRIX.md differs from the plans, the release file or BETA_ONLY_PAGES: '
                'run scripts/access_matrix_doc.py --write, then update the hand-written rows the change touches']
    return []


def main():
    p = argparse.ArgumentParser(description=__doc__.splitlines()[0])
    g = p.add_mutually_exclusive_group(required=True)
    g.add_argument('--check', action='store_true')
    g.add_argument('--write', action='store_true')
    g.add_argument('--snapshot', action='store_true')
    a = p.parse_args()
    if a.snapshot:
        url = os.environ.get('ACCESS_MATRIX_DATABASE_URL')
        if not url:
            raise SystemExit('set ACCESS_MATRIX_DATABASE_URL to a database that has every edge_bff migration')
        import psycopg
        with psycopg.connect(url, autocommit=True, options='-c default_transaction_read_only=on') as c:
            SNAPSHOT.write_text(snapshot_text(snapshot(c)))
        print(f'wrote {SNAPSHOT.relative_to(ROOT)}')
    text = DOC.read_text()
    if a.check:
        found = problems(text)
        for line in found:
            print(line)
        return 1 if found else 0
    if written(text) is None:
        raise SystemExit(f'ACCESS_MATRIX.md has no markers {START} ... {END}')
    new = text.replace(written(text), section())
    if new != text:
        DOC.write_text(new)
        print('ACCESS_MATRIX.md rewritten')
    return 0


if __name__ == '__main__':
    sys.exit(main())
