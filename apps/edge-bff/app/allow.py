"""EDGE multi-user Phase 3b (EXEC-MU-ACCOUNTS; CONTRACT.md 8b "3b in detail"): the `context` edge-bff sends the
Backtest and Screener workers, `{"rights", "allow", "limits"}`, built from the principal only (never a body: rights.py
refuse_context), when the call is made (a queued backtest reads its owner's principal at dispatch).

- `allow` holds, for each item kind the workers gate, `"*"` (every id, lab included) or the sorted ids of the release
  file (releases.entries) the principal holds in that worker's family (`p.can(family + ':' + id)`; FAMILIES: the
  indicator and Flow kinds of both workers read the Terminal's grants). `"*"` when the
  principal holds everything (`*`; the switch-off owner listed in EDGE_ADMIN_OWNERS) or the family's value is
  `{"all": true}`. An id the release file does not list is never sent (tests/test_releases.py keeps every registry id
  in the file).
- An item that is part of its tab (catalog.ungated: the universe attributes every Screener answer shows, the
  catalog's `row` entries; CONTRACT.md 8b O3b-2 and re-check R1-35, user 2026-11-19 "1a") is in every principal's list,
  as the worker never gates it by id (screener-worker run.ts definitionItems).
- `limits` holds the worker limits the plan sets (WORKER_LIMITS: each worker's name for a capability of kind limit),
  `{}` when it sets none and always for the admin's `*` (no limit). EXEC-MULTI-TIMEFRAME UD179 B (UD180 A, the user
  2026-12-10): `max_timeframes`, from screener.max_timeframes and backtest.max_timeframes.
- `digest(context)` is a short fingerprint of the three, the key of every cache whose answer depends on what the
  principal may use (the Screener's saved-item review), so one plan's answer never serves another.
- `named(error)` adds `details.display_name` (errors.display_name) to a worker's 403 CAPABILITY_REQUIRED, which edge-bff
  otherwise relays unchanged; a message that carries the internal key is worded by edge-bff instead (errors.words;
  re-check R1-34).
- `outside(principal, value, field)` is the same rule for what edge-bff keeps itself (ERRORS M1415: an alert's conditions,
  written in the grammar the two workers read): the first catalog item the principal does not hold.
"""
import hashlib
import json

from . import releases, served
from .catalog import holds_entry, ungated
from .errors import display_name, words
from .rights import rights_of

EVERYTHING = '*'
# timeframe (EXEC-MULTI-TIMEFRAME, the user's go 2026-12-07 "A - jalankan"): the intraday timeframes of the Backtest and
# the Screener (daily is no item), each worker's own family; the ids are the release file's (releases.py), so an intraday
# timeframe it does not list is held by `*` only (lab)
KINDS = ('indicator', 'flow_indicator', 'candle_pattern', 'screener_metric', 'timeframe')
# CONTRACT.md 8b "Families per worker", changed by the "3b follow-up" (user decision 2026-11-18, O3b-1: "Pokoknya gate-nya
# adalah terminal"): the Terminal's item grants decide the indicator and Flow items of the Backtest and the Screener too,
# so no tab can differ from the Terminal (the backtest.* and screener.* families of those two kinds were removed by
# migration 20261118_001). A Backtest test condition uses the Screener's metrics (screener.metric). The workers name the
# same family in a refusal's details.capability (backtest-worker src/access.ts FAMILY, screener-worker src/run.ts
# CAPABILITY_FAMILY; tests/test_allow.py reads both).
FAMILIES = {
    'backtest': {'indicator': 'terminal.indicator', 'flow_indicator': 'terminal.flow_indicator',
                 'candle_pattern': 'backtest.candle_pattern', 'screener_metric': 'screener.metric',
                 'timeframe': 'backtest.timeframe'},
    'screener': {'indicator': 'terminal.indicator', 'flow_indicator': 'terminal.flow_indicator',
                 'candle_pattern': 'screener.candle_pattern', 'screener_metric': 'screener.metric',
                 'timeframe': 'screener.timeframe'},
}
# The plan limits each worker takes in context.limits, {capability key (kind limit): the worker's name}. The worker takes
# min(its own ceiling, the value), or the value when it has none of its own (screener-worker run.ts CONTEXT_LIMITS,
# backtest-worker access.ts LIMIT_KEYS; tests/test_allow.py reads both, and the capability's value_min, and fails when
# they differ). EXEC-MULTI-TIMEFRAME UD179 B (the user 2026-12-09 "UD154 C"; UD180 A 2026-12-10): the different
# timeframes one screen or one backtest combines, daily counting as one, each product its own limit.
WORKER_LIMITS = {
    'backtest': {'backtest.max_timeframes': 'max_timeframes'},
    'screener': {'screener.max_timeframes': 'max_timeframes'},
}
CAPABILITY_REQUIRED = 'CAPABILITY_REQUIRED'
# The references of the shared condition grammar that name a catalog item: {the reference's kind: (the key of its id, the
# item's kind)}; a pattern is a candlestick pattern or a Screener metric, by the release file. The workers' own table is
# backtest-worker src/grammar.ts ITEM_KEY (tests/test_allow.py reads it and fails when the two differ).
REFERENCES = {'indicator': ('indicator', 'indicator'), 'flow': ('metric', 'flow_indicator'), 'pattern': ('type', None),
              'xsection': ('metric', 'screener_metric'), 'universe': ('attr', 'screener_metric'),
              # a futures indicator of a coin, read by the alerts alone (EXEC-COIN-ALERTS): an indicator of the Terminal like the others, lab ones held by `*` only
              'contract': ('indicator', 'indicator')}
