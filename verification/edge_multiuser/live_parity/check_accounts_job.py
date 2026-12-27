"""EXEC-LIVE-PARITY stage 5, step 6 (the user's go 2026-12-27, "Mulai pasang ke live", with "dua akun uji buatan (Free dan Paid), yang saya matikan sesudahnya"):
two accounts nobody owns, one a plan, to open the live site's pages as each plan does. Made with scripts/edge_test_account.py (its rows, its audit).

params.json (kept out of Git): {"off": false, "reason": "...", "accounts": [{"email": "...@example.com", "plan": "free", "username": "...", "verifier": "scrypt$..."}]}
The verifier is made on the machine that signs in (app/security.py password_verifier); the password itself is in no file, log or argument here.
off: the password stops, every session ends, the mark goes and the account is disabled. Addresses of example.com alone are taken, so no person's
account can be named. Run: scripts/onboarding/run_job.sh <this> <params> <log> scripts/edge_test_account.py"""
import json
import os
import re

import edge_test_account as tool
import psycopg

p, url = json.load(open('params.json')), os.environ['DATABASE_URL']
for a in p['accounts']:
    assert re.fullmatch(r'[a-z0-9._-]+@example\.com', a['email']), 'an address of example.com alone'
    done = tool.apply(url, a['email'], a['plan'], p['reason'], a['username'], 'Check', a['plan'].title(), p['off'])
    print('OUT', json.dumps(done))
    if done['outcome'].startswith('refused'):
        continue
    verifier = tool.unusable_verifier() if p['off'] else a['verifier']
    assert re.fullmatch(r'scrypt\$n=\d+,r=\d+,p=\d+\$[0-9a-f]{32}\$[0-9a-f]+', verifier)
    with psycopg.connect(url) as c:
        n = c.execute("UPDATE edge_bff.identities SET verifier = %s WHERE user_id = %s AND provider = 'password'", (verifier, done['user_id'])).rowcount
        ended = 0
        if p['off']:
            ended = c.execute('UPDATE edge_bff.sessions SET revoked_at = now() WHERE user_id = %s AND revoked_at IS NULL', (done['user_id'],)).rowcount
            c.execute("UPDATE edge_bff.users SET status = 'disabled' WHERE user_id = %s", (done['user_id'],))
            c.execute("UPDATE edge_bff.subscriptions SET status = 'cancelled' WHERE user_id = %s AND status = 'active' AND provider_ref = 'test-account'", (done['user_id'],))
    print('OUT', json.dumps({'user_id': done['user_id'], 'password_set': n, 'sessions_ended': ended}))
print('JOB_DONE')
