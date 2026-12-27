"""EXEC-MU-ACCOUNTS Phase 3b (CONTRACT.md 8b "3b in detail"): the worker context's allow, limits and digest
(app/allow.py), built from a principal only. The wire of each worker call is checked in test_backtest.py and
test_screener.py; here the expansion itself, against a test release file that holds a lab id."""
import re
import types
from pathlib import Path

import pytest

from app import allow, errors, releases
from app.allow import FAMILIES, KINDS, WORKER_LIMITS, allow_of, context_of, digest, limits_of, named
from app.principal import EVERYTHING, Principal, account_principal, live_view, switch_off_principal

TEST_RELEASES = {'schema_version': 1, 'items': [
    {'kind': 'indicator', 'id': 'I02', 'stage': 'released'}, {'kind': 'indicator', 'id': 'I01', 'stage': 'released'},
    {'kind': 'indicator', 'id': 'I90', 'stage': 'lab'},
    {'kind': 'flow_indicator', 'id': 'FL11', 'stage': 'released'}, {'kind': 'flow_indicator', 'id': 'FL90', 'stage': 'lab'},
    {'kind': 'candle_pattern', 'id': 'CP01', 'stage': 'released'},
    {'kind': 'screener_metric', 'id': 'rsi', 'stage': 'released'}, {'kind': 'screener_metric', 'id': 'lab_m', 'stage': 'lab'},
    {'kind': 'screener_preset', 'id': 'p1', 'stage': 'released'}],
    'tabs': [{'id': t, 'stage': st} for t, st in releases.load().tabs().items()]}     # the repository's tabs
SETTINGS = types.SimpleNamespace(owner='owner-1', admin_owners=('owner-1',), multiuser=False)


@pytest.fixture(autouse=True)
def test_releases(monkeypatch):
    monkeypatch.setattr(releases, 'CURRENT', releases.Releases(TEST_RELEASES))


def principal(grants):
    """A switch-on principal of an account whose plan resolved to these grants ({key: (kind, value)})."""
    return account_principal({'user_id': 7, 'owner_key': 'u_' + 'a' * 32, 'username': 'alice', 'role': 'user',
                              'status': 'active', 'plan_key': 'p', 'versions': {},
                              'grants': {k: {'kind': kind, 'value': v} for k, (kind, v) in grants.items()}})


def items(worker, value, kinds=KINDS):
    return {FAMILIES[worker][k]: ('items', value) for k in kinds}


def test_everything_gives_star_for_every_kind_of_both_workers():
    owner = switch_off_principal(SETTINGS, 'owner-1')                       # the switch-off owner EDGE_ADMIN_OWNERS lists
    assert EVERYTHING in owner.capabilities
    for worker in ('backtest', 'screener'):
        assert allow_of(owner, worker) == {k: '*' for k in KINDS}
    assert context_of(owner, 'backtest') == {'rights': ['flow_point_in_time'], 'allow': {k: '*' for k in KINDS}, 'limits': {}}
    star = principal({'*': ('flag', True)})                                 # a plan that holds '*'
    assert allow_of(star, 'screener') == {k: '*' for k in KINDS}


def test_a_switch_off_owner_without_the_admin_listing_is_allowed_nothing():
    other = switch_off_principal(SETTINGS, 'owner-2')
    assert context_of(other, 'backtest') == {'rights': [], 'allow': {k: [] for k in KINDS}, 'limits': {}}


def test_a_paid_plan_of_released_stages_gets_every_released_id_and_no_lab_id():
    paid = principal({**items('backtest', {'stages': ['released']}), **items('screener', {'stages': ['released']})})
    for worker in ('backtest', 'screener'):
        assert allow_of(paid, worker) == {'indicator': ['I01', 'I02'], 'flow_indicator': ['FL11'],
                                          'candle_pattern': ['CP01'], 'screener_metric': ['rsi'], 'timeframe': []}
    assert context_of(paid, 'screener')['rights'] == [] and context_of(paid, 'screener')['limits'] == {}


