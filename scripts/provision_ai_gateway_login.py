#!/usr/bin/env python3
"""EXEC-AI-TRADER stage 2: create or rotate the ai-gateway's database login after migration 20261228_100.

Requires DATABASE_URL (admin) and AI_GATEWAY_DB_PASSWORD (at least 32 characters); never prints either.
ai_gateway_login -> ai_trader_runtime only: SELECT and INSERT on the tables of the schema ai_trader. Rejects a login with elevated attributes or other memberships, and checks afterwards, inside
the same transaction, that the login reaches exactly those tables with exactly those rights (PUBLIC's grants included); anything else rolls the provisioning back.
"""
import os

import psycopg
from psycopg import sql
from psycopg.rows import dict_row

LOGIN, GROUP, SCHEMA = 'ai_gateway_login', 'ai_trader_runtime', 'ai_trader'
LIMIT = 6                                                  # the pool's 4 (apps/ai-gateway/app/store.py) and those of the moment a deployment is replaced
SETTINGS = [('statement_timeout', '10s'), ('lock_timeout', '2s'), ('idle_in_transaction_session_timeout', '15s'), ('search_path', 'pg_catalog')]
ELEVATED = ('rolsuper', 'rolcreatedb', 'rolcreaterole', 'rolreplication', 'rolbypassrls')


def main():
    url, password = os.environ.get('DATABASE_URL', ''), os.environ.get('AI_GATEWAY_DB_PASSWORD', '')
    if not url:
        raise RuntimeError('DATABASE_URL required')
    if len(password) < 32:
        raise RuntimeError('strong AI_GATEWAY_DB_PASSWORD required (at least 32 characters)')
    with psycopg.connect(url, row_factory=dict_row) as c:
        if not c.execute('SELECT 1 FROM pg_roles WHERE rolname=%s', (GROUP,)).fetchone():
            raise RuntimeError('Apply migration 20261228_100 (the schema ai_trader) first')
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
        relations = c.execute("SELECT n.nspname, c.relname, has_table_privilege(%(l)s, c.oid, 'SELECT') AS r, has_table_privilege(%(l)s, c.oid, 'INSERT') AS i, "
                              "has_table_privilege(%(l)s, c.oid, 'UPDATE,DELETE,TRUNCATE,REFERENCES,TRIGGER') AS more FROM pg_class c JOIN pg_namespace n ON n.oid=c.relnamespace "
                              "WHERE n.nspname NOT IN ('pg_catalog','information_schema') AND n.nspname NOT LIKE 'pg_toast%%' AND c.relkind IN ('r','p','v','m','f')", {'l': LOGIN}).fetchall()
        wrong = [r for r in relations if r['more'] or (r['nspname'] == SCHEMA) != r['r'] or r['r'] != r['i']]
        if wrong:
            raise RuntimeError(f'{LOGIN} has other rights than SELECT and INSERT on {SCHEMA} alone, on {len(wrong)} relations; provisioning rolled back')
        print(f'{LOGIN} provisioned; SELECT and INSERT on exactly the {sum(r["r"] for r in relations)} tables of {SCHEMA}')


if __name__ == '__main__':
    try:
        main()
    except RuntimeError as e:
        raise SystemExit(f'ai-gateway provisioning failed: {e}')
    except Exception:
        # Driver errors may include credentials; never print the exception.
        raise SystemExit('ai-gateway provisioning failed; inspect roles/grants read-only without printing secrets')
