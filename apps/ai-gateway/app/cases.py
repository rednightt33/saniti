"""What the AI traders learn from (EXEC-AI-TRADER, the user 2026-12-29): a test written down coin by coin ("setiap coin ada strateginya masing2"), and every trade that ended as a case ("perlu ada pemantauan yang gagal,
kenapa gagal ... dijadikan case study, trading ideas"). What a trade was measured at is the engine's (engine/study.py); why it ended so is the AI's own judgement; what follows from it, an idea or something to avoid, is read
by every AI trader. All of it is told, nothing here refuses a trade."""
import math
from collections import defaultdict
from statistics import NormalDist, median
from typing import Literal

from pydantic import BaseModel, ConfigDict, Field

from . import alarms, replayed
from .checks import Refused
from .reading import plain

CAUSES = {'as_planned': 'it went as the idea said', 'luck': 'it won for another reason than the idea', 'direction': 'the direction was wrong', 'stop_too_near': 'right in the end, the stop stood too near', 'target_too_far': 'it went the right way and turned before the target',
          'market': 'the whole market moved together', 'too_late': 'most of the move was over at the entry', 'other': 'another reason'}
# two groups are compared once each has this many trades; what stands out must be rarer than CHANCE
LEAST, CHANCE, SHOWN = 8, .01, 12
MOVED = 25                                                 # and one that went this many places between the entry and the exit has changed
# what the owner calls passed: the least figures a launch asks for (replayed.unproven), read from what the AI reports of its test, and better than without the signal (the user 2026-12-31: "Ok", to one rule for the label and the launch)
TWO = f'{replayed.LEAST_SAID}; and more than without the signal'
WANTED = 2                                                  # what the owner looks for: an average win so many times the average loss. An aim, no condition (2026-12-30)
ODD = 5                                                    # a reading in the outer 5% on either side of its own 30 days was unusual


class CoinResult(BaseModel):
    """How a test ended on one coin, after costs: in R, which it is judged by as a launch is, and in percent. figures() of edge_stat.py, the calculator register_experiment gives, makes the whole of it."""
    model_config = ConfigDict(extra='forbid', allow_inf_nan=False)
    ticker: str
    trades: int = Field(ge=0)
    average_r: float | None = Field(None, ge=-1000, le=1000, description='The average in R: what each trade made after costs, divided by what it would have lost at its stop, costs included. Needed when there were trades')
    ci_low_r: float | None = Field(None, ge=-1000, le=1000, description='The lower end of the 90% confidence interval of average_r. Needed from 5 trades on')
    without_signal_r: float | None = Field(None, ge=-1000, le=1000, description='The average in R of going in without the signal, at every candle, on the same coin over the same time, with the same stop, target and time')
    win_rate_pct: float | None = Field(None, ge=0, le=100, description='Needed when there were trades')
    average_net_pct: float | None = Field(None, ge=-100, le=1000, description='Needed when there were trades')
    without_signal_pct: float | None = Field(None, ge=-100, le=1000, description='The average of going in without the signal, on the same coin over the same time')
    average_win_pct: float | None = Field(None, ge=0, le=1000, description='The average of the trades that won. Needed when some did')
    average_loss_pct: float | None = Field(None, ge=-100, le=0, description='The average of the trades that did not, 0 or below. Needed when some did not')
    ci_low_pct: float | None = Field(None, ge=-1000, le=1000, description='The lower end of the 90% confidence interval of average_net_pct: the average minus t(95%, trades - 1) standard errors, 1.70 at 30 trades and 1.65 at many. Trades that ran at the same time are not independent: say so in the note where there are many')


class RuleResult(BaseModel):
    """How one rule of the test ended, over all of its data."""
    model_config = ConfigDict(extra='forbid')
    rule: str = Field(pattern=r'^\S(.{0,38}\S)?$', description='Its name, as the rules of the experiment call it: "A", "with BTC"')
    coins: list[CoinResult] = Field(min_length=1, max_length=50, description='Every coin of the experiment by itself')


class Stand(BaseModel):
    """A test a strategy stands on."""
    model_config = ConfigDict(extra='forbid')
    experiment: int
    rule: str | None = Field(None, description='The name of its rule there; needed when that experiment tested several')


IN_R = ('give average_r, without_signal_r and, from 5 trades on, ci_low_r: a launch is judged in R and no longer in percent, and so is a test. R is what a trade made after costs, divided by what it would have lost at its stop, costs included. '
        'figures() of edge_stat.py, EDGE\'s calculator, gives the whole row from your trades.')


