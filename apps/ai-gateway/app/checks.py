"""What a decision must be before it is stored: checked against the indicator service's own prices, so nothing is listed here by hand. The words of a refusal are for the AI: what is wrong and what
would be right. An alarm is checked in alarms.py."""

import difflib
import re

OWNER = 'Your owner asks for this call'                   # how the reasons of a call name its owner's words (engine/desk.py), and where the journal finds them again
TALKS = 'Your owner talks with you'                       # the same for a talk on the page: what is said there holds for the talk, it is no standing word
MOST_SAID, WAIT_MINUTES, WAIT_HEARD_S = 4000, 60, 180     # characters of one message; how long a session waits for the owner's next word (the user 2026-12-30: "Ok" to 60 minutes and 4,000); after this long without a sign of it, it waits no more


def seen(said):
    """what the owner had open on the page when they wrote (`said`: a row of ai_trader.said), as an AI reads it beside their words; empty: nothing"""
    return ''.join(f'open on their page: {a["said"]}' for a in (said.get('about') or [])[:1] if a.get('said'))


SEEKERS = {1: 'the start of the theme', 2: 'a new angle', 3: 'what follows'}                              # what each of the three looks at (ai_trader.account must_seek; asked of nobody since 2026-12-31)
HANDED = (('saw', 'What it saw'), ('positions', 'Open positions'), ('waiting_for', 'Waiting for'), ('ruled_out', 'Looked at and ruled out'))     # the parts of a handoff, as they are read
FEE_PCT = .1                                               # per side, fees and slippage, as the Strategy Monitor's paper trades (EXEC-STRATEGY-ENGINE E)
PRICE = 'price'
LEAST_REWARD = 1.2                                         # how far a target stands at least, in times the distance of its stop (the user 2026-12-29: "RR minimal 1.2 deh kau set"): here alone, for the gateway and the engine


# why a chance was left, in the words that can be counted
WHY_NOT = {'condition': 'a condition that matters was not true, or not any more', 'ran': 'the price had run already', 'late': 'seen too long after it came', 'against': 'evidence against it weighed more', 'unsure': 'waiting for one more confirmation',
           'same_bet': 'another position is the same bet', 'limit': 'a limit of the account or of its risk', 'other': 'the reasons say it'}                 # and by EDGE itself: not_launched, and those of BY_EDGE (engine/desk.py signals)
BY_EDGE = {'no_room': 'its target line stood too near', 'held': 'a position was open there (one_at_a_time)', 'edge_late': 'EDGE could not go in within 5 minutes of the close', 'not_new': 'the rule was true already at the candle before: no new signal'}
PLAN_ATR = 2.5, 3.0                                       # stop and target a chance is followed with where nobody named any


class Refused(Exception):
    pass


def nearest(name, choices):
    """the few a wrong name was most likely meant for, those with most of its words first. `choices`: the names, or {name: all it goes by}"""
    cut = lambda text: [w for w in re.split(r'[^a-z0-9]+', text.lower()) if len(w) > 1]      # noqa: E731
    asked, by = cut(name), choices if isinstance(choices, dict) else {c: c for c in choices}
    rated = sorted(((sum(any(w in v or len(v) > 2 and v in w for v in cut(text)) for w in asked), difflib.SequenceMatcher(None, name.lower(), c.lower()).ratio(), c) for c, text in by.items()), reverse=True)
    return [c for words, alike, c in rated if words or alike > .75][:5]


def known(name, choices, what):
    if name not in choices:
        near = nearest(name, choices) if len(choices) > 12 else []
        raise Refused(f'{name!r} is not a {what}. ' + (f'Do you mean {", ".join(near)}? ' if near else '') + f'Known: {", ".join(choices)}.')
    return name


def session(now, call):
    """One session of an AI at a time (the user 2026-12-30: "Beresin aja di 1 sesi"): whether the one that writes is the one at work. `now`: its newest call, and whether that handed over (store.call_now); `call`: the number the session gives,
    0 for one that its owner began by hand, which may write while no other is at work"""
    if now is None or now['over'] and call == 0:
        return
    if now['over']:
        raise Refused(f'Call {call} is over: it handed over, and nothing more is taken from its session. What is left to do goes to the next call. Stop here.')
    if call != now['run_id']:
        raise Refused(f'Call {now["run_id"]}, woken at {now["called_at"]:%H:%M} UTC, is at work, and one session of you works at a time. If you are the one it woke, give call {now["run_id"]}. If not, stop here and change nothing.')


def reward(price, stop, target):
    """Risk Reward: how many times as far as the stop the target stands"""
    return abs(target - price) / abs(price - stop)


