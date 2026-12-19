"""EXEC-REFINE-17DEC RF36 (ERRORS M990; the user 2026-12-19, register UD500: "A Gambar per layout"): the Terminal's drawings
per layout, migration 20261219_020 (edge_bff.terminal_layout_drawings, terminal_layouts.drawings_inherit), app/drawing_sets.py,
the drawings routes' `layout`, the layouts' copy (drawings_from) and delete, and the alerts that read a layout's drawing.

The live site runs older code on the same database until `live` moves: its statements (an old-style read, replace and
delete of terminal_drawings, a layout inserted without the new column, a layout deleted) are run here as edge_bff_runtime
against the migrated tables."""
import importlib.util
from pathlib import Path
import secrets

import psycopg
import pytest
from fastapi.testclient import TestClient
from psycopg.types.json import Jsonb

from app import alerts as A
from app import drawing_sets as S
from app import drawings as D
from app.main import create_app
from conftest import FakeOrc
from test_principal import on, workers  # noqa: F401 - the fixtures of a signed-in account

ORIGIN = {'Origin': 'http://testserver'}
ROOT = Path(__file__).resolve().parents[3]
MIGRATION = ROOT / 'database/migrations/20261219_020_edge_bff_terminal_layout_drawings.sql'
L1, L2, L3 = 'lay_' + '1' * 32, 'lay_' + '2' * 32, 'lay_' + '3' * 32
OLD = 'lay_' + 'e' * 32                       # a layout saved before RF36 (or by the live site's older code): it inherits
PANE = 'pane_' + 'a' * 16
STATE = {'ml.tf': 'D'}
NOTIFY = {'toast': True, 'browser': True, 'email': False, 'sound': None}


def line(i, price=58.6):
    return {'id': i, 'kind': 'trend-line', 'type': 'trend-line',
            'points': [{'time': '2026-10-01', 'price': price}, {'time': '2026-11-03', 'price': price + 2}]}


@pytest.fixture
def app(settings, store, monkeypatch):
    # the alert worker answers in place: its normalized conditions drop what it does not know (a reference's layout_id),
    # as the real worker does (apps/alert-worker/src/conditions.ts DrawingRef)
    monkeypatch.setattr(A.WorkerClient, 'ready', property(lambda self: True))
    monkeypatch.setattr(A, 'page_open', lambda owner, now=None: True)

    def validate(self, a):
        out = [{**c, 'drawing': {k: v for k, v in c['drawing'].items() if k in ('set_id', 'drawing_id', 'level')}}
               if c.get('kind') == 'drawing' else c for c in a['conditions']]
        for c in a['conditions']:
            if c.get('kind') == 'drawing' and not isinstance(c.get('geometry'), dict):
                raise A.failure('INVALID_CONDITION', 422, 'conditions[0].drawing', 'the drawing is not saved on this ticker any more')
        return {'ok': True, 'reads_flow': False, 'reads_bars': True, 'line_gap': False,
                'conditions': [{k: v for k, v in c.items() if k != 'geometry'} for c in out]}
    monkeypatch.setattr(A.WorkerClient, 'validate', validate)
    with TestClient(create_app(settings, store, FakeOrc())) as c:
        r = c.post('/api/v1/auth/sign-in', headers=ORIGIN, json={'login': 'owner', 'password': 'local-test-password'})
        assert r.status_code == 200, r.text
        c.h = {**ORIGIN, 'X-CSRF-Token': r.json()['csrf_token']}
        with store.connect() as conn:
            conn.execute('DELETE FROM edge_bff.alerts')
        yield c


def owner_of(app):
    """the signed-in owner's key, as the store keeps it (from the first layout it saved)"""
    with app.app.state.store.connect() as c:
        return c.execute('SELECT owner_key FROM edge_bff.terminal_layouts LIMIT 1').fetchone()['owner_key']


def new_layout(app, lid, name=None, **body):
    r = app.put(f'/api/v1/terminal/layouts/{lid}', headers=app.h, json={'name': name or lid[-6:], 'state': STATE, **body})
    assert r.status_code == 201, r.text
    return r.json()


def old_layout(app, lid=OLD, name='Old'):
    """a layout as the live site's older code inserts it: no drawings_inherit named (its default: it inherits)"""
    new_layout(app, L3, 'probe')                        # the owner's key, through the API
    o = owner_of(app)
    with app.app.state.store.connect() as c:
        c.execute("DELETE FROM edge_bff.terminal_layouts WHERE layout_id=%s", (L3,))
        c.execute('''INSERT INTO edge_bff.terminal_layouts(layout_id,owner_key,name,state,summary,schema_version)
            VALUES (%s,%s,%s,%s,'',1)''', (lid, o, name, Jsonb(STATE)))
    return o


def put(app, ticker='BBRI', set_id='chart', layout=None, **body):
    return app.put(f'/api/v1/terminal/drawings/{ticker}/{set_id}', headers=app.h, params={'layout': layout} if layout else None,
                   json={'drawings': [line('d1')], **body})


