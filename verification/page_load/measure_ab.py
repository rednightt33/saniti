"""A measurement, not a test (ERRORS M653, the user 2026-12-11: "Bandingkan before after before push to main"): the same
loads on two checkouts of the code, in Chromium with its own HTTP cache, an added delay per request and a download speed,
with the real Corporate Actions file. README.md beside this file says how it is run: it is copied into apps/edge-bff/tests
of each checkout for the run (it uses that suite's fixtures) and removed after it."""
import dataclasses
import gzip
import hashlib
import json
import os
import socket
import statistics
import threading
import time
from pathlib import Path

import httpx
import pytest
import uvicorn
from starlette.middleware.gzip import GZipMiddleware

from app.main import create_app
from conftest import FakeOrc
from test_screener import sign_in
from test_sector import launch
from test_terminal_access import KEY, URL, FakeApi, api  # noqa: F401 - the fixture

AB = Path(os.environ['MEASURE_DIR'])        # a folder outside Git: files/<set>/<name>.gz in, out_*.json out
LABEL = os.environ.get('MEASURE_LABEL', 'x')
SET = os.environ.get('MEASURE_SET', 'whole')
RUNS = int(os.environ.get('MEASURE_RUNS', '5'))
# (name, added delay per request in ms, download bytes per second)
PROFILES = [('near', 100, 50e6 / 8), ('far', 220, 10e6 / 8)]


class PageApi(FakeApi):
    """terminal-api's page-file routes and the bucket for one family, serving the files of a folder."""
    files = {}
    family = 'corp_actions'

    def answer(self, method, url, content):
        if url.endswith('/api/terminal/v1/' + self.family) and method == 'GET':
            return httpx.Response(200, json={'finished_at': '2026-12-10T12:00:00Z', 'files': {
                n: {'sha256': hashlib.sha256(b).hexdigest(), 'bytes': len(b), 'rows': 1, 'as_of': '2026-12-10'}
                for n, b in PageApi.files.items()}})
        if url.endswith('/api/terminal/v1/' + self.family) and method == 'POST':
            name = json.loads(content)['names'][0]
            if name not in PageApi.files:
                return httpx.Response(404, json={'error': 'not_published', 'message': 'not published'})
            b = PageApi.files[name]
            return httpx.Response(200, json={'files': [{'name': name, 'url': f'https://bucket.example/{self.family}/{name}',
                                                        'sha256': hashlib.sha256(b).hexdigest(), 'bytes': len(b)}]})
        return super().answer(method, url, content)

    def stream(self, method, url, params=None, headers=None, content=None):
        if content is not None or not url.startswith(f'https://bucket.example/{self.family}/'):
            return super().stream(method, url, params, headers, content) if content is not None else super().stream(method, url, params, headers)
        body = PageApi.files[url.rsplit('/', 1)[1]]

        class Answer:
            status_code = 200
            headers = httpx.Headers({})

            async def __aenter__(self):
                return self

            async def __aexit__(self, *exc):
                return False

            async def aiter_bytes(self):
                yield body
        return Answer()


def serve(settings, store):
    """As test_screener.serve, with the compression Railway's edge adds in front of the deployed app (the beta answers
    the 388 KB shell as 68 KB), on both sides alike."""
    sock = socket.socket()
    sock.bind(('127.0.0.1', 0))
    local = dataclasses.replace(settings, origin=f'http://127.0.0.1:{sock.getsockname()[1]}')
    app = create_app(local, store, FakeOrc())
    app.add_middleware(GZipMiddleware, minimum_size=500)
    server = uvicorn.Server(uvicorn.Config(app, log_level='critical', access_log=False))
    thread = threading.Thread(target=server.run, kwargs={'sockets': [sock]}, daemon=True)
    thread.start()
    for _ in range(200):
        if server.started:
            break
        time.sleep(0.02)
    assert server.started

    def stop():
        server.should_exit = True
        thread.join(timeout=10)
        sock.close()
    return local, stop


