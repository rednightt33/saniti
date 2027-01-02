"""The statistics of a strategy as EDGE counts them (engine/replay.py) beside those its AI counted. What is launched is judged by these, coin by coin (`proof`), and no trade waits for them. What goes in by itself goes by one thing
of them alone: a launched coin whose newest count no longer meets the least figures of the owner is held back until it does (the user 2026-12-31: "buat dan pasang pemeriksaan 20/80 harian"; `short`, alarms.HELD_BACK).

A count is [trades, won %, average win %, average loss %, a trade %, its 95% confidence interval from, to, profit factor], after costs; None where there are too few trades for it."""
import bisect
import math
from datetime import date, datetime, timezone

from . import edge_stat
from .edge_stat import LEAST_ABOVE, LEAST_CI, Z90, Z, above_zero, interval, student      # noqa: F401 - above_zero: cases.py and the page's words read it here

LEAST_GRID = 30                                             # trades below which stops and targets are not compared
DIFFER_PCT, DIFFER_LEAST = 10, 3                            # the two differ where the number of trades does by more than this and by at least so many: on the same candles the same rule goes in as often
SAME_HOURS = 24                                             # two entries on one coin and side this close together are told as the same trade (the user 2026-12-30: "Ok gas")
ANOTHER_PCT = .25                                           # as often, but a trade made this much more or less (percent of the position): at the middle of 43 that agree they are .01 apart, 5 are farther than .15
# the ways out every strategy is counted with beside its own, on the same entries: stops in ATR, targets in times the stop (the user 2026-12-30: a table EDGE counts for each strategy, so that an AI need not guess)
GRID = {'stops': [1, 1.5, 2, 3, 4], 'times': [1.2, 2, 3, 5]}
HEAD = 'EDGE also counts each by itself, on every candle it has: as live, in one 5-minute candle after the close and out on 5-minute candles, for as far back as it has those; before that in at the close itself, on the candles of the rule. What is launched is judged by EDGE\'s count, in R, and your own is there to find it with. EDGE\'s is made anew every day, and a launched coin that no longer meets the least figures of your owner by it is HELD BACK: its signals are only written down until it meets them again. Where the two differ, or EDGE could not count, say so in your handoff. Beside it, for you to weigh: what it made on the dates its first test had seen and on those outside of them, by whose result it was not picked (before them: older markets; since: what is new); and how much of it another AI goes in for too, so that two tests may be one proof.'


def count(net, z=Z):
    """the count of trades that made these percents (or R)"""
    n, won, lost = len(net), [v for v in net if v > 0], [v for v in net if v <= 0]
    if not n:
        return [0, *[None] * 7]
    mean = sum(net) / n
    wide = student(n - 1, z) * (sum((v - mean)**2 for v in net) / (n - 1) / n)**.5 if n >= LEAST_CI else None
    two = lambda v: None if v is None else round(v, 2)  # noqa: E731
    return [n, two(100 * len(won) / n), two(sum(won) / len(won)) if won else None, two(sum(lost) / len(lost)) if lost else None, two(mean), *([None, None] if wide is None else [two(mean - wide), two(mean + wide)]),
            two(sum(won) / -sum(lost)) if sum(lost) else None]


def sums(rows, net):
    """what the figures of a proof are made of, so that those of any coins can be put together: trades, their sum in R, the sum of its squares, and the percents won and lost"""
    r = [x[-1] for x in rows if x[-1] is not None]
    return [len(r), *(round(v, 4) for v in (sum(r), sum(x * x for x in r), sum(v for v in net if v > 0), -sum(v for v in net if v < 0)))]


# the least figures of its owner for what is new, asked of each coin by itself (the user 2026-12-31: "hanya coin2 yg lolos empat syarat dr strategi yg di tes, itulah yg eligible untuk di launch, for that coin"; "20 80"): an average above 0 with at least
# LEAST_ABOVE percent of its 90% interval above 0, in place of a lower end above 0 and a strength of 3. Better than without the signal stands on the AI's own tests: EDGE does not count it. A profit factor of 1.3 was asked for too until
# 2027-01-01 (the user: "C", positive and sure enough, without a profit factor: of 1,146 strategies on a coin 21 lacked it alone); it goes on being told.
# The figures and the judgement itself stand in edge_stat.py, the file the AIs test with: what they measure with is what decides (the user 2027-01-02: "AI harus tahu kriteria edge agar ketika dia craft strategy take into account bagaimana edge menilai")
# the same in words: every label, tool and page that speaks of them reads it here, and a test of an AI is judged by the same function (cases.weak). Until 2026-12-31 the label of a test had a rule of its own, a lower end above 0, and called met what a launch refused.
# A verdict is stored with its test, and what a coin lacks with its count: whoever changes these has both judged again (verification/ai_trader/judged/again.py)
LEAST_SAID = f'an average above 0 after costs, with at least {LEAST_ABOVE}% of its 90% confidence interval above 0 and at least {LEAST_CI} trades'


