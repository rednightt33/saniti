"""The smoke run from outside after every move of `live` (verification/edge_multiuser/live_smoke/http_smoke.py, LIVE_PROMOTION.md section 4 step 8)
against this code served as the live site: what the script expects is what the code does. A route or a page added, or moved between the sites,
that the smoke would report after a promotion is reported here, before it (EXEC-LIVE-PARITY stage 5)."""
import dataclasses
import json
import os
import socket
import subprocess
import sys
from pathlib import Path

from app.principal import BETA_ONLY_PAGES
from test_auth_pages_live import serve
from test_beta_live_site import live_of

ROOT = Path(__file__).resolve().parents[3]
SMOKE = ROOT / 'verification' / 'edge_multiuser' / 'live_smoke' / 'http_smoke.py'


def test_the_live_smoke_finds_nothing_unexpected_on_this_code(settings, store):
    sock = socket.socket()
    sock.bind(('127.0.0.1', 0))
    port = sock.getsockname()[1]
    origin = f'http://127.0.0.1:{port}'
    server, thread = serve(dataclasses.replace(live_of(settings), origin=origin), store, port, sock)
    try:
        run = subprocess.run([sys.executable, str(SMOKE), origin], cwd=ROOT, capture_output=True, text=True, timeout=240,
                             env={**os.environ, 'NO_PROXY': '127.0.0.1', 'no_proxy': '127.0.0.1'})
    finally:
        server.should_exit = True
        thread.join(timeout=10)
    assert run.returncode == 0, run.stderr[-2000:]
    out = json.loads(run.stdout)
    assert out['config']['hidden_tabs'] == sorted(BETA_ONLY_PAGES) and out['ready'] == 200
    routes = out['routes']
    assert routes['unexpected'] == {} and routes['beta_only_404'] > 0 and routes['gated_401'] > 0
    assert {'screener2', 'alerts', 'pattern-scan', 'leaderboard', 'broker_pnl', 'watchlist'} <= set(routes['families']), routes['families']
    assert all(v == {'address': 404, 'page': 404} for v in out['lab tabs'].values()) and out['lab tabs']
    assert out['register'] == {'status': 403, 'code': 'REGISTRATION_CLOSED'} and out['foreign origin sign-in']['status'] == 403
    assert out['unknown sign-in']['status'] == 401
