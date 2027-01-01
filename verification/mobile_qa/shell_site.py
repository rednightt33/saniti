"""EDGE's own frame (sign-in, menu, account, the research conversation, the admin's page) held open for crawl.mjs, on a throwaway database and invented rows:
    cd apps/edge-bff && PYTHONPATH=tests:. EDGE_TEST_POSTGRES_URL=... python -m pytest -q -s -p conftest -c /dev/null ../../verification/mobile_qa/shell_site.py
Writes its address to QA_SHELL_FILE and stands until that file is gone. A page of the site stands in its frame as a small made-up one; the pages themselves are crawl.mjs's."""
import dataclasses
import os
import subprocess
import time
from pathlib import Path

import test_phone_bar_browser as bar
from app import main
from test_screener import serve
from test_sector import KEY, URL
from test_guest import guests  # noqa: F401
from test_principal import on, workers  # noqa: F401
from test_terminal_access import api  # noqa: F401


def test_hold(settings, store, monkeypatch, tmp_path):
    (tmp_path / 'assets').mkdir()
    (tmp_path / 'index.html').write_text(bar.PROBE)
    (tmp_path / 'assets/probe.js').write_text(bar.SAYS)
    for name in ('SECTOR_APP', 'WATCHLIST_APP'):
        monkeypatch.setattr(main, name, tmp_path)
    monkeypatch.setattr(main, 'OVERVIEW_APP', bar.ROOT / 'overview/dist-fixture')       # a real page with a box of its own, on its made-up data (npm run build:fixture)
    # the new Screener's service on invented rows (test_screener2_browser.py)
    port, key = 50790, 's' * 40
    table = subprocess.Popen(['node', str(bar.ROOT.parents[1] / 'verification/screener/new_screener/serve.mjs'), str(port), key], stdout=subprocess.PIPE, text=True)
    table.stdout.readline()
    local, stop = serve(dataclasses.replace(settings, terminal_url=URL, terminal_proxy_key=KEY, screener_table_url=f'http://127.0.0.1:{port}', screener_table_key=key), store)
    note = Path(os.environ['QA_SHELL_FILE'])
    note.write_text(local.origin)
    try:
        end = time.time() + 3600
        while note.exists() and time.time() < end:
            time.sleep(1)
    finally:
        stop()
        table.kill()
