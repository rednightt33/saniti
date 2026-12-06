#!/usr/bin/env python3
"""Keeps BROKER_PNL_FORMULAS.md equal to the Broker P&L formulas (EXEC-BROKER-PNL; the Overview's rule, AGENTS.md
"Mandatory workflow", applied to the Broker P&L, verification/broker_pnl/CONTRACT.md section 3).

The Broker P&L figures live in the PostgreSQL functions of migration 20261206_001 (the walk of every broker-side, the
per-stock figures, the refresh), in the publisher module apps/terminal-publisher/broker_pnl.py (the files) and in
terminal-api's apps/terminal-api/app/broker_pnl.py (the broker pick, behaviour and Custom queries and their limits). The
page (apps/edge-bff/broker_pnl, part P5) repeats the walk in TypeScript for one stock. So:

EXEC-BROKER-PNL BP-SVC (the user 2026-12-05: "Jalankan servis opsi C"): the broker-pnl-worker answers the aggregate and
Custom queries in terminal-api's place with the page's own walk (apps/broker-pnl-worker/src/figures.ts, its answers and
bounds in answers.ts, the two routes' rounding in round.ts): their fingerprints and bounds are in the generated section,
so a changed figure, bound or rounding of the worker makes this document differ until it is explained again.

The Accumulation criteria (the user 2026-12-05: one place to add a criterion or change its numbers) are data:
apps/edge-bff/catalog/broker_pnl_criteria.json, with their release stages in apps/edge-bff/catalog/releases.json. The
generated section lists each one (its conditions, its numbers, its stage) and the file's fingerprint, so a changed number
or a new criterion makes this document differ until it is written and explained again.

BROKER_PNL_FORMULAS.md has two parts:
  * the explanation, written by hand, in plain Indonesian with examples; its line
    `<!-- explained-for: broker_pnl.py=..., terminal-api broker_pnl.py=..., feature_09_walk_step=..., ... -->` names the
    version it explains;
  * the section between `<!-- broker-pnl-live:start -->` and `<!-- broker-pnl-live:end -->`, written by this script from
    the repository: the constants of both modules and the fingerprints (md5 of each module, md5 of each function body in
    its newest migration, the text between the dollar quotes, as pg_proc.prosrc keeps it).

  python3 scripts/broker_pnl_formulas_doc.py --write   rewrite the generated section from the repository (no database)
  python3 scripts/broker_pnl_formulas_doc.py --repo    exit 1 when the document differs from the repository
  python3 scripts/broker_pnl_formulas_doc.py --check   --repo, and every function as dev holds it equals the document's
                                                       (read-only: DATABASE_URL, else pgweb)

The publisher module's fingerprint is also its CODE (state.json `broker_pnl_stamp` ends with it: a new version refreshes
and republishes). Where they run: scripts/tests/test_broker_pnl_formulas_doc.py on every push (--repo); --check in
.github/workflows/database-schema-docs.yml (migration 20261206_001 is applied on dev). After a formula change: change
the code, run --write, update the explanation and its explained-for line, commit them together.
"""
import argparse
import ast
import hashlib
import json
import re
import sys
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
sys.path.insert(0, str(ROOT / 'scripts'))
import radar_formulas_doc as radar  # noqa: E402  (the read-only query helper and the function-body pattern)

DOC = ROOT / 'BROKER_PNL_FORMULAS.md'
PUBLISHER = ROOT / 'apps/terminal-publisher/broker_pnl.py'
API = ROOT / 'apps/terminal-api/app/broker_pnl.py'
MIGRATIONS = ROOT / 'database/migrations'
CRITERIA = ROOT / 'apps/edge-bff/catalog/broker_pnl_criteria.json'
WORKER = ROOT / 'apps/broker-pnl-worker/src'
WORKER_FILES = (WORKER / 'figures.ts', WORKER / 'answers.ts', WORKER / 'round.ts')
# the worker's bounds (answers.ts `export const NAME = <number>;`), with what each means
WORKER_CONSTANTS = (('MAX_BROKERS', 'worker: broker atau broker-side paling banyak per aggregate (sama dengan terminal-api)'),
                    ('MAX_CUSTOM_SESSIONS', 'worker: rentang Custom terpanjang (sesi), ditolak 400 sebelum dihitung'),
                    ('MAX_CUSTOM_BYTES', 'worker: jawaban Custom terbesar (byte JSON), ditolak 400'))
