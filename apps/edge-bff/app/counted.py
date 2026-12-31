"""What a rule made on past candles, in the figures the AI Trader page shows and by the owner's figures for a launch (the user 2026-12-31: "20 80"). The rule is apps/ai-gateway/app/replayed.py's (count, sums, proof, unproven); edge-bff
counts a coin that one has not (app/strategy_added.py), so it stands here too, and tests/test_strategy_added.py holds the two together."""
LEAST_CI, LEAST_ABOVE, LEAST_FACTOR = 5, 80, 1.3
Z, Z90 = 1.959964, 1.644854


def student(n, z=Z):
    return z + (z**3 + z) / (4 * n) + (5 * z**5 + 16 * z**3 + 3 * z) / (96 * n**2) + (3 * z**7 + 19 * z**5 + 17 * z**3 - 15 * z) / (384 * n**3)


def count(net):
    """[trades, won %, average win, average loss, a trade, its 95% interval from, to, profit factor] of trades that made these percents"""
    n, won, lost = len(net), [v for v in net if v > 0], [v for v in net if v <= 0]
    if not n:
        return [0, *[None] * 7]
    mean = sum(net) / n
    wide = student(n - 1) * (sum((v - mean)**2 for v in net) / (n - 1) / n)**.5 if n >= LEAST_CI else None
    two = lambda v: None if v is None else round(v, 2)      # noqa: E731
    return [n, two(100 * len(won) / n), two(sum(won) / len(won)) if won else None, two(sum(lost) / len(lost)) if lost else None, two(mean), *([None, None] if wide is None else [two(mean - wide), two(mean + wide)]),
            two(sum(won) / -sum(lost)) if sum(lost) else None]


def sums(r, net):
    """[trades, their sum in R, the sum of its squares, the percents won, the percents lost]"""
    return [len(r), sum(r), sum(x * x for x in r), sum(v for v in net if v > 0), -sum(v for v in net if v < 0)]


def meets(s):
    """whether a coin with these sums meets the owner's figures: an average above 0 with at least 80% of its 90% interval above 0, five trades, and a profit factor of 1.3"""
    n, total, squares, won, lost = s
    if n < LEAST_CI or total <= 0 or (lost and won / lost < LEAST_FACTOR):
        return False
    mean = total / n
    wide = student(n - 1, Z90) * (max(0, squares - n * mean * mean) / (n - 1) / n)**.5
    return mean > wide or 100 * (mean + wide) / (2 * wide) >= LEAST_ABOVE


def tier(all_, s):
    """95: the whole 95% interval lies above 0; 80: the owner's figures are met; 0: neither; -1: too few trades to say"""
    return -1 if all_[0] < LEAST_CI else 95 if all_[5] is not None and all_[5] > 0 else 80 if s and meets(s) else 0


def pooled(figures, coins):
    """the record of a strategy on its coins together, as the page sets it beside what paper made: in R; the average win and loss in R are not kept"""
    parts = [figures[c] for c in coins if c in figures and figures[c]['all'][0]]
    n = sum(p['all'][0] for p in parts)
    if not n:
        return None
    known = [p['sums'] for p in parts if p.get('sums')]
    whole = [sum(v) for v in zip(*known)] if len(known) == len(parts) else None
    # the profit factor of a coin stored without its sums comes from its averages; what it made in R is not known, and then the strategy's is not told
    of = lambda p, k, i, part: p['sums'][k] if p.get('sums') else p['all'][0] * part(p['all'][1] / 100) * abs(p['all'][i] or 0)      # noqa: E731
    won, lost = sum(of(p, 3, 2, lambda w: w) for p in parts), sum(of(p, 4, 3, lambda w: 1 - w) for p in parts)
    return {'trades': n, 'win_rate': sum(p['all'][0] * p['all'][1] for p in parts) / n, 'avg_win': None, 'avg_loss': None, 'expectancy': whole[1] / whole[0] if whole and whole[0] else None, 'profit_factor': won / lost if lost else None}
