#!/usr/bin/env python3
"""Keeps LEADERBOARD_FORMULAS.md equal to the Leaderboard code (EXEC-LEADERBOARD; the rule of the other formulas documents:
"formula2 yang live saat ini di DEV harus selalu terupdate MDnya").

The Leaderboard's figures live in the publisher module apps/terminal-publisher/leaderboard.py (leaderboard-day,
leaderboard-investor, leaderboard-nonreg), in the broker-pnl-worker's module apps/broker-pnl-worker/src/leaderboard.ts (broker groups and
Custom windows), and in the page itself (apps/edge-bff/leaderboard/src: model.ts, ctx.ts, panels.ts, cards.ts: buy days,
streaks, window percentiles, sector sums, the f5 rank, the Nego + Cash aggregates per stock). No formula lives in the
database (every figure is computed in those modules from stored rows), so there is nothing to compare on dev, as for the
Watchlist.

LEADERBOARD_FORMULAS.md has two parts:
  * the explanation, written by hand, in plain Indonesian with examples from dev; its line
    `<!-- explained-for: leaderboard.py=..., src/leaderboard.ts=..., page/model.ts=..., ... -->` names the version it
    explains;
  * the section between `<!-- leaderboard-live:start -->` and `<!-- leaderboard-live:end -->`, written by this script from
    the repository: the constants of the three places, the files' columns and the fingerprints.

  python3 scripts/leaderboard_formulas_doc.py --write   rewrite the generated section from the repository
  python3 scripts/leaderboard_formulas_doc.py --check   exit 1 when the document differs from the repository, or the
                                                        shared rules differ: the z-score's window, base and minimum and
                                                        the top N of the publisher and the worker, and the page's window
                                                        percentile (its minimum and its base) against the same rule

Where it runs: scripts/tests/test_leaderboard_formulas_doc.py on every push (generated-files workflow). After a change of
any of those files: run --write, update the explanation and its explained-for line, commit them together.
"""
import argparse
import ast
import hashlib
import re
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
DOC = ROOT / 'LEADERBOARD_FORMULAS.md'
PUBLISHER = ROOT / 'apps/terminal-publisher/leaderboard.py'
WORKER = ROOT / 'apps/broker-pnl-worker/src/leaderboard.ts'
PAGE = ROOT / 'apps/edge-bff/leaderboard/src'
PAGE_FILES = ('model.ts', 'ctx.ts', 'panels.ts', 'cards.ts')     # the page's files that compute a figure
# (name, file, pattern, meaning): the page's own constants, read from its code
PAGE_CONSTANTS = (
    ('PCTL_MIN', 'model.ts', r'export function pctlOwn\([^)]*?min = (\d+)', 'pembanding minimal persentil jendela (p1, p3, p4, b1)'),
    ('PCTL_BASE', 'model.ts', r'export function pctlOwn\([^)]*?back = (\d+)', 'tanggal sebelumnya yang dibandingkan persentil jendela'),
    # b3's history (C1207-F04): panels.ts holds the one value its range check and its ratio both use
    ('B3_BASE', 'panels.ts', r'export const B3_BACK = (\d+);', 'jendela sebelumnya untuk "x rata-rata 1 tahun" (b3)'),
    ('F5_K_MIN', 'model.ts', r'\(x\.k as number\) >= (\d+)', 'pembeli minimal (k) untuk skor f5'),
    ('F5_GROUPS', 'model.ts', r'const G = (\d+);', 'kelompok k untuk persentil f5'),
    ('F5_PCTL_MIN', 'model.ts', r'export const F5_PCTL_MIN = (\d+);', 'saham minimal dalam satu kelompok k untuk menulis persentil f5'),
    ('FL24_BIG', 'model.ts', r"v >= (\d+) \? 'bigAcc'", 'skor top-3 untuk Big Acc / Big Dist (FL24)'),
    ('FL24_ACC', 'model.ts', r"'bigAcc' : v >= (\d+) \? 'acc'", 'skor top-3 untuk Acc / Dist (FL24)'),
    ('F2_FLOOR', 'panels.ts', r'gr\.b \+ gr\.s < ([0-9.e]+)', 'beli + jual minimal (Rp) untuk rasio f2'),
)
START, END = '<!-- leaderboard-live:start -->', '<!-- leaderboard-live:end -->'
CONSTANTS = (('SCHEMA', 'versi format file'),
             ('DAY_SESSIONS', 'tanggal broker terbaru yang dijumlah leaderboard-day (jendela terpanjangnya)'),
             ('WINDOWS', 'jendela agregat 20 tanggal (tanggal broker)'),
             ('TOP3_WINDOWS', 'jendela skor top-3 (f3)'),
             ('CONC_WINDOWS', 'jendela k dan CR3 (f5)'),
             ('IR_WINDOWS', 'jendela institusi vs ritel (f6)'),
             ('TOP_N', 'broker teratas di skor top-3 dan CR3'),
             ('NONREG_SESSIONS', 'tanggal broker di leaderboard-nonreg (1 tahun + 60 sesi)'),
             ('NONREG_CHUNK', 'tanggal per perintah baca non-regular lewat indeks parsial (satu perintah setahun)'),
             ('NONREG_CHUNK_SLOW', 'tanggal per perintah bila indeks parsial tidak ada (lebih lambat, hasil sama)'),
             ('NONREG_INDEX', 'indeks parsial baris non-regular Feature 05 (migrasi 20261207_001)'),
             ('Z_WINDOW', 'sesi yang dijumlah z-score'),
             ('Z_BASE', 'pembanding z-score: jumlah 5 sesi pada tanggal sebelumnya'),
             ('Z_MIN', 'pembanding minimal; kurang dari ini z dan persentil kosong'),
             ('PRICE_DIGITS', 'desimal harga dan close leaderboard-nonreg; premi dihitung dari keduanya yang sudah dibulatkan'))
