"""UD666 (the user 2026-12-26: "yes pls"; the same rule as the Terminal's served display, UD664, LIVE_PROMOTION.md "A served display"):
an indicator whose original is the admin's on the beta is offered to everyone else by its public face only. The face is
screener/src/core/served.json: the indicator's words and the conditions offered (`tests`), with no setting and no other output.

- `ids(p)`: the indicators a principal has the face of; none for the one who holds the originals (`holds_originals`).
- `face(entry)`: the Screener catalog's entry cut to it (the Screener page and the Backtest's grammar cards read that catalog). It
  copies named fields only, so a field the worker adds later never tells more by itself.
- the workers get the ids in the context (`served`, allow.context_of) and refuse a setting or another output of one of them
  (screener/src/core/served.ts); `refusal` is the same rule for an alert, which edge-bff checks itself (alerts.held_items).
"""
import json
from pathlib import Path

from .catalog import holds_every_item

FILE = Path(__file__).resolve().parent.parent / 'screener' / 'src' / 'core' / 'served.json'
# what a face keeps of the entry as it is: who it is and where it stands
KEPT = ('id', 'key', 'name', 'category', 'short', 'collections', 'cost_class', 'release')
OUTPUT_KEPT = ('key', 'shape', 'unit', 'level_comparable', 'comparable_with', 'price_compare_lag')


def read(path=FILE):
    try:
        faces = json.loads(Path(path).read_text())['indicators']
        for f in faces.values():
            assert f['description'] and f['outputs'] and f['tests'] and isinstance(f['synonyms'], list)
        return faces
    except (OSError, ValueError, KeyError, TypeError, AttributeError, AssertionError) as e:
        raise RuntimeError(f'{path}: the public faces cannot be read ({e.__class__.__name__}); the image copies '
                           'screener/src/core/served.json beside app/ (Dockerfile)') from None


FACES = read()


def holds_originals(p):
    """The one who gets the lab builds: the admin holding every item of every kind, on the beta (main.py page_app; never on the live site)."""
    return p is not None and not getattr(p, 'live', False) and p.can('admin.access') and holds_every_item(p)


def ids(p):
    return [] if holds_originals(p) else sorted(FACES)


def outputs(item):
    """The outputs a condition on the face may read."""
    return sorted({key.split('|')[1] for key in FACES[item]['tests']})


def face(entry):
    """The catalog entry (contract.ts CatalogIndicator) of a served indicator as everyone but the admin gets it."""
    f = FACES[entry['id']]
    outs = []
    for o in entry.get('outputs') or []:
        tests = []
        for t in o.get('tests') or []:
            words = {op: f['tests'][k] for op in t.get('ops') or [] if (k := f'{t.get("form")}|{o.get("key")}|{op}') in f['tests']}
            if words:
                tests.append({'form': t['form'], 'ops': list(words), 'labels': words, **({'defaults': t['defaults']} if 'defaults' in t else {})})
        if tests:
            outs.append({**{k: o[k] for k in OUTPUT_KEPT if k in o}, 'label': f['outputs'][o['key']], 'display_unit': None, 'tests': tests,
                         'disabled_tests': [], 'inputs_by_source': {}, 'history_class': 'window', 'first_valid_bar': None})
    order = [key.split('|')[1] for key in f['tests']]
    outs.sort(key=lambda o: order.index(o['key']))                  # as the face lists them
    overlay = entry.get('overlay') or {}
    test = overlay.get('default_test')
    offered = test and f'{test.get("form")}|{test.get("output")}|{test.get("op")}' in f['tests']
    return {**{k: entry[k] for k in KEPT if k in entry}, 'description': f['description'], 'synonyms': f['synonyms'], 'formula_version': '',
            'params': [], 'outputs': outs, 'history_class': 'window', 'default_offered': True,
            'overlay': {'shape': overlay.get('shape'), 'default_test': test if offered else None}}


def refusal(p, value, field):
    """(field, message) of the first reference of `value` that asks a served indicator for more than its face, or None."""
    held = ids(p)

    def walk(x, at):
        if isinstance(x, list):
            return next((r for k, v in enumerate(x) if (r := walk(v, f'{at}[{k}]'))), None)
        if not isinstance(x, dict):
            return None
        item = x.get('indicator')
        if x.get('kind') == 'indicator' and isinstance(item, str) and item in held:
            if x.get('params'):
                return f'{at}.params', f'{at}.params: this indicator has no settings here. Remove it and add it again from the list.'
            if x.get('output') not in outputs(item):
                return f'{at}.output', f'{at}.output: this indicator is offered by its conditions only. Choose one of the list ({", ".join(outputs(item))}).'
        return next((r for k, v in x.items() if (r := walk(v, f'{at}.{k}'))), None)
    return walk(value, field) if held else None
