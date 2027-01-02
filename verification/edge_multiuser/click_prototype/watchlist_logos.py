"""The Watchlist's table with the stocks' logos: python3 watchlist_logos.py <real_watchlist.json>. The logos come from the publisher's own sources (publisher.py logo_image)."""
import base64, json, sys, time
from concurrent.futures import ThreadPoolExecutor
from pathlib import Path
sys.path.insert(0, str(Path(__file__).resolve().parents[3] / 'apps/terminal-publisher'))
import publisher as P  # noqa: E402
d = json.load(open(sys.argv[1], encoding='utf-8')); tickers = json.loads(d['files']['file/watchlist-stocks'])['ticker']; ids = P.tradingview_logoids()
with ThreadPoolExecutor(8) as ex:
    got = dict(zip(tickers, ex.map(lambda t: P.logo_image(t, ids.get(t)), tickers)))
d['logos'] = {t: f"data:image/{'svg+xml' if g[1] == 'svg' else g[1]};base64,{base64.b64encode(g[0]).decode()}" for t, g in got.items() if g}
d['day'] = json.loads(d['files']['file/watchlist-stocks'])['prices_through']
d['files']['lists'] = d['files']['file/watchlist-lists']
d['store'] = {k: json.dumps(v) for k, v in {'edge.watchlist.view': {'active': '', 'view': 'table'}, 'edge.watchlist.logos': {'at': 4102444800000, 'map': {t: 'x' for t in d['logos']}}}.items()}
json.dump(d, open(sys.argv[1], 'w', encoding='utf-8')); print(len(d['logos']), 'logos of', len(tickers), {g[2] for g in got.values() if g}, 'none:', [t for t, g in got.items() if not g])
