"""EXEC-TERMINAL-ALERTS A4 (go user 2026-12-17: "Go 1A 2A"; apps/edge-bff/alerts/CONTRACT.md): the alerts, their log and
settings at /api/v1/alerts, the limits, the firings the worker hands back, and the drawings' rule (decision 5)."""
from dataclasses import replace
import time
from datetime import datetime, timedelta, timezone
from pathlib import Path
import re

import pytest
from fastapi.testclient import TestClient

from app import alerts as A
from app.main import create_app
from conftest import FakeOrc

ORIGIN = {'Origin': 'http://testserver'}
MAY = A.may_notify
LINE = {'id': 'd1', 'type': 'trend-line', 'points': [{'time': '2026-10-01', 'price': 58.6}, {'time': '2026-11-03', 'price': 61.2}]}
RSI_CROSS = {'kind': 'test', 'test': {'kind': 'event', 'within': 1, 'signal': {'lhs': {'kind': 'indicator', 'indicator': 'I13', 'output': 'rsi'},
                                                                              'op': 'crosses', 'rhs': {'value': 70}}}}
ON_LINE = {'kind': 'drawing', 'subject': {'kind': 'price', 'field': 'close'}, 'op': 'crosses', 'drawing': {'set_id': 'chart', 'drawing_id': 'd1'}}
NOTIFY = {'toast': True, 'browser': True, 'email': True, 'telegram': False, 'sound': 'chime'}


def alert(**o):
    return {'name': 'RSI (14, close) Crossing 70', 'message': '{{ticker}}, {{interval}} at {{close}}', 'ticker': 'BBRI',
            'timeframe': '1D', 'conditions': [RSI_CROSS], 'trigger': 'bar', 'expires_at': None, 'notify': NOTIFY, **o}


@pytest.fixture
def app(settings, store, monkeypatch):
    monkeypatch.setattr(A.WorkerClient, 'ready', property(lambda self: True))
    monkeypatch.setattr(A, 'page_open', lambda owner, now=None: True)      # an EDGE page of the owner is open (D2-04)
    monkeypatch.setattr(A, 'may_notify', lambda owner: True)               # ... in a browser that may show notifications (M1774)
    calls = []

    def validate(self, a):
        calls.append(a)
        bad = next((k for k, c in enumerate(a['conditions']) if c.get('kind') == 'test' and c['test'].get('kind') == 'nope'), None)
        if bad is not None:
            raise A.failure('INVALID_CONDITION', 422, f'conditions[{bad}].test.kind', 'kind must be value, state, event, channel or window.')
        # UD465: the worker's reading names a line alert (Above By / Below By: the transform gap; bars and Flow in one alert)
        text = repr(a['conditions'])
        return {'ok': True, 'reads_flow': "'flow'" in text, 'reads_bars': "'price'" in text or "'indicator'" in text,
                'reads_contract': "'contract'" in text, 'line_gap': "'gap'" in text, 'conditions': a['conditions']}
    monkeypatch.setattr(A.WorkerClient, 'validate', validate)
    with TestClient(create_app(settings, store, FakeOrc())) as c:
        r = c.post('/api/v1/auth/sign-in', headers=ORIGIN, json={'login': 'owner', 'password': 'local-test-password'})
        assert r.status_code == 200, r.text
        c.h = {**ORIGIN, 'X-CSRF-Token': r.json()['csrf_token']}
        c.calls = calls
        with store.connect() as conn:
            conn.execute('DELETE FROM edge_bff.alerts'); conn.execute('DELETE FROM edge_bff.alert_events')
            conn.execute('DELETE FROM edge_bff.alert_settings'); conn.execute('DELETE FROM edge_bff.terminal_drawings')
        yield c


def owner(store):
    with store.connect() as c:
        return c.execute('SELECT owner_key FROM edge_bff.alerts LIMIT 1').fetchone()['owner_key']


def test_an_alert_is_made_listed_changed_paused_and_deleted(app):
    r = app.post('/api/v1/alerts', headers=app.h, json=alert())
    assert r.status_code == 201, r.text
    a = r.json()
    assert a['alert_id'].startswith('a_') and a['status'] == 'active' and a['revision'] == 1 and a['notify'] == NOTIFY
    assert app.calls[-1]['ticker'] == 'BBRI'                       # the worker read the conditions before it was stored
    listed = app.get('/api/v1/alerts').json()
    assert [x['alert_id'] for x in listed['alerts']] == [a['alert_id']] and listed['held'] == 1
    assert listed['limits'] == {'alerts': A.ALERTS_HARD, 'line_alerts': A.ALERTS_HARD, 'emails_day': None, 'conditions': 5,
                                'plan_limited': False}
    assert listed['line_held'] == 0 and a['line_alert'] is False   # the admin: no number (UD343: "no limit")
    assert app.get('/api/v1/alerts', params={'ticker': 'TLKM'}).json()['alerts'] == []
    r = app.patch(f'/api/v1/alerts/{a["alert_id"]}', headers=app.h, json={'status': 'paused', 'revision': 1})
    assert r.status_code == 200 and r.json()['status'] == 'paused' and r.json()['revision'] == 2
    assert app.patch(f'/api/v1/alerts/{a["alert_id"]}', headers=app.h, json={'status': 'active', 'revision': 1}).status_code == 409
    r = app.patch(f'/api/v1/alerts/{a["alert_id"]}', headers=app.h, json={'name': 'Renamed', 'trigger': 'once', 'revision': 2})
    assert r.status_code == 200 and r.json()['name'] == 'Renamed' and r.json()['status'] == 'paused' and r.json()['trigger'] == 'once'
    assert len(app.calls) == 2                                      # a new trigger is read by the worker again
    r = app.patch(f'/api/v1/alerts/{a["alert_id"]}', headers=app.h, json={'status': 'active', 'notify': {**NOTIFY, 'email': False}})
    assert r.status_code == 200 and r.json()['status'] == 'active' and r.json()['notify']['email'] is False and len(app.calls) == 2
    assert app.patch(f'/api/v1/alerts/{a["alert_id"]}', headers=app.h, json={'ticker': 'TLKM'}).json()['error']['field'] == 'ticker'
    assert app.delete(f'/api/v1/alerts/{a["alert_id"]}', headers=app.h).status_code == 204
    assert app.get(f'/api/v1/alerts/{a["alert_id"]}').status_code == 404


def test_refusals_name_the_field_and_the_fix(app):
    def code(body):
        r = app.post('/api/v1/alerts', headers=app.h, json=body)
        return r.status_code, r.json()['error'].get('field')
    assert code(alert(ticker='bbri')) == (422, 'ticker')
    assert code(alert(timeframe='2h')) == (422, 'timeframe')
    assert code(alert(trigger='always')) == (422, 'trigger')
    assert code(alert(conditions=[])) == (422, 'conditions')
    assert code(alert(conditions=[RSI_CROSS] * 6)) == (422, 'conditions')
    assert code(alert(conditions=[{'kind': 'other'}])) == (422, 'conditions[0].kind')
    assert code(alert(conditions=[{'kind': 'test', 'test': {'kind': 'nope'}}])) == (422, 'conditions[0].test.kind')
    assert code(alert(expires_at='2020-01-01T00:00:00+07:00')) == (422, 'expires_at')
    assert code(alert(expires_at='2030-01-01T00:00:00')) == (422, 'expires_at')     # no offset
    assert code(alert(notify={**NOTIFY, 'sound': 'siren'})) == (422, 'notify.sound')
    assert code({**alert(), 'colour': 'red'}) == (422, 'colour')
    # a drawing condition needs its drawing saved on the ticker
    assert code(alert(conditions=[ON_LINE])) == (422, 'conditions[0].drawing')


def test_the_alerts_of_a_drawing_go_with_it_from_any_client(app):
    assert app.put('/api/v1/terminal/drawings/BBRI/chart', headers=app.h, json={'drawings': [LINE, {**LINE, 'id': 'd2'}]}).status_code == 201
    a = app.post('/api/v1/alerts', headers=app.h, json=alert(conditions=[ON_LINE])).json()
    b = app.post('/api/v1/alerts', headers=app.h, json=alert(conditions=[{**ON_LINE, 'drawing': {'set_id': 'chart', 'drawing_id': 'd2'}}])).json()
    keep = app.post('/api/v1/alerts', headers=app.h, json=alert()).json()
    # d1 removed by a save of the set: its alert goes, d2's and the indicator's stay
    assert app.put('/api/v1/terminal/drawings/BBRI/chart', headers=app.h, json={'drawings': [{**LINE, 'id': 'd2'}], 'revision': 1}).status_code == 200
    ids = {x['alert_id'] for x in app.get('/api/v1/alerts').json()['alerts']}
    assert ids == {b['alert_id'], keep['alert_id']}
    # the whole set deleted: d2's alert goes too
    assert app.delete('/api/v1/terminal/drawings/BBRI/chart', headers=app.h).status_code == 204
    assert {x['alert_id'] for x in app.get('/api/v1/alerts').json()['alerts']} == {keep['alert_id']}
    assert a['alert_id'] not in ids


def test_the_worker_checks_a_drawing_condition_against_the_drawing_as_saved(app):
    # A5: the validate call carries each drawing condition's geometry (the op is checked against the drawing's kind); the
    # stored alert does not keep it
    assert app.put('/api/v1/terminal/drawings/BBRI/chart', headers=app.h, json={'drawings': [LINE]}).status_code == 201
    a = app.post('/api/v1/alerts', headers=app.h, json=alert(conditions=[RSI_CROSS, ON_LINE])).json()
    sent = app.calls[-1]['conditions']
    assert 'geometry' not in sent[0] and sent[1]['geometry'] == LINE
    assert 'geometry' not in app.get(f'/api/v1/alerts/{a["alert_id"]}').json()['conditions'][1]
    app.patch(f'/api/v1/alerts/{a["alert_id"]}', headers=app.h, json={'trigger': 'bar_close', 'revision': a['revision']})
    assert app.calls[-1]['conditions'][1]['geometry'] == LINE


def test_the_plans_number_counts_every_alert_paused_and_stopped_included(app, store):
    s = A.AlertStore(store, 'beta')
    app.post('/api/v1/alerts', headers=app.h, json=alert())
    second = app.post('/api/v1/alerts', headers=app.h, json=alert()).json()
    app.patch(f'/api/v1/alerts/{second["alert_id"]}', headers=app.h, json={'status': 'paused'})
    with pytest.raises(A.LayoutError) as e:
        s.create(owner(store), A.checked_alert(alert()), 2)
    assert e.value.status == 403 and e.value.error['code'] == 'LIMIT_REACHED'


SMA = {'kind': 'indicator', 'indicator': 'I01', 'output': 'sma'}
ABOVE_BY = {'kind': 'test', 'test': {'kind': 'value', 'op': 'ge', 'value': 3,
                                     'metric': {'kind': 'transform', 'fn': 'gap', 'of': SMA, 'args': {'unit': 'pct', 'base': 'close', 'length': 20}}}}
ON_FLOW = {'kind': 'test', 'test': {'kind': 'event', 'within': 1, 'signal': {'lhs': {'kind': 'price', 'field': 'close'}, 'op': 'crosses_above',
                                                                            'rhs': {'kind': 'flow', 'metric': 'FL43', 'output': 'vwap'}}}}
FLOW_ONLY = {'kind': 'test', 'test': {'kind': 'state', 'lhs': {'kind': 'flow', 'metric': 'FL34', 'output': 'net'}, 'op': 'gt', 'rhs': {'value': 0}}}


