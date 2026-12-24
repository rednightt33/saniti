import hashlib
import json
import secrets
import logging
from contextlib import contextmanager

import psycopg
from psycopg.rows import dict_row
from psycopg_pool import ConnectionPool
from psycopg.types.json import Jsonb

from .accounts import purge_codes, purge_pending
from .config import BETA
from .mailer import purge_hook_events, purge_outbox
from .throttle import purge as purge_throttle
from .notices import purge_notices
from .alerts import purge_alert_events
from .support import purge_support_images
from .telegram_alerts import purge_telegram

TERMINAL = {'FINISHED', 'FAILED', 'INTERRUPTED'}
logger = logging.getLogger('edge_bff.lifecycle')


class StoreError(Exception):
    def __init__(self, code, status=409):
        self.code, self.status = code, status
        super().__init__(code)


# EXEC-BACKTEST-LOAD step 4 (user 2026-10-27: "Agar waktu loading bisa sama. Seperti bagian terminal."): connections are
# kept open and reused instead of one new connection per request (every page call checks the session first; the
# inspection of 2026-10-27 found the query itself at 0.03 ms and no edge-bff connection kept). At most POOL_MAX, well
# under the edge_bff_login limit of 20; each is checked before use (a connection the server dropped is replaced, ERRORS
# M246), and a transaction still ends with its block: commit, or rollback on an error, as with psycopg.connect.
POOL_MIN, POOL_MAX, POOL_IDLE_SECONDS = 1, 6, 300


