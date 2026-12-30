"""EXEC-MU-ACCOUNTS Phase 0, ERRORS M473: every browser storage key of the shell and the six pages is classed in the
storage registry of apps/edge-bff/shared/edge-session.ts (`browser` or `user`), so sign-out and a change of user clear
every key of an account. The test reads the code, not a browser:

- each localStorage / sessionStorage call, each `store.get|set|remove|del` of the pages' storage wrappers and each
  IndexedDB open names its key as a literal, a template or "literal" + value (a prefix), or a constant of the code;
- every string literal of the pages in the `ml.` and `scr.` namespaces (the keys kept in lists, such as LAYOUT_KEYS);
- a call whose key is a value the code builds elsewhere is listed in DYNAMIC with the keys it reaches.

A key found that no registry entry covers fails the test, and so does a registry entry the code no longer uses. The
shell's copy static/edge-session.js must be the build of that source (shared/build-shell.mjs).
"""
import hashlib
import re
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
SHARED = ROOT / 'shared' / 'edge-session.ts'
# every page folder the app serves (main.py's <NAME>_APP; the Phase 4 checker's page-tests-records-1: a hand list left
# the admin page out), so the next page is scanned without an edit here
from app import main as _main
APPS = tuple(sorted(name.removesuffix('_APP').lower() for name in vars(_main)
                    if name.endswith('_APP') and not name.endswith('_LAB_APP')))
SHELL = ('static/index.html', 'static/edge-app.js', 'static/edge-boot.js', 'static/edge-client.js', 'static/edge-view.js',
         'static/edge-labels.js', 'static/edge-docx.js')

ENTRY = re.compile(r"\{ key:'((?:[^'\\]|\\.)*)', match:'(exact|prefix)', area:'(local|session|idb)', kind:'(browser|user)',")

