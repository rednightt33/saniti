"""EXEC-TERMINAL-LAYOUTS (user 2026-11-06: "di akun edge. Tidak usah mengganti saham."): the Terminal's saved chart
layouts, /api/v1/terminal/layouts, edge_bff.terminal_layouts (migration 20261106_001), and the grid of a multi-chart
layout (EXEC-TERMINAL-MULTICHART step 1.5, migration 20261214_003)."""
import importlib.util
import os
from pathlib import Path
import secrets
from urllib.parse import urlsplit, urlunsplit

import psycopg
import pytest
from fastapi.testclient import TestClient
from psycopg.types.json import Jsonb

from app import layouts as L
from app import main as M
from app.main import create_app
from conftest import FakeOrc

ORIGIN = {'Origin': 'http://testserver'}
MIGRATION = Path(__file__).resolve().parents[3] / 'database/migrations/20261106_001_edge_bff_terminal_layouts.sql'
GRID_MIGRATION = MIGRATION.parent / '20261214_003_edge_bff_terminal_layouts_grid.sql'
# RF36 (UD500 A): a layout's own drawings, whose foreign key names the layouts (tests/test_layout_drawings.py)
DRAW_MIGRATION = MIGRATION.parent / '20261219_020_edge_bff_terminal_layout_drawings.sql'
DROP = 'DROP TABLE IF EXISTS edge_bff.terminal_layout_drawings, edge_bff.terminal_layouts'
A, B = 'lay_' + 'a' * 32, 'lay_' + 'b' * 32
STATE = {'ml.ind.v1': '[{"def":"RSI","params":{"len":14},"on":true}]', 'ml.tf': 'D', 'ml.vol.on': '1'}
# a layout of four charts as the page sends it (terminal src/app/grid/layoutGrid.ts)
GRID = {'v': 1, 'a': '4q', 'max': False, 'sync': {'symbol': False, 'interval': True, 'crosshair': True, 'time': False, 'range': False},
        'cells': {'0': {'s': 'BBRI'}, '1': {'s': 'BBCA', 'state': {'ml.tf': '1h', 'ml.ind.v1': '[{"def":"SMA"}]'}},
                  '2': {'s': 'IHSG', 'state': {'ml.tf': '15m'}}, '3': {'s': 'FR0100', 'state': {}}}}


@pytest.fixture
def app(settings, store):
    with TestClient(create_app(settings, store, FakeOrc())) as c:
        r = c.post('/api/v1/auth/sign-in', headers=ORIGIN, json={'login': 'owner', 'password': 'local-test-password'})
        assert r.status_code == 200, r.text
        c.h = {**ORIGIN, 'X-CSRF-Token': r.json()['csrf_token']}
        yield c


def put(c, lid, **body):
    return c.put(f'/api/v1/terminal/layouts/{lid}', headers=c.h, json={'name': 'Swing', 'state': STATE, **body})


def test_a_layout_is_created_read_replaced_listed_and_deleted(app):
    r = put(app, A, summary='D · 1 indicator')
    assert r.status_code == 201 and r.json()['revision'] == 1 and r.json()['state'] == STATE
    assert app.get(f'/api/v1/terminal/layouts/{A}').json()['state'] == STATE
    r = put(app, A, name='Swing 2', state={**STATE, 'ml.tf': 'W'}, revision=1)
    assert r.status_code == 200 and r.json()['revision'] == 2 and r.json()['name'] == 'Swing 2'
    listed = app.get('/api/v1/terminal/layouts').json()
    assert [x['layout_id'] for x in listed['layouts']] == [A] and 'state' not in listed['layouts'][0] and listed['limit'] == 50
    assert app.delete(f'/api/v1/terminal/layouts/{A}', headers=app.h).status_code == 204
    assert app.get(f'/api/v1/terminal/layouts/{A}').status_code == 404


def test_a_stale_revision_and_a_second_create_are_conflicts(app):
    put(app, A)
    assert put(app, A).json()['error']['code'] == 'REVISION_CONFLICT'                 # create over an existing id
    put(app, A, revision=1)
    r = put(app, A, revision=1)                                                       # another tab saved revision 2
    assert r.status_code == 409 and r.json()['error']['details'] == {'revision': 2}


def test_names_are_unique_per_owner_and_trimmed(app):
    assert put(app, A, name='  Swing   trade ').json()['name'] == 'Swing trade'
    r = put(app, B, name='Swing trade')
    assert r.status_code == 409 and r.json()['error']['code'] == 'NAME_TAKEN'


