"""The alarms an AI trader sets for itself (EXEC-AI-TRADER, the user 2026-12-28: "Alarm itu AI yang set. Bukan kita"): what one must be, how it reads in words, and which are in force with what became of
them. asset-indicator-worker judges them (src/alarm.ts), the engine rings them (engine/desk.py), the gateway takes them down (tools.py). The entry rule of a strategy is one of them, made from the strategy itself:
each coin it rings for is a signal, and the engine goes in. There is no most number of them (the user 2026-12-29: "Oke, hapus")."""
import json
from typing import Annotated, Literal

from pydantic import BaseModel, ConfigDict, Field

from .checks import LEAST_REWARD, PRICE, Refused, known, nearest, reward
from .reading import plain, seconds_of

MOST_CONDITIONS, MOST_WITHIN, MOST_OVER = 8, 100, 300
# asset-indicator-worker src/alarm.ts `stands`: a funding that stays at its usual rate for days gave more than twice the signals, by how one counts its equals (claude-7, 2026-12-30)
PERCENTILE = 'above 90: more than 90% of the others in the window are lower; below 10: fewer than 10% of them are lower or equal. So a value that many others equal, as funding at its usual rate, is neither; read_sheet shows it in the middle of its equals'
PRICES = ('close', 'open', 'high', 'low', 'volume')
SIDES = {'above': 'above', 'below': 'below', 'crosses_above': 'crosses above', 'crosses_below': 'crosses below'}

# the newest version of each name. strategy_version: an entry rule is the rule of that one; the alarm counts its own versions, and a strategy that stood without a rule at first is ahead of it (claude-1, 2026-12-30: "v2, padahal strateginya v3")
NEWEST = 'SELECT DISTINCT ON (name) *, tickers::text[] AS coins, (SELECT launched FROM ai_trader.strategy s WHERE s.strategy_id = alarm.strategy_id) AS launched, (SELECT launched_on FROM ai_trader.strategy s WHERE s.strategy_id = alarm.strategy_id) AS launched_on, (SELECT s.version FROM ai_trader.strategy s WHERE s.strategy_id = alarm.strategy_id) AS strategy_version FROM ai_trader.alarm WHERE trader = %s ORDER BY name, version DESC'
# a ring led to a trade when the call it was told in did: the decision came after that call and before the next one
RECORD = '''WITH led AS (SELECT (SELECT q.run_id FROM ai_trader.run q WHERE q.trader = t.trader AND q.state <> 'refused' AND q.called_at <= d.created_at ORDER BY q.called_at DESC LIMIT 1) AS run_id
    FROM ai_trader.trade t JOIN ai_trader.decision d USING (decision_id) WHERE t.trader = %s AND t.status <> 'not_entered' AND NOT d.by_edge)
    SELECT alarm_id, count(*) AS rings, max(at) AS last, (array_agg(array_to_string(tickers, ',') ORDER BY ring_id DESC))[1] AS last_coins, count(*) FILTER (WHERE run_id IN (SELECT run_id FROM led)
        OR ring_id IN (SELECT g.ring_id FROM ai_trader.signal g JOIN ai_trader.trade t USING (decision_id) WHERE t.status <> 'not_entered')) AS trades
    FROM ai_trader.alarm_ring WHERE alarm_id = ANY(%s) GROUP BY alarm_id'''
# the rings of an alarm, whichever version of it, that no trade came of, and what the price did in the 72 hours after (engine/study.py)
MISSED = RECORD.split('    SELECT alarm_id')[0] + '''    SELECT a.name, r.at, x.ticker::text AS ticker, x.h24_pct, x.h72_pct, x.high_pct, x.low_pct FROM ai_trader.ring_after x JOIN ai_trader.alarm_ring r USING (ring_id) JOIN ai_trader.alarm a USING (alarm_id)
    WHERE a.trader = %s AND a.name = ANY(%s) AND a.strategy_id IS NULL AND (r.run_id IS NULL OR r.run_id NOT IN (SELECT run_id FROM led WHERE run_id IS NOT NULL)) ORDER BY r.at DESC, x.ticker LIMIT 200'''
RUNG = 'SELECT DISTINCT alarm_id FROM ai_trader.alarm_ring WHERE alarm_id = ANY(%s)'


class Over(BaseModel):
    """A figure over its last candles, not at one."""
    model_config = ConfigDict(extra='forbid')
    how: Literal['change', 'change_pct', 'sum', 'mean', 'min', 'max', 'place'] = Field(description='change: since the candle n before; change_pct: the same in percent (the price 5% lower than 72 candles ago: change_pct, n 72, below -5); sum (of a flag: how often it was on), mean, min, max of the last n; place: where it stands between the lowest and the highest of the last n, 0 to 100 (the price: between the lowest low and '
                                                                                     'the highest high)')
    n: int = Field(ge=1, le=MOST_OVER, description='Candles, the one judged among them')


