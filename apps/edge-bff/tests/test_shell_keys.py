"""EXEC-REFINE-17DEC RF37 (the user 2026-12-19: "Bug di terminal, alt + T malah nambah tab, bukannya trend line"): the
shell binds keys inside the tabs' pages (shared/workspace-tabs.ts SHELL_KEYS: Alt+T a new tab, Alt+W close the tab) and a
page may bind the same key for itself (the Terminal arms its trend line on Alt+T). The rule of who yields: a page's own
shortcut wins inside that page. The shell reads its keys on the page's window in the bubble phase, the last place a key
reaches, and acts only on a key no handler took (`defaultPrevented`); a page takes a key by calling preventDefault on it
from a listener on its document or an element (a listener on the window counts only in the capture phase: in the bubble
phase the order of registration would decide).

The test reads the code, not a browser (tests/test_terminal_room_browser.py drives one):
- the shell's side: SHELL_KEYS, its listener on the windows, bubble phase, `defaultPrevented` read first;
- every page's sources (each page folder's src/, and shared/ which the pages import): each keydown listener whose handler
  (or a function it calls, in its file or a key helper of any file) tests Alt with one of SHELL_KEYS is a binding of a
  shell key, and must call preventDefault and listen where it runs before the shell. Derived from the sources and the
  shell's list, not from a list of known collisions: a page that adds Alt+W tomorrow is read the same way.
"""
import re
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
TABS = ROOT / 'shared' / 'workspace-tabs.ts'
SKIP_DIRS = {'node_modules', 'dist', 'tests', 'test', 'fixture', 'fixtures', '__tests__'}


def shell_keys(source=None):
    """the KeyboardEvent.code values of SHELL_KEYS, read from shared/workspace-tabs.ts"""
    text = source if source is not None else TABS.read_text()
    m = re.search(r'export const SHELL_KEYS\s*=\s*\{([^}]*)\}', text)
    assert m, 'shared/workspace-tabs.ts exports no SHELL_KEYS'
    return re.findall(r'\b(Key[A-Z]|Digit\d)\s*:', m.group(1))


def page_sources():
    """every page source the browser runs inside a tab: <page>/src/** and shared/*.ts (the shell's own tabs module and
    its registry excluded: they run in the shell)"""
    files = []
    for src in sorted(ROOT.glob('*/src')):
        for f in sorted(src.rglob('*')):
            if f.suffix in ('.ts', '.js', '.mjs') and not f.name.endswith(('.test.ts', '.d.ts')) \
                    and not SKIP_DIRS.intersection(f.relative_to(ROOT).parts):
                files.append(f)
    files += [f for f in sorted((ROOT / 'shared').glob('*.ts')) if f.name not in ('workspace-tabs.ts', 'edge-session.ts')]
    return files


# ----------------------------------------------------------------------------------------------------------------- reading
def skip_string(text, i):
    q = text[i]
    i += 1
    while i < len(text):
        c = text[i]
        if c == '\\':
            i += 2
            continue
        if q == '`' and c == '$' and text[i + 1:i + 2] == '{':
            i = balanced(text, i + 1) + 1
            continue
        if c == q:
            return i + 1
        i += 1
    return i


def balanced(text, i):
    """the index of the bracket closing the one at text[i] (strings, template literals and comments skipped)"""
    pairs = {'(': ')', '[': ']', '{': '}'}
    stack = [pairs[text[i]]]
    i += 1
    while i < len(text) and stack:
        c = text[i]
        if c in '\'"`':
            i = skip_string(text, i)
            continue
        if text.startswith('//', i):
            i = text.find('\n', i)
            i = len(text) if i < 0 else i
            continue
        if text.startswith('/*', i):
            i = text.find('*/', i + 2)
            i = len(text) if i < 0 else i + 2
            continue
        if c in pairs:
            stack.append(pairs[c])
        elif c == stack[-1]:
            stack.pop()
            if not stack:
                return i
        i += 1
    return len(text) - 1