def sets(app, ticker='BBRI', layout=None):
    r = app.get('/api/v1/terminal/drawings', params={'ticker': ticker, **({'layout': layout} if layout else {})})
    assert r.status_code == 200, r.text
    return {s['set_id']: s for s in r.json()['sets']}


def ids(s):
    return [d['id'] for d in s['drawings']]


# ---- the routes ------------------------------------------------------------------------------------------------------

def test_each_layout_keeps_its_own_drawings_and_the_per_ticker_set_stays(app):
    new_layout(app, L1); new_layout(app, L2)
    assert put(app).status_code == 201                                       # no layout open: the per-ticker set
    r = put(app, layout=L1, drawings=[line('a')])
    assert r.status_code == 201 and r.json()['layout_id'] == L1 and r.json()['inherited'] is False and r.json()['revision'] == 1
    assert ids(sets(app, layout=L1)['chart']) == ['a']
    assert sets(app, layout=L2) == {}                                        # a new layout starts empty (UD500 A)
    assert ids(sets(app)['chart']) == ['d1'] and sets(app)['chart']['layout_id'] is None
    r = put(app, layout=L1, drawings=[line('a'), line('b')], revision=1)
    assert r.status_code == 200 and r.json()['revision'] == 2
    assert put(app, layout=L1, drawings=[], revision=1).status_code == 409    # a stale revision
    assert put(app, layout=L1).json()['error']['details'] == {'revision': 2}  # a create over an own set
    assert put(app, set_id='flow', layout=L1, revision=3).status_code == 404  # a replace of no set
    # deleting a layout's set (a pane removed) leaves the others
    assert put(app, set_id=PANE, layout=L1).status_code == 201
    assert app.delete(f'/api/v1/terminal/drawings/BBRI/{PANE}', headers=app.h, params={'layout': L1}).status_code == 204
    assert set(sets(app, layout=L1)) == {'chart'}
    assert app.delete(f'/api/v1/terminal/drawings/BBRI/{PANE}', headers=app.h, params={'layout': L1}).status_code == 404


def test_a_layout_saved_before_inherits_the_per_ticker_sets_until_its_first_save(app):
    assert put(app, drawings=[line('d1'), line('d2')]).status_code == 201
    assert put(app, set_id='flow', drawings=[line('f1')]).status_code == 201
    old_layout(app)
    shown = sets(app, layout=OLD)
    assert shown['chart']['inherited'] is True and ids(shown['chart']) == ['d1', 'd2'] and shown['chart']['revision'] == 1
    assert shown['flow']['inherited'] is True
    # its first save of a set it inherits: read with the inherited revision, written as its own row after it
    assert put(app, layout=OLD, drawings=[line('d1')]).status_code == 409    # without the revision: the set it shows exists
    r = put(app, layout=OLD, drawings=[line('d1')], revision=1)
    assert r.status_code == 200 and r.json()['inherited'] is False and r.json()['revision'] == 2
    shown = sets(app, layout=OLD)
    assert ids(shown['chart']) == ['d1'] and shown['chart']['inherited'] is False and shown['flow']['inherited'] is True
    assert ids(sets(app)['chart']) == ['d1', 'd2']                           # the per-ticker set is unchanged
    # a tab that read the inherited set never matches the layout's own revision by chance
    assert put(app, layout=OLD, drawings=[], revision=1).status_code == 409
    assert put(app, layout=OLD, drawings=[], revision=2).status_code == 200
    # later per-ticker changes reach only the sets the layout still inherits
    assert put(app, set_id='flow', drawings=[line('f2')], revision=1).status_code == 200
    assert put(app, drawings=[line('d9')], revision=1).status_code == 200
    shown = sets(app, layout=OLD)
    assert ids(shown['flow']) == ['f2'] and ids(shown['chart']) == []


def test_an_inheriting_layout_removes_a_set_without_the_per_ticker_one_coming_back(app):
    assert put(app, set_id=PANE, drawings=[line('p1')]).status_code == 201
    old_layout(app)
    assert app.delete(f'/api/v1/terminal/drawings/BBRI/{PANE}', headers=app.h, params={'layout': OLD}).status_code == 204
    shown = sets(app, layout=OLD)
    assert shown[PANE]['drawings'] == [] and shown[PANE]['inherited'] is False          # an empty set of its own
    assert ids(sets(app)[PANE]) == ['p1']
    # and its own set removed again keeps the empty one while the per-ticker set exists
    assert app.delete(f'/api/v1/terminal/drawings/BBRI/{PANE}', headers=app.h, params={'layout': OLD}).status_code == 204
    assert sets(app, layout=OLD)[PANE]['drawings'] == []


