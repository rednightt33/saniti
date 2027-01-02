#!/usr/bin/env python3
"""Keeps STRATEGY_FORMULAS.md equal to the strategy engine (EXEC-STRATEGY-ENGINE; the rule of the Radar and the Watchlist: a page's formulas
are explained in plain Indonesian and never fall behind the code).

The engine's figures live in apps/strategy-worker/src (the conditions, the stages, the nearness and score, the trades), its setups in
apps/strategy-worker/setups.json, the paper account's rules in apps/edge-bff/app/strategy.py. The strategies of the AI traders on the table (UD1120) are judged by
apps/asset-indicator-worker/src/setups.ts, and chosen and counted by app/strategy_added.py and app/counted.py. Nothing is calculated in the database.

STRATEGY_FORMULAS.md has two parts: the explanation, written by hand, whose line `<!-- explained-for: ... -->` names the version it explains;
and the section between `<!-- strategy-live:start -->` and `<!-- strategy-live:end -->`, written by this script from the repository.

  python3 scripts/strategy_formulas_doc.py --write   rewrite the generated section
  python3 scripts/strategy_formulas_doc.py --repo    exit 1 when the document differs from the repository

Where it runs: scripts/tests/test_strategy_formulas_doc.py on every push (generated-files workflow). After a change: --write, update the
explanation and its explained-for line, commit them together.
"""
import argparse
import ast
import hashlib
import json
import re
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
DOC = ROOT / 'STRATEGY_FORMULAS.md'
WORKER, API = ROOT / 'apps/strategy-worker', ROOT / 'apps/edge-bff/app/strategy.py'
START, END = '<!-- strategy-live:start -->', '<!-- strategy-live:end -->'
ADDED, ADDS = ROOT / 'apps/asset-indicator-worker/src/setups.ts', ('strategy_added.py', 'counted.py')
ENGINE = ('bars.ts', 'engine.ts', 'kinds.ts', 'nearness.ts', 'trades.ts')
CONSTANTS = (('LATE_SECONDS', 'sinyal yang baru terbaca sesudah sekian detik tidak dibeli'), ('STOPPED_SECONDS', 'candle terakhir setua ini: mesin dianggap berhenti (detik)'),
             ('FEE_SIDE_PCT', 'biaya tiap sisi trade Paper (%)'), ('LOOK_BACK_SECONDS', 'sinyal yang dibandingkan lagi dengan yang tersimpan (detik)'))
LIMIT_WORDS = {'risk_pct': 'risk per trade (% saldo awal)', 'max_leverage': 'leverage maksimal', 'balance': 'saldo awal Paper ($)', 'max_open': 'trade terbuka paling banyak', 'day_loss_pct': 'berhenti hari itu di rugi (% saldo awal)'}


def md5(*paths):
    return hashlib.md5(b''.join(p.read_bytes() for p in paths)).hexdigest()


def fingerprints():
    return {'strategy-worker/src': md5(*(WORKER / 'src' / f for f in ENGINE)), 'setups.json': md5(WORKER / 'setups.json'), 'app/strategy.py': md5(API),
            'asset-indicator-worker/src/setups.ts': md5(ADDED), 'app/strategy_added.py+counted.py': md5(*(API.parent / f for f in ADDS)),
            'strategy_monitor/src/report.ts+sure.ts': md5(*(ROOT / 'apps/edge-bff/strategy_monitor/src' / f for f in ('report.ts', 'sure.ts')))}


def assigned(names):
    found = {}
    for node in ast.parse(API.read_text()).body:
        if isinstance(node, ast.Assign) and len(node.targets) == 1 and isinstance(node.targets[0], ast.Name) and node.targets[0].id in names:
            found[node.targets[0].id] = eval(compile(ast.Expression(node.value), str(API), 'eval'), {'__builtins__': {}})      # a literal, or 3 * 86400
    if missing := set(names) - set(found):
        raise SystemExit(f'app/strategy.py no longer defines {", ".join(sorted(missing))}: update this script')
    return found


def kinds():
    return re.findall(r'^  /\*\* (.*?) \*/\n  (\w+): \(x, s\) =>', (WORKER / 'src/kinds.ts').read_text(), re.M)


def step_words(s):
    rest = ', '.join(f'{k} {v}' for k, v in s.items() if k not in ('kind', 'tf'))
    return f'`{s["kind"]}` {s["tf"]}' + (f' ({rest})' if rest else '')


