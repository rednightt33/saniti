"""ERRORS M1490 (the user 2026-12-27: "masalahnya tidak login dan free in terms of bagaimana website di load. Itu masih lambat
sekali"; the go "Mulai tahap 1, A1 B1"): every kind of reader gets the short road, not only an account that holds the tab.

- what the shell's document and a page frame's document name follows what the reader sees of the tab (principal.tab_state):
  the live page's first reads, the example's index and files, or nothing for a lock page. Every tab with a page is asked,
  for a visitor, a Free and a Paid account; no list of tabs is kept here;
- a visitor's rights for these names are read from the database once in READER_SECONDS, not per page;
- an example is cut from a new publication before anyone asks for it (Examples.keep_ready), and one that cannot be made
  breaks neither the loop nor the others;
- the Terminal's reads of the account's saved objects name the right the server asks for, so a reader without it waits for
  no refusal."""
import asyncio
import dataclasses
import json
import re
from pathlib import Path

import pytest
from fastapi.testclient import TestClient

from app import main, pages, principal as principal_module, terminal_access
from app.examples import TABS
from app.main import create_app
from app.principal import EXAMPLE, OPEN, VISITOR_HOME, tab_state
from app.shell_files import GUEST_READ, needs_of
from conftest import FakeOrc
from test_examples import (AS_OF, RADAR, api, db, guests, latest_api, live, make_user, on, overview_api, plan_rows, put, sign_in,  # noqa: F401
                           stored, watchlist_api, workers)
from test_phase3a_gates import paid_user

ROOT = Path(__file__).resolve().parents[1]
FETCH = re.compile(r'<link rel="preload" as="fetch" crossorigin href="([^"]+)">')
PREFETCH = re.compile(r'<link rel="prefetch" href="([^"]+)">')


@pytest.fixture
def built(monkeypatch, tmp_path):
    """A built document for every page app of main.py, so the hints do not depend on what this machine has built."""
    for name in dir(main):
        if name.endswith('_APP') and isinstance(getattr(main, name), Path) and 'LAB' not in name:
            app = getattr(main, name).name
            folder = tmp_path / app
            (folder / 'assets').mkdir(parents=True)
            (folder / 'index.html').write_text(f'<!doctype html><html><head><meta charset="utf-8"><title>x</title>'
                                               f'<script type="module" src="/{app}/assets/index-1.js"></script></head></html>')
            monkeypatch.setattr(main, name, folder)


def tabs_of(app):
    """Every tab whose address and page app this site has."""
    paths = {getattr(r, 'path', '') for r in app.routes}
    return sorted(p[1:-5] for p in paths if p.endswith('-app/') and f'/{p[1:-5]}' in paths and p != '/admin-app/')


def seen(c):
    """{tab: what this client's reader sees of it}, by the access the server itself answers."""
    r = c.get('/api/v1/auth/session')
    access = (r if r.status_code == 200 else c.get('/api/v1/auth/guest', headers={'X-Forwarded-For': '203.0.113.7'})).json()['access']
    caps = set(access['capabilities'])

    class Reader:
        capabilities = caps

        def can(self, key):
            return key in caps
    return {tab: tab_state(Reader(), tab) for tab in tabs_of(c.app)}


def documents(c, tab):
    """What the shell's document at the tab's address, the tab's page and its example name: (reads, files, reads, reads)."""
    shell = c.get(f'/{tab}')
    if shell.status_code == 404:                                   # a beta-only page on the live site
        return None
    page, example = c.get(f'/{tab}-app/'), c.get(f'/{tab}-app/?example=1')
    return FETCH.findall(shell.text), PREFETCH.findall(shell.text), FETCH.findall(page.text), FETCH.findall(example.text)


