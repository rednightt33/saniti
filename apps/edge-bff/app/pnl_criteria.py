"""EXEC-BROKER-PNL (the user 2026-12-05: "agar disiapkan slot atau jalur masuk yang memudahkan nanti ketika kita mau
tambahkan kriteria atau meng-upgrade parameter pada existing filter"): the Broker P&L page's Accumulation criteria, one
hand-kept file, apps/edge-bff/catalog/broker_pnl_criteria.json (the image copies catalog/ beside app/, as releases.json).

The file holds the per-stock figures a criterion may test (`figures`, each computed by the page: broker_pnl/src/model.ts
FIGURES; `reads_group_net` marks the ones that read the group's own net, off with every broker-side in the group, UD152) and the criteria (`criteria`): a label and a tooltip with {param} slots, numeric parameters, and conditions
`when` [{figure, op, param | value}] joined by `logic` all or any. It is checked here at start: a mistake raises
CriteriaFileError naming the criterion and the fix, so a bad file fails the deploy's health check and the running one stays.

Each criterion is a catalog item of the release kind `broker_pnl_criterion` (catalog/releases.json; family
broker_pnl.criterion): a lab one is listed on the beta only, to the principals holding it (catalog.tab_list, the rule of
the Screener's presets), so a new criterion or a new version of one is tried on the beta before the live site sees it.
The page reads GET /api/v1/broker_pnl/criteria (app/broker_pnl.py) and never ships the file.

- `load(path)`: the parsed file (Criteria), or CriteriaFileError.
- `Criteria.entries()`: the criteria in file order, each as written; `Criteria.figures`: the figures in file order.
- `CURRENT`: the repository's file, read at import."""
from __future__ import annotations

import json
import math
import re
from pathlib import Path

PATH = Path(__file__).resolve().parent.parent / 'catalog' / 'broker_pnl_criteria.json'
KIND = 'broker_pnl_criterion'           # the release kind (releases.KINDS)
SCHEMA_VERSION = 1
UNITS = ('share', 'number', 'count')    # share: a fraction shown as a percentage (0.06 is 6%)
OPS = ('>=', '>', '<=', '<')
LOGIC = ('all', 'any')
ID = re.compile(r'[a-z][a-z0-9_]{0,31}')
SLOT = re.compile(r'\{([^{}]*)\}')
TEXT_MAX = 200


class CriteriaFileError(ValueError):
    """The criteria file cannot be used; the message names the file, the criterion and how to fix it."""


def _number(v):
    return isinstance(v, (int, float)) and not isinstance(v, bool) and math.isfinite(v)


