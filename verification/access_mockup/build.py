"""One self-contained HTML of the prototype: python3 build.py <captures folder>. The captures are made by capture.py from the site itself (its tests' made-up data): the shell's markup, its icons, and still copies of the
Overview and the Terminal. The shell's style is taken from static/index.html, cut to the classes the prototype uses."""
import base64, json, pathlib, re, sys
HERE = pathlib.Path(__file__).parent; EDGE = HERE.parents[1] / 'apps/edge-bff'; CAP = pathlib.Path(sys.argv[1])
b64 = lambda p: base64.b64encode(p.read_bytes()).decode()
js, css = (HERE / 'mock.js').read_text(), (HERE / 'mock.css').read_text()
real = {n: (CAP / 'real' / f'{n}.html').read_text() for n in ('guest_leaderboard_d', 'account_menu_d', 'guest_leaderboard_p', 'free_menu_p')}
svg = lambda page, at: re.search(re.escape(at) + r'.*?(<svg.*?</svg>)', real[page], re.S)[1]
icons = {i: svg('guest_leaderboard_d', f'class="nav-{i} ') for i in 'overview sector watchlist terminal screener2 radar corp_actions broker_pnl leaderboard alerts pattern_scan'.split()}
icons |= {'support': svg('guest_leaderboard_d', 'class="side-support'), 'theme': svg('guest_leaderboard_d', 'data-tip="Dark theme"'), 'settings': svg('guest_leaderboard_d', 'data-tip="Settings"'), 'person': svg('guest_leaderboard_d', 'side-signin'),
          'menu': svg('guest_leaderboard_p', 'pages-btn'), 'out': svg('free_menu_p', 'aria-label="Sign out"')}
shots = {f'{n}_{t}': {k: v for k, v in json.loads((CAP / 'snap' / f'{n}_{t}.json').read_text()).items() if k in ('html', 'css')} for n in ('overview', 'terminal') for t in 'dp'}
for s in shots.values(): s['html'] = s['html'].replace('No flow matches the current filters', '')
shell = (EDGE / 'static/index.html').read_text(); shell = '\n'.join(re.findall(r'<style[^>]*>(.*?)</style>', shell, re.S))
def cut(css, names, never=None):
    """The rules of a style sheet whose classes and ids are all in `names`, each in its own words: a browser that tells its rules again loses what stands in a shorthand with a variable."""
    css, out, i = re.sub(r'/\*.*?\*/', '', css, flags=re.S), [], 0
    while i < len(css):
        a = re.compile(r'[{;]').search(css, i)
        if not a: break
        head = css[i:a.start()].strip()
        if css[a.start()] == ';': i = a.end(); out.append(head + ';') if head.startswith('@layer') else None; continue
        d, k = 1, a.end()
        while d: k = re.compile(r'[{}]').search(css, k).end(); d += 1 if css[k - 1] == '{' else -1
        body, i = css[a.end():k - 1], k
        if head.startswith(('@media', '@supports', '@layer', '@container')):
            inner = cut(body, names, never)
            if inner: out.append(f'{head}{{{inner}}}')
        elif head.startswith('@'): out.append(f'{head}{{{body}}}') if head.startswith('@property') else None
        else:
            ok = [x for x in re.split(r',(?![^(]*\))', head) if all(c in names for c in re.findall(r'[.#]([A-Za-z_][\w-]*)', re.sub(r':not\([^)]*\)', '', x))) and not (never and never.search(x))]
            if ok: out.append(f"{','.join(ok)}{{{body}}}")
    return '\n'.join(out)


words = lambda t: set(re.findall(r'[A-Za-z_][\w-]*', t))
shell = cut(shell, words(js + css + ' '.join(real.values())), re.compile('monitor|research|conversation|composer|edge-run|edge-table'))
for s in shots.values(): s['css'] = cut(s['css'], words(s['html']))
for n in ('light', 'dark'): shell = re.sub(rf'url\("?/brand-{n}\.svg[^)]*\)', f'url(data:image/svg+xml;base64,{b64(EDGE / f"static/brand-{n}.svg")})', shell)
font = "@font-face{font-family:Inter;font-style:normal;font-weight:400 700;src:url(data:font/woff2;base64," + b64(EDGE / 'static/fonts/inter-latin-wght-normal.woff2') + ") format('woff2')}"
put = lambda x: json.dumps(x, ensure_ascii=False).replace('</', '<\\/')
html = f'''<!doctype html>
<html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>EDGE: access, packages and payment (prototype)</title>
<style>{shell}</style><style>{css}</style></head>
<body><div id="root"><div id="page"></div><div id="layer"></div></div><div class="panel" id="panel" role="region" aria-label="Prototype controls" hidden></div><div class="proto" id="proto"></div>
<script>const FONT={put(font)},ICONS={put(icons)},SHOTS={put(shots)};document.head.append(Object.assign(document.createElement('style'),{{textContent:FONT}}));</script>
<script>{js}</script></body></html>'''
(HERE / 'edge_access_prototype.html').write_text(html); print(len(html), 'shell css', len(shell))