def test_favorite_and_opened_change_without_a_revision_and_order_the_list(app):
    put(app, A); put(app, B, name='Other')
    assert [x['layout_id'] for x in app.get('/api/v1/terminal/layouts').json()['layouts']] == [B, A]
    r = app.patch(f'/api/v1/terminal/layouts/{A}', headers=app.h, json={'favorite': True, 'opened': True})
    assert r.status_code == 200 and r.json()['favorite'] is True and r.json()['revision'] == 1
    assert [x['layout_id'] for x in app.get('/api/v1/terminal/layouts').json()['layouts']] == [A, B]
    assert app.patch(f'/api/v1/terminal/layouts/{A}', headers=app.h, json={}).status_code == 422
    assert app.patch(f'/api/v1/terminal/layouts/{B[:-1]}c', headers=app.h, json={'opened': True}).status_code == 404


@pytest.mark.parametrize('body, field', [
    ({'name': ''}, 'name'), ({'name': 'x' * 121}, 'name'), ({'state': []}, 'state'), ({'state': {'other': '1'}}, 'state'),
    ({'state': {'ml.tf': 5}}, 'state'), ({'state': {f'ml.k{i}': '1' for i in range(65)}}, 'state'),
    ({'summary': 'x' * 121}, 'summary'), ({'revision': 0}, 'revision'), ({'revision': True}, 'revision'), ({'extra': 1}, 'extra'),
    # QA round 3 (L1): text PostgreSQL cannot store is a 422 by field, not a 503
    ({'name': 'a\x00b'}, 'name'), ({'summary': 'a\x00'}, 'summary'), ({'state': {'ml.tf': 'D\x00'}}, 'state')])
def test_a_body_is_refused_by_field(app, body, field):
    r = put(app, A, **body)
    assert r.status_code == 422 and r.json()['error']['field'] == field, r.text


def test_size_and_count_limits(app, monkeypatch):
    r = put(app, A, state={'ml.ind.v1': 'x' * 70000})
    assert r.status_code == 422 and r.json()['error']['details']['limit'] == 'layout_bytes'
    monkeypatch.setattr(L, 'LAYOUT_LIMIT', 1)
    put(app, A)
    r = put(app, B, name='Two')
    assert r.status_code == 403 and r.json()['error']['code'] == 'LIMIT_REACHED'  # re-check R2-39: a plan cap is 403 LIMIT_REACHED naming its capability key
    assert r.json()['error']['details'] == {'limit': 'terminal.layouts_max', 'allowed': 1, 'needed': 2}


def test_session_and_csrf_are_required(app):
    assert app.put(f'/api/v1/terminal/layouts/{A}', headers=ORIGIN, json={'name': 'x', 'state': {}}).status_code == 403
    assert app.delete(f'/api/v1/terminal/layouts/{A}', headers=ORIGIN).status_code == 403
    app.cookies.clear()
    assert app.get('/api/v1/terminal/layouts').status_code == 401
    assert app.get('/api/v1/terminal/layouts/bad').status_code == 401


def test_a_bad_id_is_refused_and_rows_are_the_owners_own(app):
    assert put(app, 'lay_XYZ').status_code == 422
    put(app, A)
    with app.app.state.store.connect() as c:
        c.execute("UPDATE edge_bff.terminal_layouts SET owner_key='someone-else'")
    assert app.get(f'/api/v1/terminal/layouts/{A}').status_code == 404
    assert app.get('/api/v1/terminal/layouts').json()['layouts'] == []
    assert put(app, A).json()['error']['code'] == 'REVISION_CONFLICT'                 # the id is another owner's
    assert app.delete(f'/api/v1/terminal/layouts/{A}', headers=app.h).status_code == 404


def test_a_missing_table_is_503_with_retry_after(app):
    with app.app.state.store.connect() as c:
        c.execute('ALTER TABLE edge_bff.terminal_layouts RENAME TO terminal_layouts_off')
    try:
        r = app.get('/api/v1/terminal/layouts')
        assert r.status_code == 503 and r.json()['error']['code'] == 'LAYOUTS_NOT_READY' and r.headers['retry-after'] == '30'
    finally:
        with app.app.state.store.connect() as c:
            c.execute('ALTER TABLE edge_bff.terminal_layouts_off RENAME TO terminal_layouts')


