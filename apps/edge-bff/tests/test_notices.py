"""EXEC-SYNC-15DES step 5 (the user, 2026-12-15: a registration should tell the admin, by Telegram and by email through
Resend, each one and a daily summary; app/notices.py, migration 20261215_050).

What a registration writes and where it goes: one row of edge_bff.admin_notices and one email per admin with an address
in the transaction that activates the account, then a Telegram summary through telegram-monitor (source EDGE_Account,
edge-bff's own secret). What never happens: a notice stopping a registration, a second notice or email for the same
account, a name or an address in Telegram or in the row. The day's summary is written once, after 08:50 Jakarta time
of the next day, and not for a day without a registration."""
import asyncio
import dataclasses
import importlib.util
import json
import sys
from datetime import datetime, timedelta
from pathlib import Path

import httpx
import psycopg
import pytest
from fastapi.testclient import TestClient

from app import notices as notices_module
from app.main import create_app
from app.notices import DIGEST, JAKARTA, REGISTRATION
from conftest import FakeOrc
from test_auth_flows import last_code, make_account, register, verify
from test_principal import make_user
from test_support import NOTIFY, SECRET, Telegram, db, wait_for


@pytest.fixture
def on(settings):
    return dataclasses.replace(settings, multiuser=True, code_secret='c' * 40, mfa_key='m' * 40,
                               telegram_notify_url=NOTIFY, telegram_support_secret=SECRET)


def app_of(settings, store, telegram=None):
    app = create_app(settings, store, FakeOrc())
    app.state.auth_flows.pwned_fetch = lambda prefix: ''          # never the real API in a test
    app.state.notices.transport = (telegram or Telegram()).transport()
    return app


def rows(store):
    return db(store, 'SELECT * FROM edge_bff.admin_notices ORDER BY notice_id')


def notice_emails(store):
    return db(store, "SELECT * FROM edge_bff.email_outbox WHERE purpose = 'notice' ORDER BY outbox_id")


def before_the_summary():
    """Today (Jakarta) before the summary's hour. A turn that tests delivery runs at this time, so it writes no
    summary whatever the hour the suite runs at (ERRORS M780: after 08:50 Jakarta the real clock wrote the summary of
    a notice the test had dated a day back, and a count of sends was one too many). A test of the summary passes its
    own `now`."""
    start = datetime.combine(datetime.now(JAKARTA).date(), datetime.min.time(), JAKARTA)
    assert notices_module.digest_day(start) is None
    return start


def turn(settings, store, telegram, now=None):
    async def run():
        at = now or before_the_summary()
        n = notices_module.Notices(settings, store, transport=telegram.transport(), clock=lambda: at)
        await n.turn()
        await n.aclose()
    asyncio.run(run())


def test_a_registration_tells_every_admin_by_email_and_telegram_once(on, store):
    telegram = Telegram()
    make_user(store, 'boss', 'boss-password', role='admin', email='boss@example.com')
    make_user(store, 'second', 'second-password', role='admin', email='second@example.com')
    make_user(store, 'plain', 'plain-password', email='plain@example.com')          # no admin right: not told
    with TestClient(app_of(on, store, telegram)) as c:
        assert register(c).status_code == 202
        assert rows(store) == [] and notice_emails(store) == []                     # a form alone tells nobody
        assert verify(c, last_code(store, 'ana@example.com')).status_code == 200
        assert wait_for(lambda: rows(store)[0]['telegram_sent_at'] is not None)
    row = rows(store)[0]
    user = db(store, "SELECT user_id FROM edge_bff.users WHERE email = 'ana@example.com'")[0]['user_id']
    assert (row['kind'], row['notice_key'], row['site'], row['user_id'], row['payload'], row['emails']) == (
        REGISTRATION, f'registration:{user}', on.site, user, {}, 2)
    mails = notice_emails(store)
    assert sorted(m['to_email'] for m in mails) == ['boss@example.com', 'second@example.com']
    mail = mails[0]['payload']
    assert mail['subject'] == 'EDGE new account: ana_putri' and mail['private'] is True
    for word in ('ana_putri', 'Ana Putri', 'ana@example.com', '+6281234567890', 'WIB'):
        assert word in mail['text'], word
    assert len(telegram.seen) == 1
    sent = telegram.seen[0]
    assert sent['secret'] == SECRET and sent['url'] == NOTIFY
    assert sent['body']['source_table'] == 'EDGE_Account' and sent['body']['execution_id'] == f"account-{row['notice_id']}"
    details = sent['body']['details']
    assert details == {'notice_id': row['notice_id'], 'site': on.site, 'kind': REGISTRATION, 'username': 'ana_putri',
                       'date': datetime.now(JAKARTA).date().isoformat(), 'count': 1, 'total': 4}
    assert 'ana@example.com' not in json.dumps(sent['body']) and 'Putri' not in json.dumps(sent['body'])
    # the same account again (a second write by either site): nothing new
    with store.connect() as c:
        assert notices_module.registered(c, on, user) is None
    assert len(rows(store)) == 1 and len(notice_emails(store)) == 2
    turn(on, store, telegram)
    assert len(telegram.seen) == 1                                                   # accepted: never again


