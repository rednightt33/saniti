"""The live smoke, from outside (EXEC option A; LIVE_PROMOTION.md step 8). Run from the repository root with the
runner's variables, where the live admin's login lives since 2026-11-20 (never printed):
    railway run -s orc-test-runner -e dev -- python3 verification/edge_multiuser/live_smoke/http_smoke.py https://app.edgefinance.id
Checks /ready, the page and its headers, the config, a visitor's Terminal (BBCA open, another ticker refused with the
sign-in words), every gated route (beta-only: 404 before any session; others: 401 for a visitor), every lab tab's address
and page app (404: its holders are the beta's admin only; app/lab_tabs.py), every tab's example as
a visitor (its index and files, the tabs of app/examples.py), registration closed,
the origin check, and, only with --admin, the admin's sign-in up to its second step (MFA_REQUIRED, no enrolment made).
Prints only status codes, error codes and counts: never a password, an address or a cookie.

--admin (ERRORS M516): EDGE_ADMIN_INITIAL_PASSWORD is the admin's first password. Once the owner resets or changes it
(as on 2026-11-20) it no longer opens the account, and every try counts one failure toward the account's lock (100 in a
row lock it for 24 hours, app/accounts.py), so the default run tries no sign-in: the owner signs in themself after a
promotion. With --admin it tries once, by the username, and a 401 reads "the first password no longer opens"."""
import dataclasses
import http.cookiejar
import json
from pathlib import Path
import os
import re
import sys
import urllib.error
import urllib.request

# L11's probe name, read from the release filter, the one place it is named (test-out 2026-11-23, LLA-F5); a live 404
# proves the lab file absent by name only beside the beta admin's 200 on the same commit (tests/test_3f_lab_pages.py)
LAB_PROBE = re.search(r"export const LAB_PROBE = '([\w.-]+)';", (Path(__file__).resolve().parents[3] / 'apps' / 'edge-bff' / 'shared'
                      / 'release-filter.mjs').read_text(encoding='utf-8')).group(1)


EDGE_BFF = Path(__file__).resolve().parents[3] / 'apps' / 'edge-bff'
sys.path.insert(0, str(EDGE_BFF / 'tests'))
sys.path.insert(0, str(EDGE_BFF))
from app.principal import beta_only  # noqa: E402
from app import lab_tabs  # noqa: E402
from app.examples import TABS as EXAMPLE_TABS  # noqa: E402
from conftest import FakeOrc  # noqa: E402
from test_route_table import calls, configured  # noqa: E402

ARGS = [a for a in sys.argv[1:] if a != '--admin']
ADMIN = '--admin' in sys.argv[1:]
BASE = ARGS[0].rstrip('/')


def site_routes():
    """(method, path) -> what a request without a session is answered: 404 where the live site has not the route, 401 where it needs an account.
    Read from this checkout's own app, made as the live site with every feature on and never started (it opens no database), so a new page's
    routes are asked too: until 2026-12-27 the list was the one two test files keep by hand, and the Alerts, the Leaderboard, the new
    Screener and Pattern Scan were not in it. Run it from the commit the site runs. A route a visitor reaches is left out (guests)."""
    from fastapi.routing import APIRoute
    from app.config import Settings
    from app.main import create_app
    from app.security import password_verifier
    app = create_app(dataclasses.replace(configured(Settings(
        database_url='postgresql://nobody@127.0.0.1:1/none', orc_url='', orc_key='', owner='smoke', login='smoke',
        password_verifier=password_verifier('not a password of anyone'), session_secret='s' * 60, origin='http://smoke.invalid', environment='local',
        secure_cookie=False, worker_enabled=False)), site='live', multiuser=True, code_secret='c' * 40, mfa_key='m' * 40,
        alert_worker_url='http://alert.invalid', alert_worker_key='a' * 32, pattern_worker_url='http://pattern.invalid', pattern_worker_key='p' * 32,
        screener_table_url='http://table.invalid', screener_table_key='t' * 32, broker_pnl_worker_url='http://pnl.invalid', broker_pnl_worker_key='w' * 32),
        None, FakeOrc())
    needs, out = {check: key for key, check in app.state.auth._needs.items()}, {}
    for route in app.routes:
        if isinstance(route, APIRoute) and route.path.startswith('/api/') and app.state.visitor_dependency not in (used := set(calls(route.dependant))):
            held = [needs[c][1] for c in used if c in needs and needs[c][0] in ('need', 'admin')]
            if held:
                out.update({(m, route.path): 404 if any(map(beta_only, held)) else 401 for m in route.methods})
    return out


