"""EXEC-MCAP M5-5: the first-message router benchmark (scripts/benchmark_first_router.py --ask-back) run on orc-test-runner,
where the orc's OpenRouter key reaches OpenRouter (from the agent's container the key answered 401). Stages the
repository layout the script expects from run_job.sh's flat extras (app, requirements.txt, the fixtures, the script),
then runs it. The key and the model come as Railway references for the run only:
  RUN_JOB_EXTRA_VARS='OPENROUTER_API_KEY=${{market-ai-orc.OPENROUTER_API_KEY}} AI_MODEL=${{market-ai-orc.AI_MODEL}}'
  scripts/onboarding/run_job.sh <this> <params.json> <log> apps/market-ai-orc/app apps/market-ai-orc/requirements.txt \
    apps/market-ai-orc/tests/fixtures/first_message_router_cases.json scripts/benchmark_first_router.py
params.json: {"args": ["--ask-back"]}. Prints the script's output (no key) and JOB_DONE.
"""
import json
import os
import shutil
import subprocess
import sys

p = json.load(open('params.json'))
root = os.path.abspath('repo')
os.makedirs(f'{root}/apps/market-ai-orc/tests/fixtures', exist_ok=True)
os.makedirs(f'{root}/scripts', exist_ok=True)
shutil.copytree('app', f'{root}/apps/market-ai-orc/app', dirs_exist_ok=True)
shutil.copy('first_message_router_cases.json', f'{root}/apps/market-ai-orc/tests/fixtures/')
shutil.copy('benchmark_first_router.py', f'{root}/scripts/')
proc = subprocess.run([sys.executable, f'{root}/scripts/benchmark_first_router.py', *p.get('args', [])],
                      capture_output=True, text=True, timeout=3000)
print(proc.stdout, flush=True)
if proc.returncode:
    print('ERR', proc.stderr[-1500:], flush=True)
print('JOB_DONE ROUTER_BENCH', proc.returncode, flush=True)
