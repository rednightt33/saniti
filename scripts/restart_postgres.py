#!/usr/bin/env python3
"""Postgres memory: the page cache dropped every 30 minutes without a restart, and a restart only on request.

EXEC-PG-EVICT (UD206, ERRORS M660, M443; the user 2026-12-12: "Go bangun opsi A, restart terjadwal dimatikan ... Should
take into M443 to ensure that restart tidak beririsan dengan trigger masalah M443. Tombol restart manual juga... Restart
manual setelah that JOB besar selesai"). Before it: EXEC-PG-RESTART-CRON (a restart at 09:45 and 20:45 WIB) and M319.

Why: a large read or write leaves Linux page cache that Railway bills as Postgres memory until it is reclaimed (2 GB, the
limit, for hours after the daily chain, M660). public.evict_file_cache() (migration 20261212_050) drops it in seconds:
posix_fadvise(DONTNEED) on every file of the data directory, run by Postgres itself; no restart, no connection cut, the
data untouched (dev test 1,907 -> 224 MB in 1.4 s). A restart (about 12 s without the database) is now only the
Telegram button's, and it never cuts a job (M443).

Guards (checks()), read at one minute:
  time (a run stops at once): a cron of another service that works on this Postgres within --margin minutes either side
       of a restart (45), or due within EVICT_AHEAD_MINUTES of an eviction (10, nothing behind: an eviction takes seconds and
       cuts nothing, and a job still at work is seen by the work guards, ERRORS M1804); its own cron left out; works_here: a
       service that holds this database's address, read live, so a job of another database never counts (M1177); the B6 windows (00:00-01:45 and 12:00-13:20 UTC, the publisher's),
       or the database activity cannot be read (activity_unreadable: a role that does not see the other sessions, such as
       pgweb, would see no job, M443);
  work (waited for by a restart and by a Run Now eviction, a scheduled eviction waits for the next tick instead):
       active_statements  another client statement runs
       open_transaction   a client session is idle in a transaction (M443)
       job_running        a client session holds an advisory lock: a declared job, the publisher (terminal_publish_run),
                          a loader (terminal_publish_write), a run_job.sh job (db_long_job), a backtest slot (M443); the
                          class only_copy, held for life by an always-on service, is no job (M1592)
       broker_round       a Stockbit round is RUNNING with a heartbeat younger than 10 minutes (the publisher's rule, M413)
       user_runs          an EDGE job or an orc turn is running (M340); runs_unreadable when that cannot be read
       autovacuum         an autovacuum worker runs (an eviction only: it refills the cache, M660 item 7b)
  memory: the newest 5-minute Postgres memory; a scheduled eviction needs PG_EVICT_MIN_GB (0.5; Postgres at rest is
       0.24-0.25 GB), a Run Now eviction and a restart ignore it.

A postgres-memory-cron run (--cron; cronSchedule EVICT_SCHEDULE, every 30 minutes at :15 and :45) is one of:
  manual-telegram  the Telegram button (/restart_postgres) wrote RESTART_POSTGRES in "Telegram_Command_Log" within 15
                   minutes and Postgres has not started since: a RESTART once every guard passes, waiting up to
                   PG_RESTART_WAIT_MINUTES (60) for the work guards, so it comes after a running job ends;
  scheduled        its own cronSchedule fired within SCHEDULE_SLACK_MINUTES: an EVICTION when the automatic cleanup is
                   on (PG_EVICT_AUTO, then the newest PG_AUTO_ON/PG_AUTO_OFF of Telegram, default on), memory is at
                   least PG_EVICT_MIN_GB and every guard passes; otherwise nothing (the next tick tries again);
  manual-railway   any other start (Railway Run Now, `--evict-now`, run_job.sh after a large write): an EVICTION now,
                   memory and the switch ignored, waiting up to EVICT_WAIT_MINUTES (30) for the work guards.
  After it an eviction run does the same for every other Postgres it was given the address of: one variable EVICT_URL_<NAME> each,
  <NAME> the service's name in capitals with _ (EVICT_URL_POSTGRES_ASSETS), whose database has evict_file_cache(). Its time guards are
  those above for that database, its memory threshold holds for a Run Now too, the work guards are the function's own (statements, autovacuum, a
  declared job), and its log line names the database. It sends nothing to Telegram, and never touches the first one's outcome (evict_other).
  PG_RESTART_MODE "check" decides and reports without acting, "apply" acts.
  Telegram (telegram-monitor source Postgres_Restart): evicted, refused, failed, check; for a restart also manual,
  started and success. A scheduled run that does nothing sends nothing (its log line says why), but for one a day
  (STUCK_TICK) when the time guards leave no tick of the next 24 hours free, or a session older than LONG_HOURS holds a lock:
  refused, for the cleaning and the button would stay shut and nobody would know (M1177: 30 hours; M1592: a day).

Hand use (an agent): python3 scripts/restart_postgres.py [--apply] [--force] [--margin 45] prints the verdict of a
restart (--apply restarts when every guard passes; --force skips only the memory threshold, never a job guard);
--evict-now presses Run Now on postgres-memory-cron (an eviction there, guards included); --memory prints one line with
Postgres's memory. From an agent session the database is read through pgweb, which does not see the other sessions,
so a hand restart is refused (activity_unreadable): a restart is the Telegram button's.

Credentials (ERRORS M433), the first one Railway accepts: RAILWAY_RESTART_TOKEN (postgres-memory-cron) or RAILWAY_TOKEN
(project tokens), then RAILWAY_API_TOKEN (an account or agent-session token, sent as Bearer). When none works the
script prints one line "POSTGRES_RESTART NOT_RUN: ..." and exits 4. DATABASE_URL when set (read-only session),
otherwise pgweb. Nothing secret is printed; the output names the variable that worked.
"""
import argparse
import json
import os
import re
import sys
import time
import urllib.error
import urllib.parse
import urllib.request
from datetime import datetime, timedelta, timezone
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
PID, ENV = '8aef1702-030b-49cb-9df7-5ac2e0a42691', '4d3e5af2-302b-4a2e-84e2-7d7476d6ff49'   # PROJECT_CONTEXT.md
B6 = [((0, 0), (1, 45)), ((12, 0), (13, 20))]       # user rule B6: no maintenance in these UTC windows
WIB = timezone(timedelta(hours=7))
SOURCE = 'Postgres_Restart'                         # telegram-monitor source (parse_postgres_restart)
SERVICE = 'postgres-memory-cron'
EVICT_SCHEDULE = '15,45 * * * *'                    # every 30 minutes, off the :00/:30 ticks the other crons start on
STUCK_TICK = (2, 15)                                # the tick (UTC, 09:15 WIB) that tells when no tick is free (M1177)
LONG_HOURS = 12                                     # no job works this long on one connection (the broker round of 2026-12-27: 3.3 hours)
SCHEDULE_SLACK_MINUTES = 10                         # a start this long after its own cron fired is that tick's run
MANUAL_TELEGRAM_MINUTES = 15                        # a RESTART_POSTGRES command this recent makes the run manual
WAIT_STEP_SECONDS = 300
EVICT_MIN_GB = 0.5                                  # Postgres at rest is 0.24-0.25 GB (M660); tails of 0.4-0.75 GB stay
EVICT_AHEAD_MINUTES = 10                            # no eviction this shortly before a cron of the same database: it would read it all again
EVICT_URL = 'EVICT_URL_'                            # the address of another Postgres to clean, by its service's name
EVICT_WAIT_MINUTES = 30                             # a Run Now eviction waits this long for the work guards
HARD = ('cron_due', 'b6_window', 'activity_unreadable')
SOFT = ('active_statements', 'open_transaction', 'job_running', 'broker_round', 'user_runs', 'runs_unreadable')
EVICT_ONLY = ('autovacuum',)
# the function's refusal codes, as the cron's reasons
EVICT_REFUSALS = {'busy_statements': 'active_statements', 'autovacuum': 'autovacuum', 'job': 'job_running'}
# a Stockbit round is working while its row is RUNNING and stamped within ROUND_STALE_MINUTES (apps/terminal-publisher
# publisher.py ROUNDS_RUNNING_SQL, ROUND_RUNNING_HOURS 6, ROUND_STALE_MINUTES 10, ERRORS M413; the same rule, compared by
# scripts/tests/test_restart_postgres.py)
ROUND_RUNNING_HOURS = 6
ROUND_STALE_MINUTES = 10


