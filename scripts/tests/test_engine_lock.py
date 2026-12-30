"""scripts/engine_lock.py (EXEC-LIVE-PARITY stage 4, the user 2026-12-27: "Satu mesin dikunci"): what keeps an engine of both sites from being locked to
branch `live`, read from the code and from the project's settings; made-up settings here, no call to Railway."""
import copy
import importlib.util
import pathlib
import subprocess

import pytest

ROOT = pathlib.Path(__file__).resolve().parents[2]
spec = importlib.util.spec_from_file_location('engine_lock', ROOT / 'scripts/engine_lock.py')
lock = importlib.util.module_from_spec(spec)
spec.loader.exec_module(lock)

CONFIG = (ROOT / 'apps/edge-bff/app/config.py').read_text()
ENGINES = {s: p for s, p in lock.backends(CONFIG).items() if s not in lock.OWN}


def test_every_backend_a_site_can_call_is_an_engine_or_has_its_reason():
    """A backend added to config.py is an engine by itself: it needs no line here, and it is refused as not locked until it is."""
    found = lock.backends(CONFIG)
    assert set(lock.OWN) <= set(found) and ENGINES == {'alert-worker': 'ALERT_WORKER', 'broker-pnl-worker': 'BROKER_PNL_WORKER',
                                                       'pattern-worker': 'PATTERN_WORKER', 'screener-table': 'SCREENER_TABLE'}
    assert lock.backends(CONFIG + "\n problem := backend_problem(self.new_engine_url, 'new-engine', self.site)")['new-engine'] == 'NEW_ENGINE'


def locked(engine='screener-table', prefix='SCREENER_TABLE'):
    """An engine that is locked: its settings, its code at `live`, the two sites and the live API."""
    key = 'TERMINAL_SERVICE_KEY_X'
    url, ref = f'http://{engine}.railway.internal:8080', f'${{{{{engine}.{prefix}_KEY}}}}'
    now = {'variables': {'TERMINAL_URL': 'http://terminal-api-live.railway.internal:8080', 'TERMINAL_PROXY_KEY': f'${{{{terminal-api-live.{key}}}}}'},
           'root': '/', 'dockerfile': f'apps/{engine}/Dockerfile', 'health': '/health', 'watch': [f'/apps/{engine}/**', '/apps/other/src/**'],
           'repo': 'rednightt33/saniti', 'branch': 'live', 'deployed': 'live'}
    code = {'commit': 'abc', 'paths': [f'apps/{engine}/Dockerfile', f'apps/{engine}/src', 'apps/other/src'], 'absent': [], 'folders': {f'apps/{engine}/src', 'apps/other/src'}, 'health': None}
    sites = {'edge-bff': {f'{prefix}_URL': url, f'{prefix}_KEY': ref}, 'edge-bff-live': {f'{prefix}_URL': url, f'{prefix}_KEY': ref}, 'terminal-api-live': {key: 'x'}}
    return now, code, sites


def test_a_locked_engine_has_nothing_left_and_each_thing_missing_is_named_with_its_step():
    now, code, sites = locked()
    say = lambda n=now, c=code, s=sites: lock.missing('screener-table', 'SCREENER_TABLE', n, c, s)
    assert say() == [] and lock.missing('x', 'X', None, code, sites) == ['the service does not exist']
    cases = [({'branch': 'main'}, 'connect the source'), ({'repo': None, 'branch': None}, 'it is now an upload'), ({'deployed': None}, 'what runs is an upload'),
             ({'deployed': 'main'}, 'of branch `main`'), ({'health': None}, 'health check'), ({'watch': ['/apps/screener-table/**']}, '/apps/other/src/**'),
             ({'root': '/apps/screener-table'}, 'root directory `/`'), ({'dockerfile': None}, 'root directory `/`')]
    for change, words in cases:
        got = say({**now, **change})
        assert len(got) == 1 and words in got[0], (change, got)
    old = {**now, 'variables': {'TERMINAL_URL': 'http://terminal-api.railway.internal:8080', 'TERMINAL_PROXY_KEY': '${{terminal-api.TERMINAL_SERVICE_KEY_NEW}}'}}
    got = say(old)
    assert ['TERMINAL_URL' in got[0], 'give terminal-api-live the variable TERMINAL_SERVICE_KEY_NEW' in got[1], '${{terminal-api-live.TERMINAL_SERVICE_KEY_NEW}}' in got[2], len(got)] == [True, True, True, 3]
    # a key written as a value is never repeated
    assert 'secret-value' not in ' '.join(say({**now, 'variables': {**now['variables'], 'TERMINAL_PROXY_KEY': 'secret-value'}}))
    assert 'move `live` first' in say(c={**code, 'absent': ['apps/screener-table/src']})[0]


