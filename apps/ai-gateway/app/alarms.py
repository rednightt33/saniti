"""The alarms an AI trader sets for itself (EXEC-AI-TRADER, the user 2026-12-28: "Alarm itu AI yang set. Bukan kita"): what one must be, how it reads in words, and which are in force with what became of
them. asset-indicator-worker judges them (src/alarm.ts), the engine rings them (engine/desk.py), the gateway takes them down (tools.py)."""
from typing import Literal

from pydantic import BaseModel, ConfigDict, Field

from .checks import PRICE, Refused, known
from .reading import plain, seconds_of

MOST, MOST_CONDITIONS = 10, 6
SIDES = {'above': 'above', 'below': 'below', 'crosses_above': 'crosses above', 'crosses_below': 'crosses below'}

# the newest version of each name
NEWEST = 'SELECT DISTINCT ON (name) *, tickers::text[] AS coins FROM ai_trader.alarm WHERE trader = %s ORDER BY name, version DESC'
# a ring led to a trade when the call it was told in did: the decision came after that call and before the next one
RECORD = '''WITH led AS (SELECT (SELECT q.run_id FROM ai_trader.run q WHERE q.trader = t.trader AND q.state <> 'refused' AND q.called_at <= d.created_at ORDER BY q.called_at DESC LIMIT 1) AS run_id
    FROM ai_trader.trade t JOIN ai_trader.decision d USING (decision_id) WHERE t.trader = %s AND t.status <> 'not_entered')
    SELECT alarm_id, count(*) AS rings, max(at) AS last, (array_agg(array_to_string(tickers, ',') ORDER BY ring_id DESC))[1] AS last_coins, count(*) FILTER (WHERE run_id IN (SELECT run_id FROM led)) AS trades
    FROM ai_trader.alarm_ring WHERE alarm_id = ANY(%s) GROUP BY alarm_id'''
# the rings of an alarm, whichever version of it, that no trade came of, and what the price did in the 72 hours after (engine/study.py)
MISSED = RECORD.split('    SELECT alarm_id')[0] + '''    SELECT a.name, r.at, x.ticker::text AS ticker, x.h24_pct, x.h72_pct, x.high_pct, x.low_pct FROM ai_trader.ring_after x JOIN ai_trader.alarm_ring r USING (ring_id) JOIN ai_trader.alarm a USING (alarm_id)
    WHERE a.trader = %s AND a.name = ANY(%s) AND (r.run_id IS NULL OR r.run_id NOT IN (SELECT run_id FROM led WHERE run_id IS NOT NULL)) ORDER BY r.at DESC, x.ticker LIMIT 200'''
RUNG = 'SELECT DISTINCT alarm_id FROM ai_trader.alarm_ring WHERE alarm_id = ANY(%s)'


class Condition(BaseModel):
    """One thing to be true at the close of a candle."""
    model_config = ConfigDict(extra='forbid', allow_inf_nan=False)
    indicator: str = Field(description='The key of an indicator from list_indicators, or "price" for the close')
    output: str | None = Field(None, description='Which output of the indicator; not needed for price or an indicator with one output')
    compare: Literal['value', 'average', 'sd', 'percentile'] = Field('value', description='What stands beside the level: the value itself; the value against its own average (no level); how many standard deviations it is from its mean; '
                                                                                       'its percentile, 0 to 100. The windows are fixed, read_sheet shows the same numbers in [ ]. '
                                                                                       'Of a price line (kind line: SMA, Bollinger, VWAP) the value is how far the price stands above (+) or below (-) it in %, never the line\'s own price: the price crossing the line is crosses_above 0. '
                                                                                       'Of a running sum (kind running or compound: OBV, CVD) it is the change over 20 candles')
    op: Literal['above', 'below', 'crosses_above', 'crosses_below']
    level: float | None = Field(None, description='Not given with average; for a price line in %, see compare')
    timeframe: str | None = Field(None, description='A longer timeframe than the alarm\'s, read at its last closed candle: a 4h trend beside a 5m trigger. A crossing there stays true until that timeframe\'s next close. None: the alarm\'s own')
    ticker: str | None = Field(None, description='Another coin to read, for example CRYPTO:BTC as a filter for every coin. None: the coin the alarm is judged for')


class Reading(BaseModel):
    """One figure of an indicator."""
    model_config = ConfigDict(extra='forbid')
    indicator: str = Field(description='The key of an indicator from list_indicators, or "price" for the close')
    output: str | None = Field(None, description='Which output of the indicator; not needed for price or an indicator with one output')
    timeframe: str


class Watched(Reading):
    """One figure of a coin."""
    ticker: str


def one(c: Condition, catalog, timeframe, coins):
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