def test_save_as_copies_the_drawings_the_page_shows(app):
    assert put(app, drawings=[line('t1')]).status_code == 201
    assert put(app, ticker='TLKM', drawings=[line('t2')]).status_code == 201
    old_layout(app)
    assert put(app, ticker='TLKM', layout=OLD, drawings=[], revision=1).status_code == 200   # the old layout hid TLKM's
    assert put(app, set_id='flow', layout=OLD, drawings=[line('o1')]).status_code == 201
    # Make a copy of the old layout: its own sets and the ones it inherits, the hidden (empty) one left out
    new_layout(app, L1, 'Copy', drawings_from=OLD)
    assert {k: (ids(v), v['inherited']) for k, v in sets(app, layout=L1).items()} == {'chart': (['t1'], False), 'flow': (['o1'], False)}
    assert sets(app, ticker='TLKM', layout=L1) == {}
    # Save layout with no layout open: the per-ticker sets
    new_layout(app, L2, 'From none', drawings_from='no_layout')
    assert ids(sets(app, layout=L2)['chart']) == ['t1'] and ids(sets(app, ticker='TLKM', layout=L2)['chart']) == ['t2']
    # the copies are the new layouts' own: a change in one stays there
    assert put(app, layout=L1, drawings=[line('changed')], revision=1).status_code == 200
    assert ids(sets(app, layout=OLD)['chart']) == ['t1'] and ids(sets(app, layout=L2)['chart']) == ['t1']
    # Create new layout: empty, whatever exists
    new_layout(app, L3, 'Empty')
    assert sets(app, layout=L3) == {} and sets(app, ticker='TLKM', layout=L3) == {}


@pytest.mark.parametrize('body, status, field', [
    ({'drawings_from': 'lay_' + '9' * 32}, 404, 'drawings_from'), ({'drawings_from': 'layout'}, 422, 'drawings_from'),
    ({'drawings_from': 5}, 422, 'drawings_from')])
def test_a_copy_from_nowhere_is_refused_and_makes_nothing(app, body, status, field):
    r = app.put(f'/api/v1/terminal/layouts/{L1}', headers=app.h, json={'name': 'n', 'state': {}, **body})
    assert r.status_code == status and r.json()['error']['field'] == field, r.text
    assert app.get(f'/api/v1/terminal/layouts/{L1}').status_code == 404


def test_drawings_from_is_for_a_new_layout_only(app):
    new_layout(app, L1)
    r = app.put(f'/api/v1/terminal/layouts/{L1}', headers=app.h, json={'name': 'n', 'state': {}, 'revision': 1, 'drawings_from': 'no_layout'})
    assert r.status_code == 422 and r.json()['error']['field'] == 'drawings_from'


def test_renaming_keeps_the_drawings_and_deleting_the_layout_deletes_them(app):
    new_layout(app, L1, 'Mine')
    assert put(app, layout=L1).status_code == 201
    assert app.put(f'/api/v1/terminal/layouts/{L1}', headers=app.h, json={'name': 'Renamed', 'state': STATE, 'revision': 1}).status_code == 200
    assert ids(sets(app, layout=L1)['chart']) == ['d1']
    assert app.delete(f'/api/v1/terminal/layouts/{L1}', headers=app.h).status_code == 204
    with app.app.state.store.connect() as c:
        assert c.execute('SELECT count(*) AS n FROM edge_bff.terminal_layout_drawings').fetchone()['n'] == 0
    r = app.get('/api/v1/terminal/drawings', params={'ticker': 'BBRI', 'layout': L1})
    assert r.status_code == 404 and r.json()['error']['field'] == 'layout'
    assert put(app, layout=L1).json()['error']['field'] == 'layout'


@pytest.mark.parametrize('layout', ['lay_1', 'LAY_' + '1' * 32, 'lay_' + 'g' * 32])
def test_a_bad_layout_is_refused_by_field(app, layout):
    r = app.get('/api/v1/terminal/drawings', params={'ticker': 'BBRI', 'layout': layout})
    assert r.status_code == 422 and r.json()['error']['field'] == 'layout'


def test_another_owners_layout_is_not_found(app):
    new_layout(app, L1)
    with app.app.state.store.connect() as c:
        c.execute("UPDATE edge_bff.terminal_layouts SET owner_key='someone-else'")
    for r in (app.get('/api/v1/terminal/drawings', params={'ticker': 'BBRI', 'layout': L1}), put(app, layout=L1),
              app.delete('/api/v1/terminal/drawings/BBRI/chart', headers=app.h, params={'layout': L1})):
        assert r.status_code == 404 and r.json()['error']['field'] == 'layout', r.text
    r = app.put(f'/api/v1/terminal/layouts/{L2}', headers=app.h, json={'name': 'n', 'state': {}, 'drawings_from': L1})
    assert r.status_code == 404 and r.json()['error']['field'] == 'drawings_from'


