"""One HTML file of capture.cjs's copies, the player and the agreed changes: python3 build.py <guest.json> <free.json> <out.html> [real_<page>.json ...] [logos.json] [--only=<page>]. With --only the file holds that one module (and the sign-in page). The file holds market data: never in Git."""
import base64, gzip, json, re, sys
from pathlib import Path
HERE = Path(__file__).parent
only = next((a[7:] for a in sys.argv if a.startswith('--only=')), None)
sys.argv = [a for a in sys.argv if not a.startswith('--only=')]
d = {'assets': {}, 'css': {}, 'htmls': {}, 'who': {}, 'real': {}}
# what the built page itself must do otherwise, as (its text, the other): the small Institutional vs Retail panel starts at its first figure, never at blank days, whether it follows the chart or is zoomed by itself (the user 2027-01-01: "jangan sampai ada kotak putih")
FIRST = 'const __v=c({window:i.w})?.value,__f=Math.max(0,__v?__v.findIndex(y=>y!==null):0);'
PATCH = {'leaderboard': [      # leaderboard_after.js: a two-sided window opens on its red range, a sector window on its first sector, the scatter's window on what is sold most; a chosen stock is marked where it may be named
             ('(Y.range=null);const m=()=>Y.range?.at??null', '(Y.range=null);{const __b=new Set(o.map(C=>C.s.t)),__i=c.findIndex(C=>__b.has(C.t)),__a=[__i,c.length-1];window.__range=()=>Y.range?.of??null;window.__red=null;if(["f1","f2","f3","f6","p4"].includes(e.id)&&__i>=0){window.__red=A(__a);Y.range||=({at:__a,of:A(__a)})}}const m=()=>Y.range?.at??null'),
             ('t.innerHTML=e==="p2"?`<div class="p2lg">', 'Y.wsec??=[...a.rows].sort((p,q)=>(q.last??q.net)-(p.last??p.net))[0]?.sec??null;t.innerHTML=e==="p2"?`<div class="p2lg">'), ('base:[{k:"v",dir:-1}]},bn);let A=null', 'base:[{k:"v",dir:e==="f4"?1:-1}]},bn);let A=null'),
             ('sortSet:"",sel:M.sel,range:null', 'sortSet:"",sel:["spnet","spcons","b4","b5","b6"].includes(e)?null:M.sel,range:null'),      # a window whose stocks are numbers does not open on the one pressed on the page
             ('sel:()=>M.sel,pick:hn,mark:', 'sel:()=>window.__mark?window.__mark(e,t,M.sel):M.sel,pick:hn,mark:')],
         'broker_pnl': [('wa(s,e.rows,e.mode,i)', 'wa(s,e.rows,e.mode,i,{cross:!0})')],      # the card marks its stock as its window does
         'terminal': [('Ge=w();return{x0:Math.max(0,ge)-.5,x1:Math.min(De,Ge)+.5,y0:-1,y1:1}', 'Ge=w();' + FIRST + 'const __e=Math.max(Math.min(De,Ge),Math.min(Ge,__f+9));return{x0:Math.min(Math.max(__f,ge),__e)-.5,x1:__e+.5,y0:-1,y1:1}'),
                      ('x.F={x0:-.5,x1:Ge+.5,y0:x.F?x.F.y0:-1,y1:x.F?x.F.y1:1}', 'x.F={x0:(()=>{' + FIRST + 'return __f})()-.5,x1:Ge+.5,y0:x.F?x.F.y0:-1,y1:x.F?x.F.y1:1}')]}
real = []                                # each page that runs, packed by itself and unpacked when it is first opened
for f in sys.argv[4:]:
    x = json.load(open(f, encoding='utf-8'))
    if 'tab' in x:
        if only and x['tab'] != only:
            continue
        for a, b in PATCH.get(x['tab'], []):
            assert sum(t.count(a) for t in x['scripts']) == 1, a
            x['scripts'] = [t.replace(a, b) for t in x['scripts']]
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
d['after'] = {'terminal': own('closed.js') + own('terminal_after.js'), 'watchlist': own('watchlist_after.js'), **{t: own('closed.js') + own(t + '_after.js') for t in ('broker_pnl', 'screener2', 'pattern_scan', 'radar', 'sector', 'corp_actions', 'leaderboard')}}
if only:                                 # the module, the page whose frame a page without a copy of its own borrows, and the sign-in page; then only what these draw
    d['only'] = only
    for x in d['who'].values():
        x['frame'] = {k: x['pages']['overview'][k] for k in ('shell', 'does')}
        x['pages'] = {k: v for k, v in x['pages'].items() if k in (only, 'login')}
    d['after'] = {k: v for k, v in d['after'].items() if k == only}
    used = json.dumps(d['who'])
    d['htmls'] = {k: v for k, v in d['htmls'].items() if k in used}
    css = {json.loads(v)['css'] for v in d['htmls'].values()}
    d['css'] = {k: v for k, v in d['css'].items() if k in css}
    drawn = set(re.findall(r'@@([0-9a-f]{12})@@', used + json.dumps(d['htmls']) + json.dumps(d['css'])))
    d['assets'] = {k: v for k, v in d['assets'].items() if k in drawn}
if not only:                             # the Terminal hides its menu and tabs until the pointer comes to the edge: with every module in one file they stay, or there is no way on
    d['htmls'] = {k: v.replace('data-room-menu=\\"hidden\\"', 'data-room-menu=\\"pinned\\"').replace('data-room-tabs=\\"hidden\\"', 'data-room-tabs=\\"pinned\\"') for k, v in d['htmls'].items()}
rules = json.loads((HERE / 'rules.json').read_text(encoding='utf-8'))
d['gate'] = {k: (HERE.parents[1] / 'paywall' / f'{v}_v11.html').read_text(encoding='utf-8') for k, v in (('guest', 'final_1_guest'), ('free', 'final_2_user_free'))}
data = base64.b64encode(gzip.compress(json.dumps(d, ensure_ascii=False).encode(), 9)).decode()
out = (HERE / 'player.html').read_text(encoding='utf-8').replace('/*PI*/', (HERE / 'pi.js').read_text(encoding='utf-8').replace('</', '<\\/')).replace('/*RULES*/', json.dumps(rules, ensure_ascii=False, indent=1).replace('</', '<\\/')).replace('/*DATA*/', data).replace('<!--REAL-->', ''.join(real))
Path(sys.argv[3]).write_text(out, encoding='utf-8')
print(sys.argv[3], round(len(out) / 1e6, 1), 'MB')
