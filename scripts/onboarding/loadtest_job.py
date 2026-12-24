"""EXEC-IDX-REDIS-PILOT tahap 2, the load test of the live-price streams (SY15 A, SY16 A: the user 2026-12-17: "Akun khusus
uji beban, ok deploy sync dulu"): one job that makes the load test's own account, runs the test through the site's
public domain, and takes the account down again, so its password lives only in this process's memory.

    scripts/onboarding/run_job.sh scripts/onboarding/loadtest_job.py params.json log.txt \
        verification/live_prices/load_test/sse_load.py
params.json: {"origin": "https://app.edgefinance.id", "streams": 1000, "hold_s": 300, "open_per_s": 50,
              "ticker": "BBCA", "tf": "D", "reason": "<why, who asked>"}

1. In one transaction (DATABASE_URL, the job's own): an account `loadtest_<UTC time>` with an address under the reserved
   name `.invalid` (nobody's mailbox), active, verified, on the default plan; its password identity from a password
   made here (scrypt at edge-bff's cost, app/security.py); marked test account (the trigger of 20261119_070 asks for its
   admin_audit row, written here); two overrides with a reason and an end two hours later (so a job that dies leaves
   nothing open): terminal.dataset {"ids": [the default plan's ids + "live"]} and terminal.live_streams N; an
   admin_audit row each (action account.override).
2. sse_load.run: N streams of /api/v1/live/bars, held hold_s seconds.
3. Always, in one transaction: the overrides deleted, the test mark removed, the account disabled, its sessions revoked,
   each with its audit row.
Prints the user id, the username, the load test's OUT lines and a VERDICT; never the password, a cookie or the address.
"""
import asyncio
import hashlib
import json
import os
import secrets
import sys
import time
import unicodedata
from datetime import datetime, timezone

import psycopg
from psycopg.rows import dict_row
from psycopg.types.json import Jsonb

import sse_load

COST = (16384, 8, 5)          # apps/edge-bff/app/security.py COST (tests compare)
OVERRIDE_HOURS = 2


def verifier(password):
    """apps/edge-bff/app/security.password_verifier: NFKC, scrypt at COST, 'scrypt$n=..,r=..,p=..$<salt>$<hash>'."""
    salt = secrets.token_bytes(16)
    n, r, p = COST
    value = hashlib.scrypt(unicodedata.normalize('NFKC', password).encode(), salt=salt, n=n, r=r, p=p, dklen=32)
    return f'scrypt$n={n},r={r},p={p}${salt.hex()}${value.hex()}'


def audit(c, action, user_id, before, after, reason):
    c.execute('''INSERT INTO edge_bff.admin_audit(actor_user_id, action, target_user_id, before, after, reason)
        VALUES (NULL, %s, %s, %s, %s, %s)''',
              (action, user_id, Jsonb({'actor': 'operator', **before}), Jsonb({'actor': 'operator', **after}),
               ('operator: ' + reason)[:1000]))


def make_account(url, streams, reason):
    """(user id, username, password) of the load test's account, made in one transaction."""
    password = secrets.token_urlsafe(32)
    stamp = datetime.now(timezone.utc).strftime('%Y%m%d%H%M')
    with psycopg.connect(url, row_factory=dict_row) as c:
        c.execute('SELECT pg_advisory_xact_lock(hashtextextended(%s, 0))', ('edge_loadtest',))
        default = c.execute('''SELECT p.plan_key, c.value FROM edge_bff.plans p JOIN edge_bff.plan_capabilities c
            USING (plan_key) WHERE p.is_default AND c.capability_key = 'terminal.dataset' ''').fetchone()
        ids = list((default['value'] or {}).get('ids') or [])
        if not ids:
            raise SystemExit('ERR the default plan holds no list of Terminal data sets to add live to')
        user = c.execute('''INSERT INTO edge_bff.users(owner_key, username, email, email_verified_at, first_name,
                last_name, role, status) VALUES (%s, %s, %s, now(), 'Load', 'Test', 'user', 'active')
            RETURNING user_id, username''',
                         ('u_' + secrets.token_hex(12), f'loadtest_{stamp}',
                          f'loadtest-{secrets.token_hex(6)}@loadtest.invalid')).fetchone()
        c.execute('''INSERT INTO edge_bff.identities(user_id, provider, subject, verifier)
            VALUES (%s, 'password', %s, %s)''', (user['user_id'], str(user['user_id']), verifier(password)))
        audit(c, 'account.test_mark', user['user_id'], {'test_account': False, 'plan': None},
              {'test_account': True, 'plan': default['plan_key']}, reason)
        c.execute('UPDATE edge_bff.users SET test_account = true WHERE user_id = %s', (user['user_id'],))
        for key, value in (('terminal.dataset', {'ids': ids + ['live']}), ('terminal.live_streams', streams)):
            c.execute('''INSERT INTO edge_bff.user_capability_overrides(user_id, capability_key, value, reason, expires_at)
                VALUES (%s, %s, %s, %s, now() + make_interval(hours => %s))''',
                      (user['user_id'], key, Jsonb(value), ('load test: ' + reason)[:1000], OVERRIDE_HOURS))
            audit(c, 'account.override', user['user_id'], {'capability': key, 'value': None},
                  {'capability': key, 'value': value, 'hours': OVERRIDE_HOURS}, reason)
    return user['user_id'], user['username'], password