def checked(results, tickers):
    """every rule under a name of its own, with every coin of the test once and its figures where it traded"""
    if len({r.rule for r in results}) < len(results):
        raise Refused('Give every rule a name of its own.')
    for r in results:
        given = [c.ticker for c in r.coins]
        missing, other = [t for t in tickers if t not in given], [t for t in given if t not in tickers]
        if missing or other or len(set(given)) < len(given):
            raise Refused(f'Rule {r.rule}: give one result for each coin of the experiment: {", ".join(tickers)}.' + (f' Missing: {", ".join(missing)}.' if missing else '') + (f' Not in it: {", ".join(other)}.' if other else ''))
        for c in r.coins:
            if (c.trades > 0) != (c.win_rate_pct is not None) or (c.trades > 0) != (c.average_net_pct is not None):
                raise Refused(f'Rule {r.rule}, {c.ticker}: {"with trades it needs win_rate_pct and average_net_pct" if c.trades else "without a trade it has no win_rate_pct and no average_net_pct"}.')
            missing = [k for k, some in (('average_win_pct', c.win_rate_pct), ('average_loss_pct', c.win_rate_pct is not None and 100 - c.win_rate_pct)) if some and getattr(c, k) is None]
            if missing:
                raise Refused(f'Rule {r.rule}, {c.ticker}: give {" and ".join(missing)} too. Your owner looks for an average win of {WANTED} times the average loss or more, so every test says both.')
            if c.trades and (c.average_r is None or c.trades >= replayed.LEAST_CI and c.ci_low_r is None):
                raise Refused(f'Rule {r.rule}, {c.ticker}: {IN_R}')
            for low, mean in ((c.ci_low_pct, c.average_net_pct), (c.ci_low_r, c.average_r)):
                if c.trades and low is not None and low > mean:
                    raise Refused(f'Rule {r.rule}, {c.ticker}: the lower end of the interval ({low:g}) is above the average ({mean:g}).')
    return results


def rule_of(e, name):
    """the name under which the test of a strategy is kept; '' for one from before rules had names. A result that belongs to another rule must not follow a strategy (the user 2026-12-29)"""
    names = [n for n in e['named'] or () if n]
    if not names and name:
        raise Refused(f'Experiment {e["experiment_id"]} is from before rules had names: leave rule out.')
    if names and name is None and len(names) > 1 or name and name not in names:
        raise Refused(f'Experiment {e["experiment_id"]} tested {", ".join(names)}: say in rule which of them this strategy uses.')
    return name or (names[0] if names else '')


def in_r(r):
    """whether a test told of a coin in R, as EDGE judges a launch (the user 2027-01-02)"""
    return r.get('average_r') is not None


def gain(r):
    """what a trade made on average, and what going in without the signal did: in R, or in percent where a test told nothing else"""
    return (r['average_r'], r['without_signal_r']) if in_r(r) else (r['average_net_pct'], r['without_signal_pct'])


def measured(r):
    """the figures of a test on one coin as replayed.unproven reads those EDGE counts, in R like them; a test from before 2027-01-02 told percent alone. low None: too few trades, or not told; factor None: it never lost, or not told"""
    n, net, low = r['trades'], gain(r)[0], r['ci_low_r' if in_r(r) else 'ci_low_pct'] if r['trades'] >= replayed.LEAST_CI else None
    won, lost = (r['win_rate_pct'] or 0) * (r['average_win_pct'] or 0), (100 - (r['win_rate_pct'] or 0)) * -(r['average_loss_pct'] or 0)
    return {'trades': n, 'mean': net, 'low': low, 'above': None if low is None else replayed.above_zero(net, low), 'factor': won / lost if lost else None}


def weak(r):
    """which of the owner's two figures a rule lacks on a coin, by the very rule a launch is judged by"""
    if not r['trades']:
        return ['no trade']
    (net, other), unit = gain(r), 'r' if in_r(r) else 'pct'
    asked = [w if r[f'ci_low_{unit}'] is not None or r['trades'] < replayed.LEAST_CI else f'ci_low_{unit} is not known: count it from the same trades again' for w in replayed.unproven(measured(r))]
    return asked + ([f'without_signal_{unit} is not given'] if other is None else ['no better than without the signal'] * (net <= other))


def near(r):
    """a rule that gained on a coin and lacks one of the two"""
    return bool(r['trades']) and gain(r)[0] > 0 and len(weak(r)) == 1


