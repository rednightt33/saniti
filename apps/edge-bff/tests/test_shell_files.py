"""ERRORS M653 (the user 2026-12-11: "A dan B bangun"), app/shell_files.py: the shell's scripts are kept by the browser
by their content, and a page's first reads start with its document.

- the shell's page names every script with the hash of its bytes; asked with that hash a script is immutable, asked with
  another or none it is revalidated (never the wrong bytes kept under a version's name);
- the page is revalidated (a 304 for the same page);
- the page hints its own scripts and its session and config reads; at a page frame's address, with a session cookie, the
  hashed files of the build that request gets;
- a page frame's document hints the index of each page-file family its page reads, only to a session that holds the
  route's capability; in Chromium the hinted index and session are asked once, not twice.
"""
import dataclasses
import hashlib
import re

import pytest

from app import main
from app.shell_files import SCRIPT_TAG, needs_of
from test_edge import login
from test_sector import KEY, URL, gw, launch, page_dir, sector_api   # noqa: F401 - fixtures
from test_terminal_access import api                                                   # noqa: F401 - fixture

ROOT = main.STATIC
NAMED = re.compile(r'<script src="/([a-z0-9-]+)\.js\?v=([0-9a-f]{16})"></script>')


def sha16(name):
    return hashlib.sha256((ROOT / f'{name}.js').read_bytes()).hexdigest()[:16]


def test_the_page_names_every_script_by_its_content_and_a_named_script_is_kept_for_good(gw):
    page = gw.get('/sector')
    source = SCRIPT_TAG.findall((ROOT / 'index.html').read_text())
    assert len(source) >= 7 and NAMED.findall(page.text) == [(name, sha16(name)) for name in source]
    assert not SCRIPT_TAG.search(page.text)                                # none left without its hash
    for name, version in NAMED.findall(page.text):
        kept = gw.get(f'/{name}.js?v={version}')
        assert kept.status_code == 200 and kept.headers['cache-control'] == 'public, max-age=31536000, immutable'
        assert kept.content == (ROOT / f'{name}.js').read_bytes() and kept.headers['content-type'].startswith('text/javascript')


def test_a_script_asked_with_another_hash_or_none_is_never_kept_under_that_name(gw):
    current = hashlib.sha256((ROOT / 'edge-app.js').read_bytes()).hexdigest()
    for url in ('/edge-app.js', '/edge-app.js?v=' + '0' * 16, '/edge-app.js?v='):
        r = gw.get(url)
        assert r.status_code == 200 and r.headers['cache-control'] == 'no-cache' and r.headers['etag'] == f'"{current[:32]}"', url
        again = gw.get(url, headers={'If-None-Match': f'W/"{current[:32]}"'})   # a proxy that compresses makes it weak
        assert again.status_code == 304 and again.content == b'' and again.headers['cache-control'] == 'no-cache'
    assert gw.get('/edge-nothing.js').status_code == 404 and gw.get('/edge-nothing.js?v=' + '0' * 16).status_code == 404


def test_the_page_is_revalidated_and_hints_its_scripts_and_first_reads(gw):
    page = gw.get('/monitor')
    assert page.headers['cache-control'] == 'private, no-cache' and page.headers['content-type'].startswith('text/html')
    assert gw.get('/monitor', headers={'If-None-Match': page.headers['etag']}).status_code == 304
    head = page.text[:page.text.index('<title>')]
    assert page.text.index('<meta charset') < page.text.index('<link rel="preload"') < 1024   # the charset stays first
    for name, version in NAMED.findall(page.text):
        assert f'<link rel="preload" as="script" href="/{name}.js?v={version}">' in head
    for url in ('/api/v1/auth/config', '/api/v1/auth/session'):
        assert f'<link rel="preload" as="fetch" crossorigin href="{url}">' in head
    assert 'rel="prefetch"' not in page.text                               # /monitor opens no page frame


def test_at_a_page_frames_address_the_page_prefetches_that_builds_hashed_files_only_with_a_session(gw, settings, store, page_dir):
    (page_dir / 'index.html').write_text('<!doctype html><html><head><meta charset="utf-8"><title>sector</title>'
                                         '<script type="module" crossorigin src="/sector-app/assets/index-abc123.js"></script>'
                                         '<link rel="stylesheet" crossorigin href="/sector-app/assets/style-9.css"></head></html>')
    hints = '<link rel="prefetch" href="/sector-app/assets/index-abc123.js"><link rel="prefetch" href="/sector-app/assets/style-9.css">'
    assert gw.get('/sector').text.count(hints) == 0                        # no session yet: nothing of the page is asked
    login(gw)
    assert gw.get('/sector').text.count(hints) == 1
    other = gw.get('/overview').text
    assert hints not in other and '/sector-app/' not in other              # another address names its own page only
    # the page differs by what it hints, so its ETag does too
    assert gw.get('/sector').headers['etag'] != gw.get('/monitor').headers['etag']


