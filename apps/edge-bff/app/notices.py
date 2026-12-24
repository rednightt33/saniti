"""EXEC-SYNC-15DES step 5 (the user, 2026-12-15: a registration should tell the admin; "Kirimkan juga ke email saya juga,
kita sudah pakai service resend, utilize itu saja"; each registration and a daily summary: "Both - agree alamat admin";
migration 20261215_050): what the admins are told about an account.

A notice is one row of edge_bff.admin_notices, written in the transaction of the event it tells of, with one email per
admin queued beside it (the outbox the live site's sender sends through Resend). After the commit its Telegram summary
goes to telegram-monitor (source EDGE_Account, edge-bff's own secret, as a support ticket's); one not accepted yet is
sent again by the instance that runs the housekeeping. The kinds are registered here (KINDS): a later account event
adds an entry, not a table.

  registration          an account whose email code was accepted (auth_flows.FlowStore.verify_registration)
  registration_digest   the registrations of one calendar day in Jakarta, written once after DIGEST_AT of the next day;
                        a day without a registration writes none

Guarantees:
- a notice never stops the event it tells of: `record` runs inside a savepoint and a failure is logged, nothing more;
- one notice per event on both sites: notice_key is unique, a repeated write changes nothing and queues no email;
- the row holds no name, address or phone: they are read from edge_bff.users when a text is built, so a deleted account
  takes its notice along; Telegram gets a username, a date and counts only (telegram-monitor checks the shape), the
  address and the name are in the admins' email;
- an email is marked private: the log mode never writes its text.
"""
from __future__ import annotations

import asyncio
import hashlib
import json
import logging
from datetime import datetime, time, timedelta, timezone

import httpx
from psycopg.types.json import Jsonb

from . import email_texts, mailer, wake

logger = logging.getLogger('edge_bff.notices')

TELEGRAM_SOURCE = 'EDGE_Account'
TELEGRAM_ATTEMPTS = 5
REGISTRATION, DIGEST = 'registration', 'registration_digest'
JAKARTA = timezone(timedelta(hours=7))          # WIB: no daylight saving
DIGEST_AT = time(8, 50)                          # the day's summary is written after this time of the next day (WIB)
KEEP_DAYS = 90                                   # a delivered notice is deleted this many days after it was written
EMAIL_PURPOSE = 'notice'


def admin_addresses(c):
    """The addresses of every active account that holds the admin right (as a support ticket's recipients)."""
    from .admin import admin_holders              # here: app/admin.py imports modules that import this one
    holders = admin_holders(c)
    if not holders:
        return []
    return [r['email'] for r in c.execute('SELECT email FROM edge_bff.users WHERE user_id = ANY(%s) AND email IS NOT NULL '
                                          'ORDER BY user_id', (holders,)).fetchall()]


def registration_info(c, row):
    """What a registration's texts say, read now (the account's own row), or None when the account is gone."""
    user = c.execute('''SELECT username, email, first_name, last_name, phone_e164, email_verified_at
        FROM edge_bff.users WHERE user_id = %s''', (row['user_id'],)).fetchone()
    if user is None:
        return None
    total = c.execute("SELECT count(*) AS n FROM edge_bff.users WHERE status = 'active'").fetchone()['n']
    when = (user['email_verified_at'] or row['created_at']).astimezone(JAKARTA)
    return {'notice_id': row['notice_id'], 'kind': REGISTRATION, 'site': row['site'], 'username': user['username'] or '',
            'email': user['email'], 'name': ' '.join(x for x in (user['first_name'], user['last_name']) if x),
            'phone': user['phone_e164'], 'when': when, 'date': when.date().isoformat(), 'count': 1, 'total': total}


def digest_info(c, row):
    """What a day's summary says: the stored date and count, and the accounts of that day that still exist."""
    day = row['payload']['date']
    start = datetime.combine(datetime.fromisoformat(day).date(), time(0), JAKARTA)
    accounts = c.execute('''SELECT u.username, u.email, n.created_at FROM edge_bff.admin_notices n
        JOIN edge_bff.users u USING (user_id) WHERE n.kind = %s AND n.created_at >= %s AND n.created_at < %s
        ORDER BY n.created_at''', (REGISTRATION, start, start + timedelta(days=1))).fetchall()
    total = c.execute("SELECT count(*) AS n FROM edge_bff.users WHERE status = 'active'").fetchone()['n']
    return {'notice_id': row['notice_id'], 'kind': DIGEST, 'site': row['site'], 'username': '', 'date': day,
            'count': int(row['payload']['count']), 'total': total,
            'accounts': [{'username': a['username'] or '', 'email': a['email'],
                          'when': a['created_at'].astimezone(JAKARTA)} for a in accounts]}