KIND_WORDS = {'indicator': 'indicator', 'flow_indicator': 'Flow indicator', 'candle_pattern': 'candlestick pattern',
              'screener_metric': 'Screener metric'}
# the context of a call no principal made (a direct latest_preview call): no right, no item
NOTHING = {'rights': [], 'allow': {kind: [] for kind in KINDS}, 'limits': {}}


def allow_of(principal, worker):
    """{kind: "*" | sorted ids} of a principal for one worker ('backtest' or 'screener')."""
    families = FAMILIES[worker]
    # the live site's principal (principal.live_view) never holds a lab item, so "*" (every id, lab included) is never
    # sent from there: its ids are the ones it holds
    whole = not getattr(principal, 'live', False)
    everything = whole and (EVERYTHING in principal.capabilities or principal.grants.get(EVERYTHING) is True)
    out = {}
    for kind in KINDS:
        family = families[kind]
        value = principal.grants.get(family) if principal.kinds.get(family) == 'items' else None
        # a family value {"all": true} holds no preview item (EXEC UD28): '*' for it only while the kind has none
        if everything or (whole and isinstance(value, dict) and value.get('all') is True
                          and not releases.any_at(kind, releases.PREVIEW)):
            out[kind] = EVERYTHING
        else:
            # an item that is part of its tab (catalog.ungated: a universe attribute every Screener answer shows,
            # re-check R1-35) is allowed to every principal, by the same rule the catalogs list it with
            out[kind] = sorted({e['id'] for e in releases.entries(kind)
                                if principal.can(f'{family}:{e["id"]}')
                                or (ungated(kind, e['id']) and holds_entry(principal, kind, e['id']))})
    return out


def items_of(value, field):
    """[(kind, id, field)] of every catalog item a condition of the shared grammar names, at any depth."""
    out = []
    if isinstance(value, list):
        for k, v in enumerate(value):
            out += items_of(v, f'{field}[{k}]')
    elif isinstance(value, dict):
        ref = REFERENCES.get(value.get('kind')) if isinstance(value.get('kind'), str) else None
        if ref and isinstance(value.get(ref[0]), str):
            key, kind = ref
            out.append((kind or releases.kind_of(value[key], ('candle_pattern',)) or 'screener_metric', value[key], f'{field}.{key}'))
        for k, v in value.items():
            out += items_of(v, f'{field}.{k}')
    return out


def outside(principal, value, field, worker='screener'):
    """The first item `value` names that the principal does not hold, as (kind, id, field), or None. The list is the one
    the workers are sent (allow_of), so an alert, a screen and a backtest open the same items."""
    allow = None
    for kind, item, at in items_of(value, field):
        allow = allow or allow_of(principal, worker)
        if allow[kind] != EVERYTHING and item not in allow[kind]:
            return kind, item, at
    return None


def limits_of(principal, worker):
    """The worker limits a plan sets ({the worker's name: value}, WORKER_LIMITS; the worker takes min(its own ceiling,
    the value)). None for the admin's '*' (every capability, no limit; the switch-off owner listed in
    EDGE_ADMIN_OWNERS too), nor for a limit the plan does not set (a plan without the row: no limit). A value of
    another shape is never sent (the catalog's value check refuses it when written; principal.limit reads it)."""
    if EVERYTHING in principal.capabilities or principal.grants.get(EVERYTHING) is True:
        return {}
    out = {}
    for key, name in WORKER_LIMITS[worker].items():
        value = principal.limit(key)
        if principal.kinds.get(key) == 'limit' and isinstance(value, int) and not isinstance(value, bool):
            out[name] = value
    return out


def context_of(principal, worker):
    """The worker's context {rights, allow, limits} of a principal, and `served` (UD666, app/served.py): the indicators it has the
    public face of, whose settings and other outputs the worker refuses and never tells. Left out when it holds none of them or holds
    the originals (the admin on the beta), so a worker before the field serves that session as it did."""
    allowed = allow_of(principal, worker)
    faced = [i for i in served.ids(principal) if allowed['indicator'] == EVERYTHING or i in allowed['indicator']]
    return {'rights': rights_of(principal), 'allow': allowed, 'limits': limits_of(principal, worker), **({'served': faced} if faced else {})}


def digest(context):
    """A short fingerprint of a context's rights, allow, limits and served (a cache key part)."""
    raw = json.dumps([context.get('rights'), context.get('allow'), context.get('limits'), context.get('served')], sort_keys=True,
                     separators=(',', ':')).encode()
    return hashlib.sha256(raw).hexdigest()[:16]


def named(error):
    """A worker error with details.display_name added when it is CAPABILITY_REQUIRED naming a capability. Its message
    stays the worker's (it names the condition and the item) unless it carries the internal key (the capability or its
    family) or is missing: then edge-bff words it (errors.words), so the person never reads an internal key
    (re-check R1-34; edge-bff owns the wording for people, CONTRACT.md section 3). Any other error as it is."""
    if not isinstance(error, dict) or error.get('code') != CAPABILITY_REQUIRED:
        return error
    details = error.get('details') if isinstance(error.get('details'), dict) else {}
    capability = details.get('capability')
    if not isinstance(capability, str) or not capability:
        return error
    details = {**details, 'display_name': display_name(capability)}
    message = error.get('message')
    if isinstance(message, str) and message and capability not in message and capability.partition(':')[0] not in message:
        return {**error, 'details': details}          # the worker's own words (they name the place), with no key
    return {**error, 'message': words(CAPABILITY_REQUIRED, 403, details), 'details': details}
