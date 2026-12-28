"""What a decision and a wake condition must be, before they are stored: checked against the indicator service's own catalog and prices, so nothing is listed here by hand. The words of a
refusal are for the AI: what is wrong and what would be right."""
from typing import Literal

from pydantic import BaseModel, Field

FEE_PCT = .1                                               # per side, fees and slippage, as the Strategy Monitor's paper trades (EXEC-STRATEGY-ENGINE E)
PRICE = 'price'


class Refused(Exception):
    pass


class Wake(BaseModel):
    """One condition under which you want to be called again, read at the close of each candle of its timeframe."""
    ticker: str = Field(description='The coin, for example CRYPTO:BTC')
    timeframe: str = Field(description='The timeframe of the candle, for example 1h')
    indicator: str = Field(description='The key of an indicator from list_indicators, or "price" for the close')
    output: str | None = Field(None, description='Which output of the indicator (list_indicators names them); not needed for price or an indicator with one output')
    of: Literal['value', 'percentile'] = Field('value', description='Compare the value itself, or its percentile in the coin\'s own last 30 days')
    op: Literal['above', 'below', 'crosses_above', 'crosses_below']
    level: float


def known(name, choices, what):
    if name not in choices:
        raise Refused(f'{name!r} is not a {what}. Known: {", ".join(choices)}.')
    return name


def one_wake(w: Wake, coins, catalog):
    known(w.ticker, coins, 'coin that is read')
    known(w.timeframe, catalog['timeframes'], 'timeframe')
    if w.indicator == PRICE:
        if w.of != 'value':
            raise Refused('The price has no percentile here: compare its value.')
        if w.level <= 0:
            raise Refused('A price level is above 0.')
        return {**w.model_dump(), 'output': None}
    item = next((x for x in catalog['indicators'] if x['key'] == w.indicator), None)
    if item is None:
        raise Refused(f'{w.indicator!r} is not an indicator. list_indicators names them; "price" is the close.')
    if not item['outs']:
        raise Refused(f'{w.indicator} has no value per candle to wait for.')
    names = [o['k'] for o in item['outs']]
    output = w.output or (names[0] if len(names) == 1 else None)
    if output is None:
        raise Refused(f'{w.indicator} has several outputs, name one: {", ".join(names)}.')
    known(output, names, f'output of {w.indicator}')
    if w.of == 'percentile' and not 0 <= w.level <= 100:
        raise Refused('A percentile is from 0 to 100.')
    return {**w.model_dump(), 'output': output}


def trade(action, side, strategy, stop, target, risk_pct, price, fresh, max_risk_pct):
    """An `open` that could be carried out as it stands. The size, the open positions and the day's loss are the engine's to judge (stage 3)."""
    if action != 'open':
        return
    if not fresh:
        raise Refused('The newest candles of this coin are late, so its price is not known. Nothing can be opened now: decide "wait".')
    missing = [n for n, v in (('side', side), ('strategy', strategy), ('stop', stop), ('risk_pct', risk_pct)) if v is None]
    if missing:
        raise Refused(f'To open a trade, also give: {", ".join(missing)}. A trade belongs to a strategy that is written down (save_strategy).')
    if strategy['status'] != 'active':
        raise Refused(f'{strategy["name"]} is retired. Save a new version of it first, or use another one.')
    long = side == 'long'
    if (stop < price) != long or stop == price:
        raise Refused(f'The price is {price}: the stop of a {side} is {"below" if long else "above"} it, not {stop}.')
    if target is not None and ((target > price) != long or target == price):
        raise Refused(f'The price is {price}: the target of a {side} is {"above" if long else "below"} it, not {target}.')
    if risk_pct > max_risk_pct:
        raise Refused(f'One trade may lose at most {max_risk_pct:g}% of the balance at its stop, not {risk_pct:g}%.')
    distance = 100 * abs(price - stop) / price
    if distance < 2 * FEE_PCT:
        raise Refused(f'The stop is {distance:.2f}% away and going in and out costs about {2 * FEE_PCT:g}%: the cost alone is more than the risk. Give it more room.')
