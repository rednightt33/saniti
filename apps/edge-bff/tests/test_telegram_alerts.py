"""EXEC-ALERT-TELEGRAM (go user 2026-12-23; UD543 A, UD544 A): an account's Telegram chat (link, stop, block), its alerts sent
there (alone, together, held, refused) and what must never happen (a second account's chat, the token in a log)."""
import asyncio
from dataclasses import replace
from datetime import datetime, timedelta, timezone
import json
import logging
from urllib.parse import parse_qs, urlsplit

import httpx
import psycopg
import pytest
from fastapi.testclient import TestClient

from app import alerts as A, telegram_alerts as T
from app.config import Settings
from app.main import create_app
from conftest import FakeOrc
from test_alerts import NOTIFY, ORIGIN, _star, alert

TOKEN = '7000000001:' + 'x' * 35
ONLY = {'toast': False, 'browser': False, 'email': False, 'telegram': True, 'sound': None}
HOOK = {'X-Telegram-Bot-Api-Secret-Token': T.webhook_secret(TOKEN)}
OWNER, OTHER = 'local-test-owner', 'u_' + '0' * 24


class Bot:
    """The Bot API as the tests need it: every call kept; `answers` says what the next sendMessage calls answer."""

    def __init__(self):
        self.calls, self.answers = [], []

    def __call__(self, request):
        method, body = request.url.path.rsplit('/', 1)[1], json.loads(request.content)
        self.calls.append((method, body))
        if method == 'getMe':
            return httpx.Response(200, json={'ok': True, 'result': {'id': 7000000001, 'username': 'edge_alerts_test_bot'}})
        if method == 'sendMessage' and self.answers:
            got = self.answers.pop(0)
            if isinstance(got, Exception):
                raise got
            return httpx.Response(got[0], json={'ok': False, 'error_code': got[0], 'description': got[1], **(got[2] if len(got) > 2 else {})})
        return httpx.Response(200, json={'ok': True, 'result': True})

    @property
    def sent(self):
        return [b for m, b in self.calls if m == 'sendMessage']


@pytest.fixture
def app(settings, store, monkeypatch):
    monkeypatch.setattr(A.WorkerClient, 'ready', property(lambda self: True))
    monkeypatch.setattr(A, 'page_open', lambda owner, now=None: True)
    monkeypatch.setattr(A.WorkerClient, 'validate', lambda self, a: {'ok': True, 'reads_flow': False, 'reads_bars': True, 'line_gap': False,
                                                                     'conditions': a['conditions']})
    with TestClient(create_app(replace(settings, telegram_alert_bot_token=TOKEN), store, FakeOrc())) as c:
        with store.connect() as conn:
            # the start wrote the owner's account (accounts.py, user #1); a second one beside it
            conn.execute("UPDATE edge_bff.users SET username='daniel' WHERE owner_key=%s", (OWNER,))
            conn.execute('INSERT INTO edge_bff.users(owner_key, username, email) VALUES (%s,%s,%s)', (OTHER, 'other', 'other@example.test'))
            conn.execute('DELETE FROM edge_bff.alerts'); conn.execute('DELETE FROM edge_bff.alert_events'); conn.execute('DELETE FROM edge_bff.alert_settings')
        r = c.post('/api/v1/auth/sign-in', headers=ORIGIN, json={'login': 'owner', 'password': 'local-test-password'})
        c.h = {**ORIGIN, 'X-CSRF-Token': r.json()['csrf_token']}
        c.tg = c.app.state.alerts.telegram
        c.bot = Bot()
        c.tg.transport = httpx.MockTransport(c.bot)
        c.tg.username = 'edge_alerts_test_bot'
        yield c


def go(app, what):
    """Run one coroutine of the bot in a loop of its own, its client closed with it."""
    async def one():
        try:
            return await what()
        finally:
            await app.tg.aclose()
    return asyncio.run(one())


def due(store):
    with store.connect() as c:
        c.execute("UPDATE edge_bff.telegram_outbox SET next_at=now() - interval '1 second' WHERE status='pending'")


def outbox(store):
    with store.connect() as c:
        return c.execute('SELECT owner_key, firing_id, status, attempts, payload, next_at, now() AS t FROM edge_bff.telegram_outbox ORDER BY outbox_id').fetchall()


