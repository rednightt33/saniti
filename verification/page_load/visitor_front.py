"""Local stand-in: the real edge-bff of one checkout for every page file, the live site's own answers for /api/ (public,
visitor only; kept in memory after the first read). argv: checkout port. READER=free: a signed-in Free account in
place of the visitor. Not a server for anything else: README.md "A page opened by a visitor"."""
import os, sys, json, asyncio, logging
W, PORT = sys.argv[1], int(sys.argv[2])
os.chdir(W + '/apps/edge-bff'); sys.path.insert(0, '.')
O = f'http://127.0.0.1:{PORT}'
os.environ.update(EDGE_SITE='live', EDGE_MULTIUSER='true', EDGE_ENVIRONMENT='local', EDGE_PUBLIC_ORIGIN=O, EDGE_SESSION_SECRET='x'*48,
  EDGE_CODE_SECRET='y'*48, EDGE_DATABASE_URL='postgresql://nobody@127.0.0.1:1/none', EDGE_OWNER='local', EDGE_LOGIN='local',
  EDGE_PASSWORD_VERIFIER='', EDGE_EMAIL_MODE='log', EDGE_SECURE_COOKIE='false', EDGE_MFA_KEY='A'*43 + '=', EDGE_TERMINAL_URL='http://127.0.0.1:9', TERMINAL_PROXY_KEY='z'*48)
import httpx, uvicorn
from starlette.requests import Request
from starlette.responses import Response
from starlette.middleware.gzip import GZipMiddleware
from app.config import Settings
from app.security import password_verifier
os.environ['EDGE_PASSWORD_VERIFIER'] = password_verifier('a-long-local-password-1')
from app.main import create_app
inner = create_app(); inner.add_middleware(GZipMiddleware, minimum_size=500)
LIVE = 'https://app.edgefinance.id'; client = None; kept = {}
async def ask(method, path, body=b'', headers=None):
    global client
    key = (method, path, body)
    if key not in kept:
        client = client or httpx.AsyncClient(timeout=30, verify='/root/.ccr/ca-bundle.crt')
        h = {'accept-encoding': 'gzip'}
        if method == 'POST': h.update({'content-type': 'application/json', 'origin': LIVE})
        async with client.stream(method, LIVE + path, content=body or None, headers=h) as r:
            raw = b''.join([c async for c in r.aiter_raw()])
        hs = {k: v for k, v in r.headers.items() if k in ('content-type', 'content-encoding', 'cache-control', 'etag')}
        if r.status_code >= 500: return r.status_code, hs, raw
        kept[key] = (r.status_code, hs, raw)
    return kept[key]
import gzip
def plain(a): return json.loads(gzip.decompress(a[2]) if a[1].get('content-encoding') == 'gzip' else a[2])
READER = os.environ.get('READER', 'visitor')      # visitor, or free: a signed-in account of the Free plan (made here, no session store)
FREE = {'plan': 'free', 'role': 'user', 'status': 'active', 'mfa_ok': True}
from app import principal as P, examples as X
from app.principal import Auth
# the Free plan's own rights (support, multi-chart, intraday), which a visitor has not: verification/records/plan_rights.json. The answers of /api/ stay a visitor's, so intraday bars are refused all the same
RIGHTS = json.load(open(W + '/verification/records/plan_rights.json')) if READER == 'free' else None
ACCESS = {}                                        # the live site's own answer of auth/guest
def row():
    if RIGHTS: return {'plan_key': 'free', 'versions': {}, 'grants': {k: {'kind': RIGHTS['capabilities'][k]['kind'], 'value': v} for k, v in RIGHTS['rights']['free'].items()}}
    caps, limits = ACCESS['capabilities'], ACCESS['limits']
    return {'plan_key': 'guest', 'versions': {}, 'grants': {**{k: {'kind': 'flag', 'value': True} for k in caps},
            **{k: {'kind': 'list' if isinstance(v, list) else 'limit', 'value': v} for k, v in limits.items()}}}
P.AccountStore.guest_plan = lambda self: row()
if hasattr(X.Examples, 'held'):
    HELD = {}
    X.Examples.held = lambda self, tab: [f'/api/v1/examples/{tab}/file/{n}?sha={f["sha256"]}' for n, f in HELD.get(tab, {}).items()]
if READER == 'free':
    Auth.session_token = lambda self, request: 'free'
    async def holder(self, request): return P.guest_principal(row(), '')
    Auth.holder = holder
def as_free(path, a):
    """An account's answers made from the visitor's: the session, and 403 where the site answers a visitor 401."""
    if path == '/api/v1/auth/session':
        d = plain(kept[('GET', '/api/v1/auth/guest', b'')])
        d.update(authenticated=True, visitor=False, login='free', username='free', csrf_token='t' * 43, owner_key='u_free', preferences={}, lab_tabs=[])
        mine = [(k, RIGHTS['capabilities'][k]['kind'], v) for k, v in RIGHTS['rights']['free'].items()]
        d['access'] = {**d['access'], **FREE, 'owner_key': 'u_free', 'capabilities': sorted({*d['access']['capabilities'], *(k for k, kind, v in mine if kind == 'flag' and v)} - {'screener.example', 'monitor.example'}), 'limits': {k: v for k, kind, v in mine if kind in ('limit', 'list')}}
        return 200, {'content-type': 'application/json'}, json.dumps(d).encode()
    if a[0] == 401: return 403, {'content-type': 'application/json'}, b'{"error":{"code":"CAPABILITY_REQUIRED","message":"not in the plan","details":{}}}'
    return a
async def ready():
    ACCESS.update(plain(await ask('GET', '/api/v1/auth/guest'))['access'])
    for tab in ('overview', 'sector', 'radar', 'screener', 'watchlist'):
        d = plain(await ask('GET', f'/api/v1/examples/{tab}/index'))
        if hasattr(X.Examples, 'held'): HELD[tab] = d.get('files') or {}
async def app(scope, receive, send):
    if not ACCESS: await ready()
    if scope['type'] != 'http' or not scope['path'].startswith('/api/'): return await inner(scope, receive, send)
    q = Request(scope, receive); body = await q.body(); path = scope['path'] + (('?' + scope['query_string'].decode()) if scope['query_string'] else '')
    if path.endswith('/bundle') and b'"references"' in body:
        want = json.loads(body); refs = want.pop('references'); a = await ask('POST', path, json.dumps(want).encode())
        if a[0] == 200:
            d = plain(a); d['references'] = {n: plain(r) for n in refs for r in [await ask('GET', f'/api/terminal/v1/reference/{n}')] if r[0] == 200}
            return await Response(json.dumps(d), 200, media_type='application/json')(scope, receive, send)
    else: a = await ask(q.method, path, body)
    if READER == 'free': a = as_free(path, a)
    if path == '/api/v1/auth/config' and hasattr(P, 'VISITOR_HOME'): a = (200, {'content-type': 'application/json'}, json.dumps({**plain(a), 'visitor_home': P.VISITOR_HOME}).encode())
    tag = a[1].get('etag')
    if tag and q.headers.get('if-none-match') == tag: return await Response(status_code=304, headers={k: v for k, v in a[1].items() if k in ('etag', 'cache-control')})(scope, receive, send)
    await Response(a[2], a[0], headers=a[1])(scope, receive, send)
uvicorn.run(app, port=PORT, log_level='warning', lifespan='off')