def test_line_alerts_count_within_the_alerts_held_by_the_plans_own_number(app, store):
    # UD465 (the user 2026-12-18: "tetap 25 yang basic, maksimal 5 diantaranya jenis baru"): an Above By / Below By alert and
    # one that reads bars and Flow together are line alerts; a Flow-only or a price-only alert is not
    s = A.AlertStore(store, 'beta')
    a = app.post('/api/v1/alerts', headers=app.h, json=alert(conditions=[ABOVE_BY])).json()
    b = app.post('/api/v1/alerts', headers=app.h, json=alert(conditions=[ON_FLOW])).json()
    c = app.post('/api/v1/alerts', headers=app.h, json=alert(conditions=[FLOW_ONLY])).json()
    assert [a['line_alert'], b['line_alert'], c['line_alert']] == [True, True, False]
    assert app.get('/api/v1/alerts').json()['line_held'] == 2
    o = owner(store)
    app.patch(f'/api/v1/alerts/{b["alert_id"]}', headers=app.h, json={'status': 'paused'})      # paused still counts (UD336 1A)
    with pytest.raises(A.LayoutError) as e:
        s.create(o, A.checked_alert(alert(conditions=[ABOVE_BY])), 25, 2, True)
    assert e.value.status == 403 and e.value.error['code'] == 'LIMIT_REACHED'
    assert e.value.error['details'] == {'limit': A.LINE_KEY, 'allowed': 2, 'needed': 3}
    assert s.create(o, A.checked_alert(alert()), 25, 2, False)['line_alert'] is False       # a plain alert still fits the 25
    with pytest.raises(A.LayoutError) as e:                                                   # the 25 is still the first limit
        s.create(o, A.checked_alert(alert(conditions=[ABOVE_BY])), 4, 9, True)
    assert e.value.error['details']['limit'] == A.LIMIT_KEY
    # an edit that makes an alert a line alert counts; an edit of one held does not refuse it
    with pytest.raises(A.LayoutError) as e:
        s.patch(o, c['alert_id'], {'conditions': [ABOVE_BY], 'line_alert': True}, None, 2)
    assert e.value.error['details']['limit'] == A.LINE_KEY
    assert s.patch(o, a['alert_id'], {'name': 'kept', 'line_alert': True}, None, 2)['line_alert'] is True
    # an edit that ends one frees its place
    r = app.patch(f'/api/v1/alerts/{a["alert_id"]}', headers=app.h, json={'conditions': [RSI_CROSS]})
    assert r.status_code == 200 and r.json()['line_alert'] is False
    assert s.patch(o, c['alert_id'], {'conditions': [ABOVE_BY], 'line_alert': True}, None, 2)['line_alert'] is True


def test_a_line_alert_past_the_plan_is_refused_with_its_words(app, monkeypatch):
    # the route passes the plan's own number (here 1) and the refusal names the limit, the number and the way on
    from app.principal import Principal
    real = Principal.capped
    monkeypatch.setattr(Principal, 'capped', lambda self, k, h: 1 if k == A.LINE_KEY else real(self, k, h))
    assert app.post('/api/v1/alerts', headers=app.h, json=alert(conditions=[ABOVE_BY])).status_code == 201
    r = app.post('/api/v1/alerts', headers=app.h, json=alert(conditions=[ON_FLOW]))
    assert r.status_code == 403, r.text
    err = r.json()['error']
    assert err['code'] == 'LIMIT_REACHED' and err['details'] == {'limit': A.LINE_KEY, 'allowed': 1, 'needed': 2}
    assert err['message'] == "You have reached your plan's limit for Line alerts held (1). Remove one you no longer need, or upgrade the plan."
    assert app.post('/api/v1/alerts', headers=app.h, json=alert()).status_code == 201       # a plain alert is not held back
    assert app.get('/api/v1/alerts').json()['limits']['line_alerts'] == 1


def test_a_firing_is_applied_once_with_its_trigger_schedule_and_log(app, store, monkeypatch):
    s = A.AlertStore(store, 'beta')
    once = app.post('/api/v1/alerts', headers=app.h, json=alert(trigger='once', notify={**NOTIFY, 'email': False})).json()
    o = owner(store)
    p = lambda key: app.app.state.auth.owner_principal(key) if hasattr(app.app.state, 'auth') else _star(key)
    fid = 'f-' + once['alert_id'] + '-2026-12-17'
    first = s.apply({'firing_id': fid, 'alert_id': once['alert_id'], 'bar_time': '2026-12-17', 'late': False,
                     'values': {'close': 2560, 'value': 71.2, 'target': 70, 'time': '17 Dec'}}, _star)
    assert first is not None
    assert s.apply({'firing_id': fid, 'alert_id': once['alert_id'], 'values': {}}, _star) is None     # a repeat writes nothing
    got = app.get(f'/api/v1/alerts/{once["alert_id"]}').json()
    assert got['status'] == 'triggered' and got['last_fired_at']
    log = app.get('/api/v1/alerts/log').json()
    assert log['unread'] == 1 and log['events'][0]['message'] == 'BBRI, 1D at 2,560'
    assert log['events'][0]['sent'] == {'toast': 'sent', 'browser': 'sent'}
    assert log['events'][0]['data_words'] == '1D bar of Thu 17 Dec'               # ERRORS M847, UD343: the data's date, worded once
    # A8: the stream's row carries what was sent and the sound its alert asks for (the shell plays it with a sent toast)
    row = s.events_after(o, 0)[0]
    assert A.event_of(row)['data_words'] == '1D bar of Thu 17 Dec'                 # the stream sends event_of(row)
    assert row['sent'] == {'toast': 'sent', 'browser': 'sent'} and row['sound'] == NOTIFY['sound'] and row['ticker'] == 'BBRI'
    # a triggered (once) alert fires no more
    assert s.apply({'firing_id': fid + 'b', 'alert_id': once['alert_id'], 'values': {}}, _star) is None
    assert app.post('/api/v1/alerts/log/read', headers=app.h, json={}).json() == {'read': 1}
    assert app.get('/api/v1/alerts/log').json()['unread'] == 0
    csv = app.get('/api/v1/alerts/log.csv')
    assert csv.status_code == 200 and csv.text.splitlines()[0].startswith('time_wib,alert,ticker') and 'BBRI' in csv.text
    # outside the owner's schedule: logged, not sent
    assert app.put('/api/v1/alerts/settings', headers=app.h, json={'schedule': {'mode': 'custom', 'days': [7], 'from': '01:00', 'to': '01:30'}}).status_code == 200
    bar = app.post('/api/v1/alerts', headers=app.h, json=alert(notify={**NOTIFY, 'email': False})).json()
    s.apply({'firing_id': 'x1', 'alert_id': bar['alert_id'], 'values': {}}, _star,
            now=datetime(2026, 12, 17, 3, tzinfo=timezone.utc))                     # a Thursday, 10:00 WIB
    assert app.get('/api/v1/alerts/log').json()['events'][0]['sent'] == {'toast': 'muted_schedule', 'browser': 'muted_schedule'}
    # UD346 B (the user 2026-12-18: "B"): a once alert muted by its schedule is not spent; it fires again and stops when a
    # notice reaches the person; one with every channel off stops on its firing (the Log is its only channel)
    quiet = app.post('/api/v1/alerts', headers=app.h, json=alert(trigger='once', notify={**NOTIFY, 'email': False})).json()
    s.apply({'firing_id': 'q1', 'alert_id': quiet['alert_id'], 'values': {}}, _star, now=datetime(2026, 12, 17, 3, tzinfo=timezone.utc))
    assert app.get(f'/api/v1/alerts/{quiet["alert_id"]}').json()['status'] == 'active'
    s.apply({'firing_id': 'q2', 'alert_id': quiet['alert_id'], 'values': {}}, _star, now=datetime(2026, 12, 19, 18, 10, tzinfo=timezone.utc))   # Sun 20 Dec 01:10 WIB: in the schedule
    assert app.get(f'/api/v1/alerts/{quiet["alert_id"]}').json()['status'] == 'triggered'
    mute = app.post('/api/v1/alerts', headers=app.h, json=alert(trigger='once', notify={'toast': False, 'browser': False, 'email': False, 'sound': None})).json()
    s.apply({'firing_id': 'q3', 'alert_id': mute['alert_id'], 'values': {}}, _star, now=datetime(2026, 12, 17, 3, tzinfo=timezone.utc))
    assert app.get(f'/api/v1/alerts/{mute["alert_id"]}').json()['status'] == 'triggered'


class _P:
    capabilities, grants, kinds = frozenset({'*'}), {}, {}                 # every catalog item (allow.allow_of)

    def __init__(self, emails=None, alerts=True):
        self.emails, self.alerts = emails, alerts

    def can(self, key):
        return self.alerts

    def limit(self, key, default=None):
        return self.emails if key == A.EMAIL_KEY else default


def _star(key):
    return _P()


def test_email_limits_per_person_none_for_everyone_and_a_lapsed_plan(app, store):
    s = A.AlertStore(store, 'beta')
    with store.connect() as c:
        c.execute("UPDATE edge_bff.users SET email='owner@example.com' WHERE owner_key=(SELECT owner_key FROM edge_bff.users ORDER BY user_id LIMIT 1)")
        c.execute('DELETE FROM edge_bff.email_outbox')
    a = app.post('/api/v1/alerts', headers=app.h, json=alert()).json()
    when = datetime(2026, 12, 17, 3, tzinfo=timezone.utc)
    sent = []
    for k in range(4):
        s.apply({'firing_id': f'e{k}', 'alert_id': a['alert_id'], 'values': {}}, lambda key: _P(emails=2), now=when + timedelta(minutes=k))
    for e in app.get('/api/v1/alerts/log').json()['events']:
        sent.append(e['sent']['email'])
    assert sorted(sent) == ['email_limit', 'email_limit', 'sent', 'sent']           # 2 a day for this plan
    with store.connect() as c:
        assert c.execute("SELECT count(*) AS n FROM edge_bff.email_outbox WHERE purpose='alert'").fetchone()['n'] == 2
    # UD347 C (the user 2026-12-18): no cap for everyone together; the admin (no number) is sent however many went today
    for k in range(3):
        s.apply({'firing_id': f'g{k}', 'alert_id': a['alert_id'], 'values': {}}, _star, now=when + timedelta(minutes=9 + k / 10))
        assert app.get('/api/v1/alerts/log').json()['events'][0]['sent']['email'] == 'sent'
    # a plan that no longer holds alerts: logged, nothing sent
    s.apply({'firing_id': 'g9', 'alert_id': a['alert_id'], 'values': {}}, lambda key: _P(alerts=False), now=when + timedelta(minutes=11))
    assert app.get('/api/v1/alerts/log').json()['events'][0]['sent'] == {'toast': 'plan_ended', 'browser': 'plan_ended', 'email': 'plan_ended'}


