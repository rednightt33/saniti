"""EXEC-LIVE-PARITY stage 2 (the user 2026-12-27: "yang ada di live nanti hanya new screener, old screener tidak ada"; of the five rights "kita
jalankan aja dulu yang ini"): what each kind of reader may do on the new Screener (app/screener2_rights.py, app/screener2.py, app/examples.py
Screener2Latest, app/preferences.py), decided by plan rows that a test changes as the admin would.

- Paid: its own screens within the conditions of its plan, all stocks, the released indicators, EDGE Volatile by its public face only;
- a plan with the tab but without the rights: the opening screen, or any ready-made one; a changed one is refused by the right it needs, however
  it is called; a number of stocks is cut here, with the numbers of the whole;
- a visitor and a Free account: the example, one for everyone, from memory; the live routes refuse;
- the saved screens counted where they are kept, and never in the way of removing one.
The service is the fake of tests/test_screener2.py with the real list (apps/screener-table/catalog.json) and made-up stocks, no market data."""
import asyncio
import copy
import gzip
import json
from pathlib import Path

import psycopg
import pytest
from fastapi.testclient import TestClient

from app import examples as examples_module, releases, screener2_rights as rights, served
from app.main import create_app
from app.principal import beta_only
from app.screener2 import Screener2
from conftest import FakeOrc
from test_beta_live_site import db, live_of
from test_edge import ORIGIN, login
from test_plan_catalog import subscribe
from test_principal import make_user, sign_in
from test_screener2 import call, service, with_service                 # noqa: F401 - service: the fixture

ROOT = Path(__file__).resolve().parents[1]
CATALOG = {'id': 'list1', 'shape': 'shape1', **json.loads((ROOT.parent / 'screener-table/catalog.json').read_text())}
META = {'table': 't1', 'catalog': 'list1', 'shape': 'shape1', 'price': '2026-12-23', 'published': '2026-12-24T00:42:21Z', 'day_only': {'FL53': 'x', 'FL11': 'y'},
        'waiting': ['FL53.n1:0', 'FL11.n1:3'], 'total': 30}
STOCKS = [{'t': f'S{n:03d}', 'cap': n * 1e12, 'met': 1, 'near': False, 'cells': {}} for n in range(30)]
SHORT = [{'t': 'NEAR', 'cap': 9e15, 'met': 0, 'near': True, 'cells': {}}]
ANSWER = {'table': 't1', 'rows': STOCKS + SHORT, 'match': 30, 'near': 1, 'eligible': 60, 'total': 90, 'need': 1, 'pass': {'c1': 30}}
VISITOR = {'x-forwarded-for': '203.0.113.7', **ORIGIN}
OWN = {'id': 'a', 'i': 'I02', 'f': 'n1', 'op': 'gt', 'v': 0, 'v2': None, 'n': 1, 'p': {'period': 6}, 'sh': 0, 'br': 'YP', 'two': 0, 'pick': '', 'tf': 'daily'}


def ask(conds, uni=None, **over):
    return {'shape': 'shape1', 'logic': 'all', 'need': 1, 'conds': conds, 'uni': {**rights.PUBLIC['uni'], **(uni or {})}, **over}


def ready(preset):
    """A ready-made screen as the page sends it (page.ts wire): the page's own numbering, every place written."""
    return rights.preset_ask(CATALOG, preset)


@pytest.fixture
def rows(store):
    """The plans' rows of the new Screener as the migration left them, put back after the test."""
    kept = db(store, "SELECT plan_key, capability_key, value FROM edge_bff.plan_capabilities WHERE capability_key LIKE 'screener2.%%'")

    def put(plan, key, value):
        db(store, 'DELETE FROM edge_bff.plan_capabilities WHERE plan_key=%s AND capability_key=%s', plan, key)
        if value is not None:
            db(store, 'INSERT INTO edge_bff.plan_capabilities(plan_key, capability_key, value) VALUES (%s,%s,%s)', plan, key, psycopg.types.json.Jsonb(value))
    yield put
    db(store, "DELETE FROM edge_bff.plan_capabilities WHERE capability_key LIKE 'screener2.%%'")
    for r in kept:
        put(r['plan_key'], r['capability_key'], r['value'])


