"""EXEC-SYNC-15DES SY8 (the user 2026-12-16: "Pisah terminal-api sekarang, pekerja menyusul"; SY10 "Oke, proceed."):
create or rotate ONE terminal login on the private network, then sign in as it once and read back what it is.

run_job.sh starts `python -u job.py` without arguments, so this wrapper reads them from params.json:
    {"login": "terminal_api_live_login", "reason": "<why, who asked>"}
Stage it with the provisioning script as an extra, and the login's password as a Railway reference (never a value):
    RUN_JOB_EXTRA_VARS='TERMINAL_LIVE_DB_PASSWORD=${{terminal-api-live.TERMINAL_DB_PASSWORD}}' \\
    scripts/onboarding/run_job.sh scripts/onboarding/terminal_login_job.py params.json log.txt \\
        scripts/provision_terminal_logins.py
The other logins are neither read nor changed (--only). Prints names, counts and settings, never a password or a URL.
"""
import json
import os
import sys

import psycopg
from psycopg.conninfo import make_conninfo

import provision_terminal_logins as provision

p = json.load(open("params.json"))
login = str(p["login"])
print(f"OUT login={login} reason={str(p.get('reason', ''))[:200]}")
try:
    provision.main(["--only", login])
except RuntimeError as e:                                  # the script's own messages hold no secret
    print(f"ERR {e}")
    print("VERDICT FAIL")
    sys.exit(1)
except Exception:                                          # a driver error may hold credentials: never printed
    print("ERR provisioning failed (driver error, not printed)")
    print("VERDICT FAIL")
    sys.exit(1)

spec = provision.LOGINS[login]
ok = True
try:
    with psycopg.connect(make_conninfo(os.environ["DATABASE_URL"], user=login, password=os.environ[spec["env"]]),
                         connect_timeout=30) as c:
        who = c.execute("SELECT current_user").fetchone()[0]
        settings = {name: c.execute(f"SHOW {name}").fetchone()[0] for name, _ in spec["settings"]}
        print(f"OUT signed_in_as={who} settings={json.dumps(settings)}")
        same = lambda a, b: a.replace('"', '').replace(' ', '') == b.replace('"', '').replace(' ', '')   # noqa: E731
        ok &= who == login and all(same(settings[n], v) for n, v in spec["settings"])
        for schema, table in sorted(spec["reach"]):               # a read of each base relation, no row printed
            c.execute(f'SELECT 1 FROM {schema}."{table}" LIMIT 0')
        print(f"OUT base_relations_readable={len(spec['reach'])}")
        # a table of schema public the login may not read, chosen by the database itself (has_table_privilege)
        other = c.execute("SELECT format('%I.%I', n.nspname, c.relname) FROM pg_class c JOIN pg_namespace n "
                          "ON n.oid=c.relnamespace WHERE n.nspname='public' AND c.relkind='r' "
                          "AND NOT has_table_privilege(c.oid, 'SELECT') ORDER BY c.relname LIMIT 1").fetchone()
        if other is None:
            print("ERR the login can read every table of schema public")
            ok = False
        else:
            try:
                c.execute(f"SELECT 1 FROM {other[0]} LIMIT 0")
                print("ERR reads a relation outside its groups")
                ok = False
            except psycopg.errors.InsufficientPrivilege:
                c.rollback()
                print("OUT outside_relation_refused=true")
    with psycopg.connect(os.environ["DATABASE_URL"]) as c:
        row = c.execute("SELECT rolconnlimit, rolcanlogin, rolsuper, rolcreaterole, rolcreatedb, rolbypassrls "
                        "FROM pg_roles WHERE rolname=%s", (login,)).fetchone()
        groups = [r[0] for r in c.execute("SELECT g.rolname FROM pg_auth_members m JOIN pg_roles g ON g.oid=m.roleid "
                                          "JOIN pg_roles u ON u.oid=m.member WHERE u.rolname=%s ORDER BY 1", (login,))]
        print(f"OUT role limit={row[0]} login={row[1]} elevated={any(row[2:])} groups={','.join(groups)}")
        ok &= row[0] == spec["limit"] and row[1] and not any(row[2:]) and set(groups) == spec["groups"]
except Exception as e:                                     # noqa: BLE001
    print(f"ERR read back failed: {type(e).__name__} (message not printed: it may hold a connection string)")
    ok = False
print("VERDICT OK" if ok else "VERDICT FAIL")
print("JOB_DONE")
sys.exit(0 if ok else 1)