# kind -> (what its texts say, read from the row; its email)
KINDS = {REGISTRATION: (registration_info, email_texts.registration_email),
         DIGEST: (digest_info, email_texts.registration_digest_email)}


def telegram_details(info):
    """The summary telegram-monitor accepts for EDGE_Account (its parse_edge_account, the same fixed shape)."""
    return {'notice_id': int(info['notice_id']), 'site': info['site'], 'kind': info['kind'],
            'username': (info.get('username') or '')[:30], 'date': info['date'], 'count': int(info['count']),
            'total': int(info['total'])}


def record(c, settings, kind, subject, user_id=None, payload=None):
    """One notice and its admins' emails on the caller's connection, inside a savepoint; the notice's id, or None when
    it exists already or could not be written (logged: the caller's own work goes on)."""
    try:
        with c.transaction():
            row = c.execute('''INSERT INTO edge_bff.admin_notices(kind, notice_key, site, user_id, payload)
                VALUES (%s, %s, %s, %s, %s) ON CONFLICT (notice_key) DO NOTHING
                RETURNING notice_id, kind, site, user_id, payload, created_at''',
                            (kind, f'{kind}:{subject}', settings.site, user_id, Jsonb(payload or {}))).fetchone()
            if row is None:
                return None
            build, email = KINDS[kind]
            info = build(c, row)
            recipients = admin_addresses(c) if info is not None else []
            for to in recipients:
                mailer.enqueue(c, EMAIL_PURPOSE, to, email(info),
                               key=f"notice:{row['notice_id']}:{hashlib.sha256(to.encode()).hexdigest()[:16]}")
            c.execute('UPDATE edge_bff.admin_notices SET emails = %s WHERE notice_id = %s',
                      (len(recipients), row['notice_id']))
    except Exception as e:  # noqa: BLE001 - the class only; the event the notice tells of is never stopped by it
        logger.warning(json.dumps({'event': 'notice_not_recorded', 'kind': kind, 'error': type(e).__name__}))
        return None
    if not recipients:
        logger.warning(json.dumps({'event': 'notice_no_recipient', 'notice_id': row['notice_id'], 'kind': kind}))
    return row['notice_id']


def registered(c, settings, user_id):
    """A registration's notice, in the transaction that activated the account."""
    return record(c, settings, REGISTRATION, str(int(user_id)), user_id=int(user_id))


def digest_day(now):
    """The calendar day (Jakarta) whose summary is due at `now`, or None before DIGEST_AT."""
    local = now.astimezone(JAKARTA)
    return (local.date() - timedelta(days=1)) if local.time() >= DIGEST_AT else None


def purge_notices(c, limit=None):
    """Delivered notices older than KEEP_DAYS, and ones never delivered older than that too (store.PURGES 'notices')."""
    return c.execute('''DELETE FROM edge_bff.admin_notices WHERE notice_id IN (SELECT notice_id FROM edge_bff.admin_notices
        WHERE created_at < now() - make_interval(days => %s) ORDER BY notice_id LIMIT %s)''', (KEEP_DAYS, limit)).rowcount


