"""What a reader may do on the new Screener, and see of it (the user 2026-12-27, EXEC-LIVE-PARITY stage 2: "kita jalankan aja dulu yang ini").
Five rights of the plan, rows of edge_bff.plan_capabilities (migration 20261227_010), so a plan changes with a row and no code:

  screener2.run_presets     flag    opens any ready-made screen (without it: the one the page opens on)
  screener2.change_filters  flag    adds, changes and combines conditions and filters, and opens a saved screen
  screener2.rows            limit   the stocks shown of a screen's answer (no row: all of them)
  screener2.conditions      limit   the conditions of one screen (at most CONDITIONS_HARD, the service's own)
  screener2.saved_screens   limit   the saved screens (at most SAVED_HARD; app/preferences.py counts them)

The service screener-table knows no accounts, so edge-bff holds every one of them here, before it asks (`checked`) and on the answer
(`cut`); the page only shows what the session says it holds. Fail closed: a question that is neither a ready-made screen the reader may
open nor allowed as a changed one is refused with the right it needs. A ready-made screen is recognised by what it asks, not by a name the
page sends: its conditions and filters as the catalog writes them, what is left out read as the service reads it (`plain`, `NO_FILTER`:
apps/screener-table/src/screen.ts `cond` and `uni`); the service is then asked the server's own copy of it.

The catalog a reader gets (`view_of`): an indicator held back by its release stage only to the one who holds it (catalog.holds_entry), and one
whose original is the admin's by its public face (UD666; catalog/screener2_faces.json with the words of screener/src/core/served.json). A
ready-made screen that needs what the reader does not get goes with it. The one who gets the originals (served.holds_originals: the admin
on the beta) gets the service's own bytes, unread."""
import json
from pathlib import Path

from . import releases, served
from .catalog import holds_entry
from .errors import Refusal

RUN, EDIT, ROWS, CONDITIONS, SAVED = ('screener2.run_presets', 'screener2.change_filters', 'screener2.rows', 'screener2.conditions',
                                      'screener2.saved_screens')
CONDITIONS_HARD = 20                    # apps/screener-table/src/screen.ts MAX_CONDITIONS
SAVED_HARD = 200
SAVED_KEY = 'scrn.saved'                # the account's preference the saved screens are kept in (shared/edge-session.ts STORAGE)
KINDS = ('indicator', 'flow_indicator', 'candle_pattern', 'screener_metric')
# Read by the page (src/page.ts) and here. uni: the filters a new screen and a ready-made one start with; opening: the ready-made screen the page opens on; example: the one a visitor's and a Free account's example shows.
# A public file: it names no indicator (the public faces are catalog/screener2_faces.json, the server's). The page carries it whole, so its explanation stands here.
FILE = Path(__file__).resolve().parent.parent / 'screener2' / 'src' / 'public.json'
FACES_FILE = Path(__file__).resolve().parent.parent / 'catalog' / 'screener2_faces.json'


def read(path=FILE, faces=FACES_FILE):
    try:
        d, f = json.loads(Path(path).read_text()), json.loads(Path(faces).read_text())['faces']
        assert isinstance(d['uni'], dict) and d['opening'] and d['example'] and set(f) <= set(served.FACES)
        for i, x in f.items():
            assert x['h'] and x['n'] and x['d'] in x['filters'] and set(x['filters'].values()) <= set(served.FACES[i]['tests'])
        return {**d, 'faces': f}
    except (OSError, ValueError, KeyError, TypeError, AssertionError) as e:
        raise RuntimeError(f'{path}, {faces}: the new Screener\'s starting filters and public faces cannot be read ({e.__class__.__name__}); the '
                           'image copies screener2/src/public.json and catalog/ beside app/ (Dockerfile)') from None


PUBLIC = read()


def held_back(i):
    """(whether an indicator of the service's list waits for its release, its release kind). An id the release file does not list is held back, as
    everywhere (app/releases.py: unlisted is lab): a new kind of entry in the list, a chart pattern of a lab tab, reaches no plan by itself."""
    kind = releases.kind_of(i, KINDS)
    return kind is None or releases.held_back(releases.stage_of(kind, i)), kind