@pytest.fixture
def site(settings, store, service):                                    # noqa: F811
    service.answers.update({'/v1/catalog': (200, CATALOG, {}), '/v1/meta': (200, META, {}), '/v1/screen': (200, ANSWER, {}), '/v1/counts': (200, [3], {}), '/v1/why': (200, None, {})})
    import dataclasses
    with TestClient(create_app(dataclasses.replace(with_service(live_of(settings), service), guests_enabled=True, prelaunch_enabled=False, environment='local'), store, FakeOrc())) as c:
        yield c


def reader(c, store, name, plan=None):
    u = make_user(store, name, name + '-password')
    if plan:
        subscribe(store, u['user_id'], plan)
    c.cookies.clear()
    return sign_in(c, name, name + '-password')


def posted(service, path='/v1/screen'):                                # noqa: F811
    return [x['body'] for x in service.calls if x['path'] == path]


def test_paid_asks_its_own_screen_and_gets_every_stock(site, store, service):   # noqa: F811
    h = reader(site, store, 'pia', 'paid')
    mine = ask([OWN], {'adv': 5, 'cap': [1, None]}, logic='any')
    r = call(site, 'POST', '/screen', mine, h)
    assert r.status_code == 200 and r.json() == ANSWER and posted(service) == [mine]
    assert call(site, 'POST', '/counts', [mine], h).json() == [3] and call(site, 'POST', '/why', {'ticker': 'AAAA', 'ask': mine}, h).status_code == 200
    held = site.get('/api/v1/auth/session', headers=h).json()['access']
    assert {'screener2.view', 'screener2.run_presets', 'screener2.change_filters'} <= set(held['capabilities']) and 'screener.view' not in held['capabilities']
    assert (held['limits']['screener2.conditions'], held['limits']['screener2.saved_screens']) == (20, 50) and 'screener2.rows' not in held['limits']


def test_the_list_of_a_plan_holds_released_indicators_and_the_public_face_of_an_original(site, store, service):   # noqa: F811
    h = reader(site, store, 'pio', 'paid')
    cat = call(site, 'GET', '/catalog', None, h).json()
    got = {i['id']: i for i in cat['indicators']}
    lab = {i['id'] for i in CATALOG['indicators'] if rights.held_back(i['id'])[0]}
    assert set(got) == {i['id'] for i in CATALOG['indicators']} - lab and cat['shape'] == CATALOG['shape']
    f, words = got['I54'], served.FACES['I54']
    text = json.dumps(f)
    for said in ('Far from', '26', '100', 'average', 'band', 'Decile', 'Z ', 'Distance'):
        assert said not in text, said                                  # nothing of how the original is calculated
    assert {x['l'] for x in f['f']} == set(words['tests'].values()) and all(x['kind'] == 'signal' for x in f['f']) and f['d'] in {x['k'] for x in f['f']}
    # the dates of the data name no indicator the list leaves out
    meta = call(site, 'GET', '/meta?liquid=0', None, h).json()
    assert (set(meta['day_only']), meta['waiting']) == ({'FL11', 'FL53'} - lab, [k for k in META['waiting'] if k.split('.')[0] not in lab])
    # what the list does not hold is not asked either: an indicator before its release, a figure of the original
    before = len(posted(service))
    for bad in ([{**OWN, 'i': i, 'p': {}} for i in sorted(lab)[:1]] or [{**OWN, 'i': 'NOPE'}]) + [{**OWN, 'i': 'I54', 'f': 'n1', 'p': {}}]:
        for path, body in (('/screen', ask([OWN, bad])), ('/counts', [ask([OWN, bad])]), ('/why', {'ticker': 'AAAA', 'ask': ask([OWN, bad])})):
            r = call(site, 'POST', path, body, h)
            assert (r.status_code, r.json()['error']['code'], r.json()['error']['field']) == (400, 'INVALID_SCREEN', 'conds[1]'), (bad['i'], path)
    # wherever a question names it: the figure a ranking orders by, those two stocks are compared by, a part nobody has thought of yet (ERRORS M1494)
    hidden = {**OWN, 'i': 'I54', 'f': 'n1', 'p': {}}
    for part, at in (({'rank': {'c': hidden, 'dir': 'high', 'n': 10}}, 'rank.c'), ({'like': {'t': 'AAAA', 'd': 0, 'n': 5, 'of': [OWN, hidden]}}, 'like.of[1]'), ({'cols': [{'own': 'cap'}, hidden]}, 'cols[1]'), ({'later': [{'x': hidden}]}, 'later[0].x')):
        r = call(site, 'POST', '/screen', {**ask([OWN]), **part}, h)
        assert (r.status_code, r.json()['error']['code'], r.json()['error']['field']) == (400, 'INVALID_SCREEN', at)
    # a condition's second figure (UD989: a figure less another)
    r = call(site, 'POST', '/screen', ask([OWN, {**OWN, 'with': {'how': 'minus', 'c': hidden}}]), h)
    assert (r.status_code, r.json()['error']['field']) == (400, 'conds[1]')
    assert len(posted(service)) == before
    # the service's own words about it carry the public name
    service.answers['/v1/screen'] = (400, {'error': {'code': 'INVALID_SCREEN', 'field': 'conds[0].n', 'message': 'EDGE Far from Average takes 1 to 20 days.'}}, {})
    r = call(site, 'POST', '/screen', ask([{**OWN, 'i': 'I54', 'f': 's5', 'op': 'in', 'n': 90, 'p': {}}]), h)
    assert r.json()['error']['message'] == 'EDGE Market Temperature takes 1 to 20 days.'