# ERRORS M433: the Railway credential is whichever the place running this has, tried in this order. A project token
# (postgres-memory-cron's own, or an agent's) goes in the Project-Access-Token header; an account or session token
# (an agent session behind its network proxy) goes in Authorization: Bearer. A credential Railway refuses is skipped
# and the next one is tried; the one that worked is kept for the run. Only the variable names are ever printed.
CREDENTIALS = (('RAILWAY_RESTART_TOKEN', 'Project-Access-Token'), ('RAILWAY_TOKEN', 'Project-Access-Token'),
               ('RAILWAY_API_TOKEN', 'Authorization'))
AUTH_REFUSED = ('not authorized', 'unauthorized', 'invalid token', 'authentication')
_auth = {'name': None, 'tried': []}


class RailwayAuthError(SystemExit):
    """No credential of CREDENTIALS reached Railway; main() prints POSTGRES_RESTART NOT_RUN instead of a traceback."""


def cli_env():
    """The environment for the `railway` CLI: as here, except a RAILWAY_TOKEN Railway refuses is left out so the CLI
    uses the session's own credential (M433; the CLI cannot combine a project token with an agent proxy's)."""
    import shutil
    env = dict(os.environ, _=shutil.which('railway') or 'railway')   # the CLI reads its own path from $_
    if os.environ.get('RAILWAY_TOKEN'):
        if _auth['name'] is None:
            gql('query($id:String!){project(id:$id){name}}', {'id': PID})
        if _auth['name'] != 'RAILWAY_TOKEN':
            env.pop('RAILWAY_TOKEN')
    return env


def candidates():
    """(variable name, header) for every credential set here, in CREDENTIALS order; the one that worked first."""
    found = [(n, h) for n, h in CREDENTIALS if os.environ.get(n)]
    if _auth['name']:
        found.sort(key=lambda c: c[0] != _auth['name'])
    return found


def _post(query, variables, name, header):
    value = os.environ[name]
    headers = {'Content-Type': 'application/json', 'User-Agent': 'saniti-restart-postgres/3',
               header: f'Bearer {value}' if header == 'Authorization' else value}
    req = urllib.request.Request('https://backboard.railway.com/graphql/v2',
                                 json.dumps({'query': query, 'variables': variables}).encode(), headers)
    try:
        return json.loads(urllib.request.urlopen(req, timeout=60).read())
    except urllib.error.HTTPError as e:
        if e.code in (401, 403):
            return None                              # refused: try the next credential
        raise


def gql(query, variables):
    tried = []
    for name, header in candidates():
        body = _post(query, variables, name, header)
        errors = (body or {}).get('errors') or []
        if body is None or (errors and body.get('data') is None
                            and all(any(w in str(e.get('message', '')).lower() for w in AUTH_REFUSED) for e in errors)):
            tried.append(name)
            continue
        _auth['name'] = name
        if errors:
            raise SystemExit('Railway refused: ' + '; '.join(str(e.get('message'))[:200] for e in errors))
        return body['data']
    _auth['tried'] = tried
    names = ', '.join(n for n, _ in CREDENTIALS)
    raise RailwayAuthError(f'Railway refused every credential set here ({", ".join(tried) or "none set"}; '
                           f'one of {names} is needed)')