def test_a_notice_that_cannot_be_written_never_stops_the_registration(on, store, monkeypatch, caplog):
    def broken(c, row):
        raise RuntimeError('the notice text cannot be built')
    monkeypatch.setitem(notices_module.KINDS, REGISTRATION, (broken, notices_module.KINDS[REGISTRATION][1]))
    make_user(store, 'boss', 'boss-password', role='admin', email='boss@example.com')
    with TestClient(app_of(on, store)) as c:
        r = make_account(c, store)
        assert r.status_code == 200
    assert db(store, "SELECT status FROM edge_bff.users WHERE email = 'ana@example.com'")[0]['status'] == 'active'
    assert rows(store) == [] and notice_emails(store) == []                         # the savepoint took both back
    assert 'notice_not_recorded' in caplog.text


def test_without_an_admin_address_the_notice_is_kept_and_logged(on, store, caplog):
    telegram = Telegram()
    with TestClient(app_of(on, store, telegram)) as c:
        make_account(c, store)
        assert wait_for(lambda: len(telegram.seen) == 1)
    assert rows(store)[0]['emails'] == 0 and notice_emails(store) == []
    assert 'notice_no_recipient' in caplog.text


def test_a_summary_not_accepted_is_sent_again_at_most_five_times_within_a_day(on, store):
    failing = Telegram(status=500)
    with TestClient(app_of(on, store, failing)) as c:
        make_account(c, store)
        assert wait_for(lambda: rows(store)[0]['telegram_attempts'] == 1)
    turn(on, store, Telegram(status=202))                    # another attempt under way there: not yet sent
    assert (rows(store)[0]['telegram_sent_at'], rows(store)[0]['telegram_attempts']) == (None, 2)
    for _ in range(5):
        turn(on, store, failing)
    assert len(failing.seen) == 4 and rows(store)[0]['telegram_attempts'] == 5      # then left alone
    db(store, 'UPDATE edge_bff.admin_notices SET telegram_attempts = 1')
    accepting = Telegram()
    turn(on, store, accepting)
    turn(on, store, accepting)
    assert len(accepting.seen) == 1 and rows(store)[0]['telegram_sent_at'] is not None
    db(store, "UPDATE edge_bff.admin_notices SET telegram_sent_at = NULL, created_at = now() - interval '25 hours'")
    turn(on, store, accepting)
    assert len(accepting.seen) == 1                                                  # older than a day: left


def test_a_notice_older_than_a_day_is_left_while_the_summary_of_its_day_is_sent(on, store):
    """ERRORS M780: the two rules meet when the summary's hour has passed. The registration that Telegram never accepted
    is not sent again once it is a day old; the summary of its day is written and sent, once."""
    failing = Telegram(status=500)
    with TestClient(app_of(on, store, failing)) as c:
        make_account(c, store)
        assert wait_for(lambda: rows(store)[0]['telegram_attempts'] == 1)
    old = rows(store)[0]['notice_id']
    today = datetime.now(JAKARTA).date()
    yesterday = datetime.combine(today - timedelta(days=1), datetime.min.time(), JAKARTA)   # a day old at any hour of today
    with store.connect() as c:
        c.execute('UPDATE edge_bff.admin_notices SET created_at = %s', (yesterday,))
    due = datetime.combine(today, datetime.min.time(), JAKARTA) + timedelta(hours=9)
    accepting = Telegram()
    turn(on, store, accepting, now=due)
    turn(on, store, accepting, now=due + timedelta(hours=1))
    sent = [s['body']['details'] for s in accepting.seen]
    assert [d['kind'] for d in sent] == [DIGEST] and old not in [d['notice_id'] for d in sent]
    assert sent[0]['date'] == (today - timedelta(days=1)).isoformat() and sent[0]['count'] == 1
    assert {r['notice_id']: r['telegram_sent_at'] is None for r in rows(store)}[old]      # never accepted, left