def test_an_unpaired_surrogate_or_a_deep_body_is_refused_with_422(app):
    for raw in ('{"name": "a\\ud800", "state": {}}', '{"name": "n", "state": {"ml.tf": "\\udfff"}}', '[' * 60000 + ']' * 60000):
        r = app.put(f'/api/v1/terminal/layouts/{A}', headers={**app.h, 'content-type': 'application/json'}, content=raw)
        assert r.status_code == 422 and r.json()['error']['code'] == 'INVALID_INPUT', (raw[:30], r.text)


# ---- the grid of a multi-chart layout (EXEC-TERMINAL-MULTICHART step 1.5) -------------------------------------------

def stored_grid(app):
    with app.app.state.store.connect() as c:
        return c.execute('SELECT grid FROM edge_bff.terminal_layouts WHERE layout_id=%s', (A,)).fetchone()['grid']


def test_a_grid_is_saved_read_kept_and_cleared(app):
    r = put(app, A, grid=GRID, summary='4 charts · D · 1 indicator')
    assert r.status_code == 201 and r.json()['grid'] == GRID and r.json()['state'] == STATE
    assert app.get(f'/api/v1/terminal/layouts/{A}').json()['grid'] == GRID
    assert 'grid' not in app.get('/api/v1/terminal/layouts').json()['layouts'][0]      # the list carries no settings
    # a page that knows one chart only saves chart 1 and names no grid: the other charts stay
    r = put(app, A, state={**STATE, 'ml.tf': 'W'}, revision=1)
    assert r.status_code == 200 and r.json()['grid'] == GRID and r.json()['state']['ml.tf'] == 'W'
    two = {**GRID, 'a': '2h', 'cells': {'0': {'s': 'BBRI'}, '1': GRID['cells']['1']}}
    assert put(app, A, revision=2, grid=two).json()['grid'] == two
    r = put(app, A, revision=3, grid=None)                                             # back to one chart
    assert r.status_code == 200 and r.json()['grid'] is None and stored_grid(app) is None
    assert put(app, B, name='One chart').json()['grid'] is None                        # a layout saved without one


@pytest.mark.parametrize('change', [
    [], 'x', 1, {**GRID, 'extra': 1}, {**GRID, 'active': 1}, {**GRID, 'v': 2}, {**GRID, 'v': True}, {k: v for k, v in GRID.items() if k != 'v'},
    {**GRID, 'a': '4Q'}, {**GRID, 'a': 'q4'}, {**GRID, 'a': 4}, {**GRID, 'a': '4quad'}, {**GRID, 'a': '1'},
    {**GRID, 'max': 1}, {**GRID, 'sync': []}, {**GRID, 'sync': {'symbol': 1}}, {**GRID, 'sync': {'Symbol': True}},
    {**GRID, 'sync': {chr(97 + i) * 2: True for i in range(9)}},
    {**GRID, 'cells': []}, {**GRID, 'a': '2h'},                                        # cells "2" and "3" are not charts of 2h
    {**GRID, 'cells': {'4': {'s': 'BBRI'}}}, {**GRID, 'cells': {'01': {'s': 'BBRI'}}}, {**GRID, 'cells': {'1': 'BBCA'}},
    {**GRID, 'cells': {'1': {'s': 'bbca'}}}, {**GRID, 'cells': {'1': {'s': 'TOOLONGTICKER1'}}}, {**GRID, 'cells': {'1': {'s': 5}}},
    {**GRID, 'cells': {'1': {'s': 'BBCA', 'tf': 'D'}}},
    {**GRID, 'cells': {'0': {'s': 'BBRI', 'state': {}}}},                              # chart 1's settings are the layout's state
    {**GRID, 'cells': {'1': {'state': []}}}, {**GRID, 'cells': {'1': {'state': {'other': '1'}}}},
    {**GRID, 'cells': {'1': {'state': {'ml.tf': 5}}}}, {**GRID, 'cells': {'1': {'state': {'ml.tf': 'D\x00'}}}},
    {**GRID, 'cells': {'1': {'state': {f'ml.k{i}': '1' for i in range(65)}}}},
    # UD247: the dragged shares of the columns and rows
    {**GRID, 'sizes': {}}, {**GRID, 'sizes': []}, {**GRID, 'sizes': {'x': [0.5, 0.5]}}, {**GRID, 'sizes': {'c': [1]}},
    {**GRID, 'sizes': {'c': [0.2, 0.2, 0.2, 0.2, 0.2]}}, {**GRID, 'sizes': {'c': [0.6, 0.6]}}, {**GRID, 'sizes': {'c': [0, 1]}},
    {**GRID, 'sizes': {'c': [True, 0.5]}}, {**GRID, 'sizes': {'c': ['0.5', '0.5']}}, {**GRID, 'sizes': {'c': 0.5}}])