INIT = """
(() => {
  window.__lt = [];
  try { new PerformanceObserver(l => { for (const e of l.getEntries()) window.__lt.push([performance.timeOrigin + e.startTime, e.duration]); })
    .observe({type: 'longtask', buffered: true}); } catch (e) {}
  window.__marks = {};
  const look = () => { const d = document.body && document.body.dataset; if (!d) return;
    for (const k of ['ready', 'rows']) { const v = d[k], key = k + '=' + v; if (v && !window.__marks[key]) {
      window.__marks[key] = performance.timeOrigin + performance.now();
      requestAnimationFrame(() => setTimeout(() => { window.__marks[key + ':painted'] = performance.timeOrigin + performance.now(); }, 0)); } } };
  new MutationObserver(look).observe(document, {attributes: true, subtree: true, attributeFilter: ['data-ready', 'data-rows']});
})();
"""
READ = """() => ({origin: performance.timeOrigin, marks: window.__marks || {}, lt: window.__lt || [],
  nav: performance.getEntriesByType('navigation').map(e => ({name: e.name, start: e.startTime, end: e.responseEnd, transfer: e.transferSize, body: e.encodedBodySize, decoded: e.decodedBodySize})),
  res: performance.getEntriesByType('resource').map(e => ({name: e.name, init: e.initiatorType, start: e.startTime, end: e.responseEnd, transfer: e.transferSize, body: e.encodedBodySize, decoded: e.decodedBodySize, status: e.responseStatus}))})"""


def one_load(page, origin, go):
    """One load of the Corporate Actions tab: what was asked, when, how many bytes, and when the rows stood."""
    go()
    frame = page.frame_locator('iframe.terminal-frame')
    frame.locator('body[data-ready="1"]').wait_for(state='attached', timeout=120000)
    inner = next(f for f in page.frames if '/corp_actions-app/' in f.url)
    if inner.evaluate("() => document.body.dataset.rows !== undefined"):
        frame.locator('body[data-rows="all"]').wait_for(state='attached', timeout=120000)
    page.wait_for_timeout(700)
    top, sub = page.evaluate(READ), inner.evaluate(READ)
    t0 = top['origin']
    entries = [dict(e, where='shell', at=e['start'], done=e['end']) for e in top['nav'] + top['res']]
    entries += [dict(e, where='frame', at=sub['origin'] + e['start'] - t0, done=sub['origin'] + e['end'] - t0) for e in sub['res']]
    for e in entries:
        e['path'] = e['name'].replace(origin, '').split('?')[0]
    net = [e for e in entries if e['transfer'] > 0]

    def at(path, key='at', where=None):
        got = [e[key] for e in entries if e['path'] == path and (where is None or e['where'] == where)]
        return round(min(got)) if got else None

    def mark(key):
        return round(sub['marks'][key] - t0) if key in sub['marks'] else None
    files = [e for e in entries if e['path'].startswith('/api/v1/corp_actions/file/')]
    shell = [e for e in entries if e['where'] == 'shell' and (e['path'] in ('/corp_actions',) or e['path'].startswith('/edge-'))]
    ready = mark('ready=1:painted') or mark('ready=1')
    whole = mark('rows=all:painted') or mark('rows=all') or ready
    return {
        'ready_ms': ready, 'all_ms': max(whole, ready),
        'requests': len(entries), 'on_network': len(net), 'kb_network': round(sum(e['transfer'] for e in net) / 1000, 1),
        'kb_shell': round(sum(e['transfer'] for e in shell) / 1000, 1),
        'kb_files': round(sum(e['transfer'] for e in files) / 1000, 1),
        'session_asked_ms': at('/api/v1/auth/session'), 'frame_doc_asked_ms': at('/corp_actions-app/', where='shell'),
        'index_asked_ms': at('/api/v1/corp_actions/index'), 'index_done_ms': at('/api/v1/corp_actions/index', 'done'),
        'first_file_asked_ms': round(min(e['at'] for e in files)) if files else None,
        'first_file_done_ms': round(min(e['done'] for e in files)) if files else None,
        'files': sorted((e['path'].rsplit('/', 1)[1], round(e['transfer'] / 1000, 1)) for e in files),
        'longest_task_ms': round(max([d for _, d in sub['lt']] + [0])), 'long_tasks_ms': round(sum(d for _, d in sub['lt'])),
        'long_before_ready_ms': round(sum(d for s, d in sub['lt'] if s - t0 < (ready or 0))),
        'trace': [[round(e['at']), round(e['done'] - e['at']), round(e['transfer'] / 1000, 1), e['where'], e['path']]
                  for e in sorted(entries, key=lambda e: e['at'])],
    }


def middle(runs, key):
    got = [r[key] for r in runs if isinstance(r.get(key), (int, float))]
    return round(statistics.median(got), 1) if got else None


