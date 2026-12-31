"""The AI Screener's trial on orc-test-runner (run.sh): the key is there by reference only; nothing of the database is read."""
import json, os, subprocess, sys
p = json.load(open('params.json'))
env = {**os.environ, 'TRIAL_RUNS': ','.join(p['runs']), 'TRIAL_IDS': ','.join(p.get('ids', [])), 'TRIAL_SET': p.get('set', ''), 'TRIAL_PROVIDER': p.get('provider', '')}; env.pop('DATABASE_URL', None)
code = subprocess.run(['node', '--experimental-strip-types', '--no-warnings=ExperimentalWarning', '--import', './app/apps/backtest-worker/loader/register.mjs', 'app/verification/screener/ask_trial/trial.ts'], env=env, timeout=1500).returncode
print('JOB_DONE' if code == 0 else f'ERR node ended with {code}'); sys.exit(code)