def proof(sums):
    """{trades, mean, low, high, above, factor} of the sums of one coin, in R after costs; above: the percent of the 90% interval that is above 0. None: it has none, for it was counted before there were any, or not at all"""
    if not sums:
        return None
    n, s, q, won, lost = sums
    return {**interval(n, s, q), 'factor': won / lost if lost else None}


def cut(v):
    """two decimals, never rounded up: a figure short of what is asked does not read as if it were there ("3.0, not 3", claude-8 2026-12-31)"""
    return math.floor(round(100 * v, 6)) / 100


def lacking(x):
    """what of a proof is short of the least figures: [(which of its figures, in words)]"""
    return [('trades', 'not counted there with these sums: have it counted again with count_entry')] if x is None else edge_stat.lacking(x)


def unproven(x):
    """what of a proof is short of the least figures, in words"""
    return [words for _, words in lacking(x)]


def whole(sums):
    """a strategy with all its coins counted together, and the coins that meet the least figures by themselves, as the page shows it. `sums`: {coin: its sums}; None: none is counted. What it is launched on is judged coin by coin and not by this"""
    parts = {t: v for t, v in sums.items() if v}
    if not parts:
        return None
    x, two = proof([sum(v) for v in zip(*parts.values())]), lambda v: None if v is None else round(v, 4)      # noqa: E731
    return {'trades': x['trades'], **{k: two(x[k]) for k in ('mean', 'above', 'factor')}, 'coins': len(parts), 'short': [k for k, _ in lacking(x)], 'lacks': unproven(x), 'met': [t for t, v in parts.items() if not unproven(proof(v))]}


def met_on(figures, coins=None):
    """the coins of a rule that meet the least figures by EDGE's count of it, each by itself. `figures`: as kept (None: not counted); `coins`: those of the rule, None: every one that was counted"""
    return [t for t, c in ((figures or {}).get('coins') or {}).items() if c.get('sums') and not unproven(proof(c['sums'])) and (not coins or t in coins)]


def each_said(figures, coins=None):
    """what a rule makes on each of its coins by EDGE's count, as short as it goes: the average in R and its trades. '' where it is not counted"""
    of = [(t, proof(c.get('sums'))) for t, c in ((figures or {}).get('coins') or {}).items() if not coins or t in coins]
    return ', '.join(f'{t.split(":")[1]} {p["mean"]:+.2f} R in {p["trades"]}' for t, p in of if p and p['mean'] is not None)


def proof_said(x):
    lacks = unproven(x)
    if x is None or x['low'] is None:
        return f'NOT MET: {lacks[0]}'
    figures = f'expectancy {cut(x["mean"]):+.2f} R after costs, its 90% interval {cut(x["low"]):+.2f} to {cut(x["high"]):+.2f} R, {math.floor(x["above"])}% of it above 0 (at least {LEAST_ABOVE}%); profit factor {"-" if x["factor"] is None else format(cut(x["factor"]), ".2f")}; {x["trades"]} trades'
    return f'NOT MET ({"; ".join(lacks)}): {figures}' if lacks else f'MET: {figures}'


def coins_said(proofs):
    """which coins meet the least figures and what the others lack. `proofs`: {coin: its proof}"""
    met, short = [t for t, x in proofs.items() if not unproven(x)], {t: unproven(x) for t, x in proofs.items() if unproven(x)}
    return f'MET on {", ".join(t.split(":")[1] for t in met) or "none"}.' + (f' NOT MET on {"; ".join(f"{t.split(":")[1]} ({', '.join(w)})" for t, w in short.items())}.' if short else '')


def grid_of(rows):
    """what each stop and target of GRID made of the same entries, in R after costs, and last what the rule's own did: [trades, won %, average win, average loss, average, the lower end of its 90% interval] each. `rows`: a trade each, None where it is not over"""
    if not rows:
        return None
    cells = [count([v for v in column if v is not None], Z90) for column in zip(*rows)]
    return {**GRID, 'cells': [[*c[:6]] for c in cells]}