def update(app, text=None, chat=501, **more):
    who = {'id': chat, 'type': 'private', 'first_name': 'Daniel', 'last_name': '<M>', 'username': 'danielm', **more}
    r = app.post(T.HOOK_PATH, headers=HOOK, json={'update_id': 1, 'message': {'message_id': 1, 'chat': who, 'from': who, 'text': text}})
    assert r.status_code == 200, r.text
    return r.json()


def code(app):
    r = app.post('/api/v1/alerts/telegram/link', headers=app.h)
    assert r.status_code == 200, r.text
    url = urlsplit(r.json()['url'])
    assert (url.netloc, url.path) == ('t.me', '/edge_alerts_test_bot')
    return parse_qs(url.query)['start'][0]


def link(app, chat=501):
    return update(app, f'/start {code(app)}', chat)


def fire(app, store, fid, notify=ONLY, now=None, values=None, **o):
    a = app.post('/api/v1/alerts', headers=app.h, json=alert(notify=notify, **o)).json()
    s = app.app.state.alerts.store
    s.apply({'firing_id': fid, 'alert_id': a['alert_id'], 'bar_time': '2026-12-17', 'values': values or {'close': 4310, 'value': 4310, 'target': 4300}}, _star, now=now)
    return a


def log(app):
    return {e['alert_name']: e['sent'] for e in app.get('/api/v1/alerts/log').json()['events']}


def test_without_a_token_the_site_offers_no_telegram(settings, store):
    assert T.TelegramAlerts(settings, store).ready is False
    assert T.TelegramAlerts(settings, store).state(OWNER) == {'available': False, 'link': None}
    assert T.verify({'x-telegram-bot-api-secret-token': ''}, b'', T.webhook_secret('')) is False      # no token: the hook refuses all


def test_the_configuration_takes_only_a_bot_token(settings):
    for bad in ('nope', '123:short', TOKEN + ' x', 'https://t.me/x'):
        with pytest.raises(ValueError, match='TELEGRAM_ALERT_BOT_TOKEN') as e:
            replace(settings, telegram_alert_bot_token=bad).validate()
        assert bad not in str(e.value)
    replace(settings, telegram_alert_bot_token=TOKEN).validate()
    assert TOKEN not in repr(replace(settings, telegram_alert_bot_token=TOKEN))


def test_one_press_of_start_links_the_chat(app, store):
    assert app.get('/api/v1/alerts/telegram').json() == {'available': True, 'link': None}
    app.put('/api/v1/alerts/settings', headers=app.h, json={'notify': NOTIFY})
    k = code(app)
    with store.connect() as c:
        assert k not in str(c.execute('SELECT * FROM edge_bff.telegram_link_codes').fetchall())       # only its hash is kept
    r = update(app, f'/start {k}')
    assert r['method'] == 'sendMessage' and r['chat_id'] == 501
    assert r['text'] == '<b>Telegram is linked to EDGE</b>\nAlerts for the account daniel arrive here. Not you? Send /stop.'
    got = app.get('/api/v1/alerts/telegram').json()['link']
    assert {**got, 'linked_at': 0} == {'name': 'Daniel <M>', 'username': 'danielm', 'status': 'linked', 'linked_at': 0}   # never the chat's id
    assert app.get('/api/v1/alerts/settings').json()['settings']['notify']['telegram'] is True         # UD543: new alerts have it on
    assert update(app, f'/start {k}')['text'].startswith('<b>Telegram is linked')                      # Telegram may send an update twice
    assert update(app, f'/start {k}', chat=777)['text'] == T.EXPIRED                                   # a code works once
    assert app.get('/api/v1/alerts/telegram').json()['link']['name'] == 'Daniel <M>'


def test_a_code_expires_and_a_new_one_replaces_it(app, store):
    old = code(app)
    new = code(app)
    assert update(app, f'/start {old}')['text'] == T.EXPIRED
    with store.connect() as c:
        c.execute("UPDATE edge_bff.telegram_link_codes SET expires_at=now() - interval '1 second'")
    assert update(app, f'/start {new}')['text'] == T.EXPIRED
    assert app.get('/api/v1/alerts/telegram').json()['link'] is None


def test_one_chat_belongs_to_one_account(app, store):
    link(app)
    k, _ = app.tg.store.new_code(OTHER)
    assert 'the account other' in update(app, f'/start {k}')['text']
    assert app.get('/api/v1/alerts/telegram').json()['link'] is None                                   # moved, never both
    assert app.tg.store.link(OTHER)['chat_id'] == 501


