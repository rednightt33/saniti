"""The statistics of a strategy as EDGE counts them (engine/replay.py) beside those its AI counted. The AI's own count is the main one and no trade is held back because of these (the user 2026-12-30): what opens, follows or closes
a trade reads none of it.

A count is [trades, won %, average win %, average loss %, a trade %, its 95% confidence interval from, to, profit factor], after costs; None where there are too few trades for it."""
import bisect
from datetime import date, datetime, timezone

LEAST_CI = 5                                                # trades below which no confidence interval is given
DIFFER_PCT, DIFFER_LEAST = 10, 3                            # the two differ where the number of trades does by more than this and by at least so many: on the same candles the same rule goes in as often
SAME_HOURS = 24                                             # two entries on one coin and side this close together are told as the same trade (the user 2026-12-30: "Ok gas")
ANOTHER_PCT = .25                                           # as often, but a trade made this much more or less (percent of the position): at the middle of 43 that agree they are .01 apart, 5 are farther than .15
Z = 1.959964
HEAD = 'EDGE also counts each by itself, on every candle it has: as live, in one 5-minute candle after the close and out on 5-minute candles, for as far back as it has those; before that in at the close itself, on the candles of the rule. Your own count is the main one: no trade is held back because of EDGE\'s. Where the two differ, or EDGE could not count, say so in your handoff. Beside it, for you to weigh: what it made on the dates its first test had seen and on those outside of them, by whose result it was not picked; and how much of it another AI goes in for too, so that two tests may be one proof.'


def t95(n):
    """the 97.5th percentile of Student's t with n degrees of freedom (Cornish-Fisher; within .01 from n = 4 on)"""
    z = Z
    return z + (z**3 + z) / (4 * n) + (5 * z**5 + 16 * z**3 + 3 * z) / (96 * n**2) + (3 * z**7 + 19 * z**5 + 17 * z**3 - 15 * z) / (384 * n**3)


def count(net):
    """the count of trades that made these percents"""
    n, won, lost = len(net), [v for v in net if v > 0], [v for v in net if v <= 0]
    if not n:
        return [0, *[None] * 7]
    mean = sum(net) / n
    wide = t95(n - 1) * (sum((v - mean)**2 for v in net) / (n - 1) / n)**.5 if n >= LEAST_CI else None
    two = lambda v: None if v is None else round(v, 2)  # noqa: E731
    return [n, two(100 * len(won) / n), two(sum(won) / len(won)) if won else None, two(sum(lost) / len(lost)) if lost else None, two(mean), *([None, None] if wide is None else [two(mean - wide), two(mean + wide)]),
            two(sum(won) / -sum(lost)) if sum(lost) else None]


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


def figures(told, test, given, first=None):
    """what ai_trader.replay keeps. `told`: {coin: what the indicator service said of it: since, trades [[when, percent]], or error}; `test`: [number, rule] of the AI's own test of it, or None; `given`: dates()"""
    good, coins = {t: x for t, x in told.items() if 'error' not in x}, {}
    same = {t: [v for at, v in x['trades'] if given[t][0] <= at < given[t][1]] for t, x in good.items() if t in given}
    for t, x in told.items():
        coins[t] = {'error': x['error'][:300]} if 'error' in x else {'since': x['since'], 'all': count([v for _, v in x['trades']]), **({'same': count(same[t]), 'from': int(max(given[t][0], x['since'] or 0))} if t in same else {})}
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
            **({'same': count([v for x in same.values() for v in x]), 'from': min(c['from'] for c in coins.values() if 'from' in c)} if same else {})}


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
    return {**{k: v for k, v in f.items() if k != 'at'}, 'own': [trades, whole(1), whole(2)] if said else None, 'match': match,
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


def more_said(f, same):
    """what is told beside the count, for its AI to weigh; nothing is held back by it"""
    out, few = '', lambda c: f'{c[0]} trades, {c[4]:+.2f}% a trade' if c[0] > 1 else f'1 trade, {c[4]:+.2f}%' if c[0] else 'none yet'         # noqa: E731
    if s := f.get('first'):
        out += f' Dates its first test ({", ".join(map(str, s["tests"]))}) had seen: {few(s["in"])}; dates outside of them: {few(s["out"])}' + (' (its rule was changed since)' if s['changed'] else '') + '.' if 'in' in s else ' Which dates its first test had seen is not known.'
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
    line = f'Counted by EDGE: {count_said(b["all"])}.{match_said(b)}{more_said(b, same)}'
    if coins:
        line += ''.join(f'\n- {t.split(":")[1]}: ' + (f'could not be counted: {c["error"]}' if 'error' in c else f'{count_said(c["all"])}' + (f'; on the data you fetched for your test {c["match"]["edge"]} trades, you counted {c["match"]["own"]}' if c['match'] else '')) for t, c in b['coins'].items())
    return line + (f' Its last count was not whole: {row["wrong"]}' if row['wrong'] and not coins else '')