def test_all_true_is_star_and_ids_only_are_those_ids_of_the_file():
    p = principal({'terminal.indicator': ('items', {'all': True}),
                   'terminal.flow_indicator': ('items', {'ids': ['FL90', 'FL11']}),
                   'backtest.candle_pattern': ('items', {'ids': ['CP01']}),
                   'screener.metric': ('items', {'ids': ['lab_m', 'not_in_the_file']})})
    assert allow_of(p, 'backtest') == {'indicator': '*', 'flow_indicator': ['FL11', 'FL90'], 'candle_pattern': ['CP01'],
                                       'screener_metric': ['lab_m'], 'timeframe': []}
    # the 3b follow-up (user decision 2026-11-18, "gate-nya adalah terminal"): both workers read the Terminal's
    # indicator and Flow grants and share screener.metric; the candlestick patterns keep a family per worker
    assert allow_of(p, 'screener') == {'indicator': '*', 'flow_indicator': ['FL11', 'FL90'], 'candle_pattern': [],
                                       'screener_metric': ['lab_m'], 'timeframe': []}


def test_a_timeframe_is_held_by_each_workers_own_family_and_an_unlisted_one_only_by_star(monkeypatch):
    """EXEC-MULTI-TIMEFRAME: the intraday timeframes are a kind of each worker's own family (backtest.timeframe,
    screener.timeframe; migration 20261207_051); the release file decides their stage and an id it does not list is lab
    (held by '*' only), so a timeframe new in the data never reaches a plan before the user releases it."""
    monkeypatch.setattr(releases, 'CURRENT', releases.Releases({**TEST_RELEASES, 'items': TEST_RELEASES['items'] + [
        {'kind': 'timeframe', 'id': '1h', 'stage': 'released'}, {'kind': 'timeframe', 'id': '5m', 'stage': 'lab'}]}))
    paid = principal(items('backtest', {'stages': ['released']}, kinds=('timeframe',)))
    assert allow_of(paid, 'backtest')['timeframe'] == ['1h']                 # released only; 5m lab, 15m unlisted
    assert allow_of(paid, 'screener')['timeframe'] == []                     # the Screener's family is its own
    both = principal({'backtest.timeframe': ('items', {'ids': ['5m', '15m']})})
    assert allow_of(both, 'backtest')['timeframe'] == ['5m']                 # an unlisted id is never sent
    owner = switch_off_principal(SETTINGS, 'owner-1')
    assert allow_of(owner, 'screener')['timeframe'] == '*'                   # '*' holds every one, unlisted included


def test_the_indicator_and_flow_families_of_both_workers_are_the_terminals():
    """CONTRACT.md 8b "3b follow-up": one source, so no tab can differ from the Terminal; the removed tab families
    (migration 20261118_001) grant nothing even when a stale row would still name one."""
    for worker in ('backtest', 'screener'):
        assert FAMILIES[worker]['indicator'] == 'terminal.indicator'
        assert FAMILIES[worker]['flow_indicator'] == 'terminal.flow_indicator'
    stale = principal({'backtest.indicator': ('items', {'all': True}), 'screener.flow_indicator': ('items', {'all': True})})
    for worker in ('backtest', 'screener'):
        assert allow_of(stale, worker) == {k: [] for k in KINDS}


ROOT = Path(__file__).resolve().parents[3]


def worker_families(path, name):
    """A worker's family table ({kind: family}) read from its TypeScript source as data."""
    src = (ROOT / path).read_text(encoding='utf-8')
    block = re.search(name + r'[^=]*= (?:Object\.freeze\()?\{(.*?)\}', src, re.S)
    assert block, f'{path}: {name} not found'
    return dict(re.findall(r"(\w+): '([a-z_.]+)'", block.group(1)))


def test_each_worker_names_the_family_edge_bff_checks_in_its_refusal():
    """A worker's 403 CAPABILITY_REQUIRED carries details.capability = <family>:<id>; the family must be the one
    allow.FAMILIES expands for that worker, so the refusal names the grant the plan lacks and its display_name is the
    catalog's (errors.display_name of a family that has a capabilities row)."""
    assert worker_families('apps/backtest-worker/src/access.ts', 'export const FAMILY') == FAMILIES['backtest']
    assert worker_families('apps/screener-worker/src/run.ts', 'export const CAPABILITY_FAMILY') == FAMILIES['screener']


