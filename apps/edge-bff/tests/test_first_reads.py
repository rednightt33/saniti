"""UD199 (the user 2026-12-11: "Go with option B"), app/shell_files.py: a page's first reads start with its frame's
document. The Screener and the Backtest ask at their start answers whose address they know without any state (not
page-file indexes; the Terminal's first request is one POST, which no hint can start: UD601); each is registered beside
its route (shell_files.first_read) and hinted to a session that holds every capability its route requires, read from the
route's own dependencies (shell_files.needs_of).

- every registered first read is answered by a route that requires a capability (else it would never be hinted);
- a first read is named only to a holder of every capability its route requires (the Screener's watchlist needs two);
- the registered first reads are what the pages ask at their start (a read the page stopped asking would cost a request);
- the frame's document carries them, and in Chromium each is asked once, by the hint, when the page's script asks it the
  way the pages do (a plain GET; a page's own If-None-Match would not use the hint: screener/src/api/live.ts).
"""
import dataclasses
import re
from pathlib import Path

import pytest

from app import main, pattern_scan
from app.screener import WATCHLIST_VIEW
from app.shell_files import first_read, hints, needs_of
from test_edge import login
from test_sector import KEY, URL, gw, launch, page_dir, sector_api   # noqa: F401 - fixtures
from test_terminal_access import api                                                   # noqa: F401 - fixture

ROOT = Path(__file__).resolve().parents[1]
SCREENER = ['/api/v1/screener/catalog', '/api/v1/screener/universe', '/api/v1/screener/items?kind=screen',
            '/api/v1/screener/items?kind=metric', '/api/v1/screener/watchlist']


class Holder:
    def __init__(self, *held):
        self.held = set(held)

    def can(self, capability):
        return capability in self.held


def test_every_first_read_is_answered_by_a_route_that_requires_a_capability(gw):
    reads = gw.app.state.first_reads
    assert reads['screener'] == SCREENER
    assert reads['backtest'] == ['/api/v1/backtests/catalog', '/api/v1/screener/catalog']
    assert reads['pattern_scan'] == [pattern_scan.FIRST_READ] and needs_of(gw.app, pattern_scan.FIRST_READ) == ('pattern_scan.view',)
    # UD601 step 1 (ERRORS M1081): the Terminal's reference lists come with its /bundle, so none is hinted: a hint would
    # ask the data service for a list the page no longer reads by itself, one more of the account's queued requests
    assert 'terminal' not in reads
    for tab, urls in reads.items():
        for url in urls:
            assert needs_of(gw.app, url), (tab, url)
    # read from the routes: the watchlist needs the Screener's view and the watchlist's own, the relay the Terminal's
    assert set(needs_of(gw.app, '/api/v1/screener/watchlist')) == {'screener.view', WATCHLIST_VIEW}
    assert needs_of(gw.app, '/api/terminal/v1/reference/tickers') == (main.TERMINAL_VIEW,)
    assert needs_of(gw.app, '/api/v1/backtests/catalog') == ('backtest.view',)
    # an address no route answers is never hinted (fail closed)
    first_read(gw.app, 'probe', '/api/v1/no-such-route')
    assert needs_of(gw.app, '/api/v1/no-such-route') == () and hints(gw.app, 'probe', Holder('*')) == []


def test_a_first_read_is_named_only_to_a_holder_of_every_capability_its_route_requires(gw):
    assert hints(gw.app, 'screener', None) == []                                       # a visitor: no hint
    assert hints(gw.app, 'screener', Holder('screener.view')) == SCREENER[:4]          # no watchlist right: no watchlist
    assert hints(gw.app, 'screener', Holder('screener.view', WATCHLIST_VIEW)) == SCREENER
    # the Backtest names the Screener's catalog only to a session that may read it
    assert hints(gw.app, 'backtest', Holder('backtest.view')) == ['/api/v1/backtests/catalog']