class Store:
    def __init__(self, url):
        self.url = url
        self._pool = None

    def pool(self):
        if self._pool is None:
            self._pool = ConnectionPool(self.url, min_size=POOL_MIN, max_size=POOL_MAX, max_idle=POOL_IDLE_SECONDS, timeout=10,
                                        kwargs={'connect_timeout': 5, 'row_factory': dict_row}, check=ConnectionPool.check_connection,
                                        open=True, name='edge-bff')
        return self._pool

    def close(self):
        if self._pool is not None:
            self._pool.close()
            self._pool = None

    @contextmanager
    def connect(self):
        with self.pool().connection() as c:
            c.execute("SET LOCAL statement_timeout = '5s'")
            yield c

    def ready(self, multiuser=False):
        with self.connect() as c:
            if multiuser:
                # EXEC-MU-ACCOUNTS Phase 2 (C3 N1): with the switch on every principal is resolved from the plan
                # catalog (migration 20261117_003), so an edge-bff without it is not ready rather than refusing every
                # sign-in; with the switch off nothing reads it and readiness does not depend on it
                c.execute('SELECT 1 FROM edge_bff.plans LIMIT 0')
                c.execute('SELECT 1 FROM edge_bff.capabilities LIMIT 0')
                c.execute('SELECT 1 FROM edge_bff.plan_capabilities LIMIT 0')
                c.execute('SELECT 1 FROM edge_bff.user_capability_overrides LIMIT 0')
                c.execute('SELECT 1 FROM edge_bff.subscriptions LIMIT 0')
                # track guest (migration 20261119_070): the guest plan's mark and the test-account mark, read by every
                # guest request and every pre-launch sign-in; with the switch off nothing reads them
                c.execute('SELECT for_guests FROM edge_bff.plans LIMIT 0')
                c.execute('SELECT test_account FROM edge_bff.users LIMIT 0')
                # the A2 fix (migrations 20261120_001 and _002): every reset code and every registration writes these,
                # so an edge-bff with the switch on started before them is not ready rather than refusing each one
                c.execute('SELECT binding_hash FROM edge_bff.email_codes LIMIT 0')
                c.execute('SELECT registration_client_hash FROM edge_bff.users LIMIT 0')
                # EXEC-SYNC-15DES (migration 20261215_050): every registration writes its admins' notice there; without
                # the table a registration would still pass (notices.record) but tell nobody, so it is not ready
                c.execute('SELECT telegram_sent_at FROM edge_bff.admin_notices LIMIT 0')
            # Phase 4, the contact-support panel (migration 20261122_001): every message is kept there, on either site
            c.execute('SELECT telegram_sent_at FROM edge_bff.support_tickets LIMIT 0')
            c.execute('SELECT sha256 FROM edge_bff.support_attachments LIMIT 0')
            # EXEC-MU-ACCOUNTS beta/live (migrations 20261119_020 and _021): every queued row names its site
            c.execute('SELECT site FROM edge_bff.jobs LIMIT 0')
            c.execute('SELECT 1 FROM edge_bff.sessions LIMIT 0')
            c.execute('SELECT hidden_at FROM edge_bff.conversation_ui LIMIT 0')
            # EXEC-MU-ACCOUNTS Phase 0: sign-in needs the throttle table (migration 20261116_002), so an edge-bff
            # deployed before that migration is not ready rather than refusing every sign-in
            c.execute('SELECT 1 FROM edge_bff.auth_throttle LIMIT 0')
            # EXEC-MU-ACCOUNTS Phase 1: the seed of user #1, every principal with the switch on and the preferences need
            # the account tables (migration 20261116_003); applied before this edge-bff is deployed
            c.execute('SELECT user_id, owner_key FROM edge_bff.users LIMIT 0')
            c.execute('SELECT user_id, last_seen_at FROM edge_bff.sessions LIMIT 0')
            c.execute('SELECT 1 FROM edge_bff.user_preferences LIMIT 0')
            # the auth flows (migration 20261117_001): pending registrations and the webhook's deliveries
            c.execute('SELECT requested_username FROM edge_bff.users LIMIT 0')
            c.execute('SELECT 1 FROM edge_bff.email_hook_events LIMIT 0')
            c.execute('SELECT registration_hash FROM edge_bff.users LIMIT 0')     # 20261117_002
            c.execute('SELECT totp_failures, recovery_failures, totp_locked_until, recovery_locked_until FROM edge_bff.mfa_totp LIMIT 0')
            # the auth fix round (ERRORS R1-7, R1-16, R2-24, R2-29): the password identity's failure count and both
            # verifier forms (20261119_010), the waiting MFA enrolment (20261119_011), the outbox purge the hourly
            # housekeeping runs in both modes (20261119_012)
            c.execute('SELECT sign_in_failures, sign_in_locked_until FROM edge_bff.identities LIMIT 0')
            c.execute('SELECT pending_nonce, pending_created_at FROM edge_bff.mfa_totp LIMIT 0')
            c.execute('SELECT pending FROM edge_bff.mfa_recovery_codes LIMIT 0')
            c.execute("SELECT 'edge_bff.purge_email_outbox(integer)'::regprocedure")
            c.execute("SELECT 'edge_bff.purge_email_hook_events(integer)'::regprocedure")    # the 30-day retention
            # ERRORS R2-2 (migration 20261119_022): the seed copies the environment's password only over its own copy
            c.execute('SELECT seed_verifier_sha256 FROM edge_bff.identities LIMIT 0')

    def session_create(self, hashed, owner, seconds):
        with self.connect() as c:
            c.execute('INSERT INTO edge_bff.sessions(token_hash,owner_key,expires_at) VALUES (%s,%s,now()+%s*interval \'1 second\')', (hashed, owner, seconds))

    def session(self, hashed):
        """A switch-off session (EDGE_MULTIUSER off): only one the switch-off sign-in made (session_create), which has no
        account (user_id NULL, migration 20261116_003's column comment). A session of an account, made with the switch
        on under its MFA, idle and status rules, is never one here (ERRORS R2-1): the switch-off resolver checks none of
        those, so it must not accept the rows the stricter one wrote (the switch's way back, the beta site beside the
        live one on the same database)."""
        with self.connect() as c:
            return c.execute('SELECT owner_key, mfa_passed_at FROM edge_bff.sessions WHERE token_hash=%s AND user_id IS NULL AND revoked_at IS NULL AND expires_at>now()', (hashed,)).fetchone()

    def account_status(self, user_id):
        """The status of an account ('active', 'disabled', 'pending'), or None when no such account (the admin page's
        gate, Auth.admin_account)."""
        with self.connect() as c:
            row = c.execute('SELECT status FROM edge_bff.users WHERE user_id = %s', (user_id,)).fetchone()
        return row['status'] if row else None

    def session_step_up(self, old_hashed, new_hashed, owner):
        """Phase 4, the admin page's code step on the beta (the user, 2026-11-22: "1A"): a new switch-off session that
        passed the authenticator code, with the old one's end, made only while the old one is live and the owner's, which
        is revoked in the same transaction (OWASP: a new session token at the privilege change). True when made."""
        with self.connect() as c:
            # the owner's account must be active (checker gates-2): a disabled user #1 gets no new admin session
            old = c.execute('''UPDATE edge_bff.sessions SET revoked_at=now() WHERE token_hash=%s AND user_id IS NULL
                AND revoked_at IS NULL AND expires_at>now() AND owner_key=%s
                AND EXISTS (SELECT 1 FROM edge_bff.users WHERE owner_key = %s AND status = 'active')
                RETURNING expires_at''', (old_hashed, owner, owner)).fetchone()
            if old is None:
                return False
            c.execute('''INSERT INTO edge_bff.sessions(token_hash, owner_key, expires_at, mfa_passed_at)
                VALUES (%s, %s, %s, now())''', (new_hashed, owner, old['expires_at']))
            return True

    def revoke(self, hashed):
        with self.connect() as c:
            c.execute('UPDATE edge_bff.sessions SET revoked_at=now() WHERE token_hash=%s', (hashed,))

    def submit(self, owner, key, payload, after_stop=False, site=BETA):
        """A new job. EXEC-Y Fase 1 (S3): sent with after_stop while a run is active, the message waits inside that
        run (input.next) and becomes its own job, in the same conversation, the moment that run ends (_promote); the
        run is marked to stop. One active job per owner stays a database rule; one waiting message per run. site: the
        website the job was queued on (config.SITES); only that site's loop claims it (claim)."""
        fingerprint = hashlib.sha256(json.dumps(payload, sort_keys=True, separators=(',', ':')).encode()).hexdigest()
        with self.connect() as c:
            # C2: a namespaced key like every other edge-bff lock ('backtest:', 'layouts:', ...), so no other lock's key
            # can equal an owner's run lock
            c.execute('SELECT pg_advisory_xact_lock(hashtextextended(%s,0))', ('jobs:' + owner,))
            row = c.execute('SELECT * FROM edge_bff.jobs WHERE owner_key=%s AND submission_key=%s', (owner, key)).fetchone()
            waiting = c.execute("""SELECT * FROM edge_bff.jobs WHERE owner_key=%s AND input->'next'->>'submission_key'=%s""",
                                (owner, key)).fetchone()
            if row or waiting:
                if (row or waiting['input']['next'])['fingerprint'] != fingerprint:
                    raise StoreError('SUBMISSION_CONFLICT')
                return (row or self._waiting(waiting)), False
            active = c.execute("SELECT * FROM edge_bff.jobs WHERE owner_key=%s AND state IN ('QUEUED','RUNNING','RECOVERING')", (owner,)).fetchone()
            if active and (not after_stop or (active['input'] or {}).get('next')):
                raise StoreError('RUN_IN_PROGRESS')
            request_id = 'edge_'+secrets.token_hex(16)
            if active:
                job_input = {**payload, 'after_request_id': active['request_id']}
                nxt = {'request_id': request_id, 'submission_key': key, 'fingerprint': fingerprint, 'input': job_input}
                active = c.execute("""UPDATE edge_bff.jobs SET input=input||jsonb_build_object('stop_requested',true,'next',%s::jsonb)
                    WHERE request_id=%s RETURNING *""", (json.dumps(nxt), active['request_id'])).fetchone()
                return self._waiting(active), True
            row = c.execute('''INSERT INTO edge_bff.jobs(request_id,owner_key,submission_key,fingerprint,input,conversation_id,site)
                VALUES (%s,%s,%s,%s,%s,%s,%s) RETURNING *''',
                (request_id, owner, key, fingerprint, Jsonb(payload), payload.get('conversation_id'), site)).fetchone()
            return row, True

    @staticmethod
    def _waiting(holder):
        """The message waiting inside an active run, read like a job (QUEUED; FAILED once it was stopped)."""
        nxt = holder['input']['next']
        stopped = bool(nxt.get('stopped'))
        return {'request_id': nxt['request_id'], 'owner_key': holder['owner_key'], 'input': nxt['input'],
                'conversation_id': nxt['input'].get('conversation_id') or holder['conversation_id'],
                'state': 'FAILED' if stopped else 'QUEUED', 'state_version': 0, 'run_status': None,
                'error_code': 'STOPPED_BY_USER' if stopped else None, 'created_at': holder['updated_at'],
                'updated_at': holder['updated_at'], 'completed_at': holder['updated_at'] if stopped else None,
                'attempt_count': 0, 'lease_token': None}

    def _promote(self, c, ended):
        """The waiting message of a run that just ended becomes its own job, in the run's conversation (and site)."""
        nxt = (ended['input'] or {}).get('next')
        if not nxt:
            return
        job_input = dict(nxt['input'])
        if not job_input.get('conversation_id') and ended['conversation_id']:
            job_input['conversation_id'] = ended['conversation_id']
        stopped = bool(nxt.get('stopped'))
        c.execute('''INSERT INTO edge_bff.jobs(request_id,owner_key,submission_key,fingerprint,input,conversation_id,
                state,error_code,completed_at,site)
            VALUES (%s,%s,%s,%s,%s,%s,%s,%s,CASE WHEN %s THEN now() END,%s) ON CONFLICT DO NOTHING''',
            (nxt['request_id'], ended['owner_key'], nxt['submission_key'], nxt['fingerprint'], Jsonb(job_input),
             job_input.get('conversation_id'), 'FAILED' if stopped else 'QUEUED',
             'STOPPED_BY_USER' if stopped else None, stopped, ended.get('site') or BETA))

    def job(self, owner, request_id):
        with self.connect() as c:
            row = c.execute('SELECT * FROM edge_bff.jobs WHERE owner_key=%s AND request_id=%s', (owner, request_id)).fetchone()
            if not row:
                holder = c.execute("SELECT * FROM edge_bff.jobs WHERE owner_key=%s AND input->'next'->>'request_id'=%s",
                                   (owner, request_id)).fetchone()
                if holder:
                    return self._waiting(holder)
                raise StoreError('RUN_NOT_FOUND', 404)
            return row

    def stop_queued(self, owner, request_id):
        """The stop button on a run no worker has claimed: it ends here and never reaches Orc. None when a worker
        claimed it first (the row lock orders this against claim), so the caller stops it at Orc instead. A message
        waiting inside a run (S3) is marked stopped and becomes a stopped job when that run ends."""
        with self.connect() as c:
            changed = c.execute('''UPDATE edge_bff.jobs SET state='FAILED',error_code='STOPPED_BY_USER',
                state_version=state_version+1,updated_at=now(),completed_at=now()
                WHERE owner_key=%s AND request_id=%s AND state='QUEUED' AND lease_token IS NULL RETURNING *''',
                (owner, request_id)).fetchone()
            if changed:
                self._promote(c, changed)
                logger.info(json.dumps({'event':'job_state', 'request_id':changed['request_id'],
                                        'state':changed['state'], 'version':changed['state_version']}))
                return changed
            holder = c.execute("""UPDATE edge_bff.jobs SET input=jsonb_set(input,'{next,stopped}','true'::jsonb)
                WHERE owner_key=%s AND input->'next'->>'request_id'=%s AND state IN ('QUEUED','RUNNING','RECOVERING')
                RETURNING *""", (owner, request_id)).fetchone()
            return self._waiting(holder) if holder else None

    def claim(self, seconds, site=BETA):
        """The oldest job of this site (its website, config.SITES) that no lease holds, under a new lease; a job another
        site queued is never claimed here, so it is dispatched under the rules of the site that queued it (ERRORS
        R2-7)."""
        with self.connect() as c:
            row = c.execute('''SELECT * FROM edge_bff.jobs WHERE state IN ('QUEUED','RUNNING','RECOVERING')
                AND (lease_expires_at IS NULL OR lease_expires_at<now()) AND site=%s ORDER BY created_at
                FOR UPDATE SKIP LOCKED LIMIT 1''', (site,)).fetchone()
            if not row:
                return None
            token = secrets.token_hex(16)
            return c.execute('''UPDATE edge_bff.jobs SET lease_token=%s,lease_expires_at=now()+%s*interval '1 second',
                state=CASE WHEN attempt_count=0 THEN 'RUNNING' ELSE 'RECOVERING' END,
                state_version=state_version+1,updated_at=now() WHERE request_id=%s RETURNING *''',
                (token, seconds, row['request_id'])).fetchone()

    def active_conversation(self, owner, conversation_id):
        """A job of this conversation that has not ended (EXEC-DELETE refuses to hide it)."""
        with self.connect() as c:
            return c.execute("""SELECT request_id FROM edge_bff.jobs WHERE owner_key=%s AND conversation_id=%s
                AND state IN ('QUEUED','RUNNING','RECOVERING') LIMIT 1""", (owner, conversation_id)).fetchone()

    def active(self, owner):
        with self.connect() as c:
            return c.execute("SELECT request_id FROM edge_bff.jobs WHERE owner_key=%s AND state IN ('QUEUED','RUNNING','RECOVERING')", (owner,)).fetchone()

    def request_stop(self, owner, request_id):
        """Mark a queued or running job to stop (the worker never dispatches a marked job); the job, or None."""
        with self.connect() as c:
            return c.execute("""UPDATE edge_bff.jobs SET input=input||'{"stop_requested":true}'::jsonb
                WHERE owner_key=%s AND request_id=%s AND state IN ('QUEUED','RUNNING','RECOVERING') RETURNING *""",
                (owner, request_id)).fetchone()

    def interrupt_not_running(self, owner, request_id):
        """EXEC-FASTLANE V5 (C, user 2026-10-14 "saya terima untuk yang A dan C"): the stop button on a dispatched run
        Orc no longer runs (its process restarted) ends it INTERRUPTED at once instead of "Recovering delivery" until
        the deadline; the job, or None when it already ended."""
        with self.connect() as c:
            changed = c.execute('''UPDATE edge_bff.jobs SET state='INTERRUPTED',error_code='STOPPED_NOT_RUNNING',
                state_version=state_version+1,updated_at=now(),completed_at=now(),lease_token=NULL,lease_expires_at=NULL
                WHERE owner_key=%s AND request_id=%s AND state IN ('RUNNING','RECOVERING') AND attempt_count>0
                RETURNING *''', (owner, request_id)).fetchone()
            if changed:
                self._promote(c, changed)
                logger.info(json.dumps({'event':'job_state', 'request_id':changed['request_id'],
                                        'state':changed['state'], 'version':changed['state_version'],
                                        'reason':'STOPPED_NOT_RUNNING'}))
            return changed

    def heartbeat(self, request_id, token, seconds):
        with self.connect() as c:
            return bool(c.execute('''UPDATE edge_bff.jobs SET lease_expires_at=now()+%s*interval '1 second'
                WHERE request_id=%s AND lease_token=%s AND lease_expires_at>now() AND state IN ('RUNNING','RECOVERING')''',
                (seconds, request_id, token)).rowcount)

    def attempted(self, row):
        with self.connect() as c:
            return bool(c.execute('''UPDATE edge_bff.jobs SET attempt_count=attempt_count+1
                WHERE request_id=%s AND lease_token=%s AND lease_expires_at>now() AND state NOT IN ('FINISHED','FAILED','INTERRUPTED')''',
                (row['request_id'], row['lease_token'])).rowcount)

    def transition(self, row, state, *, conversation_id=None, run_status=None, error_code=None, title=None):
        terminal = state in TERMINAL
        with self.connect() as c:
            changed = c.execute('''UPDATE edge_bff.jobs SET state=%s,conversation_id=COALESCE(%s,conversation_id),
                run_status=%s,error_code=%s,state_version=state_version+1,updated_at=now(),
                completed_at=CASE WHEN %s THEN now() ELSE NULL END,
                lease_token=CASE WHEN %s THEN NULL ELSE lease_token END,
                lease_expires_at=CASE WHEN %s THEN NULL ELSE lease_expires_at END
                WHERE request_id=%s AND lease_token=%s AND lease_expires_at>now() AND state NOT IN ('FINISHED','FAILED','INTERRUPTED') RETURNING *''',
                (state, conversation_id, run_status, error_code, terminal, terminal, terminal,
                 row['request_id'], row['lease_token'])).fetchone()
            if changed and changed['conversation_id']:
                self._index(c, changed, title)
            if changed and terminal:
                self._promote(c, changed)
            if changed:
                logger.info(json.dumps({'event':'job_state', 'request_id':changed['request_id'],
                                        'state':changed['state'], 'version':changed['state_version']}))
            return changed

    def _index(self, c, row, title=None):
        """The conversation's row in the list. EXEC-UI-1012 C: the first-message router's short title replaces the
        provisional one (the first 80 characters of the question) once; a title the user set is never overwritten."""
        provisional = row['input']['message'][:80]
        c.execute('''INSERT INTO edge_bff.conversation_ui(owner_key,conversation_id,title)
            VALUES (%s,%s,%s) ON CONFLICT (owner_key,conversation_id) DO UPDATE SET updated_at=now(),
            title=CASE WHEN %s::text IS NOT NULL AND conversation_ui.title=%s THEN %s ELSE conversation_ui.title END''',
            (row['owner_key'], row['conversation_id'], title or provisional, title, provisional, title))

    def list_conversations(self, owner, query='', bookmarked=False, offset=0, limit=30):
        """The visible conversations (EXEC-DELETE: a hidden one is left out), each with its latest question for the
        list's second line (EXEC-UI-1012 B1), and that question's delivery state and Orc status, so the list's status
        dot is coloured for a conversation this page has not opened yet (user 2026-10-31, M317)."""
        with self.connect() as c:
            return c.execute('''SELECT u.*, l.message AS last_message, l.state AS last_state, l.run_status AS last_run_status
                FROM edge_bff.conversation_ui u LEFT JOIN LATERAL (SELECT j.input->>'message' AS message, j.state, j.run_status
                    FROM edge_bff.jobs j WHERE j.owner_key=u.owner_key AND j.conversation_id=u.conversation_id
                    ORDER BY j.created_at DESC LIMIT 1) l ON true WHERE u.owner_key=%s AND u.hidden_at IS NULL AND u.kind<>'SIDE'
                AND (u.title ILIKE %s OR EXISTS (SELECT 1 FROM edge_bff.jobs q WHERE q.owner_key=u.owner_key
                     AND q.conversation_id=u.conversation_id AND q.input->>'message' ILIKE %s))
                AND (NOT %s OR u.bookmarked) ORDER BY u.updated_at DESC,u.conversation_id
                LIMIT %s OFFSET %s''', (owner, '%'+query+'%', '%'+query+'%', bookmarked, limit, offset)).fetchall()

    def add_branch(self, owner, conversation_id, title, kind, parent_conversation_id, parent_request_id):
        """EXEC-ASK-BRANCH (user 2026-10-24): the list row of a conversation Orc made to continue an answer. A second
        side chat for the same answer is never made: the one already there is returned (unique per answer)."""
        with self.connect() as c:
            row = c.execute('''INSERT INTO edge_bff.conversation_ui(owner_key,conversation_id,title,kind,
                    parent_conversation_id,parent_request_id) VALUES (%s,%s,%s,%s,%s,%s)
                ON CONFLICT DO NOTHING RETURNING *''', (owner, conversation_id, title[:200] or 'Branch', kind,
                                                     parent_conversation_id, parent_request_id)).fetchone()
            return row or self.side_chat(owner, parent_request_id)

    def side_chat(self, owner, request_id):
        """The side chat of one answer, or None."""
        with self.connect() as c:
            return c.execute('''SELECT * FROM edge_bff.conversation_ui
                WHERE owner_key=%s AND kind='SIDE' AND parent_request_id=%s''', (owner, request_id)).fetchone()

    def side_chats(self, owner, request_ids):
        """EXEC-ASK-BRANCH Q2 (user 2026-10-24): the side chats of these answers with how many questions each holds,
        for the link under each answer (side chats are not in the conversation list)."""
        if not request_ids:
            return {}
        with self.connect() as c:
            rows = c.execute('''SELECT u.parent_request_id, u.conversation_id,
                    (SELECT count(*) FROM edge_bff.jobs j WHERE j.owner_key=u.owner_key
                     AND j.conversation_id=u.conversation_id) AS questions
                FROM edge_bff.conversation_ui u
                WHERE u.owner_key=%s AND u.kind='SIDE' AND u.parent_request_id=ANY(%s)''',
                (owner, list(request_ids))).fetchall()
        return {r['parent_request_id']: {'conversation_id': r['conversation_id'], 'questions': r['questions']}
                for r in rows}

    def hide(self, owner, conversation_id):
        """EXEC-DELETE (user 2026-10-12: "hanya sembunyikan di front end tapi backend bisa akses if needed"): the
        conversation leaves the list; Orc keeps its history and results under its own retention."""
        with self.connect() as c:
            row = c.execute('''UPDATE edge_bff.conversation_ui SET hidden_at=COALESCE(hidden_at,now())
                WHERE owner_key=%s AND conversation_id=%s RETURNING conversation_id, hidden_at''',
                (owner, conversation_id)).fetchone()
            if not row:
                raise StoreError('CONVERSATION_NOT_FOUND', 404)
            return row

    def conversation(self, owner, conversation_id):
        with self.connect() as c:
            row = c.execute('SELECT * FROM edge_bff.conversation_ui WHERE owner_key=%s AND conversation_id=%s',
                            (owner, conversation_id)).fetchone()
            if not row:
                raise StoreError('CONVERSATION_NOT_FOUND', 404)
            return row

    def preferences(self, owner, conversation_id, *, bookmarked=None, title=None, request_id=None, pinned=None):
        with self.connect() as c:
            row = c.execute('SELECT * FROM edge_bff.conversation_ui WHERE owner_key=%s AND conversation_id=%s FOR UPDATE',
                            (owner, conversation_id)).fetchone()
            if not row:
                raise StoreError('CONVERSATION_NOT_FOUND', 404)
            pins = row['pinned_request_ids']
            if request_id:
                pins = [x for x in pins if x != request_id]
                if pinned:
                    pins.append(request_id)
                if len(pins) > 500:
                    raise StoreError('PIN_LIMIT', 422)
            return c.execute('''UPDATE edge_bff.conversation_ui SET bookmarked=%s,title=%s,pinned_request_ids=%s,
                updated_at=now() WHERE owner_key=%s AND conversation_id=%s RETURNING *''',
                (row['bookmarked'] if bookmarked is None else bookmarked, title or row['title'], pins,
                 owner, conversation_id)).fetchone()

    # ---- the hourly housekeeping (worker.Housekeeping; ERRORS R2-33) ---------------------------------------------------
    # Each purge is its own transaction, in batches of at most `limit` rows, so one that fails (a timeout, a lock wait, a
    # missing grant) rolls back only itself and never stops another purge or a queue. A batch takes a try-lock on its
    # purge: while another edge-bff (the other website) runs the same purge, this one skips the batch.

    def purge(self, name, limit):
        """One batch of the purge `name` (PURGES): the rows it deleted, or None when another instance holds the purge."""
        with self.connect() as c:
            if not c.execute('SELECT pg_try_advisory_xact_lock(hashtextextended(%s,0)) AS held',
                             ('housekeeping:' + name,)).fetchone()['held']:
                return None
            return PURGES[name](c, limit)

    def cleanup_sessions(self):
        """Every purge to the end, each batch in its own transaction (one call, as a test or an operator makes it)."""
        for name in PURGES:
            while (self.purge(name, PURGE_BATCH) or 0) >= PURGE_BATCH:
                pass


