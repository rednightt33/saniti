#!/usr/bin/env python3
"""EXEC-IDX-REDIS-PILOT 1.3: create or rotate idx-redis-worker's database login after migration 20261210_100.

Requires DATABASE_URL (admin) and IDX_REDIS_WORKER_DB_PASSWORD (at least 32 characters); never prints either.
idx_redis_worker_login -> idx_live_reader only (SELECT on IDX_Stock_Universe, Price_Stock_Indonesia_IDX and
price_stock_idx_intraday). Read-only by default, short timeouts, a small connection limit. Rejects a login with elevated
attributes or other memberships, and checks afterwards, inside the same transaction, that the login reaches exactly the
three relations (inherited PUBLIC rights included); anything else rolls the provisioning back.
"""
import os

import psycopg
from psycopg import sql
from psycopg.rows import dict_row

LOGIN = 'idx_redis_worker_login'
GROUP = 'idx_live_reader'
REACH = {('public', 'IDX_Stock_Universe'), ('public', 'Price_Stock_Indonesia_IDX'), ('public', 'price_stock_idx_intraday')}
# the worker opens one short connection at a time (start, the daily universe reload, the daily check)
LIMIT = 3
SETTINGS = [('default_transaction_read_only', 'on'), ('statement_timeout', '30s'), ('lock_timeout', '2s'),
            ('idle_in_transaction_session_timeout', '30s'), ('search_path', 'pg_catalog')]
ELEVATED = ('rolsuper', 'rolcreatedb', 'rolcreaterole', 'rolreplication', 'rolbypassrls')


def reach_of(c, role):
    rows = c.execute(
        "SELECT n.nspname, c.relname FROM pg_class c JOIN pg_namespace n ON n.oid=c.relnamespace "
        "WHERE n.nspname NOT IN ('pg_catalog','information_schema') AND n.nspname NOT LIKE 'pg_toast%%' "
        "AND c.relkind IN ('r','p','v','m','f') "
        "AND has_table_privilege(%s, c.oid, 'SELECT,INSERT,UPDATE,DELETE,TRUNCATE,REFERENCES,TRIGGER')",
        (role,)).fetchall()
    return {(r['nspname'], r['relname']) for r in rows}


def main():
    url = os.environ.get('DATABASE_URL', '')
    if not url:
        raise RuntimeError('DATABASE_URL required')
    password = os.environ.get('IDX_REDIS_WORKER_DB_PASSWORD', '')
    if len(password) < 32:
        raise RuntimeError('strong IDX_REDIS_WORKER_DB_PASSWORD required (at least 32 characters)')
    with psycopg.connect(url, row_factory=dict_row) as c:
        if not c.execute('SELECT 1 FROM pg_roles WHERE rolname=%s', (GROUP,)).fetchone():
            raise RuntimeError('Apply migration 20261210_100 (idx_live_reader) first')
        existing = c.execute('SELECT * FROM pg_roles WHERE rolname=%s', (LOGIN,)).fetchone()
        if existing:
            if any(existing[k] for k in ELEVATED):
                raise RuntimeError(f'{LOGIN} has elevated privileges; reconcile first')
            member_of = {r['rolname'] for r in c.execute(
                'SELECT r.rolname FROM pg_auth_members m JOIN pg_roles r ON r.oid=m.roleid '
                'JOIN pg_roles u ON u.oid=m.member WHERE u.rolname=%s', (LOGIN,))}
            if not member_of <= {GROUP}:
                raise RuntimeError(f'{LOGIN} memberships differ; reconcile first')
        verb = 'ALTER' if existing else 'CREATE'
        c.execute(sql.SQL(verb + ' ROLE {} LOGIN NOSUPERUSER NOCREATEDB NOCREATEROLE NOREPLICATION NOBYPASSRLS '
                          'CONNECTION LIMIT {} PASSWORD {}').format(
            sql.Identifier(LOGIN), sql.Literal(LIMIT), sql.Literal(password)))
        c.execute(sql.SQL('GRANT {} TO {}').format(sql.Identifier(GROUP), sql.Identifier(LOGIN)))
        for name, value in SETTINGS:
            c.execute(sql.SQL('ALTER ROLE {} SET {} = {}').format(
                sql.Identifier(LOGIN), sql.Identifier(name), sql.Literal(value)))
        got = reach_of(c, LOGIN)
        if got != REACH:
            raise RuntimeError(f'{LOGIN} reaches unexpected relations ({len(got)}); provisioning rolled back')
        print(f'{LOGIN} provisioned; reaches exactly {len(got)} relations')


if __name__ == '__main__':
    main()
