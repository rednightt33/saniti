"""takes the six pictures of the mockup and writes the pictures-only page"""
import base64, json, os, subprocess
from concurrent.futures import ThreadPoolExecutor
F = json.load(open('data.json'))['F']
ix = lambda i: next(k for k, f in enumerate(F) if f['id'] == i)
A, B = ix('FL11'), ix('I13')
S = [
    ('1_open', 'The page as it opens', '1384', '860', '0', []),
    ('2_broker', 'A broker filter open: settings, ready choices, stocks left per choice; at least 2 of 3 filters', '1384', '900', '0', ['[data-g="1"]', '[data-g="2"]', f'[data-open="f{A}"]', f'@[data-u="f{A}"][data-set="0"]~3', '[data-c="1"]', '[data-l="n"]']),
    ('3_ready', 'Ready screens and saved screens', '1384', '860', '0', ['#scrb']),
    ('4_dark', 'Dark theme: RSI on 1h bars, ranked by two columns', '1384', '900', '1', ['[data-g="1"]', '[data-g="6"]', f'[data-open="f{B}"]', f'@[data-u="f{B}"][data-set="tf"]~2', '[data-c="2"]', '[data-th="c"]', '[data-th="p"]']),
    ('5_phone', 'Phone: results', '390', '844', '0', []),
    ('6_phone_filters', 'Phone: filters', '390', '844', '0', ['.fopen', '[data-open="a1"]']),
]
env = dict(os.environ, DSF='2')
def shot(s): return subprocess.run(['node', 'shot.cjs', 'shots/' + s[0], *s[2:5], *s[5]], env=env, capture_output=True, text=True)
with ThreadPoolExecutor(3) as ex:
    for s, r in zip(S, ex.map(shot, S)): print(s[0], r.returncode, r.stdout.strip()[:200])
b = lambda n: base64.b64encode(open(f'shots/{n}.png', 'rb').read()).decode()
fig = ''.join(f'<figure style="max-width:{int(s[2])}px"><figcaption>{s[1]}</figcaption><img alt="{s[1]}" src="data:image/png;base64,{b(s[0])}"></figure>' for s in S)
open('screener_pictures.html', 'w', encoding='utf8').write('<!DOCTYPE html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>Screener mockup: pictures</title><style>body{margin:0;padding:24px 16px;background:#eceef1;color:#222;font:500 14px/1.5 system-ui,sans-serif}figure{margin:0 auto 32px}figcaption{margin-bottom:8px}img{display:block;width:100%;height:auto;border-radius:8px;box-shadow:0 1px 4px rgba(0,0,0,.18)}</style></head><body>' + fig + '</body></html>')
print(os.path.getsize('screener_pictures.html') // 1024, 'KB')