def test_an_alert_reads_only_items_the_account_holds(app, store, monkeypatch):
    """ERRORS M1415: the alerts API checks each catalog item of the conditions, as the Screener's and the Backtest's do: a
    direct request on an item outside the plan is refused before the worker reads it, a change or a resume too, and what
    an alert made before the plan changed fires is logged and not sent."""
    flow = {'kind': 'test', 'test': {'kind': 'value', 'metric': {'kind': 'transform', 'fn': 'change', 'args': {'bars': 1},
                                                                 'of': {'kind': 'flow', 'metric': 'FL24', 'output': 'value'}}, 'op': 'gt', 'value': 0}}
    kept = app.post('/api/v1/alerts', headers=app.h, json=alert(conditions=[RSI_CROSS, flow])).json()
    assert kept['status'] == 'active'
    held = {'indicator': ['I13'], 'flow_indicator': [], 'candle_pattern': [], 'screener_metric': [], 'timeframe': []}
    monkeypatch.setattr(A.allow, 'allow_of', lambda p, worker: held)
    asked = len(app.calls)
    path = 'conditions[1].test.metric.of.metric'
    for send in (lambda: app.post('/api/v1/alerts', headers=app.h, json=alert(conditions=[RSI_CROSS, flow])),
                 lambda: app.patch(f'/api/v1/alerts/{kept["alert_id"]}', headers=app.h, json={'conditions': [RSI_CROSS, flow]}),
                 lambda: app.patch(f'/api/v1/alerts/{kept["alert_id"]}', headers=app.h, json={'status': 'active'})):
        r = send()
        assert r.status_code == 403, r.text
        e = r.json()['error']
        assert (e['code'], e['field'], e['details']['id'], e['details']['capability']) == ('CAPABILITY_REQUIRED', path, 'FL24', 'terminal.flow_indicator:FL24')
        assert e['message'].startswith(f'{path}: the Flow indicator FL24 is not included in your plan. To keep the alert')
    assert len(app.calls) == asked, 'the worker is not asked'
    drawing = {**ON_LINE, 'subject': {'kind': 'indicator', 'indicator': 'I01'}}
    assert app.post('/api/v1/alerts', headers=app.h, json=alert(conditions=[drawing])).json()['error']['field'] == 'conditions[0].subject.indicator'
    # what the plan holds is made; renaming or pausing the one it no longer holds stays possible
    assert app.post('/api/v1/alerts', headers=app.h, json=alert()).status_code == 201
    assert app.patch(f'/api/v1/alerts/{kept["alert_id"]}', headers=app.h, json={'name': 'kept'}).status_code == 200
    # its firing: in the log, nothing sent; one that waited for its schedule likewise
    s = A.AlertStore(store, 'beta')
    s.apply({'firing_id': 'p1', 'alert_id': kept['alert_id'], 'values': {}}, _star)
    assert app.get('/api/v1/alerts/log').json()['events'][0]['sent'] == {'toast': 'plan_item', 'browser': 'plan_item', 'email': 'plan_item'}


def test_a_firing_for_a_bar_closed_over_an_hour_before_goes_to_the_log_only(app, store):
    # UD330 3A, CONTRACT.md 2.3: the worker caught up after a restart; nothing is sent, no email queued
    s = A.AlertStore(store, 'beta')
    with store.connect() as c:
        c.execute("UPDATE edge_bff.users SET email='owner@example.com' WHERE owner_key=(SELECT owner_key FROM edge_bff.users ORDER BY user_id LIMIT 1)")
        c.execute('DELETE FROM edge_bff.email_outbox')
    a = app.post('/api/v1/alerts', headers=app.h, json=alert()).json()
    assert s.apply({'firing_id': 'old-bar', 'alert_id': a['alert_id'], 'bar_time': '2026-12-17T09:05', 'late': True, 'log_only': True,
                    'values': {}}, _star) is not None
    e = app.get('/api/v1/alerts/log').json()['events'][0]
    assert e['late'] is True and e['sent'] == {'toast': 'too_late', 'browser': 'too_late', 'email': 'too_late'}
    assert e['data_words'] == '1D bar of Thu 17 Dec · late'
    with store.connect() as c:
        assert c.execute("SELECT count(*) AS n FROM edge_bff.email_outbox WHERE purpose='alert'").fetchone()['n'] == 0


def test_the_loop_hands_the_feed_when_it_changed_applies_firings_and_acknowledges_them(app, settings, store):
    app.put('/api/v1/terminal/drawings/BBRI/chart', headers=app.h, json={'drawings': [LINE]})
    a = app.post('/api/v1/alerts', headers=app.h, json=alert(conditions=[ON_LINE], notify={**NOTIFY, 'email': False})).json()
    seen = []

    class Client:
        def exchange(self, site, alerts, version, acks):
            seen.append((alerts, list(acks)))
            if len(seen) == 1:
                return {'firings': [{'firing_id': 'L1', 'alert_id': a['alert_id'], 'values': {'close': 61}}],
                        'states': {a['alert_id']: {'last_bar': '2026-12-17'}}}
            return {'firings': []}
    loop = A.AlertLoop(settings, A.AlertStore(store, 'beta'), Client(), _star)
    loop.once()
    loop.once()
    first, second = seen
    assert first[0] and first[0][0]['alert_id'] == a['alert_id'] and first[0][0]['conditions'][0]['geometry'] == LINE
    assert second == (None, ['L1'])                    # unchanged feed: not handed again; the firing acknowledged
    assert len(app.get('/api/v1/alerts/log').json()['events']) == 1
    with store.connect() as c:
        assert c.execute('SELECT state FROM edge_bff.alerts WHERE alert_id=%s', (a['alert_id'],)).fetchone()['state'] == {'last_bar': '2026-12-17'}
    # an expired alert stops and leaves the feed
    with store.connect() as c:
        c.execute("UPDATE edge_bff.alerts SET expires_at=now()-interval '1 minute'")
    loop.once()
    assert app.get(f'/api/v1/alerts/{a["alert_id"]}').json()['status'] == 'expired' and seen[-1][0] == []


def test_r2_L06_the_loop_takes_every_waiting_page_at_once(app, settings, store):
    # check round r2 L-06: the worker says `more` while more firings wait than one answer carries; edge-bff asks again at once
    # with the acks of the page it applied, not one page every ALERT_EXCHANGE_SECONDS
    import asyncio
    a = app.post('/api/v1/alerts', headers=app.h, json=alert(notify={**NOTIFY, 'email': False})).json()
    seen = []

    class Client:
        def exchange(self, site, alerts, version, acks):
            seen.append(list(acks))
            k = len(seen)
            if k <= 3:
                return {'firings': [{'firing_id': f'P{k}', 'alert_id': a['alert_id'], 'values': {'close': 61}}], 'more': k < 3}
            return {'firings': []}
    loop = A.AlertLoop(settings, A.AlertStore(store, 'beta'), Client(), _star)
    assert loop.boot_wait == A.PAGE_SEEN_SECONDS          # r2 D-04: after a start the pages mark before the first exchange
    loop.boot_wait = 0

    async def one_tick():
        task = asyncio.create_task(loop.run())
        for _ in range(100):
            await asyncio.sleep(0.02)
            if len(seen) >= 3:
                break
        loop.stop()
        await task
    asyncio.run(one_tick())
    assert seen[:3] == [[], ['P1'], ['P2']]           # three pages in a row, each with the acks of the one before
    assert len(app.get('/api/v1/alerts/log').json()['events']) == 3


def test_settings_and_their_refusals(app):
    r = app.put('/api/v1/alerts/settings', headers=app.h, json={'schedule': {'mode': 'market_hours'}, 'panel': 'watchlist'})
    assert r.status_code == 200 and r.json()['settings'] == {'schedule': {'mode': 'market_hours'}, 'panel': 'watchlist'}
    assert app.put('/api/v1/alerts/settings', headers=app.h, json={'panel': 'news'}).status_code == 422
    assert app.put('/api/v1/alerts/settings', headers=app.h, json={'schedule': {'mode': 'custom', 'days': [1], 'from': '16:00', 'to': '09:00'}}).json()['error']['field'] == 'schedule.to'
    assert app.get('/api/v1/alerts/settings').json()['settings']['panel'] == 'watchlist'


def test_without_the_worker_nothing_is_made(settings, store):
    with TestClient(create_app(settings, store, FakeOrc())) as c:
        r = c.post('/api/v1/auth/sign-in', headers=ORIGIN, json={'login': 'owner', 'password': 'local-test-password'})
        h = {**ORIGIN, 'X-CSRF-Token': r.json()['csrf_token']}
        r = c.post('/api/v1/alerts', headers=h, json=alert())
        assert r.status_code == 503 and r.json()['error']['code'] == 'ALERTS_NOT_READY'


def test_the_log_is_purged_after_90_days(app, store):
    s = A.AlertStore(store, 'beta')
    a = app.post('/api/v1/alerts', headers=app.h, json=alert(notify={**NOTIFY, 'email': False})).json()
    s.apply({'firing_id': 'old', 'alert_id': a['alert_id'], 'values': {}}, _star, now=datetime.now(timezone.utc) - timedelta(days=91))
    s.apply({'firing_id': 'new', 'alert_id': a['alert_id'], 'values': {}}, _star)
    with store.connect() as c:
        assert A.purge_alert_events(c, 100) == 1
        assert [r['firing_id'] for r in c.execute('SELECT firing_id FROM edge_bff.alert_events').fetchall()] == ['new']


def test_the_data_a_firing_read_is_worded_once_for_every_notice():
    """ERRORS M847 (the design system: every figure says the date of its data; ALERTS_MOCKUP box 10): the toast, the browser
    notification, the email and the Log say which data a firing read, in the same words (app/alerts.py data_words)."""
    from datetime import date
    assert A.data_words('1D', None, '2026-12-16', False) == 'Broker data of Wed 16 Dec'
    assert A.data_words('1D', None, date(2026, 12, 16), True) == 'Broker data of Wed 16 Dec · late'
    # UD343 (the mockup's words): a daily or longer bar by its day; an intraday bar by its time on the day it fired, by its
    # day and time otherwise
    fired = datetime(2026, 12, 17, 3, 30, tzinfo=timezone.utc)                       # 10:30 WIB, Thursday 17 Dec
    assert A.data_words('15m', '2026-12-17 10:30', None, False, fired) == '15m bar of 10:30'
    assert A.data_words('15m', '2026-12-09T10:15', None, False, fired) == '15m bar of Wed 09 Dec, 10:15'
    assert A.data_words('1D', '2026-12-16', None, False, fired) == '1D bar of Wed 16 Dec'
    assert A.data_words('1h', None, None, True) == 'late' and A.data_words('1h', None, None, False) == ''
    mail = A.alert_email({'name': 'BBCA trend line break', 'ticker': 'BBCA', 'timeframe': '15m', 'trigger': 'bar'}, 'BBCA crossed the line at 9,875',
                         fired, '2026-12-17 10:30', None, False, {'close': 9875, 'target': 9860}, 'https://edge.example')
    # ALERTS_MOCKUP box 10: what it read in a table, a button to the Terminal on the ticker
    for line in ('Close: 9,875', 'Compared with: 9,860', 'Data: 15m bar of 10:30', 'Trigger: Once per bar',
                 'Open in Terminal: https://edge.example/terminal?s=BBCA'):
        assert line in mail['text'], (line, mail['text'])
    # ERRORS I2-13: no row repeats the name (the heading), the rows one under another, the table not inside a paragraph
    assert 'Condition: ' not in mail['text'] and 'Close: 9,875\nCompared with: 9,860\n' in mail['text']
    assert '<p style="margin:0 0 14px"><table' not in mail['html'] and '<div style="margin:0 0 14px"><table' in mail['html']
    assert '<table' in mail['html'] and 'href="https://edge.example/terminal?s=BBCA"' in mail['html'] and '>Open in Terminal</a>' in mail['html']
    flow = A.alert_email({'name': 'Net crossing', 'ticker': 'BBCA', 'timeframe': '1D', 'trigger': 'bar'}, 'Net % 13.4% crossed 12.7%',
                         datetime(2026, 12, 17, 10, 30, tzinfo=timezone.utc), None, '2026-12-16', False)
    assert 'Data: Broker data of Wed 16 Dec' in flow['text'] and 'Open in Terminal' not in flow['text']   # no address, no link


