"""An indicator of the Terminal reaches the Screener, the AI (the AI Screener and the chat beside a chart) and the connector for Claude by one door, its entry in apps/screener-table/catalog.json. Nothing said so
when Exhaustion, Breakout Quality and Absorption came to the Terminal in December 2026: they stood on the chart, and the AI, asked for them, knew nothing (ERRORS M1854; EXEC UD1105, the user 2026-12-31: "We need to
ensure bahwa 2 indikator ini juga reflected di screener baru, AI dan juga MCP").

So every indicator the Terminal lists for a share has an entry there, or a line in its `left_out` that says why not. INDICATOR_BETA_TO_LIVE.md Part D is how to give it one. The lists are read here, so a new list has to be added
to LISTS: the last test fails for a registry of the Terminal that is in none of them."""
import json
from pathlib import Path

ROOT = Path(__file__).resolve().parents[2]
SRC = ROOT / 'apps/edge-bff/terminal/src'
#: the Terminal's lists of indicators, and whom they are of
LISTS = {'data/indRegistry.json': 'share', 'data/flowRegistry.json': 'share', 'app/lab/shares/registry.json': 'share',
         # a coin has no Screener: what the chat over a coin's chart reads of these is apps/screener-table/src/coin.ts
         'app/lab/deriv/registry.json': 'coin'}
CATALOG = json.loads((ROOT / 'apps/screener-table/catalog.json').read_text())
DOC = 'INDICATOR_BETA_TO_LIVE.md, Part D'


def listed(name):
    x = json.loads((SRC / name).read_text())
    return {r['id']: r['name'] for r in (x if isinstance(x, list) else x['indicators'])}


SHARE = {i: n for name, of in LISTS.items() if of == 'share' for i, n in listed(name).items()}


def test_every_indicator_of_a_share_is_in_the_screener_or_has_its_reason():
    there = {i['id'] for i in CATALOG['indicators']}
    why = {i: reason for i, reason in CATALOG['left_out']}
    undecided = {i: n for i, n in SHARE.items() if i not in there and i not in why}
    assert undecided == {}, f'on the Terminal, and neither in the Screener nor left out with a reason ({DOC}): {undecided}'


def test_a_reason_is_of_an_indicator_that_is_left_out_and_says_something():
    there = {i['id'] for i in CATALOG['indicators']}
    why = dict(CATALOG['left_out'])
    assert [i for i in why if i in there] == [], 'left out and in the catalog'
    assert [i for i, r in why.items() if len(r) < 25] == [], 'a reason says why'
    assert [i for i in why if i[:2] in ('FL', 'I6') and i not in SHARE] == [], 'no such indicator on the Terminal any more: take its reason out'


def test_no_list_of_the_terminal_is_forgotten():
    def indicators(p):
        x = json.loads(p.read_text())
        x = x.get('indicators') if isinstance(x, dict) else x
        return isinstance(x, list) and x and all(isinstance(r, dict) and {'id', 'name', 'params'} <= set(r) for r in x)

    found = {str(p.relative_to(SRC)) for p in SRC.rglob('*.json') if indicators(p)}
    assert found == set(LISTS), f'a list of indicators that no test here reads ({DOC}): {sorted(found ^ set(LISTS))}'
