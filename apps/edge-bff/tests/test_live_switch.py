"""The user, 2026-11-20 (EXEC option A): development happens on the beta and reaches the live site only on request, and
moving `live` takes whole commits of the beta, so what is not ready must be switched off on the live site by itself.
Every tab (the first part of a capability key, a page of the shell) has a live switch in catalog/releases.json `tabs`,
and a catalog item its stage in `items` (tests/test_releases.py); an unlisted tab or item is 'lab', on the beta only.

This test fails when a capability tab or a page of the shell has no entry (it must be listed, as "released" with the
user's go, or be one of principal.BETA_ONLY_TABS: no tab may be "lab" yet, test_no_tab_is_at_the_lab_stage_yet and
LAB_TAB_HELD_UNTIL below), and shows what the lab stage will do once it may be used: a lab tab is held by no one on the
live site, the admin's '*' included, is hidden from the live rail (auth/config hidden_tabs), and stays on the beta.
LIVE_PROMOTION.md says how a tab or an item is released."""
import dataclasses
import json
import re
from pathlib import Path

import psycopg
from fastapi.testclient import TestClient

from app import releases
from app.main import create_app
from app.principal import BETA_ONLY_PAGES, BETA_ONLY_TABS, Principal, beta_only
from conftest import FakeOrc
from test_beta_live_site import live_of

SHELL = Path(__file__).resolve().parents[1] / 'static' / 'edge-app.js'


def shell_pages():
    """The pages of the shell a signed-in principal opens (the route table's auth:true entries)."""
    return {m.group(1) for m in re.finditer(r'\{path:"/([a-z0-9_-]+)", names:\[[^\]]*\], auth:true', SHELL.read_text())}


def test_every_capability_tab_and_page_of_the_shell_has_a_live_switch(database):
    with psycopg.connect(database) as c:
        tabs = {r[0] for r in c.execute("SELECT DISTINCT split_part(capability_key, '.', 1) FROM edge_bff.capabilities "
                                        "WHERE capability_key <> '*'")}
    pages = shell_pages()
    assert tabs and pages >= {'terminal', 'backtest', 'screener'}, (tabs, pages)
    switched = set(releases.CURRENT.tabs()) | BETA_ONLY_TABS
    missing = sorted((tabs | pages) - switched)
    assert not missing, (f'no live switch for {missing}: list each in catalog/releases.json "tabs" as "released" with '
                         'the user\'s go (LIVE_PROMOTION.md); no tab may be "lab" (the beta only) until LAB_TAB_HELD_UNTIL '
                         'is closed (test_no_tab_is_at_the_lab_stage_yet)')


# What still lets a lab tab reach visitors, after 3f (its ultracode checker, 2026-11-21, SERVE-3 and TR-13;
# FUTURE_PLAN.md "Before the first lab item or tab"): 3f serves a lab tab's own page app (<tab>-app) to the admin on the
# beta only, but its rail entry, route, frame wrapper and words are in the public shell (static/edge-app.js,
# static/edge-labels.js), the live site's public auth/config names it in hidden_tabs, and a tab that is a page of the
# shell itself ships its whole code there. A lab tab waits until the shell keeps it from visitors too.
# 2026-11-22 (the user's go for the lab gaps): auth/config names no lab tab, and a lab tab's id is held out of the public
# shell's files (test_no_lab_tab_is_named_in_the_public_shell). Still open, so the hold stays: the shell has no way to
# show a tab it does not name, so a lab tab needs the server to hand its rail entry (label, path, its own <tab>-app) to
# the principals that hold it, and the shell to draw and route such an entry.
LAB_TAB_HELD_UNTIL = ("the shell draws and routes a tab entry the server hands to the principals holding it (label, path, "
                      "its own <tab>-app), so a lab tab needs no rail entry, route or words in the public shell")


def test_no_tab_is_at_the_lab_stage_yet():
    assert releases.lab_tabs() == frozenset(), (f'{sorted(releases.lab_tabs())} at the lab stage: a lab tab waits until '
                                                f'{LAB_TAB_HELD_UNTIL} (FUTURE_PLAN.md)')
    released = {t for t, st in releases.CURRENT.tabs().items() if st == 'released'}
    # 'support' (Phase 4, the contact-support panel's capability support.send; a dialog of the rail, not a page): the
    # user, 2026-11-22: "saya minta dibuatkan panel sebelah kiri di live iconnya kotak surat", "go"; 'sector'
    # (EXEC-SECTOR-ANALYSIS decision F, the user 2026-11-26: "f released saja dulu di main")
    # 'corp_actions' (EXEC-CORP-ACTION UD90 "A", the user 2026-11-30: released on main like Sector Analysis, the live site
    # on request; UD97 "B" until 2026-12-05, then the paid plan holds corp_actions.view, 20261205_050)
    # 'broker_pnl' (EXEC-BROKER-PNL UD123, the user 2026-12-05: "setuju UD126, go P0 sampai P6": released on main as
    # Corporate Actions was, no plan holding broker_pnl.view until the user releases it; its Custom periods of the main
    # page are the beta-only family broker_pnl_lab, principal.BETA_ONLY_TABS)
    # 'leaderboard' (EXEC-LEADERBOARD, the user 2026-12-07: "Untuk leaderboard cukup di beta dulu for now": released on
    # main as Broker P&L was, no plan holding leaderboard.view, and a beta-only page, principal.BETA_ONLY_PAGES, so the
    # live site never offers it whatever commit `live` runs)
    # 'alerts' (EXEC-TERMINAL-ALERTS UD328, the user 2026-12-17: "328 A": built on the branch, enters `main` released with
    # the user's go for that deploy (M2); the visitors' and the default plan hold its card, alerts.teaser, 20261217_013)
    assert released == {'terminal', 'backtest', 'screener', 'watchlist', 'radar', 'overview', 'support', 'sector',
                        'corp_actions', 'broker_pnl', 'leaderboard', 'alerts'}, (
        f'the released tabs are {sorted(released)}: a new tab enters "released" only with the user\'s go and with this '
        'list (LIVE_PROMOTION.md section 3; 3f round 2, TRC2-8)')