def test_the_number_of_conditions_is_the_plans_and_a_ready_made_screen_is_whole(site, store, service, rows):   # noqa: F811
    rows('paid', 'screener2.conditions', 3)
    h = reader(site, store, 'pit', 'paid')
    assert call(site, 'POST', '/screen', ask([{**OWN, 'id': f'c{n}'} for n in range(3)]), h).status_code == 200
    r = call(site, 'POST', '/screen', ask([{**OWN, 'id': f'c{n}'} for n in range(4)]), h)
    assert r.status_code == 403 and r.json()['error']['code'] == 'LIMIT_REACHED' and r.json()['error']['details'] == {'limit': 'screener2.conditions', 'allowed': 3, 'needed': 4}
    many = max(CATALOG['presets'], key=lambda x: len(x['c']))
    assert len(many['c']) > 3 and call(site, 'POST', '/screen', ready(many['id']), h).status_code == 200


def test_a_topic_is_asked_only_by_a_reader_of_the_originals(site, store, service):   # noqa: F811
    """A topic (UD1008) is read from figures the service chooses, an original of EDGE among them: an account without those is refused, whatever else the question holds."""
    h = reader(site, store, 'tia', 'paid')
    before = len(service.calls)
    for body in ({**ask([]), 'topics': [{'t': 'trend'}]}, {**ask([OWN]), 'topics': [{'t': 'reversal', 'is': ['3 signs']}], 'same': 1}):
        r = call(site, 'POST', '/screen', body, h)
        assert r.status_code == 400 and r.json()['error']['code'] == 'INVALID_SCREEN' and r.json()['error']['field'] == 'topics', r.text
    assert '/v1/screen' not in [x['path'] for x in service.calls[before:]]