def test_a_grid_out_of_shape_is_refused_by_field(app, change):
    r = put(app, A, grid=change)
    assert r.status_code == 422 and r.json()['error']['code'] == 'INVALID_INPUT' and r.json()['error']['field'] == 'grid', r.text
    assert app.get('/api/v1/terminal/layouts').json()['layouts'] == []


def test_a_grid_keeps_the_dragged_shares_of_its_charts(app):
    """UD247 (the user 2026-12-14: "2A"): the shares of the columns and rows the user dragged the borders to are a part of
    the grid, checked by their shape (2 to 4 shares above 0 and below 1 adding up to 1), never against an arrangement."""
    g = {**GRID, 'sizes': {'c': [0.3078, 0.6922], 'r': [0.4, 0.6]}}
    r = put(app, A, grid=g)
    assert r.status_code == 201 and r.json()['grid']['sizes'] == g['sizes'] and stored_grid(app)['sizes'] == g['sizes']
    three = {**GRID, 'sizes': {'c': [0.2, 0.3, 0.5]}}                                # the page falls back when it does not fit
    assert put(app, A, revision=1, grid=three).json()['grid']['sizes'] == {'c': [0.2, 0.3, 0.5]}


def test_a_grid_is_checked_by_its_shape_not_by_a_list_of_arrangements_or_switches(app):
    """The arrangements and the Sync switches are the page's: a new one needs no change here (only the number of charts
    and the shape are the server's)."""
    new = {'v': 1, 'a': '3zz', 'sync': {'drawings': True}, 'cells': {'2': {'s': 'TLKM'}}}
    assert put(app, A, grid=new).json()['grid'] == new
    assert put(app, B, name='Bare', grid={'v': 1, 'a': '2v', 'cells': {}}).status_code == 201


def test_the_charts_and_the_bytes_of_a_grid_are_limited(app):
    r = put(app, A, grid={**GRID, 'a': '5x', 'cells': {}})
    assert r.status_code == 422 and r.json()['error']['code'] == 'LIMIT_EXCEEDED'
    assert r.json()['error']['details'] == {'limit': 'layout_charts', 'allowed': 4, 'needed': 5}
    big = lambda n: {**GRID, 'cells': {'1': {'state': {'ml.ind.v1': 'x' * n}}}}        # noqa: E731
    for n in (L.GRID_BYTES, 70000):                                                    # the grid's bytes, one chart's bytes
        r = put(app, A, grid=big(n))
        assert r.status_code == 422 and r.json()['error']['details']['limit'] == 'layout_grid_bytes', r.text
        assert r.json()['error']['field'] == 'grid' and r.json()['error']['details']['allowed'] == L.GRID_BYTES


def test_a_whole_layout_of_the_largest_state_and_grid_fits_one_write(app):
    """GRID_BYTES is what the house's write cap leaves beside the largest state (main.py WRITE_BYTES)."""
    assert L.STATE_BYTES + L.GRID_BYTES + 4096 <= M.WRITE_BYTES
    state = {'ml.ind.v1': 'y' * (L.STATE_BYTES - L.stored_size({'ml.ind.v1': ''}))}
    grid = {'v': 1, 'a': '4q', 'cells': {str(k): {'state': {'ml.ind.v1': 'z' * 20000}} for k in (1, 2, 3)}}
    grid['cells']['3']['state']['ml.ind.v1'] = 'z' * (L.GRID_BYTES - L.stored_size(grid) + 20000)
    assert L.stored_size(state) == L.STATE_BYTES and L.stored_size(grid) == L.GRID_BYTES
    r = put(app, A, name='n' * 120, summary='s' * 120, state=state, grid=grid)
    assert r.status_code == 201, r.text[:300]
    assert stored_grid(app) == grid