ROOT_BFF = Path(__file__).resolve().parents[1]


def lab(monkeypatch, tab='newpage'):
    data = {'schema_version': 1, 'items': [], 'tabs': [{'id': 'terminal', 'stage': 'released'},
                                                        {'id': tab, 'stage': 'lab'}]}
    monkeypatch.setattr(releases, 'CURRENT', releases.Releases(data, 'test'))


def test_a_lab_tab_is_held_by_no_one_on_the_live_site_and_by_the_admin_on_the_beta(monkeypatch):
    lab(monkeypatch)
    assert beta_only('newpage.view') and beta_only('newpage.indicator:I01')
    assert not beta_only('terminal.view')
    assert beta_only('unlisted.view')                       # a tab the file does not list is lab too
    assert not beta_only('*')                               # '*' is not a tab
    admin = Principal(user_id=1, owner_key='o', username='a', role='admin', plan_key='admin', status='active',
                      expires_at=None, mfa_ok=True, capabilities=frozenset({'*'}))
    assert admin.can('newpage.view')                        # the beta (the switch off): the admin sees it
    assert not dataclasses.replace(admin, live=True).can('newpage.view')    # the live site: no one, '*' included
    assert dataclasses.replace(admin, live=True).can('terminal.view')


def test_the_live_rail_hides_a_lab_tab_and_the_beta_does_not(settings, store, monkeypatch):
    lab(monkeypatch)
    live = dataclasses.replace(live_of(settings), environment='local')
    with TestClient(create_app(live, store, FakeOrc())) as c:
        # changed with 3f SERVE-3 (2026-11-22, a stated reason): the public answer names no lab tab; the lab tab has no
        # entry in the public shell (test_no_lab_tab_is_named_in_the_public_shell) and no one holds it on the live site
        answer = c.get('/api/v1/auth/config').json()
        # EXEC-LEADERBOARD: the shell's beta-only pages (the Leaderboard joined the Monitor and the admin page)
        assert answer['hidden_tabs'] == sorted(BETA_ONLY_PAGES) and 'newpage' not in json.dumps(answer)
    with TestClient(create_app(dataclasses.replace(settings, multiuser=True, code_secret='c' * 40, mfa_key='m' * 40),
                               store, FakeOrc())) as c:
        assert c.get('/api/v1/auth/config').json()['hidden_tabs'] == []


def test_the_release_file_refuses_a_malformed_tab():
    import pytest
    for tabs, why in (([{'id': 'Bad Tab', 'stage': 'lab'}], 'tab name'), ([{'id': 'x', 'stage': 'beta'}], 'unknown stage'),
                      ([{'id': 'x', 'stage': 'lab'}, {'id': 'x', 'stage': 'released'}], 'repeats'),
                      ('terminal', 'must be a list')):
        with pytest.raises(releases.ReleaseFileError, match=why):
            releases.Releases({'schema_version': 1, 'items': [], 'tabs': tabs}, 'test')


def public_shell():
    """The shell's public files, derived (test-out wf_c72ae04c-a73: a list kept by hand had left out edge-boot.js):
    static/index.html, every script or stylesheet it names, and every module of the shell's own (static/edge-*.js, the
    ones loaded later included)."""
    static = ROOT_BFF / 'static'
    html = (static / 'index.html').read_text(encoding='utf-8')
    named = {f'static/{ref}' for ref in re.findall(r'(?:src|href)="/([^"?#]+)', html)
             if ref.endswith(('.js', '.css', '.html')) and (static / ref).is_file()}
    own = {f'static/{p.name}' for p in static.glob('edge-*.js')}
    return tuple(sorted({'static/index.html'} | named | own))


PUBLIC_SHELL = public_shell()


def lab_tabs_named_in_the_shell(current):
    texts = {f: (ROOT_BFF / f).read_text(encoding='utf-8') for f in PUBLIC_SHELL}
    return sorted((t, f) for t in current.lab_tabs() for f, text in texts.items()
                  if re.search(rf'(?<![A-Za-z0-9_-]){re.escape(t)}(?![A-Za-z0-9_-])', text))


def test_no_lab_tab_is_named_in_the_public_shell():
    """3f checker SERVE-3, TR-13 (the lab gap): the shell's files are public (every visitor downloads them), so a lab tab
    is never named there: not its rail entry, route, words or page. Its page is its own <tab>-app, which 3f serves to
    the admin on the beta only."""
    import json as _json
    data = {'schema_version': 1, 'items': [], 'tabs': [{'id': 'terminal', 'stage': 'lab'}, {'id': 'newpage', 'stage': 'lab'}]}
    assert ('terminal', 'static/edge-app.js') in lab_tabs_named_in_the_shell(releases.Releases(data, 'test'))   # self-test
    # the derived list holds every file index.html loads and the shell's later modules (edge-boot.js was missing)
    assert {'static/edge-boot.js', 'static/edge-app.js', 'static/edge-labels.js', 'static/edge-client.js',
            'static/edge-view.js', 'static/edge-session.js', 'static/index.html'} <= set(PUBLIC_SHELL), PUBLIC_SHELL
    named = lab_tabs_named_in_the_shell(releases.CURRENT)
    assert not named, (f'lab tabs named in the public shell: {named}. Keep a lab tab\'s entry, route and words out of '
                       'the shell (its page is its own <tab>-app) until it is released')