def opener():
    return urllib.request.build_opener(urllib.request.HTTPCookieProcessor(http.cookiejar.CookieJar()))


def call(o, method, path, body=None, origin=BASE, csrf=None):
    url = BASE + re.sub(r'\{[^}]+\}', 'x1', path)
    data = json.dumps(body if body is not None else {}).encode() if method in ('POST', 'PUT', 'PATCH', 'DELETE') else None
    h = {'content-type': 'application/json', 'origin': origin, **({'x-csrf-token': csrf} if csrf else {})}
    req = urllib.request.Request(url, method=method, data=data, headers=h)
    try:
        with o.open(req, timeout=40) as r:
            return r.status, dict(r.headers), r.read()
    except urllib.error.HTTPError as e:
        return e.code, dict(e.headers), e.read()
    except Exception as e:  # noqa: BLE001
        return f'error {type(e).__name__}', {}, b''


def code_of(raw):
    try:
        err = json.loads(raw or b'{}').get('error')
        return err.get('code') if isinstance(err, dict) else err
    except Exception:  # noqa: BLE001
        return None


out = {}
v = opener()
out['ready'] = call(v, 'GET', '/ready')[0]
st, headers, page = call(v, 'GET', '/')
csp = headers.get('Content-Security-Policy') or headers.get('content-security-policy') or ''
out['page'] = {'status': st, 'csp': bool(csp), 'csp_frame_ancestors_none': "frame-ancestors 'none'" in csp,
               'hsts': bool(headers.get('Strict-Transport-Security') or headers.get('strict-transport-security'))}
st, _, raw = call(v, 'GET', '/api/v1/auth/config')
cfg = json.loads(raw or b'{}')
out['config'] = {'status': st, 'multiuser': cfg.get('multiuser'), 'hidden_tabs': cfg.get('hidden_tabs'),
                 'registration': cfg.get('registration', cfg.get('registration_open')), 'keys': sorted(cfg)}
st, _, raw = call(v, 'GET', '/api/v1/session')
out['visitor_session'] = {'status': st, 'role': (json.loads(raw or b'{}') or {}).get('role') if st == 200 else code_of(raw)}
for page_path in ('/terminal', '/monitor', '/c/conv_' + '0' * 32, '/admin'):
    out[f'page {page_path}'] = call(v, 'GET', page_path)[0]
# 3f (CONTRACT.md 8 "Lab code"): the pages with a lab build serve their public build to a visitor, and the lab build's
# files answer 404 (on the live site to everyone): the Web Worker file has the same name in both builds, so its lab path
# is a file the image holds
for app, worker in (('terminal-app', r'worker-[\w-]+\.js'), ('backtest-app', r'load\.worker-[\w-]+\.js')):
    st, _, html = call(v, 'GET', f'/{app}/')
    script = re.search(rf'/{app}/assets/(index-[\w-]+\.js)', (html or b'').decode('utf-8', 'replace'))
    st_js, _, js = call(v, 'GET', f'/{app}/assets/{script.group(1)}') if script else (None, None, b'')
    name = re.search(worker, (js or b'').decode('utf-8', 'replace'))
    # L11 (shared/release-filter.mjs LAB_PROBE): a file of fixed name only the lab build holds; 404 here proves by name
    # that the lab build is not served (the worker's name above stops being a lab file once the builds differ)
    out[f'lab build {app}'] = {'page': st, 'public_build': bool(script) and f'/{app}/lab/' not in (html or b'').decode('utf-8', 'replace'),
                               'lab_worker_file': call(v, 'GET', f'/{app}/lab/assets/{name.group(0)}')[0] if name else 'no worker name found',
                               'lab_probe_file': call(v, 'GET', f'/{app}/lab/assets/{LAB_PROBE}')[0]}
st, _, raw = call(v, 'GET', '/api/terminal/v1/manifest/BBCA')
out['visitor BBCA manifest'] = st
st, _, raw = call(v, 'GET', '/api/terminal/v1/manifest/TLKM')
body = json.loads(raw or b'{}') if raw else {}
err = body.get('error') if isinstance(body.get('error'), dict) else {}
out['visitor TLKM manifest'] = {'status': st, 'code': err.get('code'), 'visitor': (err.get('details') or {}).get('visitor'),
                                'says_sign_in': 'Sign in' in (err.get('message') or '')}