def test_the_grid_column_holds_its_rules_and_a_second_run_is_refused(database):
    """Migration 20261214_003 as the database applies it: NULL or a JSON object of at most 200,704 bytes (three charts of
    the size of state and 4,096 bytes); the grants of the table as 20261106_001 left them; a second run refused."""
    row = "INSERT INTO edge_bff.terminal_layouts(layout_id,owner_key,name,state,schema_version,grid) VALUES (%s,'o',%s,'{}',1,%s)"
    with psycopg.connect(database) as conn:
        conn.execute(row, ('lay_' + '4' * 32, 'null', None))
        conn.execute(row, ('lay_' + '5' * 32, 'object', Jsonb({'cells': {'1': {'state': {'ml.ind.v1': 'g' * 200000}}}})))
        for bad in (Jsonb([]), Jsonb('text'), Jsonb({'cells': 'g' * 200700})):
            with conn.transaction():
                with pytest.raises(psycopg.errors.CheckViolation):
                    with conn.transaction():
                        conn.execute(row, ('lay_' + '6' * 32, 'bad', bad))
        acl = conn.execute("""SELECT string_agg(a.privilege_type, ',' ORDER BY a.privilege_type) FROM pg_class c
            CROSS JOIN LATERAL aclexplode(c.relacl) a WHERE c.oid = 'edge_bff.terminal_layouts'::regclass
            AND a.grantee = 'edge_bff_runtime'::regrole""").fetchone()[0]
        assert acl == 'DELETE,INSERT,SELECT,UPDATE'
        conn.rollback()
    with psycopg.connect(database, autocommit=True) as conn:
        with pytest.raises(psycopg.errors.RaiseException, match='grid exists'):
            conn.execute(GRID_MIGRATION.read_text())
        conn.execute('ROLLBACK')


def test_before_the_grid_migration_a_layout_of_one_chart_works_and_a_grid_is_503(app, database):
    """The code deployed before migration 20261214_003 is applied: reads, lists and saves of one chart work as before; only
    a save that names a grid waits (503 LAYOUTS_NOT_READY)."""
    with app.app.state.store.connect() as c:
        c.execute('ALTER TABLE edge_bff.terminal_layouts DROP COLUMN grid')
    try:
        assert put(app, A).status_code == 201
        body = app.get(f'/api/v1/terminal/layouts/{A}').json()
        assert body['state'] == STATE and body['grid'] is None
        assert put(app, A, revision=1, state={**STATE, 'ml.tf': 'W'}).status_code == 200
        assert len(app.get('/api/v1/terminal/layouts').json()['layouts']) == 1
        for grid in (GRID, None):
            r = put(app, A, revision=2, grid=grid)
            assert r.status_code == 503 and r.json()['error']['code'] == 'LAYOUTS_NOT_READY' and r.headers['retry-after'] == '30'
    finally:
        with app.app.state.store.connect() as c:
            c.execute('TRUNCATE edge_bff.terminal_layouts CASCADE')
        with psycopg.connect(database, autocommit=True) as conn:
            conn.execute(GRID_MIGRATION.read_text())