def test_stop_and_disconnect_end_it_and_other_words_are_answered(app):
    assert update(app, '/start')['text'] == T.HOW and update(app, 'halo')['text'] == T.HOW and update(app, '/stop')['text'] == T.NOT_LINKED
    link(app)
    assert update(app, 'halo')['text'] == T.ONE_WAY
    assert update(app, '/stop')['text'] == T.STOPPED and app.get('/api/v1/alerts/telegram').json()['link'] is None
    link(app)
    assert app.delete('/api/v1/alerts/telegram', headers=app.h).json() == {'available': True, 'link': None}


def test_the_webhook_takes_only_telegram_and_only_private_chats(app, store):
    body = {'message': {'chat': {'id': 501, 'type': 'private'}, 'text': f'/start {code(app)}'}}
    for h in ({}, {'X-Telegram-Bot-Api-Secret-Token': 'x'}, {'X-Telegram-Bot-Api-Secret-Token': 'é'.encode('latin-1')}):
        assert app.post(T.HOOK_PATH, headers=h, json=body).status_code == 401
    k = code(app)
    group = {'message': {'chat': {'id': -100, 'type': 'group', 'title': 'x'}, 'text': f'/start {k}'}}
    for odd in (group, {}, [], 'x', {'message': None}, {'message': {'chat': 5}}, {'message': {'chat': {'id': True, 'type': 'private'}, 'text': '/start'}},
                {'my_chat_member': {'chat': {'id': 501, 'type': 'private'}}}, {'edited_message': {}}):
        r = app.post(T.HOOK_PATH, headers=HOOK, json=odd)
        assert r.status_code == 200 and r.json() == {}, odd
    assert app.post(T.HOOK_PATH, headers=HOOK, content=b'{').json() == {}
    assert app.get('/api/v1/alerts/telegram').json()['link'] is None


def test_one_alert_is_sent_with_its_own_text_and_a_button(app, store):
    link(app)
    a = fire(app, store, 'f1', name='Close Crossing 4,300', message='')
    assert log(app)['Close Crossing 4,300'] == {'telegram': 'sent'}
    assert go(app, app.tg.step) is False                                       # it waits SETTLE_SECONDS for the round's others
    due(store)
    app.tg.settings = replace(app.tg.settings, origin='https://edge.test')
    assert go(app, app.tg.step) is True and go(app, app.tg.step) is False
    m = app.bot.sent[-1]
    assert m['chat_id'] == 501 and m['parse_mode'] == 'HTML'
    assert m['text'] == ('<b>BBRI · Close Crossing 4,300</b>\nBBRI, 1D Close Crossing 4,300\nClose 4,310 · 1D bar of Thu 17 Dec · ~10 min delayed')
    assert m['reply_markup'] == {'inline_keyboard': [[{'text': 'Open chart', 'url': f'https://edge.test/terminal?s=BBRI&alert={a["alert_id"]}'}]]}
    [row] = outbox(store)
    assert row['status'] == 'sent' and row['payload'] is None


def test_alerts_of_one_round_go_as_one_message(app, store):
    link(app)
    fire(app, store, 'f1', name='Close Crossing 4,300', message='')
    fire(app, store, 'f2', name='RSI <b> Less Than 30', message='', ticker='ASII', values={'close': 5000, 'value': 28.6123, 'label': 'RSI'})
    due(store)
    assert go(app, app.tg.step) is True and len(app.bot.sent) == 1             # the phone sounds once
    assert app.bot.sent[0]['text'] == ('<b>2 alerts</b>\n\n<b>BBRI</b> Close Crossing 4,300\nClose 4,310\n\n<b>ASII</b> RSI &lt;b&gt; Less Than 30\nRSI 28.6'
                                       '\n\n1D bar of Thu 17 Dec · ~10 min delayed')
    assert {r['status'] for r in outbox(store)} == {'sent'}