def test_an_alert_with_its_own_schedule_follows_it_and_one_without_follows_the_account(app, store):
    """UD343 (ALERTS_MOCKUP box 8): an alert's notifications may carry their own schedule; without one, the account's decides."""
    s = A.AlertStore(store, 'beta')
    night = {'mode': 'custom', 'days': [1, 2, 3, 4, 5, 6, 7], 'from': '00:00', 'to': '00:01'}
    own = app.post('/api/v1/alerts', headers=app.h, json=alert(notify={**NOTIFY, 'email': False, 'schedule': night})).json()
    assert own['notify']['schedule'] == night
    bad = app.post('/api/v1/alerts', headers=app.h, json=alert(notify={**NOTIFY, 'schedule': {'mode': 'sometimes'}}))
    assert bad.status_code == 422 and bad.json()['error']['field'] == 'notify.schedule.mode', bad.text
    plain = app.post('/api/v1/alerts', headers=app.h, json=alert(notify={**NOTIFY, 'email': False})).json()
    assert 'schedule' not in plain['notify']
    noon = datetime(2026, 12, 17, 5, 0, tzinfo=timezone.utc)                         # 12:00 WIB
    assert s.apply({'firing_id': 'own-1', 'alert_id': own['alert_id'], 'values': {}}, _star, noon) is not None
    assert s.apply({'firing_id': 'plain-1', 'alert_id': plain['alert_id'], 'values': {}}, _star, noon) is not None
    sent = {e['alert_id']: e['sent'] for e in app.get('/api/v1/alerts/log').json()['events']}
    assert sent[own['alert_id']]['toast'] == 'muted_schedule'                         # its own night-only schedule
    assert sent[plain['alert_id']]['toast'] == 'sent'                                 # the account's 24/7


def test_the_list_names_the_kind_of_each_drawing_an_alert_reads(app, store):
    """UD343 (the Alerts page writes "Close Crossing trend line"): the list gives each drawing condition's kind."""
    from psycopg.types.json import Jsonb
    app.post('/api/v1/alerts', headers=app.h, json=alert())                          # an alert first: the owner's key
    o = owner(store)
    with store.connect() as c:
        c.execute("INSERT INTO edge_bff.terminal_drawings(owner_key, ticker, set_id, drawings, schema_version) VALUES (%s, 'BBRI', 'chart', %s, 1) "
                  "ON CONFLICT (owner_key, ticker, set_id) DO UPDATE SET drawings = EXCLUDED.drawings",
                  (o, Jsonb([{'id': 'dw_1', 'kind': 'trend-line', 'points': [{'time': '2026-12-01', 'price': 4000}, {'time': '2026-12-10', 'price': 4100}]}])))
        cond = {'kind': 'drawing', 'subject': {'kind': 'price', 'field': 'close'}, 'op': 'crosses', 'drawing': {'set_id': 'chart', 'drawing_id': 'dw_1'}}
        c.execute("INSERT INTO edge_bff.alerts(alert_id, owner_key, site, name, ticker, timeframe, conditions, trigger, notify) "
                  "VALUES (%s,%s,'beta','line','BBRI','1D',%s,'bar',%s)", ('a_' + 'd' * 20, o, Jsonb([cond]), Jsonb(NOTIFY)))
    got = next(a for a in app.get('/api/v1/alerts').json()['alerts'] if a['alert_id'] == 'a_' + 'd' * 20)
    assert got['drawing_kinds'] == {'chart/dw_1': 'trend-line'}


def test_a_plain_edit_keeps_the_state_and_a_stopped_alert_stays_stopped(app, store):
    # ERRORS I-01 (the 21-item check of 2026-12-17): the Terminal's Save sends the whole form; only what changes counts
    a = app.post('/api/v1/alerts', headers=app.h, json=alert(trigger='once')).json()
    with store.connect() as c:
        c.execute("UPDATE edge_bff.alerts SET status='triggered', state='{\"v\": 1, \"fired\": \"2026-12-17\"}' WHERE alert_id=%s", (a['alert_id'],))
    got = app.patch(f'/api/v1/alerts/{a["alert_id"]}', headers=app.h, json={'name': 'Renamed', 'trigger': 'once', 'expires_at': None,
                                                                            'notify': {**NOTIFY, 'sound': 'bell'}, 'revision': a['revision']})
    assert got.status_code == 200, got.text
    assert got.json()['status'] == 'triggered' and got.json()['name'] == 'Renamed'
    with store.connect() as c:
        assert c.execute('SELECT state FROM edge_bff.alerts WHERE alert_id=%s', (a['alert_id'],)).fetchone()['state'] == {'v': 1, 'fired': '2026-12-17'}
    # ERRORS E2-04: new conditions alone (the Terminal following a pane's settings) do not run a stopped alert again
    cond = {**RSI_CROSS, 'test': {**RSI_CROSS['test'], 'signal': {**RSI_CROSS['test']['signal'], 'rhs': {'value': 60}}}}
    moved = app.patch(f'/api/v1/alerts/{a["alert_id"]}', headers=app.h, json={'conditions': [cond], 'revision': got.json()['revision']}).json()
    assert moved['status'] == 'triggered'
    again = app.patch(f'/api/v1/alerts/{a["alert_id"]}', headers=app.h, json={'trigger': 'bar', 'revision': moved['revision']}).json()
    assert again['status'] == 'active'                                   # a real change runs it again, afresh
    with store.connect() as c:
        assert c.execute('SELECT state FROM edge_bff.alerts WHERE alert_id=%s', (a['alert_id'],)).fetchone()['state'].keys() == {'v', 'arm'}      # afresh, under an arm of its own (M1763)


def test_a_firing_is_dated_when_read_and_one_that_waited_is_late_or_logged_only(app, store):
    # ERRORS D-03: dated by the worker's detected_at; T-04: a log-only firing leaves a "once only" alert on
    s = A.AlertStore(store, 'beta')
    a = app.post('/api/v1/alerts', headers=app.h, json=alert(trigger='once', notify={**NOTIFY, 'email': False})).json()
    now = datetime.now(timezone.utc)
    s.apply({'firing_id': 'w1', 'alert_id': a['alert_id'], 'values': {}, 'detected_at': (now - timedelta(minutes=20)).timestamp() * 1000}, _star, now=now)
    e = app.get('/api/v1/alerts/log').json()['events'][0]
    assert e['late'] is True and abs(datetime.fromisoformat(e['fired_at']) - (now - timedelta(minutes=20))) < timedelta(seconds=2)
    assert app.get(f'/api/v1/alerts/{a["alert_id"]}').json()['status'] == 'triggered'
    b = app.post('/api/v1/alerts', headers=app.h, json=alert(trigger='once', notify={**NOTIFY, 'email': False})).json()
    s.apply({'firing_id': 'w2', 'alert_id': b['alert_id'], 'values': {}, 'detected_at': (now - timedelta(hours=2)).timestamp() * 1000}, _star, now=now)
    e = next(x for x in app.get('/api/v1/alerts/log').json()['events'] if x['alert_id'] == b['alert_id'])
    assert e['sent'] == {'toast': 'too_late', 'browser': 'too_late'}
    assert app.get(f'/api/v1/alerts/{b["alert_id"]}').json()['status'] == 'active'


def test_r2_d01_the_stream_shows_a_firing_by_the_window_it_was_delivered_by(app, store, monkeypatch):
    # check round r2 D-01: a firing read 15 minutes before it is applied (a worker restart, an edge-bff outage) is sent and
    # spends a once alert, so the stream tells the shell to show it; one past the hour is logged only and shown to nobody.
    # The shell had judged by 10 minutes of its own and dropped the first.
    s = A.AlertStore(store, 'beta')
    monkeypatch.setattr(A, 'page_open', lambda owner: True)
    now = datetime.now(timezone.utc)
    a = app.post('/api/v1/alerts', headers=app.h, json=alert(trigger='once', notify={**NOTIFY, 'email': False})).json()
    s.apply({'firing_id': 'd1', 'alert_id': a['alert_id'], 'values': {}, 'detected_at': (now - timedelta(minutes=15)).timestamp() * 1000}, _star, now=now)
    e = next(x for x in app.get('/api/v1/alerts/log').json()['events'] if x['alert_id'] == a['alert_id'])
    assert e['sent'] == {'toast': 'sent', 'browser': 'sent'} and e['late'] is True
    assert app.get(f'/api/v1/alerts/{a["alert_id"]}').json()['status'] == 'triggered'
    with store.connect() as c:
        row = c.execute('SELECT * FROM edge_bff.alert_events WHERE firing_id=%s', ('d1',)).fetchone()
    assert A.event_of(row, now)['show'] is True
    assert A.event_of(row, now + timedelta(minutes=44))['show'] is True
    assert A.event_of(row, now + timedelta(minutes=46))['show'] is False      # a tab back after the hour: the dot only
    assert 'show' not in A.event_of(row)                                       # the Log's rows carry no such mark
    assert A.deliverable(now - timedelta(seconds=A.LOG_ONLY_SECONDS), now) and not A.deliverable(now - timedelta(seconds=A.LOG_ONLY_SECONDS + 1), now)


def test_a_firing_not_applied_is_handed_again_and_dropped_only_after_tries(app, settings, store, monkeypatch):
    # ERRORS D-01: a database hiccup loses nothing: no acknowledgement until it is applied (or failed FIRING_TRIES times)
    a = app.post('/api/v1/alerts', headers=app.h, json=alert(notify={**NOTIFY, 'email': False})).json()
    seen, fails = [], {'n': 1}

    class Client:
        def exchange(self, site, alerts, version, acks):
            seen.append(list(acks))
            return {'firings': [{'firing_id': 'H1', 'alert_id': a['alert_id'], 'values': {}}]}
    store_ = A.AlertStore(store, 'beta')
    real = store_.apply

    def flaky(*x, **k):
        if fails['n']:
            fails['n'] -= 1
            raise RuntimeError('hiccup')
        return real(*x, **k)
    monkeypatch.setattr(store_, 'apply', flaky)
    loop = A.AlertLoop(settings, store_, Client(), _star)
    loop.once(); loop.once(); loop.once()
    assert seen == [[], [], ['H1']]                      # not acknowledged after the failure; applied the second time
    assert len(app.get('/api/v1/alerts/log').json()['events']) == 1
    fails['n'] = 99
    seen.clear()
    for _ in range(A.FIRING_TRIES + 1):
        loop.once()
    assert ['H1'] in seen                                # dropped (acknowledged) after FIRING_TRIES failures in a row