def query(sql):
    """Rows of a read-only statement: DATABASE_URL in a read-only session when set (postgres-memory-cron), else pgweb
    (role pgweb, read-only). Returns {'rows': [...]} or {'error': ...}."""
    url = os.environ.get('DATABASE_URL')
    if url:
        import psycopg
        try:
            with psycopg.connect(url, autocommit=True, connect_timeout=30,
                                 options='-c default_transaction_read_only=on -c statement_timeout=30000') as c:
                return {'rows': [list(r) for r in c.execute(sql).fetchall()]}
        except Exception as e:                       # noqa: BLE001  (reported, never raised: a guard reads it)
            return {'error': type(e).__name__}
    sys.path.insert(0, str(ROOT / 'verification/terminal_api'))
    import pgq
    return pgq.q(sql)


def run_kind(now, telegram_manual, own_cron):
    """manual-telegram, scheduled or manual-railway (module text). `own_cron` is this service's live cronSchedule."""
    if telegram_manual:
        return 'manual-telegram'
    if own_cron and any(cron_matches(own_cron, now - timedelta(minutes=k)) for k in range(SCHEDULE_SLACK_MINUTES + 1)):
        return 'scheduled'
    return 'manual-railway'


def held_long(rows, now):
    """Whether a lock or a transaction belongs to a session older than any job (LONG_HOURS): a service that holds one for life."""
    return any(now - datetime.fromisoformat(r[3]) > timedelta(hours=LONG_HOURS) for r in rows or [] if r[3])


def at_tick(now, tick):
    """Whether the run that started at `now` is the one of the tick (hour, minute) of this day."""
    late = now - now.replace(hour=tick[0], minute=tick[1], second=0, microsecond=0)
    return timedelta(0) <= late <= timedelta(minutes=SCHEDULE_SLACK_MINUTES)


def cron_matches(expr, t):
    """True when the 5-field cron expression fires at minute t (UTC; lists, ranges, steps and *)."""
    fields = expr.split()
    if len(fields) != 5:
        return False
    vals = [t.minute, t.hour, t.day, t.month, t.isoweekday() % 7]

    def ok(field, v):
        for part in field.split(','):
            step = 1
            if '/' in part:
                part, s = part.split('/')
                step = int(s)
            if part == '*':
                lo, hi = 0, 59
            elif '-' in part:
                lo, hi = map(int, part.split('-'))
            else:
                lo = hi = int(part)
            if lo <= v <= hi and (v - lo) % step == 0:
                return True
        return False
    return all(ok(f, v) for f, v in zip(fields, vals))


def services_by_name():
    """The project's services that have an instance in this environment (ENV). ERRORS M584: a service of another
    environment only (staging's DB2, market-brief-staging-poc) has no instance here, and asking its cron schedule in ENV is
    refused ("ServiceInstance not found"), which stopped every restart and its cron guard."""
    s = gql('query($id:String!){project(id:$id){services{edges{node{id name serviceInstances{edges{node{environmentId}}}}}}}}',
            {'id': PID})
    return {e['node']['name']: e['node']['id'] for e in s['project']['services']['edges']
            if any(i['node']['environmentId'] == ENV for i in ((e['node'].get('serviceInstances') or {}).get('edges') or []))}


def cron_schedules(services):
    out = {}
    for name, sid in services.items():
        si = gql('query($s:String!,$e:String!){serviceInstance(serviceId:$s,environmentId:$e){cronSchedule}}',
                 {'s': sid, 'e': ENV})['serviceInstance']
        if (si or {}).get('cronSchedule'):
            out[name] = si['cronSchedule']
    return out


def crons_due(crons, now, margin, skip=None, behind=None):
    """(service, '<service> (<cron>) at HH:MM UTC') for every cron of another service firing within margin minutes of now;
    `behind`: how far back, when not as far as ahead."""
    due = []
    for name, cron in crons.items():
        if name == skip:
            continue
        for k in range(-(margin if behind is None else behind), margin + 1):
            t = now + timedelta(minutes=k)
            if cron_matches(cron, t):
                due.append((name, f'{name} ({cron}) at {t:%H:%M} UTC'))
                break
    return due


def addresses(services, name='Postgres', url=None):
    """How a service reaches a Postgres: the private host of the address this service was given (DATABASE_URL) and the public proxies."""
    host = urllib.parse.urlsplit(url or os.environ.get('DATABASE_URL') or '').hostname or 'postgres.railway.internal'
    proxies = gql('query($s:String!,$e:String!){tcpProxies(serviceId:$s,environmentId:$e){domain proxyPort}}',
                  {'s': services[name], 'e': ENV})['tcpProxies']
    return [host] + [f"{p['domain']}:{p['proxyPort']}" for p in proxies or []]