def purge_sessions(c, limit=None):
    """Sessions past their end, and sessions revoked more than a day ago (at most limit rows; None = every one)."""
    return c.execute('''DELETE FROM edge_bff.sessions WHERE token_hash IN (SELECT token_hash FROM edge_bff.sessions
        WHERE expires_at<now() OR revoked_at<now()-interval '1 day' LIMIT %s)''', (limit,)).rowcount


PURGE_BATCH = 500
# EXEC-CHART-PATTERNS CP57: a Pattern Scan port event (edge_bff.pattern_scan_events, app/pattern_scan.py) is kept this long,
# the alert log's 90 days (its consumer reads the events in order, well within it)
PATTERN_SCAN_EVENT_DAYS = 90


def purge_pattern_scan_events(c, limit=None):
    """Port events older than PATTERN_SCAN_EVENT_DAYS; nothing before migration 20261217_020 is applied."""
    if c.execute("SELECT to_regclass('edge_bff.pattern_scan_events') IS NOT NULL AS ok").fetchone()['ok'] is not True:
        return 0
    return c.execute('''DELETE FROM edge_bff.pattern_scan_events WHERE event_id IN (SELECT event_id FROM edge_bff.pattern_scan_events
        WHERE created_at < now() - make_interval(days => %s) ORDER BY event_id LIMIT %s)''', (PATTERN_SCAN_EVENT_DAYS, limit)).rowcount