def test_a_grid_follows_the_plans_right_and_number_of_charts(settings, store):
    """EXEC-TERMINAL-MULTICHART step 1.6 (migration 20261215_055; the user 2026-12-15: "free 4, paid 4"): a grid is the
    plan's right, on the live site too. An account with terminal.multichart saves and reads a grid of at most its own
    number of charts (terminal.charts_max, never above CHARTS_MAX); one without the right is refused by the plan, is not
    returned the grid, and a grid it stored before stays stored through its saves."""
    from test_beta_live_site import live_of
    from test_phase3a_gates import override, paid_user
    from test_principal import sign_in
    live = live_of(settings)
    with TestClient(create_app(live, store, FakeOrc())) as c:
        users = {name: paid_user(store, name) for name in ('holds', 'two', 'lost')}
        with store.connect() as conn:                     # the live site signs in test accounts only until the launch
            for u in users.values():
                conn.execute("""INSERT INTO edge_bff.admin_audit(action, target_user_id, after, reason)
                    VALUES ('account.test_mark', %s, '{"test_account": true}', 'test: a test account')""", (u['user_id'],))
                conn.execute('UPDATE edge_bff.users SET test_account = true WHERE user_id = %s', (u['user_id'],))
        override(store, users['two']['user_id'], L.CHARTS_KEY, '2')
        c.h = sign_in(c, 'holds', 'holds-password')
        limits = c.get('/api/v1/auth/session').json()['access']['limits']
        assert limits[L.CHARTS_KEY] == L.CHARTS_MAX == 4
        r = put(c, A, grid=GRID)
        assert r.status_code == 201 and r.json()['grid'] == GRID and c.get(f'/api/v1/terminal/layouts/{A}').json()['grid'] == GRID
        r = put(c, B, name='Five', grid={**GRID, 'a': '5x', 'cells': {}})      # above the code's ceiling: no plan holds it
        assert r.status_code == 422 and r.json()['error']['details'] == {'limit': 'layout_charts', 'allowed': 4, 'needed': 5}
        override(store, users['holds']['user_id'], L.CHARTS_KEY, '100')       # an override cannot raise the ceiling
        assert c.get('/api/v1/auth/session').json()['access']['limits'][L.CHARTS_KEY] == 4
        assert put(c, B, name='Five', grid={**GRID, 'a': '5x', 'cells': {}}).status_code == 422

        c.cookies.clear(); c.h = sign_in(c, 'two', 'two-password')            # a plan of two charts
        assert c.get('/api/v1/auth/session').json()['access']['limits'][L.CHARTS_KEY] == 2
        r = put(c, 'lay_' + 'c' * 32, name='Four', grid=GRID)
        error = r.json()['error']
        assert r.status_code == 403 and error['code'] == 'LIMIT_REACHED' and error['field'] == 'grid', r.text
        assert error['details'] == {'limit': L.CHARTS_KEY, 'allowed': 2, 'needed': 4} and 'Charts at once (2)' in error['message'], error
        two = {'v': 1, 'a': '2v', 'cells': {'0': {'s': 'BBCA'}, '1': {'s': 'BBRI', 'state': {}}}, 'sizes': {'c': [0.3, 0.7]}}
        assert put(c, 'lay_' + 'c' * 32, name='Two', grid=two).json()['grid'] == two

        c.cookies.clear(); c.h = sign_in(c, 'lost', 'lost-password')          # layouts, but no multi-chart
        lost = 'lay_' + 'd' * 32
        assert put(c, lost, name='Mine', grid=GRID).status_code == 201         # saved while it held the right
        override(store, users['lost']['user_id'], L.MULTICHART, 'false')
        assert L.MULTICHART not in c.get('/api/v1/auth/session').json()['access']['capabilities']
        r = put(c, lost, name='Mine', revision=1, grid=GRID)
        assert r.status_code == 403 and r.json()['error']['code'] == 'CAPABILITY_REQUIRED', r.text
        assert r.json()['error']['details']['capability'] == L.MULTICHART and 'Multi-chart' in r.json()['error']['message']
        assert 'grid' not in c.get(f'/api/v1/terminal/layouts/{lost}').json()
        for body in ({}, {'grid': None}):                                      # chart 1 saved: the stored grid stays
            r = put(c, lost, name='Mine', revision=c.get(f'/api/v1/terminal/layouts/{lost}').json()['revision'],
                    state={**STATE, 'ml.tf': 'W'}, **body)
            assert r.status_code == 200 and 'grid' not in r.json(), r.text
        with store.connect() as conn:
            assert conn.execute('SELECT grid FROM edge_bff.terminal_layouts WHERE layout_id = %s', (lost,)).fetchone()['grid'] == GRID
        override(store, users['lost']['user_id'], L.MULTICHART, 'true')        # the right back: its grid is there
        assert c.get(f'/api/v1/terminal/layouts/{lost}').json()['grid'] == GRID


def test_the_multichart_migration_gives_accounts_four_charts_and_visitors_none(database):
    """Migration 20261215_055 as the test database holds it: the flag and the limit exist; every plan of accounts
    (not the visitors', not one that holds '*') holds the flag and 4 charts; a second run is refused."""
    with psycopg.connect(database) as conn:
        rows = conn.execute("""SELECT p.plan_key, p.for_guests, p.is_default,
                   EXISTS (SELECT 1 FROM edge_bff.plan_capabilities h WHERE h.plan_key = p.plan_key AND h.capability_key = '*') AS everything,
                   (SELECT value FROM edge_bff.plan_capabilities h WHERE h.plan_key = p.plan_key AND h.capability_key = 'terminal.multichart') AS flag,
                   (SELECT value FROM edge_bff.plan_capabilities h WHERE h.plan_key = p.plan_key AND h.capability_key = 'terminal.charts_max') AS charts
            FROM edge_bff.plans p""").fetchall()
        kinds = dict(conn.execute("""SELECT capability_key, kind FROM edge_bff.capabilities
            WHERE capability_key IN ('terminal.multichart', 'terminal.charts_max')""").fetchall())
    assert kinds == {'terminal.multichart': 'flag', 'terminal.charts_max': 'limit'}
    assert any(r[2] for r in rows) and any(r[1] for r in rows) and any(not r[1] and not r[2] and not r[3] for r in rows), rows
    for plan, guests, _, everything, flag, charts in rows:
        assert (flag, charts) == ((None, None) if guests or everything else (True, L.CHARTS_MAX)), (plan, flag, charts)
    with psycopg.connect(database, autocommit=True) as conn:
        with pytest.raises(psycopg.errors.RaiseException, match='ran already'):
            conn.execute((MIGRATION.parent / '20261215_055_edge_bff_terminal_multichart.sql').read_text())
        conn.execute('ROLLBACK')