def day_of(text):
    return datetime.combine(date.fromisoformat(text), datetime.min.time(), timezone.utc).timestamp()


def begins(frame, day=None):
    """where a past begins that is handed out from `day` on (none: the usual one), of a coin's frame of the indicator service; None: not known"""
    first, reach = (frame or {}).get('first'), ((frame or {}).get('reach') or {}).get('from')
    return first if not day or reach is None else max(day_of(day), reach)


def dates(handed, frames):
    """{coin: (from, to)} of the past a test was given. `handed`: its rows of ai_trader.call; `frames`: the coins' frames now, for those written down before where they began was"""
    out = {}
    for r in handed:
        q, ticker = r['asked'], r['asked'].get('ticker')
        a, z = q.get('begins') or begins(frames.get(ticker), q.get('from')), min(day_of(q['to']) + 86400, r['created_at'].timestamp()) if q.get('to') else r['created_at'].timestamp()
        if a is not None:
            was = out.get(ticker, (a, z))
            out[ticker] = min(was[0], a), max(was[1], z)
    return out


def usual(tickers, frames, until):
    """dates() of a test from before older data could be asked for: all of the usual past, up to when it was written down"""
    return {t: (a, until) for t in tickers if (a := begins(frames.get(t))) is not None}


def shorter(told, began, counted_at, now):
    """the coins whose past begins later in this count than in the one that stands, beyond what the days between them explain, in words; None: none does. Fewer trades then say nothing of the rule: when 2027 began the 15 minutes lost a quarter of a year, and coins whose rule
    was as good as the day before were held back for too few trades (the user 2027-01-02). `began`: {coin: since} of the count that stands, made at `counted_at`. A past of a fixed length moves on a day a day; one that stays shorter is taken as it is once as many days have gone by as it lost"""
    if not began:
        return None
    given, on = (now - counted_at).total_seconds() + 86400, lambda s: 'nowhere' if s is None else f'from {datetime.fromtimestamp(s, timezone.utc):%Y-%m-%d}'
    less = [(t, was, x['since']) for t, was in sorted(began.items()) if (x := told.get(t)) and 'error' not in x and (x['since'] is None or x['since'] - was > given)]
    return '; '.join(f'{t.split(":")[1]} {on(at)}, before {on(was)}' for t, was, at in less) or None


def figures(told, test, given, first=None, picked=None, before=None):
    """what ai_trader.replay and ai_trader.point keep. `picked`: when it was chosen (seconds): what came since is told apart, for only that proves anything.
    A coin's `r`: its average in R with its 90% interval. `told`: {coin: what the indicator service said of it: since, trades [[when, percent]], or error}; `test`: [number, rule] of the AI's own test of it, or None; `given`: dates()
    short: {coin: what it lacks of the least figures}. A coin that could not be counted this time stays as it was, `before`: a count that fails changes nothing"""
    good, coins = {t: x for t, x in told.items() if 'error' not in x}, {}
    same = {t: [v for at, v in x['trades'] if given[t][0] <= at < given[t][1]] for t, x in good.items() if t in given}
    own_r = lambda rows: count([r[-1] for r in rows if r[-1] is not None], Z90)[4:7]          # noqa: E731
    late = lambda x: [v for at, v in x['trades'] if picked is not None and at >= picked]      # noqa: E731
    for t, x in told.items():
        coins[t] = {'error': x['error'][:300]} if 'error' in x else {'since': x['since'], 'all': count([v for _, v in x['trades']]), 'r': own_r(x.get('grid') or ()), 'sums': sums(x.get('grid') or (), [v for _, v in x['trades']]), 'after': count(late(x)), **({'signals': x['signals']} if 'signals' in x else {}), **({'same': count(same[t]), 'from': int(max(given[t][0], x['since'] or 0))} if t in same else {})}
    short = {t: lacks for t, c in coins.items() if (lacks := unproven(proof(c['sums'])) if 'grid' in told[t] else (before or {}).get(t))}
    began = [x['since'] for x in good.values() if x['since']]
    # the dates its first test had seen, and those outside of them: a rule picked on dates it won on proves nothing there (the user 2026-12-30, "point 2 catat saya setuju"). A coin that test did not have is outside altogether
    seen = first and {'tests': first['tests']}              # None: it was never tested; without in and out: nobody wrote down what the test read
    if first and first['given']:
        split = {True: [], False: []}
        for t, x in good.items():
            a, z = first['given'].get(t, (0, 0))
            for at, v in x['trades']:
                split[a <= at < z].append(v)
        seen = {'tests': first['tests'], 'changed': first['changed'], 'in': count(split[True]), 'out': count(split[False]), 'from': int(min(a for a, _ in first['given'].values())), 'to': int(max(z for _, z in first['given'].values()))}
    # fine: from when on a trade was followed on 5-minute candles, as live
    return {'at': {t: [int(at) for at, _ in x['trades']] for t, x in good.items()}, 'fine': min((x['fine'] for x in good.values() if x.get('fine')), default=None), 'first': seen, 'test': test, 'coins': coins, 'since': min(began, default=None), 'all': count([v for x in good.values() for _, v in x['trades']]),
            'picked': picked, 'after': count([v for x in good.values() for v in late(x)]), 'r': own_r([r for x in good.values() for r in x.get('grid') or ()]), 'sums': [sum(v) for v in zip(*(c['sums'] for c in coins.values() if 'sums' in c))], 'short': short, **({'signals': sum(x['signals'] for x in good.values())} if any('signals' in x for x in good.values()) else {}),
            'grid': grid_of([r for x in good.values() for r in x.get('grid') or ()]), **({'same': count([v for x in same.values() for v in x]), 'from': min(c['from'] for c in coins.values() if 'from' in c)} if same else {})}