def laid(e, price, atr, lines):
    """where an entry rule puts its stop and its target at this price -> ({'stop': its distance, 'target': its distance}, those of the two that stand at a line, whether that leaves room). A line (`lines`: {'stop': its price, 'target': its price}) is taken where it stands
    on the side of the price it belongs to and nearer than the distance in ATR; one that was passed, or is not known, counts for nothing. A stop is no nearer than what going in and out costs. Without room the target is the one in ATR: what was left is followed by that"""
    d, cost = 1 if e['side'] == 'long' else -1, price * 2 * FEE_PCT / 100
    wide = max(1, cost / (atr * e['stop_atr']))             # the target as many times farther, so that Risk Reward stays
    far, at = {'stop': atr * e['stop_atr'] * wide, 'target': atr * e['target_atr'] * wide}, []
    for kind, way in (('stop', -d), ('target', d)):
        line = lines.get(kind)
        away = way * (line - price) if line else 0
        gap = atr * (e.get(f'{kind}_at') or {}).get('gap_atr', 0)
        there = max(cost, away + gap) if kind == 'stop' else away - gap
        if away > 0 and there < far[kind]:
            if kind == 'target' and round(there / far['stop'], 2) < LEAST_REWARD:
                return far, at, False
            far[kind] = there
            at.append(kind)
    return far, at, True


HELD_MINUTES = 240                                          # with a position open its AI is called this long after its last handoff at the latest (the user 2026-12-30: "Pemeriksaan nggak apa-apa 4 jam")


def sought(h):
    """what the Seekers of a call brought, a line each; or why its research was left"""
    if h.get('research_skipped'):
        return [f'Research left this once: {h["research_skipped"]}']
    return [f'Seeker {r["seeker"]}, {SEEKERS[r["seeker"]]} ({r["tried"]:,} tried in {r["rounds"]} round{"s" * (r["rounds"] != 1)}): {r["idea"]} Best: {r["best"]} Why: {r["why"]} Next: {r["next"]}' for r in h.get('research') or []]


def proven(p, asked=False):
    """what a proof that a moved stop or target helps must be (the user 2026-12-30: "harus statistically proven menggeser TP/ SL dapat membantu trade"): cases like this one with the same time left, and a difference to leaving it that is above
    zero for sure. How many cases are enough is the AI's to judge, as for an entry; the 30 asked for until 2026-12-31 were never the user's ("Hapus batas minimal 30 kejadian untuk menggeser stop dan target"). -> its words, for the reasons. `asked`: its owner asked for the move, so the figures are told and hold nothing up"""
    lacks = ['changed it does no better than left as it is'] * (p.changed_r <= p.left_r) + ['the lower end of the 90% interval of the difference is not above 0'] * (p.low_r <= 0)
    if p.low_r > p.changed_r - p.left_r + .005:
        lacks.append(f'the lower end of the difference ({p.low_r:+.2f}) is above the difference itself ({p.changed_r - p.left_r:+.2f})')
    if lacks and not asked:
        raise Refused(f'Leave the stop and the target where they are: {"; ".join(lacks)}. Your owner asks that a move is proven to help. If the idea of the trade is over, close it and say why.')
    return f'Proof: {p.cases} cases like it with the same time left: left as it is {p.left_r:+.2f} R, changed {p.changed_r:+.2f} R; the difference is {p.low_r:+.2f} R at least (90%).'


def waits(t):
    """whether a trade is still an order: it waits for its price and is no position"""
    return t['status'] == 'entering' and t['enter_at'] is not None


def trade(action, side, strategy, stop, target, risk_pct, price, fresh, max_risk_pct):
    """An `open` that could be carried out as it stands. The size is the engine's to count."""
    if action != 'open':
        return
    if not fresh:
        raise Refused('The newest candles of this coin are late, so its price is not known. Nothing can be opened now.')
    missing = [n for n, v in (('side', side), ('strategy', strategy), ('stop', stop), ('target', target), ('risk_pct', risk_pct)) if v is None]
    if missing:
        raise Refused(f'To open a trade, also give: {", ".join(missing)}. A trade belongs to a strategy that is written down (save_strategy).')
    if strategy['status'] != 'active':
        raise Refused(f'{strategy["name"]} is retired. Save a new version of it first, or use another one.')
    long = side == 'long'
    if (stop < price) != long or stop == price:
        raise Refused(f'The price is {price}: the stop of a {side} is {"below" if long else "above"} it, not {stop}.')
    if (target > price) != long or target == price:
        raise Refused(f'The price is {price}: the target of a {side} is {"above" if long else "below"} it, not {target}.')
    if risk_pct > max_risk_pct:
        raise Refused(f'One trade may lose at most {max_risk_pct:g}% of the balance at its stop, not {risk_pct:g}%.')
    distance = 100 * abs(price - stop) / price
    if distance < 2 * FEE_PCT:
        raise Refused(f'The stop is {distance:.2f}% away and going in and out costs about {2 * FEE_PCT:g}%: the cost alone is more than the risk. Give it more room.')
    if round(reward(price, stop, target), 2) < LEAST_REWARD:
        raise Refused(f'Risk Reward is {reward(price, stop, target):.2f}: at {price} the target is {100 * abs(target - price) / price:.2f}% away and the stop {distance:.2f}%. It is at least {LEAST_REWARD:g}; there is no most. '
                      'Do not pull the stop closer for the sum.')
