#!/usr/bin/env python3
"""EXEC-TERMINAL-API: create or rotate the terminal logins after migration 20261025_100 (the terminal schema).

Requires DATABASE_URL (admin) and the password variable of every login it provisions; never prints any of them.
terminal_api_login       -> terminal_runtime (schema terminal) + terminal_market_reader (the market tables)
terminal_api_live_login  -> the same, for the live site's own terminal-api (EXEC-SYNC-15DES SY8, the user 2026-12-16:
                            "Pisah terminal-api sekarang, pekerja menyusul"): its own connection limit, so one site
                            cannot use up the other's connections, and its own password (TERMINAL_LIVE_DB_PASSWORD)
terminal_publisher_login -> terminal_market_reader only
Rejects elevated or unexpected privileges, and checks afterwards that each login reaches exactly the expected relations.

    python3 scripts/provision_terminal_logins.py                                   # every login (rotates each password)
    python3 scripts/provision_terminal_logins.py --only terminal_api_live_login    # one login; the others are not read
                                                                                   # nor changed (their sessions stay)
"""
import argparse
import os

import psycopg
from psycopg import sql
from psycopg.rows import dict_row

MARKET = {('public', t) for t in ('Price_Stock_Indonesia_IDX', 'Feature_05_Foreign_Domestic_Broker_Detail',
                                   'IDX_Broker_Profile', 'IDX_Stock_Universe',
                                   'idx_event_annotation')}  # since 20261025_101
TERMINAL = {('terminal', t) for t in ('subscriber', 'session', 'access_log', 'sign_in_attempt', 'quota',
                                      'quota_override', 'admin_log',
                                      'usage_hour')}  # since 20261028_100 (EXEC-MU-RUNTIME T1)
API_LOGIN = {'groups': {'terminal_runtime', 'terminal_market_reader'}, 'reach': MARKET | TERMINAL, 'limit': 20,
             'settings': [('statement_timeout', '10s'), ('lock_timeout', '2s'),
                          ('idle_in_transaction_session_timeout', '15s'), ('search_path', 'terminal,pg_catalog')]}
LOGINS = {
    # one login per terminal-api service (apps/terminal-api/app/config.py API_LOGINS; its tests compare the two): the
    # same rights and settings, a password variable and a connection limit of its own
    'terminal_api_login': {'env': 'TERMINAL_DB_PASSWORD', **API_LOGIN},
    'terminal_api_live_login': {'env': 'TERMINAL_LIVE_DB_PASSWORD', **API_LOGIN},
    # EXEC-BROKER-PNL (migration 20261206_001): broker_pnl_refresher, the NOLOGIN role that may only run
    # refresh_feature_09 (SECURITY DEFINER), may be held as well; it reaches no relation, so `reach` is unchanged.
    # EXEC-EDGE-ALGO-FLOW (migration 20261215_100): edge_algo_refresher likewise, the NOLOGIN role that may only run
    # refresh_edge_algo (SECURITY DEFINER), granted to this login by that migration
    'terminal_publisher_login': {'env': 'TERMINAL_PUBLISHER_DB_PASSWORD', 'groups': {'terminal_market_reader'},
                                 'optional_groups': {'broker_pnl_refresher', 'edge_algo_refresher'},
                                 'reach': MARKET, 'limit': 4,
                                 'settings': [('statement_timeout', '120s'), ('lock_timeout', '2s'),
                                              ('idle_in_transaction_session_timeout', '60s'),
                                              ('default_transaction_read_only', 'on'),
                                              ('search_path', 'pg_catalog')]},
}
ELEVATED = ('rolsuper', 'rolcreatedb', 'rolcreaterole', 'rolreplication', 'rolbypassrls')


def chosen(only):
    """The logins a run provisions: every one, or the ones --only names (an unknown name is refused, with the known
    ones). A login not chosen is neither read nor changed, so its password variable is not needed."""
    unknown = sorted(set(only) - set(LOGINS))
    if unknown:
        raise RuntimeError(f"--only {', '.join(unknown)}: not a terminal login. Known: {', '.join(sorted(LOGINS))}")
    return {name: spec for name, spec in LOGINS.items() if not only or name in only}