def test_the_items_a_condition_names_are_the_workers_own_and_the_first_one_not_held_is_found(monkeypatch):
    """ERRORS M1415: the walk edge-bff checks an alert's conditions with reads the references the workers gate by id
    (backtest-worker src/grammar.ts ITEM_KEY), and answers by the lists the workers are sent."""
    from app.allow import REFERENCES, items_of, outside
    src = (ROOT / 'apps/backtest-worker/src/grammar.ts').read_text(encoding='utf-8')
    table = src[src.index('const ITEM_KEY'):]
    table = table[table.index('= {') + 3:table.index('\n};')]
    theirs = {k: (key, None if '?' in kind else re.search(r"'([a-z_]+)'", kind).group(1))
              for k, key, kind in re.findall(r"(\w+): \['(\w+)', (.*?)\],\n?", table)}
    assert theirs == REFERENCES
    # the repository's release file: a paid account holds the released items, neither a lab nor a preview one by its stage
    monkeypatch.setattr(releases, 'CURRENT', releases.load())
    ids = {'released': next(e['id'] for e in releases.entries('flow_indicator') if e['stage'] == 'released')}
    lab = 'FL_NOT_LISTED'                                             # an id the file does not list is lab
    value = lambda metric: {'kind': 'test', 'test': {'kind': 'window', 'test': {'kind': 'state', 'lhs': {'kind': 'price', 'field': 'close'},
                            'rhs': {'kind': 'transform', 'fn': 'sma', 'of': {'kind': 'flow', 'metric': metric}}}}}
    paid = principal(items('screener', {'stages': ['released']}))
    assert outside(paid, [value(ids['released'])], 'conditions') is None
    assert outside(paid, [value(ids['released']), value(lab)], 'conditions') == ('flow_indicator', lab, 'conditions[1].test.test.rhs.of.metric')
    assert outside(principal({'*': ('flag', True)}), [value(lab)], 'conditions') is None
    assert items_of({'kind': 'pattern', 'type': next(e['id'] for e in releases.entries('candle_pattern'))}, 'x')[0][0] == 'candle_pattern'
    # a reference without an id, or with one of another type, is the worker's to refuse by its field
    assert items_of({'kind': 'flow', 'metric': 5}, 'x') == [] == items_of({'kind': ['flow'], 'metric': 'FL24'}, 'x')


def test_a_plan_limit_of_a_worker_is_sent_under_the_workers_name_each_product_its_own():
    """EXEC-MULTI-TIMEFRAME UD179 B (UD180 A, the user 2026-12-10): screener.max_timeframes goes to the Screener only,
    backtest.max_timeframes to the Backtest only, as max_timeframes; a plan without the row sends none (no limit)."""
    screener_only = principal({'screener.max_timeframes': ('limit', 2)})
    assert context_of(screener_only, 'screener')['limits'] == {'max_timeframes': 2}
    assert context_of(screener_only, 'backtest')['limits'] == {}
    both = principal({'screener.max_timeframes': ('limit', 2), 'backtest.max_timeframes': ('limit', 3)})
    assert (limits_of(both, 'screener'), limits_of(both, 'backtest')) == ({'max_timeframes': 2}, {'max_timeframes': 3})
    assert limits_of(principal({}), 'screener') == {}
    # the live site's view drops both with their pages: the Backtest and the current Screener are the beta's (EXEC-LIVE-PARITY stage 3), and the
    # routes that ask these workers answer 404 there (tests/test_live_switch.py), so no worker is asked without its limit
    assert limits_of(live_view(both), 'backtest') == limits_of(live_view(both), 'screener') == {}
    # an unrelated limit of the plan is edge-bff's own, never sent to a worker
    assert limits_of(principal({'screener.saved_items': ('limit', 5)}), 'screener') == {}
    # the digest of the context follows the limit, so a cache keyed on it never serves another plan's answer
    assert digest(context_of(both, 'screener')) != digest(context_of(principal({}), 'screener'))


def test_the_admin_star_has_no_worker_limit_on_either_site():
    """The admin's '*' (a plan that holds it, the switch-off owner) never sends a limit, even with a limit row beside it:
    on the live site its capabilities lose '*' (live_view), its grants keep it."""
    star = principal({'*': ('flag', True), 'screener.max_timeframes': ('limit', 1), 'backtest.max_timeframes': ('limit', 1)})
    for worker in ('screener', 'backtest'):
        assert limits_of(star, worker) == {}
        assert limits_of(live_view(star), worker) == {}
        assert limits_of(switch_off_principal(SETTINGS, 'owner-1'), worker) == {}


def worker_minimums(path, name):
    """A worker's context-limit table ({name: least value}) read from its TypeScript source as data."""
    src = (ROOT / path).read_text(encoding='utf-8')
    block = re.search(name + r'[^=]*= (?:Object\.freeze\()?\{(.*?)\}', src, re.S)
    assert block, f'{path}: {name} not found'
    return {k: int(v) for k, v in re.findall(r'(\w+): (\d+)', block.group(1))}