# calls whose key is a value made elsewhere: (file, argument text) -> the keys it reaches, each also found by the scan
DYNAMIC = {
    ('static/edge-app.js', 'key'): ['edge-pins-height', 'edge-pins-open', 'edge-flow-open', 'edge-side-attach:', 'edge-sources-open:'],
    # EXEC-STRATEGY-ENGINE S2: the panels' sizes, under the key of the page that lays them out (makeSplit's last argument)
    ('pattern_scan/src/split.ts', 'key'): ['edge.pattern_split', 'edge.pattern_split.sm'],
    ('terminal/src/ui/reorder.ts', 'key'): ['ml.stats.order', 'ml.broker.order'],
    ('screener2/src/page.ts', 'k'): ['scrn.saved', 'scrn.cols', 'scrn.order', 'scrn.panes'],   # its one reader and writer, `store`
    # EXEC-SCREENER-SIMPLE UD929: the AI Screener's own settings (`store`), and what it hands to the Screener and Pattern Scan (`hand`)
    ('ai_screener/src/page.ts', 'k'): ['aiscrn.model', 'aiscrn.big', 'aiscrn.hist', 'scrn.open', 'pscan.open'],
    ('strategy_monitor/src/board/store.ts', 'key'): ['edge.board', 'edge.board_layouts', 'edge.board_open'],   # EXEC-INDICATOR-BOARD: its one reader and writer
    ('strategy_monitor/src/ai.ts', 'k'): ['aitr.sort', 'aitr.folded', 'aitr.result'],   # EXEC-AI-TRADER: its one reader, `stored`
    ('terminal/src/app/layouts.ts', 'k'): ['ml.ind.v1', 'ml.tf', 'ml.legend.hidden'],
    ('terminal/src/app/indMenu.ts', 'k'): ['ml.ind.box', 'ml.ind.navw'],
    # EXEC-SYNC-15DES SY6: the settings of charts 2-4 go when the principal does not hold the grid (every key under mc.)
    ('terminal/src/app/grid/coordinator.ts', 'cellKey'): ['mc.'],
    # UD424 B (EXEC-REFINE-17DEC RF19 follow-up): a workspace tab's charts 2-4 started from the shared mc.<k>. (seedCell) and
    # a tab's spaces dropped with its ml.grid entry (dropTabSpaces), every key under mc.
    ('terminal/src/app/grid/cell.ts', 'cellKey'): ['mc.'],
    # UD439 B: a duplicated workspace tab's first page writes its source's ml.grid entry as its own (handOver's gridKey)
    ('terminal/src/app/grid/cell.ts', 'gridKey'): ['ml.grid'],
    # EXEC-REFINE-23DEC D11: the Terminal tabs' own chart settings, read for the account's copy of the tabs and written back
    # from it (shared/workspace-account.ts settingsOf, settingsBack)
    ('shared/workspace-tabs.ts', 'settingKey'): ['ml.grid', 'mc.'],
    # EXEC-REFINE-23DEC A7-F1: the shell asks which chart of a tab shows the alert's ticker (shared/workspace-tabs.ts tabTicker)
    ('static/edge-app.js', 'settingKey'): ['ml.grid', 'mc.'],
    # EXEC-REFINE-23DEC A7-F6: a tab's charts 2-4 started from their own part of the open layout, every key under mc.
    ('terminal/src/app/grid/cell.ts', 'own + key'): ['mc.'],
    ('terminal/src/app/drawings.ts', 'key'): ['ml.draw.shape', 'ml.draw.measure'],
    ('terminal/src/app/drawings.ts', 'g.key'): ['ml.draw.shape', 'ml.draw.measure'],
    ('terminal/src/app/drawings.ts', 'repo.key(symbol'): ['ml.drawings.'],
    ('terminal/src/app/drawings.ts', '`${repo.key(symbol'): ['ml.drawings.'],
    ('terminal/src/data/drawingsApi.ts', 'local'): ['ml.drawings.'],
    ('terminal/src/data/rack.ts', 'sha'): [],          # the IndexedDB object store of 'terminal-files', not a storage key
    ('shared/reference-file.ts', 'sha'): [],           # the same store, written by the pages and the shell (WORKSPACE-TABS)
    ('terminal/src/data/drawingsApi.ts', "s === 'chart' ?"): ['ml.drawings.'],
    # the legacy keys the shell removes on load
    ('static/edge-client.js', 'k'): ['edge-auth-monitor-conversations', 'edge-session', 'edge-active-run', 'edge-research-context'],
    # the pages' storage wrappers: their keys are their callers', which the scan reads (store.get/set/remove/del)
    ('terminal/src/app/context.ts', 'k'): [],
    # EXEC-TERMINAL-MULTICHART: the Terminal's wrapper puts a chart frame's keys under its prefix (mc.<k>.ml.*, in a
    # workspace tab mc.<tab>.<k>.ml.*, UD424 B); the grid reads a chart frame's stored timeframe and settings there
    ('terminal/src/app/context.ts', 'at(k'): ['mc.'],
    ('terminal/src/app/grid/coordinator.ts', 'space(k'): ['mc.'],
    ('screener/src/storage.ts', 'k'): [],
}

CALL = re.compile(r"\b(localStorage|sessionStorage)\.(?:getItem|setItem|removeItem)\(\s*([^,)]+)"
                  r"|\b(?:store|storage)\.(?:get|set|remove|del)(?:<[^>()]*>)?\(\s*([^,)]+)"
                  r"|\b(?:indexedDB|factory)\.(?:open|deleteDatabase)\(\s*([^,)]+)")
NAMESPACE = re.compile(r"""['"`]((?:ml|scr)\.[A-Za-z][A-Za-z0-9._:-]*)""")


def registry():
    entries = ENTRY.findall(SHARED.read_text())
    assert entries, 'no registry entries read from shared/edge-session.ts'
    return entries