def arguments(text, i):
    """the top-level arguments of the call whose '(' is at text[i]"""
    end = balanced(text, i)
    args, start, j = [], i + 1, i + 1
    while j < end:
        c = text[j]
        if c in '\'"`':
            j = skip_string(text, j)
            continue
        if c in '([{':
            j = balanced(text, j) + 1
            continue
        if c == ',':
            args.append(text[start:j].strip())
            start = j + 1
        j += 1
    tail = text[start:end].strip()
    if tail:
        args.append(tail)
    return args


def definition(text, name):
    """the text of a function named `name` in this file (a declaration, a const/let arrow or function, a method)"""
    for pattern in (rf'\bfunction\s+{re.escape(name)}\s*\(', rf'\b(?:const|let|var)\s+{re.escape(name)}\b[^=;]*=\s*',
                    rf'(?<![\w.]){re.escape(name)}\s*=\s*(?=\(|function|async|\w+\s*=>)', rf'^\s*{re.escape(name)}\s*\([^)]*\)\s*\{{'):
        m = re.search(pattern, text, re.M)
        if not m:
            continue
        j = m.end()
        brace = text.find('{', j)
        arrow = text.find('=>', j)
        if arrow >= 0 and (brace < 0 or arrow < brace):
            k = arrow + 2
            while k < len(text) and text[k] in ' \t\n':
                k += 1
            if k < len(text) and text[k] == '{':
                return text[m.start():balanced(text, k) + 1]
            end = re.search(r'[;\n]', text[k:])
            return text[m.start():k + (end.start() if end else len(text) - k)]
        if brace >= 0:
            return text[m.start():balanced(text, brace) + 1]
    return ''


CALL = re.compile(r'(?<![\w.$])([A-Za-z_$][\w$]*)\s*\(')
NOT_CALLS = {'if', 'for', 'while', 'switch', 'return', 'function', 'catch', 'typeof', 'new', 'await'}


def binds(body, keys, helpers=()):
    """the shell's keys `body` tests together with Alt: a code ('KeyT'), or the key's letter compared with e.key, or a call
    of a key helper (a function of any page source that does so)"""
    if any(re.search(rf'(?<![\w.$]){re.escape(h)}\s*\(', body) for h in helpers):
        return [k for h in helpers if re.search(rf'(?<![\w.$]){re.escape(h)}\s*\(', body) for k in helpers[h]]
    if 'altKey' not in body:
        return []
    hit = []
    for k in keys:
        letter = k[-1]
        if re.search(rf'\b{k}\b', body) or any(not of_another(m.group()) for m in re.finditer(rf"\bkey\b[^;\n]{{0,60}}?['\"]{letter}['\"]", body, re.I)):
            hit.append(k)
    return hit


def of_another(said):
    """the letter at the end is compared with a name that is no key: `t === 'W'`, a week, behind a parameter called key"""
    m = re.search(r"([\w$]+)(?:\.to(?:Lower|Upper)Case\(\))?\s*[!=]==?\s*['\"]\w['\"]$", said)
    return bool(m) and not m.group(1).lower().endswith('key')


def expanded(text, body, depth=2):
    """`body` with the bodies of the functions of this file it calls, `depth` levels down"""
    seen, out, todo = set(), [body], [body]
    for _ in range(depth):
        nxt = []
        for part in todo:
            for name in CALL.findall(part):
                if name in NOT_CALLS or name in seen:
                    continue
                seen.add(name)
                d = definition(text, name)
                if d:
                    out.append(d)
                    nxt.append(d)
        todo = nxt
    return '\n'.join(out)


LISTEN = re.compile(r"""(?:(?P<target>[\w$.!\]\)]+?)\s*\.\s*)?(?<![\w$])addEventListener\s*\(\s*['"]keydown['"]|"""
                    r"""(?<![\w$.])on\s*\(\s*(?P<ontarget>[^,()]+?)\s*,\s*['"]keydown['"]""")