class Than(BaseModel):
    """Another figure of the same timeframe, of the same coin or of another, to compare with in place of a fixed level."""
    model_config = ConfigDict(extra='forbid')
    indicator: str = Field(description='The key of an indicator, or "price"')
    output: str | None = Field(None, description='Of price: close, open, high, low or volume')
    over: Over | None = None
    before: int = Field(0, ge=0, le=MOST_WITHIN, description='Read so many candles earlier. The highest high of the 18 candles before this one: price, high, over max 18, before 1')
    setup: bool = Field(False, description='true: read at the candle of the setup, for example its high; with before, so many candles before that one')
    ticker: str | None = Field(None, description='Of another coin, at the same moments. A coin weaker than BTC over three days: price, over change_pct 72, below, than price, over change_pct 72, ticker CRYPTO:BTC; with level -5, weaker by more than 5 points')


class Alternative(BaseModel):
    """A condition that counts in the place of another."""
    model_config = ConfigDict(extra='forbid', allow_inf_nan=False)
    indicator: str = Field(description='The key of an indicator from list_indicators, or "price"')
    output: str | None = Field(None, description='Which output of the indicator; not needed for an indicator with one output. Of price: close (none is the close), open, high, low or volume')
    compare: Literal['value', 'average', 'sd', 'percentile'] = Field('value', description='What stands beside the level: the value itself; the value against its own average (no level); how many standard deviations it is from its mean; '
                                                                                       'its percentile, 0 to 100 (' + PERCENTILE + '). The windows are fixed, read_sheet shows the same numbers in [ ]. '
                                                                                       'Of a price line (kind line: SMA, Bollinger, VWAP) the value is how far the price stands above (+) or below (-) it in %, never the line\'s own price: the price crossing the line is crosses_above 0. '
                                                                                       'Of a running sum (kind running or compound: OBV, CVD) it is the change over 20 candles')
    op: Literal['above', 'below', 'crosses_above', 'crosses_below']
    level: float | None = Field(None, description='Not given with average; for a price line in %, see compare. With than: added to that figure (RSI 3 above its lowest: level 3), none is 0')
    timeframe: str | None = Field(None, description='A longer timeframe than the alarm\'s, read at its last closed candle: a 4h trend beside a 5m trigger. A crossing there stays true until that timeframe\'s next close. None: the alarm\'s own')
    ticker: str | None = Field(None, description='Another coin to read, for example CRYPTO:BTC as a filter for every coin. None: the coin the alarm is judged for')
    over: Over | None = Field(None, description='Compare the figure over its last candles. With compare percentile or sd it stands beside its own past: longs liquidated, sum of 6 candles, percentile above 95 is an anomaly you count yourself. '
                                                 'With over or than a figure is taken as it stands: a price line is its own price, a running sum its sum')
    than: Than | None = Field(None, description='Compare with another figure in place of a fixed level')
    within: int | None = Field(None, ge=2, le=MOST_WITHIN, description='True when it held at any of this many last candles, this one among them. None: now')
    times: int | None = Field(None, ge=1, le=MOST_WITHIN, description='With within: at so many of them at least')


class Condition(Alternative):
    """One thing to be true at the close of a candle."""
    either: list[Alternative] = Field([], alias='or', max_length=MOST_CONDITIONS - 1, description='Others that count in its place: this one OR any of these. Two ways into one trade belong here and not in two strategies, which would both go in where both are true')


class Setup(BaseModel):
    """What had to be true first: every condition at one candle, on one of the candles before the one that comes next."""
    model_config = ConfigDict(extra='forbid')
    conditions: list[Condition] = Field(min_length=1, max_length=MOST_CONDITIONS - 1)
    within: int = Field(ge=1, le=MOST_WITHIN, description='How many candles before the next step it may have been')


Steps = Annotated[Setup | list[Setup] | None, Field(description='For "first this, then that". A pattern of more steps is a list, the oldest first: longs liquidated, then a bounce; its failure is then in conditions. than with setup reads the candle of the step just before. Several candles of its window may fit that step: the rule is true when it holds beside any one of them, not only the newest')]


class Level(BaseModel):
    """A line of an indicator on the price chart that a stop or a target stands at: a swing high or low, a VWAP, an average, a band. Read at the close the rule comes true at."""
    model_config = ConfigDict(extra='forbid', allow_inf_nan=False)
    indicator: str = Field(description='The key of an indicator whose output is a price line (kind line in list_indicators), for example alpha_price_structure_v2')
    output: str | None = Field(None, description='Which output of it, for example swing_high; not needed for an indicator with one output')
    timeframe: str | None = Field(None, description="Of which timeframe: yours to choose, shorter or longer than the rule's. None: the rule's own")
    gap_atr: float = Field(0, ge=0, le=20, description='How far from the line, in ATR(14) of the timeframe of the rule: a target so much before it, a stop so much behind it')


