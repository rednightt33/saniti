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
        if 'terminal_only' in i:
            continue        # its outputs are none (the test below): the worker cannot read them, marker or not
        for o in i['outs']:
            if o.get('r') == 'marker':
                assert got[o['k']] == 'event', f"{i['id']}.{o['k']} is drawn as a marker (1 on the bar it happens): its kind is event"
    assert set(KINDS['indicators']) <= {i['id'] for i in IND}, 'kinds for an indicator the registry does not have'


def test_a_terminal_only_output_has_no_alert():
    """ERRORS M893 (CI red on main 2ea6301c, M874: I68 without a kind): the alert-worker reads an indicator or a Flow
    output through the Screener's registry (decision 3A), which leaves out what the registries mark Terminal-only (I68 by
    EXEC-CHART-PATTERNS CP55 B: `terminal_only`, its reason; FL49-FL52 and the outputs `terminal_only_outputs` names, FL34's
    STD band and FL55/FL56's zero line, by the user's "A" of 2026-11-08). The dialog offers every output whose kind is not
    none, so such an output is none, or the person meets a refusal at Save ("I68 is not an indicator of the registry").
    apps/alert-worker/tests/dialog-contract.test.ts checks the same against the worker itself (FL31's unpublished insider
    data too)."""
    offered = []
    for i in IND:
        if 'terminal_only' in i:
            offered += [f"{i['id']}.{k}" for k, kind in KINDS['indicators'][i['id']].items() if kind != 'none']
    for f in FLOW:
        only = f['outputs'] if f.get('terminal_only') else f.get('terminal_only_outputs') or []
        offered += [f"{f['id']}.{k}" for k in only if KINDS['flows'][f['id']][k] != 'none']
    assert offered == [], f'Terminal-only outputs with an alert kind (the worker cannot read them): {offered}; set them to none'
    assert any('terminal_only' in i for i in IND) and any(f.get('terminal_only') for f in FLOW), 'the test reads both registries'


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


def test_price_levels_and_one_way_lines_are_the_lag_documents_own():
    """UD548 (the user 2026-12-24: "ideally kondisi awalnya adalah price"): an alert opened from an indicator opens as the
    price against its line when the line is a price level, and a line that holds the bar's own high or low (Donchian's Upper
    and Lower) is crossed one way only. Both are read off backtest/src/core/compare-lag.json, which the Screener's registry
    build measures; the copy here is what the Terminal's build may hold (the backtest's file is not in it).
    EDGE_WRITE_PRICE_LEVELS=1 writes them."""
    import os
    lag = json.loads((ROOT / 'backtest/src/core/compare-lag.json').read_text())
    # a price is compared above the output one bar late: the output is the bar's own high, so the price can only pass it up
    one_way = {i: {o: 'crosses_above' if v['gt'] > v['lt'] else 'crosses_below' for o, v in outs.items()} for i, outs in lag['price_compare_lag'].items()}
    want = {'price_levels': lag['price_levels'], 'one_way': one_way}
    if os.environ.get('EDGE_WRITE_PRICE_LEVELS') == '1':
        import re
        p = ROOT / 'shared/alert-output-kinds.json'
        text = p.read_text()
        for k, v in want.items():
            rows = ',\n'.join(f'  {json.dumps(i)}: {json.dumps(o)}' for i, o in v.items())
            text = re.sub(r'(?ms)^ "' + k + r'": \{.*?^ \}', lambda _m: f' "{k}": {{\n{rows}\n }}', text, count=1)
        p.write_text(text)
        assert {k: json.loads(text)[k] for k in want} == want
        return
    assert {k: KINDS[k] for k in want} == want, 'run EDGE_WRITE_PRICE_LEVELS=1 pytest tests/test_alert_output_kinds.py'
    for i, outs in want['price_levels'].items():
        for o in outs:
            assert KINDS['indicators'][i][o] in ('value', 'none'), f'{i}.{o} is a price level but its alert kind is {KINDS["indicators"][i][o]}'