WINDOWISH = re.compile(r'^(?:window|self|globalThis|top|parent)$|contentWindow|defaultView')


def window_target(text, target):
    """a listener's target is a window: `window`, a bare addEventListener, a frame's contentWindow, or a name given one"""
    if target is None:
        return True
    t = target.rstrip('!').strip()
    if WINDOWISH.search(t):
        return True
    m = re.search(rf'\b(?:const|let|var)\s+(?:[^;=]*?[\s,{{])?{re.escape(t)}\s*=\s*([^;,\n]+)', text) if re.fullmatch(r'[\w$]+', t) else None
    return bool(m and WINDOWISH.search(m.group(1).strip()))


def capture(options):
    return options is not None and (options.strip() == 'true' or bool(re.search(r'\bcapture\s*:\s*true', options)))


def key_helpers(files_text, keys):
    """functions of every page source that test Alt with a shell key (a page calling one binds that key)"""
    helpers = {}
    for text in files_text.values():
        for m in re.finditer(r'\b(?:export\s+)?(?:function\s+([\w$]+)\s*\(|(?:const|let)\s+([\w$]+)\s*(?::[^=]+)?=\s*(?:\([^)]*\)|[\w$]+)\s*(?::\s*[^=]+?)?=>)', text):
            name = m.group(1) or m.group(2)
            d = definition(text, name)
            if d and 'addEventListener' not in d:
                hit = binds(d, keys)
                if hit:
                    helpers[name] = hit
    return helpers


def scan(files_text, keys):
    """(listeners read, bindings of a shell key, faults) over {path: source}"""
    helpers = key_helpers(files_text, keys)
    listeners, bindings, faults = 0, [], []
    for path, text in files_text.items():
        for m in LISTEN.finditer(text):
            paren = text.find('(', m.start() if m.group('ontarget') is None else m.start())
            if m.group('ontarget') is None:
                paren = text.find('(', text.index('addEventListener', m.start()))
            args = arguments(text, paren)
            if m.group('ontarget') is not None:
                target, args = m.group('ontarget'), args[1:]
            else:
                target = m.group('target')
            if len(args) < 2:
                continue
            listeners += 1
            handler, options = args[1], (args[2] if len(args) > 2 else None)
            body = handler if not re.fullmatch(r'[\w$.]+', handler) else definition(text, handler.split('.')[-1])
            whole = expanded(text, body)
            hit = binds(whole, keys, helpers)
            if not hit:
                continue
            line = text.count('\n', 0, m.start()) + 1
            where = f'{path}:{line}'
            bindings.append((where, hit))
            if not re.search(r'\bpreventDefault\s*\(', whole):
                faults.append(f'{where} binds Alt+{"/".join(k[-1] for k in hit)} without preventDefault: the shell would act '
                              f'too (a new tab or a closed tab over the page\'s own action). Call e.preventDefault() where the '
                              f'page acts on the key.')
            if window_target(text, target) and not capture(options):
                faults.append(f'{where} binds Alt+{"/".join(k[-1] for k in hit)} on the window in the bubble phase, where the '
                              f'order of registration decides against the shell\'s own window listener. Listen on the '
                              f'document (or an element), or on the window with capture: true.')
    return listeners, bindings, faults


# ----------------------------------------------------------------------------------------------------------------- tests
def test_the_shell_reads_its_keys_last_and_yields():
    text = TABS.read_text()
    assert shell_keys() == ['KeyT', 'KeyW']
    on_key = definition(text, 'onKey')
    assert on_key and 'e.defaultPrevented' in on_key, on_key
    for code in shell_keys():
        assert f"e.code === '{code}'" in on_key, (code, on_key)       # the shell acts on its own keys only
    # on the windows (the shell's and each tab page's), in the bubble phase; never on a document any more
    assert "view.addEventListener('keydown', onKey);" in text and "w.addEventListener('keydown', onKey);" in text
    assert "view.removeEventListener('keydown', onKey);" in text
    assert not re.search(r"\b(?:doc|d)\.addEventListener\('keydown', onKey", text)
    assert not re.search(r"addEventListener\('keydown', onKey,", text)        # no capture, no options


