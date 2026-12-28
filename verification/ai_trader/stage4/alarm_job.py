"""EXEC-AI-TRADER stage 4: alarm.ts on the real files, from inside (run_job.sh with RUN_JOB_IMAGE=node, the extra `tree` = what asset-indicator-worker's Dockerfile copies, with alarm.ts beside its package.json, and
RUN_JOB_EXTRA_VARS naming that service's TERMINAL_URL, TERMINAL_PROXY_KEY and INDICATOR_FILE_ORIGIN). It reads published files and changes nothing; no key is printed."""
import json
import os
import subprocess

P = json.load(open('params.json'))                         # look: 'first' (alarm.ts report) or 'strict' (alarm.ts strict)
r = subprocess.run(['node', '--max-old-space-size=3000', '--experimental-strip-types', '--no-warnings', '--import', '../backtest-worker/loader/register.mjs', 'alarm.ts', 'run', *P['coins']], env={**os.environ, 'LOOK': P['look']}, cwd='tree/apps/asset-indicator-worker')
print('JOB_DONE', r.returncode, flush=True)
raise SystemExit(r.returncode)