def sources():
    # every shared module, not only the registry: a page's storage call can live in shared/ (shared/issuer-logos.ts, the
    # logo list the Watchlist and the Radar read, EXEC-RADAR-VIEW 2026-11-28), in any folder under it and of any script
    # kind (check 3 EW3-6)
    code = ('.ts', '.mjs', '.js')
    files = [ROOT / p for p in SHELL] + sorted(f for f in (ROOT / 'shared').rglob('*') if f.suffix in code)
    for app in APPS:
        files += sorted(f for f in (ROOT / app / 'src').rglob('*') if f.suffix in code)
    return {str(f.relative_to(ROOT)): f.read_text() for f in files}


def area_of(store, file):
    if store == 'sessionStorage':
        return 'session'
    return 'local'


def constant(name, text, everything):
    """the value of a constant: `NAME = 'x'` (or a template, a prefix), or `OBJ = {..., prop:'x'}` for OBJ.prop"""
    if '.' in name:
        obj, prop = name.split('.', 1)
        pat = re.compile(r'\b' + re.escape(obj) + r"\s*=\s*\{[^}]*\b" + re.escape(prop) + r"\s*:\s*(['\"`])([^'\"`$]*)")
    else:
        pat = re.compile(r'\b' + re.escape(name) + r"\s*=\s*(['\"`])([^'\"`$]*)(\$\{)?")
    for body in [text] + list(everything.values()):
        m = pat.search(body)
        if m:
            return m.group(2)
    return None


def keys_found():
    files = sources()
    found, unresolved = [], []
    for name, text in files.items():
        for m in CALL.finditer(text):
            store, arg = m.group(1), (m.group(2) or m.group(3) or m.group(4)).strip()
            area = 'idb' if m.group(4) else area_of(store, name)
            lit = re.match(r"""^(['"`])([^'"`$]*)(.)?""", arg)
            if lit and lit.group(2):
                found.append((name, lit.group(2), area))
                continue
            dyn = next((v for (f, a), v in DYNAMIC.items() if f == name and (arg == a or (len(a) > 3 and arg.startswith(a)))), None)
            if dyn is not None:
                found += [(name, k, None) for k in dyn]          # any area: the listed keys name their own
                continue
            ident = re.match(r'^([A-Za-z_][A-Za-z0-9_]*(?:\.[A-Za-z_][A-Za-z0-9_]*)?)$', arg)
            value = constant(ident.group(1), text, files) if ident else None
            if value:
                found.append((name, value, area))
            else:
                unresolved.append(f'{name}: {m.group(0)}')
        if name.endswith('.ts'):
            found += [(name, k, 'local') for k in NAMESPACE.findall(text)]
        if name == 'static/edge-app.js':      # the shell's stored()/keep() helpers of the Monitor page
            found += [(name, k, 'local') for k in re.findall(r'\b(?:stored|keep)\("([^"]+)"', text)]
    return found, unresolved


def covered(key, area, entries):
    for k, match, a, _ in entries:
        if area is not None and a != area:
            continue
        if key == k or (match == 'prefix' and key.startswith(k)) or k.startswith(key):   # a literal naming a key family
            return True
    return False


def test_every_storage_key_is_classified():
    entries = registry()
    found, unresolved = keys_found()
    assert not unresolved, 'storage calls whose key the test cannot read; add them to DYNAMIC:\n' + '\n'.join(unresolved)
    missing = sorted({f'{f}: {k} ({a})' for f, k, a in found if not covered(k, a, entries)})
    assert not missing, ('storage keys not classed in shared/edge-session.ts STORAGE (add each as browser or user, M473):\n'
                         + '\n'.join(missing))


def test_every_registry_entry_is_used():
    files = sources()
    every = '\n'.join(t for n, t in files.items() if n != 'shared/edge-session.ts') + files['shared/edge-session.ts'].split('STORAGE')[0]
    shared_rest = files['shared/edge-session.ts'].split('export function classify')[1]
    stale = [k for k, *_ in registry() if k not in every and k not in shared_rest]
    assert not stale, f'registry entries no code uses (remove them): {stale}'