def test_a_long_list_is_cut_and_counted():
    items = [{'ticker': f'T{i:03}', 'name': 'x' * 120, 'text': '', 'values': {'close': 100 + i}, 'data': 'd', 'delayed': False} for i in range(60)]
    text, button, url = T.compose(items, 'https://e')
    assert len(text) <= 4096 and text.count('T0') == T.LISTED and '+40 more in EDGE' in text and (button, url) == ('Open Alerts', 'https://e/alerts')
    one, *_ = T.compose([{**items[0], 'text': 'y' * 2000}], 'https://e')
    assert len(one) < 4096
    mixed, *_ = T.compose([{**items[0], 'data': 'Broker data of Thu 17 Dec'}, {**items[1], 'data': '15m bar of 10:30', 'delayed': True}], 'https://e')
    assert 'Close 100 · Broker data of Thu 17 Dec' in mixed and mixed.endswith('\n\n~10 min delayed')   # each its own date


def test_numbers_and_readings():
    assert [T.number(x) for x in (4310, 28.6123, 0.25431, -0.5, 116.6e9, -2.5e12, 1234.5, 3.14159, 0)] == \
        ['4,310', '28.6', '0.2543', '−0.5', '116.6B', '−2.5T', '1,234', '3.14', '0']
    assert T.number(4310, True) == '4,310' and T.number(52.5, True) == '52.5' and T.number(2.5e6, True) == '2,500,000'
    assert T.reading({'values': {'close': None, 'value': True, 'label': 'RSI'}}) == ''


def test_not_linked_blocked_and_muted_are_said_in_the_log(app, store):
    fire(app, store, 'f1', name='none')
    link(app)
    fire(app, store, 'f2', name='closed', now=datetime(2026, 12, 19, 5, tzinfo=timezone.utc),
         notify={**ONLY, 'schedule': {'mode': 'market_hours'}})                                          # a Saturday
    app.post(T.HOOK_PATH, headers=HOOK, json={'my_chat_member': {'chat': {'id': 501, 'type': 'private'}, 'new_chat_member': {'status': 'kicked'}}})
    assert app.get('/api/v1/alerts/telegram').json()['link']['status'] == 'blocked'
    fire(app, store, 'f3', name='blocked')
    assert log(app) == {'none': {'telegram': 'telegram_not_linked'}, 'closed': {'telegram': 'muted_schedule'}, 'blocked': {'telegram': 'telegram_blocked'}}
    assert outbox(store) == []
    app.post(T.HOOK_PATH, headers=HOOK, json={'my_chat_member': {'chat': {'id': 501, 'type': 'private'}, 'new_chat_member': {'status': 'member'}}})
    assert app.get('/api/v1/alerts/telegram').json()['link']['status'] == 'linked'


def test_a_firing_held_for_the_schedule_goes_when_it_opens(app, store):
    link(app)
    a = app.post('/api/v1/alerts', headers=app.h, json=alert(name='held', trigger='once', notify={**ONLY, 'schedule': {'mode': 'market_hours'}})).json()
    s = app.app.state.alerts.store
    wib = lambda d, h, m: datetime(2026, 12, d, h, m, tzinfo=A.WIB)
    s.apply({'firing_id': 'h1', 'alert_id': a['alert_id'], 'data_date': '2026-12-18', 'values': {'close': 4310}}, _star, now=wib(18, 20, 0))
    assert log(app) == {'held': {'telegram': 'deferred'}} and outbox(store) == []
    assert s.deliver_due(_star, now=wib(21, 8, 45)) == 1
    assert log(app) == {'held': {'telegram': 'sent'}}
    [row] = outbox(store)
    assert row['firing_id'] == 'h1' and row['payload']['data'] == 'Broker data of Fri 18 Dec' and row['payload']['delayed'] is False
    assert app.get(f'/api/v1/alerts/{a["alert_id"]}').json()['status'] == 'triggered'


def test_too_many_requests_waits_without_losing_a_try(app, store):
    link(app)
    fire(app, store, 'f1')
    due(store)
    app.bot.answers = [(429, 'Too Many Requests', {'parameters': {'retry_after': 7}})]
    go(app, app.tg.step)
    [row] = outbox(store)
    assert row['status'] == 'pending' and row['attempts'] == 0 and timedelta(seconds=5) < row['next_at'] - row['t'] <= timedelta(seconds=7)
    assert app.tg.paused_until > 0
    due(store)
    go(app, app.tg.step)
    assert outbox(store)[0]['status'] == 'sent'