def works_here(services, database='Postgres', url=None):
    """A test for crons_due's names: does the service work on this Postgres (`database`, at `url`)? ERRORS M1177: the guard counted every cron of
    the project, so asset-publisher, hourly on Postgres-Assets, left no moment free and the cleaning stopped for 30 hours.
    Derived from the live settings: a service works here when one of its variables holds this database's address, however
    the variable is named or composed. Only the answer is kept, never a value. A service whose variables cannot be read, or
    has none, counts as before."""
    known, found = {}, []

    def here(name):
        if name not in known:
            known[name] = True
            try:
                if not found:
                    found.extend(addresses(services, database, url))
                values = gql('query($p:String!,$e:String!,$s:String!){variables(projectId:$p,environmentId:$e,serviceId:$s)}',
                             {'p': PID, 'e': ENV, 's': services[name]})['variables']
                at = re.compile('|'.join(rf'(?<![\w.-]){re.escape(a)}(?![\w.-])' for a in found), re.I)
                known[name] = not values or any(at.search(str(v)) for v in values.values())
            except (SystemExit, Exception) as e:     # noqa: BLE001  (unread: it counts, and the log says so)
                log(guard='works_here', service=name, unread=type(e).__name__)
        return known[name]
    return here


def stuck(crons, now, margin, skip, here, behind=None):
    """Whether the time guards leave no tick of the next 24 hours free."""
    ticks = [t for t in (now + timedelta(minutes=k) for k in range(24 * 60)) if cron_matches(EVICT_SCHEDULE, t)]
    ours = {n: c for n, c in crons.items() if n != skip and here(n)}
    return not any(in_b6(t) is None and not crons_due(ours, t, margin, behind=behind) for t in ticks)


def in_b6(now):
    return next((f'{h1:02d}:{m1:02d}-{h2:02d}:{m2:02d}' for (h1, m1), (h2, m2) in B6
                 if (h1, m1) <= (now.hour, now.minute) <= (h2, m2)), None)


def memory_gb(services, since_minutes=30, name='Postgres'):
    now = datetime.now(timezone.utc)
    m = gql('query($p:String!,$e:String!,$s:String!,$d:DateTime!){metrics(projectId:$p,environmentId:$e,serviceId:$s,'
            'startDate:$d,measurements:[MEMORY_USAGE_GB],sampleRateSeconds:300){values{ts value}}}',
            {'p': PID, 'e': ENV, 's': services[name], 'd': (now - timedelta(minutes=since_minutes)).isoformat()})
    # EXEC-PG-MEMORY (2026-11-03): the newest 5-minute value; an hourly average lags behind a restart
    vals = [v for x in m['metrics'] for v in x['values']]
    return max(vals, key=lambda v: v['ts']) if vals else None


def user_runs():
    """(active EDGE jobs, running orc turns) of the last 2 hours (ERRORS M340), or None when unreadable."""
    r = query("SELECT (SELECT count(*) FROM edge_bff.jobs WHERE state IN ('QUEUED','RUNNING','RECOVERING') "
              "AND updated_at > now() - interval '2 hours'), "
              "(SELECT count(*) FROM public.\"AI_conversation_turn\" WHERE status = 'RUNNING' "
              "AND created_at > now() - interval '2 hours')")
    return tuple(r['rows'][0]) if 'rows' in r else None


# ERRORS M1592: an advisory lock says "a job is working", but for the class `only_copy`, two keys, the first hashtext('only_copy'):
# an always-on service holds one for as long as it lives so that two copies never work at once. public.evict_file_cache() has the
# same words (database/migrations/20261229_010_evict_leaves_out_only_copy.sql)
JOB_LOCK = """l.locktype = 'advisory' AND l.granted AND NOT (l.objsubid = 2 AND l.classid = hashtext('only_copy')::oid)"""
# M443: what is working now, including work that pauses between statements; read as one statement
ACTIVITY_SQL = f"""SELECT
  (SELECT rolsuper OR pg_has_role(current_user, 'pg_read_all_stats', 'member') FROM pg_roles WHERE rolname = current_user),
  count(*) FILTER (WHERE backend_type = 'client backend' AND state = 'active' AND pid <> pg_backend_pid()),
  count(*) FILTER (WHERE backend_type = 'client backend' AND state LIKE 'idle in transaction%%'),
  (SELECT count(DISTINCT l.pid) FROM pg_locks l JOIN pg_stat_activity a ON a.pid = l.pid
    WHERE {JOB_LOCK} AND a.backend_type = 'client backend' AND l.pid <> pg_backend_pid()),
  (SELECT count(*) FROM public."Monitoring_Stockbit_Update" WHERE status = 'RUNNING'
    AND started_at > now() - make_interval(hours => {ROUND_RUNNING_HOURS})
    AND updated_at > now() - make_interval(mins => {ROUND_STALE_MINUTES})),
  count(*) FILTER (WHERE backend_type = 'autovacuum worker')
FROM pg_stat_activity"""
# the sessions behind job_running and open_transaction, for the log (names and start times, never their queries)
HOLDERS_SQL = f"""SELECT a.application_name, a.usename, a.state, a.backend_start::text, a.xact_start::text
FROM pg_stat_activity a WHERE a.backend_type = 'client backend' AND a.pid <> pg_backend_pid()
  AND (a.state LIKE 'idle in transaction%%' OR EXISTS (SELECT 1 FROM pg_locks l WHERE l.pid = a.pid
       AND {JOB_LOCK})) LIMIT 10"""


def activity():
    """{readable, active_statements, open_transaction, job_running, broker_round, autovacuum} or None (unreadable)."""
    r = query(ACTIVITY_SQL.replace('%%', '%'))
    if 'rows' not in r or not r['rows']:
        return None
    keys = ('readable', 'active_statements', 'open_transaction', 'job_running', 'broker_round', 'autovacuum')
    return dict(zip(keys, r['rows'][0]))


def holders():
    r = query(HOLDERS_SQL.replace('%%', '%'))
    return r.get('rows', [])