class Criteria:
    def __init__(self, data, source='broker_pnl_criteria.json'):
        def fail(why):
            raise CriteriaFileError(f'{source}: {why}')
        if not isinstance(data, dict):
            fail('the file must be a JSON object {"schema_version": 1, "note": "...", "figures": [...], "criteria": [...]}')
        if data.get('schema_version') != SCHEMA_VERSION:
            fail(f'schema_version must be {SCHEMA_VERSION}, found {data.get("schema_version")!r}')
        extra = set(data) - {'schema_version', 'note', 'figures', 'criteria'}
        if extra:
            fail(f'unknown top-level keys {sorted(extra)}; only schema_version, note, figures and criteria are allowed')
        figures = data.get('figures')
        if not isinstance(figures, list) or not figures:
            fail('figures must be a non-empty list of {"id", "unit", "means"}')
        units = {}
        for n, f in enumerate(figures):
            where = f'figures[{n}]'
            if not isinstance(f, dict) or not {'id', 'unit', 'means'} <= set(f) <= {'id', 'unit', 'means', 'reads_group_net'}:
                fail(f'{where} must be an object with id, unit and means (and reads_group_net, optional), found {f!r}')
            if 'reads_group_net' in f and not isinstance(f['reads_group_net'], bool):
                fail(f'{where} ({f.get("id")}) has reads_group_net {f["reads_group_net"]!r}; it is true or false (true: the '
                     'figure reads the group\'s own net, about 0 with every broker-side in the group, UD152)')
            if not isinstance(f['id'], str) or not ID.fullmatch(f['id']):
                fail(f'{where} needs an id of lowercase letters, digits and _, found {f["id"]!r}')
            if f['id'] in units:
                fail(f'{where} repeats the figure {f["id"]!r}; keep one entry per figure')
            if f['unit'] not in UNITS:
                fail(f'{where} ({f["id"]}) has the unknown unit {f["unit"]!r}; a unit is {", ".join(UNITS)}')
            if not isinstance(f['means'], str) or not f['means'].strip():
                fail(f'{where} ({f["id"]}) needs `means`: what the figure is, in plain words')
            units[f['id']] = f['unit']
        criteria = data.get('criteria')
        if not isinstance(criteria, list):
            fail('criteria must be a list of {"id", "label", "tip", "params", "logic", "when", "why"}')
        seen = set()
        for n, c in enumerate(criteria):
            where = f'criteria[{n}]'
            keys = {'id', 'label', 'tip', 'params', 'logic', 'when', 'why'}
            if not isinstance(c, dict) or set(c) != keys:
                fail(f'{where} must be an object with exactly {", ".join(sorted(keys))}, found keys '
                     f'{sorted(c) if isinstance(c, dict) else c!r}')
            cid = c['id']
            if not isinstance(cid, str) or not ID.fullmatch(cid) or cid == 'all':
                fail(f'{where} needs an id of lowercase letters, digits and _ other than "all" (the page\'s Any), '
                     f'found {cid!r}')
            if cid in seen:
                fail(f'{where} repeats the criterion {cid!r}; a changed definition that must stay on the beta while '
                     'the live site keeps the old one is a new id (for example net_v2) at the lab stage')
            seen.add(cid)
            where = f'{where} ({cid})'
            params = c['params']
            if not isinstance(params, dict) or not all(isinstance(k, str) and ID.fullmatch(k) and _number(v)
                                                       for k, v in params.items()):
                fail(f'{where}: params must map names (lowercase letters, digits, _) to finite numbers, found {params!r}')
            if c['logic'] not in LOGIC:
                fail(f'{where}: logic must be "all" or "any", found {c["logic"]!r}')
            when = c['when']
            if not isinstance(when, list) or not when:
                fail(f'{where}: when must be a non-empty list of {{"figure", "op", "param" or "value"}}')
            used = {}
            for m, w in enumerate(when):
                at = f'{where} when[{m}]'
                if not isinstance(w, dict) or not ({'figure', 'op'} <= set(w)) or len(set(w) & {'param', 'value'}) != 1 \
                        or set(w) - {'figure', 'op', 'param', 'value'}:
                    fail(f'{at} must be {{"figure", "op"}} with exactly one of "param" (a name of params) or "value" '
                         f'(a number), found {w!r}')
                if w['figure'] not in units:
                    fail(f'{at} names the unknown figure {w["figure"]!r}; the figures are {", ".join(units)} (a new '
                         'figure is computed by the page first: CONTRACT.md section 5.2)')
                if w['op'] not in OPS:
                    fail(f'{at} has the unknown op {w["op"]!r}; an op is {", ".join(OPS)}')
                if 'param' in w:
                    if w['param'] not in params:
                        fail(f'{at} names the parameter {w["param"]!r}, which params does not define')
                    unit = units[w['figure']]
                    if used.setdefault(w['param'], unit) != unit:
                        fail(f'{at}: the parameter {w["param"]!r} is compared with figures of two units; use one '
                             'parameter per unit')
                elif not _number(w['value']):
                    fail(f'{at}: value must be a finite number, found {w["value"]!r}')
            unused = sorted(set(params) - set(used))
            if unused:
                fail(f'{where}: the parameters {unused} are not used by any condition; remove them or use them in when')
            for field in ('label', 'tip', 'why'):
                text = c[field]
                if not isinstance(text, str) or not text.strip() or len(text) > TEXT_MAX:
                    fail(f'{where}: {field} must be a non-empty text of at most {TEXT_MAX} characters')
                if field != 'why':
                    unknown = sorted(set(SLOT.findall(text)) - set(params))
                    if unknown:
                        fail(f'{where}: {field} has the slots {unknown}, which params does not define; a slot is '
                             '{name} of a parameter, written in the unit of the figure it is compared with')
                    if re.sub(SLOT, '', text).count('{') or re.sub(SLOT, '', text).count('}'):
                        fail(f'{where}: {field} has an unmatched brace')
        self.figures = [dict(f) for f in figures]
        self._criteria = [json.loads(json.dumps(c)) for c in criteria]

    def entries(self):
        return [json.loads(json.dumps(c)) for c in self._criteria]

    def ids(self):
        return [c['id'] for c in self._criteria]


def load(path=PATH):
    path = Path(path)
    try:
        data = json.loads(path.read_text(encoding='utf-8'))
    except FileNotFoundError:
        raise CriteriaFileError(f'{path}: the criteria file is missing (the image copies apps/edge-bff/catalog to '
                                '/app/catalog)') from None
    except json.JSONDecodeError as exc:
        raise CriteriaFileError(f'{path}: not valid JSON ({exc})') from None
    return Criteria(data, str(path))


CURRENT = load()
