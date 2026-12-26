"""UD666: an indicator whose original is the admin's (LIVE_PROMOTION.md "A served display") by its public face in the Screener's
catalog, in the workers' context, in an alert and in a visitor's example; app/served.py, screener/src/core/served.json."""
import json
import types
from pathlib import Path

import pytest

from app import alerts, allow, examples, served
from app.layouts import LayoutError
from app.principal import account_principal, live_view, switch_off_principal

EDGE = Path(__file__).resolve().parents[1]
REGISTRY = json.loads((EDGE / 'screener/src/core/screener-registry.json').read_text())
TERMINAL = json.loads((EDGE / 'terminal/src/data/indRegistry.json').read_text())
ORIGINAL = {i['id']: i for i in REGISTRY['indicators']}
SETTINGS = types.SimpleNamespace(owner='owner-1', admin_owners=('owner-1',), multiuser=False)
ADMIN = switch_off_principal(SETTINGS, 'owner-1')


def paid():
    return account_principal({'user_id': 7, 'owner_key': 'u_' + 'a' * 32, 'username': 'alice', 'role': 'user', 'status': 'active', 'plan_key': 'p',
                              'versions': {}, 'grants': {'terminal.indicator': {'kind': 'items', 'value': {'stages': ['released']}}}})


def test_every_served_indicator_has_a_face_and_every_face_an_indicator():
    assert sorted(served.FACES) == sorted(e['id'] for e in TERMINAL if e.get('served'))
    for item, f in served.FACES.items():
        offered = {f'{t["form"]}|{o["key"]}|{op}' for o in ORIGINAL[item]['outputs'] for t in o['tests'] for op in t['ops']}
        assert set(f['tests']) <= offered, item                                   # a condition the workers know
        assert {k.split('|')[1] for k in f['tests']} == set(f['outputs']), item    # each output it reads is named
        assert len(set(f['tests'].values())) == len(f['tests']), f'{item}: two conditions with the same words'


@pytest.mark.parametrize('item', sorted(served.FACES))
def test_a_face_tells_nothing_of_the_original(item):
    original, face = ORIGINAL[item], served.face(ORIGINAL[item])
    text = json.dumps(face)
    assert face['params'] == [] and face['name'] == original['name'] and face['outputs']
    told = {p['key'] for p in original['params']} | {p['label'] for p in original['params']} | {original['description'], original['formula_version']}
    told |= {o['key'] for o in original['outputs']} - set(served.outputs(item)) | set(original['overlay']['synonyms']) - {original['name']}
    assert [w for w in sorted(told) if w in text] == []
    assert {o['key'] for o in face['outputs']} == set(served.outputs(item))
    assert all(o['first_valid_bar'] is None and o['inputs_by_source'] == {} for o in face['outputs'])      # how far back it reads, and by which average


def test_a_field_the_worker_adds_later_is_not_told_by_itself():
    item = next(iter(served.FACES))
    e = {**ORIGINAL[item], 'secret': 1, 'outputs': [{**o, 'secret': 1} for o in ORIGINAL[item]['outputs']]}
    assert 'secret' not in json.dumps(served.face(e))


def test_only_the_admin_on_the_beta_holds_the_originals():
    assert served.ids(ADMIN) == [] and served.ids(paid()) == served.ids(None) == sorted(served.FACES)
    assert served.ids(live_view(ADMIN)) == sorted(served.FACES)                    # the live site: the admin too, as the Terminal's lab build


def test_the_workers_are_told_the_faces_an_account_holds():
    assert 'served' not in allow.context_of(ADMIN, 'screener')
    for worker in ('screener', 'backtest'):
        got = allow.context_of(paid(), worker)
        assert got['served'] == sorted(served.FACES)
        assert allow.digest(got) != allow.digest({k: v for k, v in got.items() if k != 'served'})
    none = account_principal({'user_id': 8, 'owner_key': 'u_' + 'b' * 32, 'username': 'bob', 'role': 'user', 'status': 'active', 'plan_key': 'p',
                              'versions': {}, 'grants': {}})
    assert 'served' not in allow.context_of(none, 'screener')


def test_an_alert_reads_a_served_indicator_by_its_face_only():
    def conditions(**ref):
        return [{'kind': 'test', 'test': {'kind': 'state', 'lhs': {'kind': 'indicator', 'indicator': 'I54', **ref}, 'op': 'gt', 'rhs': {'value': 0.5}}}]
    p = paid()
    alerts.held_items(p, conditions(output='outside_down'))
    alerts.held_items(ADMIN, conditions(output='distance', params={'ma_length': 10}))
    for ref, at in (({'output': 'distance'}, 'output'), ({'output': 'outside_down', 'params': {'ma_length': 26}}, 'params')):
        with pytest.raises(LayoutError) as e:
            alerts.held_items(p, conditions(**ref))
        assert e.value.error['field'] == f'conditions[0].test.lhs.{at}' and 'ma_length' not in e.value.error['message']


def test_a_visitors_example_shows_the_face():
    doc = {'indicators': [ORIGINAL['I54'], ORIGINAL['I13']], 'presets': []}
    out, named = examples.released_doc(doc, frozenset())
    assert out['indicators'] == [served.face(ORIGINAL['I54']), ORIGINAL['I13']] and named == set()
    again, _ = examples.released_doc(out, frozenset())
    assert again is out                                                            # already cut: the stored bytes stay