def test_the_plan_counts_places_once_whatever_the_layouts_and_the_code_bounds_the_sets(app, monkeypatch):
    new_layout(app, L1); new_layout(app, L2)
    monkeypatch.setattr(D, 'SET_LIMIT', 1)
    assert put(app).status_code == 201                                       # place BBRI/chart
    assert put(app, layout=L1).status_code == 201                            # the same place in a layout: no new place
    assert put(app, layout=L2).status_code == 201
    r = put(app, set_id='flow', layout=L1)                                   # a new place: the plan's number
    assert r.status_code == 403 and r.json()['error']['details'] == {'limit': 'terminal.drawings_max', 'allowed': 1, 'needed': 2}
    monkeypatch.setattr(D, 'SET_LIMIT', 5000)
    monkeypatch.setattr(S, 'ROWS_HARD', 3)
    r = put(app, ticker='TLKM')
    assert r.status_code == 422 and r.json()['error']['details'] == {'limit': 'stored_sets', 'allowed': 3, 'needed': 4}
    r = app.put(f'/api/v1/terminal/layouts/{L3}', headers=app.h, json={'name': 'c', 'state': {}, 'drawings_from': L1})
    assert r.status_code == 422 and r.json()['error']['details']['limit'] == 'stored_sets'
    assert app.get(f'/api/v1/terminal/layouts/{L3}').status_code == 404      # refused whole: no layout either


def test_a_layout_needs_the_layouts_right(on, store):
    from test_phase3a_gates import override, paid_user
    from test_principal import sign_in
    with TestClient(create_app(on, store, FakeOrc())) as c:
        u = paid_user(store, 'drawer')
        h = sign_in(c, 'drawer', 'drawer-password')
        assert c.put(f'/api/v1/terminal/layouts/{L1}', headers=h, json={'name': 'n', 'state': {}}).status_code == 201
        assert c.put('/api/v1/terminal/drawings/BBRI/chart', headers=h, params={'layout': L1}, json={'drawings': []}).status_code == 201
        override(store, u['user_id'], 'terminal.layouts', 'false')
        r = c.get('/api/v1/terminal/drawings', params={'ticker': 'BBRI', 'layout': L1})
        assert r.status_code == 403 and r.json()['error']['code'] == 'CAPABILITY_REQUIRED', r.text
        assert c.get('/api/v1/terminal/drawings', params={'ticker': 'BBRI'}).status_code == 200   # the per-ticker sets stay


# ---- the alerts ------------------------------------------------------------------------------------------------------

def alert_on(app, drawing_id='d1', layout=None, set_id='chart'):
    ref = {'set_id': set_id, 'drawing_id': drawing_id, **({'layout_id': layout} if layout else {})}
    r = app.post('/api/v1/alerts', headers=app.h, json={'name': 'Close Crossing trend line', 'message': '', 'ticker': 'BBRI',
                 'timeframe': '1D', 'trigger': 'bar', 'expires_at': None, 'notify': NOTIFY,
                 'conditions': [{'kind': 'drawing', 'subject': {'kind': 'price', 'field': 'close'}, 'op': 'crosses', 'drawing': ref}]})
    assert r.status_code == 201, r.text
    return r.json()


def alert_ids(app):
    return {a['alert_id'] for a in app.get('/api/v1/alerts').json()['alerts']}


def test_an_alert_keeps_the_layout_its_drawing_is_in_and_reads_that_drawing(app, store):
    new_layout(app, L1); new_layout(app, L2)
    assert put(app, layout=L1, drawings=[line('d1', 100)]).status_code == 201
    assert put(app, layout=L2, drawings=[line('d1', 200)]).status_code == 201       # the same id, another layout (a copy)
    assert put(app, drawings=[line('d1', 300)]).status_code == 201
    a1, a2, legacy = alert_on(app, layout=L1), alert_on(app, layout=L2), alert_on(app)
    assert a1['conditions'][0]['drawing']['layout_id'] == L1                  # kept though the worker dropped it
    assert 'layout_id' not in legacy['conditions'][0]['drawing']
    feed = {x['alert_id']: x['conditions'][0]['geometry']['points'][0]['price'] for x in A.AlertStore(store, 'beta').feed()}
    assert feed == {a1['alert_id']: 100, a2['alert_id']: 200, legacy['alert_id']: 300}
    kinds = {x['alert_id']: x['drawing_kinds'] for x in app.get('/api/v1/alerts').json()['alerts']}
    assert kinds[a1['alert_id']] == {'chart/d1': 'trend-line'}
    # a save of L1 without d1 deletes L1's alert only; the per-ticker save without d1 deletes the legacy one only
    assert put(app, layout=L1, drawings=[], revision=1).status_code == 200
    assert alert_ids(app) == {a2['alert_id'], legacy['alert_id']}
    assert put(app, drawings=[], revision=1).status_code == 200
    assert alert_ids(app) == {a2['alert_id']}
    # an alert on a drawing another layout holds is refused where it is not saved
    r = app.post('/api/v1/alerts', headers=app.h, json={**{k: v for k, v in a2.items() if k in ('name', 'message', 'ticker', 'timeframe', 'trigger', 'expires_at', 'notify')},
                 'conditions': [{**a2['conditions'][0], 'drawing': {'set_id': 'chart', 'drawing_id': 'd1', 'layout_id': L1}}]})
    assert r.status_code == 422 and r.json()['error']['field'] == 'conditions[0].drawing'