def shown(p, i):
    back, kind = held_back(i)
    return not back or kind is not None and p is not None and holds_entry(p, kind, i)


def face(ind):
    """An indicator of the list by its public face: its words, and only the filters named, none with a figure of the original."""
    f, words = PUBLIC['faces'][ind['id']], served.FACES[ind['id']]
    filters = [{**{k: v for k, v in x.items() if k in ('k', 'kind', 'st')}, 'l': words['tests'][f['filters'][x['k']]]}
               for x in ind['f'] if x['k'] in f['filters']]
    return {**{k: ind[k] for k in ('id', 'g', 'sub', 'beta') if k in ind}, 'h': f['h'], 'n': f['n'], 's': f['s'], 'd': f['d'], 'y': list(words['synonyms']),
            'desc': words['description'], 'how': f['how'], 'p': [], 'f': filters}


def worded(who, text):
    """The service's words for a reader who gets an indicator by its public face: its public name in place of the original's (served.json
    `original`). `who`: a principal; a name of edge-bff's own is told the original."""
    if isinstance(who, str) or served.holds_originals(who):
        return text
    for i, f in PUBLIC['faces'].items():
        for name in f['was']:
            text = text.replace(name, f['n'])
    return text


def view_of(p, cat):
    """The service's catalog as this reader gets it (module docstring)."""
    originals = served.holds_originals(p)
    inds = [ind if originals or ind['id'] not in PUBLIC['faces'] else face(ind) for ind in cat['indicators'] if originals or shown(p, ind['id'])]
    has = {ind['id']: {x['k'] for x in ind['f']} for ind in inds}
    return {**cat, 'indicators': inds, 'presets': [x for x in cat['presets'] if all(c['f'] in has.get(c['i'], ()) for c in x['c'])]}


def plain(by_id, c):
    """A condition as the service reads it, without its own name: settings left out are their default, what its kind of filter does not
    read is left out. ValueError where the list has no such indicator, filter or choice (the service says it in words)."""
    try:
        ind = by_id[c['i']]
        f = next(x for x in ind['f'] if x['k'] == c['f'])
        given = c.get('p') or {}
        p = {q['k']: given.get(q['k'], q['d']) for q in ind['p']}
        broker = any(q['o'][p[q['k']]].get('b') for q in ind['p'])
        dated = c['op'] in ('in', 'out', 'xu', 'xd')
        number = f['kind'] == 'number'
        return (c['i'], c['f'], c['op'], float(c['v']) if number else None, float(c['v2']) if number and c['op'] in ('bt', 'no') else None,
                int(c.get('n') or 1) if dated else 1, int(c.get('w') or 1), tuple(sorted(p.items())), int(c.get('sh') or 0) if number else 0,
                (c.get('br') or '') if broker else '', c.get('two') if f.get('two') else 0, c.get('pick') if f.get('pick') else '', c.get('tf') or 'daily',
                c.get('g') or '',     # the group it is joined in: a ready-made screen has none, so a group is a screen of one's own
                json.dumps([c.get('x') or None, c.get('dates') or None], sort_keys=True))    # a number none of the choices has, and two days: none of a ready-made screen's
    except (KeyError, StopIteration, TypeError, IndexError, AttributeError) as e:
        raise ValueError(type(e).__name__) from None


def second(ind):
    """The place of a line pair's second length where none is named (page.ts fit): two after the first one's default."""
    q = next(s for s in ind['p'] if s['k'] == 'period')
    return min(len(q['o']) - 1, q['d'] + 2)


