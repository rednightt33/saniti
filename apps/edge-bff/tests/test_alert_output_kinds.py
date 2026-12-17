"""EXEC-TERMINAL-ALERTS A2 (decision 2A): every output of the Terminal's indicator and Flow registries has an alert kind in
shared/alert-output-kinds.json, so the alert menu is built from it and a new indicator cannot ship without its kind."""
import json
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
KINDS = json.loads((ROOT / 'shared/alert-output-kinds.json').read_text())
IND = json.loads((ROOT / 'terminal/src/data/indRegistry.json').read_text())
FLOW = json.loads((ROOT / 'terminal/src/data/flowRegistry.json').read_text())['indicators']
FIX = ('add the output to apps/edge-bff/shared/alert-output-kinds.json with one of value, event, state, category, none '
       '(its "about" says which)')


def test_every_indicator_output_has_a_known_kind_and_no_key_is_stale():
    allowed = set(KINDS['kinds'])
    for i in IND:
        got = KINDS['indicators'].get(i['id'], {})
        outs = [o['k'] for o in i['outs']]
        missing = [k for k in outs if k not in got]
        assert not missing, f"{i['id']} outputs without an alert kind: {missing}; {FIX}"
        assert set(got) <= set(outs), f"{i['id']}: kinds for outputs it does not have: {sorted(set(got) - set(outs))}"
        assert set(got.values()) <= allowed, f"{i['id']}: unknown kind in {got}"
        # a marker is an event, unless the whole indicator is none (one the alert worker does not compute, ERRORS T-06:
        # apps/alert-worker/tests/dialog-contract.test.ts holds the worker to every output offered)
        whole_none = set(got.values()) == {'none'}
        for o in i['outs']:
            if o.get('r') == 'marker' and not whole_none:
                assert got[o['k']] == 'event', f"{i['id']}.{o['k']} is drawn as a marker (1 on the bar it happens): its kind is event"
    assert set(KINDS['indicators']) <= {i['id'] for i in IND}, 'kinds for an indicator the registry does not have'


def test_every_flow_output_has_a_known_kind_and_no_key_is_stale():
    allowed = set(KINDS['kinds'])
    for f in FLOW:
        got = KINDS['flows'].get(f['id'], {})
        missing = [k for k in f['outputs'] if k not in got]
        assert not missing, f"{f['id']} outputs without an alert kind: {missing}; {FIX}"
        assert set(got) <= set(f['outputs']), f"{f['id']}: kinds for outputs it does not have"
        assert set(got.values()) <= allowed
    assert set(KINDS['flows']) <= {f['id'] for f in FLOW}


def test_every_registry_unit_is_classed_for_the_percent_operators():
    # decision 6A: Moving Up % / Down % only on a series that never goes below zero, read from the unit
    units = KINDS['units']
    for i in IND:
        assert units['indicators'].get(i['unit']) in ('positive', 'signed'), \
            f"{i['id']}: unit {i['unit']!r} is not classed; add it to units.indicators of shared/alert-output-kinds.json as positive or signed"
    for f in FLOW:
        assert units['flows'].get(str(f.get('unit'))) in ('positive', 'signed'), \
            f"{f['id']}: unit {f.get('unit')!r} is not classed; add it to units.flows of shared/alert-output-kinds.json as positive or signed"
    assert units['indicators']['price'] == 'positive' and units['indicators']['oscillator'] == 'signed'