def test_the_log_counts_calendar_days_in_wib_pages_and_its_csv_is_safe(app, store):
    # ERRORS P-07: "Today" starts at 00:00 WIB; P-02: a page with the period's total and whether older rows follow;
    # P-11: the CSV follows the ticker and a cell a spreadsheet reads as a formula starts with '
    noon = datetime(2026, 12, 17, 5, 0, tzinfo=timezone.utc)                      # 12:00 WIB
    assert A.AlertStore.since(1, noon) == datetime(2026, 12, 17, 0, 0, tzinfo=A.WIB)
    assert A.AlertStore.since(7, noon) == datetime(2026, 12, 11, 0, 0, tzinfo=A.WIB)
    s = A.AlertStore(store, 'beta')
    a = app.post('/api/v1/alerts', headers=app.h, json=alert(name='=HYPERLINK("x")', notify={**NOTIFY, 'email': False})).json()
    now = datetime.now(timezone.utc)
    for k in range(3):
        s.apply({'firing_id': f'p{k}', 'alert_id': a['alert_id'], 'values': {}}, _star, now=now - timedelta(minutes=k))
    got = app.get('/api/v1/alerts/log?days=1').json()
    assert got['total'] == 3 and got['more'] is False and len(got['events']) == 3
    older = app.get(f'/api/v1/alerts/log?days=1&before={min(e["event_id"] for e in got["events"][:2])}').json()['events']
    assert len(older) == 1
    csv_text = app.get('/api/v1/alerts/log.csv?days=1&ticker=BBRI').text
    assert '\'=HYPERLINK' in csv_text and csv_text.count('\n') == 4
    assert app.get('/api/v1/alerts/log.csv?days=1&ticker=AAAQ').text.count('\n') == 1
    assert app.get('/api/v1/alerts/log.csv?days=1&ticker=bad!').status_code == 422
    # ERRORS P2-08: the Log page's search goes with the CSV (name, ticker, message; case not counted)
    assert app.get('/api/v1/alerts/log.csv?days=1&q=hyperlink').text.count('\n') == 4
    assert app.get('/api/v1/alerts/log.csv?days=1&q=nothing-like-it').text.count('\n') == 1
    assert app.get('/api/v1/alerts/log.csv?days=1&q=' + 'x' * 101).status_code == 422


def test_without_an_edge_page_open_a_toast_is_not_sent_and_a_once_alert_reads_on(app, store, monkeypatch):
    # ERRORS D2-04, D2-05 (the re-check of 2026-12-18): no page with the stream open: toast and browser are "no_page" and a
    # once alert is not spent (UD346 B); one whose only channel can never send (an email with no address) stops
    s = A.AlertStore(store, 'beta')
    monkeypatch.setattr(A, 'page_open', lambda owner, now=None: False)
    a = app.post('/api/v1/alerts', headers=app.h, json=alert(trigger='once', notify={**NOTIFY, 'email': False})).json()
    s.apply({'firing_id': 'np1', 'alert_id': a['alert_id'], 'values': {}}, _star)
    e = app.get('/api/v1/alerts/log').json()['events'][0]
    assert e['sent'] == {'toast': 'no_page', 'browser': 'no_page'}
    assert app.get(f'/api/v1/alerts/{a["alert_id"]}').json()['status'] == 'active'
    with store.connect() as c:
        c.execute("UPDATE edge_bff.users SET email=NULL")
    b = app.post('/api/v1/alerts', headers=app.h, json=alert(trigger='once', notify={'toast': False, 'browser': False, 'email': True, 'sound': None})).json()
    s.apply({'firing_id': 'np2', 'alert_id': b['alert_id'], 'values': {}}, _star)
    assert app.get(f'/api/v1/alerts/{b["alert_id"]}').json()['status'] == 'triggered'
    # the page marks itself while its stream is open
    monkeypatch.undo()
    A._pages_seen['someone'] = time.monotonic()
    assert A.page_open('someone') and not A.page_open('nobody')


def test_r2_d02_a_schedule_takes_its_end_minute_whole():
    # check round r2 D-02: a schedule to 16:30 holds 16:30:08 (the day's closing bar is read seconds after 16:30:00); the
    # minute after it does not. The same for the market hours' end (17:15) and a start minute.
    wib = lambda h, mi, se=0: datetime(2026, 12, 17, h, mi, se, tzinfo=A.WIB)          # a Thursday
    custom = {'schedule': {'mode': 'custom', 'days': [1, 2, 3, 4, 5], 'from': '09:00', 'to': '16:30'}}
    assert A.in_schedule(custom, wib(16, 30, 8)) and A.in_schedule(custom, wib(16, 30, 59)) and A.in_schedule(custom, wib(9, 0, 0))
    assert not A.in_schedule(custom, wib(16, 31, 0)) and not A.in_schedule(custom, wib(8, 59, 59))
    market = {'schedule': {'mode': 'market_hours'}}
    assert A.in_schedule(market, wib(17, 15, 40)) and not A.in_schedule(market, wib(17, 16, 0))


def test_r2_d06_an_alert_email_that_ends_unsent_turns_its_log_row(app, store):
    # check round r2 D-06: "sent" for an email meant queued; when its outbox row fails after the last try (or is
    # suppressed), the firing's Log row says so; other emails and other firings are left alone
    from app import mailer
    s = A.AlertStore(store, 'beta')
    with store.connect() as c:
        c.execute("UPDATE edge_bff.users SET email='owner@example.com' WHERE owner_key=(SELECT owner_key FROM edge_bff.users ORDER BY user_id LIMIT 1)")
    a = app.post('/api/v1/alerts', headers=app.h, json=alert(trigger='bar', notify={**NOTIFY, 'email': True})).json()
    now = datetime.now(timezone.utc)
    s.apply({'firing_id': 'm1', 'alert_id': a['alert_id'], 'values': {}, 'detected_at': now.timestamp() * 1000}, _star, now=now)
    with store.connect() as c:
        ev = c.execute('SELECT sent FROM edge_bff.alert_events WHERE firing_id=%s', ('m1',)).fetchone()['sent']
    assert ev['email'] == 'sent'                                         # queued
    out = mailer.OutboxStore(store)
    for _ in range(len(mailer.BACKOFF_SECONDS) + 1):
        with store.connect() as c:
            c.execute("UPDATE edge_bff.email_outbox SET next_at=now() WHERE purpose='alert' AND status='pending'")
        row = out.claim()
        assert row is not None and row['purpose'] == 'alert'
        out.failed(row)
    with store.connect() as c:
        assert c.execute("SELECT status FROM edge_bff.email_outbox WHERE purpose='alert'").fetchone()['status'] == 'failed'
        ev = c.execute('SELECT sent FROM edge_bff.alert_events WHERE firing_id=%s', ('m1',)).fetchone()['sent']
    assert ev['email'] == 'email_failed' and ev['toast'] in ('sent', 'no_page')
    # a key that is not an alert's, or a firing whose email went, is not touched
    with store.connect() as c:
        A.alert_email_unsent(c, 'ticket:abc', 'failed')
        A.alert_email_unsent(c, 'alert:a_x:hash:not-a-time', 'failed')


def test_r2_e04_a_state_from_before_an_edit_is_not_saved_onto_the_edited_alert(app, store):
    # check round r2 E-04: the worker's state (and a firing's) read under the old definition, brought by an exchange that
    # began before the person edited the alert, is not saved onto it: it keeps the state its edit set
    s = A.AlertStore(store, 'beta')
    a = app.post('/api/v1/alerts', headers=app.h, json=alert(trigger='bar', notify={**NOTIFY, 'email': False})).json()
    started = s.db_now()
    moved = app.patch(f'/api/v1/alerts/{a["alert_id"]}', headers=app.h, json={'trigger': 'bar_close', 'revision': a['revision']})
    assert moved.status_code == 200, moved.text
    assert s.save_states({a['alert_id']: {'v': 1, 'seen': '2026-12-17'}}, since=started) == 0
    now = datetime.now(timezone.utc)
    s.apply({'firing_id': 'e4', 'alert_id': a['alert_id'], 'values': {}, 'detected_at': now.timestamp() * 1000,
             'state': {'v': 1, 'seen': '2026-12-17', 'fired': '2026-12-17'}}, _star, now=now, since=started)
    with store.connect() as c:
        assert c.execute('SELECT state FROM edge_bff.alerts WHERE alert_id=%s', (a['alert_id'],)).fetchone()['state'].keys() == {'v', 'arm'}      # afresh, under an arm of its own (M1763)
    # an exchange that began after the edit saves as before
    assert s.save_states({a['alert_id']: {'v': 1, 'seen': '2026-12-18'}}, since=s.db_now()) == 1
    assert s.save_states({a['alert_id']: {'v': 1, 'seen': '2026-12-18'}}) == 1


def test_r2_d04_after_a_start_the_loop_waits_for_the_pages_before_its_first_exchange(settings, store):
    import asyncio
    # check round r2 D-04: a firing waiting in the worker when edge-bff starts was applied before any tab had reconnected,
    # so it was "no_page" though a tab was open; the first exchange now waits for the pages to mark (PAGE_SEEN_SECONDS)
    calls = []

    class Client:
        def exchange(self, site, alerts, version, acks):
            calls.append(time.monotonic())
            return {'firings': []}
    loop = A.AlertLoop(settings, A.AlertStore(store, 'beta'), Client(), _star)
    loop.boot_wait = 0.3

    async def run():
        t0 = time.monotonic()
        task = asyncio.create_task(loop.run())
        await asyncio.sleep(0.15)
        assert not calls, 'no exchange before the pages had time to mark'
        for _ in range(100):
            await asyncio.sleep(0.02)
            if calls:
                break
        loop.stop()
        await task
        assert calls and calls[0] - t0 >= 0.3
    asyncio.run(run())


def test_ud467_next_open_of_market_hours_and_a_custom_window():
    # UD467 (the user 2026-12-19: "A: dikirim saat bursa buka keesokan harinya"; Custom: "Pilihan 1, Custom ikut aturan A")
    wib = lambda d, h, mi, se=0: datetime(2026, 12, d, h, mi, se, tzinfo=A.WIB)        # Dec 2026: Fri 18, Sat 19, Mon 21
    market = {'schedule': {'mode': 'market_hours'}}
    assert A.next_open(market, wib(18, 19, 5)) == wib(21, 8, 45)                          # Friday evening -> Monday 08:45
    assert A.next_open(market, wib(17, 19, 5)) == wib(18, 8, 45)                          # Thursday evening -> Friday 08:45
    assert A.next_open(market, wib(21, 7, 0)) == wib(21, 8, 45)                           # Monday before the open: that day
    assert A.next_open(market, wib(21, 10, 0)) == wib(21, 10, 0)                          # inside: at once
    custom = {'schedule': {'mode': 'custom', 'days': [2, 4], 'from': '09:00', 'to': '12:00'}}
    assert A.next_open(custom, wib(17, 19, 5)) == wib(22, 9, 0)                           # Thu evening -> Tue 09:00
    assert A.next_open(custom, wib(22, 8, 0)) == wib(22, 9, 0)
    assert A.next_open({}, wib(18, 23, 0)) == wib(18, 23, 0)                              # 24/7: always open