def judged(r):
    """the verdict of a rule on a coin, by the owner's two figures and nothing else (2026-12-29: "Jangan kamu kasih kondisi yang saya nggak pernah setuju"): supported, all of them hold; rejected, it lost or did no better than
    without the signal; unclear, anything between"""
    if not weak(r):
        return 'supported'
    net, other = gain(r)
    return 'rejected' if r['trades'] and (net <= 0 or other is not None and net <= other) else 'unclear'


def verdict_of(c):
    return judged(c.model_dump())


def overall(results):
    """the verdict of a test as a whole: supported where a rule holds on a coin; else unclear while a rule gained over its coins together"""
    if any(verdict_of(c) == 'supported' for r in results for c in r.coins):
        return 'supported'
    return 'unclear' if any(sum(c.trades * gain(c.model_dump())[0] for c in r.coins if c.trades) > 0 for r in results) else 'rejected'


def holds_on(verdict, holds, pairs):
    """the verdict in words. A test counts as supported when one rule holds on one coin; of many tried some do by chance, so it is said of how many (the user 2026-12-30: "lolos di 3 dari 33 kombinasi"). `pairs`: rules times coins; none of them
    are kept of the oldest tests"""
    return f'the two figures hold on {holds} of {pairs} (a rule on a coin)' if pairs else verdict


def payoff(rows):
    """how many times the average loss the average win is, over all these coins (a dict each); None: not known, or it never lost"""
    won = lost = gain = loss = 0
    for r in rows:
        if r['trades'] and (r.get('average_win_pct') is not None or r.get('average_loss_pct') is not None):
            w = r['trades'] * r['win_rate_pct'] / 100
            won, lost, gain, loss = won + w, lost + r['trades'] - w, gain + w * (r['average_win_pct'] or 0), loss + (r['trades'] - w) * (r['average_loss_pct'] or 0)
    return gain / won / (-loss / lost) if won and lost and loss else None


def odd_sum(c):
    """where the average is not what the win rate, the average win and the average loss of a coin give: one of the four is wrong"""
    if not c['trades'] or None in (c['win_rate_pct'], c['average_net_pct']) or c['average_win_pct'] is None and c['average_loss_pct'] is None:
        return None
    share = c['win_rate_pct'] / 100
    gives = share * (c['average_win_pct'] or 0) + (1 - share) * (c['average_loss_pct'] or 0)
    return gives if abs(gives - c['average_net_pct']) > .1 + .02 * ((c['average_win_pct'] or 0) - (c['average_loss_pct'] or 0)) else None


def together(coins):
    """(trades, win rate, average) of all coins, each trade counted once"""
    n = sum(c.trades for c in coins)
    return (n, *(sum(c.trades * getattr(c, k) for c in coins if c.trades) / n if n else None for k in ('win_rate_pct', 'average_net_pct')))


def signed(v, digits=2):
    return f'{v:+.{digits}f}%'


def said(r):
    """what a trade made on average, in R and in percent; of a test from before 2027-01-02 in percent alone"""
    return f'{r["average_r"]:+.2f} R ({signed(r["average_net_pct"])})' if in_r(r) else signed(r['average_net_pct'])


UNNAMED = '(That test is from before rules had names: where it held several, the figures may be another rule\'s.)'


def one_coin(r):
    return f'{short(r["ticker"])} {said(r)} a trade in {r["trades"]}' if r['trades'] else f'{short(r["ticker"])} no trade'


def short(ticker):
    return ticker.split(':')[1]


def per_coin(tests, traded, coins=None):
    """what a strategy did on each coin it runs on (`coins`, None: every coin), in the tests of its own rule and in the trades of all its versions. The other coins of its tests are only counted: named here they were read as its own (audit 2026-12-30)"""
    every, others, tests = tests, [r for r in tests if coins and r['ticker'] not in coins], [r for r in tests if not coins or r['ticker'] in coins]
    out, names = [], ', '.join(dict.fromkeys(r['rule'] for r in tests if r['rule']))
    for verdict, words in (('supported', 'held on'), ('rejected', 'lost, or did no better than without the signal, on'), ('unclear', 'unclear on')):
        those = [one_coin(r) for r in tests if r['verdict'] == verdict]
        if those:
            out.append(f'{words} {", ".join(those)}')
    said = f'Tested coin by coin{" as " + names if names else ""}: {"; ".join(out)}.' if out else 'Never tested coin by coin.'
    if any(not r['rule'] for r in tests):
        said += f' {UNNAMED}'
    if others:
        n, net = sum(r['trades'] for r in every), sum(r['trades'] * r['average_net_pct'] for r in every if r['average_net_pct'] is not None)
        said += f' On {len(others)} other coin{"s" * (len(others) > 1)} of that test it does not run on, {sum(r["verdict"] == "supported" for r in others)} held' + (f'; over all {len(every)} coins together {signed(net / n)} a trade in {n}' if n else '') + '.'
    done, now = [r for r in traded if r['trades']], [n for r in traded for n in r.get('open') or []]
    if done:
        said += ' Traded, all versions: ' + ', '.join(f'{short(r["ticker"])} {r["trades"]}, {r["average_r"]:+.2f} R a trade' for r in done) + '.'
    return said + (f' Open: trade {", ".join(map(str, now))}.' if now else '')


