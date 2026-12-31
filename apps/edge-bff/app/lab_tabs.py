"""EXEC-CHART-PATTERNS CP53 B (the user 2026-12-17: "membangun dukungan tab lab dulu"; FUTURE_PLAN.md "Before the first
lab item or tab", the shell row, checker SERVE-3 and TR-13): a tab at the lab stage is named in no public file of the
shell. Every visitor downloads static/edge-app.js and static/edge-labels.js, so a lab tab's rail entry, route, frame and
words cannot live there; the server hands them, as data, to the principals that hold the tab, and the shell draws and
routes what it is handed (static/edge-app.js labTabs).

- catalog/lab_tabs.json (hand-kept, beside releases.json; the image copies catalog/ whole and no route serves the
  folder): one declaration per lab tab, {"id", "label", "icon"} and, if wanted, "group" (its group in the phone's menu). `label` is the tab's name in the rail, the frame's title
  and the browser tab's (EdgeLabels.pages.tab); `icon` the path data of its rail icon (the rail's 24 x 24 outline, as the
  shell's own `nav<Key>` icons). The file is read once, when this module is imported, so a malformed file stops edge-bff
  at start with a message naming the problem.
- What is derived, never declared: the tab's address `/<id>` and its own page app `/<id>-app/` (main.py page_app: every
  new tab is its own `<tab>-app`, LIVE_PROMOTION.md section 3), and its stage (catalog/releases.json `tabs`).
- `held(p, holds)`: the entries of the declared tabs at the lab stage that `holds(p, tab)` says `p` is served
  (principal.Auth.holds_lab_tab: the admin on the beta past the second factor holding the tab's own <tab>.view, the rule
  page_app serves the tab's page by), as the session answer's `lab_tabs` (main.py session_answer); [] for everyone
  else, and for everyone on the live site, the admin's '*' included.
- `ids()`: the declared tabs, whose address main.py answers with the shell's page only to those principals (404
  otherwise).

tests/test_lab_tabs.py holds the two files together: a declared tab is listed at the lab stage in releases.json, a lab
tab with a page of its own is declared and has its page app, and the public shell names no declared tab (its id or its
label). At the release the entry moves into the public shell (edge-app.js, edge-labels.js) and leaves this file, in the
same commit as the stage change (LIVE_PROMOTION.md section 3)."""
import json
import re
from pathlib import Path

from . import releases

PATH = Path(__file__).resolve().parent.parent / 'catalog' / 'lab_tabs.json'
SCHEMA_VERSION = 1
# the name a person reads in the rail: letters, digits, spaces and a few marks, no markup
LABEL = re.compile(r"[A-Za-z0-9][A-Za-z0-9 &'.()/+-]{0,39}")
# SVG path data of one <path d="..."> of the rail's icon (the shell draws each as a path of its 24 x 24 outline)
ICON_PATH = re.compile(r'[MmLlHhVvCcSsQqTtAaZz0-9 .,-]{1,400}')
ICON_PATHS = 12
# the group of the phone's menu it stands in (static/edge-app.js PAGE_GROUPS); one the shell does not know, or none, puts it last
GROUP = re.compile(r'[a-z]{1,20}')


class LabTabFileError(ValueError):
    """The lab tab file cannot be used; the message names the file, the tab and how to fix it."""


class LabTabs:
    """The parsed declarations, in file order (the order the shell adds them to the end of the rail)."""

    def __init__(self, data, source='lab_tabs.json'):
        def fail(why):
            raise LabTabFileError(f'{source}: {why}')
        if not isinstance(data, dict):
            fail('the file must be a JSON object {"schema_version": 1, "note": "...", "tabs": [...]}')
        if data.get('schema_version') != SCHEMA_VERSION:
            fail(f'schema_version must be {SCHEMA_VERSION}, found {data.get("schema_version")!r}')
        extra = set(data) - {'schema_version', 'note', 'tabs'}
        if extra:
            fail(f'unknown top-level keys {sorted(extra)}; only schema_version, note and tabs are allowed')
        tabs = data.get('tabs')
        if not isinstance(tabs, list):
            fail('tabs must be a list of {"id", "label", "icon"}, one per tab at the lab stage')
        self.tabs, seen = [], set()
        for n, tab in enumerate(tabs):
            where = f'tabs[{n}]'
            if not isinstance(tab, dict) or set(tab) - {'group'} != {'id', 'label', 'icon'}:
                fail(f'{where} must be an object with exactly id, label and icon (and group, if wanted), found {tab!r}')
            if 'group' in tab and not (isinstance(tab['group'], str) and GROUP.fullmatch(tab['group'])):
                fail(f'{where} ({tab["id"]}) needs a group of 1-20 small letters, or none, found {tab["group"]!r}')
            if not isinstance(tab['id'], str) or not releases.TAB.fullmatch(tab['id']):
                fail(f'{where} needs a tab name (lowercase letters, digits, _; its address is /<id>), found {tab["id"]!r}')
            if tab['id'] in seen:
                fail(f'{where} repeats the tab {tab["id"]!r}; keep one entry per tab')
            if not isinstance(tab['label'], str) or not LABEL.fullmatch(tab['label']):
                fail(f'{where} ({tab["id"]}) needs a label of 1-40 letters, digits, spaces or & \' . ( ) / + -, found '
                     f'{tab["label"]!r}')
            icon = tab['icon']
            if (not isinstance(icon, list) or not 1 <= len(icon) <= ICON_PATHS
                    or not all(isinstance(d, str) and ICON_PATH.fullmatch(d) for d in icon)):
                fail(f'{where} ({tab["id"]}) needs an icon: a list of 1-{ICON_PATHS} SVG path data strings (the d of '
                     f'each path, the rail\'s 24 x 24 outline), found {icon!r}')
            seen.add(tab['id'])
            self.tabs.append({'id': tab['id'], 'label': tab['label'], 'icon': list(icon), **({'group': tab['group']} if 'group' in tab else {})})

    def ids(self):
        return [t['id'] for t in self.tabs]


def load(path=PATH):
    path = Path(path)
    try:
        data = json.loads(path.read_text(encoding='utf-8'))
    except FileNotFoundError:
        raise LabTabFileError(f'{path}: the lab tab file is missing (the image copies apps/edge-bff/catalog to '
                              '/app/catalog)') from None
    except json.JSONDecodeError as exc:
        raise LabTabFileError(f'{path}: not valid JSON ({exc})') from None
    return LabTabs(data, str(path))


CURRENT = load()


def entry(tab):
    """The answer's entry of one declaration: its words and icon, and the address and page app derived from its id."""
    return {'id': tab['id'], 'label': tab['label'], 'path': f'/{tab["id"]}', 'app': f'/{tab["id"]}-app/',
            'icon': list(tab['icon']), **({'group': tab['group']} if 'group' in tab else {})}


def ids():
    """The declared tabs (file order)."""
    return CURRENT.ids()


def held(p, holds):
    """The entries of the declared tabs at the lab stage that `holds(p, tab)` says the principal is served (file order);
    a declared tab at another stage is never handed out (it belongs in the public shell then)."""
    return [entry(t) for t in CURRENT.tabs
            if releases.tab_stage(t['id']) == releases.LAB and holds(p, t['id'])]