def geometry_of(store, alert_id):
    """the drawing the worker reads for an alert now (the feed, drawing_sets.resolve)"""
    return next(x['conditions'][0]['geometry'] for x in A.AlertStore(store, 'beta').feed() if x['alert_id'] == alert_id)


def test_a_layouts_first_save_leaves_the_alerts_made_before_on_the_per_ticker_set(app, store):
    """UD502 B (the user 2026-12-19: "B: alert tetap pada gambar lama yang tidak terikat layout, dan tandanya hilang dari
    layout yang sudah mengubah gambar itu."): a layout's first save of a set it inherits moves no alert and deletes none."""
    assert put(app, drawings=[line('d1', 100), line('d2', 200)]).status_code == 201
    o = old_layout(app)
    first, second = alert_on(app, 'd1'), alert_on(app, 'd2')
    with store.connect() as c:                                               # the live site's alert on the same set
        c.execute("""INSERT INTO edge_bff.alerts(alert_id, owner_key, site, name, ticker, timeframe, conditions, trigger, notify)
            VALUES ('a_' || repeat('7', 20), %s, 'live', 'live', 'BBRI', '1D', %s, 'bar', %s)""",
                  (o, Jsonb(first['conditions']), Jsonb(NOTIFY)))
    # the old layout moves d1 at its first save: the set becomes its own, every alert stays as it was
    assert put(app, layout=OLD, drawings=[line('d1', 150), line('d2', 200)], revision=1).status_code == 200
    got = {a['alert_id']: a for a in app.get('/api/v1/alerts').json()['alerts']}
    assert set(got) == {first['alert_id'], second['alert_id']}
    for a in (first, second):
        assert 'layout_id' not in got[a['alert_id']]['conditions'][0]['drawing'] and got[a['alert_id']]['revision'] == a['revision']
    with store.connect() as c:
        live = c.execute("SELECT conditions FROM edge_bff.alerts WHERE site='live'").fetchone()['conditions']
    assert live == first['conditions']
    # they keep reading the per-ticker line, not the layout's moved one
    assert geometry_of(store, first['alert_id'])['points'][0]['price'] == 100
    # a save with no layout open still deletes their orphans, as before
    assert put(app, drawings=[line('d2', 200)], revision=1).status_code == 200
    assert alert_ids(app) == {second['alert_id']}


def test_a_layouts_save_removing_a_drawing_an_older_alert_reads_keeps_the_alert(app, store):
    """UD502 B: the layout removes the drawing (its first save, then a later one): the alert made before RF36 stays and still
    reads the per-ticker line."""
    assert put(app, drawings=[line('d1', 100), line('d2', 200)]).status_code == 201
    old_layout(app)
    legacy = alert_on(app, 'd1')
    assert put(app, layout=OLD, drawings=[line('d2', 200)], revision=1).status_code == 200          # the first save, d1 gone
    assert legacy['alert_id'] in alert_ids(app) and geometry_of(store, legacy['alert_id'])['points'][0]['price'] == 100
    assert put(app, layout=OLD, drawings=[], revision=2).status_code == 200                         # a later save, everything gone
    assert app.delete('/api/v1/terminal/drawings/BBRI/chart', headers=app.h, params={'layout': OLD}).status_code == 204
    got = next(a for a in app.get('/api/v1/alerts').json()['alerts'] if a['alert_id'] == legacy['alert_id'])
    assert got['conditions'] == legacy['conditions'] and got['revision'] == legacy['revision']
    assert got['drawing_kinds'] == {'chart/d1': 'trend-line'}                                       # the per-ticker line
    assert geometry_of(store, legacy['alert_id'])['points'][0]['price'] == 100
    # a pane the inheriting layout removes (a kept empty set): the alert on the per-ticker pane stays too
    assert put(app, set_id=PANE, drawings=[line('p1')]).status_code == 201
    on_pane = alert_on(app, 'p1', set_id=PANE)
    assert app.delete(f'/api/v1/terminal/drawings/BBRI/{PANE}', headers=app.h, params={'layout': OLD}).status_code == 204
    assert on_pane['alert_id'] in alert_ids(app)


def test_an_alert_on_a_drawing_an_old_layout_inherits_makes_the_set_the_layouts_and_leaves_the_older_alerts(app, store):
    assert put(app, drawings=[line('d1')]).status_code == 201
    old_layout(app)
    legacy = alert_on(app)
    a = alert_on(app, layout=OLD)
    shown = sets(app, layout=OLD)['chart']
    assert shown['inherited'] is False and shown['revision'] == 2 and ids(shown) == ['d1']           # the layout's own copy
    got = {x['alert_id']: x for x in app.get('/api/v1/alerts').json()['alerts']}
    assert 'layout_id' not in got[legacy['alert_id']]['conditions'][0]['drawing']                     # UD502 B: not moved
    assert got[a['alert_id']]['conditions'][0]['drawing']['layout_id'] == OLD
    # the page with no layout open removing d1 deletes the older alert only (the layout's follows the layout's own set)
    assert put(app, drawings=[], revision=1).status_code == 200
    assert alert_ids(app) == {a['alert_id']}