@pytest.mark.parametrize('answer', [(403, 'Forbidden: bot was blocked by the user'), (400, 'Bad Request: chat not found')])
def test_a_blocked_bot_ends_the_channel_and_corrects_the_log(app, store, answer):
    link(app)
    fire(app, store, 'f1', name='x')
    due(store)
    app.bot.answers = [answer]
    go(app, app.tg.step)
    assert outbox(store)[0]['status'] == 'blocked' and log(app) == {'x': {'telegram': 'telegram_blocked'}}
    assert app.get('/api/v1/alerts/telegram').json()['link']['status'] == 'blocked'


def test_a_failure_is_tried_again_then_said(app, store):
    link(app)
    fire(app, store, 'f1', name='x')
    for i in range(4):
        due(store)
        app.bot.answers = [httpx.ConnectError('no'), (502, 'Bad Gateway'), (500, 'x'), (500, 'x')][i:i + 1]
        go(app, app.tg.step)
        assert outbox(store)[0]['status'] == ('pending' if i < 3 else 'failed')
    assert log(app) == {'x': {'telegram': 'telegram_failed'}}


def test_an_old_message_and_a_chat_gone_are_not_sent(app, store):
    link(app)
    fire(app, store, 'f1', name='old')
    with store.connect() as c:
        c.execute("UPDATE edge_bff.telegram_outbox SET expires_at=now() - interval '1 second'")
    assert go(app, app.tg.step) is False
    fire(app, store, 'f2', name='gone')
    app.delete('/api/v1/alerts/telegram', headers=app.h)
    due(store)
    assert go(app, app.tg.step) is True and go(app, app.tg.step) is False
    assert app.bot.sent == [] and log(app) == {'old': {'telegram': 'telegram_expired'}, 'gone': {'telegram': 'telegram_not_linked'}}


def test_a_lost_lease_is_taken_again(app, store):
    link(app)
    fire(app, store, 'f1')
    due(store)
    first = app.tg.store.claim()
    assert app.tg.store.claim() is None                                       # held by the first
    with store.connect() as c:
        c.execute("UPDATE edge_bff.telegram_outbox SET lease_expires_at=now() - interval '1 second'")
    again = app.tg.store.claim()
    assert [r['firing_id'] for r in again['rows']] == ['f1']
    assert app.tg.store.finish(first['lease'], 'sent') == 0 and app.tg.store.finish(again['lease'], 'sent') == 1


def test_turn_on_for_all_and_the_test_message(app, store):
    ids = [app.post('/api/v1/alerts', headers=app.h, json=alert(name=n, notify=NOTIFY)).json()['alert_id'] for n in 'ab']
    bulk = lambda: app.post('/api/v1/alerts/bulk', headers=app.h, json={'action': 'telegram_on', 'ids': ids})
    assert bulk().json()['error']['code'] == 'TELEGRAM_NOT_LINKED'
    assert app.post('/api/v1/alerts/telegram/test', headers=app.h).status_code == 409
    link(app)
    assert bulk().json() == {'changed': 2} and bulk().json() == {'changed': 0}
    got = app.get(f'/api/v1/alerts/{ids[0]}').json()
    assert got['notify'] == {**NOTIFY, 'telegram': True} and got['revision'] == 2
    assert app.post('/api/v1/alerts/telegram/test', headers=app.h).json() == {'sent': True}
    assert app.post('/api/v1/alerts/telegram/test', headers=app.h).status_code == 429
    app.tg.tested, app.bot.answers = {}, [(403, 'Forbidden: bot was blocked by the user')]
    r = app.post('/api/v1/alerts/telegram/test', headers=app.h)
    assert r.status_code == 409 and r.json()['error']['code'] == 'TELEGRAM_BLOCKED'
    assert app.get('/api/v1/alerts/telegram').json()['link']['status'] == 'blocked'


def test_the_bot_sets_its_own_webhook_and_says_when_it_cannot(app, caplog):
    app.tg.username, app.tg.settings = None, replace(app.tg.settings, origin='https://edge.test')
    assert app.post('/api/v1/alerts/telegram/link', headers=app.h).json()['error']['code'] == 'TELEGRAM_NOT_READY'
    assert go(app, app.tg.setup) is True and app.tg.username == 'edge_alerts_test_bot'
    assert app.bot.calls[-1] == ('setWebhook', {'url': 'https://edge.test/api/v1/hooks/telegram/alerts', 'secret_token': T.webhook_secret(TOKEN),
                                                'allowed_updates': ['message', 'my_chat_member']})
    app.tg.username = None
    app.tg.transport = httpx.MockTransport(lambda r: httpx.Response(401, json={'ok': False, 'error_code': 401, 'description': 'Unauthorized'}))
    with caplog.at_level(logging.DEBUG, logger='edge_bff.telegram_alerts'):
        assert go(app, app.tg.setup) is False
    assert 'telegram_bot_refused' in caplog.text