# ---- a trade as a case

def named(key, tf, catalog):
    indicator, output = key.rsplit('.', 1)
    return alarms.named({'indicator': indicator, 'output': output, 'timeframe': tf, 'ticker': None}, catalog)


def reading(x):
    """a reading as it was kept (engine/study.py)"""
    if 'on' in x:
        return 'on' if x['on'] else 'off'
    return f'{plain(x["v"], 5)}' + (f' (p{x["pct"]:.0f})' if x.get('pct') is not None else '')


def given(frames, catalog):
    """of what was kept, the timeframes the AI traders are given (worker.py catalog)"""
    return frames if catalog is None else {tf: f for tf, f in frames.items() if tf in catalog['timeframes']}


def flat(frames):
    return {(tf, k): x for tf, f in frames.items() for k, x in f.items()}


def way_text(t, moments):
    """what the price did between the entry and the exit and in the 72 hours after, and the other coins beside it"""
    out, e, a = [], moments.get('exit', {}).get('way'), moments.get('after')
    if e:
        out.append(f'Between entry and exit, {e["hours"]:.1f} hours: at best {e["best_r"]:+.2f} R, at worst {e["worst_r"]:+.2f} R.'
                   + (f' {short(t["ticker"])} moved {signed(e["coin_pct"], 1)}, the middle of the other coins {signed(e["others_pct"], 1)}, BTC {signed(e["btc_pct"], 1)}.' if None not in (e['coin_pct'], e['others_pct'], e['btc_pct']) else ''))
    if a:
        out.append('After the exit: ' + ', '.join(f'{h} h later {signed(a[f"h{h}"], 1)}' for h in (24, 48, 72) if a.get(f'h{h}') is not None) + f'. From the entry it still came to {a["best_r"]:+.2f} R at best and {a["worst_r"]:+.2f} R at worst.'
                   + (f' The target was reached {a["target_hours"]:.0f} hours after the exit.' if a.get('target_hours') is not None else ''))
    return ' '.join(out) or 'EDGE has not measured it yet.'


def ended(t, ends):
    """how a trade ended; one its AI closed, whether the strategy asked for it"""
    return ends[t['ended_by']] + ({True: ', by its rules', False: ', outside its rules'}.get(t['by_rule'], '') if t['ended_by'] == 'ai' else '')


def head(t):
    return f'Trade {t["trade_id"]}, {t["trader"]}: {t["side"]} {t["ticker"]} by {t["name"]} v{t["version"]}, {t["result_r"]:+.2f} R'


def lesson_text(n):
    return f'{CAUSES[n["cause"]]}. {n["text"]}'


def case_text(t, moments, lessons, catalog, ends):
    """one trade whole"""
    out = [f'# {head(t)}\nIn at {plain(t["entry"], 8)} on {t["entry_at"]:%d %b %H:%M} UTC, first stop {plain(t["first_stop"], 8)}, target {plain(t["target"], 8) if t["target"] else "none"}, out at {plain(t["exit"], 8)} on {t["ended_at"]:%d %b %H:%M}: {ended(t, ends)}.',
           f'Why it was opened: {t["reasons"]}', way_text(t, moments)]
    was, then = (flat(given(moments.get(m, {}).get('frames', {}), catalog)) for m in ('entry', 'exit'))
    odd = sorted(((abs(x['pct'] - 50), k) for k, x in was.items() if x.get('pct') is not None and not ODD < x['pct'] < 100 - ODD), reverse=True)
    if odd:
        out.append(f'# Unusual at the entry (in the outer {ODD}% of the coin\'s own 30 days; p: the percentile there, p0 the lowest: of a figure that is written below zero, longs liquidated or shorts closed, p0 is the largest and p100 almost none)\n' + '\n'.join(f'- {named(k, tf, catalog)}: {reading(was[tf, k])}' for _, (tf, k) in odd[:40]))
    moved = sorted(((abs(then[k]['pct'] - x['pct']), k) for k, x in was.items() if x.get('pct') is not None and then.get(k, {}).get('pct') is not None and abs(then[k]['pct'] - x['pct']) >= MOVED), reverse=True)
    if moved:
        out.append('# What changed most until the exit\n' + '\n'.join(f'- {named(k, tf, catalog)}: {reading(was[tf, k])} to {reading(then[tf, k])}' for _, (tf, k) in moved[:15]))
    if lessons:
        out.append('# What was learned\n' + '\n'.join(f'- {n["trader"]}, {n["created_at"]:%d %b}: {lesson_text(n)}' for n in lessons))
    return '\n\n'.join(out)