def test_every_page_binding_of_a_shell_key_yields_the_key():
    files = {str(f.relative_to(ROOT)): f.read_text(errors='replace') for f in page_sources()}
    listeners, bindings, faults = scan(files, shell_keys())
    assert listeners >= 30, f'only {listeners} keydown listeners read in the page sources: the reader no longer finds them'
    assert faults == [], '\n'.join(faults)


GOOD = {'a.ts': """document.addEventListener('keydown', (e: any) => {
  if(!e.altKey || e.ctrlKey) return;
  const hit = ({ KeyT:'trend-line', KeyH:'horizontal-line' } as Record<string, string>)[e.code];
  if(!hit) return;
  e.preventDefault(); arm(hit);
});
window.addEventListener('keydown', onKey, true);
function onKey(e) { if (e.altKey && e.key === 'w') { e.preventDefault(); shut() } }
el.addEventListener('keydown', e => { if (e.altKey && e.code === 'KeyB' && !over(k, t)) open() });
const over = (key, t) => !!key && (t === 'M' ? 31 : t === 'W' ? 7 : 1) > 1;"""}


def test_the_reader_on_made_up_sources():
    keys = ['KeyT', 'KeyW']
    n, bindings, faults = scan(GOOD, keys)
    assert n == 3 and [b[1] for b in bindings] == [['KeyT'], ['KeyW']] and faults == [], (n, bindings, faults)
    # each way of breaking the rule is read as a fault, with where it is
    bad = {
        'no_prevent.ts': "document.addEventListener('keydown', e => { if (e.altKey && e.code === 'KeyW') closeIt() });",
        'window_bubble.ts': "window.addEventListener('keydown', onKey);\n"
                            "function onKey(e) { if (e.altKey && e.key === 't') { e.preventDefault(); draw() } }",
        'bare.ts': "addEventListener('keydown', e => { if (e.altKey && e.code === 'KeyT') { e.preventDefault(); x() } });",
        'frame.ts': "const w = f.contentWindow as any;\non(w, 'keydown', e => { if (e.altKey && e.code === 'KeyT') { e.preventDefault(); y() } });",
        'helper.ts': "export const isAltW = (e: KeyboardEvent) => e.altKey && !e.ctrlKey && e.code === 'KeyW';",
        'uses_helper.ts': "box.addEventListener('keydown', e => { if (isAltW(e)) shut() });",
        'nested.ts': "document.addEventListener('keydown', e => key(e));\nfunction key(e) { if (e.altKey && e.code === 'KeyT') go() }",
    }
    n, bindings, faults = scan(bad, keys)
    assert n == 6, (n, bindings)
    named = sorted(f.split(':')[0] for f in faults)
    assert named == ['bare.ts', 'frame.ts', 'nested.ts', 'no_prevent.ts', 'uses_helper.ts', 'window_bubble.ts'], faults
    # a key the shell does not bind is the page's alone: no fault, whatever its listener
    assert scan({'b.ts': "window.addEventListener('keydown', e => { if (e.altKey && e.code === 'KeyA') add() });"}, keys)[2] == []
    # a new shell key is read from the shell's list: the same page source becomes a binding of it
    assert scan({'c.ts': "document.addEventListener('keydown', e => { if (e.altKey && e.code === 'KeyN') add() });"},
                ['KeyT', 'KeyW', 'KeyN'])[2] != []
    assert shell_keys("export const SHELL_KEYS = { KeyT: 'a', KeyW: 'b', KeyN: 'c' } as const;") == ['KeyT', 'KeyW', 'KeyN']