# ---- migration and provisioning (the screener precedent, tests/test_screener.py) ----------------------------------

def test_the_migration_refuses_a_runtime_role_with_more_than_the_code_does(database):
    """The verify block holds edge_bff_runtime to SELECT, INSERT, UPDATE and DELETE: TRUNCATE, REFERENCES or TRIGGER given
    through the schema's default privileges fails the migration, which then leaves no table."""
    with psycopg.connect(database, autocommit=True) as conn:
        conn.execute(DROP)
        try:
            for extra in ('TRUNCATE', 'REFERENCES', 'TRIGGER'):
                conn.execute(f'ALTER DEFAULT PRIVILEGES IN SCHEMA edge_bff GRANT {extra} ON TABLES TO edge_bff_runtime')
                with pytest.raises(psycopg.errors.RaiseException, match='more than edge_bff.terminal_layouts needs'):
                    conn.execute(MIGRATION.read_text())
                conn.execute('ROLLBACK')
                assert conn.execute("SELECT to_regclass('edge_bff.terminal_layouts')").fetchone()[0] is None, extra
                conn.execute(f'ALTER DEFAULT PRIVILEGES IN SCHEMA edge_bff REVOKE {extra} ON TABLES FROM edge_bff_runtime')
        finally:
            conn.execute('ROLLBACK')
            for extra in ('TRUNCATE', 'REFERENCES', 'TRIGGER'):
                conn.execute(f'ALTER DEFAULT PRIVILEGES IN SCHEMA edge_bff REVOKE {extra} ON TABLES FROM edge_bff_runtime')
            conn.execute(DROP)
            conn.execute(MIGRATION.read_text())
            conn.execute(GRID_MIGRATION.read_text())
            conn.execute(DRAW_MIGRATION.read_text())


def test_the_migration_refuses_public_with_any_privilege(database):
    """Without its REVOKE and with PUBLIC given one privilege at a time through default privileges, every privilege is
    refused (by the runtime check where the runtime role would then hold more than its grants)."""
    revoke = 'REVOKE ALL ON edge_bff.terminal_layouts FROM PUBLIC;\n'
    assert MIGRATION.read_text().count(revoke) == 1
    unguarded = MIGRATION.read_text().replace(revoke, '')
    privileges = ('SELECT', 'INSERT', 'UPDATE', 'DELETE', 'TRUNCATE', 'REFERENCES', 'TRIGGER')
    with psycopg.connect(database, autocommit=True) as conn:
        conn.execute(DROP)
        try:
            for privilege in privileges:
                conn.execute(f'ALTER DEFAULT PRIVILEGES IN SCHEMA edge_bff GRANT {privilege} ON TABLES TO PUBLIC')
                message = 'PUBLIC can use edge_bff.terminal_layouts' if privilege in ('SELECT', 'INSERT', 'UPDATE', 'DELETE') \
                    else 'more than edge_bff.terminal_layouts needs'
                with pytest.raises(psycopg.errors.RaiseException, match=message):
                    conn.execute(unguarded)
                conn.execute('ROLLBACK')
                assert conn.execute("SELECT to_regclass('edge_bff.terminal_layouts')").fetchone()[0] is None, privilege
                conn.execute(f'ALTER DEFAULT PRIVILEGES IN SCHEMA edge_bff REVOKE {privilege} ON TABLES FROM PUBLIC')
        finally:
            conn.execute('ROLLBACK')
            for privilege in privileges:
                conn.execute(f'ALTER DEFAULT PRIVILEGES IN SCHEMA edge_bff REVOKE {privilege} ON TABLES FROM PUBLIC')
            conn.execute(DROP)
            conn.execute(MIGRATION.read_text())
            conn.execute(GRID_MIGRATION.read_text())
            conn.execute(DRAW_MIGRATION.read_text())