RELEASES = ROOT / 'apps/edge-bff/catalog/releases.json'
CRITERION_KIND = 'broker_pnl_criterion'
FUNCTIONS = ('feature_09_universe', 'feature_09_sessions', 'feature_09_walk_step', 'feature_09_positions',
             'feature_09_stock_days', 'feature_09_stock_figures', 'feature_09_aggregate', 'refresh_feature_09')
START, END = '<!-- broker-pnl-live:start -->', '<!-- broker-pnl-live:end -->'
CONSTANTS = ((PUBLISHER, 'PERIODS', 'periode tetap yang dihitung server setiap putaran broker'),
             (PUBLISHER, 'RETURNS', 'kolom Price 1W-YTD tabel Stocks (UD129): sesi pasar ke belakang dari tanggal harga terbaru; '
                                    'YTD dari penutupan terakhir tahun sebelumnya'),
             (PUBLISHER, 'SESSIONS_FROM', 'sesi pertama di broker_pnl-meta dan aksi korporasi tertua yang basisnya dikirim'),
             (PUBLISHER, 'REFRESH_TIMEOUT', 'batas waktu refresh_feature_09 di transaksi publisher'),
             (PUBLISHER, 'MAINTAINED_BY', 'mode publisher yang membangun ulang file bila stempelnya berubah'),
             (API, 'MAX_BROKERS', 'broker paling banyak per permintaan aggregate'),
             (API, 'AGGREGATE_TIMEOUT', 'batas waktu kueri aggregate'),
             (API, 'AGGREGATE_GATE', 'aggregate: kueri bersamaan, antrean, detik menunggu'),
             (API, 'CUSTOM_TIMEOUT', 'batas waktu kueri Custom'),
             (API, 'CUSTOM_GATE', 'Custom: kueri bersamaan, antrean, detik menunggu'),
             (API, 'MAX_CUSTOM_SESSIONS', 'rentang Custom terpanjang (sesi); di atasnya ditolak dengan 400 sebelum dihitung'),
             (API, 'MAX_CUSTOM_BYTES', 'jawaban Custom terbesar (byte JSON); di atasnya ditolak dengan 400'),
             (API, 'CUSTOM_WORK_MEM', 'work_mem transaksi Custom (satu kueri Custom sekaligus)'),
             (API, 'CACHE_SIZE', 'jawaban aggregate yang disimpan di memori terminal-api'),
             (API, 'CUSTOM_CACHE', 'jawaban Custom yang disimpan di memori terminal-api'))
LABEL = {PUBLISHER: 'broker_pnl.py', API: 'terminal-api broker_pnl.py', CRITERIA: 'broker_pnl_criteria.json',
         **{f: f'worker {f.name}' for f in WORKER_FILES}}
OP = {'>=': '≥', '>': '>', '<=': '≤', '<': '<'}


def md5(path):
    return hashlib.md5(path.read_bytes()).hexdigest()


def module_constants(path):
    out = {}
    for node in ast.parse(path.read_text()).body:
        if isinstance(node, ast.Assign) and len(node.targets) == 1 and isinstance(node.targets[0], ast.Name):
            out[node.targets[0].id] = node.value
        elif isinstance(node, ast.Assign) and isinstance(node.targets[0], ast.Tuple) and isinstance(node.value, ast.Tuple):
            for t, v in zip(node.targets[0].elts, node.value.elts):
                if isinstance(t, ast.Name):
                    out[t.id] = v
    return out


def constants():
    """{(path, name): value} of CONSTANTS, read without importing the modules."""
    found, read = {}, {p: module_constants(p) for p in (PUBLISHER, API)}
    for path, name, _ in CONSTANTS:
        node = read[path].get(name)
        if node is None:
            raise SystemExit(f'{path.name} no longer defines {name}: update CONSTANTS in this script')
        found[(path, name)] = ast.literal_eval(node)
    return found