def checks(args, services=None, crons=None):
    """Every guard at this minute: (out, services); out['reasons'] holds the codes, out['refusals'] the words.
    args.min_gb (memory), args.margin, args.behind, args.self_service, args.evict (an eviction also waits for autovacuum)."""
    now = datetime.now(timezone.utc).replace(second=0, microsecond=0)
    services = services or services_by_name()
    out = {'now': now.isoformat(), 'refusals': [], 'reasons': []}

    def refuse(code, text):
        out['reasons'].append(code)
        out['refusals'].append(text)
    # memory (decided by the caller: a Run Now eviction and a restart ignore it)
    mem = memory_gb(services)
    out['postgres_memory_gb'] = mem['value'] if mem else None
    min_gb = getattr(args, 'min_gb', EVICT_MIN_GB)
    if out['postgres_memory_gb'] is None or out['postgres_memory_gb'] < min_gb:
        refuse('memory_low', f"memory {out['postgres_memory_gb']} GB is below {min_gb} GB: nothing to free")
    # time: B6 and the other services' crons
    window = in_b6(now)
    if window:
        refuse('b6_window', f'inside the B6 window {window} UTC')
    crons = cron_schedules(services) if crons is None else crons
    due = crons_due(crons, now, getattr(args, 'margin', 45), getattr(args, 'self_service', None), getattr(args, 'behind', None))
    here = works_here(services)
    ours = [text for name, text in due if here(name)]
    out['crons_elsewhere'] = [text for name, text in due if not here(name)]
    if ours:
        refuse('cron_due', 'a cron of this database runs within the margin: ' + '; '.join(ours))
    # work (M443, M340)
    act = activity()
    out['activity'] = act
    if act is None or not act['readable']:
        refuse('activity_unreadable', 'the other sessions cannot be read here (no superuser, no pg_read_all_stats): '
               'a job would look idle (ERRORS M443)')
    else:
        for code, text in (('active_statements', 'statements are running'),
                           ('open_transaction', 'sessions are idle in a transaction'),
                           ('job_running', 'sessions hold an advisory lock (a job is working)'),
                           ('broker_round', 'Stockbit rounds are running')):
            if act[code]:
                refuse(code, f'{act[code]} {text}')
        if getattr(args, 'evict', False) and act['autovacuum']:
            refuse('autovacuum', f"{act['autovacuum']} autovacuum workers are running")
        if act['open_transaction'] or act['job_running']:
            out['holders'] = holders()
    runs = user_runs()
    out['user_runs'] = {'edge_jobs': runs[0], 'orc_turns': runs[1]} if runs else None
    if runs is None:
        refuse('runs_unreadable', 'the active user runs could not be read (edge_bff.jobs, AI_conversation_turn)')
    elif any(runs):
        refuse('user_runs', f'a user run is active ({runs[0]} EDGE jobs, {runs[1]} orc turns; ERRORS M340)')
    return out, services


def site_ready_urls():
    """{service name: its /ready URL} of every website of the project, so a restart is done only when each answers again
    (ERRORS M513 S7: the beta and, since the switch-on, the live site): a service of this environment whose healthcheck
    is /ready and that has a public domain (its Railway domain, else its first custom domain). Private services (orc,
    terminal-api, the workers) have no public domain and are left out. Read in one call through the same Railway
    credential as every other call (M433: the CLI may not hold one). EDGE_BFF_URL, when set, is the one URL (a manual
    check)."""
    url = os.environ.get('EDGE_BFF_URL')
    if url:
        return {'edge-bff': url}
    s = gql('query($id:String!){project(id:$id){services{edges{node{name serviceInstances{edges{node{environmentId '
            'healthcheckPath domains{serviceDomains{domain} customDomains{domain}}}}}}}}}}', {'id': PID})
    urls = {}
    for edge in s['project']['services']['edges']:
        for inst in edge['node']['serviceInstances']['edges']:
            node = inst['node']
            if node['environmentId'] != ENV or node['healthcheckPath'] != '/ready':
                continue
            domains = [d['domain'] for d in node['domains']['serviceDomains'] + node['domains']['customDomains']]
            if domains:
                urls[edge['node']['name']] = f'https://{domains[0]}/ready'
    return urls


def ready_status(url):
    for _ in range(6):
        try:
            return urllib.request.urlopen(url, timeout=30).status
        except urllib.error.HTTPError as e:
            code = e.code
        except Exception:                            # noqa: BLE001
            code = None
        time.sleep(10)
    return code


def readable_site_urls():
    """site_ready_urls, or {} when Railway cannot be read (the report then says EDGE not ready, never that Postgres did
    not come back: live checker after the switch-on, F4)."""
    try:
        return site_ready_urls()
    except Exception:                                # noqa: BLE001
        return {}


def sites_ready(urls=None):
    """{service: its /ready status} of every website; `urls` read before the restart (readable_site_urls), so no
    Railway read after it decides the report."""
    return {name: ready_status(url) for name, url in (readable_site_urls() if urls is None else urls).items()}


def worst_ready(statuses):
    """200 when every website answered 200, else the first other answer (None: no answer, or no website found): the
    one number telegram-monitor's message shows (edge_ready)."""
    if not statuses:
        return None
    return next((code for code in statuses.values() if code != 200), 200)


def postgres_start():
    r = query('SELECT pg_postmaster_start_time()::text')
    return r['rows'][0][0] if 'rows' in r else None


