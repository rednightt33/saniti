"""3f (EXEC option A item 4; CONTRACT.md 8 "Lab code"): no file served without the admin check carries a lab item.

- Every file of the public builds (each page's build, its Web Worker files included) and of the shell (static/) is
  scanned for the lab items of the release file: each lab item's id, and a lab indicator's formula key. The lab builds
  (static/terminal-app-lab, the Backtest's dist-lab) are served to the admin on the beta only (tests/test_3f_lab_pages.py)
  and are not scanned.
- The proof builds (round 2 of the checker, 2026-11-21: the fixtures had entered through the filter they tested, so a
  bundle built without it lost them and passed): on a copy of apps/edge-bff, terminal/tests/lab/plant.mjs writes fixture
  items into every registry the filter knows, on disk, one released, one lab, one the release file does not list and one
  at the preview stage, each with a marker of its own, imports every registry from every page and Web Worker entry, and
  gives the lab module a formula marker. Every page is then built there with its own configuration, unchanged. Each
  bundle file of a public build carries every released and preview marker (the plant reached it) and no other, each
  preview list entry with its mark release 'preview' (EXEC-MU-ACCOUNTS "A preview release stage"); each one of a lab
  build carries every marker; the lab formula is in the lab builds of the pages that compute with it only (a lab build of
  names only, the Alerts page's since ERRORS M841, carries every lab item of the registries it names and no formula);
  and each build names only its own files, under its own base.
- With EDGE_TEST_REQUIRE_NODE=1 (CI's edge-bff job builds every page first) a page that is not built, or node and the
  pages' packages missing, fails instead of skipping, so the scan can never pass by having nothing to read (checker B2).
"""
import json
import os
from pathlib import Path
import re
import shutil
import subprocess

import pytest

from app import releases

EDGE = Path(__file__).resolve().parents[1]
STATIC = EDGE / 'static'
# the public builds: what each page route serves without the admin check (app/main.py page_app), as built in the
# repository (the image copies the same folders, Dockerfile)
PUBLIC_BUILDS = (STATIC / 'terminal-app', EDGE / 'backtest' / 'dist', EDGE / 'screener' / 'dist', EDGE / 'radar' / 'dist',
                 EDGE / 'overview' / 'dist', EDGE / 'watchlist' / 'dist', EDGE / 'sector' / 'dist',
                 STATIC / 'corp_actions-app', STATIC / 'broker_pnl-app', STATIC / 'leaderboard-app', EDGE / 'alerts' / 'dist', STATIC / 'strategy_monitor-app')
LAB_BUILDS = (STATIC / 'terminal-app-lab', EDGE / 'backtest' / 'dist-lab', STATIC / 'backtest-app-lab', EDGE / 'alerts' / 'dist-lab', STATIC / 'strategy_monitor-app-lab')
# a lab tab's page is the admin's, yet its public build is scanned too: the Strategy Monitor is watched beside released tabs, and only its lab build may hold formulas
# (the admin page's build, admin/dist -> static/admin-app, is not public either: main.py serves it to the beta's admin
# only, page_app admin_only, tests/test_admin_page.py; so it is outside this scan, as the lab builds are)
TEXT = {'.js', '.mjs', '.html', '.css', '.json', '.svg', '.txt'}
REGISTRY_KEYS = {'terminal/src/data/indRegistry.json': lambda d: d, 'backtest/src/core/backtest-registry.json': lambda d: d['indicators']}
PLANT = EDGE / 'terminal' / 'tests' / 'lab' / 'plant.mjs'
REQUIRE_NODE = os.environ.get('EDGE_TEST_REQUIRE_NODE') == '1'


def missing(reason):
    """A missing build or package: a failure where CI requires node (EDGE_TEST_REQUIRE_NODE=1), else a skip."""
    if REQUIRE_NODE:
        pytest.fail(reason + ' (EDGE_TEST_REQUIRE_NODE=1: CI builds every page before the tests)')
    pytest.skip(reason)