WORKER_CONSTANTS = (('WINDOW', 'tanggal broker yang dipegang worker bila leaderboard-day tidak membawa `history` (file '
                               'sejak UD153 membawa NONREG_SESSIONS: seri harian grup dan rentang Custom)'),
                    ('HISTORY_MAX', 'batas atas `history` yang diterima worker (penjaga memori, sekitar 0,45 MB per tanggal); '
                                    'batas bawahnya Z_BASE + Z_WINDOW'),
                    ('Z_WINDOW', 'sesi yang dijumlah z-score'), ('Z_BASE', 'pembanding z-score'),
                    ('Z_MIN', 'pembanding minimal'), ('TOP_N', 'broker teratas'),
                    ('MAX_CODES', 'broker pilihan per grup'), ('LB_CACHE', 'jawaban yang disimpan (gzip)'),
                    ('LB_GZIP_LEVEL', 'tingkat gzip jawaban, sekali per jawaban'))
SHARED = ('Z_WINDOW', 'Z_BASE', 'Z_MIN', 'TOP_N')


def md5(path):
    return hashlib.md5(path.read_bytes()).hexdigest()


def constants():
    """The module's top-level literal assignments named in CONSTANTS (a tuple assignment `A, B = 1, 2` included)."""
    wanted = {n for n, _ in CONSTANTS} | {'DAY_COLUMNS', 'INVESTOR_COLUMNS', 'NONREG_COLUMNS'}
    found = {}
    for node in ast.parse(PUBLISHER.read_text()).body:
        if not (isinstance(node, ast.Assign) and len(node.targets) == 1):
            continue
        target, value = node.targets[0], node.value
        pairs = (zip(target.elts, value.elts) if isinstance(target, ast.Tuple) and isinstance(value, ast.Tuple)
                 else [(target, value)])
        for t, v in pairs:
            if isinstance(t, ast.Name) and t.id in wanted:
                found[t.id] = ast.literal_eval(v)
    missing = sorted(wanted - set(found))
    if missing:
        raise SystemExit(f'{PUBLISHER.relative_to(ROOT)} no longer defines {", ".join(missing)}: update this script')
    return found


def worker_constants():
    text = WORKER.read_text()
    out = {}
    for name, _ in WORKER_CONSTANTS:
        m = re.search(rf'\b{name}\s*=\s*(\d+)', text)
        if not m:
            raise SystemExit(f'{WORKER.relative_to(ROOT)} no longer defines {name}: update this script')
        out[name] = int(m.group(1))
    m = re.search(r'export const CUSTOM_COLUMNS = \[(.*?)\];', text, re.S)
    g = re.search(r'export const GROUP_COLUMNS = \[(.*?)\];', text, re.S)
    if not (m and g):
        raise SystemExit(f'{WORKER.relative_to(ROOT)} no longer defines CUSTOM_COLUMNS and GROUP_COLUMNS: update this script')
    out['CUSTOM_COLUMNS'] = re.findall(r"'([a-z0-9_]+)'", m.group(1))
    out['GROUP_COLUMNS'] = re.findall(r"'([a-z0-9_]+)'", g.group(1))
    return out


def page_constants():
    out = {}
    for name, f, pattern, _ in PAGE_CONSTANTS:
        m = re.search(pattern, (PAGE / f).read_text())
        if not m:
            raise SystemExit(f'apps/edge-bff/leaderboard/src/{f} no longer matches {name} ({pattern}): update this script')
        out[name] = m.group(1)
    return out


def fingerprints():
    return {'leaderboard.py': md5(PUBLISHER), 'src/leaderboard.ts': md5(WORKER),
            **{f'page/{f}': md5(PAGE / f) for f in PAGE_FILES}}


def fmt(v):
    return ', '.join(map(str, v)) if isinstance(v, (tuple, list)) else str(v)