def restart(services):
    deps = gql('query($s:String!,$e:String!){deployments(first:5,input:{serviceId:$s,environmentId:$e}){edges{node{id status}}}}',
               {'s': services['Postgres'], 'e': ENV})
    dep = next(e['node']['id'] for e in deps['deployments']['edges'] if e['node']['status'] == 'SUCCESS')
    urls = readable_site_urls()                      # before the restart (F4)
    before = postgres_start()
    gql('mutation($id:String!){deploymentRestart(id:$id)}', {'id': dep})
    started = time.monotonic()
    after = None
    while time.monotonic() - started < 600:
        time.sleep(10)
        after = postgres_start()
        if after and after != before:
            break
    else:
        raise SystemExit('Postgres did not come back within 10 minutes; check the Railway dashboard')
    ready = sites_ready(urls)
    return {'deployment': dep, 'start_before': before, 'start_after': after,
            'seconds': round(time.monotonic() - started), 'sites_ready': ready, 'edge_bff_ready': worst_ready(ready)}


# ERRORS M662 (EXEC-WAKE-FIXES, the user 2026-12-13: "(b) coba ulang ±3 menit di setiap pengirim"): telegram-monitor
# sleeps when idle and a request can be lost while it wakes; the waits between tries cover about 3 minutes (179 s), the
# same in every sender (scripts/tests/test_notify_retry.py). telegram-monitor keeps each execution_id once, so a try
# that reached it before its answer was lost is not sent twice.
NOTIFY_RETRY_DELAYS = (2, 4, 8, 15, 30, 60, 60)


def notify(kind, run_id, event, details):
    """POST one fixed-shape message to telegram-monitor (source Postgres_Restart); never raises."""
    url, secret = os.environ.get('TELEGRAM_NOTIFY_URL'), os.environ.get('TELEGRAM_NOTIFY_SECRET')
    if not url or not secret:
        return 'not_configured'
    payload = {'source_table': SOURCE, 'execution_id': f'pg-restart-{kind}-{run_id}-{event}',
               'details': dict(details, kind=kind, event=event)}
    last = None
    for attempt in range(len(NOTIFY_RETRY_DELAYS) + 1):
        try:
            req = urllib.request.Request(url, json.dumps(payload).encode(), method='POST',
                                         headers={'Content-Type': 'application/json', 'X-Notify-Secret': secret})
            return json.loads(urllib.request.urlopen(req, timeout=20).read() or b'{}').get('status')
        except Exception as e:                       # noqa: BLE001
            last = type(e).__name__
            if attempt < len(NOTIFY_RETRY_DELAYS):
                time.sleep(NOTIFY_RETRY_DELAYS[attempt])
    print('PG_RESTART ' + json.dumps({'notify_failed': event, 'error': last}), flush=True)
    return 'failed'


def auto_on():
    """The automatic cleanup's switch: PG_EVICT_AUTO=false wins, else the newest Telegram PG_AUTO_ON/PG_AUTO_OFF."""
    if os.environ.get('PG_EVICT_AUTO', '').strip().lower() in ('false', '0', 'off', 'no'):
        return False
    r = query("SELECT command FROM public.\"Telegram_Command_Log\" WHERE command IN ('PG_AUTO_ON','PG_AUTO_OFF') "
              "AND status = 'TRIGGERED' ORDER BY id DESC LIMIT 1")
    return not ('rows' in r and r['rows'] and r['rows'][0][0] == 'PG_AUTO_OFF')


def telegram_manual():
    """A RESTART_POSTGRES request of the last MANUAL_TELEGRAM_MINUTES that Postgres has not answered by starting again
    (so the next tick after a done restart is not a second restart)."""
    r = query("SELECT count(*) FROM public.\"Telegram_Command_Log\" WHERE command = 'RESTART_POSTGRES' "
              "AND status IN ('RECEIVED','TRIGGERED') "
              f"AND requested_at > now() - interval '{MANUAL_TELEGRAM_MINUTES} minutes' "
              "AND requested_at > pg_postmaster_start_time()")
    return bool('rows' in r and r['rows'][0][0])


def evict(url=None):
    """public.evict_file_cache() through `url`, or DATABASE_URL (postgres-memory-cron's), in a read-only session: the function
    reads and runs its fixed command only. {'evicted': bool, 'ms' | 'reason', 'count'}."""
    url = url or os.environ.get('DATABASE_URL')
    if not url:
        raise SystemExit('DATABASE_URL is not set: the eviction runs in postgres-memory-cron (--evict-now presses it)')
    import psycopg
    with psycopg.connect(url, autocommit=True, connect_timeout=30, application_name=SERVICE,
                         options='-c default_transaction_read_only=on -c statement_timeout=300000') as c:
        return c.execute('SELECT public.evict_file_cache()').fetchone()[0]


def log(**fields):
    print('PG_RESTART ' + json.dumps(fields, default=str), flush=True)


def memory_after(services, done, seconds=480):
    """The first 5-minute memory sample taken after `done` (epoch seconds), or None within `seconds`."""
    deadline = time.monotonic() + seconds
    while time.monotonic() < deadline:
        time.sleep(60)
        sample = memory_gb(services, since_minutes=15)
        if sample and sample['ts'] >= done:
            return sample['value']
    return None


def wait_for_work(kind, args, services, crons, wait, out):
    """Re-reads the guards every WAIT_STEP_SECONDS while only work guards block, up to `wait` minutes. (out, waited)."""
    waited = 0
    while True:
        blocking = [r for r in out['reasons'] if r in HARD or r in SOFT or (args.evict and r in EVICT_ONLY)]
        if not blocking or any(r in HARD for r in blocking) or waited >= wait:
            return out, waited
        log(kind=kind, action='waiting', reasons=blocking, waited_minutes=waited, holders=out.get('holders'))
        time.sleep(WAIT_STEP_SECONDS)
        waited += WAIT_STEP_SECONDS // 60
        out, _ = checks(args, services, crons)


def blocking_of(out, args):
    return [r for r in out['reasons'] if r in HARD or r in SOFT or (args.evict and r in EVICT_ONLY)]