class Entry(BaseModel):
    """When a strategy goes in, as conditions EDGE judges itself at every close. The moment all of it is true EDGE goes in, once you have launched the strategy."""
    model_config = ConfigDict(extra='forbid', allow_inf_nan=False)
    side: Literal['long', 'short'] | None = None
    timeframe: str | None = Field(None, description='At whose closes it is judged: the shortest of its conditions')
    tickers: list[str] = Field([], max_length=100, description='The coins it trades; none: every coin')
    conditions: list[Condition] | None = Field(None, min_length=1, max_length=MOST_CONDITIONS, description=f'All of them true at one close: the whole rule, not an approach to it. At most {MOST_CONDITIONS}, those of setup and of or among them. None, for a strategy that has an entry rule: only what you give here changes (risk_pct alone, a stop, the coins), '
                                                                                                       'all else stays, the conditions too. To take a line (stop_at) or one_at_a_time away, give the rule whole')
    setup: Steps = None
    stop_atr: float | None = Field(None, gt=0, le=50, description='The stop, in ATR(14) of this timeframe from the price it goes in at. Where yours stands at a swing: its usual distance; the trade itself may have another')
    target_atr: float | None = Field(None, gt=0, le=200, description='The target, the same way')
    stop_at: Level | None = Field(None, description='The stop stands behind this line where that is nearer than stop_atr: a long behind the last swing low. stop_atr is then the farthest. A line on the wrong side of the price counts for nothing')
    target_at: Level | None = Field(None, description=f'The target stands before this line where that is nearer than target_atr: a long against the trend before the last swing high, a short against it before the last swing low. target_atr is then the farthest, and holds alone '
                                                      f'where the price has passed the line. When it leaves less than {LEAST_REWARD:g} times the stop, EDGE does not go in: the signal is written down (no_room) and followed as if the line were not there, so that you see what it kept you from')
    risk_pct: float | None = Field(None, gt=0, description='What a trade loses at its stop, percent of the balance: yours to choose by how strong its figures are. A position worth less than the least one (read_account) is raised to it. None: the least one')
    near_stop_pct: float | None = Field(None, ge=0, le=50, description='Call me when the price of a trade is so many % from its stop, wherever I move it to: yours to choose. None or 0: do not')
    near_target_pct: float | None = Field(None, ge=0, le=50, description='The same of its target')
    risks: dict[str, float] = Field({}, max_length=100, description='Another risk_pct for single coins, by ticker')
    one_at_a_time: Literal['strategy', 'coin'] | None = Field(None, description='Yours to choose. strategy: EDGE does not go in while a trade of this strategy is open on that coin; coin: while any trade of yours is. Such a signal is written down (held) and followed. None: it goes in each time the rule comes true anew, '
                                                                                'so positions may stack: test it the same way')
    # here for both forms: one took it in entry and the other refused it there (Claude 2, 7, 8 and 9, 2027-01-01)
    hold_hours: int | None = Field(None, ge=1, le=720, description='The longest it is held, in hours; none: the longest in read_account, or that of the version before')


class Enter(BaseModel):
    """An entry by an order that waits for its price, in place of going in at the next candle."""
    model_config = ConfigDict(extra='forbid', allow_inf_nan=False)
    line: Level | None = Field(None, description='The line it stands at, as it stood at the close (gap_atr is not used here). None: it is laid from the close itself')
    away_atr: float = Field(0, ge=-50, le=50, description='So many ATR(14) of the rule\'s timeframe above that line or close; below: negative. A short order half an ATR above the price: 0.5. For a price your owner names, how far it is from the price of now')
    within: int = Field(ge=1, le=300, description='For how many candles of the rule\'s timeframe it waits')


class Point(Entry):
    """One way of going in, exact enough to be counted: what the market looks like at that moment (conditions, setup), how it goes in, and the way out. Coins, risk and one_at_a_time are no part of it."""
    enter: Enter | None = Field(None, description='An order that waits. None: at the next candle')


class Reading(BaseModel):
    """One figure of an indicator."""
    model_config = ConfigDict(extra='forbid')
    indicator: str = Field(description='The key of an indicator from list_indicators, or "price" for the close')
    output: str | None = Field(None, description='Which output of the indicator; not needed for price or an indicator with one output')
    timeframe: str


class Watched(Reading):
    """One figure of a coin."""
    ticker: str


def one(c: Alternative, catalog, timeframe, coins):
    """the condition as it is stored, checked against the catalog, the alarm's timeframe and the coins that are read"""
    where_ = {}
    if c.timeframe is not None and c.timeframe != timeframe:
        known(c.timeframe, catalog['timeframes'], 'timeframe')
        if seconds_of(c.timeframe) < seconds_of(timeframe):
            raise Refused(f'An alarm is judged at the closes of its own timeframe, {timeframe}. A condition reads that one or a longer one, not {c.timeframe}: give the alarm the shortest timeframe of its conditions.')
        where_['timeframe'] = c.timeframe
    if c.ticker is not None:
        where_['ticker'] = known(c.ticker, coins, 'coin that is read')
    return {**figure(c, catalog), **where_}