def section():
    book, c = json.loads((WORKER / 'setups.json').read_text()), assigned([n for n, _ in CONSTANTS] + ['LIMITS', 'DEFAULTS'])
    lines = [START, '', 'Ditulis oleh `scripts/strategy_formulas_doc.py --write` dari kode di repo; jangan diedit dengan tangan.', '']
    lines += ['| Strategi | Versi | Arah | Kondisi (berurutan, kecuali yang `active`) | Standby | Paling lama | Stop | Target | Risk awal Paper |', '|---|---|---|---|---|---|---|---|---|']
    for s in book['setups']:
        conds = '; '.join(f'{k}. ' + (step_words(q) if 'any' not in q else ' atau '.join(' lalu '.join(step_words(x) for x in ch) for ch in q['any'])) for k, q in enumerate(s['conditions'], 1))
        t, p = s['target'], s['stop']
        standby = f'{s["standby_hours"]} jam' + (f', lalu ditunggu {s["wait_hours"]} jam' if 'wait_hours' in s else '') if s['order'] == 'sequence' else 'tidak ada'
        target = 'tidak ada' if t is None else f'{t["r"]} x risk' if 'r' in t else f'{t["atr"]} x ATR {t["length"]} ({t["tf"]})'
        lines.append(f'| {s["name"]} | {s["version"]} | {s["side"]} | {conds} | {standby} | {s["hold_hours"]} jam | close {p["close_tf"]}, {p["min_pct"]}% sampai {p["max_pct"]}%, darurat {p["emergency_r"]}R | {target} | {s["paper"]["risk_pct"]}%, {s["paper"]["max_leverage"]}x |')
    lines += ['', '| Ticker yang diawasi | Strategi |', '|---|---|'] + [f'| `{w["ticker"]}` | {", ".join(w["setups"])} |' for w in book['watch']]
    lines += ['', '| Jenis kondisi (`src/kinds.ts`) | Isinya |', '|---|---|'] + [f'| `{k}` | {words} |' for words, k in kinds()]
    lines += ['', '| Konstanta (`app/strategy.py`) | Nilai | Arti |', '|---|---|---|'] + [f'| `{n}` | {c[n]} | {w} |' for n, w in CONSTANTS]
    lines += ['', '| Setelan Paper | Boleh dari | sampai | Awalnya |', '|---|---|---|---|'] + [f'| {LIMIT_WORDS[k]} | {low} | {high} | {c["DEFAULTS"].get(k, "per strategi")} |' for k, (low, high, _) in c['LIMITS'].items()]
    lines += ['', '| Kode | Sidik jari (md5) |', '|---|---|'] + [f'| `{k}` | `{v}` |' for k, v in fingerprints().items()]
    return '\n'.join(lines + ['', END])


def written(text):
    m = re.search(re.escape(START) + '.*?' + re.escape(END), text, re.S)
    return m.group(0) if m else None


def explained_for(text):
    m = re.search(r'<!-- explained-for: (.*?) -->', text)
    return dict(x.strip().split('=', 1) for x in m.group(1).split(',')) if m else {}


def problems(text):
    out, block, fps = [], written(text), fingerprints()
    if block is None:
        out.append(f'STRATEGY_FORMULAS.md has no generated section ({START} ... {END}): run --write')
    elif block != section():
        out.append('the generated section differs from the code: run scripts/strategy_formulas_doc.py --write')
    if stale := [k for k in fps if explained_for(text).get(k) != fps[k]]:
        out.append('the explanation was written for another version of ' + ', '.join(stale) + ': read the new code, update the explanation and set its explained-for line to the fingerprints of the generated section')
    return out


def main():
    p = argparse.ArgumentParser(description=__doc__.splitlines()[0])
    g = p.add_mutually_exclusive_group(required=True)
    g.add_argument('--write', action='store_true')
    g.add_argument('--repo', action='store_true')
    args, text = p.parse_args(), DOC.read_text()
    if args.write:
        block = written(text)
        if block is None:
            raise SystemExit(f'STRATEGY_FORMULAS.md has no {START} ... {END} to write between')
        DOC.write_text(text.replace(block, section()))
        print('STRATEGY_FORMULAS.md rewritten; explained-for: ' + ', '.join(f'{k}={v}' for k, v in fingerprints().items()))
        return
    found = problems(text)
    print('\n'.join(found) or 'STRATEGY_FORMULAS.md is current')
    raise SystemExit(1 if found else 0)


if __name__ == '__main__':
    main()