def test_what_the_documents_name_follows_what_each_reader_sees_of_every_tab(guests, store, stored, built):   # noqa: F811
    with TestClient(create_app(live(guests), store, FakeOrc())) as c:
        make_user(store, 'freda', 'freda-password')                # the default plan: free
        paid_user(store, 'pablo')
        for who in ('visitor', 'freda', 'pablo'):
            c.cookies.clear()
            if who != 'visitor':
                sign_in(c, who, who + '-password')
            states = seen(c)
            met = set()
            for tab, state in states.items():
                named = documents(c, tab)
                if named is None:
                    continue
                shell, files, page, example = named
                met.add(state)
                index = f'/api/v1/visitor/{tab}/index'                # since EXEC-VISITOR-LIVE the page itself with its names closed, and its index
                assert (GUEST_READ in shell) == (who == 'visitor'), (who, tab)
                assert (index in shell) == (state == EXAMPLE), (who, tab, state)
                assert bool(files) == (state in (OPEN, EXAMPLE)), (who, tab, state, files)
                assert all(f.startswith(f'/{tab}-app/') for f in files)
                # ?example=1, the way back: the examples there were before it
                assert (f'/api/v1/examples/{tab}/index' in example) == (state == EXAMPLE and tab in TABS), (who, tab, state)
                assert not any('/examples/' in u for u in page)
                # the live page's first reads, to a reader that opens the tab, as before
                if state != OPEN:
                    assert page == [], (who, tab, page)
                elif tab in c.app.state.first_reads:
                    assert page, (who, tab)
                assert len(shell) == len(set(shell)) and len(example) == len(set(example))
            # the test met what it is about: a page with closed names for the readers who have them (no lock page is left to them since EXEC-VISITOR-LIVE)
            assert {EXAMPLE, OPEN} <= met if who != 'pablo' else OPEN in met and EXAMPLE not in met, (who, met)


def test_the_examples_files_are_named_once_this_process_holds_them_and_only_to_a_holder(guests, store, stored, built):   # noqa: F811
    with TestClient(create_app(live(guests), store, FakeOrc())) as c:
        before = documents(c, 'radar')[3]
        assert before == ['/api/v1/examples/radar/index']           # nothing held yet: the index alone, no wait for it
        files = c.get('/api/v1/examples/radar/index', headers={'X-Forwarded-For': '203.0.113.7'}).json()['files']
        named = documents(c, 'radar')[3]
        assert named == before + [f'/api/v1/examples/radar/file/{n}?sha={f["sha256"]}' for n, f in files.items()]
        assert set(files) == set(RADAR)
        for url in named:                                           # every one is answered to this visitor
            assert c.get(url, headers={'X-Forwarded-For': '203.0.113.7'}).status_code == 200
        # the shell's document names the index it reads itself, never the frame's files
        assert not any('/file/' in u for u in documents(c, 'radar')[0])
        assert needs_of(c.app, named[-1]) == ('radar.example',)
        paid_user(store, 'pablo')
        sign_in(c, 'pablo', 'pablo-password')
        assert documents(c, 'radar')[3] == []                       # a plan with the live tab and no example


def test_the_sites_address_names_the_visitors_first_page(guests, store, stored, built):   # noqa: F811
    with TestClient(create_app(live(guests), store, FakeOrc())) as c:
        assert c.get('/api/v1/auth/config').json()['visitor_home'] == VISITOR_HOME
        shell = c.get('/').text
        assert f'/api/v1/visitor/{VISITOR_HOME}/index' in FETCH.findall(shell)
        assert PREFETCH.findall(shell) == [f'/{VISITOR_HOME}-app/assets/index-1.js']
        assert PREFETCH.findall(c.get('/login').text) == []
        make_user(store, 'freda', 'freda-password')
        sign_in(c, 'freda', 'freda-password')
        assert '/examples/' not in c.get('/').text and '/api/v1/visitor/' not in c.get('/').text      # an account goes to its workspace