def rule(conditions, setup, catalog, timeframe, coins):
    """(the conditions, the setup or None) as they are stored"""
    steps = [setup] if isinstance(setup, Setup) else setup or []                       # the oldest first
    each = [[*(x for c in cs for x in (c, *c.either))] for cs in (*(s.conditions for s in steps), conditions)]
    if (n := sum(map(len, each))) > MOST_CONDITIONS:
        raise Refused(f'{n} conditions, those of setup and of or among them: at most {MOST_CONDITIONS}.')
    for c in (c for cs in each for c in cs if c.than and c.than.ticker):
        known(c.than.ticker, coins, 'coin that is read')
    for k, cs in enumerate(each):
        if any(c.than and c.than.setup and (not k or c.timeframe not in (None, timeframe) or c.ticker) for c in cs):
            raise Refused('than with setup reads the candle of the step before: it needs one, and belongs to a condition of the same coin and timeframe.')

    def stored(cs):
        return [{**one(c, catalog, timeframe, coins), **({'or': [one(x, catalog, timeframe, coins) for x in c.either]} if c.either else {})} for c in cs]
    first = None
    for s in steps:                                         # each holds the one before it (asset-indicator-worker src/alarm.ts Setup)
        first = {'conditions': stored(s.conditions), 'within': s.within, **({'setup': first} if first else {})}
    return stored(conditions), first


def level(l: Level, catalog, timeframe):
    """a line a stop or a target stands at, as it is stored"""
    if l.indicator == PRICE:
        raise Refused('A stop or a target stands at a line of an indicator, not at the price.')
    item, output = taken(l, catalog)
    if next(o for o in item['outs'] if o['k'] == output)['kind'] != 'line':
        lines = ', '.join(o['k'] for o in item['outs'] if o['kind'] == 'line')
        raise Refused(f'{l.indicator}.{output} is not a price line, so nothing can stand at it.' + (f' Its lines: {lines}.' if lines else ' Lines are the outputs that are drawn on the price: swings, averages, bands.'))
    return {'indicator': l.indicator, 'output': output, 'timeframe': known(l.timeframe, catalog['timeframes'], 'timeframe') if l.timeframe else timeframe, **({'gap_atr': l.gap_atr} if l.gap_atr else {})}


def lines_of(e):
    """{'stop' or 'target': the line it stands at} of an entry rule"""
    return {kind: e[f'{kind}_at'] for kind in ('stop', 'target') if e.get(f'{kind}_at')}


def entry(e: Entry, catalog, coins, max_risk_pct, before=None):
    """the entry rule of a strategy as it is stored. `before`: that of the version before, of which only what is given changes where no conditions are"""
    if e.conditions is None:
        if not before:
            raise Refused('Give conditions: there is no entry rule of an earlier version to change.')
        e = e.model_copy()
        if e.setup or e.timeframe not in (None, before['timeframe']):
            raise Refused('setup and timeframe belong to the conditions: give those too, all of them.')
        for k, v in {**before, 'tickers': before['coins'] or []}.items():
            if k in Entry.model_fields and (k not in e.model_fields_set or getattr(e, k) is None):
                setattr(e, k, v)
        tf, conditions, setup = before['timeframe'], before['conditions'], before.get('setup')
    else:
        if missing := [k for k in ('side', 'timeframe', 'stop_atr', 'target_atr') if getattr(e, k) is None]:
            raise Refused(f'With conditions also give {", ".join(missing)}.')
        tf = known(e.timeframe, catalog['timeframes'], 'timeframe')
        conditions, setup = rule(e.conditions, e.setup, catalog, tf, coins)
    if None in (e.side, e.stop_atr, e.target_atr):
        raise Refused('An entry rule has a side, a stop_atr and a target_atr.')
    for t in e.tickers:
        known(t, coins, 'coin that is read')
    if round(reward(0, e.stop_atr, e.target_atr), 2) < LEAST_REWARD:
        raise Refused(f'Risk Reward is {e.target_atr / e.stop_atr:.2f}: the target is at least {LEAST_REWARD:g} times as far as the stop.')
    for t in e.risks:
        known(t, e.tickers or coins, 'coin of this rule')
    if any(not 0 < v <= max_risk_pct for v in (*([] if e.risk_pct is None else [e.risk_pct]), *e.risks.values())):
        raise Refused(f'A trade may lose at most {max_risk_pct:g}% of the balance at its stop.')
    return {'side': e.side, 'timeframe': tf, 'coins': list(dict.fromkeys(e.tickers)) or None, 'conditions': conditions, **({'setup': setup} if setup else {}), 'stop_atr': e.stop_atr, 'target_atr': e.target_atr,
            **{f'{kind}_at': l if isinstance(l, dict) else level(l, catalog, tf) for kind in ('stop', 'target') if (l := getattr(e, f'{kind}_at'))},
            **({'risk_pct': e.risk_pct} if e.risk_pct else {}), **({'risks': e.risks} if e.risks else {}), **{k: v for k in ('near_stop_pct', 'near_target_pct', 'one_at_a_time') if (v := getattr(e, k))}}