def test_measure_corporate_actions(settings, store, api, monkeypatch):  # noqa: F811
    playwright = pytest.importorskip('playwright.sync_api')
    monkeypatch.setattr(httpx, 'AsyncClient', PageApi)
    PageApi.files = {p.name[:-3]: p.read_bytes() for p in sorted((AB / 'files' / SET).glob('*.gz'))}
    local, stop = serve(dataclasses.replace(settings, terminal_url=URL, terminal_proxy_key=KEY), store)
    out = {'label': LABEL, 'set': SET, 'published': {n: len(b) for n, b in PageApi.files.items()}, 'profiles': {}}
    try:
        _, cookies = sign_in(local)
        with playwright.sync_playwright() as pw:
            browser = launch(pw)
            try:
                for name, delay, speed in PROFILES:
                    first, again = [], []
                    for i in range(RUNS + 1):
                        context = browser.new_context(viewport={'width': 1440, 'height': 900})
                        context.add_cookies([{'name': k, 'value': v, 'url': local.origin} for k, v in cookies.items()])
                        context.add_init_script(INIT)
                        page = context.new_page()
                        cdp = context.new_cdp_session(page)
                        cdp.send('Network.enable')
                        cdp.send('Network.emulateNetworkConditions', {'offline': False, 'latency': delay,
                                                                      'downloadThroughput': speed, 'uploadThroughput': speed})
                        a = one_load(page, local.origin, lambda: page.goto(local.origin + '/corp_actions'))
                        b = one_load(page, local.origin, lambda: page.reload())
                        context.close()
                        if i:                      # the first round warms the server (its file cache, its imports)
                            first.append(a)
                            again.append(b)
                    keys = [k for k in first[0] if k not in ('files', 'trace')]
                    out['profiles'][name] = {
                        'delay_ms': delay, 'mbit': speed * 8 / 1e6,
                        'first_visit': {k: middle(first, k) for k in keys}, 'reload': {k: middle(again, k) for k in keys},
                        'first_visit_all': [r['ready_ms'] for r in first], 'reload_all': [r['ready_ms'] for r in again],
                        'first_files': first[-1]['files'], 'reload_files': again[-1]['files'],
                        'first_trace': first[-1]['trace'], 'reload_trace': again[-1]['trace']}
            finally:
                browser.close()
    finally:
        stop()
    (AB / f'out_pages_{LABEL}.json').write_text(json.dumps(out, indent=1))


def test_measure_catalogs(settings, store, backtest_tables):  # noqa: F811
    """The two catalogs the Backtest page reads at every open, asked twice by a plain fetch in one browser."""
    playwright = pytest.importorskip('playwright.sync_api')
    import test_backtest
    import test_screener
    bt, sc = test_backtest.FakeWorker(), test_screener.FakeScreenerWorker()
    real = AB / 'backtests_catalog.json'
    if real.exists():                              # the beta's own catalog (read 2026-12-11), so the bytes are real
        bt.catalog = json.loads(real.read_text())
    configured = dataclasses.replace(settings, backtest_worker_url=bt.url, backtest_worker_key=test_backtest.KEY,
                                     backtest_timeout_seconds=30, backtest_max_result_bytes=2 ** 20,
                                     screener_worker_url=sc.url, screener_worker_key=test_screener.KEY, screener_timeout_seconds=20)
    local, stop = serve(configured, store)
    out = {'label': LABEL}
    try:
        _, cookies = sign_in(local)
        with playwright.sync_playwright() as pw:
            browser = launch(pw)
            try:
                context = browser.new_context()
                context.add_cookies([{'name': k, 'value': v, 'url': local.origin} for k, v in cookies.items()])
                page = context.new_page()
                page.goto(local.origin + '/api/v1/auth/config')
                for path in ('/api/v1/backtests/catalog', '/api/v1/screener/catalog'):
                    got = page.evaluate("""async path => { const out = [];
                        for (let i = 0; i < 3; i++) { const r = await fetch(path, {credentials: 'same-origin'}); const text = await r.text();
                          await new Promise(f => setTimeout(f, 50));
                          const e = performance.getEntriesByType('resource').filter(x => x.name.endsWith(path)).pop();
                          out.push({status: r.status, chars: text.length, transfer: e.transferSize, body: e.encodedBodySize,
                                    cache: r.headers.get('cache-control'), etag: !!r.headers.get('etag')}); }
                        return out; }""", path)
                    out[path] = got
            finally:
                browser.close()
    finally:
        stop()
        bt.close()
        sc.close()
    (AB / f'out_catalogs_{LABEL}.json').write_text(json.dumps(out, indent=1))


from test_backtest import backtest_tables  # noqa: E402,F401 - the fixture