# name -> purge(connection, limit) -> rows deleted; each runs hourly in worker.Housekeeping, in this order. EXEC-MU-ACCOUNTS
# Phase 0: throttle rows older than 2 days; Phase 1: registrations never verified, after 24 h (their identity and codes
# cascade); ERRORS R2-24: then, each batch in a transaction of its own (seeing the registrations purged before it), the
# outbox rows of addresses left with no account (migration 20261119_012; the only delete of the outbox edge-bff can make);
# the retention decided 2026-11-19 ("a", 30 days): the outbox purge also takes every address's rows after 30 days, and
# the used email codes and the handled webhook deliveries go after 30 days (accounts.purge_codes, mailer.purge_hook_events);
# Phase 4 (the user, 2026-11-22: "2B"): a support ticket's images 90 days after it is marked done (support.purge_support_images)
PURGES = {'sessions': purge_sessions, 'throttle': purge_throttle, 'pending': purge_pending, 'outbox': purge_outbox,
          'codes': purge_codes, 'hook_events': purge_hook_events, 'support_images': purge_support_images,
          # EXEC-SYNC-15DES: an admins' notice 90 days after it was written (notices.purge_notices)
          'notices': purge_notices,
          # EXEC-TERMINAL-ALERTS (UD335 8A): an alert's log row 90 days after it fired (alerts.purge_alert_events)
          'alert_events': purge_alert_events,
          # EXEC-ALERT-TELEGRAM: a message to Telegram 30 days after it was made, and the link codes nobody used
          'telegram': purge_telegram,
          # EXEC-CHART-PATTERNS CP57: a Pattern Scan port event 90 days after it was written (purge_pattern_scan_events)
          'pattern_scan_events': purge_pattern_scan_events}
