"""EXEC-BROKER-PNL (the user 2026-12-05: "agar disiapkan slot atau jalur masuk yang memudahkan nanti ketika kita mau
tambahkan kriteria atau meng-upgrade parameter pada existing filter"): the Broker P&L page's Accumulation criteria are one
hand-kept file, catalog/broker_pnl_criteria.json (app/pnl_criteria.py), checked at start and served at
GET /api/v1/broker_pnl/criteria to the principals holding broker_pnl.view; each criterion is a catalog item of the release
kind broker_pnl_criterion, so a lab one is listed on the beta only.

- the repository's file loads, and each mistake a person can make in it stops the load with a message naming the
  criterion and the fix (AGENTS.md "Gates and evidence" (d));
- the route answers the figures and the criteria in file order; a lab criterion is listed on the beta to '*' with
  `release`, and to no one on the live site, '*' included; a principal without broker_pnl.view is refused;
- the migration's items family broker_pnl.criterion holds a released criterion through {"stages": ["released"]} and no
  lab one.
The page's side (the buttons, the tooltips and the row test derived from the answer): broker_pnl/tests/criteria.test.ts."""
import copy
import dataclasses
import json

import psycopg
import pytest
from fastapi.testclient import TestClient

from app import pnl_criteria, releases
from app.main import create_app
from conftest import FakeOrc
from test_beta_live_site import db, live_of
from test_broker_pnl import PnlApi, gw, pnl_api  # noqa: F401 - the fixtures
from test_edge import login
from test_plan_catalog import subscribe
from test_principal import make_user, on, sign_in, workers  # noqa: F401 - the fixtures
from test_terminal_access import KEY, URL, FakeApi, api  # noqa: F401 - the fixture

FILE = json.loads(pnl_criteria.PATH.read_text(encoding='utf-8'))


def test_the_repository_file_loads_and_each_criterion_has_a_release_stage():
    c = pnl_criteria.load()
    assert c.ids() == ['net', 'weak', 'steady']
    assert [e['id'] for e in releases.CURRENT.entries(pnl_criteria.KIND)] == c.ids()
    assert releases.FAMILIES_OF_KIND[pnl_criteria.KIND] == ('broker_pnl.criterion',)
    # the prototype's numbers (ACC_T: net 0.06, weak 0.03, steady 0.6) are the file's
    assert [e['params'] for e in c.entries()] == [{'min_net': 0.06}, {'min_net': 0.03}, {'min_up': 0.6}]


def broken(change):
    data = copy.deepcopy(FILE)
    change(data)
    with pytest.raises(pnl_criteria.CriteriaFileError) as e:
        pnl_criteria.Criteria(data, 'test.json')
    return str(e.value)


@pytest.mark.parametrize('change, words', [
    (lambda d: d['criteria'][0]['when'][0].update(figure='net_shares'), ["criteria[0] (net) when[0]", "unknown figure 'net_shares'", 'CONTRACT.md section 5.2']),
    (lambda d: d['criteria'][0]['when'][0].update(op='=='), ["unknown op '=='", '>=, >, <=, <']),
    (lambda d: d['criteria'][0]['when'][0].update(param='min'), ["parameter 'min', which params does not define"]),
    (lambda d: d['criteria'][0]['params'].update(spare=1), ["parameters ['spare'] are not used"]),
    (lambda d: d['criteria'][0].update(label='Net buy ≥ {min}'), ["label has the slots ['min']"]),
    (lambda d: d['criteria'][1].update(id='net'), ["repeats the criterion 'net'", 'net_v2', 'lab stage']),
    (lambda d: d['criteria'][0].update(id='all'), ['other than "all"']),
    (lambda d: d['criteria'][0]['when'][0].pop('param'), ['exactly one of "param"']),
    (lambda d: d['criteria'][1]['when'][0].update(value='0'), ['value must be a finite number']),
    (lambda d: d['criteria'][0].update(logic='some'), ['logic must be "all" or "any"']),
    (lambda d: d['criteria'][0].pop('why'), ['must be an object with exactly']),
    (lambda d: d['figures'][0].update(unit='percent'), ["unknown unit 'percent'"]),
    # UD152: reads_group_net is optional and true or false; any other key of a figure is a mistake
    (lambda d: d['figures'][0].update(reads_group_net='yes'), ["(net_share) has reads_group_net 'yes'", 'true or false']),
    (lambda d: d['figures'][1].update(group=True), ['must be an object with id, unit and means (and reads_group_net, optional)']),
    (lambda d: d['criteria'][2]['when'].append({'figure': 'held_sides', 'op': '>=', 'param': 'min_up'}), ['two units']),
])
def test_a_mistake_in_the_file_stops_the_load_naming_the_criterion_and_the_fix(change, words):
    message = broken(change)
    assert message.startswith('test.json: ')
    for w in words:
        assert w in message, (w, message)


def test_the_figures_that_read_the_groups_net_are_marked_and_served_as_written():
    # UD152: the page switches a criterion off at the whole group by this mark alone (broker_pnl/src/model.ts accOff)
    marked = [f['id'] for f in pnl_criteria.CURRENT.figures if f.get('reads_group_net') is True]
    assert marked == ['net_share', 'up_share', 'corr', 'cost_distance']
    assert all('reads_group_net' not in f for f in pnl_criteria.CURRENT.figures if f['id'] not in marked)