def other_databases(services):
    """[(service or None, variable, url)] of every EVICT_URL_<NAME>: the service whose name reads <NAME> in capitals with _."""
    names = {re.sub(r'\W+', '_', n).upper(): n for n in services}
    return [(names.get(k[len(EVICT_URL):]), k, v) for k, v in sorted(os.environ.items()) if k.startswith(EVICT_URL) and v]


def evict_other(name, variable, url, kind, mode, services, crons, args):
    """One more Postgres (module text): evicted when it holds args.min_gb or more and its time guards pass; the function refuses while
    work runs there. One log line; 1 when it failed. Nothing raises: the first database's run is over."""
    now, facts = datetime.now(timezone.utc), {'kind': kind, 'work': 'evict', 'database': name or variable, 'mode': mode}
    try:
        if name is None:
            raise LookupError('no service of that name')
        mem = memory_gb(services, name=name)
        facts['memory_gb'] = mem['value'] if mem else None
        due, here = crons_due(crons, now, args.margin, args.self_service, args.behind), works_here(services, name, url)
        ours = [text for n, text in due if here(n)]
        reasons = [c for c, stop in (('memory_low', not mem or mem['value'] < args.min_gb), ('b6_window', in_b6(now)), ('cron_due', ours)) if stop]
        if reasons or mode == 'check':
            log(action='skipped' if reasons else 'check', reasons=reasons, refusals=ours, **facts)
            return 0
        result = evict(url)
        if result.get('evicted'):
            log(action='evicted', ms=result.get('ms'), **facts)
        else:
            log(action='skipped', reasons=[EVICT_REFUSALS.get(result.get('reason'), 'active_statements')], function=result, **facts)
        return 0
    except (SystemExit, Exception) as e:             # noqa: BLE001  (its kind only: an address may stand in the words)
        log(action='failed', error=type(e).__name__, **facts)
        return 1


def cron_main():
    """One run of postgres-memory-cron (module text). Exit 1 only when a restart or an eviction failed."""
    mode = os.environ.get('PG_RESTART_MODE', 'check').strip().lower()
    self_service = os.environ.get('RAILWAY_SERVICE_NAME', SERVICE)
    now = datetime.now(timezone.utc)
    run_id = now.strftime('%Y%m%dT%H%M')
    services = services_by_name()
    crons = cron_schedules(services)
    kind = run_kind(now, telegram_manual(), crons.get(self_service))
    auto = auto_on()
    action = 'restart' if kind == 'manual-telegram' else 'evict'
    base = {'mode': mode, 'auto': auto}             # the report adds 'action' (send), the log 'work'
    # a restart cuts every connection: 45 minutes either side; an eviction cuts none, so only what is about to start counts (M1804)
    margin, behind = (45, 45) if action == 'restart' else (EVICT_AHEAD_MINUTES, 0)
    args = argparse.Namespace(margin=margin, behind=behind, self_service=self_service, evict=action == 'evict',
                              min_gb=float(os.environ.get('PG_EVICT_MIN_GB', str(EVICT_MIN_GB))))
    if action == 'restart':
        return restart_run(kind, run_id, mode, base, args, services, crons)
    if kind == 'scheduled' and not auto:
        log(kind=kind, work='evict', action='skipped', reason='auto_off', **base)
        return 0
    first = evict_run(kind, run_id, mode, base, args, services, crons, now)
    return max([first] + [evict_other(*other, kind, mode, services, crons, args) for other in other_databases(services)])


def evict_run(kind, run_id, mode, base, args, services, crons, now):
    """The eviction of this service's own Postgres (DATABASE_URL). Exit 1 only when it failed."""
    def send(event, details):
        notify(kind, run_id, event, dict(details, action='evict'))
    out, _ = checks(args, services, crons)
    facts = dict(base, memory_gb=out['postgres_memory_gb'])
    if kind == 'scheduled':
        if 'memory_low' in out['reasons']:
            log(kind=kind, work='evict', action='skipped', reason='memory_low', **facts)
            return 0
        waited = 0                                   # a scheduled tick never waits: the next one is 30 minutes away
    else:
        out, waited = wait_for_work(kind, args, services, crons,
                                    int(os.environ.get('PG_EVICT_WAIT_MINUTES', str(EVICT_WAIT_MINUTES))), out)
    blocking = blocking_of(out, args)
    facts = dict(base, memory_gb=out['postgres_memory_gb'], waited_minutes=waited)
    if mode == 'check':
        log(kind=kind, work='evict', action='check', would_evict=not blocking, reasons=blocking, **facts)
        if kind != 'scheduled' or not blocking:      # a scheduled check speaks only when it would act
            send('check', dict(facts, would_restart=not blocking, reasons=blocking))
        return 0
    if blocking:
        log(kind=kind, work='evict', action='skipped' if kind == 'scheduled' else 'refused', reasons=blocking,
            refusals=out['refusals'], holders=out.get('holders'), **facts)
        timed = [c for c in blocking if c in ('cron_due', 'b6_window')]
        if kind != 'scheduled':
            send('refused', dict(facts, reasons=blocking))
        elif at_tick(now, STUCK_TICK):
            held = [c for c in blocking if c in ('job_running', 'open_transaction')] if held_long(out.get('holders'), now) else []
            shut = held + (timed if timed and stuck(crons, now, args.margin, args.self_service, works_here(services), args.behind) else [])
            if shut:
                log(kind=kind, work='evict', action='stuck', reasons=shut)
                send('refused', dict(facts, reasons=shut))
        return 0
    try:
        result = evict()
    except Exception as e:                           # noqa: BLE001  (reported; the database is not touched by a failure)
        log(kind=kind, work='evict', action='failed', error=type(e).__name__, detail=str(e)[:200], **facts)
        send('failed', dict(facts, reasons=['evict_failed']))
        return 1
    if not result.get('evicted'):
        reason = EVICT_REFUSALS.get(result.get('reason'), 'active_statements')
        log(kind=kind, work='evict', action='skipped' if kind == 'scheduled' else 'refused', reasons=[reason], function=result, **facts)
        if kind != 'scheduled':
            send('refused', dict(facts, reasons=[reason]))
        return 0
    after = memory_after(services, time.time() - result.get('ms', 0) / 1000)
    log(kind=kind, work='evict', action='evicted', ms=result.get('ms'), memory_after_gb=after,
        crons_elsewhere=out.get('crons_elsewhere'), **facts)
    send('evicted', dict(facts, ms=result.get('ms'), memory_after_gb=after))
    return 0