def section():
    c, w, pg, fps = constants(), worker_constants(), page_constants(), fingerprints()
    lines = [START, '', 'Ditulis oleh `scripts/leaderboard_formulas_doc.py --write` dari kode di repo; jangan diedit dengan tangan.', '',
             '| Konstanta (`apps/terminal-publisher/leaderboard.py`) | Nilai | Arti |', '|---|---|---|']
    lines += [f'| `{n}` | {fmt(c[n])} | {meaning} |' for n, meaning in CONSTANTS]
    lines += ['', '| Konstanta (`apps/broker-pnl-worker/src/leaderboard.ts`) | Nilai | Arti |', '|---|---|---|']
    lines += [f'| `{n}` | {w[n]} | {meaning} |' for n, meaning in WORKER_CONSTANTS]
    lines += ['', '| Konstanta halaman (`apps/edge-bff/leaderboard/src`) | Berkas | Nilai | Arti |', '|---|---|---|---|']
    lines += [f'| `{n}` | `{f}` | {pg[n]} | {meaning} |' for n, f, _, meaning in PAGE_CONSTANTS]
    lines += ['', '| File | Kolom |', '|---|---|',
              f'| `leaderboard-day` `stocks` | {", ".join(f"`{x}`" for x in c["DAY_COLUMNS"])} |',
              f'| `leaderboard-investor` `F`, `D` | {", ".join(f"`{x}`" for x in c["INVESTOR_COLUMNS"])} |',
              f'| `leaderboard-nonreg` `rows` | {", ".join(f"`{x}`" for x in c["NONREG_COLUMNS"])} |',
              f'| worker Custom `rows` | {", ".join(f"`{x}`" for x in w["CUSTOM_COLUMNS"])} (+ {", ".join(f"`{x}`" for x in w["GROUP_COLUMNS"])} dengan grup) |']
    lines += ['', '| Kode | Sidik jari (md5) |', '|---|---|']
    lines += [f'| `{k}` | `{v}` |' for k, v in fps.items()]
    lines += ['', END]
    return '\n'.join(lines)


def written(text):
    m = re.search(re.escape(START) + '.*?' + re.escape(END), text, re.S)
    return m.group(0) if m else None


def explained_for(text):
    m = re.search(r'<!-- explained-for: (.*?) -->', text)
    return dict(x.strip().split('=', 1) for x in m.group(1).split(',')) if m else {}


def problems(text):
    out = []
    c, w, pg = constants(), worker_constants(), page_constants()
    differ = [n for n in SHARED if c[n] != w[n]]
    if differ:
        out.append('the publisher and the worker apply different rules (' + ', '.join(f'{n} {c[n]} against {w[n]}' for n in differ)
                   + '): the z-score and the top-3 must be one rule on every panel (decision 8); change both modules')
    page = [(p, z) for p, z in (('PCTL_MIN', 'Z_MIN'), ('PCTL_BASE', 'Z_BASE')) if int(pg[p]) != c[z] or int(pg[p]) != w[z]]
    if page:
        out.append('the page\'s window percentile and the z-score apply different rules (' + ', '.join(
            f'{p} {pg[p]} against {z} {c[z]} (publisher) and {w[z]} (worker)' for p, z in page)
                   + '): one percentile rule on every panel (decision 8); change the page (model.ts pctlOwn) or both modules')
    block, fps = written(text), fingerprints()
    if block is None:
        out.append(f'LEADERBOARD_FORMULAS.md has no generated section ({START} ... {END}): run --write')
    elif block != section():
        out.append('the generated section differs from the code (a constant, a column or a fingerprint changed): run '
                   'scripts/leaderboard_formulas_doc.py --write')
    stale = [k for k in fps if explained_for(text).get(k) != fps[k]]
    if stale:
        out.append('the explanation was written for another version of ' + ', '.join(stale) + ': read the new code, update '
                   'the explanation and set its explained-for line to the fingerprints of the generated section')
    return out


def main():
    p = argparse.ArgumentParser(description=__doc__.splitlines()[0])
    g = p.add_mutually_exclusive_group(required=True)
    g.add_argument('--write', action='store_true')
    g.add_argument('--check', action='store_true')
    a = p.parse_args()
    text = DOC.read_text()
    if a.write:
        old, new = written(text), section()
        DOC.write_text(text.replace(old, new) if old else text.rstrip('\n') + '\n\n' + new + '\n')
        print('LEADERBOARD_FORMULAS written:', ', '.join(f'{k}={v}' for k, v in fingerprints().items()))
        return 0
    bad = problems(text)
    for b in bad:
        print('LEADERBOARD_FORMULAS_DRIFT ' + b)
    print('LEADERBOARD_FORMULAS ' + ('OK' if not bad else 'DIFFERS'))
    return 1 if bad else 0


if __name__ == '__main__':
    raise SystemExit(main())