def differ(edge, own):
    """whether two numbers of trades on the same dates are not the same way of going in"""
    return abs(edge - own) >= DIFFER_LEAST and abs(edge - own) > DIFFER_PCT / 100 * max(edge, own)


def beside(f, own):
    """the figures with what the AI's own test said put beside them. `own`: its rows of ai_trader.experiment_coin -> what the page shows. differ: None where the two cannot be compared"""
    said = {r['ticker']: [r['trades'], r['win_rate_pct'], r['average_net_pct']] for r in own}
    both = [t for t, c in f['coins'].items() if 'same' in c and t in said]
    pair = lambda edge, mine: {'edge': edge, 'own': mine, 'differ': differ(edge, mine)}  # noqa: E731
    trades = sum(v[0] for v in said.values())
    whole = lambda i: sum(v[0] * v[i] for v in said.values() if v[i] is not None) / trades if trades else None  # noqa: E731
    match = pair(sum(f['coins'][t]['same'][0] for t in both), sum(said[t][0] for t in both)) if both else None
    if match:
        net = lambda rows: sum(n * v for n, v in rows if v is not None) / max(1, sum(n for n, v in rows if v is not None))       # noqa: E731
        match.update(nets=[net([(f['coins'][t]['same'][0], f['coins'][t]['same'][4]) for t in both]), net([(said[t][0], said[t][2]) for t in both])], apart=[t for t in both if differ(f['coins'][t]['same'][0], said[t][0])])
        match['other'] = not match['differ'] and abs(match['nets'][0] - match['nets'][1]) > ANOTHER_PCT
    return {**{k: v for k, v in f.items() if k != 'at'}, 'sides': sides(f), 'own': [trades, whole(1), whole(2)] if said else None, 'match': match,
            'coins': {t: {**c, 'own': said.get(t), 'match': pair(c['same'][0], said[t][0]) if t in both else None} for t, c in f['coins'].items()}}


def shared(mine, others):
    """how much of what a strategy goes in for another AI goes in for too: the same coin and side, at most SAME_HOURS apart. `mine`: {'side', 'at': {coin: [when]}}; `others`: the same with trader and name -> (percent of its trades, [(trader,
    name, percent)] the most alike first); None: it has no trade"""
    every, alike, all_of = SAME_HOURS * 3600, [], set()
    total = sum(map(len, mine['at'].values()))
    for o in others:
        if o['side'] != mine['side']:
            continue
        hit = set()
        for t, times in mine['at'].items():
            there = o['at'].get(t) or []
            for w in times:
                i = bisect.bisect_left(there, w - every)
                if i < len(there) and there[i] <= w + every:
                    hit.add((t, w))
        if hit:
            alike.append((o['trader'], o['name'], 100 * len(hit) / total))
            all_of |= hit
    return (100 * len(all_of) / total, sorted(alike, key=lambda x: -x[2])) if total else None


def sides(f):
    """of the trades outside of the dates its first test had seen: [how many before them, how many since, how many on coins or days between that it left out]; None: nothing is outside, or nobody knows"""
    s, times = f.get('first') or {}, [w for x in (f.get('at') or {}).values() for w in x]
    if not times or not s.get('out') or not s['out'][0]:
        return None
    early, late = sum(w < s['from'] for w in times), sum(w >= s['to'] for w in times)
    return [early, late, s['out'][0] - early - late]