def test_deleting_a_layout_whose_drawing_an_alert_reads_asks_first(app, store):
    new_layout(app, L1); new_layout(app, L2)
    assert put(app, layout=L1).status_code == 201 and put(app, layout=L2).status_code == 201
    a, b = alert_on(app, layout=L1), alert_on(app, layout=L2)
    app.patch(f'/api/v1/alerts/{a["alert_id"]}', headers=app.h, json={'status': 'paused'})     # a paused one counts too
    r = app.delete(f'/api/v1/terminal/layouts/{L1}', headers=app.h)
    assert r.status_code == 409 and r.json()['error']['code'] == 'LAYOUT_ALERTS' and r.json()['error']['details'] == {'alerts': 1}
    assert 'used in 1 alert' in r.json()['error']['message']
    assert app.get(f'/api/v1/terminal/layouts/{L1}').status_code == 200 and alert_ids(app) == {a['alert_id'], b['alert_id']}
    assert app.delete(f'/api/v1/terminal/layouts/{L1}', headers=app.h, params={'alerts': 'maybe'}).status_code == 422
    assert app.delete(f'/api/v1/terminal/layouts/{L1}', headers=app.h, params={'alerts': 'delete'}).status_code == 204
    assert alert_ids(app) == {b['alert_id']} and app.get(f'/api/v1/terminal/layouts/{L1}').status_code == 404
    with store.connect() as c:
        assert c.execute('SELECT count(*) AS n FROM edge_bff.terminal_layout_drawings WHERE layout_id=%s', (L1,)).fetchone()['n'] == 0


def test_an_alert_on_a_layout_the_older_code_deleted_reads_a_drawing_gone(app, store):
    new_layout(app, L1)
    assert put(app, layout=L1).status_code == 201
    a = alert_on(app, layout=L1)
    st = A.AlertStore(store, 'beta')
    before = st.feed_version()
    with store.connect() as c:                                               # the live site's older code: a plain delete
        c.execute('SET LOCAL ROLE edge_bff_runtime')
        c.execute('DELETE FROM edge_bff.terminal_layouts WHERE owner_key=%s AND layout_id=%s', (owner_of_alert(store, a), L1))
    assert st.feed_version() != before                                       # the feed is handed again
    assert [x['conditions'][0]['geometry'] for x in st.feed()] == [None]     # the worker reads it as gone
    assert next(x for x in app.get('/api/v1/alerts').json()['alerts'] if x['alert_id'] == a['alert_id'])['drawing_kinds'] == {}


def owner_of_alert(store, a):
    with store.connect() as c:
        return c.execute('SELECT owner_key FROM edge_bff.alerts WHERE alert_id=%s', (a['alert_id'],)).fetchone()['owner_key']


def test_the_worker_dropping_layout_id_keeps_the_reference_edge_bffs():
    given = [{'kind': 'drawing', 'subject': {'kind': 'price', 'field': 'close'}, 'op': 'crosses',
              'drawing': {'set_id': 'chart', 'drawing_id': 'd1', 'layout_id': L1}},
             {'kind': 'drawing', 'subject': {'kind': 'price', 'field': 'close'}, 'op': 'gt', 'drawing': {'set_id': 'flow', 'drawing_id': 'f'}}]
    got = {'conditions': [{**c, 'drawing': {k: v for k, v in c['drawing'].items() if k != 'layout_id'}, 'geometry': {}} for c in given]}
    out = A.normalized_by_worker(got, given)
    assert out[0]['drawing'] == {'set_id': 'chart', 'drawing_id': 'd1', 'layout_id': L1} and 'geometry' not in out[0]
    assert out[1]['drawing'] == {'set_id': 'flow', 'drawing_id': 'f'}
    with pytest.raises(Exception):
        A.checked_condition({**given[0], 'drawing': {**given[0]['drawing'], 'layout_id': 'lay_x'}}, 'conditions[0]')


def test_the_admin_counts_a_layouts_drawings_as_the_owners_data(app, store):
    from app import admin
    assert ('terminal_layout_drawings', 'edge_bff.terminal_layout_drawings', 'owner_key') in admin.USAGE
    with store.connect() as c:
        assert [u[0] for u in admin.usage_tables(c)] == [u[0] for u in admin.USAGE]


# ---- before the migration --------------------------------------------------------------------------------------------

UNDO = '''DROP TABLE edge_bff.terminal_layout_drawings; ALTER TABLE edge_bff.terminal_layouts DROP CONSTRAINT terminal_layouts_layout_owner;
ALTER TABLE edge_bff.terminal_layouts DROP COLUMN drawings_inherit'''