@pytest.mark.parametrize('any_preset', [False, True])
def test_without_the_right_to_change_only_what_is_ready_made_is_asked(site, store, service, rows, any_preset):   # noqa: F811
    """The same account's rows changed as the admin would change a plan: no deploy, the next request follows."""
    for key in ('screener2.change_filters', *(() if any_preset else ('screener2.run_presets',))):
        rows('paid', key, None)
    h = reader(site, store, 'pam' + str(int(any_preset)), 'paid')
    opening = rights.PUBLIC['opening']
    for p in CATALOG['presets']:
        r = call(site, 'POST', '/screen', ready(p['id']), h)
        if any_preset or p['id'] == opening:
            assert r.status_code == 200, p['id']
        else:
            assert r.status_code == 403 and r.json()['error']['details']['capability'] == 'screener2.run_presets', p['id']
        # their numbers stand beside their names, and how many stocks their filters leave
        assert call(site, 'POST', '/counts', [ready(p['id']), {**ready(p['id']), 'conds': []}], h).status_code == 200, p['id']
    # any change is the reader's own screen, whatever it is called: a number, a setting, a day more, a filter, a condition less or more
    def changed(edit):
        x = copy.deepcopy(ready(opening))
        edit(x)
        return x
    edits = [lambda x: x['conds'][0].update(op='gt' if x['conds'][0]['op'] != 'gt' else 'lt'), lambda x: x['uni'].update(adv=0), lambda x: x['uni'].update(sec=['Energy']),
             lambda x: x['uni'].update(liquid=True), lambda x: x['conds'].append(OWN),
             # stocks left out, and conditions joined in part (UD946)
             lambda x: x['uni'].update({'not': {'sec': ['Energy']}}), lambda x: x['conds'][0].update(g='g1'), lambda x: x['uni'].update(radar={'S1': 'Loose'}, radar_min=0), lambda x: x.update(conds=[OWN]), lambda x: x['conds'][0].update(tf='1h'),
             # a number none of the choices has, and two days (EXEC UD1175)
             lambda x: x['conds'][0].update(x={'who': 6}), lambda x: x['conds'][0].update(dates={'from': '2026-11-02', 'to': '2026-11-27'}),
             lambda x: x['uni'].update(radar={'S1': {'l': 'Loose', 'near': False, 'run': ''}}),
             # what is left out is no filter to the service, not the page's own start
             lambda x: x['uni'].pop('adv'), lambda x: x['uni'].pop('price'), lambda x: x.pop('uni'), lambda x: x.update(uni={}), lambda x: x.update(uni=None),
             lambda x: x['conds'][0].pop('op'), lambda x: x['conds'][0].update(v=True), lambda x: x.update(conds='none'), lambda x: x.update(conds=[1])]
    before = len(service.calls)
    for n, edit in enumerate(edits):
        for path, body in (('/screen', changed(edit)), ('/counts', [changed(edit)]), ('/why', {'ticker': 'AAAA', 'ask': changed(edit)})):
            r = call(site, 'POST', path, body, h)
            assert r.status_code == 403 and r.json()['error']['details']['capability'] == 'screener2.change_filters', (n, path)
    # nothing refused reached the service
    assert [x['path'] for x in service.calls[before:] if x['path'] in ('/v1/screen', '/v1/counts', '/v1/why')] == []
    # a mark of the page's own or a setting left at its default changes nothing of a ready-made screen
    same = changed(lambda x: x['conds'][0].update(id='zz', br='AK', two=3) or x['conds'][0].pop('tf'))
    assert call(site, 'POST', '/screen', same, h).status_code == 200
    # what the service is asked is the server's own copy of the screen, with the page's names of its conditions; a key of the reader's own goes no further
    same['uni']['radar_day'] = 0
    same['conds'][0]['extra'] = same['extra'] = 'x'
    assert call(site, 'POST', '/screen', same, h).status_code == 200
    sent, own = posted(service)[-1], ready(opening)
    assert sent == {**own, 'conds': [{**c, 'id': s['id']} for c, s in zip(own['conds'], same['conds'])]}


def test_a_number_of_stocks_is_cut_here_with_the_numbers_of_the_whole(site, store, service, rows):   # noqa: F811
    rows('paid', 'screener2.rows', 10)
    h = reader(site, store, 'pol', 'paid')
    r = call(site, 'POST', '/screen', ask([OWN]), h)
    a = r.json()
    assert [x['t'] for x in a['rows']] == [f'S{n:03d}' for n in range(29, 19, -1)] and (a['match'], a['near'], a['shown']) == (30, 1, 10)
    assert r.headers['content-encoding'] == 'gzip' and r.headers['cache-control'] == 'no-store'
    # any stock's place in a screen is more than the stocks shown
    before = len(service.calls)
    r = call(site, 'POST', '/why', {'ticker': 'S001', 'ask': ask([OWN])}, h)
    assert r.status_code == 403 and r.json()['error']['details']['capability'] == 'screener2.rows' and len(service.calls) == before
    rows('paid', 'screener2.rows', 0)
    assert call(site, 'POST', '/screen', ask([OWN]), h).json()['rows'] == []


def test_the_saved_screens_are_counted_where_they_are_kept(site, store, rows):
    h = reader(site, store, 'pen', 'paid')

    def put(n, version):
        return site.put('/api/v1/preferences/scrn.saved', headers=h, json={'value': json.dumps([{'id': str(k), 'name': f's{k}', 'd': {}} for k in range(n)]), 'version': version})
    v = put(50, None)
    assert v.status_code == 201
    r = put(51, v.json()['version'])
    assert r.status_code == 403 and r.json()['error']['details'] == {'limit': 'screener2.saved_screens', 'allowed': 50, 'needed': 51} and 'Saved screens' in r.json()['error']['message']
    # a plan with a lower number: the ones there stay and can be removed one at a time
    rows('paid', 'screener2.saved_screens', 5)
    v = put(49, v.json()['version'])
    assert v.status_code == 200 and put(50, v.json()['version']).status_code == 403
    # a list that is no list, and every other preference, is not counted
    assert site.put('/api/v1/preferences/scrn.cols', headers=h, json={'value': json.dumps(list(range(60))), 'version': None}).status_code == 201