def test_user_keys_named_by_the_contract_are_user():
    kinds = {(k, a): kind for k, _, a, kind in registry()}
    for key, area in [('edge-side-attach:', 'session'), ('edge-model-choice', 'local'), ('ml.layout.', 'local'),
                      ('ml.symbol', 'local'), ('ml.drawings.', 'local'), ('scr.last', 'local'), ('scr.boot', 'local'),
                      ('edge.watchlist.view', 'local'), ('terminal-files', 'idb')]:
        assert kinds.get((key, area)) == 'user', key
    for key in ('edge-auth-monitor-theme', 'edge-monitor-width', 'ml.stats.', 'scr.panes'):
        assert kinds.get((key, 'local')) == 'browser', key


FLAGS = re.compile(r"\{ key:'((?:[^'\\]|\\.)*)', match:'(exact|prefix)', area:'(local|session|idb)', kind:'(browser|user)', ((?:sync|cache):true, )?(?:cap:'[a-z][a-z0-9_.]*', )?(?:mine:true, |merge:true, )?where:")
# re-check R1-18: a sync entry's capability (cap), the view of the tab whose data it holds
CAP = re.compile(r"\{ key:'((?:[^'\\]|\\.)*)', match:'exact', area:'local', kind:'user', sync:true, (?:cap:'([a-z][a-z0-9_.]*)', )?(?:mine:true, |merge:true, )?where:")
# contract 4b (EXEC-MU-ACCOUNTS Phase 1): the account preferences copied to the server (GET/PUT /api/v1/preferences)
SYNCED = {'edge-model-choice', 'ml.symbol', 'ml.tf', 'ml.fi.metric', 'ml.chart.style', 'ml.chart.mode', 'ml.vol.on',
          'ml.vol.removed', 'ml.ind.v1', 'ml.ind.filters', 'ml.ind.favs', 'ml.legend.hidden', 'ml.events.v1',
          'ml.flow.filters', 'ml.flow.cum', 'ml.assets.v1', 'ml.my', 'scr.last', 'scr.extraCols', 'edge.watchlist.view',
          'ml.session.lines',   # EXEC-TERMINAL-SESSION-TOGGLE (UD49, 2026-11-24): kept with the layout, like ml.chart.style
          'ml.view',            # EXEC-REFINE-23DEC D27 (UD609 A, 2026-12-24): the view each chart was left with
          'edge-workspace-account',   # EXEC-REFINE-23DEC D11 (UD518 A, 2026-12-23): the account's copy of the open tabs
          'scrn.saved', 'scrn.cols',   # EXEC-SCREENER-SIMPLE stage 3 (2026-12-26): the new Screener's saved screens and extra columns
          'edge.board_layouts', # the same table's layouts (the user 2026-12-30: "minta opsi untuk save layout")
          'edge.board',         # EXEC-INDICATOR-BOARD stage 4 (2026-12-29): the tickers and columns of a lab tab's table, with their settings
          'edge.pattern_poles'}   # EXEC-CHART-PATTERNS PS-R2 (CP62 2B, 2026-12-18): kept per account, with "Reset to EDGE target"
                                  # (named 'edge.chart_patterns.poles' until ERRORS M926: a key names no lab item)


def test_every_user_key_is_sync_or_cache():
    """contract 4b: a `user` key with no server copy is either `sync` (a preference or saved item copied to the account)
    or `cache` (the account holds the original elsewhere, or it is transient); a `browser` key is neither. Only an exact
    localStorage key can be synced (the server keeps one value per key)."""
    text = SHARED.read_text()
    rows = FLAGS.findall(text)
    assert len(rows) == len(registry()), 'a registry line is not in the form { key, match, area, kind, sync|cache, where, what }'
    wrong = [k for k, match, area, kind, flag in rows if (kind == 'user') != bool(flag)
             or (flag.startswith('sync') and (match != 'exact' or area != 'local'))]
    assert not wrong, f'user keys need exactly one of sync:true or cache:true, browser keys none: {wrong}'
    synced = {k for k, _, _, _, flag in rows if flag.startswith('sync')}
    assert synced == SYNCED, synced ^ SYNCED