def lab_markers():
    """What would name a lab item in a file: the id of every lab item of the release file, and for a lab indicator the
    formula key its registry entries give it (the formula map is keyed by it); a kind the server hands out only to its
    holders (releases.SERVED_ONLY_TO_HOLDERS, the data sets) is no leak (ERRORS M818)."""
    marks = set()
    for kind in releases.KINDS:
        if kind in releases.SERVED_ONLY_TO_HOLDERS:        # a data set: served only through a server check (UD215 A)
            continue
        for e in releases.entries(kind):
            if e['stage'] == releases.LAB:
                marks.add(e['id'])
                if kind == 'indicator':
                    for rel, entries in REGISTRY_KEYS.items():
                        marks |= {r['key'] for r in entries(json.loads((EDGE / rel).read_text())) if r.get('id') == e['id']}
    return marks


def files_of(*roots):
    """The text files under the roots (a root that is not built yet is skipped), the lab builds left out."""
    out = []
    for root in roots:
        if root.is_dir():
            out += [p for p in root.rglob('*') if p.is_file() and p.suffix in TEXT
                    and not any(p.is_relative_to(lab) for lab in LAB_BUILDS)]
    return out


def shell_files():
    """The shell's own files: static/ without the built pages under it."""
    return [p for p in STATIC.iterdir() if p.is_file() and p.suffix in TEXT]


def leaks(files, markers):
    """[(file, marker)] for each marker found in a file as a whole token (not as a part of a longer name)."""
    found = []
    for f in files:
        text = f.read_text(encoding='utf-8', errors='replace')
        for m in markers:
            if re.search(rf'(?<![\w$]){re.escape(m)}(?![\w$])', text):
                found.append((f.relative_to(EDGE).as_posix() if f.is_relative_to(EDGE) else str(f), m))
    return found


def test_no_public_file_carries_a_lab_item_of_the_release_file():
    built = [root for root in PUBLIC_BUILDS if root.is_dir()]
    absent = [root.relative_to(EDGE).as_posix() for root in PUBLIC_BUILDS if root not in built]
    if absent:
        missing(f'pages not built: {absent} (npm run build in each)')
    files = files_of(*built) + shell_files()
    assert any(f.name.startswith('worker-') for f in files), 'the Web Worker files are scanned too'
    assert leaks(files, lab_markers()) == []


def original_words():
    """UD666: what only the original of an indicator with a `served` part says (its registry entry: settings, outputs, texts), so any of
    it in a public file tells how it works. A word another entry or its own public face has too is no mark."""
    def words(x):
        return {w for v in x.values() for w in words(v)} if isinstance(x, dict) else {w for v in x for w in words(v)} if isinstance(x, list) else {x} if isinstance(x, str) else set()
    entries = json.loads((EDGE / 'terminal/src/data/indRegistry.json').read_text())
    faces = json.loads((EDGE / 'screener/src/core/served.json').read_text())
    shared = words([e for e in entries if not e.get('served')]) | words([e['served'] for e in entries if e.get('served')]) | words(faces) | {'name', 'key'}
    marks = {w for e in entries if e.get('served') 
             for w in words([e['params'], e['tip'], e['info'], e['display'], [{k: v for k, v in o.items() if k != 'label'} for o in e['outs']]])}
    return {m for m in marks - shared if '_' in m or ' ' in m}                 # not a plain word, nor an output's label ("Inside the band"): others say them too


def test_no_public_file_says_how_a_served_indicator_works():
    marks = original_words()
    assert {'z_multiplier', 'Rolling Lookback', 'upper_z'} <= marks, sorted(marks)
    built = [root for root in PUBLIC_BUILDS if root.is_dir()]
    if len(built) < len(PUBLIC_BUILDS):
        missing('pages not built (npm run build in each)')
    found = leaks(files_of(*built) + shell_files(), marks)
    assert found == [], 'shared/release-filter.mjs servedFace, dropServed and withoutServed leave these out of a public build'
    lab = [f for root in LAB_BUILDS if root.is_dir() for f in root.rglob('*.js')]
    assert leaks(lab, {'z_multiplier'}), 'control: the lab builds hold the original'


def test_the_scan_finds_a_marker_planted_in_a_public_file(tmp_path):
    """The scan's self-test on a file of its own: a whole token is found, a part of a longer name is not."""
    planted = tmp_path / 'index-abc.js'
    planted.write_text('var a={"FL99":1},b=x.FL990;')
    assert leaks([planted], {'FL99'}) == [(str(planted), 'FL99')]
    assert leaks([planted], {'FL9'}) == []