def preset_conditions(by_id, preset):
    """A ready-made screen's conditions as the page writes them (page.ts fromPre): a choice named by its words is its place in the list."""
    out = []
    for n, q in enumerate(preset['c']):
        ind = by_id[q['i']]
        f = next(x for x in ind['f'] if x['k'] == q['f'])
        place = lambda k, t: next(x for x, o in enumerate(next(s for s in ind['p'] if s['k'] == k)['o']) if o['t'] == t)
        first = {'number': f.get('op'), 'line': 'ab', 'signal': 'in'}[f['kind']]
        op = q.get('op') or first
        out.append({'id': f'c{n + 1}', 'i': q['i'], 'f': q['f'], 'op': op, 'v': q.get('v', f.get('v')) if f['kind'] == 'number' else None, 'v2': q.get('v2'),
                    'n': q.get('n', 1 if f['kind'] == 'signal' and f.get('st') else 5),
                    'p': {**{s['k']: s['d'] for s in ind['p']}, **{k: place(k, t) for k, t in (q.get('p') or {}).items()}},
                    'sh': q.get('sh', 0), 'br': q.get('br', 'YP'), 'two': place('period', q['two']) if q.get('two') else second(ind) if f.get('two') else 0,
                    'pick': f['pick'][-1]['v'] if f.get('pick') else '', 'tf': 'daily'})
    return out


def preset_ask(cat, preset_id):
    """The whole question of a ready-made screen, or None when the list has no such screen."""
    preset = next((x for x in cat['presets'] if x['id'] == preset_id), None)
    if preset is None:
        return None
    by_id = {i['id']: i for i in cat['indicators']}
    return {**({'shape': cat['shape']} if cat.get('shape') else {}), 'logic': 'all', 'need': 1, 'conds': preset_conditions(by_id, preset),
            'uni': {**PUBLIC['uni'], **(preset.get('u') or {})}}


# what the service reads where a filter of the bar is left out: no filter (screen.ts `uni`), never the page's own start
NO_FILTER = {'not': {}, 'only': [], 'idx': [], 'sec': [], 'ind': [], 'grp': [], 'cap': [None, None], 'adv': None, 'price': None, 'stale': False, 'brk': False,
             'radar': {}, 'radar_min': None, 'radar_day': 0, 'liquid': False}


def plain_ask(by_id, ask):
    conds = tuple(plain(by_id, c) for c in ask['conds'])
    logic = ask.get('logic') or 'all'
    # one condition matches the same whatever the way conditions combine
    return (logic if len(conds) > 1 else 'all', ask.get('need') if logic == 'some' and len(conds) > 1 else 1, conds,
            json.dumps({**NO_FILTER, **(ask.get('uni') or {})}, sort_keys=True))


def named(ask, at=''):
    """[(place, object)] of every part of a question that names an indicator (`i`), at any depth: its conditions, the figure a ranking orders by, the
    figures two stocks are compared by, and whatever a later question adds. The service answers with each one's figures."""
    if isinstance(ask, dict):
        found = [(at, ask)] if 'i' in ask else []
        return found + [x for k, v in ask.items() for x in named(v, f'{at}.{k}' if at else str(k))]
    if isinstance(ask, list):
        return [x for n, v in enumerate(ask) for x in named(v, f'{at}[{n}]')]
    return []


class Unknown(Exception):
    """A condition the reader's list does not hold, by its place in the question."""