def told_apart(won, lost):
    """every reading at the entry whose place in the coin's own 30 days differed between the trades that won and those that lost (Mann-Whitney) -> (how many were compared, [(p, how often a winner stood higher, key, medians)])"""
    sides, out, n = [defaultdict(list), defaultdict(list)], [], 0
    for by, group in zip(sides, (won, lost)):
        for frames in group:
            for k, x in flat(frames).items():
                v = x.get('pct') if 'on' not in x else 100. * x['on']
                if v is not None:
                    by[k].append(v)
    for k, a in sides[0].items():
        b = sides[1].get(k, [])
        if len(a) < LEAST or len(b) < LEAST:
            continue
        n += 1
        both, higher, ties = sorted(a + b), sum((x > y) + (x == y) / 2 for x in a for y in b) / (len(a) * len(b)), 0
        i = 0
        while i < len(both):                               # equal values say less: a flag that is mostly off
            j = i
            while j < len(both) and both[j] == both[i]:
                j += 1
            ties, i = ties + (j - i) ** 3 - (j - i), j
        m = len(both)
        spread = math.sqrt((m + 1 - ties / (m * (m - 1))) / (12 * len(a) * len(b)))
        if spread:
            out.append((2 * NormalDist().cdf(-abs(higher - .5) / spread), higher, k, median(a), median(b)))
    return n, sorted(out)


def compared_text(cases, catalog):
    """winners against losers over every AI trader, with how much of it chance alone would show"""
    # a high reading that carried a long hurts a short: the two are never mixed
    return '\n\n'.join(compared_side(side, [c for c in cases if c['side'] == side], catalog) for side in ('long', 'short'))


def compared_side(side, cases, catalog):
    won, lost = ([given(c['frames'], catalog) for c in cases if c['frames'] and (c['result_r'] > 0) == w] for w in (True, False))
    title = f'# Winners against losers at the entry, the {side}s of all AI traders: {len(won)} won, {len(lost)} lost'
    if len(won) < LEAST or len(lost) < LEAST:
        return f'{title}\nToo few to compare: it begins at {LEAST} of each.'
    n, found = told_apart(won, lost)
    out = [f'- {named(k, tf, catalog)}: middle of the winners p{a:.0f}, of the losers p{b:.0f}' for p, _, (tf, k), a, b in found if p < CHANCE][:SHOWN]
    return (f'{title}\n{n} readings were compared; about {n * CHANCE:.0f} would differ this much by chance alone, and {sum(p < CHANCE for p, *_ in found)} do. Many of them move together. It is where to look for an idea, not a proof: test it on each coin.\n'
            + ('\n'.join(out) or 'None stands out.'))


def cases_text(cases, catalog, most):
    """all of it: what the losses had in common in the AIs' own words, winners against losers, and the newest cases"""
    count = defaultdict(lambda: [0, 0.])
    for c in cases:
        if c['cause']:
            count[c['cause']][0] += 1
            count[c['cause']][1] += c['result_r']
    out = ['# Why the trades ended as they did\n' + ('\n'.join(f'- {CAUSES[k]}: {n} trades, {r:+.2f} R together' for k, (n, r) in sorted(count.items(), key=lambda x: -x[1][0])) or 'Nobody has said yet.'), compared_text(cases, catalog)]
    rows, used = [], 0
    for c in cases:
        r = f'- {head(c)}. {way_text(c, c["moments"])}' + (f' Learned: {lesson_text(c)}' if c['cause'] else '')
        used += len(r)
        if used > most:
            break
        rows.append(r)
    return '\n\n'.join([*out, '# The newest cases, all AI traders (read_cases with a number: one of them whole)\n' + ('\n'.join(rows) or 'No trade has ended yet.')])