def test_a_new_criterion_over_listed_figures_and_a_changed_number_need_no_code():
    """The slot itself: an entry over figures the file lists loads as it is, with any logic and either bound."""
    data = copy.deepcopy(FILE)
    data['criteria'][0]['params']['min_net'] = 0.05
    data['criteria'].append({'id': 'buy_with_price', 'label': 'Buying with the price', 'tip': 'Corr. at least {min_corr}',
                             'params': {'min_corr': 0.3}, 'logic': 'any',
                             'when': [{'figure': 'corr', 'op': '>=', 'param': 'min_corr'},
                                      {'figure': 'held_sides', 'op': '>', 'value': 10}], 'why': 'a test'})
    c = pnl_criteria.Criteria(data)
    assert c.ids()[-1] == 'buy_with_price' and c.entries()[0]['params'] == {'min_net': 0.05}


@pytest.fixture
def lab_weak(monkeypatch, tmp_path):
    """The repository's release file with the criterion weak at the lab stage."""
    data = json.loads(releases.PATH.read_text(encoding='utf-8'))
    data['items'] = [{**it, 'stage': 'lab'} if (it['kind'], it['id']) == (pnl_criteria.KIND, 'weak') else it
                     for it in data['items']]
    path = tmp_path / 'releases.json'
    path.write_text(json.dumps(data))
    monkeypatch.setattr(releases, 'CURRENT', releases.load(path))


def test_the_route_answers_the_figures_and_the_criteria_to_the_admin_in_file_order(gw):
    assert gw.get('/api/v1/broker_pnl/criteria').status_code == 401
    login(gw)
    r = gw.get('/api/v1/broker_pnl/criteria')
    assert r.status_code == 200, r.text
    assert r.json() == {'figures': FILE['figures'], 'criteria': FILE['criteria']}
    assert r.headers['cache-control'] == 'private, no-store'


def test_a_lab_criterion_is_listed_on_the_beta_with_its_stage(gw, lab_weak):
    login(gw)
    got = gw.get('/api/v1/broker_pnl/criteria').json()['criteria']
    assert [(c['id'], c.get('release')) for c in got] == [('net', None), ('weak', 'lab'), ('steady', None)]


def test_a_lab_criterion_is_listed_to_no_one_on_the_live_site(settings, store, pnl_api, lab_weak):
    site = dataclasses.replace(live_of(settings), terminal_url=URL, terminal_proxy_key=KEY)
    with TestClient(create_app(site, store, FakeOrc())) as c:
        make_user(store, 'adm', 'adm-password', role='admin')
        h = sign_in(c, 'adm', 'adm-password')
        db(store, 'UPDATE edge_bff.sessions SET mfa_passed_at = now() WHERE revoked_at IS NULL AND user_id IS NOT NULL')
        r = c.get('/api/v1/broker_pnl/criteria', headers=h)
        assert r.status_code == 200, r.text
        assert [x['id'] for x in r.json()['criteria']] == ['net', 'steady']


def test_a_principal_without_the_tab_is_refused(on, store, pnl_api):
    site = dataclasses.replace(on, terminal_url=URL, terminal_proxy_key=KEY)
    with TestClient(create_app(site, store, FakeOrc())) as c:
        u = make_user(store, 'payer', 'payer-password')
        subscribe(store, u['user_id'], 'paid')
        h = sign_in(c, 'payer', 'payer-password')
        r = c.get('/api/v1/broker_pnl/criteria', headers=h)
        assert r.status_code == 403 and r.json()['error']['code'] == 'CAPABILITY_REQUIRED', r.text


def test_the_released_stage_of_the_family_holds_released_criteria_only(on, store, pnl_api, lab_weak, database):
    """The plan that later opens the tab holds broker_pnl.criterion {"stages": ["released"]}: a lab criterion stays out."""
    with psycopg.connect(database, autocommit=True) as c:
        c.execute("INSERT INTO edge_bff.plan_capabilities(plan_key, capability_key, value) VALUES "
                  "('paid', 'broker_pnl.view', 'true'), ('paid', 'broker_pnl.criterion', '{\"stages\": [\"released\"]}')")
    try:
        site = dataclasses.replace(on, terminal_url=URL, terminal_proxy_key=KEY)
        with TestClient(create_app(site, store, FakeOrc())) as c:
            u = make_user(store, 'payer', 'payer-password')
            subscribe(store, u['user_id'], 'paid')
            h = sign_in(c, 'payer', 'payer-password')
            r = c.get('/api/v1/broker_pnl/criteria', headers=h)
            assert r.status_code == 200, r.text
            assert [x['id'] for x in r.json()['criteria']] == ['net', 'steady']
    finally:
        with psycopg.connect(database, autocommit=True) as c:
            # only the two rows this test added: the plan's other rows of the family (its teaser, 20261215_051) stay
            c.execute("DELETE FROM edge_bff.plan_capabilities WHERE plan_key = 'paid' "
                      "AND capability_key IN ('broker_pnl.view', 'broker_pnl.criterion')")