def test_before_the_migration_the_per_ticker_sets_and_layouts_work_and_a_layout_waits(app, database):
    with psycopg.connect(database, autocommit=True) as conn:
        conn.execute(UNDO)
    try:
        assert put(app).status_code == 201 and ids(sets(app)['chart']) == ['d1']
        a = alert_on(app)
        assert put(app, drawings=[], revision=1).status_code == 200 and a['alert_id'] not in alert_ids(app)
        assert new_layout(app, L1, drawings_from='no_layout')['layout_id'] == L1          # made as before, nothing copied
        r = put(app, layout=L1)
        assert r.status_code == 503 and r.json()['error']['code'] == 'DRAWINGS_NOT_READY' and r.headers['retry-after'] == '30'
        assert app.delete(f'/api/v1/terminal/layouts/{L1}', headers=app.h).status_code == 204
        assert app.get('/api/v1/alerts').status_code == 200
    finally:
        with psycopg.connect(database, autocommit=True) as conn:
            conn.execute('TRUNCATE edge_bff.terminal_layouts')
            conn.execute(MIGRATION.read_text())


# ---- the migration and the older code ---------------------------------------------------------------------------------

def test_the_migration_refuses_a_second_run_and_extra_or_public_grants(database):
    with psycopg.connect(database, autocommit=True) as conn:
        with pytest.raises(psycopg.errors.RaiseException, match='ran already'):
            conn.execute(MIGRATION.read_text())
        conn.execute('ROLLBACK')
        conn.execute(UNDO)
        revoke = 'REVOKE ALL ON edge_bff.terminal_layout_drawings FROM PUBLIC;\n'
        assert MIGRATION.read_text().count(revoke) == 1
        unguarded = MIGRATION.read_text().replace(revoke, '')
        cases = [('edge_bff_runtime', 'TRUNCATE', 'more than'), ('edge_bff_runtime', 'REFERENCES', 'more than'),
                 ('PUBLIC', 'SELECT', 'PUBLIC can use'), ('PUBLIC', 'DELETE', 'PUBLIC can use')]
        try:
            for grantee, privilege, message in cases:
                conn.execute(f'ALTER DEFAULT PRIVILEGES IN SCHEMA edge_bff GRANT {privilege} ON TABLES TO {grantee}')
                with pytest.raises(psycopg.errors.RaiseException, match=message):
                    conn.execute(unguarded if grantee == 'PUBLIC' else MIGRATION.read_text())
                conn.execute('ROLLBACK')
                # nothing of it stays: the table, the column and the key go with the refused transaction
                assert conn.execute("SELECT to_regclass('edge_bff.terminal_layout_drawings')").fetchone()[0] is None
                assert conn.execute("""SELECT count(*) FROM pg_attribute WHERE attrelid = 'edge_bff.terminal_layouts'::regclass
                    AND attname = 'drawings_inherit' AND NOT attisdropped""").fetchone()[0] == 0
                conn.execute(f'ALTER DEFAULT PRIVILEGES IN SCHEMA edge_bff REVOKE {privilege} ON TABLES FROM {grantee}')
        finally:
            conn.execute('ROLLBACK')
            for grantee, privilege, _ in cases:
                conn.execute(f'ALTER DEFAULT PRIVILEGES IN SCHEMA edge_bff REVOKE {privilege} ON TABLES FROM {grantee}')
            if conn.execute("SELECT to_regclass('edge_bff.terminal_layout_drawings')").fetchone()[0] is None:
                conn.execute(MIGRATION.read_text())


def test_existing_layouts_inherit_and_the_table_holds_its_rules(database):
    """Applied over layouts saved before: every one inherits (the verify block refuses otherwise); the table's checks, its
    key to the layout of the same owner and the cascade, as the database applies them."""
    with psycopg.connect(database, autocommit=True) as conn:
        conn.execute(UNDO)
        conn.execute("INSERT INTO edge_bff.terminal_layouts(layout_id,owner_key,name,state,schema_version) VALUES (%s,'o','before','{}',1)", (OLD,))
        conn.execute(MIGRATION.read_text())
        assert conn.execute('SELECT drawings_inherit FROM edge_bff.terminal_layouts WHERE layout_id=%s', (OLD,)).fetchone()[0] is True
    good = {'owner_key': 'o', 'layout_id': OLD, 'ticker': 'BBRI', 'set_id': 'chart', 'drawings': '[]', 'schema_version': 1}

    def insert(conn, **change):
        row = {**good, **change}
        conn.execute(f"INSERT INTO edge_bff.terminal_layout_drawings({','.join(row)}) VALUES ({','.join(['%s'] * len(row))})", list(row.values()))
    try:
        with psycopg.connect(database) as conn:
            insert(conn)
            for change, error in (({'ticker': 'bbri'}, psycopg.errors.CheckViolation), ({'set_id': 'pane_1'}, psycopg.errors.CheckViolation),
                                  ({'drawings': '{}'}, psycopg.errors.CheckViolation),
                                  ({'drawings': '["' + 'y' * 100001 + '"]'}, psycopg.errors.CheckViolation),
                                  ({'schema_version': 0}, psycopg.errors.CheckViolation), ({'layout_id': 'lay_1'}, psycopg.errors.CheckViolation),
                                  ({'owner_key': 'stranger'}, psycopg.errors.ForeignKeyViolation),       # another owner's layout
                                  ({'layout_id': L1}, psycopg.errors.ForeignKeyViolation)):               # no such layout
                with pytest.raises(error):
                    insert(conn, **{'set_id': 'flow', **change})
                conn.rollback()
                insert(conn)
            with pytest.raises(psycopg.errors.UniqueViolation):
                insert(conn)
            conn.rollback()
    finally:
        with psycopg.connect(database, autocommit=True) as conn:
            conn.execute('TRUNCATE edge_bff.terminal_layouts CASCADE')