def outside_said(f):
    """those of 2020 stood there as if a strategy had become worse since (Claude 5, 2027-01-01)"""
    day = lambda w: f'{datetime.fromtimestamp(w, timezone.utc):%d %b %Y}'          # noqa: E731
    if not (x := f.get('sides')):
        return ''
    return f', {x[0]} of them before {day(f["first"]["from"])} and {x[1]} since {day(f["first"]["to"])}' + (f', {x[2]} on coins or days between that it left out' if x[2] > 0 else '')


def more_said(f, same):
    """what is told beside the count, for its AI to weigh; nothing is held back by it"""
    out, few = '', lambda c: f'{c[0]} trades, {c[4]:+.2f}% a trade' if c[0] > 1 else f'1 trade, {c[4]:+.2f}%' if c[0] else 'none yet'         # noqa: E731
    if s := f.get('first'):
        out += f' Dates its first test ({", ".join(map(str, s["tests"]))}) had seen: {few(s["in"])}; dates outside of them: {few(s["out"])}{outside_said(f)}' + (' (its rule was changed since)' if s['changed'] else '') + '.' if 'in' in s else ' Which dates its first test had seen is not known.'
    if same:
        out += f' Also gone in for by a launched strategy of another AI: {same[0]:.0f}% of its trades' + (f' ({", ".join(f"{t} {n} {p:.0f}%" for t, n, p in same[1][:3])})' if same[1] else '') + '.'
    return out


def count_said(c):
    n, won, win, loss, net, low, high, factor = c
    if not n:
        return 'no trade'
    # each only where there is one: too few trades have no interval, one that never lost has no loss and no profit factor
    more = [words.format(*v) for words, v in (('95% CI {:+.2f} to {:+.2f}', (low, high)), ('profit factor {:g}', (factor,)), ('average win {:+.2f}%', (win,)), ('average loss {:+.2f}%', (loss,))) if None not in v]
    return f'{n} trade{"s" * (n > 1)}, {won:.0f}% won, {net:+.2f}% a trade' + (f' ({", ".join(more)})' if more else '')


def times_said(c):
    """'3.1x': how many times the average loss the average win is"""
    return f'{c[2] / -c[3]:.1f}x' if c[2] is not None and c[3] else 'no loss' if c[2] is not None else 'no win'


def cell_said(c):
    return f'{c[4]:+.2f} R a trade, {c[1]:.0f}% won, average win {times_said(c)} the average loss' + (f', {c[5]:+.2f} R at least (90%)' if c[5] is not None else '')


def best_of(g):
    """the cell whose average is the highest for sure, and which it is; None: too few trades to compare"""
    rated = [(c[5], i) for i, c in enumerate(g['cells'][:-1]) if c[0] >= LEAST_GRID and c[5] is not None]
    return max(rated)[1] if rated else None


def grid_said(g, whole=False):
    """what other stops and targets would have made of the same entries"""
    if not g or not g['cells'][-1][0]:
        return ''
    own, best, many = g['cells'][-1], best_of(g), len(g['cells']) - 1
    place = lambda i: f'stop {g["stops"][i // len(g["times"])]:g} ATR, target {g["times"][i % len(g["times"])]:g} times that'      # noqa: E731
    out = f' Its way out: {cell_said(own)}.' + (f' Best of {many} stops and targets on the same entries: {place(best)}: {cell_said(g["cells"][best])}' + ('. The best of many looks better than it is: test it as an experiment' if whole else '') + '.' if best is not None else f' Fewer than {LEAST_GRID} trades: too few to compare stops and targets.')
    if whole:
        out += '\nEvery stop and target on the same entries, in R after costs: the average a trade (won %, average win in times the average loss); * its lower end (90%) is above 0'
        for i, stop in enumerate(g['stops']):
            row = g['cells'][i * len(g['times']):(i + 1) * len(g['times'])]
            out += f'\n- stop {stop:g} ATR: ' + ', '.join(f'target {n:g}x {c[4]:+.2f}{"*" * bool(c[5] is not None and c[5] > 0)} ({c[1]:.0f}%, {times_said(c)})' if c[0] else f'target {n:g}x no trade' for n, c in zip(g['times'], row))
    return out