def point(p: Point, catalog, coins, max_risk_pct):
    """a point as it is stored: an entry rule for every coin, with the way in"""
    if p.conditions is None:
        raise Refused('Give conditions: what the market looks like at the moment it goes in, in figures.')
    e = {k: v for k, v in entry(p, catalog, coins, max_risk_pct).items() if k not in ('risk_pct', 'risks', 'near_stop_pct', 'near_target_pct', 'one_at_a_time')} | {'coins': None}
    if p.enter is None:
        return e
    if p.enter.line is None and not p.enter.away_atr:
        raise Refused('An order stands at a line, or so many ATR from the close (away_atr). To go in at the next candle leave enter out.')
    return {**e, 'enter': {**({'line': {k: v for k, v in level(p.enter.line, catalog, e['timeframe']).items() if k != 'gap_atr'}} if p.enter.line else {}), **({'away_atr': p.enter.away_atr} if p.enter.away_atr else {}), 'within': p.enter.within}}


def enter_said(e, catalog=None):
    """how it goes in: 'by an order at Long/Short Trap, average entry of the shorts, 0.5 ATR above it, which waits 16 candles'"""
    w = e.get('enter')
    if not w:
        return 'at the next candle'
    away = w.get('away_atr', 0)
    off = f'{abs(away):g} ATR {"above" if away > 0 else "below"} ' if away else ''
    return f'by an order {off or "at "}{named({**w["line"], "raw": True}, catalog) if w.get("line") else "the close"}, which waits {w["within"]} candle{"s" * (w["within"] > 1)}'


def written(e):
    """an entry rule in the form save_strategy takes, to be copied and changed"""
    steps, s = [], e.get('setup')
    while s:
        steps, s = [{k: v for k, v in s.items() if k != 'setup'}, *steps], s.get('setup')
    return {**{k: v for k, v in e.items() if k not in ('coins', 'setup')}, 'tickers': e['coins'] or [], **({'setup': steps} if steps else {})}


# the values of an entry rule beside its conditions, as a change of one is told
SINGLE = ('side', 'coins', 'stop_atr', 'target_atr', 'stop_at', 'target_at', 'risk_pct', 'risks', 'near_stop_pct', 'near_target_pct', 'one_at_a_time')


def changed(old, new):
    """'risk_pct 2 -> 1.5': what a new version of an entry rule changes beside its conditions"""
    said = lambda v: 'none' if v is None else f'{v:g}' if isinstance(v, (int, float)) else v if isinstance(v, str) else ', '.join(t.split(':')[1] for t in v) if isinstance(v, list) else json.dumps(v)    # noqa: E731
    return '; '.join(f'{"tickers" if k == "coins" else k} {said(old.get(k))} -> {said(new.get(k))}' for k in SINGLE if old.get(k) != new.get(k))


# what a test of a rule does not depend on: how much is risked, when its AI is called, whether a second position goes in beside one, on which coins it runs: a test tells each coin by itself, and one it was not tried on is told so
BESIDE_THE_TEST = ('coins', 'risk_pct', 'risks', 'near_stop_pct', 'near_target_pct', 'one_at_a_time')
# {coin: what it lacks} of every launched strategy (of one AI, or all: t NULL) with a coin that no longer meets the least figures by EDGE's newest count of its rule, also where that is the count of the version before with the same rule. A coin that was
# never counted is not among them. Whatever changes a count is covered by it, whether an indicator was mended (ERRORS M1929), older data were revised, or the strategy became worse
_RULE = "{0}.entry - ARRAY['" + "','".join(BESIDE_THE_TEST) + "']"
HELD_BACK = f'''SELECT s.strategy_id, s.trader, s.name, s.entry, s.hold_hours, r.short FROM (SELECT DISTINCT ON (trader, name) * FROM ai_trader.strategy WHERE %(t)s::text IS NULL OR trader = %(t)s ORDER BY trader, name, version DESC) s JOIN ai_trader.account a USING (trader)
    CROSS JOIN LATERAL (SELECT r.figures -> 'short' AS short FROM ai_trader.strategy v JOIN ai_trader.replay r USING (strategy_id) WHERE v.trader = s.trader AND v.name = s.name AND {_RULE.format("v")} = {_RULE.format("s")}
        AND v.hold_hours IS NOT DISTINCT FROM s.hold_hours AND r.figures ? 'short' ORDER BY v.version DESC LIMIT 1) r WHERE s.launched AND s.status = 'active' AND a.must_prove AND r.short <> '{{}}'::jsonb'''


def same_test(old, new):
    """whether what was tested of one entry rule is a test of the other"""
    rest = lambda e: {k: v for k, v in e.items() if k not in BESIDE_THE_TEST and v is not None}       # noqa: E731
    return bool(old and new) and rest(old) == rest(new)


# an extreme of a derivative (the user 2026-12-30: "wajib paling tidak mengikutsertakan 1 kondisi ekstrim on why it went in", "Angka ekstrim yang saya maksud adalah angka di indikator derivatif"): so far out at least
EXTREME_PCT, EXTREME_SD = 95, 2