def test_the_registered_first_reads_are_what_the_pages_ask_at_their_start(gw):
    # the Terminal: every reference list its load reads is one its /bundle asks for (terminal/src/data/live.ts), no more of
    # them than terminal-api takes in one request
    live = (ROOT / 'terminal/src/data/live.ts').read_text()
    lists = re.findall(r"'([a-z_]+)'", re.search(r'export const LISTS = \[(.*?)\]', live).group(1))
    # EXEC-CRYPTO-PAGES T2: a holder of everything also asks the asset shelf's two lists in that request (ASSET_LISTS)
    shelf = re.findall(r"'([a-z_]+)'", re.search(r'export const ASSET_LISTS = \[(.*?)\]', live).group(1))
    assert shelf == ['assets', 'asset_logos'] and 'const openingLists: readonly ListName[] = everything ? [...LISTS, ...ASSET_LISTS] : LISTS;' in live
    assert set(re.findall(r"\breference\('([a-z_]+)'\)", live)) == set(lists) | set(shelf)
    lists = lists + shelf
    api = (ROOT.parent / 'terminal-api/app/main.py').read_text()
    assert len(lists) <= int(re.search(r'^BUNDLE_REFERENCES = (\d+)', api, re.M).group(1))
    # the Screener: what "S2: everything at once" asks (screener/src/app.ts), at the addresses its client gives them
    app_ts = (ROOT / 'screener/src/app.ts').read_text()
    start = app_ts[app_ts.index('// S2: everything at once'):app_ts.index('// S6:')]
    assert 'api.catalog(' in start and 'api.universe(' in start and 'api.watchlist()' in start
    kinds = re.findall(r"api\.items\('([a-z]+)'\)", start)
    assert [f'/api/v1/screener/items?kind={k}' for k in kinds] == SCREENER[2:4]
    client = (ROOT / 'screener/src/api/live.ts').read_text()
    assert "const BASE = '/api/v1/screener'" in client and '`/items?kind=${encodeURIComponent(kind)}`' in client
    assert "conditional<CatalogResponse>('/catalog'" in client and "json<WatchlistResponse>('GET', '/watchlist')" in client
    # its catalog and universe are plain GETs (a page's own If-None-Match would not use the hint)
    assert "const res = await send('GET', path);" in client
    # the Backtest: its catalog, then the Screener's (backtest/src/app.ts, api/live.ts)
    bt = (ROOT / 'backtest/src/api/live.ts').read_text()
    assert "call<Catalog>(BACKTESTS, '/catalog')" in bt and "call<CatalogResponse>('/api/v1/screener', '/catalog'" in bt
    assert 'api.screenerCatalog()' in (ROOT / 'backtest/src/app.ts').read_text()
    # Pattern Scan: the stored results of every timeframe, Strict, at the address its client gives them (pattern_scan/src)
    ps = (ROOT / 'pattern_scan/src/api.ts').read_text() + (ROOT / 'pattern_scan/src/app.ts').read_text() + (ROOT / 'pattern_scan/src/model.ts').read_text()
    assert "const BASE = '/api/pattern-scan/v1'" in ps and "`${BASE}/stored?timeframes=${enc(timeframes.join(','))}&profile=${enc(profile)}`" in ps
    assert "scope: new Set<Tf>(TFS.map(t => t.k)), profile: 'strict' as Profile" in ps and 'api.stored(tfs, S.profile)' in ps
    order = re.findall(r"\{ k: '(\w+)', n: '\w+' \}", ps[ps.index('export const TFS'):].split('\n')[0])
    assert pattern_scan.FIRST_READ == '/api/pattern-scan/v1/stored?timeframes=' + '%2C'.join(order) + '&profile=strict'