def match_said(b):
    """how the two counts stand to each other, in words"""
    m = b.get('match')
    if not m:
        return ' Not compared with your test: the dates of its data are not known.' if b.get('own') else ''
    # by what each trade made too: a rule that lost as often as another won was "the same" (audit 2026-12-30)
    (edge, own), away = m['nets'], abs(m['nets'][0] - m['nets'][1])
    words = '. THEY DIFFER' if m['differ'] else f'. {"" if m["edge"] == m["own"] else "NEARLY "}AS OFTEN, WITH ANOTHER RESULT' if m['other'] else ': the same' if m['edge'] == m['own'] and away < .05 else ': nearly the same'
    where = ', '.join(f'{t.split(":")[1]} {b["coins"][t]["same"][0]} for {b["coins"][t]["own"][0]}' for t in m['apart'])
    return f' On the data you fetched for your test {b["test"][0]} it goes in {m["edge"]} times ({edge:+.2f}% a trade), you counted {m["own"]} ({own:+.2f}%){words}{f", but not on {where}" if where and not m["differ"] else f", most on {where}" if where else ""}.'


def shape_said(c, r):
    """a count with what makes it: '24 cases, 33% won (35% needed to break even), average win +3.49%, average loss -1.87% (1.9x), profit factor 0.93, -0.09% a trade (-0.11 R, 90% interval -0.55 to +0.33)'"""
    n, won, win, loss, net, _, _, factor = c
    if not n:
        return 'no case'
    need = f' ({100 * -loss / (win - loss):.0f}% needed to break even)' if win and loss else ''
    return (f'{n} case{"s" * (n > 1)}, {won:.0f}% won{need}' + (f', average win {win:+.2f}%' if win is not None else '') + (f', average loss {loss:+.2f}%' if loss is not None else '') + (f' ({times_said(c)})' if win and loss else '')
            + (f', profit factor {factor:g}' if factor is not None else '') + f', {net:+.2f}% a trade' + (f' ({r[0]:+.2f} R' + (f', 90% interval {r[1]:+.2f} to {r[2]:+.2f}' if r[1] is not None else '') + ')' if r and r[0] is not None else ''))


def point_said(p, ticker=None):
    """what EDGE counted of a point, its own coin first. `p`: a row of ai_trader.point"""
    f, t = p['figures'], ticker or p['ticker']
    if f is None:
        return f'could not be counted: {p["wrong"]}' if p['wrong'] else 'is being counted'
    own, many = f['coins'].get(t), sum('error' not in c for c in f['coins'].values())
    reached = lambda x: f' It came true {x["signals"]} times; the others are orders that were not reached, or came while a trade of it was open on the coin.' if x.get('signals') is not None else ''        # noqa: E731
    out = f'{t.split(":")[1]}: ' + ('not read' if own is None else f'could not be counted ({own["error"]})' if 'error' in own else f'{shape_said(own["all"], own["r"])}.{reached(own)}')
    out += f'\nAll {many} coins together: {shape_said(f["all"], f["r"])}.{reached(f)}'
    if f['after'][0]:
        out += f'\nSince it was picked: {shape_said(f["after"], None)}.'
    return out + (f'\nNot whole: {p["wrong"]}' if p['wrong'] else '')


def said(row, own=(), same=None, coins=False):
    """the line of a strategy in the journal of its AI. Whatever is wrong with it costs this line and not the journal: it is the memory of an AI (audit 2026-12-30: a count of one trade closed it)"""
    try:
        return line_of(row, own, coins, same)
    except Exception as e:  # noqa: BLE001
        return f'EDGE\'s own count could not be shown ({type(e).__name__}).'


def line_of(row, own, coins=False, same=None):
    """`coins`: each coin by itself too. `row`: of ai_trader.replay, None: not counted yet"""
    if not row or row['figures'] is None:
        return f'EDGE could not count it: {row["wrong"]}' if row else 'EDGE has not counted it yet.'
    b = beside(row['figures'], own)
    line = f'Counted by EDGE: {count_said(b["all"])}.{match_said(b)}{grid_said(b.get("grid"), coins)}{more_said(b, same)}'
    if coins:
        line += ''.join(f'\n- {t.split(":")[1]}: ' + (f'could not be counted: {c["error"]}' if 'error' in c else f'{count_said(c["all"])}' + (f'; on the data you fetched for your test {c["match"]["edge"]} trades, you counted {c["match"]["own"]}' if c['match'] else '')) for t, c in b['coins'].items())
    less = row['figures'].get('less')
    return line + (f' The newest count could be judged on less of the past ({less}) and is not used: this one stands, and no coin is held back for it.' if less else '') + (f' Its last count was not whole: {row["wrong"]}' if row['wrong'] and not coins else '')
