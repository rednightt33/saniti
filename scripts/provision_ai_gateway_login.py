#!/usr/bin/env python3
"""EXEC-AI-TRADER: create or rotate a database login of the AI trader's services, after the migration that makes its role.

Requires DATABASE_URL (admin) and exactly one password of at least 32 characters, which says whose login it is; never prints either.
  AI_GATEWAY_DB_PASSWORD   ai_gateway_login        -> ai_trader_runtime   (migration 20261228_100)
  AI_ENGINE_DB_PASSWORD    ai_trader_engine_login  -> ai_trader_engine    (migration 20261228_110)
Rejects a login with elevated attributes or other memberships, and checks afterwards, inside the same transaction, that the login reaches exactly what the migrations gave its role, table by
table (PUBLIC's grants and any of its own included), all of it in the schema ai_trader and none of it a right to remove; anything else rolls the provisioning back.
"""
import os

import psycopg
from psycopg import sql
from psycopg.rows import dict_row

SCHEMA = 'ai_trader'
WHOSE = {'AI_GATEWAY_DB_PASSWORD': ('ai_gateway_login', 'ai_trader_runtime'), 'AI_ENGINE_DB_PASSWORD': ('ai_trader_engine_login', 'ai_trader_engine')}
RIGHTS = ('SELECT', 'INSERT', 'UPDATE', 'DELETE', 'TRUNCATE', 'REFERENCES', 'TRIGGER')
LIMIT = 10                                                 # a pool of 4 (app/store.py, app/engine/main.py), the engine's lock, and the same again while a deployment is replaced
SETTINGS = [('statement_timeout', '10s'), ('lock_timeout', '2s'), ('idle_in_transaction_session_timeout', '15s'), ('search_path', 'pg_catalog')]
ELEVATED = ('rolsuper', 'rolcreatedb', 'rolcreaterole', 'rolreplication', 'rolbypassrls')


def main():
    url, given = os.environ.get('DATABASE_URL', ''), [k for k in WHOSE if os.environ.get(k)]
    if not url:
        raise RuntimeError('DATABASE_URL required')
    if len(given) != 1:
        raise RuntimeError(f'exactly one of {", ".join(WHOSE)} required')
    password, (LOGIN, GROUP) = os.environ[given[0]], WHOSE[given[0]]
    if len(password) < 32:
        raise RuntimeError(f'strong {given[0]} required (at least 32 characters)')
    with psycopg.connect(url, row_factory=dict_row) as c:
        if not c.execute('SELECT 1 FROM pg_roles WHERE rolname=%s', (GROUP,)).fetchone():
            raise RuntimeError(f'Apply the migration that makes {GROUP} first')
        existing = c.execute('SELECT * FROM pg_roles WHERE rolname=%s', (LOGIN,)).fetchone()
        member_of = "SELECT r.rolname FROM pg_auth_members m JOIN pg_roles r ON r.oid=m.roleid JOIN pg_roles u ON u.oid=m.member WHERE u.rolname=%s"
        if existing and any(existing[k] for k in ELEVATED):
            raise RuntimeError(f'{LOGIN} has elevated privileges; reconcile first')
        if existing and not {r['rolname'] for r in c.execute(member_of, (LOGIN,))} <= {GROUP}:
            raise RuntimeError(f'{LOGIN} memberships differ; reconcile first')
        c.execute(sql.SQL(('ALTER' if existing else 'CREATE') + ' ROLE {} LOGIN NOSUPERUSER NOCREATEDB NOCREATEROLE NOREPLICATION NOBYPASSRLS CONNECTION LIMIT {} PASSWORD {}').format(
            sql.Identifier(LOGIN), sql.Literal(LIMIT), sql.Literal(password)))
        c.execute(sql.SQL('GRANT {} TO {}').format(sql.Identifier(GROUP), sql.Identifier(LOGIN)))
        for name, value in SETTINGS:
            c.execute(sql.SQL('ALTER ROLE {} SET {} = {}').format(sql.Identifier(LOGIN), sql.Identifier(name), sql.Literal(value)))
        relations = c.execute("SELECT n.nspname, c.relname, ARRAY(SELECT p FROM unnest(%(rights)s::text[]) p WHERE has_table_privilege(%(l)s, c.oid, p) ORDER BY p) AS has, "
                              "ARRAY(SELECT a.privilege_type::text FROM aclexplode(c.relacl) a WHERE a.grantee = %(g)s::regrole ORDER BY 1) AS given FROM pg_class c JOIN pg_namespace n ON n.oid=c.relnamespace "
                              "WHERE n.nspname NOT IN ('pg_catalog','information_schema') AND n.nspname NOT LIKE 'pg_toast%%' AND c.relkind IN ('r','p','v','m','f')",
                              {'l': LOGIN, 'g': GROUP, 'rights': list(RIGHTS)}).fetchall()
        wrong = [r for r in relations if r['has'] != r['given'] or r['has'] and r['nspname'] != SCHEMA or set(r['has']) - {'SELECT', 'INSERT', 'UPDATE'}]
        reached = [r for r in relations if r['has']]
        if wrong or not reached:
            raise RuntimeError(f'{LOGIN} has other rights than the migrations gave {GROUP}, on {len(wrong)} relations; provisioning rolled back')
        count = {p: sum(p in r['has'] for r in reached) for p in ('SELECT', 'INSERT', 'UPDATE')}
        print(f'{LOGIN} provisioned; on the {len(reached)} tables of {SCHEMA}: ' + ', '.join(f'{p} on {n}' for p, n in count.items()))


if __name__ == '__main__':
    try:
        main()
    except RuntimeError as e:
        raise SystemExit(f'AI trader provisioning failed: {e}')
    except Exception:
        # Driver errors may include credentials; never print the exception.
        raise SystemExit('AI trader provisioning failed; inspect roles/grants read-only without printing secrets')