def test_the_table_holds_its_rules(database):
    """The migration's checks as the database applies them: ids, trimmed names of 1-120 characters, a JSON object of at
    most 65,536 bytes, a summary of at most 120 characters, a positive revision and schema version, one name per owner;
    a second run of the file is refused."""
    good = {'layout_id': 'lay_' + '1' * 32, 'owner_key': 'o', 'name': 'n', 'state': '{}', 'summary': '', 'schema_version': 1, 'revision': 1}
    def insert(conn, **change):
        row = {**good, **change}
        conn.execute(f"INSERT INTO edge_bff.terminal_layouts({','.join(row)}) VALUES ({','.join(['%s'] * len(row))})", list(row.values()))
    with psycopg.connect(database) as conn:
        insert(conn)
        for change in ({'layout_id': 'lay_1'}, {'name': ''}, {'name': ' n'}, {'name': 'x' * 121}, {'state': '[]'},
                       {'state': '{"ml.ind.v1": "' + 'y' * 65530 + '"}'}, {'summary': 's' * 121}, {'schema_version': 0},
                       {'revision': 0}):
            with pytest.raises(psycopg.errors.CheckViolation):
                insert(conn, **{'layout_id': 'lay_' + '2' * 32, 'name': 'm', **change})
            conn.rollback()
            insert(conn)
        with pytest.raises(psycopg.errors.UniqueViolation):
            insert(conn, layout_id='lay_' + '3' * 32)
        conn.rollback()
    with psycopg.connect(database, autocommit=True) as conn:
        with pytest.raises(psycopg.errors.RaiseException, match='terminal_layouts exists'):
            conn.execute(MIGRATION.read_text())
        conn.execute('ROLLBACK')


def test_provisioned_login_reaches_the_layouts_table_with_its_grants(database, monkeypatch):
    """scripts/provision_edge_bff_login.py: the login lists, creates, replaces, marks and deletes layouts, and nothing
    more; an extra grant, or PUBLIC holding any privilege on an EDGE table, is refused."""
    helper = Path(__file__).resolve().parents[3] / 'scripts/provision_edge_bff_login.py'
    spec = importlib.util.spec_from_file_location('edge_provision_layouts', helper)
    module = importlib.util.module_from_spec(spec)
    spec.loader.exec_module(module)
    monkeypatch.setenv('DATABASE_URL', database)
    monkeypatch.setenv('EDGE_DB_PASSWORD', secrets.token_hex(24))
    p = urlsplit(database)
    restricted = urlunsplit((p.scheme, 'edge_bff_login:' + os.environ['EDGE_DB_PASSWORD'] + '@' + p.netloc.split('@')[-1],
                             p.path, p.query, p.fragment))
    try:
        module.main()
        with psycopg.connect(restricted) as conn:
            conn.execute("INSERT INTO edge_bff.terminal_layouts(layout_id,owner_key,name,state,schema_version) VALUES (%s,'o','n','{}',1)", (A,))
            conn.execute('UPDATE edge_bff.terminal_layouts SET revision=2, favorite=true')
            conn.execute('DELETE FROM edge_bff.terminal_layouts')
            conn.rollback()
            for sql in ('TRUNCATE edge_bff.terminal_layouts', 'SELECT * FROM public.market_private'):
                with pytest.raises(psycopg.errors.InsufficientPrivilege):
                    conn.execute(sql)
                conn.rollback()
        for extra in ('TRUNCATE', 'REFERENCES', 'TRIGGER'):
            with psycopg.connect(database, autocommit=True) as conn:
                conn.execute(f'GRANT {extra} ON edge_bff.terminal_layouts TO edge_bff_runtime')
            with pytest.raises(RuntimeError, match='Unexpected EDGE grants'):
                module.main()
            with psycopg.connect(database, autocommit=True) as conn:
                conn.execute(f'REVOKE {extra} ON edge_bff.terminal_layouts FROM edge_bff_runtime')
        with psycopg.connect(database, autocommit=True) as conn:
            conn.execute('GRANT SELECT ON edge_bff.terminal_layouts TO PUBLIC')
        with pytest.raises(RuntimeError, match='PUBLIC can use an EDGE table'):
            module.main()
        with psycopg.connect(database, autocommit=True) as conn:
            conn.execute('REVOKE ALL ON edge_bff.terminal_layouts FROM PUBLIC')
        module.main()
    finally:
        with psycopg.connect(database, autocommit=True) as conn:
            conn.execute('REVOKE ALL ON edge_bff.terminal_layouts FROM PUBLIC')
            conn.execute('DROP OWNED BY edge_bff_login')
            conn.execute('DROP ROLE edge_bff_login')
