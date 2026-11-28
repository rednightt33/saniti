"""The hints of the EDGE pages say tap on a touch screen (EXEC-SECTOR-ANALYSIS check 2 MX2-8 on the Sector page; the
Watchlist, the Screener and the Backtest by the user's 2026-11-27 "ud 81 oke dgn rekomendasi"; ERRORS M576; the Radar,
the Overview and the admin page by check 3 EW3-1..EW3-4, ERRORS M580).

A text a person reads that names a mouse action (click, double-click, hover, point at, the mouse) is written through
`tap(mouse, touch)` of `shared/touch-words.ts`, so a phone or a tablet reads its touch words; in a page's index.html the
element carries its touch words in `data-tap` (its text) or `data-tap-title` (its title), which `touchMarkup()` puts in
place. The texts are read as a reader of the source sees them, not line by line: every string, every template (all its
lines, not the code inside `${...}`) and, in index.html, every text and every title, label, placeholder or tip; comments
are not texts. A new page is covered when it is added to PAGES; the Terminal keeps its own words ("Terminal jangan
disentuh"). The rendered check of the same rule on the Sector page: `sector/tests/look/check2.mjs` MX2-8."""
import re
from html.parser import HTMLParser
from pathlib import Path

EDGE = Path(__file__).resolve().parents[1]
PAGES = ('sector', 'watchlist', 'screener', 'backtest', 'radar', 'overview', 'admin')
# a mouse word a person reads (a whole-word match, so an event name such as 'mouseenter' or a CSS ':hover' is not one)
WORD = re.compile(r"(?<![\w:.$(-])(?:[Cc]lick(?:ing|ed|s)?|[Dd]ouble[- ]?click|[Rr]ight[- ]click|[Hh]over(?:ing|s)?|[Pp]oint(?:ing)? (?:at|to)|[Mm]ouse(?: over| wheel| pointer)?)(?![\w-])")
# a string that is one bare word is code (an event type, a key, a pointer type, a class name), not a text
BARE = re.compile(r"^\s*[\w:.$-]*\s*$")


def strings(src):
    """the strings and templates of a TypeScript source: (first line, text, whether it is the mouse half of a tap() call);
    a small lexer that knows comments, regular expressions, '…', "…" and `…` with nested ${…}"""
    out, n = [], len(src)
    REGEX_BEFORE = set('(,=:[!&|?{};+-*%<>~^') | {''}

    def lex_code(i, line, inner, held=False):
        # held: inside the ${ … } of a mouse half, so its strings are mouse words too
        tail, depth = '', 0
        while i < n:
            c = src[i]
            if src.startswith('//', i):
                j = src.find('\n', i); i = n if j < 0 else j; continue
            if src.startswith('/*', i):
                j = src.find('*/', i + 2); j = n if j < 0 else j + 2
                line += src.count('\n', i, j); i = j; continue
            if c == '/' and (tail.rstrip()[-1:] in REGEX_BEFORE or re.search(r'\b(return|typeof|case)\s*$', tail)):
                j, cls = i + 1, False                       # a regular expression literal: skip it whole
                while j < n and src[j] != '\n' and (src[j] != '/' or cls):
                    if src[j] == '\\':
                        j += 1
                    elif src[j] == '[':
                        cls = True
                    elif src[j] == ']':
                        cls = False
                    j += 1
                i = j + 1; tail = (tail + ' /re/')[-40:]; continue
            if c in '\'"':
                mouse, start, j, buf = held or bool(re.search(r'\btap\(\s*$', tail)), line, i + 1, []
                while j < n and src[j] != c:
                    if src[j] == '\\':
                        buf.append(src[j:j + 2]); j += 2; continue
                    line += src[j] == '\n'; buf.append(src[j]); j += 1
                out.append((start, ''.join(buf), mouse)); i = j + 1; tail = (tail + '""')[-40:]; continue
            if c == '`':
                i, line = lex_template(i + 1, line, held or bool(re.search(r'\btap\(\s*$', tail)))
                tail = (tail + '``')[-40:]; continue
            if inner and c == '{':
                depth += 1
            elif inner and c == '}':
                if not depth:
                    return i + 1, line
                depth -= 1
            line += c == '\n'; tail = (tail + c)[-40:]; i += 1
        return i, line

    def lex_template(i, line, mouse):
        start, buf = line, []
        while i < n:
            c = src[i]
            if c == '\\':
                buf.append(src[i:i + 2]); i += 2; continue
            if c == '`':
                out.append((start, ''.join(buf), mouse)); return i + 1, line
            if c == '$' and src[i + 1:i + 2] == '{':
                buf.append(' '); i, line = lex_code(i + 2, line, True, mouse); continue
            line += c == '\n'; buf.append(c); i += 1
        out.append((start, ''.join(buf), mouse)); return i, line

    lex_code(0, 1, False)
    return out