def pages():
    """The pages: each folder of apps/edge-bff holding a vite.config.ts and an index.html (shared/import-walk.mjs pages)."""
    return sorted(d.name for d in EDGE.iterdir() if (d / 'vite.config.ts').is_file() and (d / 'index.html').is_file())


def libraries():
    """The libraries a page imports: each other folder of apps/edge-bff holding a package.json without a page build (the
    chart pattern engine, chartpatterns/, which the lab module imports since EXEC-CHART-PATTERNS F4)."""
    return sorted(d.name for d in EDGE.iterdir() if (d / 'package.json').is_file() and d.name not in pages())


def copy_of_edge(dest):
    """A copy of the pages' sources, the libraries they import, shared/, catalog/ and the models' logos (every file git tracks or would
    track) under dest/apps/edge-bff, each page's node_modules linked to the repository's."""
    repo = EDGE.parents[1]
    names = subprocess.run(['git', 'ls-files', '-z', '--cached', '--others', '--exclude-standard', '--',
                            *[f'apps/edge-bff/{d}' for d in (*pages(), *libraries(), 'shared', 'catalog', 'static/model-logos')]],     # the logos: imported by the AI Screener
                           cwd=repo, capture_output=True, check=True).stdout.decode().split('\0')
    for rel in filter(None, names):
        if (repo / rel).is_file():
            (dest / rel).parent.mkdir(parents=True, exist_ok=True)
            shutil.copy2(repo / rel, dest / rel)
    for page in pages():
        (dest / 'apps' / 'edge-bff' / page / 'node_modules').symlink_to(EDGE / page / 'node_modules')
    return dest / 'apps' / 'edge-bff'


def formula_pages():
    """The pages whose lab build computes with the lab formulas: their build resolves '@edge-lab' (labAlias), the rule of
    terminal/tests/lab/public-entries.test.mjs FORMULA_PAGES. Another page's lab build differs from its public one only by
    the lab items of the registries it names (the Alerts page's, ERRORS M841: "The page computes no figure")."""
    return sorted(page for page in pages() if 'labAlias(' in (EDGE / page / 'vite.config.ts').read_text())


def outputs(edge, page):
    """{'public': folder, 'lab': folder}: where the page's builds went (the Terminal's into static/, the others' into
    the page's dist folders)."""
    found = {}
    for kind, names in (('public', (f'static/{page}-app', f'{page}/dist')), ('lab', (f'static/{page}-app-lab', f'{page}/dist-lab'))):
        built = [edge / n for n in names if (edge / n / 'index.html').is_file()]
        assert len(built) <= 1, built
        if built:
            found[kind] = built[0]
    return found


def own_paths(build, base):
    """[(file, path)] for each page path (/<page>-app/...) a build's index.html or script names that is not one of its
    own files: under its own base + assets/ and present there. A lab build may open another page in a frame of its own
    (the AI chat beside the Terminal's chart, UD1034): that is the page's address, not a file of it."""
    wrong = []
    for f in [build / 'index.html', *sorted((build / 'assets').glob('*.js'))]:
        for ref in re.findall(r"""["'`(](/[a-z][a-z0-9_]*-app/[^"'`)\s]*)""", f.read_text(encoding='utf-8', errors='replace')):
            if base.endswith('/lab/') and re.fullmatch(r'/[a-z][a-z0-9_]*-app/(\?.*)?', ref) and not base.startswith(ref.split('?')[0]):
                continue
            if not (ref.startswith(f'{base}assets/') and (build / 'assets' / ref[len(f'{base}assets/'):]).is_file()):
                wrong.append((f.name, ref))
    return wrong


LAB_TABS = {t['id'] for t in json.loads((EDGE / 'catalog' / 'lab_tabs.json').read_text())['tabs']}


def apart(page):
    """the names a page's vite.config.ts gives to the files beside its one script (filesApart: [its source, its name, …]), read there: named here by hand they were behind it three times in two days (ERRORS M1702)"""
    config = (page / 'vite.config.ts').read_text()
    names = re.findall(r"\['src/[\w./-]+\.ts', '([\w-]+)', '\w+', '__\w+__'\]", config)
    assert names or 'filesApart(' not in config, f'{page.name}: its files apart are written another way'
    return tuple(f'{n}-' for n in names)


