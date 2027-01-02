"""The AI Screener's page in a real browser, its answers invented (UD947, ERRORS M1510; the user 2026-12-27: "Ini kalau kayak gini show all 207.
Dibuka mampus. Scroll ke bawah.", then "opsi ini" with the picture of a window).

- all the rows of an answer open in EDGE's one expand window: whole rows, those in view alone drawn, a search, heads that sort, closed with Esc, and the
  conversation behind it as it was;
- what a question asked for that is not in the data stays said, also where the conditions are those of before; what the result used is told whole.
Needs Playwright with EDGE_TEST_CHROMIUM and the built page (cd apps/edge-bff/ai_screener && npm run build)."""
import json
import mimetypes
import time
from pathlib import Path
from urllib.parse import parse_qsl, urlsplit

import pytest

playwright = pytest.importorskip('playwright.sync_api')

from app.main import WATCHLIST_CSP  # noqa: E402
from e2e_people import CHROMIUM  # noqa: E402

STATIC = Path(__file__).resolve().parents[1] / 'static'
NAMES = ['Bank Satu', 'Tambang Dua', 'Properti Tiga Sejahtera Makmur Abadi']
ROWS = [{'t': f'{chr(65 + k // 26)}{chr(65 + k % 26)}XX', 'name': f'PT {NAMES[k % 3]} Tbk', 'sector': 'Financials' if k % 3 == 0 else 'Energy', 'industry': None, 'last': 100 + k,
         'chg': (k % 9) - 4, 'd5': (k % 7) - 3, 'adv': 1e9 * (k + 1), 'cap': None, 'note': '', 'met': 1, 'cells': {'c1': {'ok': True, 'v': k / 10, 'ago': None}}} for k in range(207)]
ASK = {'logic': 'all', 'need': 1, 'conds': [{'id': 'c1', 'i': 'I13', 'f': 'n1', 'op': 'lt', 'v': 40, 'v2': None, 'n': 1, 'p': {'period': 2}, 'sh': 0, 'br': '', 'two': 0, 'pick': '', 'tf': 'daily'}],
       'uni': {'only': [], 'idx': [], 'sec': [], 'ind': [], 'grp': [], 'cap': [None, None], 'adv': None, 'price': None, 'stale': False, 'brk': False, 'radar': {}, 'radar_min': None}}
WORDS = {'conds': [{'id': 'c1', 'text': 'RSI 14 below 40', 'head': 'RSI', 'kind': 'number', 'unit': '', 'tf': 'daily'}], 'rank': None, 'stocks': []}
DATES = {'price': '2026-12-23', 'broker': '2026-12-23', 'patterns': {}}
BY = {'model': 'm/x', 'name': 'Model', 'level': 'high', 'ms': 900, 'usd': .0006, 'tries': 1}
LEFT_OUT = "Bagian 'di luar std band' tidak ada di data."
START = {'on': True, 'models': [{'id': 'm/x', 'name': 'Model', 'levels': ['high'], 'level': 'high', 'price': None}], 'prices_at': '2026-12-27T00:00:00Z', 'dates': DATES, 'total': 900, 'longest': 600}


ASKED = []
DAYS = [f'2026-1{1 + k // 30}-{k % 30 + 1:02}' for k in range(52)]
FLAG = {'t': 'ABXX', 'k': 'bullish_flag', 'd': 1, 'st': 'awaiting', 'b': 110, 'g': 130, 'to': 2.5, 'age': 1}
# the lines and candles Pattern Scan kept of it (shared/candle-pack.ts)
CHART = {'shape': {'from': DAYS[30], 'broke': None, 'lines': [['pole', DAYS[25], 100, DAYS[30], 112], ['upper', DAYS[30], 112, DAYS[50], 109]]},
         'candles': {'t0': DAYS[0], 'd': [1] * 51, 'k': 0, 'c': [100, *[1, -1] * 25, 1], 'o': [-1] * 52, 'h': [2] * 52, 'l': [-3] * 52}}


FIGURE = {'i': 'fnet', 'text': 'Foreign net buying (1–23 Dec)', 'unit': 'Rp B', 'head': 'Foreign net', 'sub': '1–23 Dec'}
RANKED = {'id': 'f1', 'i': 'fnet', 'f': 'n1', 'op': 'gt', 'v': 0, 'v2': None, 'n': 1, 'p': {}, 'sh': 0, 'br': '', 'two': 0, 'pick': '', 'tf': 'daily'}
SCREENS = []
SLOW = [0, 0]                        # how long a change, and the menus, take
MENUS = []
SENT = []
POLICY = {}
NO_ANSWER = ['EDGE tidak dapat menjawab pertanyaan ini.', 'Coba sebutkan indikator atau angkanya, misalnya “RSI di bawah 30”.']       # whatever cannot be answered: one sentence (EXEC UD1060)
HISTORY = ['P/E BBCA berapa?', 'support AAXX', 'yang dipakai apa saja']


def tabled(shape, figures, table, **data):
    return {'kind': 'table', 'language': 'id', 'by': BY, 'note': '', 'dates': DATES, 'ask': {**ASK, 'conds': []}, 'words': {**WORDS, 'conds': []}, 'table': {'shape': shape, 'figures': figures, **table},
            'data': {'shape': shape, 'figures': [FIGURE] if figures else [], **data}}