wrong, families = {}, {}
counts = {'beta_only_404': 0, 'gated_401': 0}
for (m, p), want in sorted(site_routes().items()):
    st = call(opener(), m, p)[0]
    family = next(x for x in p.split('/')[2:] if x != 'v1')          # /api/v1/alerts and /api/screener2/v1 alike
    families[family] = families.get(family, 0) + 1
    if st == want:
        counts['beta_only_404' if want == 404 else 'gated_401'] += 1
    else:
        wrong[f'{m} {p}'] = {'status': st, 'expected': want}
out['routes'] = dict(counts, total=sum(families.values()), families=families, unexpected=wrong)
# EXEC-CHART-PATTERNS CP53 B: a lab tab's address and its page app are its holders' only (the admin on the beta; on the
# live site no one), so both answer 404 here (the declared tabs: app/lab_tabs.py, catalog/lab_tabs.json)
out['lab tabs'] = {t: {'address': call(opener(), 'GET', f'/{t}')[0], 'page': call(opener(), 'GET', f'/{t}-app/')[0]}
                   for t in lab_tabs.ids()}
# 3e, the example mode (ERRORS M527, the example-mode checker): every tab's example as a visitor, the tabs read from
# app/examples.py: its index (200 once 20261121_002 gives the guest plan its flags, 403 CAPABILITY_REQUIRED before, 404
# EXAMPLE_NOT_READY without files) and every file it lists, by its sha (200). The Market Overview's is read through
# terminal-api for the visitor, so this is the one check of that path before a visitor meets it.
examples = {}
for tab in EXAMPLE_TABS:
    o = opener()
    st, _, raw = call(o, 'GET', f'/api/v1/examples/{tab}/index')
    entry = {'index': st if st == 200 else f'{st} {code_of(raw)}'}
    if st == 200:
        index = json.loads(raw or b'{}') or {}
        files = index.get('files') or {}
        got = [call(o, 'GET', f'/api/v1/examples/{tab}/file/{n}?sha={f.get("sha256")}')[0] for n, f in files.items()]
        entry.update(as_of=index.get('as_of'), files=len(files), files_200=sum(1 for g in got if g == 200))
    examples[tab] = entry
out['examples'] = examples
st, _, raw = call(opener(), 'POST', '/api/v1/auth/register', {'email': 'nobody@example.invalid', 'username': 'nobody_x',
                  'password': 'a long enough password 1', 'password_repeat': 'a long enough password 1',
                  'first_name': 'No', 'last_name': 'Body'})
out['register'] = {'status': st, 'code': code_of(raw)}
st, _, raw = call(opener(), 'POST', '/api/v1/auth/sign-in', {'login': 'x', 'password': 'y'}, origin='https://evil.example')
out['foreign origin sign-in'] = {'status': st, 'code': code_of(raw)}
login = os.environ.get('EDGE_ADMIN_USERNAME', '')
if not ADMIN:
    out['admin'] = 'not tried (the owner signs in themself; --admin tries the first password once)'
elif not (login and os.environ.get('EDGE_ADMIN_INITIAL_PASSWORD')):
    out['admin'] = 'no login or first password in the environment'
else:
    st, _, raw = call(opener(), 'POST', '/api/v1/auth/sign-in', {'login': login,
                                                                 'password': os.environ['EDGE_ADMIN_INITIAL_PASSWORD']})
    body = json.loads(raw or b'{}')
    err = body.get('error') if isinstance(body.get('error'), dict) else {}
    out['admin'] = {'status': st, 'code': err.get('code'), 'mfa_enrolled': (err.get('details') or {}).get('mfa_enrolled'),
                    'reads': ('the first password no longer opens: the owner set their own (expected after a reset or '
                              'a change; one failure counted)') if st == 401 else 'the first password opens'}
st, _, raw = call(opener(), 'POST', '/api/v1/auth/sign-in', {'login': 'nobody_here', 'password': 'not the password'})
out['unknown sign-in'] = {'status': st, 'code': code_of(raw)}
print(json.dumps(out, indent=1))