def test_no_summary_without_telegram_monitors_address_or_secret(on, store):
    for name, change in (('no_address', {'telegram_notify_url': ''}), ('no_secret', {'telegram_support_secret': ''})):
        telegram = Telegram()
        off = dataclasses.replace(on, **change)
        user = make_user(store, name, 'some-password')
        with store.connect() as c:
            c.execute('DELETE FROM edge_bff.admin_notices')
            notice = notices_module.registered(c, off, user['user_id'])
        assert notice is not None
        turn(off, store, telegram)
        assert telegram.seen == [] and rows(store)[0]['telegram_attempts'] == 0     # kept, to be sent once it is set


def test_the_days_summary_is_written_once_after_0850_jakarta_and_not_for_an_empty_day(on, store):
    make_user(store, 'boss', 'boss-password', role='admin', email='boss@example.com')
    with TestClient(app_of(on, store)) as c:
        make_account(c, store)
        make_account(c, store, email='budi@example.com', username='budi_s')
        assert wait_for(lambda: all(r['telegram_sent_at'] for r in rows(store)))
    today = datetime.now(JAKARTA).date()
    # both registrations happened on `today` (Jakarta): their summary is due on the next day at 08:50
    early = datetime.combine(today + timedelta(days=1), datetime.min.time(), JAKARTA) + timedelta(hours=8, minutes=49)
    telegram = Telegram()
    turn(on, store, telegram, now=early)
    assert [r['kind'] for r in rows(store)] == [REGISTRATION, REGISTRATION] and telegram.seen == []
    turn(on, store, telegram, now=early + timedelta(minutes=1))
    digest = [r for r in rows(store) if r['kind'] == DIGEST]
    assert len(digest) == 1
    assert (digest[0]['notice_key'], digest[0]['user_id'], digest[0]['payload'], digest[0]['emails']) == (
        f'registration_digest:{today.isoformat()}', None, {'date': today.isoformat(), 'count': 2}, 1)
    assert telegram.seen[0]['body']['details'] == {
        'notice_id': digest[0]['notice_id'], 'site': on.site, 'kind': DIGEST, 'username': '', 'date': today.isoformat(),
        'count': 2, 'total': 3}
    mail = [m for m in notice_emails(store) if m['payload']['subject'].startswith('EDGE registrations')]
    assert len(mail) == 1 and mail[0]['to_email'] == 'boss@example.com'
    assert mail[0]['payload']['subject'] == f'EDGE registrations {today.isoformat()}: 2'
    for word in ('2 new EDGE accounts', 'ana_putri', 'budi_s', 'budi@example.com'):
        assert word in mail[0]['payload']['text'], word
    turn(on, store, telegram, now=early + timedelta(hours=3))                        # the same day again: nothing new
    assert len([r for r in rows(store) if r['kind'] == DIGEST]) == 1 and len(telegram.seen) == 1
    # the day after had no registration: no summary, however often the turn runs
    turn(on, store, telegram, now=early + timedelta(days=1, hours=1))
    assert len([r for r in rows(store) if r['kind'] == DIGEST]) == 1 and len(telegram.seen) == 1


def test_a_deleted_account_takes_its_notice_and_the_summary_says_so(on, store):
    make_user(store, 'boss', 'boss-password', role='admin', email='boss@example.com')
    with TestClient(app_of(on, store)) as c:
        make_account(c, store)
        make_account(c, store, email='budi@example.com', username='budi_s')
        assert wait_for(lambda: all(r['telegram_sent_at'] for r in rows(store)))
    today = datetime.now(JAKARTA).date()
    due = datetime.combine(today + timedelta(days=1), datetime.min.time(), JAKARTA) + timedelta(hours=9)
    with store.connect() as c:
        day = {'date': today.isoformat(), 'count': 2}
        row = {'notice_id': 1, 'site': on.site, 'payload': day}
        db(store, "DELETE FROM edge_bff.users WHERE email = 'budi@example.com'")
    assert [r['kind'] for r in rows(store)] == [REGISTRATION]                        # its notice went with it
    with store.connect() as c:
        info = notices_module.digest_info(c, row)
    assert [a['username'] for a in info['accounts']] == ['ana_putri'] and info['count'] == 2
    from app import email_texts
    assert '(1 account deleted since)' in email_texts.registration_digest_email(info)['text']
    turn(on, store, Telegram(), now=due)
    assert [r['payload'] for r in rows(store) if r['kind'] == DIGEST] == [{'date': today.isoformat(), 'count': 1}]