def of_days(q):
    """Twenty-four stocks on ten days (UD989 phase 2); by sector otherwise."""
    if 'hari' in q:
        days = [f'2026-12-{d}' for d in (10, 11, 14, 15, 16, 17, 18, 21, 22, 23)]
        return tabled('time', [{**RANKED, 'last': 10}], {'count': {'op': 'above', 'v': 10}}, every='day', end='count', of=24, spans=[{'from': d, 'to': d} for d in days],
                      rows=[{'t': r['t'], 'name': r['name'], 'sector': None, 'v': [((k * 7 + d * 13) % 90) - 45 if (k + d) % 11 else None for d in range(10)], 'end': 9 - k // 3} for k, r in enumerate(ROWS[:24])])
    row = lambda n, v: {'name': n, 'of': 40, 'stocks': 40, 'v': [v], 'first': [['ABXX', 30.5], ['ACXX', 12.1], ['ADXX', 3]]}
    return tabled('groups', [RANKED], {'by': 'sector', 'first': 3}, by=['sector'], match=80, eligible=80, cols=[{'text': 'x', 'unit': 'Rp B'}], rows=[row('Industrials', 305), row('Consumer Non-Cyclicals', -1262)], all={**row('All of these', -957), 'first': []})


def on_topic(q):
    """Twenty-four stocks told by a topic (UD1008), those of the answer above; with "naik saja" picked by it; of one stock its card."""
    pick, one = 'naik saja' in q, 'BBCA' in q
    cols = [{'h': 'Trend', 's': '', 'r': 1, 'b': 1}, {'h': 'Price vs', 's': '50-day average', 'b': 1}, {'h': 'Price vs', 's': '200-day average'}, {'h': 'Peaks and', 's': 'bottoms'}, {'h': 'Strength', 's': 'ADX', 'b': 1}]
    cells = lambda k: [['Mostly down', '2 of 3 down', -1, 2] if k % 3 else ['Up', '3 of 3 up', 2, 5], [f'+{k + 1}.8%', '', 1, k + 1.8], ['−1,193.5%', '', -1, -1193.5], ['Falling', '', -1, -1], [str(40 - k), 'Medium', 0, 40 - k]]        # noqa: E731
    rows = [{**r, 'cells': {}, 'topics': cells(k)} for k, r in enumerate(ROWS[:1 if one else 24]) if not pick or k % 3 == 0]
    told = {'cols': cols, 'tell': 'Trend is read from 3 signs: the price vs its 50-day average, vs its 200-day average, and whether its peaks and bottoms rise.', 'far': 'AAXX is more than 100% above its 50-day average.',
            'says': {'id': 'Tren <b>24 saham</b> tadi: <b>8 naik</b>, 16 cenderung turun.', 'en': 'x'}, 'next': {'id': ['Yang trennya naik saja'], 'en': ['x']}, 'of': 24,
            **({'card': {'heads': [['Trend', 'Mostly down', -1], ['Strength', 'Medium', 0]], 'ends': ['Down', 'Up'], 'lines': [['Price vs its 50-day average', 'The medium trend', '+7.1%', 'Up', 1, {'a': 50, 'b': 85.4, 't': 1, 'z': 50, 'in': [[75, 100, 1]]}], ['Peaks and bottoms', 'Whether the last ones are higher or lower', 'Falling', 'Down', -1, {'a': 0, 'b': 50, 't': -1, 'z': 50}], ['A rank', 'Of 11 sectors; 1 is the strongest', '23', 'Medium', 0]]}} if one else {})}
    stocks = [{'k': 'only', 'v': '', 'text': 'Only AAXX'}] if one else [{'k': 'same', 'v': '', 'fix': 1, 'text': 'Same 24 stocks', 'tip': 'RSI 14 below 40'}]
    return {'kind': 'screen', 'language': 'id', 'by': BY, 'note': '', 'dates': DATES, 'ask': {**ASK, 'conds': [] if one else ASK['conds'], 'uni': {**ASK['uni'], 'only': ['AAXX'] if one else []}, 'topics': [{'t': 'trend', **({'is': ['Up']} if pick else {})}], **({} if one else {'same': 1})},
            'words': {'conds': [], 'rank': None, 'stocks': stocks, 'topics': [{'k': 'topic', 'v': 'trend', 'text': 'Topic: Trend is up' if pick else 'Topic: Trend', **({} if pick else {'fix': 1})}]}, 'answer': {'rows': rows, 'match': len(rows), 'eligible': 900, 'total': 900, 'topics': told}}


def of_one(q):
    """One side of one stock, or a test of the past (UD1011): made-up figures."""
    base = {'language': 'id', 'by': BY, 'note': '', 'dates': DATES}
    if 'uji' in q:
        held = [{'days': d, 'n': 90, 'ends': [20.4, 39.6, 26.5, 13.5], 'touch': {'pct': 31.6, 'day': 2}, 'win': 40, 'avg': -.63, 'up': 5.8, 'down': -5.4, 'factor': .79, 'any': {'avg': -.12, 'win': 48}} for d in (5, 10, 20)]
        return {**base, 'kind': 'test', 'ask': ASK, 'words': WORDS, 'test': {'least': 5}, 'says': {'id': 'Itu terjadi <b>90 kali</b>.', 'en': 'x'}, 'foot': 'No trading costs.', 'next': {'id': ['Kalau minimal 10%?'], 'en': []},
                'found': {'least': 5, 'from': '2018-01-02', 'to': '2026-12-23', 'signals': 90, 'stocks': 40, 'held': held}}
    n, facts = len(DAYS), {'t': 'AAXX', 'name': ROWS[0]['name'], 'last': 1030, 'chg': -1.5, 'day': '2026-12-23', 'note': 'Levels of the past.', 'next': {'id': ['Trennya gimana di AAXX?'], 'en': []}}
    if 'broker' in q:
        side = lambda s: [{'c': c, 'n': f'Broker {c}', 'v': s * v} for c, v in (('AK', 900.5), ('BK', 40), ('CC', 12), ('DX', 7), ('YP', 1.2))]        # noqa: E731
        facts.update(part='brokers', says={'id': 'Yang paling banyak mengumpulkan <b>AK</b>.', 'en': 'x'}, brokers={'days': 10, 'from': '2026-12-10', 'to': '2026-12-23', 'buyers': 30, 'of': 70, 'buy': side(1), 'sell': side(-1)})
    else:
        close = [1000 + 6 * k for k in range(n)]
        facts.update(part='levels', says={'id': 'AAXX <b>sudah turun menembus support</b> 1.080.', 'en': 'x'}, range={'rp': 44, 'pct': 4.2},
                     levels=[{'n': 'Resistance', 'v': 1365, 'off': 32.5, 'k': 'res'}, {'n': 'Support', 'v': 1080, 'off': 4.9, 'k': 'sup', 'broken': 1}, {'n': 'Last price', 'v': 1030, 'off': None, 'k': 'last'}, *([] if 'few' in q else [{'n': '200-day average', 'v': 1025, 'off': -.5, 'k': 's200'}, {'n': '50-day average', 'v': 1022, 'off': -.8, 'k': 's50'}, {'n': '20-day average', 'v': 1020, 'off': -1, 'k': 's20'}]), {'n': '52-week low', 'v': 1015, 'off': -1.5, 'k': 'edge'}],
                     chart={'d': DAYS, 'o': [c - 3 for c in close], 'h': [c + 9 for c in close], 'l': [c - 9 for c in close], 'c': close, 's20': close, 's50': [None] * 9 + close[9:], 's200': close, 'f': [None if k > n - 3 else (k % 7 - 3) * 1.5 for k in range(n)]})
    return {**base, 'kind': 'stock', 'stock': 'AAXX', 'part': facts['part'], 'facts': facts}


SECTORS = [('Energy', 12.5, 2), ('Consumer Non-Cyclicals', 3.25, 2), ('Moon', -1.0, 1)] + [(f'Sector {k}', -2.0 - k, 3) for k in range(14)]


def side_by_side(q):
    """One stock drawn with its indicators, or figures of some stocks side by side (UD1013, UD1014): made-up figures."""
    n, tf = 60, '1h' if '1 jam' in q else 'daily'
    if 'panel' in q:
        close, days = [1000 + 6 * (k % 13) for k in range(n)], [f'2026-12-{1 + k // 7:02}T{9 + k % 7:02}:00' if tf == '1h' else f'2026-1{1 + k // 30}-{k % 30 + 1:02}' for k in range(n)]
        pane = lambda k, name, lines, **x: {'k': k, 'i': 'X', 'n': name, 's': '', 'tf': tf, 'u': '', 'lines': lines, **x}        # noqa: E731
        line = lambda r, v, **x: {'n': r, 'r': r, 'v': v, **x}        # noqa: E731
        drawn = {'t': 'AAXX', 'name': ROWS[0]['name'], 'tf': tf, 'd': days, 'o': [c - 3 for c in close], 'h': [c + 9 for c in close], 'l': [c - 9 for c in close], 'c': close,
                 'over': [pane(3, 'SMA 20', [line('line', close)])], 'panes': [pane(0, 'RSI 14', [line('line', [30 + k % 40 for k in range(n)])], guides=[30, 70]), pane(1, 'MACD', [line('line', [k % 9 - 4 for k in range(n)]), line('bar', [k % 5 - 2 for k in range(n)], by='zero')], guides=[0]),
                                                                                  pane(2, 'Volume', [line('bar', [1e6 * (k % 6 + 1) for k in range(n)], by='candle')], guides=[0])]}
        return tabled('figures', [], {}, cols=[], rows=[{'t': 'AAXX', 'name': ROWS[0]['name'], 'last': 1030, 'v': []}], of=1, chart=drawn, next={'id': ['Kalau di candle harian?'], 'en': []}, notes=[]) | {'says': {'id': 'AAXX <b>di candle ini</b>.', 'en': 'x'}}
    if 'terbuka' in q:
        y = tabled('figures', [], {'free': {'by': 'sector', 'cols': []}}, kind=['sector', 'sectors'], open=1, cols=[{'h': 'Net', 's': '3 days', 'u': 'Rp B', 'c': 1}, {'h': 'Stocks', 's': '', 'u': 'stocks'}], rows=[{'t': '', 'name': n, 'v': [v, k]} for n, v, k in SECTORS], of=len(SECTORS), next={'id': [], 'en': []}, notes=[])
        y['data']['figures'] = [FIGURE]
        return y | {'says': {'id': 'Per sektor.', 'en': 'x'}}
    if 'satu kolom' in q:
        y = tabled('figures', [], {}, by='broker', stock={'t': 'AAXX', 'name': 'PT ' + 'Nama Yang Panjang ' * 2, 'last': 1030}, cols=[{'h': 'Net', 's': '', 'u': 'Rp B', 'c': 1}], rows=[{'t': c, 'name': '', 'v': [k - 1.5]} for k, c in enumerate(('YU', 'BK', 'SQ'))], of=3, next={'id': [], 'en': []}, notes=[])
        y['data']['figures'] = [FIGURE]
        return y | {'says': {'id': 'Tiga broker.', 'en': 'x'}}
    if 'tiap broker' in q:
        heads = [('Net', '10 days', 'Rp B', 1), ('Avg buy', 'Rp', 'Rp', 0), ('Avg sell', 'Rp', 'Rp', 0), ('Bought', '10 days', 'Rp B', 0), ('Last vs avg buy', '', '%', 1), ('% of value', '10 days', '%', 0)]
        y = tabled('figures', [], {}, by='broker', stock={'t': 'AAXX', 'name': ROWS[0]['name'], 'last': 1030}, cols=[{'h': h, 's': s, 'u': u, **({'c': 1} if c else {})} for h, s, u, c in heads],
                   rows=[{'t': c, 'name': n, 'v': [v, 1000, 990, abs(v) * 2, 3.04, 14.54]} for c, n, v in (('YU', 'CGS International', 701.2), ('BK', 'J.P. Morgan', 21.3), ('SQ', 'BCA', -192.0), ('XL', 'Stockbit Digital', -107.2))], of=60, next={'id': [], 'en': []}, notes=['Under it.'])
        y['data']['figures'] = [{**FIGURE, 'text': 'Average price by broker (10 days)'}]
        return y | {'words': {**WORDS, 'conds': [], 'stocks': [{'k': 'only', 'v': '', 'text': 'Only AAXX'}]}, 'says': {'id': '<b>CGS International (YU)</b> membeli AAXX di rata-rata <b>1.000</b>.', 'en': 'x'}}
    cols = [{'h': f'Figure {k}', 's': '14 days', 'u': '%' if k % 2 else 'Rp B', 'tf': '1h' if k == 0 else 'daily', **({'c': 1} if k % 2 else {})} for k in range(2 if 'dua' in q else 12)]
    return tabled('figures', [], {}, cols=cols, rows=[{'t': r['t'], 'name': r['name'], 'last': r['last'], 'v': [(k * 7 + j * 3) % 50 - 20.4 for j in range(len(cols))]} for k, r in enumerate(ROWS[:5])], of=5, next={'id': [], 'en': []}, notes=['Under it.']) | {'says': {'id': 'Ini angkanya.', 'en': 'x'}}


def measured(m):
    """An answer of the calculator (EXEC UD1087): twelve weeks of a figure, or as many months, as the request says; every part a button but the one there is nothing else for."""
    from datetime import date, timedelta
    week, tell = m['per'] == 'week', {'total': 'total', 'average': 'average'}[m['tell']]
    days = [date(2026, 9, 28) + timedelta(days=7 * k) if week else date(2026, k + 1, 1) for k in range(12)]
    groups = [{'k': d.isoformat() if week else d.isoformat()[:7], 'from': d.isoformat(), 'to': (d + timedelta(days=4)).isoformat(), 'n': 5, 'of': 5, 'v': 1e8 * (k % 5 + 1), 'avg': 2e7, 'lo': 1e7, 'hi': 3e7, 'sd': 1, 'chg': 1, 'later': None, 'day': 2e7 * (k % 5 + 1), 'prev': 12.5 if k % 2 else -40.0} for k, d in enumerate(days)]
    menu = lambda now, xs: [{'text': t, **({'on': 1} if t == now else {'m': x})} for t, x in xs]        # noqa: E731
    return {'kind': 'measure', 'language': 'id', 'by': BY, 'note': '', 'dates': DATES, 'ask': {**ASK, 'conds': []}, 'measure': m, 'notes': [], 'next': {'id': ['Kalau per bulan?'], 'en': []}, 'says': {'id': f'<b>{tell}</b> {m["per"]}.', 'en': 'x'},
            'pack': {'of': m['of'], 'fig': {'en': 'Volume', 'id': 'volume', 'u': 'shares', 'own': 'volume'}, 'state': None, 'per': m['per'], 'tell': m['tell'], 'which': 'newest', 'h': 5, 'now': '2026-12-23', 'today': '2026-12-23', 'tf': 'daily'},
            'names': [{'t': m['of'][0], 'm': {'groups': groups, 'hit': [11], 'from': days[0].isoformat(), 'to': '2026-12-23', 'of': 60, 'n': 60, 'now': 1, 'all': 1, 'mean': 1}}],
            'parts': [{'k': 'of', 'text': 'AAXX', 't': 'AAXX', 'menu': [{'text': 'AAXX', 't': 'AAXX', 'on': 1}, {'text': 'ABXX', 't': 'ABXX', 'm': {'of': ['ABXX']}}]}, {'k': 'fig', 'text': 'Volume', 'menu': []},
                      {'k': 'per', 'text': f'by {m["per"]}', 'menu': menu(m['per'].title(), [('Week', {'per': 'week'}), ('Month', {'per': 'month', 'which': None})])}, {'k': 'tell', 'text': tell, 'b': 1, 'menu': menu(tell.title(), [('Total', {'tell': 'total'}), ('Average', {'tell': 'average'})])}]}


def with_chart(q):
    """An answer of one stock with the chart above it (UD1032): one side of it, a list of one, the days it met a condition (none), and which stock is meant."""
    base, drawn = {'language': 'id', 'by': BY, 'note': '', 'dates': DATES}, {**side_by_side('panel')['data']['chart']}
    drawn['panes'] = drawn['panes'][:1]
    if 'satu saham' in q:
        return {**base, 'kind': 'screen', 'ask': ASK, 'words': WORDS, 'answer': {'rows': ROWS[:1], 'match': 1, 'eligible': 900, 'total': 900}, 'beside': drawn}
    if 'kapan' in q:
        return {**base, 'kind': 'days', 'stock': 'AAXX', 'ask': ASK, 'words': WORDS, 'beside': drawn, 'found': {'days': [], 'from': '2026-11-25', 'to': '2026-12-23', 'closest': None, 'counted': 21}}
    if 'keluarin' in q:
        return {**base, 'kind': 'ask', 'question': 'Mau chart saham yang mana?', 'choices': []}
    return {**on_topic('tren BBCA'), 'beside': drawn, 'by': {**BY, 'tries': 0, 'usd': 0, 'none': 1}}


def answer(q):
    if 'lanjut' in q or q in ('Hanya yang baru', 'Gabungkan dengan syarat di atas'):              # it goes on from the answer above, and the other way to read it is a press away (UD1163)
        on = q != 'Hanya yang baru'
        link = {'t': 'Only the new one', 'id': 'Hanya yang baru', 'en': 'Only the new one'} if on else {'t': 'Add the ones above', 'id': 'Gabungkan dengan syarat di atas', 'en': 'Add the ones above'}
        return {**answer('x'), 'above': int(on), 'other': link}
    if 'ditandai' in q:
        weeks, chart = measured({'of': ['AAXX'], 'fig': {'own': 'volume'}, 'per': 'week', 'tell': 'total', 'which': None}), {**side_by_side('panel')['data']['chart']}
        marks = [{'n': k + 1, 'key': g['k'], 'from': g['from'], 'to': g['to']} for k, g in enumerate(weeks['names'][0]['m']['groups'][-3:])]
        return weeks | {'beside': {**chart, 'panes': chart['panes'][:1], 'marks': marks, **({'remarks': {'id': [f'<b>catatan {m["n"]}</b>' for m in marks], 'en': ['x'] * 3}} if 'remark' in q else {})}}
    if 'per minggu' in q:
        return measured({'of': ['AAXX'], 'fig': {'own': 'volume'}, 'per': 'week', 'tell': 'total', 'which': None})
    if 'berchart' in q:
        return with_chart(q)
    if 'panel' in q or 'angka' in q:
        return side_by_side(q)
    if 'support' in q or 'broker' in q or 'uji' in q:
        return of_one(q)
    if 'P/E' in q:
        return {'kind': 'cannot', 'language': 'id', 'by': BY, 'missing': ['P/E'], 'note': '', 'next': {'id': ['Saham yang lagi sideways', 'RSI di bawah 30'], 'en': ['Saham yang lagi sideways', 'RSI di bawah 30']}}
    if 'kolom' in q:
        return {'kind': 'screen', 'language': 'id', 'by': BY, 'note': '', 'changed': {'added': ['RSI 14', 'Foreign net buying, 5 days'], 'removed': []}, **with_columns({'cols': [RSI14, NET5]})}
    if 'tren' in q:
        return on_topic(q)
    if 'per hari' in q or 'per sektor' in q:
        return of_days(q)
    if 'flag' in q:
        rows = [{**ROWS[1], 't': 'ABXX', 'cells': {'c1': {'ok': True, 'v': None, 'ago': 0, 'pat': [FLAG]}}}]
        return {'kind': 'screen', 'language': 'id', 'by': BY, 'note': '', 'dates': DATES, 'ask': {**ASK, 'conds': [{**ASK['conds'][0], 'i': 'cp_bullish_flag', 'f': 's1', 'op': 'in', 'pick': 'active'}]},
                'words': {**WORDS, 'conds': [{'id': 'c1', 'text': 'Bullish Flag on 1D', 'head': 'Bullish Flag', 'kind': 'pattern', 'unit': '', 'tf': 'daily'}]}, 'answer': {'rows': rows, 'match': 1, 'eligible': 900, 'total': 900}}
    if 'apa artinya' in q:
        at = lambda v, d: {'v': v, 'at': d}                                              # noqa: E731
        return {'kind': 'explain', 'language': 'id', 'by': BY, 'items': [{'n': 'Built-up position', 'text': 'Makin besar angkanya, makin terpusat.'}], 'plain': False,
                'own': {'t': 'AAXX', 'says': {'id': '<b>Untuk AAXX:</b> tiga broker menyerap <b>6,2%</b>.', 'en': 'x'}, 'u': '%', 'lo': at(4, '2026-11-24'), 'now': at(6.17, '2026-12-23'), 'hi': at(47.4, '2026-06-02')}}
    if 'yang dipakai' in q:
        return {'kind': 'explain', 'language': 'id', 'by': BY, 'items': [], 'plain': False,
                'used': {'ask': ASK, 'words': WORDS, 'how': [{'n': 'RSI', 'text': 'RSI length: 14 · Timeframe: 1D'}], 'not': ['Standard Deviation']}}
    return {'kind': 'screen', 'language': 'id', 'by': BY, 'note': LEFT_OUT if 'std' in q else '', 'ask': ASK, 'words': WORDS, 'dates': DATES,
            'answer': {'rows': ROWS, 'match': len(ROWS), 'eligible': 900, 'total': 900}}


RSI14, NET5 = {'i': 'I13', 'f': 'n1', 'p': {'period': 2}}, {'i': 'fnet', 'f': 'n1', 'p': {'window': 1}}
MENU = {'groups': [{'g': 'Price & volume', 'xs': [{'t': 'Change over 5 days', 'c': {'own': 'd5'}}, {'t': 'Volume against its usual', 'c': {'own': 'vol'}}]}, {'g': 'Technical', 'xs': [{'t': 'RSI 14', 'w': 'Under 30 is often called oversold', 'c': RSI14}]},
                   {'g': 'Foreign & brokers', 'xs': [{'t': 'Foreign net buying, 5 days', 'c': NET5}]}, {'g': 'Company', 'xs': [{'t': 'Sector', 'c': {'own': 'sector'}}, {'t': 'Market capitalisation', 'c': {'own': 'cap'}}]}],
        'more': [{'n': f'Indicator number {k}', 's': '', 'y': ['stochastic'] if k == 7 else [], 'sub': 'Momentum', 'c': {'i': f'X{k}', 'f': 'n1', 'p': {}}} for k in range(40)]}
TOLD = {'FL51': ('Gap to loaders line (Top 5, 20 days)', 'Gap to loaders line', '20 days', '%'), 'I13': ('RSI 14', 'RSI 14', '', ''), 'fnet': ('Foreign net buying, 5 days', 'Foreign net', '5 days', 'Rp B'), 'cap': ('Market capitalisation', 'Market cap', '', ''), 'sector': ('Sector', 'Sector', '', ''), 'X7': ('Indicator number 7', 'Number 7', '', '')}


CUTS, BRANCH, PER_WEEK = [], 'ais_' + 'b' * 32, 'volume per minggu'


def opened(o):
    """What a row of the calculator is made of (apps/screener-table/src/inside.ts): the days of a week, and the brokers its figure went through."""
    days = [f"{o['from'][:8]}{int(o['from'][8:]) + k:02d}" for k in range(5)] if o['from'] != o['to'] else []
    return {**o, 'per': 'day', 'groups': [{'k': d, 'from': d, 'to': d, 'n': 1, 'of': 1, 'v': (k - 2) * 1e7, 'avg': 1, 'lo': 1, 'hi': 1, 'sd': None, 'chg': 1, 'later': None} for k, d in enumerate(days)],
            'by': {**o, 'rows': [{'c': 'BK', 'v': -.987, 'p': None}, {'c': 'AK', 'v': -.844, 'p': None}], 'more': 0}}


def with_columns(body, said='x'):
    """The screen again with the columns asked for: the same stocks in the same order, a figure more beside each."""
    cols = [{'id': f'k{k + 1}', **{x: y for x, y in c.items() if x != 'id'}} for k, c in enumerate(body['cols'] or [])]
    told = [{'id': c['id'], **({'own': c['own']} if 'own' in c else {'signed': 1}), **({'off': 1} if c.get('off') else {}), **dict(zip(('text', 'head', 'sub', 'unit'), TOLD[c.get('own') or c['i']]))} for c in cols]
    rows = [{**r, 'cap': 1e12, 'cells': {**r['cells'], **{c['id']: {'ok': True, 'v': (n * 7 + k) % 90 - 40.5, 'ago': None} for k, c in enumerate(cols) if 'i' in c}}} for n, r in enumerate(ROWS)]
    a = answer(said)
    return {'ask': {**a['ask'], **({'cols': cols} if cols else {})}, 'words': {**a['words'], **({'cols': told} if cols else {})}, 'dates': DATES, 'answer': {**a['answer'], 'rows': rows}}


def changed(b):
    """A part of an answer changed by hand (EXEC UD1174), as the service answers it: what is off is gone, the number is another, and what was changed since the first version is said in words."""
    c = b.get('change') or {}
    if 'measure' in b:
        return {**measured(b['measure']), 'kind': 'measure', 'hand': [] if b['measure'] == b['first']['measure'] else [{'t': f"by {b['first']['measure']['per']} → by {b['measure']['per']}"}]}
    ask = json.loads(json.dumps(b['ask']))
    conds, cols = ask.get('conds') or [], ask.get('cols') or []
    if c.get('off') and c['k'] == 'cond':
        ask['conds'] = [x for x in conds if x['id'] != c['v']]
    if c.get('off') and c['k'] == 'topic':
        ask = {k: v for k, v in ask.items() if k not in ('topics', 'same')}
    if c.get('off') and c['k'] == 'col':
        ask['cols'] = [x for x in cols if x['id'] != c['v']]
    if c.get('set') == 'v':
        next(x for x in conds if x['id'] == c['v'])['v'] = c['to']
    if c.get('add') and c['k'] == 'fig':                       # the "+" (UD1175)
        ask['conds'] = [*conds, {**conds[0], 'id': 'c9', 'i': c['v'], 'v': 30}]
    if c.get('set') == 'use':
        mine = next(x for x in conds if x['id'] == c['v'])
        ask['conds'], ask['cols'] = [x for x in conds if x is not mine], [*cols, {'id': 'k1', 'i': mine['i'], 'f': mine['f'], 'p': mine['p']}]
    done = with_columns(ask) if 'cols' in ask else {k: v for k, v in answer('x').items() if k in ('ask', 'words', 'dates', 'answer')}
    done = {**done, 'ask': {**ask, **({'cols': done['ask']['cols']} if done['ask'].get('cols') else {})}, 'words': {**done['words'], 'conds': [{**w, 'text': f"RSI 14 below {x['v']}"} for x in ask['conds'] for w in done['words']['conds'][:1] if w.update(id=x['id']) is None]}}
    first = b['first']['ask']
    hand = [{'t': 'RSI 14 below 40 taken off'}] * (len(first.get('conds') or []) > len(ask['conds'])) + [{'of': 'RSI', 't': f"below {x['v']} → {y['v']}"} for x, y in zip(first.get('conds') or [], ask['conds']) if x['v'] != y['v']] + [{'t': 'Trend taken off'}] * ('topics' in first and 'topics' not in ask) + [{'t': 'columns'}] * ([{**x, 'id': ''} for x in first.get('cols') or []] != [{**x, 'id': ''} for x in ask.get('cols') or []])
    return {**done, 'kind': 'screen', 'hand': hand}


NAMED = [['stock', 'AAXX', 'PT Bank Satu Tbk'], ['stock', 'ABXX', 'PT Tambang Dua Tbk'], ['sector', 'Energy', 'Sector'], ['sector', 'Financials', 'Sector'], ['index', 'LQ45', 'Index'], ['broker', 'AK', 'UBS Sekuritas Indonesia'], ['broker', 'BK', 'J.P. Morgan Sekuritas']]
ADDS = {'often': ['I13', 'fnet'], 'all': [{'i': 'I13', 'n': 'RSI', 's': 'RSI', 'y': ['oversold'], 'sub': 'Momentum'}, {'i': 'fnet', 'n': 'Foreign net buying', 's': 'Foreign net', 'y': ['asing'], 'sub': 'Net buying'}, {'i': 'FL51', 'n': 'Gap to loaders line', 's': 'Gap to loaders', 'y': ['loaders'], 'sub': 'Broker cost'}]}
PAID = [{'k': 'use', 't': 'Use as', 'xs': [{'t': 'Filter', 'to': 'cond', 'on': 1}, {'t': 'Only show', 'to': 'col'}], 'now': 'filter'}, {'k': 'v', 't': 'Price', 'xs': [{'t': 'Below', 'to': 0}, {'t': 'Up to', 'to': 2, 'on': 1}], 'any': {'v': 2, 'u': '% above'}, 'now': 'below 2%'},
        {'k': 'p.brokers', 't': 'Brokers', 'xs': [*({'t': t, 'to': k, **({} if k else {'on': 1})} for k, t in enumerate(('All', 'Institutions', 'Individual', 'Institutions + Individual', 'Mixed', 'Niche'))), {'t': 'Choose brokers…', 'to': '', 'pick': 1}], 'now': 'all brokers'},
        {'k': 'p.window', 't': 'Period', 'xs': [{'t': f'{n}d', 'to': k, **({'on': 1} if n == 20 else {})} for k, n in enumerate((5, 10, 20, 40))], 'dates': {'from': '2026-11-26', 'to': '2026-12-23', 'first': '2025-01-02', 'last': '2026-12-23'}, 'now': '20 days'}]
PARTS = {'title': 'RSI', 'rows': [{'k': 'op', 't': 'Side', 'xs': [{'t': 'Above', 'to': 'gt'}, {'t': 'Below', 'to': 'lt', 'on': 1}], 'now': 'below'}, {'k': 'v', 't': 'Value', 'xs': [], 'any': {'v': 40}, 'now': '40'},
                                  {'k': 'p.period', 't': 'Length', 'xs': [{'t': str(n), 'to': k, **({'on': 1} if n == 14 else {})} for k, n in enumerate((7, 9, 14, 21, 28))], 'any': {'v': None}, 'now': 'length 14'},
                                  {'k': 'tf', 't': 'Candle', 'xs': [{'t': t, 'to': t, **({'on': 1} if t == '1D' else {})} for t in ('15m', '1h', '4h', '1D', '1W', '1M')], 'now': '1D'}]}


def menu_of(b, part):
    if part == 'c9':
        return {'title': 'Gap to loaders line', 'rows': PAID}
    ch = b.get('change') or {}
    v = ch['to'] if ch.get('set') == 'v' and ch.get('v') == part else next((x['v'] for x in b['ask'].get('conds') or [] if x['id'] == part), 40)
    return {**PARTS, 'rows': [{**r, **({'any': {'v': v}} if r['k'] == 'v' else {})} for r in PARTS['rows']]}


def serve(route):
    path, req = urlsplit(route.request.url).path, route.request
    if path.startswith('/api/'):
        if path.endswith('/start'):
            return route.fulfill(json=START)
        if path.endswith('/ask'):
            SENT.append(json.loads(req.post_data))
            return route.fulfill(json=answer(SENT[-1]['q']))
        if path.endswith(('/rewind', '/branch')):              # an answer gone back to, or gone on from in a conversation of its own (UD1150)
            CUTS.append((path.rsplit('/', 2)[1], path.rsplit('/', 1)[1], json.loads(req.post_data)))
            if 'berubah' in str(CUTS[-1][2]):
                return route.fulfill(status=409, json={'error': {'code': 'GONE', 'message': 'This conversation has changed in another tab.'}})
            return route.fulfill(json={'id': BRANCH, 'from': SENT[0]['q']} if path.endswith('/branch') else {'undo': 'ais_' + 'c' * 32} if 'later' in CUTS[-1][2] else {})
        if '/history/' in path:
            return route.fulfill(json={'id': path.rsplit('/', 1)[1], 'turns': [{'q': q, 'at': '2026-12-26T09:31:00Z', 'n': None, 'answer': answer(q)} for q in HISTORY]})
        if path.endswith('/history'):
            more = [{'id': BRANCH, 'of': 'ais_' + '1' * 32, 'bare': False, 'at': '2026-12-26T10:31:00Z', 'q': 'cabangnya', 'more': '', 'n': None, 'top': ['AAXX']}] if any(h == 'branch' for _, h, _ in CUTS) else []
            return route.fulfill(json={'items': [*more, {'id': 'ais_' + '1' * 32, 'at': '2026-12-26T09:31:00Z', 'q': HISTORY[0], 'more': ' '.join(HISTORY[1:]), 'n': None, 'top': []}]})
        if path.endswith('/parts'):
            b = json.loads(req.post_data)
            MENUS.append(b)
            time.sleep(SLOW[1])
            return route.fulfill(json={'menus': [{**x, 'menu': menu_of(b, x['v'])} for x in b['parts']]} if 'parts' in b else menu_of(b, b['part']['v']))
        if path.endswith('/change'):
            SCREENS.append(json.loads(req.post_data))
            b = SCREENS[-1]
            if (b.get('change') or {}).get('to') == 99 or (b.get('change') or {}).get('k') == 'cond' and b['change'].get('off') and len(b['ask']['conds']) < 2:
                return route.fulfill(status=400, json={'error': {'code': 'INVALID_SCREEN', 'message': 'Nothing is left to look for. Change it, or ask a new question.'}})
            time.sleep(SLOW[0])
            return route.fulfill(json=changed(b))
        if path.endswith('/screen'):
            SCREENS.append(json.loads(req.post_data))
            if 'row' in SCREENS[-1]:
                return route.fulfill(json={'rows': [{'t': r['t'], 'name': r['name'], 'last': 1, 'v': [k - 1.5, None]} for k, r in enumerate(ROWS[:2])], 'of': 2}) if SCREENS[-1]['row'] != ['Moon'] else route.fulfill(status=400, json={'error': {'code': 'INVALID_SCREEN', 'message': 'There is no row "Moon".'}})
            if 'open' in SCREENS[-1]:                          # a row of the calculator opened (UD1159)
                return route.fulfill(json=opened(SCREENS[-1]['open']))
            if 'measure' in SCREENS[-1]:
                return route.fulfill(json=measured(SCREENS[-1]['measure']))
            if 'cols' in SCREENS[-1]:
                return route.fulfill(json=with_columns(SCREENS[-1]))
            return route.fulfill(json={k: v for k, v in answer('x').items() if k in ('ask', 'words', 'dates', 'answer')})
        if path.endswith('/columns'):
            return route.fulfill(json={**MENU, 'adds': ADDS})
        if path.endswith('/patterns'):
            ASKED.append([v for _, v in parse_qsl(urlsplit(route.request.url).query)])
            return route.fulfill(json=[CHART] * len(ASKED[-1]))
        if '/logo/' in path:
            return route.fulfill(body='<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 8 8"><rect width="8" height="8" fill="teal"/></svg>', headers={'content-type': 'image/svg+xml'})
        if path.endswith('/session'):
            return route.fulfill(json={'csrf': 'x', 'authenticated': True})
        return route.fulfill(json=[] if path.endswith('/names') else {})
    f = STATIC / path.lstrip('/')
    f = f / 'index.html' if path.endswith('/') else f
    return route.fulfill(body=f.read_bytes(), headers={'content-type': mimetypes.guess_type(f.name)[0] or 'application/octet-stream', **POLICY}) if f.is_file() else route.fulfill(status=404)


@pytest.fixture(params=[(1440, 900), (390, 844)], ids=['desktop', 'phone'])
def page(request):
    if not (STATIC / 'ai_screener-app/index.html').is_file():
        pytest.skip('the page is not built (cd apps/edge-bff/ai_screener && npm run build)')
    with playwright.sync_playwright() as pw:
        browser = pw.chromium.launch(executable_path=CHROMIUM, headless=True)
        try:
            p = browser.new_page(viewport={'width': request.param[0], 'height': request.param[1]})
            p.errors = []
            p.on('pageerror', lambda e: p.errors.append(str(e)))
            p.route('**/*', serve)
            p.goto('http://edge.test/ai_screener-app/')
            yield p
            assert not p.errors, p.errors
        finally:
            browser.close()


def ask(p, q):
    n = p.locator('.an .by').count()
    p.fill('.cp textarea', q)
    p.press('.cp textarea', 'Enter')
    p.wait_for_function('n => document.querySelectorAll(".an .by").length > n', arg=n)


MEASURE = """() => { const w = document.querySelector('.lw'), box = w.querySelector('.rt').getBoundingClientRect(), head = w.querySelector('th').getBoundingClientRect(), all = [...w.querySelectorAll('tr[data-t]')],
  seen = all.filter(r => { const b = r.getBoundingClientRect(); return b.bottom > head.bottom + 1 && b.top < box.bottom - 1 }); return { drawn: all.length, first: seen[0].dataset.t, last: seen.at(-1).dataset.t,
  over: Math.abs(seen[0].getBoundingClientRect().top - head.bottom), under: Math.abs(seen.at(-1).getBoundingClientRect().bottom - box.bottom), widths: [...w.querySelectorAll('th')].map(c => c.offsetWidth).join(), wide: w.querySelector('.rt').scrollWidth - w.querySelector('.rt').clientWidth } }"""


def test_a_row_of_the_calculator_opens_to_its_days_and_brokers(page):
    """EXEC UD1159 (the user 2027-01-01: "4 kalau bisa langsung di keluarin aja dengan cara klik"): in its place, asked of the service once and of no model."""
    ask(page, PER_WEEK)
    SCREENS.clear(), SENT.clear()
    row = page.locator('.an tr[data-ms="open"]').nth(1)
    row.click()
    page.locator('.an tr.su').nth(5).wait_for()
    sent, = SCREENS
    assert set(sent) == {'ask', 'measure', 'open'} and sent['open'] == dict(zip(('from', 'to'), row.get_attribute('data-o').split('..'))) and not SENT
    look = page.evaluate("""() => { const t = document.querySelector('.an table.ms'), b = e => e.getBoundingClientRect(), R = [...t.rows], word = c => { const r = document.createRange(); r.selectNodeContents(c); return r.getBoundingClientRect() }, su = R.filter(r => r.classList.contains('su')), up = su[0].previousElementSibling;
      return { order: up.ariaExpanded, rows: su.map(r => r.innerText.replace(/\\s+/g, ' ').trim()), small: b(su[0]).height < b(up).height, right: su.slice(0, 5).map(r => Math.abs(word(r.cells[1]).right - word(up.cells[1]).right)), left: su.map(r => Math.round(word(r.cells[0].lastChild).left - b(t).left)), page: document.documentElement.scrollWidth - innerWidth, box: t.scrollWidth - t.parentElement.clientWidth, arrows: R.slice(1).filter(r => !r.classList.contains('su')).every(r => r.querySelector('.rv')) } }""")
    assert look['order'] == 'true' and len(look['rows']) == 6 and look['rows'][5] == 'Through BK −987M, AK −844M' and look['rows'][0].split()[0] in ('Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'), look
    assert look['small'] and max(look['right']) <= 1 and look['page'] <= 0 and look['box'] <= 0 and look['arrows'], look
    # the keyboard does the same, the focus stays on the row; what was read stays with the answer
    row.focus()
    page.keyboard.press('Enter')
    assert page.locator('.an tr.su').count() == 0 and page.evaluate('document.activeElement.ariaExpanded') == 'false'
    page.keyboard.press(' ')
    assert page.locator('.an tr.su').count() == 6 and len(SCREENS) == 1 and page.evaluate('document.activeElement.ariaExpanded') == 'true'
    page.click('.an [data-ms="rows"]')
    assert page.locator('.an tr.su').count() == 6, 'open still among all the rows'


def talk(page):
    return page.evaluate("() => [...document.querySelectorAll('.ai-t > *')].filter(e => !e.matches('.sg')).map(e => e.className.split(' ')[0] + (e.matches('.me,.brd') ? ' ' + e.innerText.trim().replace(/\\s+/g, ' ') : ''))")


def test_an_answer_is_gone_back_to_and_taken_up_again(page):
    """EXEC UD1150: Rewind drops what came after an answer, Undo brings it back until something is asked; the next question goes on from there."""
    CUTS.clear(), SENT.clear()
    for q in ('satu', 'dua', 'tiga'):
        ask(page, q)
    page.wait_for_function('document.querySelectorAll(".an .by .ra").length === 3')
    whole, first = talk(page), page.locator('.an').first
    first.locator('[data-ra="back"]').click()
    page.locator('.rn').wait_for()
    assert talk(page) == ['me satu', 'an'] and 'Rewound to here.' in page.locator('.rn').inner_text() and '2 later questions removed' in page.locator('.rn').inner_text() and page.evaluate('document.activeElement.matches(".cp textarea")')
    (chat, how, body), = CUTS
    assert how == 'rewind' and body == {'of': 'satu', 'later': ['dua', 'tiga'], 'lost': []} and chat == SENT[0]['chat']
    page.click('.rn button')
    page.wait_for_function('document.querySelectorAll(".ai-t .me").length === 3')
    assert talk(page) == whole and CUTS[1] == (chat, 'rewind', {'undo': 'ais_' + 'c' * 32}) and page.locator('.rn').count() == 0
    # while the history is changed nothing is asked: the question waits in its field, and no answer is lost (ERRORS M2012)
    first.locator('[data-ra="back"]').click()
    page.locator('.rn').wait_for()
    held = []
    page.route('**/rewind', lambda r: held.append(r))
    page.click('.rn button')
    page.wait_for_function('document.querySelector(".rn button").disabled')
    sent = len(SENT)
    page.fill('.cp textarea', 'cepat')
    page.press('.cp textarea', 'Enter')
    page.wait_for_timeout(80)
    assert len(SENT) == sent and page.input_value('.cp textarea') == 'cepat'
    held[0].fulfill(json={})
    page.unroute('**/rewind')
    page.wait_for_function('document.querySelectorAll(".ai-t .me").length === 3')
    assert talk(page) == whole and page.is_enabled('.cp [type=submit]')
    # gone back again and gone on from: the box goes, the next question knows the first answer alone
    first.locator('[data-ra="back"]').click()
    page.locator('.rn').wait_for()
    ask(page, 'empat')
    assert talk(page) == ['me satu', 'an', 'me empat', 'an'] and page.locator('.rn').count() == 0 and [t['q'] for t in SENT[-1]['turns']] == ['satu'] and SENT[-1]['chat'] == chat
    # nothing after it: said, and nothing is asked of the server
    CUTS.clear()
    page.locator('.an').last.locator('[data-ra="back"]').click()
    page.locator('#toast', has_text='Nothing was asked after this answer').wait_for()
    assert not CUTS
    # refused: what was there stands again, and why is said
    ask(page, 'berubah')
    page.locator('.an').first.locator('[data-ra="back"]').click()
    page.locator('#toast', has_text='changed in another tab').wait_for()
    assert talk(page) == ['me satu', 'an', 'me empat', 'an', 'me berubah', 'an'] and page.locator('.rn').count() == 0


def test_a_conversation_branches_from_an_answer(page):
    """EXEC UD1150: Branch goes on in a new conversation from an answer; in the history it stands under the one it is from, and opened again it shows where it left."""
    CUTS.clear(), SENT.clear()
    ask(page, 'satu')
    ask(page, 'dua')
    page.wait_for_function('document.querySelectorAll(".an .by .ra").length === 2')
    page.locator('.an').first.locator('[data-ra="fork"]').click()
    page.locator('.brd').wait_for()
    assert talk(page) == ['me satu', 'an', 'brd Branched from “satu”'] and CUTS == [(SENT[0]['chat'], 'branch', {'of': 'satu', 'later': ['dua'], 'lost': []})]
    ask(page, 'tiga')
    assert SENT[-1]['chat'] == BRANCH and [t['q'] for t in SENT[-1]['turns']] == ['satu'] and talk(page) == ['me satu', 'an', 'brd Branched from “satu”', 'me tiga', 'an']
    if page.locator('#hist').is_hidden():
        page.click('[data-a="hist"]')
    page.locator('.hy-r.sub').wait_for()
    look = page.evaluate("""() => { const b = e => e.getBoundingClientRect(), s = document.querySelector('.hy-r.sub'), p = s.previousElementSibling; return { parent: p.querySelector('[data-id]').dataset.id, under: Math.round(b(s).top - b(p).bottom), in: Math.round(b(s).left - b(p).left), icon: !!s.querySelector('.hy-b > svg'), cut: s.scrollWidth - s.clientWidth } }""")
    assert look['parent'] == 'ais_' + '1' * 32 and look['under'] == 0 and look['in'] == 20 and look['icon'] and look['cut'] <= 0, look


def test_the_other_reading_of_a_question_is_a_link_beside_what_was_understood(page):
    """EXEC UD1163: taken along or left out, pressed and not typed; each answer goes along with its number and what it gave, with no figure of it."""
    ask(page, 'RSI di bawah 40')
    ask(page, 'lanjut, yang asing beli')
    told = SENT[-1]['turns'][0]
    assert (told['n'], told['told']) == (1, f"{len(ROWS)} stocks, from the top: {', '.join(r['t'] for r in ROWS[:10])}{' ...' if len(ROWS) > 10 else ''}")
    link = page.locator('.an .un .ow:visible')
    assert [x.inner_text() for x in link.all()] == ['Only the new one']
    box = page.evaluate("""() => { const a = [...document.querySelectorAll('.an .un .ow')].at(-1), un = a.closest('.un').getBoundingClientRect(), r = a.getBoundingClientRect(), s = getComputedStyle(a), t = getComputedStyle(a.closest('.un').querySelector('.uc'));
        return { inside: r.left + parseFloat(s.paddingLeft) >= un.left && r.right <= un.right + 1, size: s.fontSize === t.fontSize, wide: document.documentElement.scrollWidth <= innerWidth } }""")
    assert box == {'inside': True, 'size': True, 'wide': True}
    n = page.locator('.an .by').count()
    link.click()
    page.wait_for_function('n => document.querySelectorAll(".an .by").length > n', arg=n)
    assert (SENT[-1]['q'], [x['n'] for x in SENT[-1]['turns']], SENT[-1]['turns'][1]['above']) == ('Hanya yang baru', [1, 2], 1)
    assert [x.inner_text() for x in page.locator('.an .un .ow:visible').all()] == ['Add the ones above']


def test_what_a_table_gave_goes_along_by_the_names_of_its_rows(page):
    """EXEC UD1163: as they stand in its first column, a logo's letters left out, and the numbers of marked rows; a question back or one that cannot be answered gave nothing."""
    def told(q):
        ask(page, q)
        ask(page, 'RSI di bawah 40')
        return SENT[-1]['turns'][-1].get('told')
    assert told('RSI per hari').startswith('9 rows, from the top: AAXX, ABXX, ACXX, ')
    assert told('net per sektor').startswith('4 rows, from the top: All sectors 40 stocks, Industrials ABXX, ACXX, ')
    assert told('ditandai remark') == '5 rows, from the top: #3 14 – 18 Dec, #2 7 – 11 Dec, #1 30 Nov – 4 Dec, 23 – 27 Nov, 16 – 20 Nov'
    assert told('broker AAXX').startswith('10 rows, from the top: AK Broker AK, ')
    assert told('P/E BBCA berapa?') is None


def test_what_a_figure_says_of_one_stock_comes_first(page):
    """EXEC UD1159: "untuk ARTO apa artinya" is answered with that stock's own figures, and its range; what it means in general after it."""
    ask(page, 'untuk AAXX apa artinya')
    e = page.locator('.an').last
    assert e.locator('p').first.inner_text().startswith('Untuk AAXX:') and e.locator('p.gen').inner_text() == 'Secara umum: makin besar angkanya, makin terpusat.'
    look = e.evaluate("""e => { const b = x => x.getBoundingClientRect(), r = e.querySelector('.rg'), L = [...r.querySelectorAll(':scope>span')].map(b), i = b(r.querySelector('i')), u = b(r.querySelector('u')), hit = (p, q) => p.left < q.right && q.left < p.right && p.top < q.bottom && q.top < p.bottom;
      return { dot: (u.left + u.width / 2 - i.left) / i.width, hit: L.some((p, k) => L.some((q, j) => j > k && hit(p, q))), right: [L[2], L[4]].map(p => Math.abs(p.right - i.right)), left: [L[0], L[3]].map(p => Math.abs(p.left - i.left)), out: r.scrollWidth - r.clientWidth } }""")
    assert abs(look['dot'] - .05) < .01 and not look['hit'] and max(look['right'] + look['left']) <= 1 and look['out'] <= 0, look
    ask(page, 'dua')
    assert SENT[-1]['turns'][-1]['kind'] == 'explain' or any(t.get('kind') == 'explain' for t in SENT[-1]['turns'])


def test_all_the_rows_of_an_answer_open_in_a_window_of_their_own(page):
    ask(page, 'RSI di bawah 40')
    shown = page.locator('.an tr[data-t]').count()
    assert shown < 10
    page.click('[data-a="all"]')
    page.wait_for_selector('.lw tr[data-t]')
    page.wait_for_timeout(300)                                    # the window has faded in, its rows are fitted
    m = page.evaluate(MEASURE)
    assert page.locator('.lw .xw-t').inner_text() == '207 stocks' and m['drawn'] < 60, m
    assert m['over'] < 1.5 and m['under'] < 1.5 and m['wide'] <= 0, f'no row is cut at the window\'s foot (UI_TABLES_LAYOUT.md T2): {m}'
    # to the end: the rows in view alone are drawn, the columns keep their widths
    page.evaluate("() => { const r = document.querySelector('.lw .rt'); r.scrollTop = r.scrollHeight }")
    page.wait_for_timeout(150)
    end = page.evaluate(MEASURE)
    assert end['last'] == ROWS[-1]['t'] and end['drawn'] < 60 and end['widths'] == m['widths'], end
    # a search in the codes and the names, one that finds nothing, and the first Esc clears it
    page.fill('.lw input', 'properti')
    page.wait_for_timeout(100)
    assert page.locator('.lw [role="status"]').inner_text() == '69 of 207 stocks'
    page.fill('.lw input', 'zzz')
    assert 'No stock of this list has “zzz”' in page.locator('.lw-0').inner_text() and page.locator('.lw tr[data-t]').count() == 0
    page.press('.lw input', 'Escape')
    page.wait_for_function("() => document.querySelectorAll('.lw tr[data-t]').length > 5")
    # a head sorts, and the head keeps the focus; the table behind takes the order when the window closes
    page.click('.lw th [data-s="c:c1"]')
    page.click('.lw th [data-s="c:c1"]')
    page.wait_for_timeout(100)
    top = page.evaluate(MEASURE)['first']
    assert top in (ROWS[0]['t'], ROWS[-1]['t']) and page.evaluate("() => document.activeElement.dataset.s") == 'c:c1'
    page.keyboard.press('Escape')
    page.wait_for_selector('.lw', state='detached')
    assert page.locator('.an tr[data-t]').count() == shown and page.locator('.an tr[data-t]').first.get_attribute('data-t') == top
    assert page.evaluate("() => document.activeElement.dataset.a") == 'all'


def test_what_was_left_out_stays_said_and_what_was_used_is_told_whole(page):
    ask(page, 'RSI di bawah 40')
    ask(page, 'RSI yang di luar std band')                        # the same conditions: said, and the part that is not in the data as well
    last = page.locator('.an').nth(-1).locator('p').first.inner_text() if page.locator('.an').nth(-1).locator('p').count() else ''
    assert last.startswith('Saya hitung lagi dengan 1 syarat yang sama.') and LEFT_OUT in last, last
    ask(page, 'standar deviasi yang dipakai apa?')
    text = page.locator('.an').nth(-1).inner_text()
    assert text.startswith('Standard Deviation tidak dipakai di hasil di atas. Yang dipakai hanya satu syarat ini.') and 'RSI length: 14 · Timeframe: 1D' in text, text


def test_the_chart_of_a_pattern_stands_beside_the_pointer_and_leaves_with_it(page):
    """UD957: asked for once, from what Pattern Scan kept; wholly on the screen; a finger has no hover and none is shown."""
    ASKED.clear()
    ask(page, 'bullish flag')
    name = page.locator('tr[data-t] [data-pt]')
    assert name.count() == 1, 'beside the stage where the table is narrow, beside the pattern\'s name where it is wide'
    if page.viewport_size['width'] < 1000:
        page.evaluate("document.querySelector('[data-pt]').dispatchEvent(new PointerEvent('pointerover', { bubbles: true, pointerType: 'touch' }))")
        page.wait_for_timeout(300)
        assert not page.locator('.pt').is_visible()
        return
    page.wait_for_timeout(500)
    assert len(ASKED) == 1, 'asked for as soon as the table stands, so the card is there with the pointer'
    name.first.hover()
    card = page.locator('.pt')
    card.wait_for(state='visible', timeout=3000)
    said = ' '.join(card.inner_text().split())
    assert card.locator('header .fc[data-tk="ABXX"]').count() == 1, 'its logo, or the first letters where it has none (the user 2026-12-27)'
    assert said.startswith('AB ABXX PT Tambang Dua Tbk Potential Bullish Flag 1D') and 'Breakout 110' in said and 'Target 130' in said and 'To breakout +2.5%' in said, said
    assert card.locator('svg rect').count() > 20 and card.locator('.pole').count() == 1
    b = card.bounding_box()
    assert b['x'] >= 0 and b['y'] >= 0 and b['x'] + b['width'] <= page.viewport_size['width'] and b['y'] + b['height'] <= page.viewport_size['height']
    assert page.evaluate("(x => x.title + x.closest('td').getAttribute('title'))(document.querySelector('[data-pt]'))") == '', "the row's own hint does not stand over the chart"
    page.mouse.move(2, 2)
    card.wait_for(state='hidden', timeout=2000)
    name.first.hover()
    card.wait_for(state='visible', timeout=3000)
    assert ASKED == [['daily,ABXX,bullish_flag,awaiting,110']], 'asked once'
    page.keyboard.press('Escape')
    assert not card.is_visible()
    page.click('.ai-h [aria-label*="arge"], .ai-h [title*="arge"]')
    page.locator('.pnm[data-pt]').hover()
    card.wait_for(state='visible', timeout=3000)


def test_an_answer_is_saved_as_a_screen_of_the_persons_own(page):
    """UD969 (the user 2026-12-27: "kasih opsi di setiap jawaban AI untuk bisa menambahkan itu sebagai screen user"): from the answer and from the window of all its
    rows; Esc leaves the window behind it open; what the Screener is given to open is the saved one."""
    ask(page, 'RSI di bawah 40')
    foot = page.locator('.an .rt-f')
    tops = foot.evaluate("e => [...e.querySelectorAll('button')].map(b => Math.round(b.getBoundingClientRect().top))")
    assert len(tops) == 4 and len(set(tops)) == 1, f'one line, on a phone too: {foot.inner_text()}'
    assert foot.locator('button').first.get_attribute('aria-label') in (None, 'Show all 207')
    if page.viewport_size['width'] < 500:
        page.set_viewport_size({'width': 360, 'height': 844})
        assert len(set(foot.evaluate("e => [...e.querySelectorAll('button')].map(b => Math.round(b.getBoundingClientRect().top))"))) == 1, 'and on the narrowest'
        page.set_viewport_size({'width': 390, 'height': 844})
    page.click('.an [data-a="save"]')
    dialog = page.locator('dialog.svd')
    assert dialog.locator('input').input_value() == 'RSI 14 below 40' and page.evaluate("() => document.activeElement.tagName") == 'INPUT'
    b = dialog.bounding_box()
    assert b['x'] >= 0 and b['x'] + b['width'] <= page.viewport_size['width']
    page.keyboard.press('Escape')
    dialog.wait_for(state='detached')
    page.wait_for_function("() => document.activeElement.dataset.a === 'save'")   # given back a moment after the window is gone
    assert page.evaluate("() => localStorage.getItem('scrn.saved')") is None, 'nothing kept, and the focus where it was'
    # over the window of all the rows: its keys are its own
    page.click('.an [data-a="all"]')
    page.click('.lw [data-a="save"]')
    page.keyboard.press('Tab')
    assert page.evaluate("() => !!document.activeElement.closest('dialog')"), 'the focus stays in the dialog'
    page.keyboard.press('Escape')
    dialog.wait_for(state='detached')
    assert page.locator('.lw').is_visible()
    page.click('.lw [data-a="save"]')
    dialog.locator('input').fill('')
    page.keyboard.press('Enter')
    assert dialog.locator('[role="status"]').inner_text() == 'Give the screen a name.'
    dialog.locator('input').fill('Oversold')
    page.keyboard.press('Enter')
    dialog.wait_for(state='detached')
    kept = json.loads(page.evaluate("() => localStorage.getItem('scrn.saved')"))
    assert [(x['name'], [(c['i'], c['op'], c['v'], c['p']) for c in x['d']['cards']]) for x in kept] == [('Oversold', [('I13', 'lt', 40, {'period': 2})])]
    assert page.evaluate("() => document.activeElement.dataset.a") == 'open'
    page.keyboard.press('Escape')
    page.wait_for_selector('.lw', state='detached')
    said = page.locator('.an .kp')
    assert said.get_attribute('title') == 'Saved as Oversold' and page.locator('.an [data-a="save"]').count() == 0
    if page.viewport_size['width'] > 1000:
        assert said.inner_text() == 'Saved', 'in the small card in one word'
        page.click('.ai-h .xp')
        assert said.inner_text() == 'Saved as Oversold'
    # the Screener opens that screen, under its name
    page.click('.an [data-a="open"]')
    handed = json.loads(page.evaluate("() => sessionStorage.getItem('scrn.open')"))
    assert handed['mine'] == kept[0]['id'] and handed['conds'][0]['i'] == 'I13'
    assert page.errors == []


SHEET = """sel => { const t = document.querySelector(sel + ' table.hm'), h = [...t.tHead.rows[0].cells], w = h.map(c => c.getBoundingClientRect().width), n = document.querySelector('.lw') ? 1 : 0, days = w.slice(1, -1), box = t.parentElement;
  const cells = [...t.querySelectorAll('.ht')].map(x => { const a = x.getBoundingClientRect(), b = x.parentElement.getBoundingClientRect(); return Math.max(Math.abs(a.width - b.width), Math.abs(a.height - b.height)) });
  return { days: days.length, even: Math.max(...days) - Math.min(...days), fills: Math.max(...cells), round: [...t.querySelectorAll('.ht')].some(x => getComputedStyle(x).borderRadius !== '0px'), cut: [...t.rows].flatMap(r => [...r.cells]).filter(c => c.scrollWidth > c.clientWidth + 1).length,
    over: document.documentElement.scrollWidth - innerWidth, wide: box.scrollWidth - box.clientWidth, first: h[0].getBoundingClientRect().left } }"""


def test_stocks_through_time_are_a_plain_sheet(page):
    """The user 2026-12-28: "Heatmap-nya kartun banget [...] Dibuat kayak versi Excel": the colour fills its cell, square, every day as wide as the next; a phone shows the last days and scrolls through all of them in the window."""
    ask(page, 'institusi beli bank per hari')
    phone = page.viewport_size['width'] < 760
    m = page.evaluate(SHEET, '.an')
    assert m['days'] == 3 and m['even'] < 1.5 and not m['cut'] and m['over'] <= 0 and m['wide'] <= 0, f'the small panel and a phone show the last three: {m}'
    if not phone:                                                 # the large card has room for all ten
        page.click('[data-a="size"]')
        page.wait_for_function('document.querySelectorAll(".an table.hm th:not([hidden])").length > 6')
        m = page.evaluate(SHEET, '.an')
    assert m['days'] == (3 if phone else 10) and m['even'] < 1.5 and m['fills'] < 2.5 and not m['round'] and not m['cut'] and m['over'] <= 0 and m['wide'] <= 0, m
    assert page.locator('.an .rt-f').count() == 1
    page.click('.an [data-a="all"]')
    page.wait_for_selector('.lw tr[data-t]')
    page.wait_for_timeout(300)
    m = page.evaluate(SHEET, '.lw')
    assert m['days'] == 10 and m['even'] < 1.5 and not m['cut'] and m['over'] <= 0 and (m['wide'] > 0) == phone, m
    w = page.evaluate(MEASURE)
    assert w['under'] < 1.5 and w['over'] < 1.5, f'whole rows at the window\'s foot: {w}'
    if phone:                                                     # the stock stays while the days move under it
        page.evaluate("document.querySelector('.lw .rt').scrollLeft = 200")
        assert abs(page.evaluate(SHEET, '.lw')['first'] - m['first']) < 1
    assert page.locator('.lw .xw-t').inner_text() == '24 stocks'


def test_a_sector_pressed_shows_its_stocks_and_no_model_is_asked(page):
    ask(page, 'net asing per sektor')
    assert page.locator('.an tr[data-t]').all_inner_texts()[0].startswith('Industrials')
    SCREENS.clear()
    page.click('.an tr[data-t="Consumer Non-Cyclicals"]')
    page.wait_for_function('document.querySelectorAll(".an .by").length > 1')
    sent, = SCREENS
    assert sent['uni']['sec'] == ['Consumer Non-Cyclicals'] and sent['rank'] == {'c': {**RANKED, 'id': 'rank'}, 'dir': 'high', 'n': 10}
    assert page.locator('.an .by').nth(1).inner_text() == 'From the table above · no AI was asked, no cost'
    # the whole market's row is no list of stocks
    page.click('.an tr[data-w]')
    page.wait_for_timeout(100)
    assert len(SCREENS) == 1


CARD = """() => { const e = [...document.querySelectorAll('.an')].at(-1), t = e.querySelector('.ms'), R = [...t.rows], box = t.parentElement.getBoundingClientRect(), of = c => { const r = document.createRange(); r.selectNodeContents(c); return r.getBoundingClientRect() }, n = R[0].cells.length;
  const gaps = Array.from({ length: n - 1 }, (_, k) => Math.min(...R.map(r => of(r.cells[k + 1]).left)) - Math.max(...R.map(r => of(r.cells[k]).right))); return { gaps, rows: R.length - 1, heights: [...new Set(R.map(r => Math.round(r.getBoundingClientRect().height)))], over: t.scrollWidth - t.parentElement.clientWidth, hi: t.querySelectorAll('tr.hi').length, at: R.findIndex(r => r.className === 'hi'),
  right: box.right - Math.max(...R.map(r => of(r.cells[n - 1]).right)), left: Math.min(...R.map(r => of(r.cells[0]).left)) - box.left, chips: [...e.querySelectorAll('.prt')].map(c => Math.round(c.getBoundingClientRect().height)), cut: [...e.querySelectorAll('.prt')].some(c => c.getBoundingClientRect().right > innerWidth), logos: [...e.querySelectorAll('.prt img')].map(i => i.naturalWidth) } }"""


def test_a_question_over_time_stands_as_its_parts_and_each_can_be_changed_without_the_model(page):
    """EXEC UD1087, the mockup of 2026-12-30: the row of the answer marked, five rows and then all, a menu for each part, and a part changed asks the engine alone."""
    ask(page, 'volume per minggu')
    page.wait_for_selector('.an .ms')
    page.wait_for_timeout(200)
    x = page.evaluate(CARD)
    assert x['rows'] == 5 and x['heights'] == [32] and x['over'] <= 0 and (x['hi'], x['at']) == (1, 1) and set(x['chips']) == {26} and not x['cut'] and all(x['logos']), x
    assert max(x['gaps']) - min(x['gaps']) <= 2 and min(x['gaps']) >= 12 and abs(x['left'] - 12) <= 1 and abs(x['right'] - 12) <= 1, x
    page.click('.an [data-ms="rows"]')
    assert page.locator('.an .ms tbody tr').count() == 12 and page.locator('.an [data-ms="rows"]').inner_text() == 'Show less'
    # the menu: in the window, the one taken in focus, closed by Escape with the focus back on its part
    SCREENS.clear(), SENT.clear()
    part = page.locator('.an [data-ms="part"]').nth(1)
    part.click()
    b = page.locator('.ms-m').bounding_box()
    assert b['x'] >= 0 and b['x'] + b['width'] <= page.viewport_size['width'] and b['y'] + b['height'] <= page.viewport_size['height'] and page.evaluate('document.activeElement.innerText') == 'Week' and 'No AI, no cost' in page.locator('.ms-m').inner_text()
    page.keyboard.press('Escape')
    assert page.locator('.ms-m').count() == 0 and page.evaluate('document.activeElement.dataset.ms') == 'part'
    page.keyboard.press('Enter')
    page.keyboard.press('ArrowDown')
    page.keyboard.press('Enter')
    page.wait_for_function('() => [...document.querySelectorAll(".an .prt")].some(e => e.innerText.trim() === "by month")')
    sent, = SCREENS
    assert sent['first']['measure']['per'] == 'week' and page.locator('.an .ch0').inner_text().replace('\n', ' ') == 'Changed by you: by week → by month Reset'
    assert sent['measure'] == {'of': ['AAXX'], 'fig': {'own': 'volume'}, 'per': 'month', 'tell': 'total', 'which': None} and not SENT and page.locator('.me').count() == 1 and page.locator('.an .ms tbody tr').count() == 5
    # it goes with the next question as what it is now
    ask(page, 'x')
    assert SENT[-1]['turns'][-1]['measure']['per'] == 'month'


def test_a_new_default_reaches_who_had_the_default_and_no_one_who_chose(page, monkeypatch):
    """UD1007 (the user 2026-12-29: "Jadikan 1214 default"): the first model of the list is where a reader starts; the reasoning they had is kept, and the whole list is in sight."""
    deep = lambda n: {'id': 'deepseek/deepseek-v4.1-flash' + n.lower().replace(' ', '-'), 'name': 'DeepSeek V4.1 Flash' + n, 'levels': ['low', 'high', 'max'], 'level': 'high', 'price': {'in': .02, 'out': .1}}
    monkeypatch.setitem(START, 'models', [deep(' 1214'), deep(' 1017'), deep(''), {'id': 'xiaomi/mimo-v2.6-flash', 'name': 'MiMo V2.6 Flash', 'levels': ['off', 'on'], 'level': 'on', 'price': None}])

    def starts(kept):
        page.evaluate('k => k ? localStorage.setItem("aiscrn.model", k) : localStorage.removeItem("aiscrn.model")', kept)
        page.reload()
        page.wait_for_selector('body[data-ready]')
        return page.locator('.mt0').get_attribute('aria-label')
    assert starts(None) == 'Model: DeepSeek V4.1 Flash 1214, reasoning high'
    assert starts('deepseek/deepseek-v4.1-flash|low') == 'Model: DeepSeek V4.1 Flash 1214, reasoning low'       # kept before the defaults were: it was the default
    assert starts('xiaomi/mimo-v2.6-flash|off') == 'Model: MiMo V2.6 Flash, reasoning off'
    page.click('.mt0')
    page.wait_for_selector('#models strong')
    assert page.locator('#models strong').all_inner_texts()[1:] == ['DeepSeek V4.1 Flash 1214', 'DeepSeek V4.1 Flash 1017', 'DeepSeek V4.1 Flash', 'MiMo V2.6 Flash']
    assert page.evaluate('() => { const m = document.querySelector(".mo0"); return m.scrollHeight <= m.clientHeight }')
    page.click('[data-m="2"]')
    assert starts(page.evaluate('localStorage.getItem("aiscrn.model")')) == 'Model: DeepSeek V4.1 Flash, reasoning high'     # chosen beside the new default: it stays


def test_the_bar_above_the_box_makes_it_taller_and_lower(page):
    """UD1007: as the Monitor's bar; the foot of the box stays where it is, the conversation keeps its place, and at its lowest the box follows its words again."""
    ask(page, 'RSI di bawah 40')
    at = lambda: page.evaluate('() => { const r = x => document.querySelector(x).getBoundingClientRect(), t = document.querySelector(".ai-t"), g = document.querySelector(".gr"); return { h: Math.round(r(".cp textarea").height), foot: Math.round(r(".cp").bottom), over: Math.round(r(".cp").top - r(".ai-t").bottom), thread: t.clientHeight, top: t.scrollTop, now: +g.ariaValueNow, high: +g.ariaValueMax } }')

    def drag(by):
        b = page.locator('.gr').bounding_box()
        x, y = b['x'] + b['width'] / 2, b['y'] + b['height'] / 2
        page.mouse.move(x, y)
        page.mouse.down()
        page.mouse.move(x, y - by / 2)
        page.mouse.move(x, y - by)
        page.mouse.up()
    page.evaluate('document.querySelector(".ai-t").scrollTop = 40')
    a = at()
    drag(100)
    b = at()
    assert (b['h'], b['foot'], b['over'], b['thread'], b['top'], b['now']) == (a['h'] + 100, a['foot'], a['over'], a['thread'] - 100, a['top'], a['h'] + 100)
    page.fill('.cp textarea', 'RSI di bawah 40\n' * 12)                                       # the words scroll within the height that was chosen
    assert at() == b
    assert page.evaluate('() => { const t = document.querySelector(".cp textarea"); return t.scrollHeight > t.clientHeight && document.querySelector(".hl").offsetHeight === t.offsetHeight }')
    drag(2000)
    c = at()
    assert c['h'] == c['high'] <= page.viewport_size['height'] / 2 and c['thread'] >= 100
    page.fill('.cp textarea', '')
    drag(-2000)
    assert at()['h'] == a['h'] and page.locator('.cp[data-tall]').count() == 0
    page.fill('.cp textarea', 'a\nb\nc')
    assert a['h'] < at()['h'] < 112
    page.fill('.cp textarea', '')
    page.focus('.gr')
    page.keyboard.press('ArrowUp')
    assert at()['h'] == a['h'] + 24
    page.keyboard.press('ArrowDown')
    assert at() == {**a, 'top': at()['top']}


def test_a_topic_is_told_with_its_figures_and_picks_with_a_chip(page):
    ask(page, 'RSI di bawah 40')
    ask(page, 'trennya gimana')
    last = page.locator('.an').nth(-1)
    assert last.locator('p').first.inner_text().startswith('Tren 24 saham tadi: 8 naik')
    # a shown topic and the stocks above have nothing to take off; the figures keep to the card, two lines a cell, on a phone those that fit
    assert last.locator('.uc').all_inner_texts() == ['Same 24 stocks', 'Topic: Trend'] and last.locator('.uc .ed-x').count() == 0 and last.locator('.uc [data-p]').count() == 1 and last.locator('.uc').first.get_attribute('title') == 'RSI 14 below 40'
    heads = [t.replace('\n', ' ') for t in last.locator('th:not([hidden])').all_inner_texts()]
    assert heads == ['Stock', 'Trend', 'Price vs 50-day avg', 'Strength ADX'], heads
    assert last.evaluate("e => [...e.querySelectorAll('.rt-w, .dt0')].every(x => x.scrollWidth <= x.clientWidth) && document.documentElement.scrollWidth <= innerWidth")
    assert last.evaluate("e => [...e.querySelectorAll('tr[data-t]')].every((r, k, all) => Math.abs(r.offsetHeight - all[0].offsetHeight) <= 1) && [...e.querySelectorAll('td.fg')].filter(c => !c.hidden).every(c => c.scrollWidth <= c.clientWidth + 1)")
    colour = lambda s: last.locator(s).first.evaluate('e => getComputedStyle(e).color')        # noqa: E731
    assert colour('td.fg .up') != colour('td.fg .down') and last.locator('.dt0.wn').inner_text().startswith('AAXX is more than 100%')
    # all of them, in the order the answer has
    last.locator('[data-a="all"]').click()
    page.locator('.lw').wait_for()
    m = page.evaluate(MEASURE)
    assert m['first'] == 'AAXX' and page.locator('.lw .uc').count() == 2
    page.keyboard.press('Escape')
    # what may be asked next is the answer's own; a topic that picks can be taken off, and the stocks are asked for without it
    page.locator('.sg button', has_text='Yang trennya naik saja').click()
    page.wait_for_function('document.querySelectorAll(".an .by").length > 2')
    last = page.locator('.an').nth(-1)
    assert last.locator('tr[data-t]:not(.sz)').count() == 6
    SCREENS.clear()
    last.locator('[data-x="topic"]').click()
    page.wait_for_function("document.querySelectorAll('.an:last-of-type .ch0, .ch0').length === 1")
    assert SCREENS[0]['change'] == {'k': 'topic', 'v': 'trend', 'off': 1} and last.locator('.ch0').inner_text().startswith('Changed by you: Trend taken off')
    # one stock: a card, a line a figure, its words in one column under one another
    ask(page, 'tren BBCA')
    card = page.locator('.an').nth(-1).locator('.kx')
    card.wait_for()
    assert card.locator('tbody tr').count() == 3 and card.evaluate("e => { const b = [...e.querySelectorAll('.kx-b')].map(x => { const r = x.getBoundingClientRect(); return `${Math.round(r.left)} ${Math.round(r.width)}` }); return b.length === 2 && new Set(b).size === 1 && e.scrollWidth <= e.clientWidth + 1 && [...e.querySelectorAll('td, .kx-d')].every(x => x.getBoundingClientRect().right <= e.getBoundingClientRect().right + 1) }")
    assert card.evaluate("e => [...e.querySelectorAll('tbody tr')].every(r => r.offsetHeight <= (e.classList.contains('sm') ? 48 : 34) && [...r.querySelectorAll('td')].filter(c => c.offsetWidth).every(c => c.scrollWidth <= c.clientWidth + 1))"), 'rows stay compact, and nothing in them is cut'


INSIDE = """e => { const k = e.querySelector('.kx'), z = k.getBoundingClientRect(); return k.scrollWidth <= k.clientWidth + 1 && document.documentElement.scrollWidth <= innerWidth
  && [...k.querySelectorAll('td, th, .kx-d span, .kx-l span, .kx-e, .kx-m u, .kx-o, .kx-c')].every(x => { const b = x.getBoundingClientRect(); return !b.width || b.right <= z.right + 1 && b.left >= z.left - 1 }) }"""


def test_the_cards_of_one_stock_stand_in_their_place(page):
    """UD1011: the chart beside its list and as tall, rows of one line, equal gaps, nothing out of the card (the user 2026-12-29: "jarak antara row terlalu lebar dan tidak compact")."""
    big = page.viewport_size['width'] > 760
    for wide in (False, True) if big else (False,):                            # the small panel beside the page, and the large one
        if wide:
            page.locator('.xp').click()
            page.wait_for_function("document.querySelector('.ai-t').clientWidth > 700")
        cards_in_place(page, wide)


def cards_in_place(page, wide):
    for q in ('support AAXX', 'broker AAXX', 'uji AAXX'):
        ask(page, q)
        last = page.locator('.an').nth(-1)
        last.locator('.kx').wait_for()
        assert last.evaluate(INSIDE), q
        assert last.evaluate("e => [...e.querySelectorAll('.kx-t tr')].every(r => r.offsetHeight <= 35)"), q
        assert last.locator('.uc button').count() == 0
    if wide:                                                                   # equal gaps between the columns of a test (UI_TABLES_LAYOUT.md T1)
        gaps = last.evaluate("""e => { const t = e.querySelector('.kx-ts'), g = document.createRange(), box = c => { g.selectNodeContents(c); return g.getBoundingClientRect() }, n = t.rows[0].cells.length;
          const L = Array(n).fill(1e9), R = Array(n).fill(0); for (const r of t.rows) [...r.cells].forEach((c, i) => { const b = box(c); L[i] = Math.min(L[i], b.left); R[i] = Math.max(R[i], b.right) }); return L.slice(1).map((x, i) => x - R[i]) }""")
        assert max(gaps) - min(gaps) <= 2.5, gaps
    chart = page.locator('.kx-c').last
    m = chart.evaluate("e => { const a = e.parentElement.getBoundingClientRect(), b = e.closest('.kx-2').querySelector('.kx-lv').getBoundingClientRect(); return [a.height - b.height, a.right - b.left, b.width] }")
    assert (abs(m[0]) <= 1.5 and abs(m[1]) <= 1.5) if wide else m[2] > 300, m


def test_the_pointer_reads_a_day_of_the_chart_and_leaves_nothing_behind(page):
    ask(page, 'support AAXX')
    chart, line, mark = page.locator('.kx-c'), page.locator('.kx-o'), page.locator('.kx-hv')
    chart.wait_for()
    newest = line.inner_text()
    assert newest.startswith(f'{int(DAYS[-1][8:])} Dec') and 'no broker data yet' in newest and not mark.is_visible(), newest
    b = chart.bounding_box()
    page.mouse.move(b['x'] + 3, b['y'] + 60)
    assert mark.is_visible() and line.inner_text().startswith('1 Nov') and 'foreign −Rp 4.5B' in line.inner_text(), line.inner_text()
    # the day stands on the axis, whole, at either end
    assert mark.locator('text').text_content() == '1 Nov' and mark.locator('rect').bounding_box()['x'] >= b['x'] - .5
    page.mouse.move(b['x'] + b['width'] - 5, b['y'] + 60)                      # over the prices of the axis
    assert not mark.is_visible() and line.inner_text() == newest
    page.mouse.move(b['x'] + 90, b['y'] + 60)
    page.mouse.move(b['x'] + 90, b['y'] - 90)
    assert not mark.is_visible() and line.inner_text() == newest


def test_an_answer_stands_when_the_file_of_the_cards_does_not_come(page):
    """The sentence and the box to ask in never wait for the drawing; the next answer asks for the file again."""
    page.unroute('**/*')
    page.route('**/*', serve)
    page.route('**/assets/cards-*.js', lambda r: r.abort())
    page.reload()
    ask(page, 'support AAXX')
    first = page.locator('.an').nth(-1)
    first.locator('.dt0.wn').wait_for()
    assert 'menembus support' in first.inner_text() and 'could not be loaded' in first.inner_text() and first.locator('.kx').count() == 0
    page.unroute('**/assets/cards-*.js')
    ask(page, 'broker AAXX')
    page.locator('.an').nth(-1).locator('.kx-bk').first.wait_for()


def test_the_history_holds_every_question_and_the_next_one_goes_on_from_it(page):
    """ERRORS M1595: a question that could not be answered was in no history, and the next one did not know of it."""
    ask(page, 'P/E BBCA berapa?')
    ask(page, 'support AAXX')
    ask(page, 'yang dipakai apa saja')
    SENT.clear()
    ask(page, 'kalau volumenya?')
    told = SENT[0]['turns']
    assert [t['q'] for t in told] == ['P/E BBCA berapa?', 'support AAXX', 'yang dipakai apa saja'], told
    assert told[0]['kind'] == 'cannot' and told[0]['said'] == 'P/E' and (told[1]['stock'], told[1]['part']) == ('AAXX', 'levels') and told[2]['kind'] == 'explain'
    # opened again: in its order, what could not be answered too, and the conversation goes on from all of it
    if not page.locator('#hist [data-id]').first.is_visible():
        page.locator('[data-a="hist"]').first.click()
    page.locator('#hist [data-id]').filter(has_text='P/E BBCA').first.click()
    page.wait_for_function('document.querySelectorAll(".an .by").length === 3')
    page.locator('.kx-c').wait_for()
    assert page.locator('.me').all_inner_texts() == HISTORY and page.locator('.an').nth(0).locator('.no0').inner_text().split('\n\n') == NO_ANSWER
    assert page.evaluate("document.activeElement.matches('.cp textarea')"), 'the row that was pressed is gone, and the focus is not lost with it (ERRORS M1681)'
    SENT.clear()
    ask(page, 'lalu?')
    assert [t['q'] for t in SENT[0]['turns']] == HISTORY


def test_the_cards_run_under_the_policy_the_site_sends(page):
    """The file of the cards is a script the page adds itself: the site's Content-Security-Policy (app/main.py) lets it."""
    POLICY['content-security-policy'] = WATCHLIST_CSP
    try:
        page.reload()
        page.fill('.cp textarea', 'support AAXX')
        page.press('.cp textarea', 'Enter')
        page.locator('.kx-c').wait_for()
        assert page.locator('.kx-lv tbody tr').count() == 7
    finally:
        POLICY.clear()


# ---- the audit of 2026-12-29: what the next question is told of the answer above, and cards in every width
def test_the_next_question_goes_on_from_what_stands_on_the_page(page):
    """The first rows as they were put by a head (M1617), and a part changed by hand as it is then: the question waits for it (M1619, EXEC UD1174)."""
    ask(page, 'rsi')
    first = lambda: page.locator('.an').nth(-1).locator('tbody tr').first.get_attribute('data-t')        # noqa: E731
    was = first()
    page.locator('.an').nth(-1).locator('[data-s="t"]').click()
    if first() == was:
        page.locator('.an').nth(-1).locator('[data-s="t"]').click()
    top = first()
    assert top != was
    ask(page, 'yang paling atas?')
    assert SENT[-1]['turns'][-1]['top'][0] == top
    # a change that is still worked out comes before the question, which then goes on from what stands there
    SLOW[0] = .6
    try:
        menu = open_menu(page, page.locator('.an').nth(-1))
        menu.locator('input').first.fill('30')
        page.keyboard.press('Enter')
        ask(page, 'lalu apa')
    finally:
        SLOW[0] = 0
    last = SENT[-1]['turns'][-1]
    assert last['ask']['conds'][0]['v'] == 30 and last['hand'] == [{'of': 'RSI', 't': 'below 40 → 30'}] and 'touched' not in last, last



def test_a_text_chosen_in_an_older_answer_takes_the_question_back_to_that_answer(page):
    """The user's pictures of 2026-12-31 (ERRORS M1943): banks, then other sectors, then the text of the banks' answer chosen
    again; the question was answered from the newest list, for the text went along without the answer it stands in."""
    for q in ('saham bank', 'saham teknologi', 'saham energi', 'saham tambang', 'saham properti', 'saham ritel'):
        ask(page, q)

    def chosen(answer, q):
        SENT.clear()
        page.locator('.an').nth(answer).locator('p').first.evaluate('e => { const r = document.createRange(); r.selectNodeContents(e); const g = getSelection(); g.removeAllRanges(); g.addRange(r); e.scrollIntoView({ block: "center" }) }')
        page.locator('.an').nth(answer).locator('p').first.click(button='right', position={'x': 20, 'y': 8})
        page.locator('.cm [data-a="pick"]').click()
        ask(page, q)
        return [t['q'] for t in SENT[0]['turns']], SENT[0]['selected']
    turns, text = chosen(0, 'yang RSI di bawah 60')
    assert turns == ['saham bank'] and 'saham' in text, turns
    # the answer it gave is the newest now, and a question without a chosen text goes on from it
    SENT.clear()
    ask(page, 'yang uptrend')
    assert SENT[0]['turns'][-1]['q'] == 'yang RSI di bawah 60' and not SENT[0].get('selected')
    # one in the middle takes the answers before it along; the newest is as it was
    turns, _ = chosen(2, 'yang asingnya beli')
    assert turns == ['saham bank', 'saham teknologi', 'saham energi'], turns
    turns, _ = chosen(8, 'yang likuid saja')
    assert turns[-1] == 'yang asingnya beli', turns


def test_a_question_that_failed_is_asked_again_with_its_context(page):
    ask(page, 'rsi')
    page.unroute('**/*')
    state = {'down': True}

    def flaky(route):
        if state['down'] and route.request.url.endswith('/ask'):
            return route.fulfill(status=503, json={'error': {'code': 'MODEL_BUSY', 'message': 'The AI is busy.'}})
        return serve(route)
    page.route('**/*', flaky)
    page.locator('tr[data-t]').first.click(button='right')
    page.locator('.cm [data-a="pick"]').click()
    page.fill('.cp textarea', 'gimana kabarnya')
    page.keyboard.press('Enter')
    again = page.locator('.an').nth(-1).locator('button', has_text='Ask again')
    again.wait_for()
    state['down'] = False
    n = page.locator('.an .by').count()
    again.click()
    page.wait_for_function('n => document.querySelectorAll(".an .by").length > n', arg=n)
    assert SENT[-1]['q'] == 'gimana kabarnya' and SENT[-1]['selected']


def test_no_card_is_cut_at_any_width_of_the_panel(page):
    """At 740 to 1,040 pixels "-0.5%" read "-0" (M1644): whatever the width, every figure of a card stands inside it."""
    if page.viewport_size['width'] < 760:
        return
    page.locator('.xp').click()
    page.wait_for_function("document.querySelector('.ai-t').clientWidth > 700")
    for width in (1040, 900, 820, 780, 1180, 1440):
        page.set_viewport_size({'width': width, 'height': 900})
        page.wait_for_timeout(250)                                             # the answers are drawn again a moment after
        for q in ('support AAXX', 'support few AAXX', 'broker AAXX', 'uji AAXX', 'tren BBCA'):
            ask(page, q)
            last = page.locator('.an').nth(-1)
            last.locator('.kx').wait_for()
            cut = last.evaluate("""e => { const k = e.querySelector('.kx'), r = k.getBoundingClientRect().right + .6, g = document.createRange(), out = [];
              for (const c of k.querySelectorAll('td, th, .kx-h > *')) { g.selectNodeContents(c); const b = g.getBoundingClientRect(); if (b.width && b.right > r) out.push([c.textContent.slice(0, 20), Math.round(b.right - r)]) } return out }""")
            assert cut == [], (width, q, cut)
            if 'support' in q:
                assert last.evaluate("e => e.querySelector('.kx-c').getBoundingClientRect().height") >= 200, (width, q)


LOGOS = "localStorage.setItem('edge.watchlist.logos', JSON.stringify({ at: Date.now(), map: Object.fromEntries(%s.map(t => [t, 'abc'])) }))" % json.dumps([r['t'] for r in ROWS[:9]])


def test_figures_side_by_side_keep_every_column_and_every_logo(page):
    """The user 2026-12-29: "lebarnya bisa di horizontal scroll. Maksimal mungkin 12 kolom", "ini janga lupa LOGO.. WAJIB", "kalau bisa RSI lalu ada badge timeframe": at any width, down to 360 px."""
    page.add_init_script(LOGOS)
    page.reload()
    for width in (page.viewport_size['width'], 1040, 800, 360):
        page.set_viewport_size({'width': width, 'height': 844})
        page.wait_for_timeout(200)                                              # 80 ms after the last change of width the page draws its tables anew: a table taken before that is no longer in it
        ask(page, 'semua angka')
        table = page.locator('.rt').last
        # the pictures come after the rows: they are counted once each has come (or has not, which fails here)
        page.wait_for_function("[...document.querySelectorAll('.rt .fc img')].every(i => i.complete && i.naturalWidth)", timeout=5000)
        got = table.evaluate("""e => { const t = e.querySelector('table'), w = e.querySelector('.rt-w'), r = t.tBodies[0].rows, box = w.getBoundingClientRect(), text = c => { const g = document.createRange(); g.selectNodeContents(c); return g.getBoundingClientRect() }, laid = [...t.tHead.rows, ...r].flatMap(x => { const b = [...x.cells].map(text).filter(y => y.width); return b.slice(1).flatMap((y, k) => y.left < b[k].right - .5 ? [k] : []) });
          const before = r[0].cells[0].getBoundingClientRect().left; w.scrollLeft = 9999; const at = w.scrollLeft, after = r[0].cells[0].getBoundingClientRect().left, end = [...r[0].cells].at(-1).getBoundingClientRect().right; w.scrollLeft = 0;
          return { cols: [...t.tHead.rows[0].cells].filter(c => c.offsetWidth).length, logos: [...r].filter(x => x.dataset.t).map(x => x.querySelector('.fc img')).filter(i => i && i.naturalWidth && i.getBoundingClientRect().width > 15).length, laid, moved: at, stays: Math.abs(after - before), end: end - box.right, badges: [...t.querySelectorAll('thead .tf')].map(x => x.textContent), out: e.getBoundingClientRect().right - document.querySelector('.ai-t').getBoundingClientRect().right } }""")
        assert got['cols'] == 14 and got['logos'] == 5 and got['laid'] == [] and got['badges'] == ['1H', *['1D'] * 11], (width, got)
        assert got['moved'] > 0 and got['stays'] < 1 and got['end'] < 1 and got['out'] <= 0, (width, got)
    ask(page, 'dua angka')
    assert page.locator('.rt').last.evaluate("e => [...e.querySelectorAll('tbody tr[data-t]')].every(r => r.querySelector('.fc img')) && e.querySelector('.rt-w').scrollWidth <= e.querySelector('.rt-w').clientWidth + 1")


@pytest.mark.parametrize('q', ['panel AAXX', 'panel AAXX 1 jam'])
def test_one_stock_is_drawn_with_its_panes_under_one_pointer(page, q):
    page.add_init_script(LOGOS)
    page.reload()
    ask(page, q)
    card = page.locator('.kx-pn')
    card.wait_for()
    chart, line, mark, tf = card.locator('.kx-c'), card.locator('.kx-o'), card.locator('.kx-hv'), '1H' if '1 jam' in q else '1D'
    assert card.locator('.kx-h .fc img').count() == 1 and card.locator('.kx-nm').count() == 3 and card.locator('.kx-nm .tf').all_text_contents() == [tf] * 3
    # nothing is cut, no two words of it lie on one another
    assert card.evaluate("""e => { const K = e.getBoundingClientRect(), t = [...e.querySelectorAll('.kx-c text, .kx-nm > *')].map(x => [x.getBoundingClientRect(), x.textContent]).filter(x => x[0].width); return t.flatMap(([a, w], i) => [...(a.right > K.right + .5 || a.left < K.left ? [w] : []), ...t.slice(0, i).filter(([b]) => Math.min(a.right, b.right) - Math.max(a.left, b.left) > 1 && Math.min(a.bottom, b.bottom) - Math.max(a.top, b.top) > 3).map(x => `${w} on ${x[1]}`)]) }""") == []
    # two lines on one pane are told apart: each by its name, with the colour it is drawn in (ERRORS M1681)
    named = card.locator('.kx-nm').nth(1).evaluate("e => [...e.querySelectorAll('.ln')].map(x => [x.textContent, x.querySelector('.sq') && getComputedStyle(x.querySelector('.sq')).backgroundColor])")
    assert len(named) == 2 and all(t for t, _ in named) and len({c for _, c in named if c}) == len([c for _, c in named if c]), named
    # a name that does not fit in its row is not there, never half of it ("Histog" at 360 px)
    size = page.viewport_size
    page.set_viewport_size({'width': 300, 'height': 844})
    half = card.evaluate("e => [...e.querySelectorAll('.kx-nm')].flatMap(n => { const N = n.getBoundingClientRect(); return [...n.children].filter(c => { const r = c.getBoundingClientRect(); return r.top < N.bottom - 1 && r.right > N.right + .5 }).map(c => c.textContent) })")
    assert half == [], half
    page.set_viewport_size(size)
    page.wait_for_timeout(250)
    newest, b = line.inner_text(), chart.bounding_box()
    assert not mark.is_visible() and card.locator('.pv').all_text_contents() == [''] * 4
    page.mouse.move(b['x'] + 3, b['y'] + b['height'] - 40)                    # over the lowest pane: the line goes through all of them, and each says its figure of that candle
    r = mark.locator('line').bounding_box()
    assert mark.is_visible() and r['height'] > b['height'] - 25 and card.locator('.pv').all_text_contents() == ['30.0', '−4.0', '−2.0', '1.0M'], card.locator('.pv').all_text_contents()
    assert mark.locator('text').text_content() == ('1 Dec 09:00' if tf == '1H' else '1 Nov') and line.inner_text().startswith('1 ')
    page.mouse.move(b['x'] + b['width'] - 5, b['y'] + 60)
    assert not mark.is_visible() and line.inner_text() == newest and card.locator('.pv').all_text_contents() == [''] * 4


def test_the_words_stand_when_the_file_of_the_chart_does_not_come(page):
    page.unroute('**/*')
    page.route('**/*', serve)
    page.route('**/assets/panes-*.js', lambda r: r.abort())
    page.reload()
    ask(page, 'panel AAXX')
    first = page.locator('.an').nth(-1)
    first.locator('.dt0.wn').wait_for()
    assert 'di candle ini' in first.inner_text() and first.locator('.kx').count() == 0
    page.unroute('**/assets/panes-*.js')
    ask(page, 'dua angka')
    page.locator('.an').nth(-1).locator('.rt').wait_for()


def test_the_brokers_of_a_stock_stand_under_its_logo_one_line_each(page):
    """The user 2026-12-29: "jangan kau lupa logo"; "untuk broker saya lebih suka pakai versi yang kiri / also liat tanda panah 1.. itu bordernya tebal sendiri lagi": the stock's logo over the table and in its chip, a broker in one line, a
    head that ends where its figures end, every line between the brokers the same."""
    page.add_init_script(LOGOS)
    page.reload()
    ask(page, 'harga rata-rata tiap broker di angka')
    box = page.locator('.rt').last
    page.wait_for_function("[...document.querySelectorAll('.rt .fc img, .un .fc img')].length === 2 && [...document.querySelectorAll('.rt .fc img, .un .fc img')].every(i => i.complete && i.naturalWidth)", timeout=5000)
    assert box.locator('.kx-h .fc[data-tk="AAXX"] img').count() == 1 and box.locator('tbody img').count() == 0
    chips = [x.strip().split('\n')[-1] for x in page.locator('.an').last.locator('.un .uc').all_inner_texts()]
    assert chips == ['Only AAXX', 'Average price by broker', 'Last 10 days'], chips
    got = box.evaluate("""e => { const text = c => { const g = document.createRange(); g.selectNodeContents(c.querySelector('.hs>span') ?? c); return g.getBoundingClientRect() }, rows = [...e.querySelectorAll('tbody tr:not(.sz)')].filter(r => r.offsetHeight), heads = [...e.querySelectorAll('thead th')], line = r => { const s = getComputedStyle(r.cells[0]); return s.borderTopWidth + ' ' + s.borderTopColor };
      return { tall: rows.map(r => r.offsetHeight), lines: new Set(rows.slice(1).map(line)).size, one: rows.map(r => { const b = r.querySelector('b').getBoundingClientRect(), s = r.querySelector('small').getBoundingClientRect(); return s.left >= b.right && Math.abs(b.bottom - s.bottom) < 5 }),
               ends: heads.slice(1).flatMap((h, i) => rows.map(r => Math.abs(text(h).right - text(r.cells[i + 1]).right))), head: e.querySelector('.kx-h').offsetHeight } }""")
    assert len(got['tall']) == 4 and max(got['tall']) <= 35 and got['lines'] == 1 and all(got['one']), got
    assert max(got['ends']) < 1.5 and got['head'] < 42, got


def test_a_far_column_sorted_stays_in_view_and_no_head_is_cut(page):
    """ERRORS M1681: a press on a head at the right of a wide table drew it anew from the left; a long head ended in dots, with its timeframe."""
    page.add_init_script(LOGOS)
    page.reload()
    page.set_viewport_size({'width': 800, 'height': 844})
    page.wait_for_timeout(200)
    ask(page, 'semua angka')
    box = page.locator('.rt').last.locator('.rt-w')
    at = box.evaluate('e => { e.scrollLeft = 9999; return e.scrollLeft }')
    page.locator('.rt').last.locator('thead .hs').last.evaluate('e => e.click()')
    page.wait_for_timeout(100)
    assert at > 100 and abs(page.locator('.rt').last.locator('.rt-w').evaluate('e => e.scrollLeft') - at) < 2
    cut = page.locator('.rt').last.evaluate("e => [...e.querySelectorAll('thead .fg1')].filter(x => x.scrollWidth > x.clientWidth + 1).map(x => x.textContent)")
    assert cut == []


def open_menu(page, card, k='cond'):
    card.locator(f'.un [data-p="{k}"]').first.click()
    page.locator('.ed-m h4').wait_for()
    return page.locator('.ed-m')


def test_a_part_of_any_answer_is_changed_or_taken_off_without_the_model(page):
    """EXEC UD1174 (the user 2027-01-01: "Bisa dihapus, bisa di-adjust, tanpa perlu request ke AI"; the pictures approved 2027-01-02): a chip opens its menu, a choice or a number of one's own is worked out at once, the line under the chips says what was changed and Reset puts
    it back; an older answer is changed like the newest, and the next question is told which was changed last; what cannot be worked out leaves the answer as it was and says so."""
    ask(page, 'RSI di bawah 40')
    ask(page, 'rsi')
    one, two = page.locator('.an').nth(0), page.locator('.an').nth(1)
    SCREENS.clear(), SENT.clear()
    menu = open_menu(page, one)
    box, view = menu.bounding_box(), page.viewport_size
    assert 0 <= box['x'] and box['x'] + box['width'] <= view['width'] and box['y'] >= 0 and box['y'] + box['height'] <= view['height'], box
    assert one.locator('.uc.op').count() == 1 and one.locator('.uc.op .ed-b').get_attribute('aria-expanded') == 'true' and menu.locator('button[aria-pressed="true"]').all_inner_texts() == ['Below', '14', '1D']
    look = menu.evaluate("e => ({ over: e.scrollWidth - e.clientWidth, rows: [...e.querySelectorAll('.ed-p')].map(p => new Set([...p.children].map(x => Math.round(x.getBoundingClientRect().height))).size), cut: [...e.querySelectorAll('button')].some(b => b.scrollWidth > b.clientWidth + 1) })")
    assert look == {'over': 0, 'rows': [1, 1, 1, 1], 'cut': False}, look
    # a number that is none, then one that cannot be worked out: nothing changes, and it is said
    field = menu.locator('input').first
    field.fill('abc')
    page.keyboard.press('Enter')
    assert field.input_value() == '40' and not SCREENS
    field.fill('99')
    page.keyboard.press('Enter')
    page.wait_for_function("() => document.body.innerText.includes('Nothing is left to look for')")
    assert one.locator('.ch0').count() == 0 and 'below 40' in one.locator('.un').first.inner_text()
    menu.locator('input').first.fill('45,5')
    page.keyboard.press('Enter')
    one.locator('.ch0').wait_for()
    assert SCREENS[-1]['change'] == {'k': 'cond', 'v': ASK['conds'][0]['id'], 'set': 'v', 'to': 45.5} and SCREENS[-1]['at']['later'] == ['rsi'] and SCREENS[-1]['at']['chat'].startswith('ais_') and not SENT
    assert one.locator('.ch0').inner_text().replace('\n', ' ') == 'Changed by you: below 40 → 45.5 Reset' and menu.is_visible() and menu.locator('input').first.input_value() == '45.5', 'it stays open: more may be chosen'
    page.keyboard.press('Escape')
    assert menu.count() == 0 and page.evaluate("() => document.activeElement.dataset.p") == 'cond' and one.locator('.uc.op').count() == 0
    # the older answer was changed last: the next question is told so, with the version that stands
    ask(page, 'tambahkan volume')
    first = SENT[-1]['turns'][0]
    assert first['ask']['conds'][0]['v'] == 45.5 and first['hand'] and first['touched'] == 1 and 'hand' not in SENT[-1]['turns'][1]
    # a second change is of what stands; Reset puts the first version back, in one press
    one.locator('[data-a="reset"]').click()
    page.wait_for_function("() => !document.querySelector('.ch0')")
    assert SCREENS[-1]['ask']['conds'][0]['v'] == 40 and 'change' not in SCREENS[-1]
    # the last part does not go: there is nothing left to look for
    two.locator('.ed-x').first.click()
    page.wait_for_function("() => document.body.innerText.includes('Nothing is left to look for')")
    assert two.locator('.un .ed-x').count() == 1
    # the chips keep to the width, one height each, and a press beside the menu closes it
    open_menu(page, two)
    page.mouse.click(3, 3)
    assert page.locator('.ed-m').count() == 0
    assert page.evaluate("() => document.documentElement.scrollWidth <= innerWidth && new Set([...document.querySelectorAll('.uc.ed')].map(x => x.offsetHeight)).size === 1")


PRESSED = """(k) => new Promise(ok => { const at = performance.now(); document.querySelectorAll('.an')[k].querySelector('.un [data-p="cond"]').click(); const look = () => document.querySelector('.ed-m h4') ? ok(performance.now() - at) : requestAnimationFrame(look); queueMicrotask(() => queueMicrotask(look)) })"""


def test_a_menu_is_there_when_its_chip_is_pressed(page):
    """ERRORS M2090 (the user 2027-01-02: "klik satu, membuka drop down sedikit ada lambat, tidak langsung instan"): each opening waited for the way to the service and back, each choice for two of them one after the other. The menus of all the chips of an answer
    are asked for in one request before any is pressed: of the newest as it comes, of an older one when the pointer comes to its chips; the menu after a choice is asked for beside that choice."""
    ask(page, 'RSI di bawah 40')
    ask(page, 'rsi')
    page.wait_for_timeout(500)
    asked = [m for m in MENUS if 'parts' in m]
    assert len(asked) >= 1 and all(len(m['parts']) == len({(x['k'], x['v']) for x in m['parts']}) for m in asked), asked
    try:
        SLOW[1] = .6
        n = len(MENUS)
        took = page.evaluate(PRESSED, 1)
        assert took < 60 and len(MENUS) == n, f'the newest: {took:.0f} ms, {len(MENUS) - n} requests'
        page.keyboard.press('Escape')
        # an older answer: asked for when the pointer comes to it, once
        page.locator('.an').nth(0).locator('.un').dispatch_event('pointerover', {'bubbles': True})
        page.wait_for_timeout(900)
        n, took = len(MENUS), page.evaluate(PRESSED, 0)
        assert took < 60 and len(MENUS) == n, f'an older one: {took:.0f} ms, {len(MENUS) - n} requests'
        # a choice stands at once, and the menu after it comes with the answer: asked for beside it, and not again
        SCREENS.clear(), MENUS.clear()
        name = page.locator('.ed-m button[data-c]:not(.on)').first.inner_text()
        assert page.locator('.ed-m').get_by_role('button', name=name, exact=True).first.evaluate("async e => { e.click(); await 0; return e.classList.contains('on') && e.getAttribute('aria-pressed') === 'true' && e.parentElement.querySelectorAll('button.on').length === 1 }"), name
        page.wait_for_function("() => !document.querySelector('.ed-m.ed-w')")
        page.wait_for_timeout(300)
        assert len(SCREENS) == 1 and [m.get('change') for m in MENUS] == [SCREENS[0]['change']] and len(MENUS[0]['parts']) >= 1, MENUS
        # one that cannot be worked out: the choice that stood is back
        page.locator('.ed-m input').first.fill('99')
        page.keyboard.press('Enter')
        page.wait_for_function("() => document.body.innerText.includes('Nothing is left to look for') && !document.querySelector('.ed-m.ed-w')")
        assert page.locator('.ed-m input').first.input_value() != '99'
    finally:
        SLOW[1] = 0


@pytest.mark.parametrize('what', ['a chip', 'the plus'])
def test_a_page_older_than_the_site_says_so_and_opens_again(page, what):
    """ERRORS M2084 (the user 2027-01-02, with a picture: "tidak bisa dibuka dan belum ada tombol tambahan"): the page had stood open over a deploy, and the file of the menu, named by its version, was gone. It said "Try again", which never helps. A file that is missing for good is told as that, with the way out;
    one that did not come this time is still asked for again."""
    press = '.un .uc .ed-b' if what == 'a chip' else '.un .ed-a'
    name = 'parts' if what == 'a chip' else 'add'
    ask(page, 'RSI di bawah 40')
    page.route(f'**/assets/{name}-*.js', lambda r: r.abort())
    page.locator(press).first.click()
    page.wait_for_function("() => /Try again/.test(document.querySelector('#toast').innerText)")
    page.wait_for_timeout(300)
    assert page.locator('#toast button').count() == 0, 'the way to the site is gone for a moment: no word of a new version'
    page.unroute(f'**/assets/{name}-*.js')
    page.route(f'**/assets/{name}-*.js', lambda r: r.fulfill(status=404, json={'error': {'code': 'NOT_FOUND'}}))
    page.locator(press).first.click()
    page.wait_for_function("() => document.querySelector('#toast').innerText.replace(/\\s+/g, ' ').trim() === 'EDGE was updated while this page was open. Reload to go on. Reload'")
    with page.expect_navigation():
        page.locator('#toast button').click()


def test_something_is_added_by_hand_with_the_plus(page):
    """EXEC UD1175 A (the user 2027-01-02: "bisa saya tamnahkan scr mandiri? / mis. di ss ada tombol buttoj plus"; the pictures "Sesuai, bangun"): the "+" at the end of the chips opens a window of every indicator, stock, sector and index; what is taken is worked out at once with no model, the menu of a new
    figure opens by itself, "Only show" makes it a column and the menu goes on with it; two days and brokers by their codes are chosen in the same menu."""
    page.route('**/names', lambda r: r.fulfill(json=NAMED))
    ask(page, 'RSI di bawah 40')
    card, asked = page.locator('.an').first, len(SENT)
    SCREENS.clear()
    plus = card.locator('.un .ed-a')
    look = plus.evaluate("e => { const c = [...e.parentElement.querySelectorAll('.uc.ed')].at(-1), a = e.getBoundingClientRect(), b = c.getBoundingClientRect(); return { last: e === e.parentElement.lastElementChild || e.nextElementSibling?.matches('button,a,span'), high: Math.round(a.height - 28), mid: a.top > b.bottom ? 0 : Math.abs((a.top + a.bottom) / 2 - (b.top + b.bottom) / 2) } }")
    assert look['last'] and look['high'] == 0 and look['mid'] <= .5, look
    plus.click()
    win = page.locator('.ed-m')
    page.locator('.ed-m .ed-s').wait_for()
    assert win.inner_text().split('\n') == ['Often used', 'RSI', 'Momentum', 'Foreign net buying', 'Net buying', 'Market', 'Stocks', 'Sector', 'Index', 'Updates instantly. No AI, no cost.'] and win.locator('.ed-s').get_attribute('placeholder') == 'Search 3 indicators, stocks, sectors' and plus.get_attribute('aria-expanded') == 'true'
    box, view = win.bounding_box(), page.viewport_size
    assert 0 <= box['x'] and box['x'] + box['width'] <= view['width'] and box['y'] >= 0 and box['y'] + box['height'] <= view['height'], box
    # Escape closes it and gives the "+" the focus back; a press on the "+" again closes it too
    page.keyboard.press('Escape')
    assert win.count() == 0 and page.evaluate("() => document.activeElement.dataset.a") == 'add'
    plus.click()
    page.locator('.ed-m .ed-s').wait_for()
    plus.click()
    assert win.count() == 0
    # a word it is found by, Enter: worked out, and the menu of what is new stands open
    plus.click()
    page.locator('.ed-m .ed-s').fill('loaders')
    page.locator('.ed-l button', has_text='Gap to loaders line').wait_for()
    page.keyboard.press('Enter')
    page.locator('.ed-m h4').wait_for()
    assert SCREENS[-1]['change'] == {'k': 'fig', 'v': 'FL51', 'add': 1} and card.locator('.uc.op [data-p="cond"]').get_attribute('data-v') == 'c9'
    rows = win.locator('.ed-r').evaluate_all("es => es.map(e => e.innerText.replace(/\\n/g, ' '))")
    assert rows == ['Use as Filter Only show', 'Price Below Up to above', 'Brokers All Institutions Individual Institutions + Individual Mixed Niche Choose brokers…', 'Period 5d 10d 20d 40d 26 Nov to 23 Dec'], rows
    assert win.locator('input[data-r="1"]').input_value() == '2%' and win.evaluate('e => e.scrollWidth - e.clientWidth') == 0
    # two days: the earlier one first however they are chosen, and a day outside the data changes nothing
    day = "(e, v) => { e.value = v; e.dispatchEvent(new Event('change', { bubbles: true })) }"
    win.locator('input[data-d="from"]').evaluate(day, '2026-11-02')
    page.wait_for_function("() => !document.querySelector('.ed-w')")
    assert SCREENS[-1]['change'] == {'k': 'cond', 'v': 'c9', 'set': 'dates', 'to': {'from': '2026-11-02', 'to': '2026-12-23'}}
    n = len(SCREENS)
    win.locator('input[data-d="from"]').evaluate(day, '2024-01-02')
    assert len(SCREENS) == n and win.locator('input[data-d="from"]').input_value() == '2026-11-26'
    # brokers by their codes: the shared window, whose choice is worked out, and the menu stands open again; none chosen counts all of them
    win.locator('button', has_text='Choose brokers').click()
    pick = page.locator('.bpk')
    pick.wait_for()
    assert win.count() == 0
    pick.locator('.bpk-r', has_text='UBS').first.locator('button', has_text='Foreign').click()
    pick.locator('button', has_text='Apply').click()
    page.locator('.ed-m h4').wait_for()
    assert SCREENS[-1]['change'] == {'k': 'cond', 'v': 'c9', 'set': 'br', 'to': 'AK:F'}, SCREENS[-1]['change']
    # only shown from now on: the same menu, of the column
    win.locator('button', has_text='Only show').click()
    page.wait_for_function("() => !document.querySelector('.ed-w') && document.querySelector('.uc.op [data-p=\"col\"]')")
    assert SCREENS[-1]['change'] == {'k': 'cond', 'v': 'c9', 'set': 'use', 'to': 'col'} and win.count() == 1
    page.keyboard.press('Escape')
    # a list by its name, in two presses
    card.locator('.un .ed-a').click()
    page.locator('.ed-l button', has_text='Sector').click()
    assert win.locator('.ed-l button').all_inner_texts() and win.locator('.ed-k').inner_text() == 'Sector'
    win.locator('.ed-l button', has_text='Energy').click()
    page.wait_for_function("() => !document.querySelector('.ed-m')")
    assert SCREENS[-1]['change'] == {'k': 'sec', 'v': 'Energy', 'add': 1} and len(SENT) == asked, 'no model was asked'
    assert page.evaluate("() => document.documentElement.scrollWidth <= innerWidth")


def test_columns_are_added_beside_the_same_stocks(page):
    """UD1031 (the user 2026-12-29: "Bangun dengan menu A"; ERRORS M1687): asked for in words or ticked in the menu, a column changes no stock and no order, the logos stay, no model is asked by the menu, and the Screener is
    opened with the same columns."""
    codes = "() => [...[...document.querySelectorAll('.an')].at(-1).querySelectorAll('tr[data-t]')].map(r => r.dataset.t)"
    ask(page, 'RSI di bawah 40')
    before = page.evaluate(codes)
    assert len(before) > 4
    ask(page, 'tambahkan kolom RSI dan net asing 5 hari')
    card = page.locator('.an').last
    said = card.locator('p').first.inner_text()
    assert said.startswith('Kolom RSI 14 dan Foreign net buying, 5 days ditambahkan. Sahamnya tetap sama: 207 saham'), said
    assert page.evaluate(codes) == before and card.locator('.cl0 .uc').all_inner_texts() == ['RSI 14', 'Foreign net buying, 5 days']
    look = card.evaluate("""e => { const w = e.querySelector('.rt-w'), r = e.querySelector('tr[data-t]'); return { logos: [...e.querySelectorAll('tr[data-t] .fc, tr[data-t] [data-logo]')].length > 0,
        heads: [...e.querySelectorAll('th')].filter(h => h.offsetWidth).map(h => h.innerText.replace(/\\s+/g, ' ').trim()), tall: r.getBoundingClientRect().height, page: document.documentElement.scrollWidth - innerWidth, cut: w.scrollWidth - w.clientWidth } }""")
    assert look['logos'] and look['page'] <= 0 and look['heads'][0] == 'Stock' and any('RSI 14' in h for h in look['heads'][1:]) and any('Foreign net' in h for h in look['heads'][1:]), look
    if page.viewport_size['width'] < 500:
        assert 'RSI 14' in look['heads'][1] and 'Foreign net' in look['heads'][2], f'what was asked for stands first on a phone: {look}'
    # the menu: what the table shows is ticked; a tick asks the screen again, no model, and the menu stays with the focus on the tick
    asked, screens = len(SENT), len(SCREENS)
    card.locator('[data-a="cols"]').click()
    menu = page.locator('.cp0')
    menu.locator('label').first.wait_for()
    box = menu.bounding_box()
    assert box['x'] >= 0 and box['x'] + box['width'] <= page.viewport_size['width'] and box['y'] >= 0 and box['y'] + box['height'] <= page.viewport_size['height'], box
    room = menu.evaluate("e => { const l = e.querySelector('.cp-l'), b = [...document.querySelectorAll('.an [data-a=cols]')].at(-1).getBoundingClientRect(); return { seen: l.clientHeight, all: l.scrollHeight, up: b.top, down: innerHeight - b.bottom, field: getComputedStyle(e.querySelector('#cpq')).boxShadow } }")
    assert room['all'] - room['seen'] < 2 or box['height'] > min(560, max(room['up'], room['down'])) - 60, f'as tall as the room there is: {room} {box}'
    assert room['field'] == 'none', 'one box around the search, not two'
    assert menu.get_by_label('RSI 14').is_checked() and not menu.get_by_label('Market capitalisation').is_checked()
    menu.get_by_label('Market capitalisation').check()
    card.locator('.cl0 .uc').nth(2).wait_for()
    assert len(SENT) == asked and len(SCREENS) == screens + 1 and SCREENS[-1]['ask']['cols'][-1] == {'own': 'cap'} and page.evaluate(codes) == before
    assert menu.is_visible() and menu.get_by_label('Market capitalisation').is_checked()
    menu.locator('#cpq').fill('stochastic')
    assert menu.locator('label').all_inner_texts()[0].startswith('Indicator number 7')
    page.keyboard.press('Escape')
    menu.wait_for(state='detached')
    assert page.evaluate("() => document.activeElement.dataset.a") == 'cols'
    # a cross takes one away; "Usual columns" all of them
    card.locator('.cl0 [data-x][data-v="k1"]').click()
    page.wait_for_function("() => [...document.querySelectorAll('.an')].at(-1).querySelectorAll('.cl0 .uc').length === 2")
    assert SCREENS[-1]['change'] == {'k': 'col', 'v': 'k1', 'off': 1} and page.evaluate(codes) == before
    # "Open in Screener" carries them
    card.locator('[data-a="open"]').click()
    page.wait_for_function("() => sessionStorage.getItem('scrn.open')")
    kept = json.loads(page.evaluate("() => sessionStorage.getItem('scrn.open')"))
    assert [c.get('i') or c['own'] for c in kept['cols']] == ['fnet', 'cap'], kept
    card.locator('[data-a="cols"]').click()
    menu.get_by_role('button', name='Usual columns').click()
    page.wait_for_function("() => ![...document.querySelectorAll('.an')].at(-1).querySelector('.cl0')")
    assert SCREENS[-1]['ask']['cols'] == [] and page.evaluate(codes) == before


def test_the_columns_menu_says_so_when_it_cannot_be_read(page):
    ask(page, 'RSI di bawah 40')
    page.route('**/ai-screener/v1/columns', lambda r: r.fulfill(status=503, json={'error': {'code': 'X', 'message': 'no'}}))
    page.click('.an [data-a="cols"]')
    page.get_by_text('The columns could not be loaded. Close this and try again.').wait_for()
    page.unroute('**/ai-screener/v1/columns')
    page.click('.an [data-a="cols"]')                            # shut
    page.click('.an [data-a="cols"]')
    page.locator('.cp0 label').first.wait_for()


def test_an_answer_of_one_stock_has_its_chart_above_the_details(page):
    """UD1032 (the user 2026-12-29: "Chart otomatis", "Kalau di HP, dikasih drop down aja, see the chart misalkan. Chart di atas."): in the card under the stock's name, under the one row of a list; a phone folds it, and it stays as it was left."""
    phone = page.viewport_size['width'] < 500
    shape = """e => { const h = e.querySelector('.hg'), c = h?.querySelector('.kx-c'), b = x => x.getBoundingClientRect(), t = e.querySelector('table'); return h && { fold: h.tagName, open: h.open ?? true, seen: c.checkVisibility(), under: !!e.querySelector('.kx-h') && b(h).top >= b(e.querySelector('.kx-h')).bottom - 1,
        over: !t || b(h).bottom <= b(t).top + 1, wide: b(c).width <= b(e).width, logo: !!e.querySelector('.fc'), page: document.documentElement.scrollWidth - innerWidth } }"""
    ask(page, 'berchart tren')
    card = page.locator('.an').last
    card.locator('.hg').wait_for()
    m = card.evaluate(shape)
    assert m['under'] and m['over'] and m['wide'] and m['logo'] and m['page'] <= 0 and m['fold'] == ('DETAILS' if phone else 'DIV') and m['seen'] is (not phone), m
    assert card.locator('.by').inner_text() == 'No AI was asked, no cost'
    if phone:
        fold = card.locator('.hg>summary')
        assert fold.inner_text() == 'See the chart' and fold.bounding_box()['height'] >= 36
        fold.click()
        page.wait_for_timeout(100)
        assert fold.inner_text() == 'Hide the chart' and card.evaluate(shape)['seen']
        page.set_viewport_size({'width': 360, 'height': 844})
        page.wait_for_timeout(200)
        assert card.evaluate(shape)['open'], 'drawn again for another width it stays open'
        page.set_viewport_size({'width': 390, 'height': 844})
        page.wait_for_timeout(200)                               # drawn again 80 ms after the width changed: what was read before that is another chart
    # the pointer reads the candles, as on every chart of the page
    c = card.locator('.kx-c')
    c.scroll_into_view_if_needed()
    before, box = card.locator('.kx-o').inner_text(), c.bounding_box()
    page.mouse.move(box['x'] + box['width'] * .3, box['y'] + 40)
    assert card.locator('.kx-o').inner_text() != before
    # a list of one: under its row, over the buttons; no day found: the chart alone; which stock is meant: a sentence, no button
    ask(page, 'berchart satu saham')
    where = page.locator('.an').last.evaluate("e => [...e.querySelector('.rt').children].map(x => x.className.split(' ').at(-1))")
    assert where == ['rt-w', 'hg', 'rt-f'], where
    ask(page, 'berchart kapan')
    last = page.locator('.an').last
    assert last.locator('table').count() == 0 and last.locator('.kx .hg').count() == 1 and last.locator('.kx-h .fc').count() == 1
    ask(page, 'berchart keluarin')
    assert page.locator('.an').last.locator('button:not(.wy):not([data-ra])').count() == 0 and page.locator('.an').last.locator('p').first.inner_text() == 'Mau chart saham yang mana?'


def test_the_days_of_an_answer_are_marked_on_its_chart_with_the_numbers_of_its_table(page):
    """EXEC UD1152 (the user 2026-12-31: "kita pakai opsi 4 saja. Kalau AI disuruh remark, dia tinggal tambahin komennya sama seperti opsi 10"): a band and a number a day, the same number in the table, a line for each under the chart where it was asked for."""
    shape = """e => { const b = x => x.getBoundingClientRect(), s = e.querySelector('.kx-c'), t = e.querySelector('.ms0 table'), n = x => [...x].map(y => y.textContent.trim()); const pins = [...e.querySelectorAll('.kx-pin circle')].map(b), bands = [...e.querySelectorAll('.kx-mk')].map(b);
        return { pins: n(e.querySelectorAll('.kx-pin')), rows: n(e.querySelectorAll('.ms0 .kp:not(.no)')), told: n(e.querySelectorAll('.kn li>i')), notes: n(e.querySelectorAll('.kn li>span')), over: b(s).bottom <= b(t).top, in: pins.every(p => p.left >= b(s).left - 1 && p.right <= b(s).right && p.top >= b(s).top), on: pins.every((p, k) => Math.abs((p.left + p.right) / 2 - (bands[k].left + bands[k].right) / 2) < 1),
            apart: pins.every((p, k) => pins.slice(k + 1).every(q => Math.abs(p.left - q.left) > 16 || Math.abs(p.top - q.top) > 16)), line: [...e.querySelectorAll('.ms0 tbody tr')].map(r => Math.round(b(r).height)), page: document.documentElement.scrollWidth - innerWidth } }"""
    for q, notes in (('ditandai', []), ('ditandai dengan remark', ['catatan 1', 'catatan 2', 'catatan 3'])):
        ask(page, q)
        card = page.locator('.an').last
        card.locator('.kx-c').wait_for(state='attached')
        if page.viewport_size['width'] < 500:
            card.locator('.hg>summary').click()
        page.wait_for_timeout(120)
        m = card.evaluate(shape)
        assert m['pins'] == ['1', '2', '3'] and m['told'] == (['1', '2', '3'] if notes else []) and m['notes'] == notes, m
        assert sorted(m['rows']) == ['1', '2', '3'] and m['over'] and m['in'] and m['on'] and m['apart'] and m['page'] <= 0 and max(m['line']) - min(m['line']) <= 1, m
    # a head wider than its table: the rows still reach both edges of the card (ERRORS M1950)
    ask(page, 'angka satu kolom')
    w = page.locator('.an').last.evaluate("e => { const t = e.querySelector('.rt table'), b = t.closest('.rt'); return [t.getBoundingClientRect().width, b.clientWidth, b.querySelector('.kx-h').getBoundingClientRect().width] }")
    assert abs(w[0] - w[1]) <= 1 and abs(w[1] - w[2]) <= 1, w


def test_a_row_of_several_stocks_opens_in_its_place(page):
    """EXEC UD1154 (the user 2026-12-31: "1 sahamnya dibuatkan opsi, jadi bisa langsung kelihatan kalau diklik"): asked of the service once, no model; closed and opened again without it; the window of all rows does the same."""
    rows = "e => [...e.querySelectorAll('tbody tr:not(.sz)')].filter(r => r.cells.length > 1).map(r => r.querySelector('b').textContent + (r.ariaExpanded === 'true' ? ' open' : ''))"
    ask(page, 'angka terbuka')
    card, n = page.locator('.an').last, page.locator('.an').count()
    SCREENS.clear()
    first = card.locator('tr[data-c="Consumer Non-Cyclicals"]')
    first.focus()
    page.keyboard.press('Enter')
    card.locator('tr.sb0').first.wait_for()
    assert card.evaluate(rows)[:5] == ['Energy', 'Consumer Non-Cyclicals open', ROWS[1]['t'], ROWS[0]['t'], 'Moon'] or card.evaluate(rows)[:5] == ['Energy', 'Consumer Non-Cyclicals open', ROWS[0]['t'], ROWS[1]['t'], 'Moon']
    sent, = SCREENS
    assert sent['row'] == ['Consumer Non-Cyclicals'] and {'ask', 'table'} <= set(sent) and page.locator('.an').count() == n
    assert page.evaluate('document.activeElement.dataset.c') == 'Consumer Non-Cyclicals', 'the focus stays on the row'
    look = card.evaluate("""e => { const b = x => x.getBoundingClientRect(), p = e.querySelector('tr[aria-expanded=true]'), c = e.querySelector('tr.sb0'), name = b(p.querySelector('b')), chev = p.querySelector('.gn0'); return { one: name.height < 20 && b(p).height <= 44, in: b(c.querySelector('.fc')).left - name.left, logo: !!c.querySelector('.fc'), page: document.documentElement.scrollWidth - innerWidth, under: b(c).top - b(p).bottom, small: b(c).height <= b(p).height, pad: parseFloat(getComputedStyle(chev).paddingLeft) } }""")
    assert look['one'] and abs(look['in']) <= 1 and look['logo'] and look['page'] <= 0 and abs(look['under']) <= 1 and look['small'] and look['pad'] == 19, look
    first.click()
    assert card.locator('tr.sb0').count() == 0
    first.click()
    assert card.locator('tr.sb0').count() == 2 and len(SCREENS) == 1, 'they stay with the answer'
    # a refusal is said and the row is shut again
    card.locator('tr[data-c="Moon"]').click()
    page.locator('#toast', has_text='no row').wait_for()
    assert card.locator('tr[data-c="Moon"]').get_attribute('aria-expanded') == 'false'
    # the window of all rows: it counts sectors, opens a row there, and the list stays where it is
    card.locator('[data-a="all"]').click()
    page.locator('.lw tr[data-t]').first.wait_for()
    assert page.locator('.lw [role=status]').inner_text() == '17 sectors'
    page.locator('.lw tr[data-c="Energy"]').click()
    page.wait_for_function('document.querySelectorAll(".lw tr.sb0").length === 4')
    assert page.locator('.lw [role=status]').inner_text() == '17 sectors'
    assert page.locator('.lw').evaluate("e => new Set([...e.querySelectorAll('tbody tr[data-t]')].map(r => Math.round(r.getBoundingClientRect().height))).size") == 1
    page.keyboard.press('Escape')
    page.wait_for_function('!document.querySelector(".lw")')
    assert card.locator('tr.sb0').count() == 4


def test_no_table_leaves_its_logos_out(page, monkeypatch):
    """The user 2026-12-29: "ini janga lupa LOGO.. WAJIB", "jangan kau lupa logo": two long heads at 390 and 360 px took the logos from every row; now a long head has two lines, and what still has no room is a swipe away."""
    head = lambda k, t: {'id': f'c{k}', 'text': t, 'head': t, 'kind': 'number', 'unit': '', 'tf': '1h'}        # noqa: E731
    monkeypatch.setitem(WORDS, 'conds', [head(1, 'Peaks and bottoms'), head(2, 'Stochastic'), head(3, 'Average volume of days')])
    monkeypatch.setitem(ASK, 'conds', [{**ASK['conds'][0], 'id': f'c{k}'} for k in (1, 2, 3)])
    for r in ROWS:
        monkeypatch.setitem(r, 'cells', {f'c{k}': {'ok': True, 'v': 123456.5, 'ago': None} for k in (1, 2, 3)})
    ask(page, 'RSI di bawah 40')
    for width in (page.viewport_size['width'], 390, 360):
        page.set_viewport_size({'width': width, 'height': 844})
        page.wait_for_timeout(200)
        m = page.locator('.an').last.evaluate("""e => { const w = e.querySelector('.rt-w'), t = w.querySelector('table'), r = e.querySelector('tr[data-t]'); return { nl: t.classList.contains('nl'), logo: r.querySelector('.fc').getBoundingClientRect().width,
            touch: [...e.querySelectorAll('tr[data-t]')].some(r => { const g = document.createRange(), b = r.cells[0].querySelector('b'), c = [...r.cells].slice(1).find(x => !x.hidden); g.selectNodeContents(b); const right = g.getBoundingClientRect().right; g.selectNodeContents(c); return g.getBoundingClientRect().left < right + 3 }), room: w.scrollWidth - w.clientWidth, stay: getComputedStyle(r.cells[0]).position, page: document.documentElement.scrollWidth - innerWidth } }""")
        assert not m['nl'] and not m['touch'] and m['logo'] >= 16 and m['page'] <= 0 and (m['room'] <= 1 or m['stay'] == 'sticky'), (width, m)
