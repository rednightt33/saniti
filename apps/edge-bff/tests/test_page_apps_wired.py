"""EXEC-CORP-ACTION F5 (2026-11-30): a page app is wired into the image, the build context, git, the server and CI in
several hand-written lists (the Dockerfile's stages and COPY lines, .dockerignore, the page route, the edge-bff job's page
builds, the 3f scan of the public builds). The Corporate Actions page came without them, and the shell's and the 3f scan's
patterns of a page id (`[a-z]+`) did not take its underscore. This test derives the pages from the folders that hold a
package.json, so a new page that misses one of those places fails here, by name, instead of shipping an image without
its page or a public build the 3f scan never reads."""
import re
from pathlib import Path

EDGE = Path(__file__).resolve().parents[1]
ROOT = EDGE.parents[1]
# a page app is a folder with its Vite build (vite.config.ts and index.html, as test_backtest's page stages read it); a
# folder with only a package.json is a library a page imports (chartpatterns: the chart pattern engine, EXEC-CHART-PATTERNS)
PAGES = sorted(p.parent.name for p in EDGE.glob('*/vite.config.ts') if (p.parent / 'index.html').is_file() and (p.parent / 'package.json').is_file())
DOCKERFILE = (EDGE / 'Dockerfile').read_text()
DOCKERIGNORE = (EDGE / '.dockerignore').read_text().splitlines()
MAIN = (EDGE / 'app/main.py').read_text()
CI = (ROOT / '.github/workflows/backend-tests.yml').read_text()


def test_the_pages_are_derived():
    assert {'terminal', 'backtest', 'screener', 'radar', 'overview', 'sector', 'watchlist', 'admin', 'corp_actions',
            'broker_pnl', 'leaderboard', 'pattern_scan'} <= set(PAGES)


def test_every_page_has_its_build_stage_and_its_copy_into_static():
    for page in PAGES:
        assert re.search(rf'^FROM node:\S+ AS {page}$', DOCKERFILE, re.M), f'Dockerfile: no build stage for {page}/'
        assert re.search(rf'^COPY --from={page} \S+ \./static/{page}-app$', DOCKERFILE, re.M), (
            f'Dockerfile: the image never takes {page}\'s build (COPY --from={page} ... ./static/{page}-app)')


def test_every_page_keeps_its_packages_tests_and_build_out_of_the_build_context():
    for page in PAGES:
        for entry in (f'{page}/node_modules', f'{page}/tests', f'static/{page}-app'):
            assert entry in DOCKERIGNORE, f'.dockerignore: {entry} missing'


def test_every_page_is_served_and_built_by_the_edge_bff_job():
    for page in PAGES:
        assert re.search(rf"page_app\('{page}-app', ", MAIN), f'app/main.py: no page_app for /{page}-app/'
        assert f'(cd {page} && npm ci && npm run build)' in CI, (
            f'backend-tests.yml: the edge-bff job does not build {page}/ (the browser tests and the 3f scan read the build)')


def test_a_page_id_with_an_underscore_is_read_by_the_shell_and_the_3f_scan():
    shell = (EDGE / 'static/edge-app.js').read_text()
    assert r'match(/^\/([a-z][a-z0-9_]*)-app\//)' in shell                      # frameTab: the lock box's sender
    scan = (EDGE / 'tests/test_3f_public_bundles.py').read_text()
    assert r'(/[a-z][a-z0-9_]*-app/' in scan
    for page in PAGES:
        assert re.fullmatch(r'[a-z][a-z0-9_]*', page), page