def test_old_notices_are_purged_after_90_days(on, store):
    user = make_user(store, 'old_one', 'some-password')
    fresh = make_user(store, 'new_one', 'some-password')
    with store.connect() as c:
        notices_module.registered(c, on, user['user_id'])
        notices_module.registered(c, on, fresh['user_id'])
        c.execute("UPDATE edge_bff.admin_notices SET created_at = now() - interval '91 days' WHERE user_id = %s",
                  (user['user_id'],))
    assert 'notices' in __import__('app.store', fromlist=['PURGES']).PURGES
    with store.connect() as c:
        assert notices_module.purge_notices(c, 100) == 1
    assert [r['user_id'] for r in rows(store)] == [fresh['user_id']]


def test_the_table_refuses_a_key_of_another_kind_a_large_payload_and_a_second_row(on, store):
    user = make_user(store, 'someone', 'some-password')
    good = ("INSERT INTO edge_bff.admin_notices(kind, notice_key, site, user_id, payload) "
            "VALUES (%s, %s, 'live', %s, %s::jsonb)")
    db(store, good, 'registration', f"registration:{user['user_id']}", user['user_id'], '{}')
    for kind, key, payload in (('registration', 'registration_digest:2026-12-15', '{}'),      # the key names another kind
                               ('Registration', 'registration:9', '{}'),
                               ('registration', 'registration:has space', '{}'),
                               ('registration', 'registration:8', json.dumps({'x': 'y' * 1100})),
                               ('registration', 'registration:7', '[]'),
                               ('registration', f"registration:{user['user_id']}", '{}')):   # a second row of the account
        with pytest.raises((psycopg.errors.CheckViolation, psycopg.errors.UniqueViolation)):
            db(store, good, kind, key, user['user_id'], payload)


def test_telegram_monitor_accepts_every_summary_edge_bff_sends():
    """The two services hold one shape (telegram-monitor parse_edge_account, edge-bff notices.telegram_details) and one
    list of kinds; the monitor's secret rule opens this source to edge-bff's secret only."""
    path = Path(__file__).resolve().parents[2] / 'telegram-monitor' / 'telegram_monitor.py'
    spec = importlib.util.spec_from_file_location('telegram_monitor_account_contract', path)
    monitor = importlib.util.module_from_spec(spec)
    sys.modules[spec.name] = monitor
    spec.loader.exec_module(monitor)
    assert monitor.ACCOUNT_SOURCE == notices_module.TELEGRAM_SOURCE
    assert set(monitor.ACCOUNT_KINDS) == set(notices_module.KINDS)
    for info in ({'notice_id': 7, 'site': 'live', 'kind': REGISTRATION, 'username': 'ana_putri', 'date': '2026-12-15',
                  'count': 1, 'total': 12},
                 {'notice_id': 7, 'site': 'beta', 'kind': REGISTRATION, 'username': '', 'date': '2026-12-15',
                  'count': 1, 'total': 1},
                 {'notice_id': 7, 'site': 'live', 'kind': DIGEST, 'username': '', 'date': '2026-12-14', 'count': 31,
                  'total': 9000}):
        notice = monitor.parse_edge_account('account-7', notices_module.telegram_details(info))
        assert (notice.notice_id, notice.kind, notice.count, notice.total) == (7, info['kind'], info['count'], info['total'])
        assert monitor.build_account_message(notice)
    opens = monitor.secret_opens('s' * 40, 'n' * 40, 's' * 40)
    assert opens(monitor.ACCOUNT_SOURCE) and opens(monitor.SUPPORT_SOURCE) and not opens('Monitoring_Price_ALL')
    assert not monitor.secret_opens('n' * 40, 'n' * 40, 's' * 40)(monitor.ACCOUNT_SOURCE)
