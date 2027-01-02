"""The user, 2026-11-20 (EXEC option A): development happens on the beta and reaches the live site only on request, and
moving `live` takes whole commits of the beta, so what is not ready must be switched off on the live site by itself.
Every tab (the first part of a capability key, a page of the shell) has a live switch in catalog/releases.json `tabs`,
and a catalog item its stage in `items` (tests/test_releases.py); an unlisted tab or item is 'lab', on the beta only.

This test fails when a capability tab or a page of the shell has no entry (it must be listed, as "released" with the
user's go or as "lab", or be one of principal.BETA_ONLY_TABS), and shows what the lab stage does: a lab tab is held by no
one on the live site, the admin's '*' included, is named in no public answer or shell file, and stays on the beta, where
the server hands its rail entry to the principals holding it (EXEC-CHART-PATTERNS CP53 B, the user 2026-12-17: "membangun
dukungan tab lab dulu"; app/lab_tabs.py, tests/test_lab_tabs.py). LIVE_PROMOTION.md says how a tab or an item is
released."""
import dataclasses
import json
import re
from pathlib import Path

import psycopg
from fastapi.testclient import TestClient

from app import lab_tabs, releases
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
    # the shell's own pages and the lab tabs it draws from the session answer (catalog/lab_tabs.json)
    pages = shell_pages() | set(lab_tabs.ids())
    assert tabs and pages >= {'terminal', 'backtest', 'screener'}, (tabs, pages)
    switched = set(releases.CURRENT.tabs()) | BETA_ONLY_TABS
    missing = sorted((tabs | pages) - switched)
    assert not missing, (f'no live switch for {missing}: list each in catalog/releases.json "tabs" as "released" with '
                         'the user\'s go, or as "lab" (the beta only) with its entry in catalog/lab_tabs.json '
                         '(LIVE_PROMOTION.md section 3)')


# The lab-tab hold is closed (EXEC-CHART-PATTERNS CP53 B, the user 2026-12-17: "membangun dukungan tab lab dulu"; it was
# LAB_TAB_HELD_UNTIL, kept since 3f's checker, 2026-11-21, SERVE-3 and TR-13; FUTURE_PLAN.md "Before the first lab item or
# tab"). What let a lab tab reach visitors: its rail entry, route, frame wrapper and words sat in the public shell
# (static/edge-app.js, static/edge-labels.js), which every visitor downloads, so the admin's '*' showed it on the live
# site with a 404 frame. 2026-11-22 (the user's go for the lab gaps) took it out of auth/config. Now the server hands a lab
# tab's entry (id, label, path, its own <tab>-app, its icon) only to the principals holding it (the session answer's
# lab_tabs: the admin on the beta; app/lab_tabs.py, catalog/lab_tabs.json), the shell draws and routes what it is handed,
# and the tab's address answers 404 to everyone else. So a tab may be lab when the shell keeps it from visitors: it is
# declared in catalog/lab_tabs.json and named in no public shell file (test_no_lab_tab_is_named_in_the_public_shell;
# tests/test_lab_tabs.py for the mechanism).


def test_a_tab_is_lab_only_when_the_shell_keeps_it_from_visitors():
    undeclared = sorted(releases.lab_tabs() - set(lab_tabs.ids()))
    assert not undeclared, (f'{undeclared} at the lab stage without an entry in catalog/lab_tabs.json: the shell draws a '
                            'lab tab only from the entry the server hands its holders (CP53 B; LIVE_PROMOTION.md section 3)')
    assert not lab_tabs_named_in_the_shell(releases.CURRENT), 'test_no_lab_tab_is_named_in_the_public_shell'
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
    # 'screener2' (EXEC-LIVE-PARITY stage 2, the user 2026-12-27: "yang ada di live nanti hanya new screener, old screener
    # tidak ada"; the current one is a beta-only page, principal.BETA_ONLY_PAGES)
    # 'pattern_scan' (EXEC-LIVE-PARITY stage 3, the user 2026-12-27: "tidak ada yang disembunyikan semuanya 1:1", "Mulai tahap 3")
    # 'plans' (EXEC-VISITOR-LIVE, the user 2027-01-02: "pakai yang ini", "ini langsung di pasang ke live"): where a Free account's "See plans" leads; no capability of its own
    assert released == {'plans', 'terminal', 'backtest', 'screener', 'screener2', 'pattern_scan', 'watchlist', 'radar', 'overview', 'support', 'sector',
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


def lab_tabs_named_in_the_shell(current, declared=None):
    """(name, file) for every lab tab of `current` whose id, or whose name in its declaration (catalog/lab_tabs.json,
    `declared`: CP53 B, the words the server hands with its entry), a public shell file names."""
    declared = lab_tabs.CURRENT if declared is None else declared
    labels = {t['id']: t['label'] for t in declared.tabs}
    texts = {f: (ROOT_BFF / f).read_text(encoding='utf-8') for f in PUBLIC_SHELL}
    named = [(t, f) for t in current.lab_tabs() for f, text in texts.items()
             if re.search(rf'(?<![A-Za-z0-9_-]){re.escape(t)}(?![A-Za-z0-9_-])', text)]
    named += [(labels[t], f) for t in current.lab_tabs() if t in labels for f, text in texts.items()
              if re.search(rf'(?<![A-Za-z0-9]){re.escape(labels[t])}(?![A-Za-z0-9])', text, re.I)]
    return sorted(named)


def test_no_lab_tab_is_named_in_the_public_shell():
    """3f checker SERVE-3, TR-13 (the lab gap): the shell's files are public (every visitor downloads them), so a lab tab
    is never named there: not its rail entry, route, words or page, its id nor its name (CP53 B: the server hands them to
    its holders, catalog/lab_tabs.json). Its page is its own <tab>-app, which 3f serves to the admin on the beta only."""
    data = {'schema_version': 1, 'items': [], 'tabs': [{'id': 'terminal', 'stage': 'lab'}, {'id': 'newpage', 'stage': 'lab'}]}
    words = lab_tabs.LabTabs({'schema_version': 1, 'tabs': [{'id': 'newpage', 'label': 'Sector Analysis', 'icon': ['M3 3h18']}]})
    found = lab_tabs_named_in_the_shell(releases.Releases(data, 'test'), words)
    assert ('terminal', 'static/edge-app.js') in found and ('Sector Analysis', 'static/edge-labels.js') in found   # self-test
    # the derived list holds every file index.html loads and the shell's later modules (edge-boot.js was missing)
    assert {'static/edge-boot.js', 'static/edge-app.js', 'static/edge-labels.js', 'static/edge-client.js',
            'static/edge-view.js', 'static/edge-session.js', 'static/index.html'} <= set(PUBLIC_SHELL), PUBLIC_SHELL
    named = lab_tabs_named_in_the_shell(releases.CURRENT)
    assert not named, (f'lab tabs named in the public shell: {named}. Keep a lab tab\'s entry, route and words out of '
                       'the shell (its page is its own <tab>-app) until it is released')