def test_a_visitor_and_a_free_account_read_one_example_and_nothing_else(site, store, service, monkeypatch):   # noqa: F811
    monkeypatch.setattr(examples_module.Screener2Latest, 'ROWS', 12)
    now = [1000.0]
    monkeypatch.setattr(examples_module.time, 'monotonic', lambda: now[0])
    read = lambda h: (lambda i: {'index': i, **{n: site.get(f'/api/v1/examples/screener2/file/{n}?sha={f["sha256"]}', headers=h).json() for n, f in i['files'].items()}})(
        site.get('/api/v1/examples/screener2/index', headers=h).json())
    service.calls.clear()
    seen = read(VISITOR)
    first = [(x['method'], x['path']) for x in service.calls]
    assert first == [('GET', '/v1/meta?liquid=0'), ('GET', '/v1/catalog'), ('POST', '/v1/screen')]
    assert posted(service) == [ready(rights.PUBLIC['example'])]
    assert service.calls[-1]['headers']['x-screener-owner'] and seen['index']['as_of'] == '2026-12-23'
    # only what the screen reads: its indicator and its own entry, no other name
    cat = seen['screener2-catalog']
    assert [i['id'] for i in cat['indicators']] == ['I01'] and [p['id'] for p in cat['presets']] == ['golden'] and cat['radar'] == cat['missing'] == []
    assert seen['screener2-meta']['day_only'] == {} and seen['screener2-meta']['waiting'] == []
    assert (len(seen['screener2-answer']['rows']), seen['screener2-answer']['shown'], seen['screener2-answer']['match']) == (12, 12, 30)
    # the Free account gets the same, from memory; the routes of the tab stay closed to both
    h = reader(site, store, 'fia')
    assert read(h) == seen and len(service.calls) == 3
    assert call(site, 'POST', '/screen', ready('golden'), h).status_code == 403
    # a new table within the minute is seen after it; a service that does not answer leaves the last one
    service.answers['/v1/meta'] = (200, {**META, 'table': 't2', 'price': '2026-12-24'}, {})
    assert read(h)['index']['as_of'] == '2026-12-23'
    now[0] += 61
    assert read(h)['index']['as_of'] == '2026-12-24'
    service.answers['/v1/meta'] = (500, {'error': {'code': 'X', 'message': 'no'}}, {})
    now[0] += 61
    assert read(h)['index']['as_of'] == '2026-12-24'


def test_the_example_leaves_a_service_alone_whose_table_is_of_the_newest_publication(settings, service, monkeypatch):   # noqa: F811
    """EXEC UD1183: every look at the service keeps it awake, and the site looked once a minute day and night."""
    now, at = [1000.0], ['2026-12-23T11:00:00Z']
    monkeypatch.setattr(examples_module.time, 'monotonic', lambda: now[0])
    service.answers.update({'/v1/catalog': (200, CATALOG, {}), '/v1/meta': (200, {**META, 'published': at[0]}, {}), '/v1/screen': (200, ANSWER, {})})

    async def published():
        return at[0]

    async def go():
        s = Screener2(with_service(settings, service))
        latest = examples_module.Screener2Latest(s, lambda: None, published)

        async def asked(minutes):
            n = len(service.calls)
            for _ in range(minutes):
                now[0] += 61
                await latest.current(None)
            return len(service.calls) - n
        try:
            assert await asked(1) == 3 and await asked(5) == 0, 'made once, then left alone'
            at[0] = '2026-12-24T11:00:00Z'
            assert await asked(3) == 3, 'asked every minute until the table is of the new publication'
            service.answers['/v1/meta'] = (200, {**META, 'table': 't2', 'price': '2026-12-24', 'published': at[0]}, {})
            assert await asked(1) == 3 and latest.held()['index']['as_of'] == '2026-12-24' and await asked(5) == 0
            at[0] = None
            assert await asked(2) == 2, 'not known whether there is a newer one: asked as before'
        finally:
            await s.aclose()
    asyncio.run(go())