def test_each_worker_limit_edge_bff_sends_is_one_the_worker_takes_with_the_catalogs_least_value():
    """A name the worker does not know is refused INVALID_CONTEXT on every call of a plan that sets it, and a value below
    the worker's least one too: so each WORKER_LIMITS name is in the worker's table, and the capability's value_min (the
    catalog refuses a smaller value when it is written, 20261119_050) is the worker's least value."""
    tables = {'backtest': worker_minimums('apps/backtest-worker/src/access.ts', 'export const LIMIT_KEYS'),
              'screener': worker_minimums('apps/screener-worker/src/run.ts', 'export const CONTEXT_LIMITS')}
    migrations = '\n'.join(p.read_text() for p in sorted((ROOT / 'database/migrations').glob('*_edge_bff_*.sql')))
    assert set(WORKER_LIMITS) == set(FAMILIES)
    for worker, limits in WORKER_LIMITS.items():
        for key, name in limits.items():
            assert name in tables[worker], f'{worker} does not take context.limits.{name}'
            row = re.search(r"\('" + re.escape(key) + r"', 'limit', '[^']*',\s*'[^']*', '[^']*', (\d+)\)", migrations)
            assert row, f'{key}: no capability row of kind limit with a value_min in the migrations'
            assert int(row.group(1)) == tables[worker][name], (key, row.group(1), tables[worker][name])


def test_the_digest_follows_rights_allow_and_limits():
    paid = context_of(principal(items('screener', {'stages': ['released']})), 'screener')
    owner = context_of(switch_off_principal(SETTINGS, 'owner-1'), 'screener')
    assert digest(paid) == digest(dict(paid)) and digest(paid) != digest(owner)
    assert digest(paid) != digest({**paid, 'allow': {**paid['allow'], 'indicator': ['I01']}})
    assert digest(paid) != digest({**paid, 'limits': {'max_conditions': 5}})
    assert digest(paid) != digest({**paid, 'rights': ['flow_point_in_time']})
    assert allow.NOTHING == {'rights': [], 'allow': {k: [] for k in KINDS}, 'limits': {}}


def test_a_worker_capability_refusal_gets_the_display_name(monkeypatch):
    monkeypatch.setattr(errors, '_names', {'terminal.indicator': 'Terminal indicators'})
    refused = {'code': 'CAPABILITY_REQUIRED', 'field': 'entry.conditions[0].indicator', 'message': 'I07 is not in the plan.',
               'details': {'kind': 'indicator', 'id': 'I07', 'capability': 'terminal.indicator:I07'}}
    assert named(refused) == {**refused, 'details': {**refused['details'], 'display_name': 'Terminal indicators: I07'}}
    assert named({'code': 'INVALID_CONDITION', 'field': 'x'}) == {'code': 'INVALID_CONDITION', 'field': 'x'}
    assert named({'code': 'CAPABILITY_REQUIRED'}) == {'code': 'CAPABILITY_REQUIRED'}      # nothing to name
    monkeypatch.setattr(errors, '_names', {})
    assert named(refused)['details']['display_name'] == errors.UNNAMED                    # never the internal key


def test_a_relayed_message_that_carries_the_internal_key_is_worded_by_edge_bff(monkeypatch):
    """Re-check R1-34: a service's message that names the capability key (or its family) reaches the person in
    edge-bff's words, with the item's name; a message without the key stays the worker's (it names the condition)."""
    monkeypatch.setattr(errors, '_names', {'terminal.indicator': 'Terminal indicators'})
    for message in ('I07 is not in the plan (terminal.indicator:I07).', 'needs terminal.indicator', '', None):
        refused = {'code': 'CAPABILITY_REQUIRED', 'field': 'entry.conditions[0].indicator', 'message': message,
                   'details': {'kind': 'indicator', 'id': 'I07', 'capability': 'terminal.indicator:I07'}}
        out = named(refused)
        assert out['message'] == ('Terminal indicators: I07 is not part of your EDGE plan. Upgrade the plan to use it; '
                                  'you are still signed in.'), message
        assert out['field'] == refused['field'] and out['details']['capability'] == 'terminal.indicator:I07'


def test_the_principal_dataclass_has_what_allow_reads():
    p = Principal(user_id=None, owner_key='x', username=None, role='user', plan_key=None, status='unknown',
                  expires_at=None, mfa_ok=False, capabilities=frozenset(), version='none')
    assert allow_of(p, 'backtest') == {k: [] for k in KINDS}
