"""A talk with one AI trader over the engine's own doors, for the check of an install: params {"trader", "message", "talk"?, "wait_s"}: says the message (none: only looks), then prints the talk as the page gets it whenever it changes.
run_job.sh; RUN_JOB_EXTRA_VARS 'AI_ENGINE_KEY=${{ai-trader-engine.AI_ENGINE_KEY}}'. What it says is read by the AI as said in a talk: begin it with who says it."""
import json
import os
import time
import urllib.request

P = json.load(open(os.path.join(os.path.dirname(os.path.abspath(__file__)), 'params.json')))
URL = 'http://ai-trader-engine.railway.internal:8080'


def ask(path, body=None):
    r = urllib.request.Request(URL + path, data=json.dumps(body).encode() if body else None, headers={'x-ai-engine-key': os.environ['AI_ENGINE_KEY'], 'content-type': 'application/json'})
    with urllib.request.urlopen(r, timeout=30) as a:
        return json.loads(a.read())


talk, t0, before = P.get('talk'), time.time(), None
if P.get('message'):
    talk = ask('/v1/say', {'trader': P['trader'], 'message': P['message'], **({'talk': talk} if talk else {})})['talk']
    print('SAID talk', talk, time.strftime('%H:%M:%S', time.gmtime()), flush=True)
while time.time() - t0 < P.get('wait_s', 60):
    k = ask(f"/v1/talk?trader={P['trader']}" + (f'&talk={talk}' if talk else ''))['talk']
    now = k and (k['state'], k['doing'], [(m['by'], m.get('waits'), m['text'][:600], m.get('did'), m.get('took'), m.get('about')) for m in k['said']][-3:])
    if now != before:
        before = now
        print(f'{time.time() - t0:5.0f} s', json.dumps(now, ensure_ascii=False), flush=True)
    if k and k['state'] in ('yours', 'over') and time.time() - t0 > 5:
        break
    time.sleep(2)
print('JOB_DONE')