def extreme(c, catalog):
    """whether a condition as it is stored asks for an extreme of a futures or spot figure: percentile 95 and above or 5 and below, 2 standard deviations or more, or as far as a mark of EDGE's own (asset-indicator-worker src/catalog.ts MARKS: a flag it raises
    itself, a figure that is counted in deviations already). What is an extreme comes from the catalog, so that a new indicator is known here without a change"""
    item, out = out_of(c, catalog)
    if not out or item['group'] != 'Contract' or c.get('than') or c['level'] is None:
        return False
    up, level = c['op'].endswith('above'), c['level']
    if c['compare'] != 'value':
        return c['compare'] == 'percentile' and (level >= EXTREME_PCT if up else level <= 100 - EXTREME_PCT) or c['compare'] == 'sd' and (level >= EXTREME_SD if up else level <= -EXTREME_SD)
    how = (c.get('over') or {}).get('how')
    if out['kind'] == 'flag':
        return up and level >= 0 and how in (None, 'sum', 'mean', 'max') and any(m['output'] == c['output'] for m in marks_of(c, catalog))
    return how is None and any(m['compare'] == 'value' and m['op'].endswith('above') == up and (level >= m['level'] if up else level <= m['level']) for m in marks_of(c, catalog) if m['output'] == c['output'])


def marks_of(c, catalog):
    return [m for m in catalog.get('marks', ()) if m['indicator'] == c['indicator']]


def extremes(e, catalog):
    """the conditions of an entry rule, those of what came before among them, that are such an extreme whichever way they come true: where others count in the place of one, each of them is"""
    steps, s = [], e
    while s:
        steps.append(s)
        s = s.get('setup')
    return [c for s in steps for c in s['conditions'] if all(extreme(x, catalog) for x in (c, *(c.get('or') or ())))]


def extreme_words(catalog):
    """what counts as one, for an AI"""
    own = []
    for m in catalog.get('marks', ()):
        item, out = out_of(m, catalog)
        if out and item['group'] == 'Contract' and m['compare'] == 'value':
            own.append(named(m, catalog) if out['kind'] == 'flag' else said(m, catalog))
    return f'a futures or spot figure (family "Contract") at percentile {EXTREME_PCT} and above or {100 - EXTREME_PCT} and below, or {EXTREME_SD} standard deviations or more from its mean' + (f', or one EDGE marks itself ({"; ".join(own)})' if own else '')


def alarm_of(name, e):
    """the alarm that is the entry rule of a strategy: it keeps no quiet (engine/desk.py ring)"""
    return {'alarm_id': 'new', 'name': name, 'coins': e['coins'], 'timeframe': e['timeframe'], 'match': 'all', 'conditions': e['conditions'], 'setup': e.get('setup'), 'quiet_minutes': 5, 'once': False,
            'reason': 'The entry rule of this strategy: when it rings, all of it is true.'}


def indicator(key, catalog):
    """the indicator of that key, for every tool that is given one"""
    item = next((x for x in catalog['indicators'] if x['key'] == key), None)
    if item is None:
        # by its key, its name, or an output that goes by the word given: what an AI guessed most (bb_bandwidth, relative_volume, dv_oi) is found so
        meant = nearest(key, {x['key']: f'{x["key"]} {x["name"]} {" ".join(o["k"] for o in x["outs"])}' for x in catalog['indicators']})
        raise Refused(f'{key!r} is not an indicator. ' + (f'Do you mean {", ".join(meant)}? ' if meant else '') + 'list_indicators without a name gives all of them; "price" is the close.')
    return item


def output_of(c, catalog):
    """(the indicator, which of its outputs) that is meant"""
    item = indicator(c.indicator, catalog)
    outs = [o['k'] for o in item['outs']]
    if not outs:
        raise Refused(f'{c.indicator} has no value per candle.')
    output = c.output or (outs[0] if len(outs) == 1 else None)
    if output is None:
        raise Refused(f'{c.indicator} has several outputs, name one: {", ".join(outs)}.')
    return item, known(output, outs, f'output of {c.indicator}')


def taken(r, catalog):
    """(the indicator, its output) of what a condition reads as it stands; the price has no indicator, and its close no name"""
    if r.indicator == PRICE:
        if r.output is not None and r.output not in PRICES:
            raise Refused(f'The price is its {", ".join(PRICES)}, not {r.output!r}.')
        return None, None if r.output == 'close' else r.output
    item, output = output_of(r, catalog)
    if next(o for o in item['outs'] if o['k'] == output).get('late'):
        raise Refused(f'{r.indicator}.{output} comes a day late: there is nothing to wait for.')
    return item, output