class NoticeStore:
    def __init__(self, store, settings):
        self.store, self.settings = store, settings

    def info(self, notice_id):
        with self.store.connect() as c:
            row = c.execute('''SELECT notice_id, kind, site, user_id, payload, created_at, telegram_sent_at
                FROM edge_bff.admin_notices WHERE notice_id = %s''', (int(notice_id),)).fetchone()
            if row is None or row['kind'] not in KINDS:
                return None
            info = KINDS[row['kind']][0](c, row)
            if info is not None:
                info['sent'] = row['telegram_sent_at'] is not None
            return info

    def undelivered(self, limit=20):
        """Notices of the last day whose summary is not accepted yet and has attempts left (oldest first)."""
        with self.store.connect() as c:
            return [r['notice_id'] for r in c.execute('''SELECT notice_id FROM edge_bff.admin_notices
                WHERE telegram_sent_at IS NULL AND telegram_attempts < %s AND created_at > now() - interval '1 day'
                ORDER BY notice_id LIMIT %s''', (TELEGRAM_ATTEMPTS, limit)).fetchall()]

    def delivered(self, notice_id, ok):
        with self.store.connect() as c:
            c.execute('''UPDATE edge_bff.admin_notices SET telegram_attempts = telegram_attempts + 1,
                telegram_sent_at = CASE WHEN %s THEN now() END WHERE notice_id = %s AND telegram_sent_at IS NULL''',
                      (bool(ok), int(notice_id)))

    def digest(self, now):
        """The summary of the day due at `now`: its notice's id when this call wrote it, else None (not due yet, written
        before, or a day without a registration)."""
        day = digest_day(now)
        if day is None:
            return None
        start = datetime.combine(day, time(0), JAKARTA)
        with self.store.connect() as c:
            if c.execute('SELECT 1 FROM edge_bff.admin_notices WHERE notice_key = %s',
                         (f'{DIGEST}:{day.isoformat()}',)).fetchone():
                return None
            count = c.execute('''SELECT count(*) AS n FROM edge_bff.admin_notices WHERE kind = %s AND created_at >= %s
                AND created_at < %s''', (REGISTRATION, start, start + timedelta(days=1))).fetchone()['n']
            if not count:
                return None
            return record(c, self.settings, DIGEST, day.isoformat(), payload={'date': day.isoformat(), 'count': count})


class Notices:
    """The Telegram delivery and the housekeeping turn."""

    def __init__(self, settings, store, transport=None, clock=lambda: datetime.now(timezone.utc)):
        self.settings, self.rows = settings, NoticeStore(store, settings)
        self.transport, self.clock = transport, clock
        self.http = None
        self.tasks = set()

    async def aclose(self):
        if self.http is not None:
            await self.http.aclose()
            self.http = None

    def client(self):
        if self.http is None:
            self.http = httpx.AsyncClient(timeout=httpx.Timeout(10.0),
                                          transport=self.transport or wake.async_transport('telegram-monitor'))
        return self.http

    async def to_telegram(self, notice_id):
        """The notice's summary to telegram-monitor; True when it sent it (now or before). Never raises."""
        s = self.settings
        if not (s.telegram_notify_url and s.telegram_support_secret):
            return False
        try:
            info = await asyncio.to_thread(self.rows.info, notice_id)
        except Exception as e:  # noqa: BLE001 - the class only
            logger.warning(json.dumps({'event': 'notice_read_failed', 'error': type(e).__name__}))
            return False
        if info is None:
            return False
        if info['sent']:
            return True
        try:
            answer = await self.client().post(s.telegram_notify_url, headers={'X-Notify-Secret': s.telegram_support_secret},
                                              json={'source_table': TELEGRAM_SOURCE,
                                                    'execution_id': f"account-{int(info['notice_id'])}",
                                                    'details': telegram_details(info)})
            # 200: sent now or before; 202 is another attempt still under way there, so the notice stays to be retried
            ok = answer.status_code == 200
        except httpx.HTTPError:
            ok, answer = False, None
        if not ok:
            logger.warning(json.dumps({'event': 'notice_telegram_failed', 'notice_id': info['notice_id'],
                                       'status': answer.status_code if answer is not None else None}))
        try:
            await asyncio.to_thread(self.rows.delivered, info['notice_id'], ok)
        except Exception as e:  # noqa: BLE001 - the class only
            logger.warning(json.dumps({'event': 'notice_telegram_mark_failed', 'error': type(e).__name__}))
        return ok

    def after_commit(self, notice_id):
        """Send a notice's summary now, in the background (the request that wrote it does not wait for Telegram)."""
        if notice_id is None:
            return
        task = asyncio.create_task(self.to_telegram(notice_id))
        self.tasks.add(task)
        task.add_done_callback(self.tasks.discard)

    async def turn(self):
        """The housekeeping turn: the day's summary when it is due, then every summary not accepted yet, again."""
        await asyncio.to_thread(self.rows.digest, self.clock())
        for notice_id in await asyncio.to_thread(self.rows.undelivered):
            await self.to_telegram(notice_id)