def test_a_copy_is_the_betas_alone_and_goes_when_nothing_uses_it():
    now, code, sites = locked()
    tried = copy.deepcopy(sites)
    tried['edge-bff'] = {'SCREENER_TABLE_URL': 'http://screener-table-beta.railway.internal:8080', 'SCREENER_TABLE_KEY': '${{screener-table-beta.SCREENER_TABLE_KEY}}'}
    assert lock.missing('screener-table', 'SCREENER_TABLE', now, code, tried) == []
    on_live = copy.deepcopy(sites)
    on_live['edge-bff-live'] = dict(tried['edge-bff'])
    assert any('SCREENER_TABLE_URL on edge-bff-live' in x for x in lock.missing('screener-table', 'SCREENER_TABLE', now, code, on_live))
    engines = lock.backends(CONFIG)
    assert lock.left_over({'screener-table', 'screener-table-beta'}, engines, tried) == []
    assert ['screener-table-beta' in x for x in lock.left_over({'screener-table', 'screener-table-beta'}, engines, sites)] == [True]
    assert any('BACKTEST_WORKER_URL' in x for x in lock.left_over(set(), engines, {**sites, 'edge-bff-live': {'BACKTEST_WORKER_URL': 'http://x'}}))


@pytest.mark.parametrize('engine', sorted(ENGINES))
def test_the_image_of_each_engine_is_made_of_files_that_are_here_and_its_watch_paths_name_them_all(engine):
    code = lock.code_at(engine, 'HEAD')
    new = {p for p in code['absent'] if not (ROOT / p).exists()}                       # not committed yet is not missing
    assert not new, f'apps/{engine}/Dockerfile copies what the repository does not hold: {sorted(new)}'
    patterns = lock.patterns_for(engine, code['paths'], code['folders'])
    assert all(lock.watched(p, patterns) for p in code['paths']) and len(set(patterns)) == len(patterns)
    assert not lock.watched('apps/unrelated/file.ts', patterns)


def test_an_older_commit_that_lacks_an_engine_is_told(tmp_path):
    run = lambda *a: subprocess.run(['git', '-C', str(tmp_path), *a], check=True, capture_output=True, text=True).stdout
    run('init', '-q'); (tmp_path / 'readme').write_text('x'); run('add', '.')
    run('-c', 'user.name=t', '-c', 'user.email=t@t', 'commit', '-qm', 'x')
    root, lock.ROOT = lock.ROOT, tmp_path
    try:
        (tmp_path / 'apps/new-engine/src').mkdir(parents=True)
        (tmp_path / 'apps/new-engine/Dockerfile').write_text('FROM node\nCOPY --from=a /x /y\nCOPY apps/new-engine/src ./src\n')
        assert lock.code_at('new-engine', 'HEAD')['absent'] == ['apps/new-engine/Dockerfile', 'apps/new-engine/src']
    finally:
        lock.ROOT = root


@pytest.mark.parametrize('engine', sorted(ENGINES))
def test_what_fill_sets_is_what_the_check_asks_for(engine):
    """--fill writes only addresses inside the project and references; after it only the source is left, the step the user alone can do (ERRORS M514)."""
    prefix, code = ENGINES[engine], lock.code_at(engine, 'HEAD')
    now = {'variables': {'TERMINAL_URL': 'http://terminal-api.railway.internal:8080', 'TERMINAL_PROXY_KEY': '${{terminal-api.TERMINAL_SERVICE_KEY_X}}'},
           'root': None, 'dockerfile': None, 'health': None if code['health'] else '/ready', 'watch': [], 'repo': None, 'branch': None, 'deployed': None}
    sites = {'edge-bff': {f'{prefix}_URL': f'http://{engine}.railway.internal:8080', f'{prefix}_KEY': f'${{{{{engine}.{prefix}_KEY}}}}'},
             'edge-bff-live': {}, 'terminal-api-live': {}}
    before, fill = lock.missing(engine, prefix, now, code, sites), lock.to_fill(engine, prefix, now, code, sites)
    assert len(before) > 5
    for service in ('edge-bff-live', 'terminal-api-live'):
        sites[service].update(fill[service])
    now['variables'].update(fill[engine])
    got = fill['settings']
    now.update(root=got['rootDirectory'], dockerfile=got['dockerfilePath'], health=got['healthcheckPath'], watch=got['watchPatterns'])
    left = lock.missing(engine, prefix, now, code, sites)
    assert len(left) == 1 and left[0].startswith('connect the source'), left
    assert all(v.startswith('${{') or '.railway.internal:8080' in v for values in (fill['edge-bff-live'], fill['terminal-api-live'], fill[engine]) for v in values.values())
    assert not any(lock.to_fill(engine, prefix, now, code, sites)[s] for s in ('edge-bff-live', 'terminal-api-live', engine))


def test_m1779_an_engine_behind_the_page_is_told_by_the_files_that_moved_on():
    """the audit of 2026-12-30: a pinned engine and a page that moves part without a word"""
    paths = lock.code_at('alert-worker', 'HEAD')['paths']
    if any(subprocess.run(['git', '-C', str(ROOT), 'cat-file', '-e', f'{c}^{{commit}}'], capture_output=True).returncode for c in ('4355db7fa', 'c1ee5f8c2')):
        pytest.skip('a shallow clone without the two commits')
    apart = lock.changed(paths, '4355db7fa', 'c1ee5f8c2')
    assert 'apps/alert-worker/src/coins.ts' in apart and 'apps/edge-bff/terminal/src/data/derivativeRows.ts' in apart and not any('/tests/' in f for f in apart)
    assert lock.changed(paths, 'HEAD', 'HEAD') == []