def test_the_token_and_the_chat_never_reach_a_log(app, store, caplog):
    link(app, 501234567)
    with caplog.at_level(logging.INFO):
        for i, answer in enumerate([None, httpx.ConnectError(f'https://api.telegram.org/bot{TOKEN}/x'), (400, 'x'), (403, 'x')]):
            fire(app, store, f'f{i}', name=f'n{i}')
            due(store)
            app.bot.answers = [answer] if answer else []
            go(app, app.tg.step)
    assert 'telegram_alert' in caplog.text and TOKEN not in caplog.text and '501234567' not in caplog.text
    assert not [r for r in caplog.records if r.name == 'httpx']


def test_the_runtime_role_has_the_rights_it_needs_and_no_account_leaves_rows(app, store):
    link(app)
    fire(app, store, 'f1')
    with store.connect() as c:
        c.execute('DELETE FROM edge_bff.users WHERE owner_key=%s', (OWNER,))
        assert c.execute('SELECT (SELECT count(*) FROM edge_bff.telegram_links) + (SELECT count(*) FROM edge_bff.telegram_outbox) AS n').fetchone()['n'] == 0


def test_housekeeping_deletes_what_is_finished_and_old(app, store):
    link(app)
    fire(app, store, 'f1'); fire(app, store, 'f2')
    with store.connect() as c:
        c.execute("UPDATE edge_bff.telegram_outbox SET status='sent' WHERE firing_id='f1'")
        c.execute("UPDATE edge_bff.telegram_outbox SET created_at=now() - interval '31 days'")
        assert T.purge_telegram(c, 100) == 1
    assert [r['firing_id'] for r in outbox(store)] == ['f2']


def test_m1772_a_cheap_coin_reads_its_price_and_no_zero():
    at = lambda close, **v: T.reading({'values': {'close': close, **v}})                                # noqa: E731
    assert [at(x) for x in (0.0000071, 0.4567, 187.3421, 97123.456, 4310)] == ['Close 0.0000071', 'Close 0.4567', 'Close 187.3421', 'Close 97,123.46', 'Close 4,310']
    assert at(97520.5, touch=True) == 'Reached 97,520.5'                                                 # UD1071: a price that went there and came back
    assert at(1, label='Funding', value=0.000012) == 'Funding 0.000012' and at(1, label='RSI', value=28.6123) == 'RSI 28.6'


def test_a_bundle_keeps_the_words_the_person_wrote(app, store):
    link(app)
    fire(app, store, 'f1', name='A', message='Cut the position at {{close}}')
    fire(app, store, 'f2', name='B', message='{{ticker}}, {{interval}} B')                               # the window's own words: the reading says it
    due(store)
    assert go(app, app.tg.step) is True
    text = app.bot.sent[0]['text']
    assert '<b>BBRI</b> A\nCut the position at 4,310\nClose 4,310' in text and 'BBRI, 1D B' not in text
    items = [{'ticker': 'T', 'name': 'n', 'text': 'y' * 1500, 'own': True, 'values': {'close': 1}, 'data': 'd', 'delayed': False}] * 4
    assert 'y' not in T.compose(items, 'https://e')[0]                                                   # no room for all of them: what happened stays


def test_m1774_a_once_alert_telegram_could_not_take_reads_again(app, store):
    link(app)
    a = fire(app, store, 'f1', trigger='once')
    with store.connect() as c:
        assert c.execute('SELECT status FROM edge_bff.alerts WHERE alert_id=%s', (a['alert_id'],)).fetchone()['status'] == 'triggered'
        c.execute("UPDATE edge_bff.telegram_outbox SET expires_at=now() - interval '1 second'")
    assert go(app, app.tg.step) is False
    with store.connect() as c:
        got = c.execute('SELECT status, state FROM edge_bff.alerts WHERE alert_id=%s', (a['alert_id'],)).fetchone()
    assert got['status'] == 'active' and got['state']['arm'] and log(app)[a['name']] == {'telegram': 'telegram_expired'}