def checked(p, cat, ask, counting=False):
    """The question to ask the service for this reader; its refusal is raised (errors.Refusal), or Unknown. `cat`: the list as this reader gets it
    (view_of). `counting`: how many stocks pass, no stock named: any ready-made screen may be counted, the menu shows the numbers beside their
    names. A reader who may not change a screen is asked for the ready-made one as the server writes it, never as it was sent: what is checked is
    what is asked, however a question left out or added to is read."""
    by_id = {i['id']: i for i in cat['indicators']}
    if not isinstance(ask, dict) or not isinstance(ask.get('conds'), list) or not all(isinstance(c, dict) for c in ask['conds']):
        if p.can(EDIT):
            return ask                                              # not a question: the service says how one looks
        raise p.refusal(EDIT)
    # a topic reads figures of its own choice, originals among them: only a reader who gets those asks one (screener2.py `allowed` lets them through)
    if ask.get('topics'):
        raise Unknown('topics')
    # a ready-made screen is known by what it asks; the reader may open it whatever its number of conditions. Counting without a condition is how
    # many stocks a screen's filters leave: a ready-made screen's filters are part of it
    bare = counting and not ask['conds']
    ready = own = None
    try:
        asked = plain_ask(by_id, ask)
        for x in cat['presets']:
            own = {**preset_ask(cat, x['id']), **({'conds': []} if bare else {})}
            if plain_ask(by_id, own) == asked:
                ready = x['id']
                break
    except (ValueError, TypeError):
        ready = None
    if p.can(EDIT):
        most = p.capped(CONDITIONS, CONDITIONS_HARD)
        if ready is None and most < len(ask['conds']) and most < CONDITIONS_HARD:         # past the service's own number the service says it
            raise Refusal(403, 'LIMIT_REACHED', {'limit': CONDITIONS, 'allowed': most, 'needed': len(ask['conds'])})
        # an indicator, or a filter of one, that the reader's list does not hold: the service has it, so it is refused here
        # those a condition holds beside its own as well (a figure less another, `with`)
        for place, c in [x for n, c in enumerate(ask['conds']) for x in [(f'conds[{n}]', c), *((f'conds[{n}]', y) for _, y in named({k: v for k, v in c.items() if k != 'p'}))]] + named({k: v for k, v in ask.items() if k != 'conds'}):
            ind = by_id.get(c.get('i')) if isinstance(c.get('i'), str) else None
            if ind is None or c.get('f') not in {x['k'] for x in ind['f']}:
                raise Unknown(place)
        return ask
    if ready is None:
        raise p.refusal(EDIT)
    if not (counting or p.can(RUN) or ready == PUBLIC['opening']):
        raise p.refusal(RUN)
    # the names the page gave its conditions come back in the answer; a list of another shape is the service's to refuse
    return {**own, **({'shape': ask['shape']} if 'shape' in ask else {}), 'conds': [{**c, 'id': sent.get('id')} for c, sent in zip(own['conds'], ask['conds'])]}


def first_rows(answer, most):
    """The first `most` of the stocks that match, in the page's own order (all conditions met, so by market capitalisation, then code),
    none that is one condition short, and how many are shown. The numbers of the whole answer stay: the page says "10 of 25"."""
    match = sorted((r for r in answer['rows'] if not r.get('near')), key=lambda r: (-(r.get('met') or 0), -(r.get('cap') or 0), r.get('t') or ''))
    return {**answer, 'rows': match[:most], 'shown': min(most, len(match))}


def cut(p, answer):
    """The answer as this reader gets it: whole, or the first stocks of the plan's number."""
    most = p.limit(ROWS)
    return first_rows(answer, most) if isinstance(most, int) and not isinstance(most, bool) else answer


def meta_of(meta, cat):
    """The dates and lists of the data without the name of an indicator the list `cat` does not hold."""
    ids = {i['id'] for i in cat['indicators']}
    return {**meta, 'day_only': {k: v for k, v in (meta.get('day_only') or {}).items() if k in ids},
            'waiting': [k for k in meta.get('waiting') or () if k.split('.')[0] in ids]}


def example_catalog(cat):
    """The list cut to what the example's ready-made screen reads, by public faces."""
    preset = next(x for x in cat['presets'] if x['id'] == PUBLIC['example'])
    reads = {c['i'] for c in preset['c']}
    return {**cat, 'indicators': [face(i) if i['id'] in PUBLIC['faces'] else i for i in cat['indicators'] if i['id'] in reads],
            'presets': [preset], 'radar': [], 'missing': []}


def saved_count(value):
    """How many screens a value of SAVED_KEY holds (the page keeps the list as a text); 0 for what is no list."""
    try:
        xs = json.loads(value) if isinstance(value, str) else value
    except ValueError:
        return 0
    return len(xs) if isinstance(xs, list) else 0