def figure(c: Alternative, catalog):
    """what a condition compares and with what"""
    item, output = taken(c, catalog)
    base, name = {'indicator': c.indicator, 'output': output, 'compare': c.compare, 'op': c.op, 'level': c.level}, c.indicator + (f'.{output}' if output else '')
    if c.times is not None and (c.within is None or c.times > c.within):
        raise Refused('times says at how many of the candles of within: give within, and not more than that.')
    base.update({k: v for k, v in (('within', c.within), ('times', c.times), ('over', c.over and c.over.model_dump())) if v is not None})
    if c.over is not None or c.than is not None:
        if c.compare != 'value' and c.than is not None:
            raise Refused(f'{name}: than compares the value, not its {c.compare}.')
        if any(o is not None and not o.how.startswith('change') and o.n < 2 for o in (c.over, c.than and c.than.over)):
            raise Refused(f'{name}: over reads at least 2 candles.')
        if c.than is None and (c.level is None) != (c.compare == 'average'):
            raise Refused(f'{name}: ' + ('its average is the level, so give none.' if c.compare == 'average' else 'give a level, or than.'))
        if c.compare == 'percentile' and not 0 <= c.level <= 100:
            raise Refused('A percentile is from 0 to 100.')
        if c.than is not None:
            base['than'] = {'indicator': c.than.indicator, 'output': taken(c.than, catalog)[1], **{k: v for k, v in (('over', c.than.over and c.than.over.model_dump()), ('before', c.than.before or None), ('setup', c.than.setup or None), ('ticker', c.than.ticker)) if v is not None}}
        return base
    if item is None:
        if c.compare != 'value' or c.level is None or c.level <= 0:
            raise Refused('The price is compared by its value, with a level above 0, or with than.')
        return base
    kind = next(o for o in item['outs'] if o['k'] == output)['kind']
    if c.compare != 'value' and kind in ('state', 'flag'):
        raise Refused(f'{name} is a {kind}: it has no average, deviation or percentile. Compare its value' + (' (1 is yes, 0 is no: above 0).' if kind == 'flag' else '.'))
    if (c.level is None) != (c.compare == 'average'):
        raise Refused(f'{name}: ' + ('its average is the level, so give none.' if c.compare == 'average' else f'give a level for {c.compare}.'))
    if kind == 'line' and c.compare == 'value' and abs(c.level) > 100:
        raise Refused(f'{name} is a price line: its value is how far the price stands from it in %, so a level of {plain(c.level)} means {plain(c.level)}%. For the price crossing the line give crosses_above 0 or crosses_below 0; '
                      'for a price of its own use the indicator "price".')
    if c.compare == 'percentile' and not 0 <= c.level <= 100:
        raise Refused('A percentile is from 0 to 100.')
    return base


# what is compared where it is not the figure itself (asset-indicator-worker src/relative.ts comparedOf)
MEASURED = {'line': ("the price's distance from it", '%'), 'compound': ('its change over 20 candles', '%'), 'running': ('its change over 20 candles', '')}


def out_of(c, catalog):
    item = next((x for x in (catalog or {}).get('indicators', []) if x['key'] == c['indicator']), None)
    return item, item and next((o for o in item['outs'] if o['k'] == c['output']), None)


OVER = {'change': 'its change over {} candles', 'change_pct': 'its change over {} candles in %', 'sum': 'the sum of {} candles', 'mean': 'the mean of {} candles', 'min': 'the lowest of {} candles', 'max': 'the highest of {} candles', 'place': 'its place between the lowest and the highest of {} candles, 0 to 100'}


def stands(c):
    """whether a condition takes its figure as it stands, not as a page compares it"""
    return bool(c.get('over') or c.get('than') or c['indicator'] == PRICE)


def named(c, catalog):
    """'Liquidations, longs liquidated': the indicator as the chart names it, with its output where it has several, and what is measured of it where that is not the figure itself"""
    over = f', {OVER[c["over"]["how"]].format(c["over"]["n"])}' if c.get('over') else ''
    place = (f' of {c["ticker"].split(":")[1]}' if c.get('ticker') else '') + (f' on {c["timeframe"]}' if c.get('timeframe') else '')
    if c['indicator'] == PRICE:
        return 'Price' + (f', {c["output"]}' if c.get('output') else '') + place + over
    item, out = out_of(c, catalog)
    if not out:
        return f'{c["indicator"]}.{c["output"]}{place}{over}'
    label = out['label'].split(' (')[0]
    name = item['name'] if len(item['outs']) == 1 or label == item['name'] else f'{item["name"]}, {label[0].lower() + label[1:] if label[1:2].islower() else label}'
    return name + place + (over or (f', {MEASURED[out["kind"]][0]}' if out['kind'] in MEASURED and not c.get('raw') and not stands(c) else ''))


def unit(c, catalog):
    if (c.get('over') or {}).get('how') == 'change_pct':
        return '%'
    _, out = out_of(c, catalog) if not stands(c) else (None, None)
    return MEASURED.get(out['kind'], ('', ''))[1] if out else ''


def said(c, catalog=None):
    """A condition in words: 'CVD Futures, taker buy minus sell, futures: below -2 standard deviations', 'Price: above Price, high, the highest of 6 candles, 1 candle before'"""
    level, t = '' if c['level'] is None else plain(c['level']), c.get('than')
    if t:
        n = t.get('before')
        back = f'{n} candle{"s" if n > 1 else ""} before' if n else ''
        right = named({**t, 'raw': True}, catalog) + (f' {back or "at"} the candle of the setup' if t.get('setup') else f', {back}' if n else '') + (f', {"plus" if c["level"] > 0 else "minus"} {plain(abs(c["level"]))}' if c['level'] else '')
    else:
        right = {'value': level + unit(c, catalog), 'average': 'its average', 'sd': f'{level} standard deviations', 'percentile': f'percentile {level}'}[c['compare']]
    w = c.get('within')
    return f'{named(c, catalog)}: {SIDES[c["op"]]} {right}' + (f' ({f"at {c["times"]} or more" if c.get("times", 1) > 1 else "at one"} of the last {w} candles)' if w else '') + ''.join(f', OR {said(x, catalog)}' for x in c.get('or') or [])


