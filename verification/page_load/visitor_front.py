"""Local stand-in: the real edge-bff of one checkout for every page file, the live site's own answers for /api/ (public,
visitor only; kept in memory after the first read). argv: checkout port. PROTO=1 adds the early hints a visitor does not get
today (ERRORS M1490, a prototype for the measurement). Not a server for anything else: README.md "A page opened by a visitor"."""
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
PAGES = {'terminal','overview','sector','radar','screener','watchlist'}
import re
from pathlib import Path
def hint(u): return f'<link rel="preload" as="fetch" crossorigin href="{u}">'
async def proto(scope, receive, send):
    """Prototype: a visitor (no session cookie) gets the early hints a signed-in reader gets."""
    p = scope['path'].strip('/'); pg = p[:-4] if p.endswith('-app') else p
    async with httpx.AsyncClient(transport=httpx.ASGITransport(app=inner), base_url=O) as c:
        r = await c.get(scope['path'], params=scope['query_string'].decode(), headers={'accept-encoding': 'identity'})
    html = r.text; ex = pg != 'terminal'; idx = f'/api/v1/examples/{pg}/index'
    if p.endswith('-app'):
        d = plain(await ask('GET', idx)) if ex else None
        hs = [hint(idx)] + [hint(f'/api/v1/examples/{pg}/file/{n}?sha={f["sha256"]}') for n, f in d['files'].items()] if ex else [hint(f'/api/v1/catalog/{k}') for k in ('indicator','flow_indicator','dataset')]
    else:
        doc = (Path('static') / f'{pg}-app' / 'index.html').read_text()
        hs = [hint('/api/v1/auth/guest')] + ([hint(idx)] if ex else []) + [f'<link rel="prefetch" href="{u}">' for u in dict.fromkeys(re.findall(r'(?:src|href)="(/' + pg + r'-app/assets/[^"]+)"', doc))]
    html = html.replace('<head>', '<head>' + ''.join(hs), 1) if '<head>' in html else ''.join(hs) + html
    await GZipMiddleware(Response(html, r.status_code, media_type='text/html', headers={'cache-control': 'private, no-cache'}), 500)(scope, receive, send)
async def app(scope, receive, send):
    if os.environ.get('PROTO') and scope['type'] == 'http' and scope['method'] == 'GET' and scope['path'].strip('/').removesuffix('-app') in PAGES: return await proto(scope, receive, send)
    if scope['type'] != 'http' or not scope['path'].startswith('/api/'): return await inner(scope, receive, send)
    q = Request(scope, receive); body = await q.body(); path = scope['path'] + (('?' + scope['query_string'].decode()) if scope['query_string'] else '')
    if path.endswith('/bundle') and b'"references"' in body:
        want = json.loads(body); refs = want.pop('references'); a = await ask('POST', path, json.dumps(want).encode())
        if a[0] == 200:
            d = plain(a); d['references'] = {n: plain(r) for n in refs for r in [await ask('GET', f'/api/terminal/v1/reference/{n}')] if r[0] == 200}
            return await Response(json.dumps(d), 200, media_type='application/json')(scope, receive, send)
    else: a = await ask(q.method, path, body)
    tag = a[1].get('etag')
    if tag and q.headers.get('if-none-match') == tag: return await Response(status_code=304, headers={k: v for k, v in a[1].items() if k in ('etag', 'cache-control')})(scope, receive, send)
    await Response(a[2], a[0], headers=a[1])(scope, receive, send)
uvicorn.run(app, port=PORT, log_level='warning', lifespan='off')