def test_ud467_a_flow_firing_out_of_the_schedule_is_held_and_sent_when_it_opens(app, store, monkeypatch):
    # check round r2 D-03: a firing that read broker data in the evening, under Market hours, is held (logged now, its
    # channels `deferred`), not sent to the page's stream, and sent at the next opening: toast and browser to an open page,
    # the email queued, a "once only" alert spent then; a price firing out of the schedule stays muted
    with store.connect() as c:
        c.execute("UPDATE edge_bff.users SET email='owner@example.com' WHERE owner_key=(SELECT owner_key FROM edge_bff.users ORDER BY user_id LIMIT 1)")
    app.put('/api/v1/alerts/settings', headers=app.h, json={'schedule': {'mode': 'market_hours'}})
    s = A.AlertStore(store, 'beta')
    wib = lambda d, h, mi: datetime(2026, 12, d, h, mi, tzinfo=A.WIB)
    a = app.post('/api/v1/alerts', headers=app.h, json=alert(trigger='once')).json()
    evening = wib(18, 19, 5)                                                      # Friday, after the broker data
    s.apply({'firing_id': 'h1', 'alert_id': a['alert_id'], 'data_date': '2026-12-18', 'values': {'close': 4600},
             'detected_at': evening.timestamp() * 1000}, _star, now=evening)
    with store.connect() as c:
        row = c.execute('SELECT * FROM edge_bff.alert_events WHERE firing_id=%s', ('h1',)).fetchone()
        owner = row['owner_key']
    assert row['sent'] == {'toast': 'deferred', 'browser': 'deferred', 'email': 'deferred'}
    assert row['deliver_at'] == wib(21, 8, 45)
    assert app.get(f'/api/v1/alerts/{a["alert_id"]}').json()['status'] == 'active'        # held: not spent yet
    assert s.events_after(owner, 0) == []                                                 # not on the page's stream yet
    with store.connect() as c:
        assert c.execute("SELECT count(*) AS n FROM edge_bff.email_outbox WHERE purpose='alert'").fetchone()['n'] == 0
    # a price firing out of the schedule: muted, as before
    b = app.post('/api/v1/alerts', headers=app.h, json=alert(trigger='bar')).json()
    s.apply({'firing_id': 'p1', 'alert_id': b['alert_id'], 'bar_time': '2026-12-18', 'values': {'close': 4600},
             'detected_at': evening.timestamp() * 1000}, _star, now=evening)
    with store.connect() as c:
        p1 = c.execute('SELECT sent, deliver_at FROM edge_bff.alert_events WHERE firing_id=%s', ('p1',)).fetchone()
    assert p1['sent'] == {'toast': 'muted_schedule', 'browser': 'muted_schedule', 'email': 'muted_schedule'} and p1['deliver_at'] is None
    # Monday 08:44: nothing yet; 08:45: sent
    assert s.deliver_due(_star, now=wib(21, 8, 44)) == 0
    assert s.deliver_due(_star, now=wib(21, 8, 45)) == 1
    with store.connect() as c:
        sent = c.execute('SELECT * FROM edge_bff.alert_events WHERE firing_id=%s', ('h1',)).fetchone()
        assert c.execute("SELECT count(*) AS n FROM edge_bff.email_outbox WHERE purpose='alert'").fetchone()['n'] == 1
    assert sent['sent'] == {'toast': 'sent', 'browser': 'sent', 'email': 'sent'}
    assert sent['event_id'] > row['event_id'] and sent['deliver_at'] == wib(21, 8, 45)      # a new id: the stream sends it now
    got = {r['event_id']: r for r in s.events_after(owner, 0)}
    assert sent['event_id'] in got and row['event_id'] not in got                        # (the muted price row is there too)
    assert A.event_of(got[sent['event_id']], wib(21, 8, 50))['show'] is True             # within the hour from its sending
    assert app.get(f'/api/v1/alerts/{a["alert_id"]}').json()['status'] == 'triggered'     # spent when it reached the person
    assert s.deliver_due(_star, now=wib(21, 9, 0)) == 0                                   # sent once


def test_ud467_a_held_firing_whose_alert_stopped_or_whose_custom_window_moved(app, store, monkeypatch):
    s = A.AlertStore(store, 'beta')
    wib = lambda d, h, mi: datetime(2026, 12, d, h, mi, tzinfo=A.WIB)
    custom = {'mode': 'custom', 'days': [1, 2, 3, 4, 5], 'from': '09:00', 'to': '12:00'}
    a = app.post('/api/v1/alerts', headers=app.h, json=alert(trigger='bar', notify={**NOTIFY, 'email': False, 'schedule': custom})).json()
    evening = wib(17, 19, 5)                                                              # Thursday evening
    s.apply({'firing_id': 'c1', 'alert_id': a['alert_id'], 'data_date': '2026-12-17', 'values': {},
             'detected_at': evening.timestamp() * 1000}, _star, now=evening)
    with store.connect() as c:
        assert c.execute('SELECT deliver_at FROM edge_bff.alert_events WHERE firing_id=%s', ('c1',)).fetchone()['deliver_at'] == wib(18, 9, 0)
    # the person moves the alert's window to the afternoon before it opens: held to the new opening
    moved = app.patch(f'/api/v1/alerts/{a["alert_id"]}', headers=app.h, json={'notify': {**NOTIFY, 'email': False, 'schedule': {**custom, 'from': '13:00', 'to': '15:00'}}, 'revision': a['revision']}).json()
    assert s.deliver_due(_star, now=wib(18, 9, 0)) == 0
    with store.connect() as c:
        assert c.execute('SELECT deliver_at FROM edge_bff.alert_events WHERE firing_id=%s', ('c1',)).fetchone()['deliver_at'] == wib(18, 13, 0)
    # paused before then: not sent
    app.patch(f'/api/v1/alerts/{a["alert_id"]}', headers=app.h, json={'status': 'paused', 'revision': moved['revision']})
    assert s.deliver_due(_star, now=wib(18, 13, 0)) == 1
    with store.connect() as c:
        assert c.execute('SELECT sent FROM edge_bff.alert_events WHERE firing_id=%s', ('c1',)).fetchone()['sent'] == {'toast': 'stopped', 'browser': 'stopped'}


def test_a_firing_read_before_the_expiry_is_not_lost_when_the_alert_expires_meanwhile(app, store):
    # check round agents_20261226-all-r1 B10-F3 (ERRORS M1199): the expiry is written before a firing is handed over (up to one exchange),
    # and a firing held by its schedule waits past it: both fired in time and are sent; one read after the expiry is not
    s = A.AlertStore(store, 'beta')
    wib = lambda d, h, mi: datetime(2026, 12, d, h, mi, tzinfo=A.WIB)
    end = wib(17, 23, 59)
    def expired(a):
        with store.connect() as c:
            c.execute("UPDATE edge_bff.alerts SET expires_at=%s, status='expired' WHERE alert_id=%s", (end, a['alert_id']))
    sent = lambda fid: next((e['sent'] for e in store_rows(store) if e['firing_id'] == fid), None)
    fire = lambda fid, a, at, now, **more: s.apply({'firing_id': fid, 'alert_id': a['alert_id'], 'values': {}, 'detected_at': at.timestamp() * 1000, **more}, _star, now=now)
    a = app.post('/api/v1/alerts', headers=app.h, json=alert(trigger='bar', notify={**NOTIFY, 'email': False, 'schedule': {'mode': '24/7'}})).json()
    expired(a)
    assert fire('x1', a, end - timedelta(seconds=5), end + timedelta(seconds=5)) is not None and sent('x1') is not None
    assert fire('x2', a, end + timedelta(seconds=2), end + timedelta(seconds=5)) is None and sent('x2') is None
    # held to the next morning, after the alert's end
    custom = {'mode': 'custom', 'days': [1, 2, 3, 4, 5], 'from': '09:00', 'to': '12:00'}
    b = app.post('/api/v1/alerts', headers=app.h, json=alert(trigger='bar', notify={**NOTIFY, 'email': False, 'schedule': custom})).json()
    fire('x3', b, wib(17, 19, 5), wib(17, 19, 5), data_date='2026-12-17')
    assert set(sent('x3').values()) == {'deferred'}
    expired(b)
    assert s.deliver_due(_star, now=wib(18, 9, 0)) == 1 and not set(sent('x3').values()) & {'stopped', 'deferred'}
    # stopped by the person: nothing, whenever it was read
    c_ = app.post('/api/v1/alerts', headers=app.h, json=alert(trigger='bar')).json()
    app.patch(f'/api/v1/alerts/{c_["alert_id"]}', headers=app.h, json={'status': 'paused', 'revision': c_['revision']})
    assert fire('x4', c_, end - timedelta(seconds=5), end) is None


def store_rows(store):
    with store.connect() as c:
        return c.execute('SELECT firing_id, sent FROM edge_bff.alert_events').fetchall()


def test_l3_a_state_is_saved_onto_the_revision_it_was_read_under(app, store):
    # EXEC-ALERT-LAYOUTS L3 (ERRORS M996): the worker hands each state with the alert's revision it read under; edge-bff saves
    # it only onto that revision, so an edit made meanwhile keeps its own state, and the worker's next hand-over (the new
    # revision) is saved; the feed carries each alert's revision
    s = A.AlertStore(store, 'beta')
    a = app.post('/api/v1/alerts', headers=app.h, json=alert(trigger='bar')).json()
    assert [r['revision'] for r in s.feed() if r['alert_id'] == a['alert_id']] == [a['revision']]
    renamed = app.patch(f'/api/v1/alerts/{a["alert_id"]}', headers=app.h, json={'name': 'Renamed', 'revision': a['revision']}).json()
    assert s.save_states({a['alert_id']: {'v': 1, 'seen': '2026-12-17'}}, revs={a['alert_id']: a['revision']}) == 0     # an older revision
    assert s.save_states({a['alert_id']: {'v': 1, 'seen': '2026-12-18'}}, revs={a['alert_id']: renamed['revision']}) == 1
    with store.connect() as c:
        assert c.execute('SELECT state FROM edge_bff.alerts WHERE alert_id=%s', (a['alert_id'],)).fetchone()['state'] == {'v': 1, 'seen': '2026-12-18'}


def test_l1_a_condition_names_its_indicators_kept_by_edge_bff_and_never_sent_to_the_worker(app, store):
    """EXEC-ALERT-LAYOUTS L1 (UD464 nomor 5, the user 2026-12-19: "alert should stick to value"): `src` names the chart's
    indicator each source was read from; edge-bff checks and keeps it, the worker never sees it (its check, its feed), and a
    layout's deletion counts the alerts that name one of its indicators."""
    from app import drawing_sets
    lay = 'lay_' + 'a' * 32
    src = [{'at': 'test.signal.lhs', 'iid': '0123456789abcdef', 'layout_id': lay}]
    r = app.post('/api/v1/alerts', headers=app.h, json=alert(conditions=[{**RSI_CROSS, 'src': src}]))
    assert r.status_code == 201, r.text
    a = r.json()
    assert 'src' not in app.calls[-1]['conditions'][0]                          # the worker's check reads the test alone
    assert a['conditions'][0]['src'] == src and app.get(f'/api/v1/alerts/{a["alert_id"]}').json()['conditions'][0]['src'] == src
    assert 'src' not in A.AlertStore(store, 'beta').feed()[0]['conditions'][0]  # nor does its feed
    # a change of the conditions (the Terminal following the indicator's new settings) keeps it
    moved = {**RSI_CROSS, 'test': {**RSI_CROSS['test'], 'signal': {**RSI_CROSS['test']['signal'], 'lhs': {**RSI_CROSS['test']['signal']['lhs'], 'params': {'length': 21}}}}, 'src': src}
    r = app.patch(f'/api/v1/alerts/{a["alert_id"]}', headers=app.h, json={'conditions': [moved], 'revision': a['revision']})
    assert r.status_code == 200, r.text
    assert r.json()['conditions'][0]['src'] == src and r.json()['conditions'][0]['test']['signal']['lhs']['params'] == {'length': 21}
    with store.connect() as c:
        assert drawing_sets.alerts_reading(c, owner(store), lay) == 1 and drawing_sets.alerts_reading(c, owner(store), 'lay_' + 'b' * 32) == 0

    def field(cond):
        r = app.post('/api/v1/alerts', headers=app.h, json=alert(conditions=[cond]))
        return r.status_code, r.json()['error'].get('field')
    assert field({**RSI_CROSS, 'src': [{'at': 'test.signal.rhs', 'iid': '0123456789abcdef'}]}) == (422, 'conditions[0].src[0].at')   # a value, not a source
    assert field({**RSI_CROSS, 'src': [{'at': 'test.signal.lhs', 'iid': 'XYZ'}]}) == (422, 'conditions[0].src[0].iid')
    assert field({**RSI_CROSS, 'src': [{'at': 'test.signal.lhs', 'iid': '0123456789abcdef', 'layout_id': 'mine'}]}) == (422, 'conditions[0].src[0].layout_id')
    assert field({**RSI_CROSS, 'src': [{'at': 'test.signal.lhs', 'iid': '0123456789abcdef'}] * 2}) == (422, 'conditions[0].src[1].at')  # each place once
    assert field({**RSI_CROSS, 'src': []}) == (422, 'conditions[0].src')
    assert field({**RSI_CROSS, 'src': [{'at': 'test.signal.lhs', 'iid': '0123456789abcdef', 'colour': 'red'}]}) == (422, 'conditions[0].src[0]')
    # UD548: only the line of a distance in Std dev follows the indicator's Deviation bands (`bands`)
    assert field({**RSI_CROSS, 'src': [{'at': 'test.signal.lhs', 'iid': '0123456789abcdef', 'bands': True}]}) == (422, 'conditions[0].src[0].bands')