def restart_run(kind, run_id, mode, base, args, services, crons):
    """The Telegram button's restart: every guard, waiting up to PG_RESTART_WAIT_MINUTES for running work (M443)."""
    def send(event, details):
        notify(kind, run_id, event, dict(details, action='restart'))
    out, _ = checks(args, services, crons)
    send('manual', dict(base, memory_gb=out['postgres_memory_gb']))
    out, waited = wait_for_work(kind, args, services, crons, int(os.environ.get('PG_RESTART_WAIT_MINUTES', '60')), out)
    blocking = blocking_of(out, args)
    facts = dict(base, memory_gb=out['postgres_memory_gb'], waited_minutes=waited)
    if mode == 'check':
        log(kind=kind, work='restart', action='check', would_restart=not blocking, reasons=blocking, **facts)
        send('check', dict(facts, would_restart=not blocking, reasons=blocking))
        return 0
    if blocking:
        log(kind=kind, work='restart', action='refused', reasons=blocking, refusals=out['refusals'], holders=out.get('holders'), **facts)
        send('refused', dict(facts, reasons=blocking))
        return 0
    send('started', facts)
    try:
        result = restart(services)
    except SystemExit as e:
        log(kind=kind, work='restart', action='failed', error=str(e), **facts)
        send('failed', dict(facts, reasons=['postgres_not_back']))
        return 1
    after = memory_after(services, time.time())
    ok = result['edge_bff_ready'] == 200
    log(kind=kind, work='restart', action='restarted' if ok else 'failed', memory_after_gb=after, **result, **facts)
    send('success' if ok else 'failed',
           dict(facts, seconds=result['seconds'], edge_ready=result['edge_bff_ready'], memory_after_gb=after,
                **({} if ok else {'reasons': ['edge_not_ready']})))
    return 0 if ok else 1


def evict_now():
    """Run Now on postgres-memory-cron (the mutation telegram-trigger uses): that run is a manual-railway eviction.
    Prints one line; 0 when Railway accepted it."""
    services = services_by_name()
    si = gql('query($s:String!,$e:String!){serviceInstance(serviceId:$s,environmentId:$e){id}}',
             {'s': services[SERVICE], 'e': ENV})['serviceInstance']
    ok = gql('mutation($input:DeploymentInstanceExecutionCreateInput!){deploymentInstanceExecutionCreate(input:$input)}',
             {'input': {'serviceInstanceId': si['id']}}).get('deploymentInstanceExecutionCreate')
    print('POSTGRES_EVICT ' + ('REQUESTED: postgres-memory-cron runs the eviction now (its guards apply; Telegram reports '
                               'it)' if ok else 'NOT_REQUESTED: Railway refused the Run Now'), flush=True)
    return 0 if ok else 3


def memory_line():
    mem = memory_gb(services_by_name())
    value = mem['value'] if mem else None
    print(f"POSTGRES_MEMORY {value if value is None else round(value, 2)} GB (postgres-memory-cron drops the cache at "
          f":15 and :45 when it is {EVICT_MIN_GB} GB or more and nothing runs)", flush=True)
    return 0


def main():
    p = argparse.ArgumentParser(description=__doc__.splitlines()[1])
    p.add_argument('--apply', action='store_true', help='restart when every guard passes')
    p.add_argument('--force', action='store_true', help='skip only the memory threshold (never a time or job guard)')
    p.add_argument('--cron', action='store_true', help='one postgres-memory-cron run, settings from its variables')
    p.add_argument('--evict-now', action='store_true', help='press Run Now on postgres-memory-cron: an eviction there')
    p.add_argument('--memory', action='store_true', help="print Postgres's memory on one line")
    p.add_argument('--min-gb', type=float, default=0.8)
    p.add_argument('--margin', type=int, default=45)
    args = p.parse_args()
    try:
        return run(args)
    except RailwayAuthError as e:
        # ERRORS M433: one line a job's reader sees (run_job.sh prints the last lines), never a traceback
        print(f'POSTGRES_RESTART NOT_RUN: {e} Nothing was done; run it again where a Railway credential is set.')
        return 4


def run(args):
    if args.cron:
        return cron_main()
    if args.evict_now:
        return evict_now()
    if args.memory:
        return memory_line()
    args.evict, args.self_service = False, SERVICE
    out, services = checks(args)
    reasons = [r for r in out['reasons'] if r in HARD or r in SOFT or (r == 'memory_low' and not args.force)]
    out['verdict'] = 'REFUSED' if reasons else ('READY' if not args.apply else 'RESTARTING')
    out['railway_credential'] = _auth['name']
    print(json.dumps(out, default=str))
    if args.apply and out['verdict'] == 'RESTARTING':
        print(json.dumps(restart(services), default=str))
    return 0 if out['verdict'] != 'REFUSED' else 3


if __name__ == '__main__':
    raise SystemExit(main())