def test_the_visitors_rights_are_read_once_for_a_crowd_and_again_after_a_while(guests, store, built, plan_rows, monkeypatch):   # noqa: F811
    app = create_app(live(guests), store, FakeOrc())
    reads, clock = [], [1000.0]
    plain = principal_module.AccountStore.guest_plan
    monkeypatch.setattr(principal_module.AccountStore, 'guest_plan', lambda self: reads.append(1) or plain(self))
    monkeypatch.setattr(principal_module.time, 'monotonic', lambda: clock[0])
    with TestClient(app) as c:
        reads.clear()
        for _ in range(20):
            assert GUEST_READ in c.get('/overview').text
        assert len(reads) == 1
        db(store, "DELETE FROM edge_bff.plan_capabilities WHERE plan_key = 'guest' AND capability_key = 'overview.example'")
        clock[0] += principal_module.READER_SECONDS
        assert '/api/v1/visitor/' not in c.get('/overview').text and len(reads) == 2
        # a failed read breaks no page: the document comes without the reader's own names
        clock[0] += principal_module.READER_SECONDS

        def broken(self):
            raise RuntimeError('database away')
        monkeypatch.setattr(principal_module.AccountStore, 'guest_plan', broken)
        page = c.get('/overview')
        assert page.status_code == 200 and '/api/v1/visitor/' not in page.text and GUEST_READ in page.text


def test_every_example_is_made_before_anyone_asks_and_follows_a_new_publication(guests, store, stored, latest_api, caplog):   # noqa: F811
    app = create_app(live(guests), store, FakeOrc())
    examples = app.state.examples
    with TestClient(app) as c:
        p = app.state.auth.owner_principal(app.state.auth.configured_owner())
        assert terminal_access.admin(p)
        assert set(examples.sources) == set(TABS)
        caplog.set_level('INFO', logger='edge_bff.examples')
        asyncio.run(examples.prepare(p))
        held = {tab: examples.held(tab) for tab in TABS}
        assert all(held[t] for t in ('radar', 'overview', 'watchlist', 'sector')), {t: len(h) for t, h in held.items()}
        # a tab without its example does not keep the others from theirs, and is said once
        assert held['screener'] == [] and [json.loads(r.message)['event'] for r in caplog.records
                                           if json.loads(r.message).get('tab') == 'screener'] == ['example_not_ready']
        caplog.clear()
        asyncio.run(examples.prepare(p))
        assert caplog.records == [] and {t: examples.held(t) for t in TABS} == held
        # the first visitor's index and files are those already made
        index = c.get('/api/v1/examples/sector/index', headers={'X-Forwarded-For': '203.0.113.7'}).json()
        assert [f'/api/v1/examples/sector/file/{n}?sha={f["sha256"]}' for n, f in index['files'].items()] == held['sector']


def test_the_loop_goes_on_after_a_failure(guests, store, monkeypatch):   # noqa: F811
    examples = create_app(live(guests), store, FakeOrc()).state.examples
    monkeypatch.setattr(pages, 'WARM_DELAY_S', 0)
    monkeypatch.setattr('app.examples.PREPARE_SECONDS', 0)
    turns = []

    def owner():
        turns.append(1)
        if len(turns) == 1:
            raise RuntimeError('database away')
        if len(turns) == 3:
            raise asyncio.CancelledError
        return None                                                 # no owner's principal: nothing is asked
    with pytest.raises(asyncio.CancelledError):
        asyncio.run(examples.keep_ready(owner))
    assert len(turns) == 3


def test_the_terminals_saved_objects_name_the_right_their_routes_ask_for(guests, store):   # noqa: F811
    app = create_app(guests, store, FakeOrc())
    src = ROOT / 'terminal/src/data'
    found = {}
    for path in sorted(src.glob('*.ts')):
        text = path.read_text()
        for base, right in re.findall(r"= savedClient\(([^,]+), '[a-z]+'(?:, '([^']+)')?\)", text):
            base = base.strip("'") if base.startswith("'") else re.search(r"const BASE = '([^']+)'", text).group(1)
            found[base] = right
    assert len(found) >= 6, found
    # the holders of an indicator come from the catalog, not from a flag of the session: the server decides (volatile.ts)
    assert found.pop('/api/v1/volatile') == ''
    for base, right in found.items():
        gets = {r.path for r in app.routes if getattr(r, 'path', '').startswith(base) and 'GET' in (getattr(r, 'methods', None) or ())}
        assert gets, base
        for path in gets:
            assert needs_of(app, re.sub(r'\{[^}]+\}', 'x', path)) == (right,), (base, path)