def test_the_new_screener_names_what_its_page_asks_at_every_start(gw):
    """EXEC-SCREENER-SIMPLE stage 3: src/main.ts asks the list of indicators and the dates of the data before anything else."""
    urls = ['/api/screener2/v1/catalog', '/api/screener2/v1/meta?liquid=0']
    assert gw.app.state.first_reads['screener2'] == urls
    assert hints(gw.app, 'screener2', None) == [] and hints(gw.app, 'screener2', Holder('screener2.view')) == urls
    live, start = (ROOT / 'screener2/src/live.ts').read_text(), (ROOT / 'screener2/src/main.ts').read_text()
    assert "BASE = '/api/screener2/v1'" in live and 'get<T>(BASE + path)' in live and "read<Catalog>('/catalog')" in live and "read<Meta>(`/meta?liquid=${liquid ? 1 : 0}${back ? `&radar_day=${back}` : ''}`)" in live and 'meta: async (liquid, back = 0)' in live
    assert 'Promise.all([api.catalog(), api.meta(false), known()])' in start            # known(): the session, which the first question reads for its token


def screener_dir(tmp_path, script=''):
    (tmp_path / 'assets').mkdir(exist_ok=True)
    body = f'<body><script src="/screener-app/assets/probe-1.js"></script></body>' if script else ''
    (tmp_path / 'index.html').write_text('<!doctype html><html><head><meta charset="utf-8"><title>Screener frame</title>'
                                         f'</head>{body}</html>')
    (tmp_path / 'assets' / 'probe-1.js').write_text(script or 'void 0')
    return tmp_path


def test_the_frame_document_hints_the_first_reads_to_a_session_that_holds_them(gw, monkeypatch, tmp_path):
    monkeypatch.setattr(main, 'SCREENER_APP', screener_dir(tmp_path))
    tags = [f'<link rel="preload" as="fetch" crossorigin href="{u}">' for u in SCREENER]
    assert not any(t in gw.get('/screener-app/').text for t in tags)                # a visitor
    login(gw)                                                                        # the owner holds '*'
    page = gw.get('/screener-app/').text
    assert all(page.count(t) == 1 for t in tags), page[:900]
    assert page.index('<meta charset') < page.index(tags[0]) < page.index('<title>')
    # UD647 (shared/opening-ask.ts AHEAD): the shell sent what this page asked last time with the click that opens it, and
    # says so in the frame's address: the document names no read, so none is asked twice. Any other address keeps the hints
    sent = gw.get('/screener-app/?ahead=1')
    assert sent.status_code == 200 and 'rel="preload" as="fetch"' not in sent.text and '<title>' in sent.text
    assert sent.text == page.replace(''.join(tags), '') or not any(t in sent.text for t in tags)
    for other in ('/screener-app/?ahead=0', '/screener-app/?ahead=', '/screener-app/?x=1'):
        assert all(t in gw.get(other).text for t in tags), other


def test_in_chromium_each_first_read_is_asked_once_by_the_hint(settings, store, sector_api, monkeypatch, tmp_path):   # noqa: F811
    playwright = pytest.importorskip('playwright.sync_api')
    from test_screener import serve
    # the page's script asks its first reads as the Screener does (shared/edge-session.ts send: credentials
    # same-origin, a plain GET), 400 ms after it runs; the answers' status does not matter to the hint (no worker here)
    script = ("setTimeout(async () => { for (const u of %s) await fetch(u, {credentials: 'same-origin', headers: {'X-Probe': '1'}})"
              ".then(r => r.text()).catch(() => 0); document.body.dataset.ready = '1'; }, 400);" % repr(SCREENER).replace("'", '"'))
    monkeypatch.setattr(main, 'SCREENER_APP', screener_dir(tmp_path, script))
    local, stop = serve(dataclasses.replace(settings, terminal_url=URL, terminal_proxy_key=KEY), store)
    try:
        with playwright.sync_playwright() as pw:
            browser = launch(pw)
            try:
                page = browser.new_page()
                page.goto(local.origin + '/monitor')
                page.locator('#auth-login').fill('owner')
                page.locator('#auth-password').fill('local-test-password')
                page.get_by_role('button', name='Sign In', exact=True).click()
                page.locator('.side-nav').wait_for()
                asked = []
                page.on('request', lambda r: asked.append(r.url.replace(local.origin, '')))
                page.goto(local.origin + '/screener')
                page.frame_locator('iframe.terminal-frame').locator('body[data-ready="1"]').wait_for(state='attached')
                started = "u => performance.getEntriesByType('resource').filter(e => e.name.endsWith(u)).map(e => e.initiatorType)"
                frame = next(f for f in page.frames if f.url.endswith('/screener-app/'))
                for url in SCREENER:
                    assert asked.count(url) == 1, (url, asked)                     # the hint's answer is the script's answer
                    assert frame.evaluate(started, url) == ['link'], url           # and the document asked it
            finally:
                browser.close()
    finally:
        stop()