def main(argv=None):
    parser = argparse.ArgumentParser(description=__doc__.split('\n')[0])
    parser.add_argument('--only', action='append', default=[], metavar='LOGIN',
                        help='provision only this login (repeatable); the others are not touched')
    logins = chosen(parser.parse_args(argv).only)
    url = os.environ.get('DATABASE_URL', '')
    if not url:
        raise RuntimeError('DATABASE_URL required')
    with psycopg.connect(url, row_factory=dict_row) as c:
        for group in ('terminal_runtime', 'terminal_market_reader'):
            if not c.execute('SELECT 1 FROM pg_roles WHERE rolname=%s', (group,)).fetchone():
                raise RuntimeError('Apply migration 20261025_100 (terminal schema) first')
        for login, spec in logins.items():
            password = os.environ.get(spec['env'], '')
            if len(password) < 32:
                raise RuntimeError(f"strong {spec['env']} required")
            existing = c.execute('SELECT * FROM pg_roles WHERE rolname=%s', (login,)).fetchone()
            if existing:
                if any(existing[k] for k in ELEVATED):
                    raise RuntimeError(f'{login} has elevated privileges; reconcile first')
                member_of = {r['rolname'] for r in c.execute(
                    'SELECT r.rolname FROM pg_auth_members m JOIN pg_roles r ON r.oid=m.roleid '
                    'JOIN pg_roles u ON u.oid=m.member WHERE u.rolname=%s', (login,))}
                if not member_of <= spec['groups'] | spec.get('optional_groups', set()):
                    raise RuntimeError(f'{login} memberships differ; reconcile first')
            verb = 'ALTER' if existing else 'CREATE'
            c.execute(sql.SQL(verb + ' ROLE {} LOGIN NOSUPERUSER NOCREATEDB NOCREATEROLE NOREPLICATION NOBYPASSRLS '
                              'CONNECTION LIMIT {} PASSWORD {}').format(
                sql.Identifier(login), sql.Literal(spec['limit']), sql.Literal(password)))
            for group in sorted(spec['groups']):
                c.execute(sql.SQL('GRANT {} TO {}').format(sql.Identifier(group), sql.Identifier(login)))
            for name, value in spec['settings']:
                c.execute(sql.SQL('ALTER ROLE {} SET {} = {}').format(
                    sql.Identifier(login), sql.Identifier(name), sql.Literal(value)))
            # What the login reaches, PUBLIC's grants included: a grant there is still a leak even with a dedicated
            # login. It must be exactly what its groups were granted by name (the relations' own access lists), and
            # hold at least the relations of `reach`. Derived from the database, not from a list here: the groups
            # gained relations with later migrations (40 for terminal_api_login on 2026-12-16 against the 13 listed
            # here), and a fixed list refused every run after the first of them (ERRORS M797).
            relations = ("SELECT c.oid, n.nspname, c.relname, c.relacl FROM pg_class c JOIN pg_namespace n "
                         "ON n.oid=c.relnamespace WHERE n.nspname NOT IN ('pg_catalog','information_schema') "
                         "AND n.nspname NOT LIKE 'pg_toast%%' AND c.relkind IN ('r','p','v','m','f')")
            reach = c.execute(
                f"SELECT nspname, relname FROM ({relations}) r "
                "WHERE has_table_privilege(%s, r.oid, 'SELECT,INSERT,UPDATE,DELETE,TRUNCATE,REFERENCES,TRIGGER')",
                (login,)).fetchall()
            got = {(r['nspname'], r['relname']) for r in reach}
            member_of = [r['rolname'] for r in c.execute(
                'SELECT r.rolname FROM pg_auth_members m JOIN pg_roles r ON r.oid=m.roleid '
                'JOIN pg_roles u ON u.oid=m.member WHERE u.rolname=%s', (login,))]
            granted = {(r['nspname'], r['relname']) for r in c.execute(
                f"SELECT DISTINCT r.nspname, r.relname FROM ({relations}) r, aclexplode(r.relacl) a "
                "JOIN pg_roles g ON g.oid=a.grantee WHERE g.rolname = ANY(%s)", (member_of,))}
            if got != granted:
                raise RuntimeError(f'{login} reaches {len(got - granted)} relations its groups were not granted and '
                                   f'misses {len(granted - got)} of theirs; provisioning rolled back')
            if not spec['reach'] <= got:
                raise RuntimeError(f"{login} misses {len(spec['reach'] - got)} of its base relations; apply the "
                                   'terminal migrations first; provisioning rolled back')
            print(f'{login} provisioned; reaches exactly the {len(got)} relations its groups were granted')


if __name__ == '__main__':
    try:
        main()
    except RuntimeError as e:
        raise SystemExit(f'terminal provisioning failed: {e}')
    except Exception:
        # Driver errors may include credentials; never print the exception.
        raise SystemExit('terminal provisioning failed; inspect roles/grants read-only without printing secrets')