def test_m2073_a_line_in_a_pane_says_where_the_figure_stands():
    """ERRORS M2073: `height` [k, b] on a line drawn in an indicator's pane, k 1 or -1; nowhere else, and nothing else."""
    import app.alerts as alerts
    def cond(height, set_id='pane_0123456789abcdef'):
        return {'kind': 'drawing', 'subject': {'kind': 'contract', 'indicator': 'FL58', 'output': 'sell', 'params': {}}, 'op': 'crosses',
                'drawing': {'set_id': set_id, 'drawing_id': 'd1', 'height': height}}
    for good in ([-1, 0], [1, -50], [1, -50.5]):
        assert alerts.checked_condition(cond(good), 'conditions[0]')
    for bad in (cond([2, 0]), cond([0, 1]), cond([1]), cond([True, 0]), cond([1, '0']), cond([1, 1e9]), cond([1, float('nan')]), cond('x'), cond([-1, 0], 'chart')):
        with pytest.raises(Exception) as e:
            alerts.checked_condition(bad, 'conditions[0]')
        assert 'conditions[0].drawing.height' in str(vars(e.value)), bad


def test_ud1173_a_condition_on_the_band_a_flow_value_is_drawn_with_says_so_in_src():
    """EXEC UD1173 (the user 2027-01-02: "insti dan indi band alert dibangun juga"): a Flow value's test against the STD band it is
    drawn with (an output such as value_out) names its indicator with `bands` true, so it follows that band and not the
    Reference line; the value itself, and a price indicator, still may not."""
    import app.alerts as alerts
    def src(output, kind='flow'):
        lhs = {'kind': kind, 'metric' if kind == 'flow' else 'indicator': 'FL34', 'output': output, 'params': {}}
        return {'kind': 'test', 'test': {'kind': 'state', 'lhs': lhs, 'op': 'gt', 'rhs': {'value': 0.5}},
                'src': [{'at': 'test.lhs', 'iid': '0123456789abcdef', 'bands': True}]}
    for output in ('value_above', 'value_below', 'value_out'):
        alerts.checked_src(src(output), 'conditions[0]')
    for bad in (src('value'), src('value_out', 'indicator')):
        with pytest.raises(Exception) as e:
            alerts.checked_src(bad, 'conditions[0]')
        assert 'conditions[0].src[0].bands' in str(getattr(e.value, 'detail', '')) + str(e.value) + str(vars(e.value))


def test_ud548_a_condition_on_an_indicators_deviation_bands_says_so_in_src(app, store):
    """UD548 (the user 2026-12-24: "tidak bisa kita buat default / atau ambil dari parameter yang VWAP rolling indicator yang user
    currently applied?"; "Go, bangun sesuai gambar"): an alert on a Flow line's Deviation bands follows the bands' own settings,
    so `src` says it is on them (`bands` true), on the line of a distance in Std dev and nowhere else."""
    line = {'kind': 'flow', 'metric': 'FL17', 'output': 'value', 'params': {}}
    def cond(unit, bands, at='test.signal.lhs.of'):
        args = {'unit': unit, 'base': 'close', **({'length': 20} if unit == 'sd' else {})}
        return {'kind': 'test', 'test': {'kind': 'event', 'within': 1, 'signal': {'lhs': {'kind': 'transform', 'fn': 'gap', 'of': line, 'args': args}, 'op': 'crosses', 'rhs': {'value': 2}}},
                'src': [{'at': at, 'iid': '0123456789abcdef', 'bands': bands}]}
    r = app.post('/api/v1/alerts', headers=app.h, json=alert(conditions=[cond('sd', True)]))
    assert r.status_code == 201, r.text
    a = r.json()
    assert a['conditions'][0]['src'] == cond('sd', True)['src'] and 'src' not in app.calls[-1]['conditions'][0]
    for bad in (cond('sd', False), cond('sd', 'yes'), cond('pct', True)):
        r = app.post('/api/v1/alerts', headers=app.h, json=alert(conditions=[bad]))
        assert (r.status_code, r.json()['error'].get('field')) == (422, 'conditions[0].src[0].bands'), bad
        assert 'Std dev' in r.json()['error']['message']


def test_the_ways_an_alert_reaches_the_person_are_the_pages_own_list():
    # KNOWN_SLOP KS-24: one list of channels (shared/alert-words.ts), and every reason a message did not go has its words in the Log
    import re
    from pathlib import Path
    here = Path(__file__).resolve().parents[1]
    names = re.search(r'export const CHANNELS = \[([^\]]*)\] as const', (here / 'shared/alert-words.ts').read_text())[1]
    assert tuple(re.findall(r"'(\w+)'", names)) == A.CHANNELS
    words = (here / 'alerts/src/model.ts').read_text()
    migration = (here.parents[1] / 'database/migrations/20261223_010_edge_bff_alert_telegram.sql').read_text()
    ends = re.search(r"status IN \('pending', 'sending', 'sent', ([^)]*)\)", migration)[1]
    for status in re.findall(r"'(\w+)'", ends):
        assert f"telegram_{status}: '" in words, status


FUTURES = {'kind': 'test', 'test': {'kind': 'state', 'lhs': {'kind': 'contract', 'indicator': 'DV05', 'output': 'long', 'params': {}}, 'op': 'gt', 'rhs': {'value': 1e6}}}


def test_an_alert_of_a_coin(app, store, monkeypatch):
    """EXEC-COIN-ALERTS (the user 2026-12-30: "supaya alert worker juga bisa mendeteksi kripto dan indikator-indikator futures"): a coin's code and the timeframes of its chart; told by its own clock, without the
    exchange's delay; its futures indicators are the account's own to hold, like any other"""
    made = app.post('/api/v1/alerts', headers=app.h, json=alert(ticker='CRYPTO:BTC', timeframe='30m', conditions=[FUTURES], trigger='bar_close'))
    assert made.status_code == 201, made.text
    assert app.calls[-1]['ticker'] == 'CRYPTO:BTC' and app.get('/api/v1/alerts?ticker=CRYPTO:BTC', headers=app.h).json()['alerts'][0]['timeframe'] == '30m'
    for body, field in ((alert(timeframe='30m'), 'timeframe'), (alert(ticker='CRYPTO:BTC', timeframe='2h'), 'timeframe'), (alert(ticker='crypto:btc'), 'ticker'), (alert(ticker='BTC:'), 'ticker')):
        r = app.post('/api/v1/alerts', headers=app.h, json=body)
        assert r.status_code == 422 and r.json()['error']['field'] == field, (body['ticker'], r.text)
    s = A.AlertStore(store, 'beta', 'https://edge.example')
    a, at = made.json(), datetime(2026, 12, 30, 19, 0, 40, tzinfo=timezone.utc)                                      # 02:00 of the next day in WIB
    s.apply({'firing_id': 'c1', 'alert_id': a['alert_id'], 'bar_time': '2026-12-30T18:30', 'values': {'close': 88000, 'value': 1.2e6, 'target': 1e6, 'pair': 'BTCUSDT'}, 'detected_at': at.timestamp() * 1000}, _star, now=at)
    row = app.get('/api/v1/alerts/log?ticker=CRYPTO:BTC').json()['events'][0]
    assert (row['ticker'], row['message'], row['data_words']) == ('CRYPTO:BTC', 'BTCUSDT, 30m at 88,000', '30m bar of 18:30 UTC')
    assert A.message_of(a, {'close': 5}) == 'BTC, 30m at 5' and A.code_text('BBRI') == 'BBRI'          # no pair known: its code without the class
    assert A.data_words('1h', '2026-12-29T18:00', None, False, at, 'CRYPTO:BTC') == '1h bar of Tue 29 Dec, 18:00 UTC' and A.data_words('1h', '2026-12-31T01:00', None, False, at) == '1h bar of 01:00'
    mail = repr(A.alert_email(a, 'text', at, '2026-12-30T18:30', None, False, {'pair': 'BTCUSDT'}, 'https://edge.example'))
    assert 'https://edge.example/terminal?s=CRYPTO%3ABTC' in mail and 'delayed' not in mail and 'EDGE alert: BTCUSDT, 30m' in mail
    assert 'delayed about 10 minutes' in repr(A.alert_email({**a, 'ticker': 'BBRI'}, 'text', at, '2026-12-30T10:30', None, False, {}, 'https://edge.example'))
    # the exchange's hours hold nothing back of a coin, whose market never closes; a custom window is the person's own and does
    night = datetime(2026, 12, 27, 20, 0, tzinfo=timezone.utc)                                                      # Monday 03:00 in WIB
    hours = {'settings': {'schedule': {'mode': 'market_hours'}}}
    assert A.in_schedule(A.schedule_of(a, hours), night) and not A.in_schedule(A.schedule_of({**a, 'ticker': 'BBRI'}, hours), night)
    assert not A.in_schedule(A.schedule_of({**a, 'notify': {'schedule': {'mode': 'custom', 'days': [1], 'from': '09:00', 'to': '16:00'}}}, hours), night)
    # a futures indicator is lab: no plan holds it
    monkeypatch.setattr(A.allow, 'allow_of', lambda p, worker: {'indicator': ['I13'], 'flow_indicator': [], 'candle_pattern': [], 'screener_metric': [], 'timeframe': []})
    r = app.post('/api/v1/alerts', headers=app.h, json=alert(ticker='CRYPTO:BTC', conditions=[FUTURES]))
    assert (r.status_code, r.json()['error']['field'], r.json()['error']['details']['id']) == (403, 'conditions[0].test.lhs.indicator', 'DV05')


def test_the_timeframes_of_a_coin_are_the_workers():
    src = (Path(__file__).resolve().parents[2] / 'alert-worker/src/coins.ts').read_text()
    assert re.findall(r"'(\w+)'", re.search(r'ASSET_TIMEFRAMES = \[([^\]]+)\]', src).group(1)) == list(A.ASSET_TIMEFRAMES)


# ---- the audit of 2026-12-30 (run agents_20261230-coin-alerts-audit) -------------------------------------------------------