def test_a_page_frames_document_hints_its_index_only_to_a_session_that_holds_it(gw, page_dir):
    (page_dir / 'index.html').write_text('<!doctype html><html><head><meta charset="utf-8"><title>sector</title></head></html>')
    hint = '<link rel="preload" as="fetch" crossorigin href="/api/v1/sector/index">'
    assert hint not in gw.get('/sector-app/').text                         # a visitor: the page's example, another read
    login(gw)
    page = gw.get('/sector-app/')
    assert page.status_code == 200 and page.text.count(hint) == 1 and page.headers['cache-control'] == 'no-store'
    assert page.text.index('<meta charset') < page.text.index(hint) < page.text.index('<title>')
    # registered by app/pages.py, the capability read from the route itself (shell_files.needs_of)
    assert '/api/v1/sector/index' in gw.app.state.first_reads['sector']
    assert needs_of(gw.app, '/api/v1/sector/index') == ('sector.view',)
    # a page with two families (the Leaderboard reads the Overview's files under its own path) gets both
    assert {'/api/v1/leaderboard/index', '/api/v1/leaderboard/overview/index'} <= set(gw.app.state.first_reads['leaderboard'])
    # a document without a head still carries it (a probe build)
    (page_dir / 'index.html').write_text('<!doctype html><title>sector</title>')
    assert gw.get('/sector-app/').text.startswith('<!doctype html>' + hint)


def test_in_chromium_the_hinted_session_and_index_are_asked_once(settings, store, sector_api, monkeypatch, tmp_path):   # noqa: F811
    playwright = pytest.importorskip('playwright.sync_api')
    from test_screener import serve
    (tmp_path / 'assets').mkdir()
    (tmp_path / 'index.html').write_text('<!doctype html><html><head><meta charset="utf-8"><title>Sector frame</title></head>'
                                         '<body><script src="/sector-app/assets/probe-1.js"></script></body></html>')
    # the page's script reads its index as the pages do (shared/edge-session.ts send: credentials same-origin, a header)
    (tmp_path / 'assets' / 'probe-1.js').write_text(
        "setTimeout(async () => { const r = await fetch('/api/v1/sector/index', {credentials: 'same-origin', headers: {'X-Probe': '1'}});"
        " document.body.dataset.files = Object.keys((await r.json()).files).length; document.body.dataset.ready = '1'; }, 400);")
    monkeypatch.setattr(main, 'SECTOR_APP', tmp_path)
    local, stop = serve(dataclasses.replace(settings, terminal_url=URL, terminal_proxy_key=KEY), store)
    try:
        with playwright.sync_playwright() as pw:
            browser = launch(pw)
            try:
                page = browser.new_page()
                # signed in without a page.route (test_sector.owner_signs_in has one): routing turns the browser's HTTP
                # cache off, and this test reads it
                page.goto(local.origin + '/monitor')
                page.locator('#auth-login').fill('owner')
                page.locator('#auth-password').fill('local-test-password')
                page.get_by_role('button', name='Sign In', exact=True).click()
                page.locator('.side-nav button.nav-sector').wait_for()
                asked = []
                page.on('request', lambda r: asked.append(r.url.replace(local.origin, '')))
                page.goto(local.origin + '/sector')
                frame = page.frame_locator('iframe.terminal-frame')
                frame.locator('body[data-ready="1"]').wait_for(state='attached')
                assert int(frame.locator('body').get_attribute('data-files')) >= 3
                assert asked.count('/api/v1/sector/index') == 1, asked     # the hint's answer is the script's answer
                assert asked.count('/api/v1/auth/config') == 1, asked
                # and it was the document that asked (the hint), not the script 400 ms later
                started = "u => performance.getEntriesByType('resource').filter(e => e.name.endsWith(u)).map(e => e.initiatorType)"
                assert page.frames[-1].evaluate(started, '/api/v1/sector/index') == ['link']
                assert page.evaluate(started, '/api/v1/auth/session')[0] == 'link'
                assert page.evaluate(started, '/api/v1/auth/config') == ['link']
                # the shell's first session read is the hinted one; the frame's script started before the shell asked
                first = next(i for i, u in enumerate(asked) if u == '/api/v1/auth/session')
                scripts = [i for i, u in enumerate(asked) if u.startswith('/edge-app.js')]
                assert scripts and first < max(len(asked), 1) and asked.index('/api/v1/sector/index') > first
                # every shell script was asked by its content name, once
                named = [u for u in asked if re.fullmatch(r'/edge-[a-z]+\.js\?v=[0-9a-f]{16}', u)]
                assert len(named) == len(set(named)) >= 7 and not [u for u in asked if re.fullmatch(r'/edge-[a-z]+\.js', u)]
                # a reload reads the scripts from the browser's own copy: none is asked on the network again
                page.reload()
                page.frame_locator('iframe.terminal-frame').locator('body[data-ready="1"]').wait_for(state='attached')
                kept = page.evaluate("""() => performance.getEntriesByType('resource').filter(e => /\\/edge-[a-z]+\\.js/.test(e.name))
                    .map(e => [e.name.split('/').pop().split('?')[0], e.transferSize, e.decodedBodySize])""")
                assert len(kept) >= 7 and all(size == 0 and body > 0 for _, size, body in kept), kept
            finally:
                browser.close()
    finally:
        stop()