def worker_constants():
    """{name: value} of WORKER_CONSTANTS, read from the worker's answers.ts (a whole number, `_` separators allowed)."""
    text, out = (WORKER / 'answers.ts').read_text(), {}
    for name, _ in WORKER_CONSTANTS:
        m = re.search(rf'^export const {name} = ([0-9_]+);', text, re.M)
        if not m:
            raise SystemExit(f'answers.ts no longer defines {name} as a number: update WORKER_CONSTANTS in this script')
        out[name] = int(m.group(1).replace('_', ''))
    return out


def migration_functions():
    """{function: (migration file, fingerprint)} of the newest migration (by name) that defines each function."""
    best = {}
    for path in sorted(MIGRATIONS.glob('*.sql')):
        text = path.read_text(errors='replace')
        if 'feature_09' not in text:
            continue
        for fn, _, body in radar.BODY.findall(text):
            if fn in FUNCTIONS:
                best[fn] = (path.name, hashlib.md5(body.encode()).hexdigest())
    return best


def fingerprints():
    fns = migration_functions()
    return {LABEL[PUBLISHER]: md5(PUBLISHER), LABEL[API]: md5(API), LABEL[CRITERIA]: md5(CRITERIA),
            **{LABEL[f]: md5(f) for f in WORKER_FILES}, **{f: (fns.get(f) or (None, None))[1] for f in FUNCTIONS}}


def number(v, unit):
    """A criterion's number as the page writes it: a share as a percentage (0.06 is 6%), others as they are."""
    return f'{round(v * 100, 2):g}%' if unit == 'share' else f'{v:g}'


def criteria_rows():
    """One table row per Accumulation criterion of the file, in file order: id, label, conditions, stage."""
    data = json.loads(CRITERIA.read_text(encoding='utf-8'))
    units = {f['id']: f['unit'] for f in data['figures']}
    stages = {i['id']: i['stage'] for i in json.loads(RELEASES.read_text(encoding='utf-8'))['items'] if i['kind'] == CRITERION_KIND}
    rows = []
    for c in data['criteria']:
        conds = []
        for w in c['when']:
            v = c['params'][w['param']] if 'param' in w else w['value']
            conds.append(f"`{w['figure']}` {OP[w['op']]} {number(v, units[w['figure']])}"
                         + (f" (`{w['param']}`)" if 'param' in w else ''))
        label = re.sub(r'\{(\w+)\}', lambda m: number(c['params'][m.group(1)], units[next(w['figure'] for w in c['when'] if w.get('param') == m.group(1))]), c['label'])
        rows.append(f"| `{c['id']}` | {label} | {(' dan ' if c['logic'] == 'all' else ' atau ').join(conds)} | "
                    f"{stages.get(c['id'], 'lab (tidak terdaftar)')} |")
    return rows


def fmt(v):
    if isinstance(v, (tuple, list)) and v and all(isinstance(x, (tuple, list)) and len(x) == 2 for x in v):
        return ', '.join(f'{k} = {"akhir tahun lalu" if n is None else f"{n} sesi"}' for k, n in v)   # RETURNS
    if isinstance(v, (tuple, list)):
        return ', '.join(map(str, v))
    return str(v)