def which(c, by):
    """of a condition and those that count in its place, the one whose numbers are told (asset-indicator-worker Seen.by)"""
    return c['or'][by - 1] if by else {k: v for k, v in c.items() if k != 'or'}


def first_said(setup, catalog=None):
    """what came before, in words"""
    return f'first, on {"the candle" if setup["within"] == 1 else f"one of the {setup["within"]} candles"} before: {"; ".join(said(c, catalog) for c in setup["conditions"])}' + (f'; and before that {first_said(setup["setup"], catalog)}' if setup.get('setup') else '')


def level_said(e, kind, catalog=None):
    """where a stop or a target stands: '6 ATR, or 0.3 ATR before EDGE Price Structure V2, swing high on 1h where that is nearer'"""
    l = e.get(f'{kind}_at')
    return f'{e[f"{kind}_atr"]:g} ATR' + (f', or {f"{l["gap_atr"]:g} ATR " if l.get("gap_atr") else ""}{"behind" if kind == "stop" else "before"} {named({**l, "raw": True}, catalog)} where that is nearer' if l else '')


def rule_said(a, catalog=None, by=None):
    """every condition of an alarm or an entry rule in words, in the order the indicator service answers in; `by`: only the one of each that its numbers are of"""
    return [*(said(which(c, k) if by else c, catalog) for c, k in zip(a['conditions'], by or [0] * len(a['conditions']))), *([first_said(a['setup'], catalog)] if a.get('setup') else [])]


def number(c, v, catalog=None):
    """what a condition reads now: '+2.3 sd', 'p97'"""
    if v is None:
        return 'no reading'
    u = unit(c, catalog)
    return {'value': f'{"+" if u and v > 0 else ""}{plain(v)}{u}', 'average': f'{"+" if v > 0 else ""}{plain(v)}{u} from its average', 'sd': f'{v:+.1f} sd', 'percentile': f'p{v:.0f}'}[c['compare']]


def where(a):
    return f'{"every coin" if a["coins"] is None else ", ".join(t.split(":")[1] for t in a["coins"])}, {a["timeframe"]}'


def on_said(on, coins, held=None):
    """on which of its coins a launched strategy goes in, and on which its signals are only written down; `on` None: all of them; `held`: {coin: what it lacks} of those held back"""
    short, held = lambda ts: ', '.join(t.split(':')[1] for t in ts), {t: w for t, w in (held or {}).items() if t in (on or coins or held)}      # noqa: E731
    back = f', HELD BACK on {"; ".join(f"{t.split(":")[1]} ({", ".join(w)})" for t, w in held.items())}: by EDGE\'s newest count the least figures are no longer met there, and its signals are only written down until they are' if held else ''
    if on is None:
        return back
    left = [t for t in coins or [] if t not in on]
    return f' on {short(t for t in on if t not in held) or "no coin now"}' + (f', NOT on {short(left)} (the least figures are not met: signals only written down)' if left else '' if coins else ' only') + back


def goes_on(s, held, every):
    """the coins a launched strategy goes in on now, None: every one. `held`: those that are held back; `every`: all there are"""
    return [t for t in s['launched_on'] or (s['entry'] or {}).get('coins') or every if t not in held] if held else s['launched_on']


def for_worker(a, after=None):
    """as asset-indicator-worker reads one; `after`: every close since then is asked for, not the newest alone"""
    return {**({} if after is None else {'after': after}), 'id': str(a['alarm_id']), 'tickers': a['coins'], 'timeframe': a['timeframe'], 'match': a['match'], 'conditions': a['conditions'], **({'setup': a['setup']} if a.get('setup') else {})}


async def standing(ask, trader):
    """`ask(statement, args)` -> rows. The alarms that can ring; one that was to ring once is over when it has"""
    mine = [a for a in await ask(NEWEST, (trader,)) if a['status'] == 'active']
    once = [a['alarm_id'] for a in mine if a['once']]
    over = {r['alarm_id'] for r in await ask(RUNG, (once,))} if once else set()
    return sorted((a for a in mine if a['alarm_id'] not in over), key=lambda a: a['alarm_id'])


async def in_force(ask, trader):
    """the same, each with what became of it"""
    mine = await standing(ask, trader)
    record = {r['alarm_id']: r for r in await ask(RECORD, (trader, [a['alarm_id'] for a in mine]))} if mine else {}
    missed = {}
    for r in await ask(MISSED, (trader, trader, [a['name'] for a in mine])) if mine else ():
        missed.setdefault(r['name'], []).append(r)
    out = []
    for a in mine:
        r = record.get(a['alarm_id'], {})
        out.append({**a, 'rings': r.get('rings', 0), 'trades': r.get('trades', 0), 'last': r.get('last'), 'last_coins': r['last_coins'].split(',') if r else [], 'missed': missed.get(a['name'], [])})
    return out
