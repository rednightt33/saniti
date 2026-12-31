"""Runs live_try.mjs beside the engine's sources (the extra folder `apps`: the paths of apps/alert-worker/Dockerfile) with the engine's own accounts, given as references for the run (RUN_JOB_EXTRA_VARS)."""
import json
import subprocess
import sys

m = str(json.load(open('params.json')).get('minutes', 11))
code = subprocess.run(['node', '--experimental-strip-types', '--no-warnings=ExperimentalWarning', '--import', './apps/backtest-worker/loader/register.mjs', str(json.load(open('params.json')).get('script', 'live_try.mjs')), m]).returncode
print('JOB_DONE', code)
sys.exit(code)