def take_down(url, user_id, reason):
    """The overrides deleted, the mark removed, the account disabled, its sessions revoked; {what: count}."""
    with psycopg.connect(url, row_factory=dict_row) as c:
        gone = c.execute('''DELETE FROM edge_bff.user_capability_overrides WHERE user_id = %s
            RETURNING capability_key''', (user_id,)).fetchall()
        for row in gone:
            audit(c, 'account.override', user_id, {'capability': row['capability_key']},
                  {'capability': row['capability_key'], 'value': None}, reason)
        audit(c, 'account.test_mark', user_id, {'test_account': True}, {'test_account': False}, reason)
        c.execute('UPDATE edge_bff.users SET test_account = false WHERE user_id = %s', (user_id,))
        audit(c, 'account.status', user_id, {'status': 'active'}, {'status': 'disabled'}, reason)
        c.execute("UPDATE edge_bff.users SET status = 'disabled' WHERE user_id = %s", (user_id,))
        revoked = c.execute('''UPDATE edge_bff.sessions SET revoked_at = now() WHERE user_id = %s
            AND revoked_at IS NULL''', (user_id,)).rowcount
    return {'overrides_deleted': len(gone), 'sessions_revoked': revoked, 'status': 'disabled'}


def open_files(wanted):
    """Raise this process's limit of open files to `wanted` (within the hard limit): each stream is one socket."""
    import resource
    soft, hard = resource.getrlimit(resource.RLIMIT_NOFILE)
    target = wanted if hard == resource.RLIM_INFINITY else min(wanted, hard)
    if soft < target:
        resource.setrlimit(resource.RLIMIT_NOFILE, (target, hard))
    return resource.getrlimit(resource.RLIMIT_NOFILE)[0]


def main():
    p = json.load(open('params.json'))
    print('OUT ' + json.dumps({'phase': 'limits', 'open_files': open_files(int(p.get('streams', 1000)) + 256)}), flush=True)
    url, origin = os.environ['DATABASE_URL'], str(p['origin']).rstrip('/')
    reason = str(p.get('reason') or 'EXEC-IDX-REDIS-PILOT load test')
    streams = int(p.get('streams', 1000))
    user_id, username, password = make_account(url, streams, reason)
    print('OUT ' + json.dumps({'phase': 'account', 'user_id': user_id, 'username': username, 'streams': streams}), flush=True)
    code = 1
    try:
        cookie, _ = sse_load.sign_in(origin, username, password)
        del password
        print('OUT ' + json.dumps({'phase': 'signed_in'}), flush=True)
        started = time.time()
        code = asyncio.run(sse_load.run(p, origin, cookie))
        print('OUT ' + json.dumps({'phase': 'ran', 'seconds': round(time.time() - started)}), flush=True)
    finally:
        print('OUT ' + json.dumps({'phase': 'taken_down', **take_down(url, user_id, reason + ' (done)')}), flush=True)
    print('JOB_DONE')
    sys.exit(code)


if __name__ == '__main__':
    main()