def ts_texts(src):
    return [(ln, s) for ln, s, mouse in strings(src) if not mouse and not BARE.match(s)]


class _Html(HTMLParser):
    ATTRS = ('title', 'aria-label', 'placeholder', 'data-tip', 'alt')

    def __init__(self):
        super().__init__(convert_charrefs=True)
        self.out, self.skip, self.held = [], 0, []

    def handle_starttag(self, tag, attrs):
        a = dict(attrs)
        if tag in ('script', 'style'):
            self.skip += 1
        for k in self.ATTRS:
            if a.get(k) and not (k == 'title' and 'data-tap-title' in a):
                self.out.append((self.getpos()[0], a[k]))
        if tag not in ('br', 'img', 'input', 'meta', 'link', 'path', 'circle', 'rect', 'line', 'polyline'):
            self.held.append('data-tap' in a)

    def handle_endtag(self, tag):
        if tag in ('script', 'style'):
            self.skip -= 1
        if tag not in ('br', 'img', 'input', 'meta', 'link', 'path', 'circle', 'rect', 'line', 'polyline') and self.held:
            self.held.pop()

    def handle_data(self, data):
        if not self.skip and data.strip() and not any(self.held):
            self.out.append((self.getpos()[0], data))


def html_texts(src):
    p = _Html(); p.feed(src)
    return p.out


def visible_mouse_words(text, html=False):
    found = html_texts(text) if html else ts_texts(text)
    return [(n, ' '.join(s.split())[:120]) for n, s in found if WORD.search(s)]


def sources(page):
    yield from ((f, False) for f in sorted((EDGE / page / 'src').rglob('*.ts')))
    if (EDGE / page / 'index.html').exists():
        yield EDGE / page / 'index.html', True


def test_the_pages_say_tap_on_a_touch_screen():
    bad = []
    for page in PAGES:
        for f, html in sources(page):
            bad += [f'{f.relative_to(EDGE)}:{n}: {s}' for n, s in visible_mouse_words(f.read_text(encoding='utf-8'), html)]
    assert not bad, ('a mouse word a person reads, not written through tap() of shared/touch-words.ts (or, in index.html, '
                     'without data-tap / data-tap-title):\n' + '\n'.join(bad))


def test_the_check_finds_a_bare_mouse_word():
    # caught: strings, templates on any of their lines, a word beside a tap() call, the forms of the words, markup
    assert visible_mouse_words("x.title = 'Click to edit';")
    assert visible_mouse_words("const t = `<b>Click a row</b>`;")
    assert visible_mouse_words("const t = `<p>Sort it.\n   Clicking a head sorts it</p>`;")
    assert visible_mouse_words("x.title = `${tap('Click', 'Tap')} to edit; double-click to reset`;")
    assert visible_mouse_words("const a = 'Point at a sector to see it';")
    assert visible_mouse_words("const a = 'Use the mouse wheel to zoom';")
    assert visible_mouse_words("const a = 'Right-click for more';")
    assert visible_mouse_words('<div><span>Click outside it</span></div>', html=True)
    assert visible_mouse_words('<div title="Drag · double-click to reset"></div>', html=True)
    # not texts: the mouse half of tap(), event names, comments, CSS states, markup that carries its touch words
    assert not visible_mouse_words("x.title = `${tap('Click', 'Tap')} to edit`;")
    assert not visible_mouse_words("x.title = tap(\n  'Click a row to open it',\n  'Tap a row to open it');")
    assert not visible_mouse_words("f = tap(`Click a dot · ${h ? 'point at a dot' : 'hover it'}`, 'Tap a dot');")
    assert not visible_mouse_words("if (matchMedia('(hover:hover)').matches) go();")
    assert not visible_mouse_words("el.addEventListener('click', go);  // a click opens it")
    assert not visible_mouse_words("/* a click on a compact row opens it */ const k = e.pointerType === 'mouse';")
    assert not visible_mouse_words("const css = `.x:hover{color:red}`; on('mouseenter', f);")
    assert not visible_mouse_words('<span data-tap="Tap outside it">Click outside it</span>', html=True)
    assert not visible_mouse_words('<div title="Double-click to reset" data-tap-title="Double-tap to reset"></div>', html=True)