def output_of(c, catalog):
    """(the indicator, which of its outputs) that is meant"""
    item = next((x for x in catalog['indicators'] if x['key'] == c.indicator), None)
    if item is None:
        raise Refused(f'{c.indicator!r} is not an indicator. list_indicators names them; "price" is the close.')
    outs = [o['k'] for o in item['outs']]
    if not outs:
        raise Refused(f'{c.indicator} has no value per candle.')
    output = c.output or (outs[0] if len(outs) == 1 else None)
    if output is None:
        raise Refused(f'{c.indicator} has several outputs, name one: {", ".join(outs)}.')
    return item, known(output, outs, f'output of {c.indicator}')


def figure(c: Condition, catalog):
    """what a condition compares and with what"""
    base = c.model_dump(exclude={'timeframe', 'ticker'})
    if c.indicator == PRICE:
        if c.compare != 'value' or c.level is None or c.level <= 0:
            raise Refused('The price is compared by its value, with a level above 0.')
        return {**base, 'output': None}
    item, output = output_of(c, catalog)
    outs = {o['k']: o for o in item['outs']}
    if outs[output].get('late'):
        raise Refused(f'{c.indicator}.{output} comes a day late: there is nothing to wait for.')
    if c.compare != 'value' and outs[output]['kind'] in ('state', 'flag'):
        raise Refused(f'{c.indicator}.{output} is a {outs[output]["kind"]}: it has no average, deviation or percentile. Compare its value' + (' (1 is yes, 0 is no: above 0).' if outs[output]['kind'] == 'flag' else '.'))
    if (c.level is None) != (c.compare == 'average'):
        raise Refused(f'{c.indicator}.{output}: ' + ('its average is the level, so give none.' if c.compare == 'average' else f'give a level for {c.compare}.'))
    if outs[output]['kind'] == 'line' and c.compare == 'value' and abs(c.level) > 100:
        raise Refused(f'{c.indicator}.{output} is a price line: its value is how far the price stands from it in %, so a level of {plain(c.level)} means {plain(c.level)}%. For the price crossing the line give crosses_above 0 or crosses_below 0; '
                      'for a price of its own use the indicator "price".')
    if c.compare == 'percentile' and not 0 <= c.level <= 100:
        raise Refused('A percentile is from 0 to 100.')
    return {**base, 'output': output}


# what is compared where it is not the figure itself (asset-indicator-worker src/relative.ts comparedOf)
MEASURED = {'line': ("the price's distance from it", '%'), 'compound': ('its change over 20 candles', '%'), 'running': ('its change over 20 candles', '')}


def out_of(c, catalog):
    item = next((x for x in (catalog or {}).get('indicators', []) if x['key'] == c['indicator']), None)
    return item, item and next((o for o in item['outs'] if o['k'] == c['output']), None)


def named(c, catalog):
    """'Liquidations, longs liquidated': the indicator as the chart names it, with its output where it has several, and what is measured of it where that is not the figure itself"""
    place = (f' of {c["ticker"].split(":")[1]}' if c.get('ticker') else '') + (f' on {c["timeframe"]}' if c.get('timeframe') else '')
    if c['indicator'] == PRICE:
        return 'Price' + place
    item, out = out_of(c, catalog)
    if not out:
        return f'{c["indicator"]}.{c["output"]}{place}'
    label = out['label'].split(' (')[0]
    name = item['name'] if len(item['outs']) == 1 or label == item['name'] else f'{item["name"]}, {label[0].lower() + label[1:] if label[1:2].islower() else label}'
    return name + place + (f', {MEASURED[out["kind"]][0]}' if out['kind'] in MEASURED else '')


def unit(c, catalog):
    _, out = out_of(c, catalog) if c['indicator'] != PRICE else (None, None)
    return MEASURED.get(out['kind'], ('', ''))[1] if out else ''


def said(c, catalog=None):
    """A condition in words: 'CVD Futures, taker buy minus sell, futures: below -2 standard deviations'"""
    level = '' if c['level'] is None else plain(c['level'])
    beside = {'value': level + unit(c, catalog), 'average': 'its average', 'sd': f'{level} standard deviations', 'percentile': f'percentile {level}'}[c['compare']]
    return f'{named(c, catalog)}: {SIDES[c["op"]]} {beside}'


def number(c, v, catalog=None):
    """what a condition reads now: '+2.3 sd', 'p97'"""
    if v is None:
        return 'no reading'
    u = unit(c, catalog)
    return {'value': f'{"+" if u and v > 0 else ""}{plain(v)}{u}', 'average': f'{"+" if v > 0 else ""}{plain(v)}{u} from its average', 'sd': f'{v:+.1f} sd', 'percentile': f'p{v:.0f}'}[c['compare']]


def where(a):
    return f'{"every coin" if a["coins"] is None else ", ".join(t.split(":")[1] for t in a["coins"])}, {a["timeframe"]}'


def for_worker(a, after=None):
    """as asset-indicator-worker reads one; `after`: every close since then is asked for, not the newest alone"""
    return {**({} if after is None else {'after': after}), 'id': str(a['alarm_id']), 'tickers': a['coins'], 'timeframe': a['timeframe'], 'match': a['match'], 'conditions': a['conditions']}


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
