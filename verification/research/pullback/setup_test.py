"""One command for the per-setup test (the user 2026-12-18: "catat bagaimana kamu melakukan tes per setup ... Resultnya harus
seperti kira-kira HTML terlampir nanti ... We have to make this systemized."). For each setup id given (or every setup of
the registry with --all): drill.py (value map, rules, score model, metrics, robustness), then drill_page.py (the page);
then setup_stats.py (every setup side by side, the overview page). The method, every threshold and how to read the pages:
signals/pullback/SETUP_TEST_METHOD.md.
  python3 -I setup_test.py FP_DIR IND_DIR MARKET_DIR OUT_DIR (--all | SETUP_ID ...)"""
import os, subprocess, sys
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from candidates import all_setups

HERE = os.path.dirname(os.path.abspath(__file__))


def run(*a):
    print('>', ' '.join(a[2:4]), flush=True)
    subprocess.run([sys.executable, '-I', *a], check=True)


if __name__ == '__main__':
    fp, ind, market, out, *ids = sys.argv[1:]
    os.makedirs(out, exist_ok=True)
    known = [s[0] for s in all_setups()]
    ids = known if ids == ['--all'] else ids
    bad = [i for i in ids if i not in known]
    if bad: sys.exit(f'unknown setup {bad}; the registry (candidates.py) holds {known}')
    for sid in ids:
        run(f'{HERE}/drill.py', fp, sid, out, ind, market)
        run(f'{HERE}/drill_page.py', f'{out}/drill_{sid}.json', f'{out}/drill_{sid}.html')
    run(f'{HERE}/setup_stats.py', fp, ind, market, out)
