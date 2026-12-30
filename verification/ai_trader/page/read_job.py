"""EXEC-AI-TRADER, 2026-12-28: what the engine says of every condition and of the trades' reasons after the deployment of the page's lists (read only).
run_job.sh; RUN_JOB_EXTRA_VARS 'AI_ENGINE_KEY=${{ai-trader-engine.AI_ENGINE_KEY}}'."""
import json
import os
import urllib.request

with urllib.request.urlopen(urllib.request.Request('http://ai-trader-engine.railway.internal:8080/v1/state', headers={'x-ai-engine-key': os.environ['AI_ENGINE_KEY']}), timeout=40) as a:
    s = json.loads(a.read())
for t in s['traders']:
    print('OUT ' + json.dumps({'trader': t['trader'], 'trouble': t['trouble'], 'read_s_ago': s['now'] - (t['read_at'] or 0), 'next_check': t['next_check'], 'open': [(x['ticker'], x['side'], x['status'], x['why']) for x in t['open']], 'closed': len(t['closed'])}), flush=True)
    for x in t['alarms']:
        for c in x['conditions']:
            print('COND ' + json.dumps({'words': c['words'], 'now': c['now'], 'coin': c['coin'], 'is': c['is']}), flush=True)
print('VERDICT READ', flush=True)