def section():
    c, fps, fns = constants(), fingerprints(), migration_functions()
    lines = [START, '', 'Ditulis oleh `scripts/broker_pnl_formulas_doc.py --write` dari kode di repo; jangan diedit dengan tangan.', '',
             '| Konstanta | Nilai | Arti |', '|---|---|---|']
    lines += [f'| `{LABEL[p]}` `{n}` | {fmt(c[(p, n)])} | {meaning} |' for p, n, meaning in CONSTANTS]
    wc = worker_constants()
    lines += [f'| `worker answers.ts` `{n}` | {wc[n]} | {meaning} |' for n, meaning in WORKER_CONSTANTS]
    lines += ['', 'Kriteria Accumulation (`apps/edge-bff/catalog/broker_pnl_criteria.json`; tahap dari `catalog/releases.json`):',
              '', '| Id | Tombol | Syarat (angka yang tidak diketahui = gagal) | Tahap |', '|---|---|---|---|', *criteria_rows()]
    lines += ['', '| Kode | Sumber | Sidik jari (md5) |', '|---|---|---|',
              f'| `{LABEL[PUBLISHER]}` | `apps/terminal-publisher/broker_pnl.py` (= `CODE` publisher) | `{fps[LABEL[PUBLISHER]]}` |',
              f'| `{LABEL[API]}` | `apps/terminal-api/app/broker_pnl.py` | `{fps[LABEL[API]]}` |',
              f'| `{LABEL[CRITERIA]}` | `apps/edge-bff/catalog/broker_pnl_criteria.json` (kriteria Accumulation) | `{fps[LABEL[CRITERIA]]}` |']
    lines += [f'| `{LABEL[f]}` | `apps/broker-pnl-worker/src/{f.name}` (broker-pnl-worker) | `{fps[LABEL[f]]}` |' for f in WORKER_FILES]
    lines += [f'| `{f}` | isi fungsi di `database/migrations/{(fns.get(f) or ("TIDAK ADA",))[0]}` | `{fps[f] or "TIDAK ADA"}` |'
              for f in FUNCTIONS]
    return '\n'.join(lines + ['', END])


def written(text):
    m = re.search(re.escape(START) + '.*?' + re.escape(END), text, re.S)
    return m.group(0) if m else None


def explained_for(text):
    m = re.search(r'<!-- explained-for: (.*?) -->', text, re.S)
    return dict(x.strip().split('=', 1) for x in m.group(1).split(',')) if m else {}


def problems(text):
    """Every way the document differs from the repository (empty when it is current)."""
    out = []
    block, fps = written(text), fingerprints()
    if block is None:
        out.append(f'BROKER_PNL_FORMULAS.md has no generated section ({START} ... {END}): run --write')
    elif block != section():
        out.append('the generated section differs from the code (a constant or a fingerprint changed): run '
                   'scripts/broker_pnl_formulas_doc.py --write')
    stale = [k for k in fps if explained_for(text).get(k) != fps[k]]
    if stale:
        out.append('the explanation was written for another version of ' + ', '.join(stale) + ': read the new code, update '
                   'the explanation and set its explained-for line to the fingerprints of the generated section')
    return out


def main():
    p = argparse.ArgumentParser(description=__doc__.splitlines()[0])
    g = p.add_mutually_exclusive_group(required=True)
    g.add_argument('--write', action='store_true')
    g.add_argument('--repo', action='store_true')
    g.add_argument('--check', action='store_true')
    a = p.parse_args()
    text = DOC.read_text()
    if a.write:
        old, new = written(text), section()
        DOC.write_text(text.replace(old, new) if old else text.rstrip('\n') + '\n\n' + new + '\n')
        print('BROKER_PNL_FORMULAS written:', ', '.join(f'{k}={v}' for k, v in fingerprints().items()))
        return 0
    bad = problems(text)
    if a.check:
        rows = radar.query("SELECT p.proname, md5(p.prosrc) FROM pg_proc AS p JOIN pg_namespace AS n ON n.oid = p.pronamespace "
                           "WHERE n.nspname = 'public' AND p.proname IN ('" + "', '".join(FUNCTIONS) + "')")
        live, fps = dict(rows), fingerprints()
        for f in FUNCTIONS:
            if live.get(f) != fps[f]:
                bad.append(f'{f} on dev is {live.get(f) or "absent"}, the newest migration defines {fps[f]}: apply the '
                           'migration on dev (with the user\'s go) or revert it')
    for b in bad:
        print('BROKER_PNL_FORMULAS_DRIFT ' + b)
    print('BROKER_PNL_FORMULAS ' + ('OK' if not bad else 'DIFFERS'))
    return 1 if bad else 0


if __name__ == '__main__':
    raise SystemExit(main())