def test_the_older_codes_statements_still_work_on_the_migrated_tables(database):
    """As edge_bff_runtime, the live site's statements (app/drawings.py and app/layouts.py before RF36): a layout inserted
    without the new column inherits; the per-ticker set is read, replaced and deleted by (owner, ticker, set_id); a layout
    replaced and deleted, its own drawings going with it."""
    with psycopg.connect(database) as conn:
        conn.execute('SET ROLE edge_bff_runtime')
        conn.execute('''INSERT INTO edge_bff.terminal_layouts(layout_id,owner_key,name,state,summary,schema_version)
            VALUES (%s,'o','Live','{}','',1) ON CONFLICT (layout_id) DO NOTHING RETURNING *''', (OLD,))
        assert conn.execute('SELECT drawings_inherit FROM edge_bff.terminal_layouts WHERE layout_id=%s', (OLD,)).fetchone()[0] is True
        conn.execute('''INSERT INTO edge_bff.terminal_drawings(owner_key,ticker,set_id,drawings,schema_version)
            VALUES ('o','BBRI','chart','[{"id":"d1"}]',1) RETURNING *''')
        assert conn.execute("SELECT drawings FROM edge_bff.terminal_drawings WHERE owner_key='o' AND ticker='BBRI' ORDER BY set_id").fetchone()[0] == [{'id': 'd1'}]
        conn.execute('''UPDATE edge_bff.terminal_drawings SET drawings='[]',schema_version=1,revision=revision+1,updated_at=now()
            WHERE owner_key='o' AND ticker='BBRI' AND set_id='chart' RETURNING *''')
        conn.execute('''INSERT INTO edge_bff.terminal_layout_drawings(owner_key,layout_id,ticker,set_id,drawings,schema_version)
            VALUES ('o',%s,'BBRI','chart','[]',1)''', (OLD,))
        conn.execute('''UPDATE edge_bff.terminal_layouts SET name='Live 2',state='{}',summary='',schema_version=1,revision=revision+1,
            updated_at=now(),opened_at=now() WHERE owner_key='o' AND layout_id=%s RETURNING *''', (OLD,))
        assert conn.execute("DELETE FROM edge_bff.terminal_drawings WHERE owner_key='o' AND ticker='BBRI' AND set_id='chart'").rowcount == 1
        assert conn.execute("DELETE FROM edge_bff.terminal_layouts WHERE owner_key='o' AND layout_id=%s", (OLD,)).rowcount == 1
        assert conn.execute('SELECT count(*) FROM edge_bff.terminal_layout_drawings').fetchone()[0] == 0
        with pytest.raises(psycopg.errors.InsufficientPrivilege):
            conn.execute('TRUNCATE edge_bff.terminal_layout_drawings')
        conn.rollback()


def test_provisioned_login_reaches_the_layout_drawings_with_its_grants(database, monkeypatch):
    helper = ROOT / 'scripts/provision_edge_bff_login.py'
    spec = importlib.util.spec_from_file_location('edge_provision_layout_drawings', helper)
    module = importlib.util.module_from_spec(spec)
    spec.loader.exec_module(module)
    assert module.LAYOUT_DRAWING_GRANTS == {'terminal_layout_drawings': {'SELECT', 'INSERT', 'UPDATE', 'DELETE'}}
    monkeypatch.setenv('DATABASE_URL', database)
    monkeypatch.setenv('EDGE_DB_PASSWORD', secrets.token_hex(24))
    try:
        module.main()
        with psycopg.connect(database, autocommit=True) as conn:
            conn.execute('GRANT TRUNCATE ON edge_bff.terminal_layout_drawings TO edge_bff_runtime')
        with pytest.raises(RuntimeError, match='Unexpected EDGE grants'):
            module.main()
        with psycopg.connect(database, autocommit=True) as conn:
            conn.execute('REVOKE TRUNCATE ON edge_bff.terminal_layout_drawings FROM edge_bff_runtime')
        module.main()
    finally:
        with psycopg.connect(database, autocommit=True) as conn:
            conn.execute('DROP OWNED BY edge_bff_login')
            conn.execute('DROP ROLE edge_bff_login')
