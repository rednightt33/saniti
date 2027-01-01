"""One HTML file of capture.cjs's copies, the player and the agreed changes: python3 build.py <guest.json> <free.json> <out.html> [real_<page>.json ...] [logos.json]. The file holds market data: never in Git."""
import base64, gzip, json, sys
from pathlib import Path
HERE = Path(__file__).parent
d = {'assets': {}, 'css': {}, 'htmls': {}, 'who': {}, 'real': {}}
real = []                                # each page that runs, packed by itself and unpacked when it is first opened
for f in sys.argv[4:]:
    x = json.load(open(f, encoding='utf-8'))
    if 'tab' in x:
        real.append(f'<script id="real-{x["tab"]}" type="application/octet-stream">' + base64.b64encode(gzip.compress(json.dumps(x, ensure_ascii=False).encode(), 9)).decode() + '</script>')
        print(x['tab'], round(len(real[-1]) / 1e6, 1), 'MB')
    else:
        d['logos'] = x                   # all_logos.py
for f in sys.argv[1:3]:
    x = json.load(open(f, encoding='utf-8'))
    for k in ('assets', 'css', 'htmls'):
        d[k].update(x[k])
    d['who'][x['who']] = {k: x[k] for k in ('pages', 'box', 'at', 'commit')}
# what Free holds and the copy could not be given: the stand-in answers with a visitor's data (visitor_front.py)
free = d['who'].get('free', {}).get('pages', {}).get('terminal', {}).get('does', {})
for k in ('5 minutes', '15 minutes', '1 hour', '4 hours'):
    if f'page|{k}' in free:
        free[f'page|{k}'] = {'says': 'membuka grafik intraday BBCA (di live; gambarnya belum disalin)'}
own = lambda f: (HERE / f).read_text(encoding='utf-8')
d['after'] = {'terminal': own('terminal_after.js'), **{t: own('closed.js') + own(t + '_after.js') for t in ('broker_pnl', 'screener2', 'pattern_scan', 'radar')}}
rules = json.loads((HERE / 'rules.json').read_text(encoding='utf-8'))
data = base64.b64encode(gzip.compress(json.dumps(d, ensure_ascii=False).encode(), 9)).decode()
out = (HERE / 'player.html').read_text(encoding='utf-8').replace('/*RULES*/', json.dumps(rules, ensure_ascii=False, indent=1).replace('</', '<\\/')).replace('/*DATA*/', data).replace('<!--REAL-->', ''.join(real))
Path(sys.argv[3]).write_text(out, encoding='utf-8')
print(sys.argv[3], round(len(out) / 1e6, 1), 'MB')
