"""Every stock's logo, small, for the prototype: python3 all_logos.py <real_sector.json> <logos.json>. From the publisher's own sources (publisher.py logo_image); needs Pillow."""
import base64, io, json, sys
from concurrent.futures import ThreadPoolExecutor
from pathlib import Path
sys.path.insert(0, str(Path(__file__).resolve().parents[3] / 'apps/terminal-publisher'))
import publisher as P  # noqa: E402
from PIL import Image  # noqa: E402
tickers = json.loads(json.load(open(sys.argv[1], encoding='utf-8'))['files']['file/sector-meta'])['stocks']['ticker']; ids = P.tradingview_logoids()
def small(t):
    g = P.logo_image(t, ids.get(t))
    if not g: return None
    if g[1] == 'svg': return 'data:image/svg+xml;base64,' + base64.b64encode(g[0]).decode() if len(g[0]) < 6000 else None
    b = io.BytesIO(); Image.open(io.BytesIO(g[0])).convert('RGBA').resize((48, 48)).quantize(64).save(b, 'PNG', optimize=True); return 'data:image/png;base64,' + base64.b64encode(b.getvalue()).decode()
with ThreadPoolExecutor(24) as ex: got = {t: v for t, v in zip(tickers, ex.map(small, tickers)) if v}
json.dump(got, open(sys.argv[2], 'w')); print(len(got), 'of', len(tickers), round(sum(map(len, got.values())) / 1e6, 2), 'MB')