# UD647 (shared/opening-ask.ts): every read a page makes while it opens passes one door, so the shell can send it with the
# click at the next opening. The pages are read from the image (the Dockerfile's COPY lines), so a new page is held to it.
# A page or a shared module that reads another way says why here.
OWN_WAY = {
    'terminal': 'its opening travels per workspace tab, with its declared /bundle (UD601: noteReads, readAhead)',
    'admin': 'its frame is opened with a one-time ticket in its address, never through the tabs or PageFrame',
}
SHARED_FETCH = {
    'opening-ask.ts': 'the door itself, and the shell\'s sender',
    'load-apart.ts': 'asked once a part of the page could not be loaded, whether its file is gone (404): nothing the page draws (ERRORS M2084)',
    'live-quote.ts': 'a polled live figure (the address lists the tickers shown), not what the page draws first',
    'reference-file.ts': 'a signed address of the bucket, another origin: never sent by the shell',
    'workspace-tabs.ts': 'the shell\'s own read of the instrument list',
    'strip-live.ts': 'the live prices of the tabs behind the one shown: a stream the shell holds itself, after its tabs stand',
}
DIRECT_FETCH = re.compile(r'(?<![.\w])fetch\(')
CODE_LINE = re.compile(r'^\s*(//|/\*|\*)')


def direct_fetches(path):
    return [f'{path.name}:{n}' for n, line in enumerate(path.read_text().splitlines(), 1)
            if DIRECT_FETCH.search(line) and not CODE_LINE.match(line) and '=> fetch(...' not in line]


def test_every_page_reads_through_the_door_the_shell_can_send_ahead():
    pages = sorted(set(re.findall(r'^COPY --from=(\w+) /build/\S+ \./static/\S+-app\s*$', (ROOT / 'Dockerfile').read_text(), re.M)))
    assert len(pages) >= 12 and {'sector', 'screener', 'alerts', 'terminal'} <= set(pages), pages
    assert set(OWN_WAY) <= set(pages)
    for page in pages:
        if page in OWN_WAY:
            continue
        sources = [p for p in (ROOT / page / 'src').rglob('*.ts')]
        text = {p: p.read_text() for p in sources}
        # no read by a bare fetch: pageRead in its place (a test's own fetch handed to the session client is that client's)
        assert not [hit for p in sources for hit in direct_fetches(p)], page
        # a page with a session client gives it the door too
        clients = [p for p, t in text.items() if re.search(r"import \{[^}]*\b(edge|sessionClient)\b[^}]*\} from '[./]+/shared/edge-session", t)
                   and re.search(r'\bedge\.send\(|sessionClient\(', t)]
        for p in clients:
            assert re.search(r'\bedge\.ahead = pageAhead\(\)', text[p]), f'{page}/{p.name}: its session client has no `ahead`'
        assert any('pageRead(' in t or 'pageAhead()' in t for t in text.values()), page
    shared = {p.name: direct_fetches(p) for p in (ROOT / 'shared').glob('*.ts')}
    assert {name for name, hits in shared.items() if hits} == set(SHARED_FETCH), shared
    # the shell opens every page's frame through the one place that sends ahead: the tabs (syncFrames), or PageFrame
    app_js = (ROOT / 'static/edge-app.js').read_text()
    bare = re.findall(r'element\("iframe", \{ className: "terminal-frame", src: ([^,]+),', app_js)
    assert sorted(b.split('?')[0].strip('`"') for b in bare) == ['/admin-app/${ticket ', '/terminal-app/', 'kept.length '], bare