def test_the_scan_sees_an_unclassified_key():
    entries = registry()
    assert not covered('ml.newthing', 'local', entries)
    assert covered('ml.drawings.flow.BBRI', 'local', entries)
    assert covered('edge-side-attach:conv_1', 'session', entries)


def test_shell_copy_is_the_build_of_the_shared_module():
    first = (ROOT / 'static' / 'edge-session.js').read_text().split('\n', 1)[0]
    sha = hashlib.sha256(SHARED.read_bytes()).hexdigest()
    assert f'sha256={sha}' in first, 'static/edge-session.js is not built from shared/edge-session.ts: run node shared/build-shell.mjs'


def test_shell_loads_the_session_module_before_its_client():
    html = (ROOT / 'static' / 'index.html').read_text()
    assert html.index('<script src="/edge-session.js"></script>') < html.index('<script src="/edge-client.js"></script>')
    client = (ROOT / 'static' / 'edge-client.js').read_text()
    assert 'clearUserState({signOut:true})' in client and 'noteLogin(' in client


def test_the_server_reads_each_sync_key_with_the_capability_the_registry_names():
    """Re-check R1-18 (CONTRACT.md 8b D5: reads need <tab>.view): catalog/storage_sync.json, which app/preferences.py
    reads, is the registry's sync keys with their `cap` (shared/build-shell.mjs writes both from shared/edge-session.ts;
    run it after editing the registry). A key of one tab names that tab's view capability; only a key every tab reads
    (its `where` names several tabs) names none."""
    import json
    written = json.loads((ROOT / 'catalog' / 'storage_sync.json').read_text())['keys']
    declared = {k: cap or None for k, cap in CAP.findall(SHARED.read_text())}
    assert written == declared, ('catalog/storage_sync.json is not the registry of shared/edge-session.ts: run '
                                 'node shared/build-shell.mjs')
    assert set(declared) == SYNCED
    shared = {k for k, cap in declared.items() if cap is None}
    # the shell's tabs hold every page's (a tab whose page the account no longer opens is left out as they come back, D11)
    assert shared == {'ml.symbol', 'edge-workspace-account'}, f'sync keys with no tab capability (only a key every tab shares has none): {shared}'
    assert all(cap.endswith('.view') for cap in declared.values() if cap), declared


def test_a_browser_key_family_never_names_a_ticker_or_symbol():
    """Re-check R1-20: a `browser` prefix survives sign-out and a change of user, so its suffix must not carry account
    content. A key built from a ticker or a symbol (a template or a concatenation onto the prefix) names what the
    account looks at, and belongs to a `user` family (shared/edge-session.ts STORAGE)."""
    browser = [k for k, match, _, kind in registry() if match == 'prefix' and kind == 'browser']
    built = re.compile(r"""`(?P<t>[^`]*)`|['"](?P<p>[^'"]+)['"]\s*\+\s*(?P<v>[A-Za-z_][A-Za-z0-9_.()]*)""")
    found = []
    for name, text in sources().items():
        for m in built.finditer(text):
            if m.group('t') is not None:
                key, values = m.group('t'), re.findall(r'\$\{([^}]*)\}', m.group('t'))
            else:
                key, values = m.group('p'), [m.group('v')]
            if values and any(key.startswith(p) for p in browser) and any(re.search(r'ticker|symbol|\bsym\b', v, re.I) for v in values):
                found.append(f'{name}: {key}')
    assert not found, 'browser-class keys that name a ticker or symbol (class the family user):\n' + '\n'.join(found)