def _address(store):
    with store.connect() as c:
        c.execute("UPDATE edge_bff.users SET email='owner@example.com' WHERE owner_key=(SELECT owner_key FROM edge_bff.users ORDER BY user_id LIMIT 1)")


def _state(store, alert_id):
    with store.connect() as c:
        return c.execute('SELECT state, status, trigger FROM edge_bff.alerts WHERE alert_id=%s', (alert_id,)).fetchone()


def test_m1763_an_edited_or_resumed_alert_takes_a_new_firing_of_the_same_candle_and_none_from_before(app, store):
    s, a = app.app.state.alerts.store, app.post('/api/v1/alerts', headers=app.h, json=alert()).json()
    first = {'alert_id': a['alert_id'], 'bar_time': '2026-12-17', 'values': {'close': 1}}
    assert s.apply({**first, 'firing_id': f'{a["alert_id"]}:2026-12-17', 'arm': None}, _star)
    app.patch(f'/api/v1/alerts/{a["alert_id"]}', headers=app.h, json={'timeframe': '1h', 'revision': a['revision']})
    arm = _state(store, a['alert_id'])['state']['arm']
    assert s.apply({**first, 'firing_id': f'{a["alert_id"]}:2026-12-16', 'arm': None}, _star) is None                    # read under the old conditions (A5-3-F5)
    assert s.apply({**first, 'firing_id': f'{a["alert_id"]}:{arm}:2026-12-17', 'arm': arm}, _star)                       # the same candle, told again (A5-1-F3, A5-3-F1)
    assert s.apply({**first, 'firing_id': f'{a["alert_id"]}:{arm}:2026-12-17', 'arm': arm}, _star) is None               # and once
    assert s.apply({**first, 'firing_id': f'{a["alert_id"]}:2026-12-18'}, _star)                                         # an engine that knows no arms is taken as before
    app.post('/api/v1/alerts/bulk', headers=app.h, json={'action': 'pause', 'ids': [a['alert_id']]})
    app.post('/api/v1/alerts/bulk', headers=app.h, json={'action': 'resume', 'ids': [a['alert_id']]})
    assert _state(store, a['alert_id'])['state']['arm'] not in (arm, None)


def test_m1774_a_page_that_may_not_notify_is_told_apart_and_a_once_alert_is_not_spent_on_it(app, store, monkeypatch):
    monkeypatch.setattr(A, 'may_notify', MAY)
    s = app.app.state.alerts.store
    a = app.post('/api/v1/alerts', headers=app.h, json=alert(trigger='once', notify={**NOTIFY, 'toast': False, 'email': False})).json()
    s.apply({'firing_id': 'n1', 'alert_id': a['alert_id'], 'bar_time': '2026-12-17', 'values': {'close': 1}}, _star)
    assert app.get('/api/v1/alerts/log').json()['events'][0]['sent'] == {'browser': 'no_permission'} and _state(store, a['alert_id'])['status'] == 'active'
    A.seen_page(owner(store), True)
    s.apply({'firing_id': 'n2', 'alert_id': a['alert_id'], 'bar_time': '2026-12-18', 'values': {'close': 1}}, _star)
    assert app.get('/api/v1/alerts/log').json()['events'][0]['sent'] == {'browser': 'sent'} and _state(store, a['alert_id'])['status'] == 'triggered'


def test_m1774_a_once_alert_whose_only_message_failed_reads_again(app, store):
    s, only = app.app.state.alerts.store, {**NOTIFY, 'toast': False, 'browser': False}
    _address(store)
    for status, after in (('failed', 'active'), ('suppressed', 'triggered')):
        a = app.post('/api/v1/alerts', headers=app.h, json=alert(trigger='once', notify=only)).json()
        s.apply({'firing_id': 'e' + status, 'alert_id': a['alert_id'], 'bar_time': '2026-12-17', 'values': {'close': 1}}, _star)
        assert _state(store, a['alert_id'])['status'] == 'triggered'
        with store.connect() as c:
            fired = c.execute('SELECT fired_at FROM edge_bff.alert_events WHERE alert_id=%s', (a['alert_id'],)).fetchone()['fired_at']
            A.alert_email_unsent(c, f'alert:{a["alert_id"]}:x:{fired.isoformat()}', status)
        got = _state(store, a['alert_id'])
        assert got['status'] == after and (after != 'active' or got['state']['arm'])


def test_two_candles_read_in_one_go_are_two_emails(app, store):
    s, a = app.app.state.alerts.store, app.post('/api/v1/alerts', headers=app.h, json=alert(message='Look', notify={**NOTIFY, 'toast': False, 'browser': False})).json()
    now = datetime.now(timezone.utc)
    _address(store)
    for d in ('2026-12-17', '2026-12-18'):
        s.apply({'firing_id': d, 'alert_id': a['alert_id'], 'bar_time': d, 'detected_at': now.timestamp() * 1000, 'values': {'close': 1}}, _star, now=now)
    with store.connect() as c:
        assert c.execute("SELECT count(*) AS n FROM edge_bff.email_outbox WHERE purpose='alert' AND created_at >= %s", (now - timedelta(seconds=5),)).fetchone()['n'] == 2


def test_m1772_a_price_is_written_with_the_digits_that_count():
    assert [A.figure(x) for x in (0.0000071, 0.0000068, 0.12345678, 1.23456, 4310, 97123.456, 0, -0.0000071, 125e9, 1e-9)] == \
        ['0.0000071', '0.0000068', '0.123457', '1.2346', '4,310', '97,123.46', '0', '-0.0000071', '125,000,000,000', '0.000000001']
    at = {'ticker': 'CRYPTO:BTC', 'timeframe': '1h', 'name': 'x', 'message': 'at {{time}}'}
    assert A.message_of(at, {'time': '2026-12-30T10:00'}) == 'at Wed 30 Dec, 10:00 UTC' and A.message_of({**at, 'ticker': 'BBRI'}, {'time': '2026-12-30'}) == 'at Wed 30 Dec'
    assert A.message_of({**at, 'ticker': 'BBRI'}, {'time': '2026-12-30T10:00'}) == 'at Wed 30 Dec, 10:00 WIB'


def test_the_email_opens_the_alert_itself(app):
    a = app.post('/api/v1/alerts', headers=app.h, json=alert()).json()
    mail = repr(A.alert_email(a, 'x', datetime.now(timezone.utc), '2026-12-17', None, False, {}, 'https://e/'))
    assert f'https://e/terminal?s=BBRI&amp;alert={a["alert_id"]}' in mail


def test_m1767_an_alert_that_is_not_checked_says_so_and_since_when(app, settings):
    a = app.post('/api/v1/alerts', headers=app.h, json=alert()).json()
    al = app.app.state.alerts
    loop = al.loop = A.AlertLoop(settings, al.store, al.client, _star)
    shown = lambda: app.get(f'/api/v1/alerts/{a["alert_id"]}').json().get('not_checked')              # noqa: E731
    try:
        assert shown() is None
        loop.heard_at, ago = time.monotonic(), lambda s: (time.time() - s) * 1000                       # noqa: E731
        loop.blind = {a['alert_id']: {'why': 'live_stopped', 'since': ago(60)}}
        assert shown() is None                                                                          # a moment's trouble is no news
        loop.blind = {a['alert_id']: {'why': 'live_stopped', 'since': ago(600)}}
        assert shown()['why'] == 'live_stopped' and app.get('/api/v1/alerts').json()['alerts'][0]['not_checked']['why'] == 'live_stopped'
        loop.blind = {a['alert_id']: {'why': 'unreadable', 'since': ago(1), 'message': 'The drawing is gone.'}}
        assert shown()['message'] == 'The drawing is gone.'
        loop.blind, loop.heard_at = {}, time.monotonic() - 400
        assert shown()['why'] == 'engine'
        app.patch(f'/api/v1/alerts/{a["alert_id"]}', headers=app.h, json={'status': 'paused', 'revision': a['revision']})
        assert shown() is None                                                                          # one that is paused is not meant to be read
    finally:
        al.loop = None


def test_a_futures_alert_cannot_be_once_per_minute(app, monkeypatch):
    client = A.WorkerClient.__new__(A.WorkerClient)
    monkeypatch.undo()
    monkeypatch.setattr(A.WorkerClient, 'ready', property(lambda self: True))
    monkeypatch.setattr(A.WorkerClient, 'post', lambda *a, **k: {'ok': True, 'reads_contract': True, 'conditions': []})
    with pytest.raises(A.LayoutError) as e:
        client.validate({'ticker': 'CRYPTO:BTC', 'timeframe': '1h', 'trigger': 'minute', 'conditions': []})
    assert 'read when its candle has closed' in str(e.value.detail if hasattr(e.value, 'detail') else vars(e.value))
    assert client.validate({'ticker': 'CRYPTO:BTC', 'timeframe': '1h', 'trigger': 'bar', 'conditions': []})['ok']


def test_m1780_the_server_takes_every_source_the_window_names():
    """A futures alert made in the window names its indicator (src); the server took an indicator and a Flow indicator only, and refused it: the browser checks answer in the server's place, so none saw it."""
    model = (Path(__file__).resolve().parents[1] / 'terminal' / 'src' / 'app' / 'alertModel.ts').read_text(encoding='utf-8')
    rule = re.search(r"if \(at && \((.*?)\) && isRec\(x\.params\)\)", model).group(1)
    assert set(re.findall(r"x\.kind === '(\w+)'", rule)) == set(A.SOURCE_KINDS)


def test_m1780_a_futures_alert_as_the_window_sends_it(app):
    src = {'at': 'test.lhs', 'iid': '0123456789abcdef', 'says': 'Liquidations · Longs liquidated', 'out': 'value'}
    r = app.post('/api/v1/alerts', headers=app.h, json=alert(ticker='CRYPTO:BTC', timeframe='1h', conditions=[{**FUTURES, 'src': [src]}], trigger='bar_close'))
    assert r.status_code == 201, r.text
    assert r.json()['conditions'][0]['src'] == [src] and 'src' not in app.calls[-1]['conditions'][0]
    for bad, field in (({**src, 'says': ''}, 'says'), ({**src, 'says': 'a\nb'}, 'says'), ({**src, 'out': 'x'}, 'out')):
        r = app.post('/api/v1/alerts', headers=app.h, json=alert(ticker='CRYPTO:BTC', timeframe='1h', conditions=[{**FUTURES, 'src': [bad]}], trigger='bar_close'))
        assert r.status_code == 422 and r.json()['error']['field'].endswith(field), r.text


def test_ud1071_a_price_that_only_touched_the_level_says_what_it_reached(app, store):
    s, a = app.app.state.alerts.store, app.post('/api/v1/alerts', headers=app.h, json=alert()).json()
    now = datetime.now(timezone.utc)
    s.apply({'firing_id': 't1', 'alert_id': a['alert_id'], 'bar_time': '2026-12-17', 'values': {'close': 4350, 'value': 4350, 'target': 4340, 'touch': True}}, _star, now=now)
    s.apply({'firing_id': 't2', 'alert_id': a['alert_id'], 'bar_time': '2026-12-18', 'values': {'close': 4350, 'touch': 'yes'}}, _star, now=now)
    with store.connect() as c:
        got = [r['values'] for r in c.execute('SELECT "values" FROM edge_bff.alert_events ORDER BY event_id').fetchall()]
    assert got[0]['touch'] is True and 'touch' not in got[1]
    assert 'Price reached: 4,350' in repr(A.alert_email(a, 'x', now, '2026-12-17', None, False, got[0]))