def test_without_a_table_the_example_is_not_ready_and_a_paid_account_has_none(site, store, service):   # noqa: F811
    service.answers['/v1/meta'] = (503, {'error': {'code': 'SCREENER_NOT_READY', 'message': 'soon'}}, {'Retry-After': '5'})
    r = site.get('/api/v1/examples/screener2/index', headers=VISITOR)
    assert (r.status_code, r.json()['error']['code']) == (404, 'EXAMPLE_NOT_READY')
    h = reader(site, store, 'pax', 'paid')
    assert site.get('/api/v1/examples/screener2/index', headers=h).status_code == 403


def test_the_admin_on_the_beta_gets_the_services_own_list_and_answer(settings, store, service):   # noqa: F811
    service.answers.update({'/v1/catalog': (200, CATALOG, {}), '/v1/meta': (200, META, {}), '/v1/screen': (200, ANSWER, {})})
    with TestClient(create_app(with_service(settings, service), store, FakeOrc())) as c:
        h = login(c)
        assert call(c, 'GET', '/catalog', None, h).json() == CATALOG and call(c, 'GET', '/meta?liquid=0', None, h).json() == META
        any_original = ask([{**OWN, 'i': 'I54', 'f': 'n1', 'p': {}}])
        assert call(c, 'POST', '/screen', any_original, h).json() == ANSWER


def test_a_beta_only_page_takes_no_right_over_an_item_with_it():
    """The current Screener's page is the beta's; the rights over items named after it stay on the live site (an alert's candlestick pattern, the
    Screener metrics of the new list), each by its own stage."""
    assert beta_only('screener.view') and beta_only('screener.run') and beta_only('screener.saved_items')
    assert not beta_only('screener2.view') and not beta_only('screener2.saved_screens')
    for kind, family in (('candle_pattern', 'screener.candle_pattern'), ('screener_metric', 'screener.metric')):
        assert not beta_only(family)
        for e in releases.entries(kind):
            assert beta_only(f'{family}:{e["id"]}') is (e['stage'] == 'lab'), e


def test_the_shared_file_names_what_the_list_and_the_faces_have():
    by_id = {i['id']: i for i in CATALOG['indicators']}
    presets = {p['id'] for p in CATALOG['presets']}
    assert {rights.PUBLIC['opening'], rights.PUBLIC['example']} <= presets
    assert set(served.FACES) & set(by_id) == set(rights.PUBLIC['faces'])          # an original of the list without a face would be served whole
    for i, f in rights.PUBLIC['faces'].items():
        filters = {x['k']: x for x in by_id[i]['f']}
        assert set(f['filters']) <= set(filters) and all(filters[k]['kind'] == 'signal' for k in f['filters'])
        assert {by_id[i]['n'], by_id[i]['h']} == set(f['was'])
        # the condition a filter's words are of is the one the filter reads (catalog.json `o`)
        for k, test in f['filters'].items():
            assert test in filters[k]['o'].values(), (k, test)
    # an entry the release file does not list waits for its release, as everywhere: a new kind of entry reaches no plan by itself
    assert rights.held_back('NOT_LISTED') == (True, None) and not rights.shown(None, 'NOT_LISTED')
    # another page's figures (catalog.json `from`: UD943, Broker P&L's) are of no release kind yet: the owner's on the beta alone, until they are given one
    pages = {i for i, x in by_id.items() if x.get('from')}
    assert pages and all(rights.held_back(i) == (True, None) for i in pages) and all(rights.held_back(i)[1] for i in set(by_id) - pages)
    # every filter of the bar the service reads has its "no filter" here, and the page's start names each (screen.ts `Uni`)
    uni = __import__('re').search(r'export interface Uni \{(.*?)\}\n', (ROOT.parent / 'screener-table/src/screen.ts').read_text(), __import__('re').S).group(1)
    names = set(__import__('re').findall(r'(\w+)\??: ', __import__('re').sub(r'/\*.*?\*/', '', uni)))
    assert names == set(rights.NO_FILTER) == set(rights.PUBLIC['uni']), names ^ set(rights.NO_FILTER)
    page = (ROOT / 'screener2/src/page.ts').read_text()
    assert 'structuredClone(PUBLIC.uni)' in page and 'opening = PUBLIC.opening' in page
    # the page's own names of the rights are the server's
    assert {rights.RUN, rights.EDIT, rights.ROWS, rights.CONDITIONS, rights.SAVED} == set(__import__('re').findall(r"'(screener2\.(?!view)[a-z_]+)'", (ROOT / 'screener2/src/live.ts').read_text()))