def test_the_proof_builds_keep_each_planted_item_where_it_belongs(tmp_path):
    if shutil.which('npx') is None:
        missing('node is not installed')
    for page in pages():
        if not (EDGE / page / 'node_modules').is_dir():
            missing(f'{page}/node_modules is missing (npm ci)')
    edge = copy_of_edge(tmp_path)
    r = subprocess.run(['node', str(PLANT), str(edge)], capture_output=True, text=True, timeout=120)    # the repository's script, on the copy
    assert r.returncode == 0, r.stderr[-3000:]
    plant = json.loads(r.stdout)
    released = sorted(m[s] for m in plant['markers'].values() for s in ('R', 'P'))
    others = sorted(m[s] for m in plant['markers'].values() for s in ('L', 'U'))
    # a preview entry of a list carries its mark next to its marker (the JSON may be inlined as an object or a string)
    marked = sorted(m['P'] for part, m in plant['markers'].items() if part not in plant['keyed'])
    assert marked and len(plant['keyed']) >= 1, plant
    assert len(plant['markers']) == len({part for part in plant['markers']}) >= 10 and plant['entries'], plant
    labs, formulas = [], []
    for page in pages():
        lab_build = '--mode lab' in json.loads((edge / page / 'package.json').read_text())['scripts']['build']
        for lab in (False, True) if lab_build else (False,):
            cmd = ['npx', 'vite', 'build', '--logLevel', 'warn'] + (['--mode', 'lab'] if lab else [])
            b = subprocess.run(cmd, cwd=edge / page, capture_output=True, text=True, timeout=600)
            assert b.returncode == 0, f'{page} lab={lab}: ' + b.stdout[-2000:] + b.stderr[-2000:]
        built = outputs(edge, page)
        assert set(built) == ({'public', 'lab'} if lab_build else {'public'}), (page, built)
        for kind, folder in built.items():
            base = f'/{page}-app/lab/' if kind == 'lab' else f'/{page}-app/'
            assert own_paths(folder, base) == [], (page, kind)            # 3f round 2, CRIT-2: a lab page reads its own files
            for f in sorted((folder / 'assets').glob('*.js')):            # each bundle: the page's and each Web Worker's
                text = f.read_text(encoding='utf-8', errors='replace')
                where = f'{page} {kind} {f.name}'
                if f.name.startswith(apart(edge / page)):
                    # a page's files apart, loaded once it stands (its vite.config.ts names them): they hold no registry, so neither a released item nor another (ERRORS M1616, M1702).
                    # One of a tab that is lab whole may hold the lab's formulas (UD1034: the days a condition held, read in the browser): every file of its page is refused to whoever does not
                    # hold the tab (test_lab_tabs.py). The day the tab is released it leaves lab_tabs.json, and this asks for the filter
                    if page in LAB_TABS:
                        continue
                    assert [m for m in [*released, *others, plant['formula']] if m in text] == [], f'{where}: a registry has come into it; it has to go through release-filter.mjs then'
                    continue
                assert [m for m in released if m not in text] == [], f'{where}: the plant did not reach this bundle'
                assert [m for m in marked if not re.search(re.escape(m) + r'.{0,16}release.{0,8}preview', text)] == [], (
                    f'{where}: a preview entry without its release mark')
                if kind == 'public':
                    assert [m for _, m in leaks([f], others + [plant['formula']])] == [], f'{where} carries a lab item'
                else:
                    assert [m for m in others if m not in text] == [], f'{where}: a lab item is missing from the lab build'
            if kind == 'public':
                assert leaks([f for f in files_of(folder) if page not in LAB_TABS or not f.name.startswith(apart(edge / page))], others + [plant['formula']]) == [], page
            else:
                labs.append(page)
                mains = [f for f in (folder / 'assets').glob('index-*.js')]
                if page in formula_pages():
                    assert len(mains) == 1 and plant['formula'] in mains[0].read_text(), f'{page}: the lab formula is not in the lab build'
                else:           # a lab build without the module of terminal/src/lab: of names only (ERRORS M841, M894), or with a tab of its own (EXEC-INDICATOR-BOARD)
                    assert len(mains) == 1 and leaks(files_of(folder), [plant['formula']]) == [], (
                        f'{page}: a lab build that takes no lab formula carries one')
    assert formula_pages() == ['backtest', 'terminal'], formula_pages()
    assert labs == ['alerts', 'backtest', 'strategy_monitor', 'terminal'], labs
